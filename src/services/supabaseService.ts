import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import {
  AuditLogEntry,
  DailyWorkload,
  DEFAULT_PREMIUM_SUB_CLINICS,
  LeaveRecord,
  OTAttendance,
  StaffMember,
  StaffStatus,
  SystemSettings,
  deduplicateLeaves,
  getEffectiveTotalPt,
  getWorkloadOffDutyStaff,
  isOffDutyWorkload,
  isOtDuplicateConflict,
  normalizeLeaveDateStr,
  normalizeReferralData,
  normalizeStaffNameKey,
  normalizeStaffPosition,
  normalizeWorkloadDateStr,
  normalizeWorkloadRecord,
  normalizeWorkloadShiftStr,
} from '../types';
import type { AppDatabase } from './sheetsService';
import {
  deduplicateWorkloads,
  getLeaveKey,
  getOtKey,
  getWorkloadSlotKey,
} from './sheetsService';
import {
  SUPABASE_REQUIRED_TABLES,
  SUPABASE_TABLE_COLUMNS,
  SUPABASE_TABLE_LABELS,
  SupabaseTableName,
} from './supabaseSchemaSql';

import {
  SupabaseConfig,
  getEnvSupabaseConfig,
  isExplicitSheetsOverrideActive,
  isSupabaseConfigured,
  isSupabasePrimaryActive,
  isValidSupabaseCredentials,
  loadLocalSupabaseConfig,
  resolveSupabaseConfig,
  saveLocalSupabaseConfig,
  setExplicitSheetsOverrideFlag,
} from './supabaseConfigStore';

export type { SupabaseConfig };
export {
  getEnvSupabaseConfig,
  isExplicitSheetsOverrideActive,
  isSupabaseConfigured,
  isSupabasePrimaryActive,
  isValidSupabaseCredentials,
  loadLocalSupabaseConfig,
  resolveSupabaseConfig,
  saveLocalSupabaseConfig,
  setExplicitSheetsOverrideFlag,
};

export interface SupabaseConnectionStatus {
  checked: boolean;
  ok: boolean;
  configured: boolean;
  missingTables: SupabaseTableName[];
  rowCounts: Record<SupabaseTableName, number>;
  quotaRestricted?: boolean;
  error?: string;
}

export interface SupabaseWriteResult<T = unknown> {
  ok: boolean;
  data?: T;
  duplicateConflict?: boolean;
  quotaRestricted?: boolean;
  error?: string;
}

export interface SupabaseMigrationProgress {
  stepIndex: number;
  totalSteps: number;
  table: SupabaseTableName | 'verify';
  label: string;
  processed: number;
  total: number;
  percent: number;
}

export interface SupabaseMigrationReport {
  ok: boolean;
  sourceCounts: Record<SupabaseTableName, number>;
  deduplicatedCounts: Record<SupabaseTableName, number>;
  duplicatesRemoved: {
    staff: number;
    workloads: number;
    leaves: number;
    ot: number;
  };
  verifiedDbCounts: Record<SupabaseTableName, number>;
  warnings: string[];
  error?: string;
}

const SETTINGS_ROW_KEY = 'app_settings';
const MIGRATION_CHUNK_SIZE = 100;
const FETCH_PAGE_SIZE = 1000;
const DEFAULT_AUDIT_LOGS_FETCH_LIMIT = 200;

const clientCache = new Map<string, SupabaseClient>();
const inFlightFetchAllMap = new Map<
  string,
  Promise<{ ok: boolean; db?: AppDatabase; error?: string }>
>();

export interface SupabaseRealtimeChangeEvent {
  table: SupabaseTableName;
  eventType: 'INSERT' | 'UPDATE' | 'DELETE' | string;
  newRow: Record<string, any> | null;
  oldRow: Record<string, any> | null;
}

export function getSupabaseClient(config: SupabaseConfig): SupabaseClient | null {
  const url = String(config.url || '').trim().replace(/\/+$/, '');
  const anonKey = String(config.anonKey || '').trim();
  if (!/^https?:\/\/.+/i.test(url) || !anonKey) return null;
  const cacheKey = `${url}::${anonKey}`;
  const existing = clientCache.get(cacheKey);
  if (existing) return existing;
  const client = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        'x-client-info': 'pcmc-opd-web',
      },
    },
  });
  clientCache.set(cacheKey, client);
  return client;
}

function emptyTableCounts(): Record<SupabaseTableName, number> {
  return {
    staff_master: 0,
    daily_workloads: 0,
    leave_records: 0,
    ot_attendance: 0,
    system_settings: 0,
    audit_logs: 0,
  };
}

function isMissingTableError(err: any): boolean {
  const code = String(err?.code || '').trim().toUpperCase();
  const msg = String(err?.message || '').toLowerCase();
  const details = String(err?.details || '').toLowerCase();
  if (code === '42703' || code === 'PGRST204' || code === '42P10') return false;
  if (code === '42P01' || code === 'PGRST205') return true;
  if (msg.includes('could not find the table')) return true;
  if (/column\s+["']?[^"']+["']?/i.test(msg)) return false;
  return (
    /(?:^|:\s*)relation\s+["']?[^"']+["']?\s+does not exist/i.test(msg) ||
    /(?:^|:\s*)relation\s+["']?[^"']+["']?\s+does not exist/i.test(details)
  );
}

function isSchemaColumnOrConstraintError(err: any): boolean {
  const code = String(err?.code || '').trim().toUpperCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    code === '42P10' ||
    msg.includes('schema cache') ||
    /column\s+["']?[^"']+["']?.*does not exist/i.test(msg) ||
    msg.includes('no unique or exclusion constraint matching the on conflict')
  );
}

function isUniqueViolationError(err: any): boolean {
  const code = String(err?.code || '').trim();
  const msg = String(err?.message || '').toLowerCase();
  return code === '23505' || msg.includes('duplicate key value violates unique constraint');
}

let quotaRestrictedHandler: ((message: string) => void) | null = null;

export function setSupabaseQuotaRestrictedHandler(
  handler: ((message: string) => void) | null
): void {
  quotaRestrictedHandler = handler;
}

export function isSupabaseQuotaRestrictedError(err: any): boolean {
  if (!err) return false;
  const status = Number(err?.status || err?.code || 0);
  const msg = String(err?.message || err?.details || err?.hint || err || '').toLowerCase();
  return (
    status === 402 ||
    msg.includes('exceed_egress_quota') ||
    msg.includes('service for this project is restricted') ||
    msg.includes('remove spend caps') ||
    msg.includes('exceeded egress quota') ||
    msg.includes('egress quota')
  );
}

export function formatSupabaseError(err: any, fallback = 'เกิดข้อผิดพลาดในการเชื่อมต่อ Supabase'): string {
  if (!err) return fallback;
  const code = String(err?.code || '').trim();
  const msg = String(err?.message || err || '').trim();
  const lower = msg.toLowerCase();
  if (isSupabaseQuotaRestrictedError(err)) {
    const thaiMsg =
      'โปรเจกต์ Supabase ถูกจำกัดการใช้งานชั่วคราวเนื่องจากปริมาณ Egress เกินโควต้า (exceed_egress_quota) — กรุณาสลับไปใช้ระบบเว็บแอป + Google Sheets ชั่วคราว หรืออัปเกรดแพ็กเกจ/ปลด Spend Cap บนหน้า Supabase';
    try {
      quotaRestrictedHandler?.(thaiMsg);
    } catch {
      // ignore listener errors
    }
    return thaiMsg;
  }
  if (isMissingTableError(err)) {
    return 'ยังไม่ได้สร้างตารางใน Supabase — กรุณารันคำสั่ง SQL สร้างตาราง (6 ตาราง) ใน Supabase SQL Editor ก่อน';
  }
  if (isSchemaColumnOrConstraintError(err)) {
    return `โครงสร้างคอลัมน์หรือ Unique Key ใน Supabase ยังไม่ครบ (${code ? `${code}: ` : ''}${msg}) — กรุณาคัดลอกคำสั่ง SQL ล่าสุดไปรันซ้ำใน Supabase SQL Editor เพื่ออัปเดตคอลัมน์อัตโนมัติ`;
  }
  if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
    return `สิทธิ์การเข้าถึงตาราง (RLS/Grant) ใน Supabase ยังไม่อนุญาต (${code ? `${code}: ` : ''}${msg}) — กรุณารันคำสั่ง SQL ล่าสุดใน Supabase SQL Editor`;
  }
  if (
    lower.includes('invalid api key') ||
    lower.includes('jwt') ||
    err?.status === 401 ||
    err?.status === 403
  ) {
    return 'Supabase Anon Key ไม่ถูกต้องหรือหมดสิทธิ์เข้าถึง กรุณาตรวจสอบ Project URL และ Anon Key';
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror')) {
    return 'ไม่สามารถติดต่อเซิร์ฟเวอร์ Supabase ได้ กรุณาตรวจสอบอินเทอร์เน็ตหรือ Project URL';
  }
  return msg || fallback;
}

// ============================================================================
// Row Mappers (Pure functions for deterministic round-trip & unit testing)
// ============================================================================

export function staffToSupabaseRow(s: StaffMember): Record<string, any> {
  const staffId = String(s.staffId || s.employeeCode || '').trim();
  const empCode = s.employeeCode ? String(s.employeeCode).trim() : null;
  const validStatus: StaffStatus =
    s.status === 'Resigned' || s.status === 'Retired' ? s.status : 'Active';
  return {
    staff_id: staffId,
    employee_code: empCode,
    name: String(s.name || '').trim(),
    position: normalizeStaffPosition(s.position),
    home_clinic: String(s.homeClinic || '').trim(),
    status: validStatus,
    start_date: s.startDate ? String(s.startDate).trim() : null,
    end_date: s.endDate ? String(s.endDate).trim() : null,
    updated_at: new Date().toISOString(),
  };
}

export function supabaseRowToStaff(row: any): StaffMember {
  const statusRaw = String(row?.status || 'Active').trim();
  const status: StaffStatus =
    statusRaw === 'Resigned' || statusRaw === 'Retired' ? statusRaw : 'Active';
  const empCode = row?.employee_code ? String(row.employee_code).trim() : undefined;
  return {
    staffId: String(row?.staff_id || empCode || '').trim(),
    ...(empCode ? { employeeCode: empCode } : {}),
    name: String(row?.name || '').trim(),
    position: normalizeStaffPosition(row?.position),
    homeClinic: String(row?.home_clinic || '').trim(),
    status,
    ...(row?.start_date ? { startDate: String(row.start_date).trim() } : {}),
    ...(row?.end_date ? { endDate: String(row.end_date).trim() } : {}),
  };
}

export function workloadToSupabaseRow(
  raw: DailyWorkload,
  premiumSubClinics?: string[]
): Record<string, any> {
  const w = normalizeWorkloadRecord(
    { ...raw, totalPt: getEffectiveTotalPt(raw) },
    premiumSubClinics
  );
  const slotKey = getWorkloadSlotKey(w);
  const offDuty = isOffDutyWorkload(w);
  const offStaff = getWorkloadOffDutyStaff(w);
  const refData = w.referralData ? normalizeReferralData(w.referralData) : null;
  return {
    id: String(w.id || slotKey).trim(),
    slot_key: slotKey,
    date: normalizeWorkloadDateStr(w.date) || String(w.date || '').trim(),
    shift: normalizeWorkloadShiftStr(w.shift),
    clinic: String(w.clinic || '').trim(),
    total_pt: Number(getEffectiveTotalPt(w) || 0),
    adult_pt: Number(w.adultPt || 0),
    child_pt: Number(w.childPt || 0),
    admit: Number(w.admit || 0),
    hn: Number(w.hn || 0),
    rn: Number(w.rn || 0),
    pn: Number(w.pn || 0),
    na: Number(w.na !== undefined ? w.na : w.pca || 0),
    clerk: Number(w.clerk || 0),
    service_worker: Number(w.serviceWorker || 0),
    note: String(w.note || ''),
    reporter: String(w.reporter || '').trim(),
    clinic_group: w.clinicGroup ? String(w.clinicGroup).trim() : null,
    pool_id: w.poolId ? String(w.poolId).trim() : null,
    record_type: w.recordType ? String(w.recordType).trim() : null,
    referral_data: refData,
    is_off_duty: offDuty,
    off_duty_reason: w.offDutyReason ? String(w.offDutyReason).trim() : null,
    off_duty_staff: offStaff.length > 0 ? offStaff : null,
    timestamp: w.timestamp ? String(w.timestamp) : null,
    last_edited_at: w.lastEditedAt ? String(w.lastEditedAt) : null,
    last_edit_reason: w.lastEditReason ? String(w.lastEditReason) : null,
    last_edited_by: w.lastEditedBy ? String(w.lastEditedBy) : null,
    updated_at: new Date().toISOString(),
  };
}

export function supabaseRowToWorkload(
  row: any,
  premiumSubClinics?: string[]
): DailyWorkload {
  const rawRecord: DailyWorkload = {
    id: String(row?.id || '').trim(),
    date: String(row?.date || '').trim(),
    shift: String(row?.shift || '').trim() as DailyWorkload['shift'],
    clinic: String(row?.clinic || '').trim(),
    totalPt: Number(row?.total_pt ?? 0),
    adultPt: Number(row?.adult_pt ?? 0),
    childPt: Number(row?.child_pt ?? 0),
    admit: Number(row?.admit ?? 0),
    hn: Number(row?.hn ?? 0),
    rn: Number(row?.rn ?? 0),
    pn: Number(row?.pn ?? 0),
    na: Number(row?.na ?? 0),
    clerk: Number(row?.clerk ?? 0),
    serviceWorker: Number(row?.service_worker ?? 0),
    note: String(row?.note ?? ''),
    reporter: String(row?.reporter ?? ''),
    ...(row?.clinic_group ? { clinicGroup: String(row.clinic_group).trim() } : {}),
    ...(row?.pool_id ? { poolId: String(row.pool_id).trim() } : {}),
    ...(row?.record_type ? { recordType: row.record_type } : {}),
    ...(row?.referral_data ? { referralData: normalizeReferralData(row.referral_data) } : {}),
    ...(row?.is_off_duty ? { isOffDuty: Boolean(row.is_off_duty) } : {}),
    ...(row?.off_duty_reason ? { offDutyReason: String(row.off_duty_reason) } : {}),
    ...(Array.isArray(row?.off_duty_staff) && row.off_duty_staff.length > 0
      ? { offDutyStaff: row.off_duty_staff }
      : {}),
    ...(row?.timestamp ? { timestamp: String(row.timestamp) } : {}),
    ...(row?.last_edited_at ? { lastEditedAt: String(row.last_edited_at) } : {}),
    ...(row?.last_edit_reason ? { lastEditReason: String(row.last_edit_reason) } : {}),
    ...(row?.last_edited_by ? { lastEditedBy: String(row.last_edited_by) } : {}),
  };
  return normalizeWorkloadRecord(rawRecord, premiumSubClinics);
}

export function leaveToSupabaseRow(raw: LeaveRecord): Record<string, any> {
  const startNorm = normalizeLeaveDateStr(raw.startDate) || String(raw.startDate || '').trim();
  const endNorm = normalizeLeaveDateStr(raw.endDate || raw.startDate) || startNorm;
  const cleanName = normalizeStaffNameKey(raw.staffName);
  const normalized: LeaveRecord = {
    ...raw,
    staffName: cleanName,
    startDate: startNorm <= endNorm ? startNorm : endNorm,
    endDate: startNorm <= endNorm ? endNorm : startNorm,
    position: normalizeStaffPosition(raw.position),
    days: Number(raw.days) === 0.5 ? 0.5 : Math.max(0.5, Number(raw.days || 1)),
  };
  const dedupKey = getLeaveKey(normalized);
  return {
    id: String(normalized.id || dedupKey).trim(),
    dedup_key: dedupKey,
    start_date: normalized.startDate,
    end_date: normalized.endDate,
    staff_name: normalized.staffName,
    position: normalized.position,
    clinic: String(normalized.clinic || '').trim(),
    leave_type: String(normalized.leaveType || '').trim(),
    days: normalized.days,
    note: normalized.note ? String(normalized.note) : null,
    last_edited_at: normalized.lastEditedAt ? String(normalized.lastEditedAt) : null,
    last_edit_reason: normalized.lastEditReason ? String(normalized.lastEditReason) : null,
    last_edited_by: normalized.lastEditedBy ? String(normalized.lastEditedBy) : null,
    updated_at: new Date().toISOString(),
  };
}

export function supabaseRowToLeave(row: any): LeaveRecord {
  const startDate = normalizeLeaveDateStr(row?.start_date) || String(row?.start_date || '').trim();
  const endDate =
    normalizeLeaveDateStr(row?.end_date || row?.start_date) || startDate;
  return {
    id: String(row?.id || '').trim(),
    startDate: startDate <= endDate ? startDate : endDate,
    endDate: startDate <= endDate ? endDate : startDate,
    staffName: normalizeStaffNameKey(row?.staff_name),
    position: normalizeStaffPosition(row?.position),
    clinic: String(row?.clinic || '').trim(),
    leaveType: String(row?.leave_type || 'ลากิจ').trim() as LeaveRecord['leaveType'],
    days: Number(row?.days ?? 1),
    ...(row?.note ? { note: String(row.note) } : {}),
    ...(row?.last_edited_at ? { lastEditedAt: String(row.last_edited_at) } : {}),
    ...(row?.last_edit_reason ? { lastEditReason: String(row.last_edit_reason) } : {}),
    ...(row?.last_edited_by ? { lastEditedBy: String(row.last_edited_by) } : {}),
  };
}

export function otToSupabaseRow(raw: OTAttendance): Record<string, any> {
  const normDate = normalizeWorkloadDateStr(raw.date) || String(raw.date || '').trim();
  const normalized: OTAttendance = {
    ...raw,
    date: normDate,
    staffName: normalizeStaffNameKey(raw.staffName),
    position: normalizeStaffPosition(raw.position),
  };
  const dedupKey = getOtKey(normalized);
  return {
    id: String(normalized.id || dedupKey).trim(),
    dedup_key: dedupKey,
    date: normDate,
    shift: String(normalized.shift || '').trim(),
    staff_name: normalized.staffName,
    employee_code: normalized.employeeCode ? String(normalized.employeeCode).trim() : null,
    position: normalized.position,
    home_clinic: String(normalized.homeClinic || '').trim(),
    work_clinic: String(normalized.workClinic || '').trim(),
    hours:
      normalized.hours !== undefined && normalized.hours !== null && Number.isFinite(Number(normalized.hours))
        ? Number(normalized.hours)
        : null,
    is_external: Boolean(normalized.isExternal),
    affiliation: normalized.affiliation ? String(normalized.affiliation).trim() : null,
    last_edited_at: normalized.lastEditedAt ? String(normalized.lastEditedAt) : null,
    last_edit_reason: normalized.lastEditReason ? String(normalized.lastEditReason) : null,
    last_edited_by: normalized.lastEditedBy ? String(normalized.lastEditedBy) : null,
    updated_at: new Date().toISOString(),
  };
}

export function supabaseRowToOt(row: any): OTAttendance {
  const empCode = row?.employee_code ? String(row.employee_code).trim() : undefined;
  return {
    id: String(row?.id || '').trim(),
    date: normalizeWorkloadDateStr(row?.date) || String(row?.date || '').trim(),
    shift: String(row?.shift || '').trim() as OTAttendance['shift'],
    staffName: normalizeStaffNameKey(row?.staff_name),
    ...(empCode ? { employeeCode: empCode } : {}),
    position: normalizeStaffPosition(row?.position),
    homeClinic: String(row?.home_clinic || '').trim(),
    workClinic: String(row?.work_clinic || '').trim(),
    ...(row?.hours !== null && row?.hours !== undefined && Number.isFinite(Number(row.hours))
      ? { hours: Number(row.hours) }
      : {}),
    ...(row?.is_external ? { isExternal: Boolean(row.is_external) } : {}),
    ...(row?.affiliation ? { affiliation: String(row.affiliation).trim() } : {}),
    ...(row?.last_edited_at ? { lastEditedAt: String(row.last_edited_at) } : {}),
    ...(row?.last_edit_reason ? { lastEditReason: String(row.last_edit_reason) } : {}),
    ...(row?.last_edited_by ? { lastEditedBy: String(row.last_edited_by) } : {}),
  };
}

export function auditToSupabaseRow(a: AuditLogEntry): Record<string, any> {
  return {
    id: String(a.id || '').trim(),
    timestamp: String(a.timestamp || new Date().toISOString()),
    action: String(a.action || ''),
    target_name: String(a.targetName || ''),
    summary: String(a.summary || ''),
    reason: String(a.reason || ''),
    edited_by: a.editedBy ? String(a.editedBy) : null,
  };
}

export function supabaseRowToAudit(row: any): AuditLogEntry {
  return {
    id: String(row?.id || '').trim(),
    timestamp: String(row?.timestamp || ''),
    action: String(row?.action || 'แก้ไขภาระงาน') as AuditLogEntry['action'],
    targetName: String(row?.target_name || ''),
    summary: String(row?.summary || ''),
    reason: String(row?.reason || ''),
    ...(row?.edited_by ? { editedBy: String(row.edited_by) } : {}),
  };
}

function sanitizeSettingsForSupabase(settings: SystemSettings): Record<string, any> {
  const {
    supabaseAnonKey: _ignoreKey,
    supabaseLastSyncedAt: _ignoreSyncAt,
    ...rest
  } = settings;
  return rest;
}

// ============================================================================
// Health Check & Paginated Read
// ============================================================================

export async function testSupabaseConnection(
  override?: Partial<SupabaseConfig>,
  settings?: Partial<SystemSettings>
): Promise<SupabaseConnectionStatus> {
  const cfg = resolveSupabaseConfig(settings, override);
  const rowCounts = emptyTableCounts();
  if (!isSupabaseConfigured(settings, cfg)) {
    return {
      checked: true,
      ok: false,
      configured: false,
      missingTables: [...SUPABASE_REQUIRED_TABLES],
      rowCounts,
      error: 'กรุณากรอก Supabase Project URL และ Anon Public Key ให้ครบถ้วน',
    };
  }

  const client = getSupabaseClient(cfg);
  if (!client) {
    return {
      checked: true,
      ok: false,
      configured: false,
      missingTables: [...SUPABASE_REQUIRED_TABLES],
      rowCounts,
      error: 'รูปแบบ URL ของ Supabase ไม่ถูกต้อง',
    };
  }

  const missingTables: SupabaseTableName[] = [];
  let firstError = '';
  let quotaRestricted = false;

  for (const table of SUPABASE_REQUIRED_TABLES) {
    const { count, error } = await client
      .from(table)
      .select(SUPABASE_TABLE_COLUMNS[table], { count: 'exact', head: true });
    if (error) {
      if (isSupabaseQuotaRestrictedError(error)) {
        quotaRestricted = true;
        firstError = formatSupabaseError(error);
        break;
      }
      if (isMissingTableError(error)) {
        missingTables.push(table);
      } else if (!firstError) {
        firstError = `${SUPABASE_TABLE_LABELS[table]}: ${formatSupabaseError(error)}`;
      }
    } else {
      rowCounts[table] = Number(count || 0);
    }
  }

  if (firstError) {
    return {
      checked: true,
      ok: false,
      configured: true,
      missingTables,
      rowCounts,
      ...(quotaRestricted ? { quotaRestricted: true } : {}),
      error: firstError,
    };
  }

  if (missingTables.length > 0) {
    return {
      checked: true,
      ok: false,
      configured: true,
      missingTables,
      rowCounts,
      error: `พบตารางที่ยังไม่ได้สร้าง ${missingTables.length} ตาราง: ${missingTables.join(', ')}`,
    };
  }

  return {
    checked: true,
    ok: true,
    configured: true,
    missingTables: [],
    rowCounts,
  };
}

async function fetchAllTableRows(
  client: SupabaseClient,
  table: SupabaseTableName,
  orderBy?: { column: string; ascending: boolean },
  maxRows?: number
): Promise<{ rows: any[]; error?: string }> {
  const allRows: any[] = [];
  let offset = 0;

  while (true) {
    const remaining = maxRows !== undefined ? maxRows - allRows.length : FETCH_PAGE_SIZE;
    if (remaining <= 0) break;
    const pageLimit = Math.min(FETCH_PAGE_SIZE, remaining);
    let query = client
      .from(table)
      .select('*')
      .range(offset, offset + pageLimit - 1);
    if (orderBy) {
      query = query.order(orderBy.column, { ascending: orderBy.ascending });
    }
    const { data, error } = await query;
    if (error) {
      return { rows: [], error: formatSupabaseError(error) };
    }
    const page = Array.isArray(data) ? data : [];
    allRows.push(...page);
    if (page.length < pageLimit) break;
    offset += pageLimit;
  }

  return { rows: allRows };
}

export async function fetchAllFromSupabase(
  config: SupabaseConfig,
  fallbackSettings: SystemSettings
): Promise<{ ok: boolean; db?: AppDatabase; error?: string }> {
  const client = getSupabaseClient(config);
  if (!client) {
    return { ok: false, error: 'ยังไม่ได้ตั้งค่า Supabase URL / Anon Key' };
  }

  const dedupeKey = `${String(config.url || '').trim().replace(/\/+$/, '')}::${String(config.anonKey || '').trim()}`;
  const existingInFlight = inFlightFetchAllMap.get(dedupeKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const promise = (async (): Promise<{ ok: boolean; db?: AppDatabase; error?: string }> => {
    const [staffRes, workloadsRes, leavesRes, otRes, settingsRes, auditRes] = await Promise.all([
      fetchAllTableRows(client, 'staff_master'),
      fetchAllTableRows(client, 'daily_workloads', { column: 'date', ascending: false }),
      fetchAllTableRows(client, 'leave_records', { column: 'start_date', ascending: false }),
      fetchAllTableRows(client, 'ot_attendance', { column: 'date', ascending: false }),
      fetchAllTableRows(client, 'system_settings'),
      fetchAllTableRows(
        client,
        'audit_logs',
        { column: 'timestamp', ascending: false },
        DEFAULT_AUDIT_LOGS_FETCH_LIMIT
      ),
    ]);

    const firstErr =
      staffRes.error ||
      workloadsRes.error ||
      leavesRes.error ||
      otRes.error ||
      settingsRes.error ||
      auditRes.error;
    if (firstErr) {
      return { ok: false, error: firstErr };
    }

    const settingsRow = settingsRes.rows.find((r) => r?.key === SETTINGS_ROW_KEY);
    const remoteSettingsObj =
      settingsRow?.value && typeof settingsRow.value === 'object' ? settingsRow.value : {};

    const mergedSettings: SystemSettings = {
      ...fallbackSettings,
      ...remoteSettingsObj,
      storageProvider: fallbackSettings.storageProvider || remoteSettingsObj.storageProvider || 'supabase',
      supabaseUrl: fallbackSettings.supabaseUrl || config.url,
      supabaseAnonKey: fallbackSettings.supabaseAnonKey || config.anonKey,
    };

    const premSubs =
      mergedSettings.premiumSubClinics && mergedSettings.premiumSubClinics.length > 0
        ? mergedSettings.premiumSubClinics
        : [...DEFAULT_PREMIUM_SUB_CLINICS];

    const staff = staffRes.rows.map(supabaseRowToStaff).filter((s) => s.staffId && s.name);
    const workloads = deduplicateWorkloads(
      workloadsRes.rows.map((r) => supabaseRowToWorkload(r, premSubs)),
      premSubs
    );
    const leaves = deduplicateLeaves(leavesRes.rows.map(supabaseRowToLeave));
    const ot = otRes.rows.map(supabaseRowToOt).filter((o) => o.id && o.staffName);
    const auditLogs = auditRes.rows
      .map(supabaseRowToAudit)
      .filter((a) => a.id)
      .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));

    return {
      ok: true,
      db: {
        staff,
        workloads,
        leaves,
        ot,
        settings: mergedSettings,
        auditLogs,
      },
    };
  })().finally(() => {
    inFlightFetchAllMap.delete(dedupeKey);
  });

  inFlightFetchAllMap.set(dedupeKey, promise);
  return promise;
}

// ============================================================================
// Granular Awaited CRUD Operations (Confirm-Before-Success)
// ============================================================================

export async function insertSupabaseWorkloads(
  config: SupabaseConfig,
  workloads: DailyWorkload[],
  premiumSubClinics?: string[]
): Promise<SupabaseWriteResult> {
  const client = getSupabaseClient(config);
  if (!client) return { ok: false, error: 'ยังไม่ได้เชื่อมต่อ Supabase' };
  if (workloads.length === 0) return { ok: true };

  const rows = workloads.map((w) => workloadToSupabaseRow(w, premiumSubClinics));
  const { error } = await client.from('daily_workloads').insert(rows);
  if (error) {
    return {
      ok: false,
      duplicateConflict: isUniqueViolationError(error),
      error: isUniqueViolationError(error)
        ? 'ไม่สามารถบันทึกซ้ำได้: ช่องเวลา/แผนกนี้ถูกบันทึกในฐานข้อมูล Supabase แล้ว'
        : formatSupabaseError(error),
    };
  }
  return { ok: true };
}

export async function upsertSupabaseWorkloadsById(
  config: SupabaseConfig,
  workloads: DailyWorkload[],
  premiumSubClinics?: string[]
): Promise<SupabaseWriteResult> {
  const client = getSupabaseClient(config);
  if (!client) return { ok: false, error: 'ยังไม่ได้เชื่อมต่อ Supabase' };
  if (workloads.length === 0) return { ok: true };

  const rows = workloads.map((w) => workloadToSupabaseRow(w, premiumSubClinics));
  const { error } = await client
    .from('daily_workloads')
    .upsert(rows, { onConflict: 'id' });
  if (error) {
    return {
      ok: false,
      duplicateConflict: isUniqueViolationError(error),
      error: isUniqueViolationError(error)
        ? 'ข้อมูลแผนกและกะเวลานี้ซ้ำกับรายการอื่นใน Supabase'
        : formatSupabaseError(error),
    };
  }
  return { ok: true };
}

export async function deleteSupabaseWorkload(
  config: SupabaseConfig,
  id: string
): Promise<SupabaseWriteResult> {
  const client = getSupabaseClient(config);
  if (!client) return { ok: false, error: 'ยังไม่ได้เชื่อมต่อ Supabase' };
  const { error } = await client.from('daily_workloads').delete().eq('id', id);
  if (error) return { ok: false, error: formatSupabaseError(error) };
  return { ok: true };
}

export async function insertSupabaseLeaves(
  config: SupabaseConfig,
  leaves: LeaveRecord[]
): Promise<SupabaseWriteResult> {
  const client = getSupabaseClient(config);
  if (!client) return { ok: false, error: 'ยังไม่ได้เชื่อมต่อ Supabase' };
  if (leaves.length === 0) return { ok: true };

  const rows = leaves.map(leaveToSupabaseRow);
  const { error } = await client.from('leave_records').insert(rows);
  if (error) {
    return {
      ok: false,
      duplicateConflict: isUniqueViolationError(error),
      error: isUniqueViolationError(error)
        ? 'ไม่สามารถบันทึกวันลาซ้ำได้: มีข้อมูลวันลาช่วงเดียวกันใน Supabase แล้ว'
        : formatSupabaseError(error),
    };
  }
  return { ok: true };
}

export async function upsertSupabaseLeaveById(
  config: SupabaseConfig,
  leave: LeaveRecord
): Promise<SupabaseWriteResult> {
  const client = getSupabaseClient(config);
  if (!client) return { ok: false, error: 'ยังไม่ได้เชื่อมต่อ Supabase' };
  const row = leaveToSupabaseRow(leave);
  const { error } = await client
    .from('leave_records')
    .upsert(row, { onConflict: 'id' });
  if (error) {
    return {
      ok: false,
      duplicateConflict: isUniqueViolationError(error),
      error: isUniqueViolationError(error)
        ? 'ไม่สามารถบันทึกแก้ไขวันลาซ้ำกับรายการอื่นได้'
        : formatSupabaseError(error),
    };
  }
  return { ok: true };
}

export async function deleteSupabaseLeave(
  config: SupabaseConfig,
  id: string
): Promise<SupabaseWriteResult> {
  const client = getSupabaseClient(config);
  if (!client) return { ok: false, error: 'ยังไม่ได้เชื่อมต่อ Supabase' };
  const { error } = await client.from('leave_records').delete().eq('id', id);
  if (error) return { ok: false, error: formatSupabaseError(error) };
  return { ok: true };
}

export async function insertSupabaseOt(
  config: SupabaseConfig,
  records: OTAttendance[]
): Promise<SupabaseWriteResult> {
  const client = getSupabaseClient(config);
  if (!client) return { ok: false, error: 'ยังไม่ได้เชื่อมต่อ Supabase' };
  if (records.length === 0) return { ok: true };

  const rows = records.map(otToSupabaseRow);
  const { error } = await client.from('ot_attendance').insert(rows);
  if (error) {
    return {
      ok: false,
      duplicateConflict: isUniqueViolationError(error),
      error: isUniqueViolationError(error)
        ? 'ไม่สามารถบันทึกเวร OT / ช่วยงานซ้ำในวันและกะเดียวกันได้'
        : formatSupabaseError(error),
    };
  }
  return { ok: true };
}

export async function upsertSupabaseOtById(
  config: SupabaseConfig,
  record: OTAttendance
): Promise<SupabaseWriteResult> {
  const client = getSupabaseClient(config);
  if (!client) return { ok: false, error: 'ยังไม่ได้เชื่อมต่อ Supabase' };
  const row = otToSupabaseRow(record);
  const { error } = await client
    .from('ot_attendance')
    .upsert(row, { onConflict: 'id' });
  if (error) {
    return {
      ok: false,
      duplicateConflict: isUniqueViolationError(error),
      error: isUniqueViolationError(error)
        ? 'ไม่สามารถแก้ไขเวร OT ซ้ำกับรายการอื่นได้'
        : formatSupabaseError(error),
    };
  }
  return { ok: true };
}

export async function deleteSupabaseOt(
  config: SupabaseConfig,
  id: string
): Promise<SupabaseWriteResult> {
  const client = getSupabaseClient(config);
  if (!client) return { ok: false, error: 'ยังไม่ได้เชื่อมต่อ Supabase' };
  const { error } = await client.from('ot_attendance').delete().eq('id', id);
  if (error) return { ok: false, error: formatSupabaseError(error) };
  return { ok: true };
}

export async function upsertSupabaseStaff(
  config: SupabaseConfig,
  staffList: StaffMember[]
): Promise<SupabaseWriteResult> {
  const client = getSupabaseClient(config);
  if (!client) return { ok: false, error: 'ยังไม่ได้เชื่อมต่อ Supabase' };
  if (staffList.length === 0) return { ok: true };

  const rows = staffList.map(staffToSupabaseRow).filter((r) => r.staff_id && r.name);
  const { error } = await client
    .from('staff_master')
    .upsert(rows, { onConflict: 'staff_id' });
  if (error) return { ok: false, error: formatSupabaseError(error) };
  return { ok: true };
}

export async function deleteSupabaseStaff(
  config: SupabaseConfig,
  staffId: string
): Promise<SupabaseWriteResult> {
  const client = getSupabaseClient(config);
  if (!client) return { ok: false, error: 'ยังไม่ได้เชื่อมต่อ Supabase' };
  const { error } = await client.from('staff_master').delete().eq('staff_id', staffId);
  if (error) return { ok: false, error: formatSupabaseError(error) };
  return { ok: true };
}

export async function saveSupabaseSettings(
  config: SupabaseConfig,
  settings: SystemSettings
): Promise<SupabaseWriteResult> {
  const client = getSupabaseClient(config);
  if (!client) return { ok: false, error: 'ยังไม่ได้เชื่อมต่อ Supabase' };

  const { error } = await client.from('system_settings').upsert(
    {
      key: SETTINGS_ROW_KEY,
      value: sanitizeSettingsForSupabase(settings),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );
  if (error) return { ok: false, error: formatSupabaseError(error) };
  return { ok: true };
}

export async function appendSupabaseAuditLogs(
  config: SupabaseConfig,
  logs: AuditLogEntry[]
): Promise<SupabaseWriteResult> {
  const client = getSupabaseClient(config);
  if (!client) return { ok: false, error: 'ยังไม่ได้เชื่อมต่อ Supabase' };
  if (logs.length === 0) return { ok: true };

  const rows = logs.map(auditToSupabaseRow).filter((r) => r.id);
  const { error } = await client
    .from('audit_logs')
    .upsert(rows, { onConflict: 'id' });
  if (error) return { ok: false, error: formatSupabaseError(error) };
  return { ok: true };
}

export async function clearAllSupabaseTables(
  config: SupabaseConfig
): Promise<SupabaseWriteResult> {
  const client = getSupabaseClient(config);
  if (!client) return { ok: false, error: 'ยังไม่ได้เชื่อมต่อ Supabase' };

  const tables: Array<{ name: SupabaseTableName; pk: string }> = [
    { name: 'daily_workloads', pk: 'id' },
    { name: 'leave_records', pk: 'id' },
    { name: 'ot_attendance', pk: 'id' },
    { name: 'staff_master', pk: 'staff_id' },
    { name: 'audit_logs', pk: 'id' },
  ];

  for (const t of tables) {
    const { error } = await client.from(t.name).delete().neq(t.pk, '');
    if (error) return { ok: false, error: formatSupabaseError(error) };
  }
  return { ok: true };
}

// ============================================================================
// One-Click Migration Pipeline (Deduplicate -> Chunked Idempotent Upsert -> Verify)
// ============================================================================

export function prepareDatabaseForMigration(sourceDb: AppDatabase): {
  staff: StaffMember[];
  workloads: DailyWorkload[];
  leaves: LeaveRecord[];
  ot: OTAttendance[];
  auditLogs: AuditLogEntry[];
  settings: SystemSettings;
  sourceCounts: Record<SupabaseTableName, number>;
  deduplicatedCounts: Record<SupabaseTableName, number>;
  duplicatesRemoved: {
    staff: number;
    workloads: number;
    leaves: number;
    ot: number;
  };
} {
  const premSubs =
    sourceDb.settings.premiumSubClinics && sourceDb.settings.premiumSubClinics.length > 0
      ? sourceDb.settings.premiumSubClinics
      : [...DEFAULT_PREMIUM_SUB_CLINICS];

  const staffMap = new Map<string, StaffMember>();
  for (const s of sourceDb.staff || []) {
    const sid = String(s.staffId || s.employeeCode || '').trim();
    if (!sid || !String(s.name || '').trim()) continue;
    staffMap.set(sid, {
      ...s,
      staffId: sid,
      position: normalizeStaffPosition(s.position),
    });
  }
  const cleanStaff = Array.from(staffMap.values());

  const cleanWorkloads = deduplicateWorkloads(sourceDb.workloads || [], premSubs);
  const cleanLeaves = deduplicateLeaves(sourceDb.leaves || []);

  const cleanOt: OTAttendance[] = [];
  const seenOtKeys = new Set<string>();
  for (const rawOt of sourceDb.ot || []) {
    if (!rawOt || !rawOt.staffName || !rawOt.date) continue;
    const key = getOtKey(rawOt);
    if (seenOtKeys.has(key)) continue;
    if (cleanOt.some((ex) => isOtDuplicateConflict(ex, rawOt))) continue;
    seenOtKeys.add(key);
    cleanOt.push(rawOt);
  }

  const auditMap = new Map<string, AuditLogEntry>();
  for (const a of sourceDb.auditLogs || []) {
    if (a?.id && !auditMap.has(a.id)) {
      auditMap.set(a.id, a);
    }
  }
  const cleanAudits = Array.from(auditMap.values())
    .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')))
    .slice(0, 1000);

  const sourceCounts: Record<SupabaseTableName, number> = {
    staff_master: (sourceDb.staff || []).length,
    daily_workloads: (sourceDb.workloads || []).length,
    leave_records: (sourceDb.leaves || []).length,
    ot_attendance: (sourceDb.ot || []).length,
    system_settings: 1,
    audit_logs: (sourceDb.auditLogs || []).length,
  };

  const deduplicatedCounts: Record<SupabaseTableName, number> = {
    staff_master: cleanStaff.length,
    daily_workloads: cleanWorkloads.length,
    leave_records: cleanLeaves.length,
    ot_attendance: cleanOt.length,
    system_settings: 1,
    audit_logs: cleanAudits.length,
  };

  return {
    staff: cleanStaff,
    workloads: cleanWorkloads,
    leaves: cleanLeaves,
    ot: cleanOt,
    auditLogs: cleanAudits,
    settings: sourceDb.settings,
    sourceCounts,
    deduplicatedCounts,
    duplicatesRemoved: {
      staff: Math.max(0, sourceCounts.staff_master - cleanStaff.length),
      workloads: Math.max(0, sourceCounts.daily_workloads - cleanWorkloads.length),
      leaves: Math.max(0, sourceCounts.leave_records - cleanLeaves.length),
      ot: Math.max(0, sourceCounts.ot_attendance - cleanOt.length),
    },
  };
}

export async function migrateAppDatabaseToSupabase(
  config: SupabaseConfig,
  sourceDb: AppDatabase,
  onProgress?: (progress: SupabaseMigrationProgress) => void
): Promise<SupabaseMigrationReport> {
  const prepared = prepareDatabaseForMigration(sourceDb);
  const emptyVerified = emptyTableCounts();

  const client = getSupabaseClient(config);
  if (!client) {
    return {
      ok: false,
      sourceCounts: prepared.sourceCounts,
      deduplicatedCounts: prepared.deduplicatedCounts,
      duplicatesRemoved: prepared.duplicatesRemoved,
      verifiedDbCounts: emptyVerified,
      warnings: [],
      error: 'ยังไม่ได้ตั้งค่า Supabase URL หรือ Anon Key',
    };
  }

  const premSubs =
    prepared.settings.premiumSubClinics && prepared.settings.premiumSubClinics.length > 0
      ? prepared.settings.premiumSubClinics
      : [...DEFAULT_PREMIUM_SUB_CLINICS];

  const totalSteps = 7;
  const warnings: string[] = [];

  const upsertChunks = async (
    stepIndex: number,
    table: SupabaseTableName,
    rows: Record<string, any>[],
    onConflict: string
  ): Promise<string | null> => {
    const label = SUPABASE_TABLE_LABELS[table];
    if (rows.length === 0) {
      onProgress?.({
        stepIndex,
        totalSteps,
        table,
        label,
        processed: 0,
        total: 0,
        percent: Math.round((stepIndex / totalSteps) * 100),
      });
      return null;
    }

    for (let i = 0; i < rows.length; i += MIGRATION_CHUNK_SIZE) {
      const chunk = rows.slice(i, i + MIGRATION_CHUNK_SIZE);
      const { error } = await client.from(table).upsert(chunk, { onConflict });
      if (error) {
        return `${label}: ${formatSupabaseError(error)}`;
      }
      const processed = Math.min(rows.length, i + chunk.length);
      onProgress?.({
        stepIndex,
        totalSteps,
        table,
        label,
        processed,
        total: rows.length,
        percent: Math.round(((stepIndex - 1 + processed / rows.length) / totalSteps) * 100),
      });
    }
    return null;
  };

  // Deduplicate by primary key as well as conflict key to prevent PostgreSQL batch-upsert self-collision
  const dedupeRowsByConflict = (
    rows: Record<string, any>[],
    pkField: string,
    uniqueField: string
  ): Record<string, any>[] => {
    const byUnique = new Map<string, Record<string, any>>();
    const byPk = new Map<string, Record<string, any>>();
    for (const r of rows) {
      const uk = String(r[uniqueField] || '').trim();
      const pk = String(r[pkField] || '').trim();
      if (!uk || !pk) continue;
      if (byUnique.has(uk)) continue;
      if (byPk.has(pk)) continue;
      byUnique.set(uk, r);
      byPk.set(pk, r);
    }
    return Array.from(byUnique.values());
  };

  const staffRows = dedupeRowsByConflict(
    prepared.staff.map(staffToSupabaseRow),
    'staff_id',
    'staff_id'
  );
  const err1 = await upsertChunks(1, 'staff_master', staffRows, 'staff_id');
  if (err1) {
    return {
      ok: false,
      sourceCounts: prepared.sourceCounts,
      deduplicatedCounts: prepared.deduplicatedCounts,
      duplicatesRemoved: prepared.duplicatesRemoved,
      verifiedDbCounts: emptyVerified,
      warnings,
      error: err1,
    };
  }

  const workloadRows = dedupeRowsByConflict(
    prepared.workloads.map((w) => workloadToSupabaseRow(w, premSubs)),
    'id',
    'slot_key'
  );
  const err2 = await upsertChunks(2, 'daily_workloads', workloadRows, 'slot_key');
  if (err2) {
    return {
      ok: false,
      sourceCounts: prepared.sourceCounts,
      deduplicatedCounts: prepared.deduplicatedCounts,
      duplicatesRemoved: prepared.duplicatesRemoved,
      verifiedDbCounts: emptyVerified,
      warnings,
      error: err2,
    };
  }

  const leaveRows = dedupeRowsByConflict(
    prepared.leaves.map(leaveToSupabaseRow),
    'id',
    'dedup_key'
  );
  const err3 = await upsertChunks(3, 'leave_records', leaveRows, 'dedup_key');
  if (err3) {
    return {
      ok: false,
      sourceCounts: prepared.sourceCounts,
      deduplicatedCounts: prepared.deduplicatedCounts,
      duplicatesRemoved: prepared.duplicatesRemoved,
      verifiedDbCounts: emptyVerified,
      warnings,
      error: err3,
    };
  }

  const otRows = dedupeRowsByConflict(
    prepared.ot.map(otToSupabaseRow),
    'id',
    'dedup_key'
  );
  const err4 = await upsertChunks(4, 'ot_attendance', otRows, 'dedup_key');
  if (err4) {
    return {
      ok: false,
      sourceCounts: prepared.sourceCounts,
      deduplicatedCounts: prepared.deduplicatedCounts,
      duplicatesRemoved: prepared.duplicatesRemoved,
      verifiedDbCounts: emptyVerified,
      warnings,
      error: err4,
    };
  }

  onProgress?.({
    stepIndex: 5,
    totalSteps,
    table: 'system_settings',
    label: SUPABASE_TABLE_LABELS.system_settings,
    processed: 0,
    total: 1,
    percent: Math.round((4.5 / totalSteps) * 100),
  });
  const settingsRes = await saveSupabaseSettings(config, {
    ...prepared.settings,
    supabaseUrl: config.url,
  });
  if (!settingsRes.ok) {
    return {
      ok: false,
      sourceCounts: prepared.sourceCounts,
      deduplicatedCounts: prepared.deduplicatedCounts,
      duplicatesRemoved: prepared.duplicatesRemoved,
      verifiedDbCounts: emptyVerified,
      warnings,
      error: `${SUPABASE_TABLE_LABELS.system_settings}: ${settingsRes.error || 'บันทึกไม่สำเร็จ'}`,
    };
  }
  onProgress?.({
    stepIndex: 5,
    totalSteps,
    table: 'system_settings',
    label: SUPABASE_TABLE_LABELS.system_settings,
    processed: 1,
    total: 1,
    percent: Math.round((5 / totalSteps) * 100),
  });

  const auditRows = dedupeRowsByConflict(
    prepared.auditLogs.map(auditToSupabaseRow),
    'id',
    'id'
  );
  const err6 = await upsertChunks(6, 'audit_logs', auditRows, 'id');
  if (err6) {
    return {
      ok: false,
      sourceCounts: prepared.sourceCounts,
      deduplicatedCounts: prepared.deduplicatedCounts,
      duplicatesRemoved: prepared.duplicatesRemoved,
      verifiedDbCounts: emptyVerified,
      warnings,
      error: err6,
    };
  }

  onProgress?.({
    stepIndex: 7,
    totalSteps,
    table: 'verify',
    label: 'ตรวจสอบความครบถ้วนของข้อมูลใน Supabase',
    processed: 1,
    total: 1,
    percent: 96,
  });

  const statusAfter = await testSupabaseConnection(config);
  onProgress?.({
    stepIndex: 7,
    totalSteps,
    table: 'verify',
    label: 'ตรวจสอบเสร็จสมบูรณ์',
    processed: 1,
    total: 1,
    percent: 100,
  });

  if (!statusAfter.ok) {
    return {
      ok: false,
      sourceCounts: prepared.sourceCounts,
      deduplicatedCounts: prepared.deduplicatedCounts,
      duplicatesRemoved: prepared.duplicatesRemoved,
      verifiedDbCounts: statusAfter.rowCounts,
      warnings,
      error: statusAfter.error || 'ตรวจสอบข้อมูลหลังย้ายไม่สำเร็จ',
    };
  }

  if (prepared.duplicatesRemoved.workloads > 0) {
    warnings.push(
      `รวม/ตัดรายการภาระงานที่ซ้ำซ้อนออกอัตโนมัติ ${prepared.duplicatesRemoved.workloads} รายการ`
    );
  }
  if (prepared.duplicatesRemoved.leaves > 0) {
    warnings.push(
      `รวม/ตัดรายการวันลาที่ซ้ำซ้อนออกอัตโนมัติ ${prepared.duplicatesRemoved.leaves} รายการ`
    );
  }
  if (prepared.duplicatesRemoved.ot > 0) {
    warnings.push(
      `รวม/ตัดรายการเวร OT ที่ซ้ำซ้อนออกอัตโนมัติ ${prepared.duplicatesRemoved.ot} รายการ`
    );
  }

  return {
    ok: true,
    sourceCounts: prepared.sourceCounts,
    deduplicatedCounts: prepared.deduplicatedCounts,
    duplicatesRemoved: prepared.duplicatesRemoved,
    verifiedDbCounts: statusAfter.rowCounts,
    warnings,
  };
}

// ============================================================================
// Realtime Subscription
// ============================================================================

export function applySupabaseRealtimePayloadToDb(
  currentDb: AppDatabase,
  event: SupabaseRealtimeChangeEvent
): { changed: boolean; needsRefetch: boolean; nextDb: AppDatabase } {
  const evt = String(event.eventType || '').toUpperCase();
  const newRow = event.newRow && typeof event.newRow === 'object' ? event.newRow : null;
  const oldRow = event.oldRow && typeof event.oldRow === 'object' ? event.oldRow : null;
  const premSubs =
    currentDb.settings.premiumSubClinics && currentDb.settings.premiumSubClinics.length > 0
      ? currentDb.settings.premiumSubClinics
      : [...DEFAULT_PREMIUM_SUB_CLINICS];

  if (event.table === 'staff_master') {
    if (evt === 'DELETE') {
      const targetId = String(oldRow?.staff_id || '').trim();
      if (!targetId) return { changed: false, needsRefetch: true, nextDb: currentDb };
      const nextStaff = currentDb.staff.filter((s) => s.staffId !== targetId);
      if (nextStaff.length === currentDb.staff.length) {
        return { changed: false, needsRefetch: false, nextDb: currentDb };
      }
      return { changed: true, needsRefetch: false, nextDb: { ...currentDb, staff: nextStaff } };
    }
    if (!newRow) return { changed: false, needsRefetch: true, nextDb: currentDb };
    const mapped = supabaseRowToStaff(newRow);
    if (!mapped.staffId || !mapped.name) return { changed: false, needsRefetch: false, nextDb: currentDb };
    const idx = currentDb.staff.findIndex((s) => s.staffId === mapped.staffId);
    const nextStaff =
      idx >= 0
        ? currentDb.staff.map((s, i) => (i === idx ? mapped : s))
        : [...currentDb.staff, mapped];
    return { changed: true, needsRefetch: false, nextDb: { ...currentDb, staff: nextStaff } };
  }

  if (event.table === 'daily_workloads') {
    if (evt === 'DELETE') {
      const targetId = String(oldRow?.id || '').trim();
      if (!targetId) return { changed: false, needsRefetch: true, nextDb: currentDb };
      const nextW = currentDb.workloads.filter((w) => w.id !== targetId);
      if (nextW.length === currentDb.workloads.length) {
        return { changed: false, needsRefetch: false, nextDb: currentDb };
      }
      return { changed: true, needsRefetch: false, nextDb: { ...currentDb, workloads: nextW } };
    }
    if (!newRow) return { changed: false, needsRefetch: true, nextDb: currentDb };
    const mapped = supabaseRowToWorkload(newRow, premSubs);
    if (!mapped.id || !mapped.date || !mapped.clinic) {
      return { changed: false, needsRefetch: false, nextDb: currentDb };
    }
    const filtered = currentDb.workloads.filter((w) => w.id !== mapped.id);
    const nextW = deduplicateWorkloads([mapped, ...filtered], premSubs);
    return { changed: true, needsRefetch: false, nextDb: { ...currentDb, workloads: nextW } };
  }

  if (event.table === 'leave_records') {
    if (evt === 'DELETE') {
      const targetId = String(oldRow?.id || '').trim();
      if (!targetId) return { changed: false, needsRefetch: true, nextDb: currentDb };
      const nextL = currentDb.leaves.filter((l) => l.id !== targetId);
      if (nextL.length === currentDb.leaves.length) {
        return { changed: false, needsRefetch: false, nextDb: currentDb };
      }
      return { changed: true, needsRefetch: false, nextDb: { ...currentDb, leaves: nextL } };
    }
    if (!newRow) return { changed: false, needsRefetch: true, nextDb: currentDb };
    const mapped = supabaseRowToLeave(newRow);
    if (!mapped.id || !mapped.staffName) return { changed: false, needsRefetch: false, nextDb: currentDb };
    const filtered = currentDb.leaves.filter((l) => l.id !== mapped.id);
    const nextL = deduplicateLeaves([mapped, ...filtered]);
    return { changed: true, needsRefetch: false, nextDb: { ...currentDb, leaves: nextL } };
  }

  if (event.table === 'ot_attendance') {
    if (evt === 'DELETE') {
      const targetId = String(oldRow?.id || '').trim();
      if (!targetId) return { changed: false, needsRefetch: true, nextDb: currentDb };
      const nextOt = currentDb.ot.filter((o) => o.id !== targetId);
      if (nextOt.length === currentDb.ot.length) {
        return { changed: false, needsRefetch: false, nextDb: currentDb };
      }
      return { changed: true, needsRefetch: false, nextDb: { ...currentDb, ot: nextOt } };
    }
    if (!newRow) return { changed: false, needsRefetch: true, nextDb: currentDb };
    const mapped = supabaseRowToOt(newRow);
    if (!mapped.id || !mapped.staffName) return { changed: false, needsRefetch: false, nextDb: currentDb };
    const idx = currentDb.ot.findIndex((o) => o.id === mapped.id);
    const nextOt =
      idx >= 0 ? currentDb.ot.map((o, i) => (i === idx ? mapped : o)) : [mapped, ...currentDb.ot];
    return { changed: true, needsRefetch: false, nextDb: { ...currentDb, ot: nextOt } };
  }

  if (event.table === 'audit_logs') {
    if (evt === 'DELETE') {
      const targetId = String(oldRow?.id || '').trim();
      if (!targetId) return { changed: false, needsRefetch: false, nextDb: currentDb };
      const nextAud = currentDb.auditLogs.filter((a) => a.id !== targetId);
      return {
        changed: nextAud.length !== currentDb.auditLogs.length,
        needsRefetch: false,
        nextDb: { ...currentDb, auditLogs: nextAud },
      };
    }
    if (!newRow) return { changed: false, needsRefetch: false, nextDb: currentDb };
    const mapped = supabaseRowToAudit(newRow);
    if (!mapped.id) return { changed: false, needsRefetch: false, nextDb: currentDb };
    const filtered = currentDb.auditLogs.filter((a) => a.id !== mapped.id);
    const nextAud = [mapped, ...filtered]
      .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')))
      .slice(0, DEFAULT_AUDIT_LOGS_FETCH_LIMIT);
    return { changed: true, needsRefetch: false, nextDb: { ...currentDb, auditLogs: nextAud } };
  }

  if (event.table === 'system_settings') {
    if (evt === 'DELETE') return { changed: false, needsRefetch: false, nextDb: currentDb };
    const rowKey = String(newRow?.key || '').trim();
    if (rowKey && rowKey !== SETTINGS_ROW_KEY) {
      return { changed: false, needsRefetch: false, nextDb: currentDb };
    }
    const remoteVal =
      newRow?.value && typeof newRow.value === 'object' ? (newRow.value as Partial<SystemSettings>) : null;
    if (!remoteVal) return { changed: false, needsRefetch: true, nextDb: currentDb };
    const mergedSettings: SystemSettings = {
      ...currentDb.settings,
      ...remoteVal,
      storageProvider: currentDb.settings.storageProvider || remoteVal.storageProvider || 'supabase',
      supabaseUrl: currentDb.settings.supabaseUrl || remoteVal.supabaseUrl,
      supabaseAnonKey: currentDb.settings.supabaseAnonKey,
      supabaseLastSyncedAt: currentDb.settings.supabaseLastSyncedAt,
    };
    return { changed: true, needsRefetch: false, nextDb: { ...currentDb, settings: mergedSettings } };
  }

  return { changed: false, needsRefetch: false, nextDb: currentDb };
}

export function subscribeSupabaseRealtime(
  config: SupabaseConfig,
  onTableChange: (event: SupabaseRealtimeChangeEvent) => void
): () => void {
  const client = getSupabaseClient(config);
  if (!client) return () => undefined;

  let channel: RealtimeChannel | null = null;
  const forward = (table: SupabaseTableName) => (payload: any) => {
    onTableChange({
      table,
      eventType: String(payload?.eventType || ''),
      newRow: payload?.new && typeof payload.new === 'object' && Object.keys(payload.new).length > 0 ? payload.new : null,
      oldRow: payload?.old && typeof payload.old === 'object' && Object.keys(payload.old).length > 0 ? payload.old : null,
    });
  };

  try {
    channel = client
      .channel('pcmc-opd-realtime-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'daily_workloads' },
        forward('daily_workloads')
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'leave_records' },
        forward('leave_records')
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'ot_attendance' },
        forward('ot_attendance')
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'staff_master' },
        forward('staff_master')
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'system_settings' },
        forward('system_settings')
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'audit_logs' },
        forward('audit_logs')
      )
      .subscribe();
  } catch {
    // ignore realtime subscribe failure on restricted networks
  }

  return () => {
    if (channel) {
      try {
        void client.removeChannel(channel);
      } catch {
        // ignore unsubscribe errors
      }
    }
  };
}
