import {
  StaffMember,
  StaffPosition,
  StaffStatus,
  DailyWorkload,
  LeaveRecord,
  OTAttendance,
  AuditLogEntry,
  AdminPinEntry,
  SystemSettings,
  WorkShift,
  LeaveType,
  IN_TIME_CLINICS,
  OUT_TIME_CLINICS,
  DEFAULT_PREMIUM_SUB_CLINICS,
  LEAVE_TYPES,
  WorkloadRecordType,
  REFERRAL_CLINIC_NAME,
  formatWorkloadNoteForSheet,
  formatOtWorkClinicForSheet,
  formatOtWorkClinicValue,
  getCanonicalReferralSignature,
  getEffectiveOtHours,
  getEffectiveTotalPt,
  normalizeWorkloadRecord,
  normalizeStaffPosition,
  parseOtWorkClinic,
  parseWorkloadMetaFromSheetNote,
  isOffDutyWorkload,
  getWorkloadOffDutyReason,
  getWorkloadOffDutyStaff,
  getCanonicalOffDutyStaffSignature,
  DEFAULT_OT_COST_CENTER,
  DEFAULT_OT_CONTROLLER_NAME,
  getStaffEmployeeCode,
  isLegacyGeneratedStaffId,
  isValidEmployeeCodeValue,
  DEFAULT_LINE_AUTO_TIME,
  DEFAULT_LINE_GROUP_ID,
  LineAutoReportDayMode,
  LineTargetGroup,
  LineReportSchedule,
  LineReportDayRule,
  DEFAULT_LINE_TARGET_GROUPS,
  DEFAULT_LINE_SCHEDULES,
  normalizeLineTimeString,
  LineSendFormat,
  resolveLineSendFormat,
  DEFAULT_BOOBY_OWNER_NAME,
  normalizeWorkloadDateStr,
  normalizeWorkloadShiftStr,
  deduplicateLeaves,
  isLeaveDuplicateConflict,
  isTrainingLeaveType,
  normalizeLeaveDateStr,
  normalizeLeaveRange,
  normalizeStaffNameKey,
  parseLeavePeriodFromNote,
  isOtDuplicateConflict,
  isExternalOpdOtRecord,
  normalizeClinicNhppdMap,
  ExternalOtStaffPreset,
  normalizeExternalOtStaffPresets,
  normalizeStaffTransfers,
  normalizeOutTimeWeeklySchedule,
  normalizeOpdClosureSettings,
} from '../types';
import {
  DEFAULT_GAS_URL,
  DEFAULT_SPREADSHEET_ID,
  DEFAULT_SPREADSHEET_URL,
  INITIAL_STAFF_LIST,
  INITIAL_WORKLOADS,
  INITIAL_LEAVES,
  INITIAL_OT,
  INITIAL_SETTINGS
} from '../data/mockStaff';

const LEGACY_TYPO_SPREADSHEET_ID = '1eldsoTvmVIDsKo9BJO2_Nvzjnemi805jpla5Qdc1Ys8';
const LEGACY_TYPO_GAS_URL =
  'https://script.google.com/macros/s/AKfycby6HA3-VEtckDuEmppJihqeEFxFlFujzXZsic6Vtl_S7DWqZ4NUMABduHtpQvXjWIdZcQ/exec';

function healDefaultSheetId(raw?: string): string {
  const clean = String(raw || '').trim();
  return clean === LEGACY_TYPO_SPREADSHEET_ID ? DEFAULT_SPREADSHEET_ID : clean;
}

function healDefaultGasUrl(raw?: string): string {
  const clean = String(raw || '').trim();
  return clean === LEGACY_TYPO_GAS_URL ? DEFAULT_GAS_URL : clean;
}
import {
  DEFAULT_PRIMARY_ADMIN_OWNER,
  buildDefaultAdditionalAdminPins,
  buildDefaultUnitAdminPins
} from './adminSecurity';
import {
  isExplicitSheetsOverrideActive,
  isValidSupabaseCredentials,
  resolveAutoSupabaseSettings,
  resolveSupabaseConfig,
  saveLocalSupabaseConfig,
  setExplicitSheetsOverrideFlag,
} from './supabaseConfigStore';

export interface AppDatabase {
  staff: StaffMember[];
  workloads: DailyWorkload[];
  leaves: LeaveRecord[];
  ot: OTAttendance[];
  auditLogs: AuditLogEntry[];
  settings: SystemSettings;
}

const STORAGE_KEY = 'pcmc_opd_system_db_v1';
const STAFF_DIRTY_KEY = 'pcmc_staff_master_dirty_v1';
const SETTINGS_DIRTY_KEY = 'pcmc_settings_dirty_v1';
const WORKLOADS_DIRTY_KEY = 'pcmc_workloads_dirty_v1';
const LEAVES_DIRTY_KEY = 'pcmc_leaves_dirty_v1';
const OT_DIRTY_KEY = 'pcmc_ot_dirty_v1';
const TOMBSTONES_STORAGE_KEY = 'pcmc_deleted_tombstones_v1';
const PENDING_OUTBOX_KEY = 'pcmc_pending_outbox_v1';
const DEMO_PURGED_KEY = 'pcmc_demo_data_purged_v1';
export const REFERRAL_CLINIC_REMOVED_KEY = 'pcmc_referral_clinic_removed_v1';

export function markReferralClinicRemovedByAdmin(removed: boolean): void {
  try {
    if (removed) {
      localStorage.setItem(REFERRAL_CLINIC_REMOVED_KEY, 'true');
    } else {
      localStorage.removeItem(REFERRAL_CLINIC_REMOVED_KEY);
    }
  } catch {
    // ignore
  }
}

function ensureReferralInClinicList(list?: string[]): string[] {
  const base = Array.isArray(list) && list.length > 0 ? [...list] : [...IN_TIME_CLINICS];
  try {
    if (localStorage.getItem(REFERRAL_CLINIC_REMOVED_KEY) === 'true') {
      return base;
    }
  } catch {
    // ignore
  }
  if (!base.includes(REFERRAL_CLINIC_NAME)) {
    base.push(REFERRAL_CLINIC_NAME);
  }
  return base;
}

function encodeWorkloadNoteForSheet(w: DailyWorkload): string {
  const isOffDuty = isOffDutyWorkload(w);
  const offDutyReason = getWorkloadOffDutyReason(w);
  const offDutyStaff = getWorkloadOffDutyStaff(w);
  return formatWorkloadNoteForSheet(w.note, w.referralData, {
    isOffDuty,
    offDutyReason,
    offDutyStaff,
  });
}

function prepareWorkloadForRemote(w: DailyWorkload): DailyWorkload {
  return {
    ...w,
    note: encodeWorkloadNoteForSheet(w),
  };
}

function prepareOtForRemote(o: OTAttendance): OTAttendance {
  return {
    ...o,
    workClinic: formatOtWorkClinicForSheet(o.workClinic, o.hours, o.shift),
    hours: getEffectiveOtHours(o),
  };
}

function buildStaffEmployeeCodesMap(staff: StaffMember[]): Record<string, string> {
  const out: Record<string, string> = {};
  (staff || []).forEach((s) => {
    const code = getStaffEmployeeCode(s);
    if (code && s.name) {
      out[code] = code;
      out[s.name.trim()] = code;
    }
  });
  return out;
}

function prepareStaffForRemote(s: StaffMember): StaffMember {
  const code = getStaffEmployeeCode(s);
  return {
    ...s,
    staffId: code || s.staffId,
    employeeCode: code || undefined,
  };
}

function prepareStaffRowForSheet(s: StaffMember): string[] {
  const code = getStaffEmployeeCode(s);
  return [
    code || s.staffId,
    s.name,
    s.position,
    s.homeClinic,
    s.status,
    s.startDate || '',
    s.endDate || '',
    code,
  ];
}

function hydrateUnifiedStaffAndOt(
  staffList: StaffMember[],
  otList: OTAttendance[],
  extraCodeMap?: Record<string, string> | null
): { staff: StaffMember[]; ot: OTAttendance[] } {
  const otCodeByName = new Map<string, string>();
  (otList || []).forEach((o) => {
    if (o.isExternal) return;
    const name = (o.staffName || '').trim();
    const code = (o.employeeCode || '').trim();
    if (name && isValidEmployeeCodeValue(code) && !otCodeByName.has(name)) {
      otCodeByName.set(name, code);
    }
  });

  const usedStaffIds = new Set<string>();
  const normalizedStaff: StaffMember[] = (staffList || []).map((s) => {
    const cleanName = (s.name || '').trim();
    const rawId = (s.staffId || '').trim();
    const directCode = getStaffEmployeeCode(s);
    const mapCode =
      (rawId && extraCodeMap?.[rawId]) ||
      (cleanName && extraCodeMap?.[cleanName]) ||
      '';
    const otCode = cleanName ? otCodeByName.get(cleanName) || '' : '';

    let chosenCode = '';
    if (isValidEmployeeCodeValue(directCode)) {
      chosenCode = directCode;
    } else if (isValidEmployeeCodeValue(mapCode)) {
      chosenCode = mapCode.trim();
    } else if (isValidEmployeeCodeValue(otCode)) {
      chosenCode = otCode.trim();
    }

    let finalStaffId = rawId || `STF-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    if (chosenCode && !usedStaffIds.has(chosenCode)) {
      finalStaffId = chosenCode;
      usedStaffIds.add(chosenCode);
    } else if (chosenCode) {
      // Keep original unique fallback if another record already claimed this code
      usedStaffIds.add(finalStaffId);
    } else {
      usedStaffIds.add(finalStaffId);
    }

    return {
      ...s,
      staffId: finalStaffId,
      employeeCode: chosenCode || undefined,
      name: cleanName || s.name,
      position: normalizeStaffPosition(s.position),
    };
  });

  const staffCodeByName = new Map<string, string>();
  normalizedStaff.forEach((s) => {
    const code = getStaffEmployeeCode(s);
    const cleanName = (s.name || '').trim();
    if (cleanName && code && !staffCodeByName.has(cleanName)) {
      staffCodeByName.set(cleanName, code);
    }
  });

  const normalizedOt: OTAttendance[] = (otList || []).map((o) => {
    if (o.isExternal) return o;
    const cleanName = (o.staffName || '').trim();
    const matchedCode = cleanName ? staffCodeByName.get(cleanName) || '' : '';
    const existingCode = isValidEmployeeCodeValue(o.employeeCode)
      ? (o.employeeCode || '').trim()
      : '';
    const finalCode = matchedCode || existingCode;
    if (finalCode === (o.employeeCode || '').trim()) return o;
    return {
      ...o,
      ...(finalCode ? { employeeCode: finalCode } : { employeeCode: undefined }),
    };
  });

  return { staff: normalizedStaff, ot: normalizedOt };
}

function parseJsonRecordSafe<T = Record<string, any>>(raw?: string): T | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as T) : null;
  } catch {
    return null;
  }
}

function parseJsonArraySafe<T = any>(raw?: string): T[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

function parseSheetOtRecord(
  r: string[],
  fallbackId: string,
  staffList?: StaffMember[],
  knownOpdClinics?: string[],
  premiumSubClinics?: string[]
): OTAttendance {
  const rawPos = (r[3] || 'RN').trim();
  const shift = String(r[1] || 'นอกเวลาเย็น 16:00-20:00').trim() as WorkShift;
  const rawWorkClinic = String(r[5] || '').trim();
  const parsedClinic = parseOtWorkClinic(rawWorkClinic);
  const cleanWorkClinic = formatOtWorkClinicValue(
    parsedClinic.clinic,
    parsedClinic.amount,
    parsedClinic.periodLabel
  );
  const colHours = Number(r[6]);
  const hours =
    Number.isFinite(colHours) && colHours > 0
      ? colHours
      : parsedClinic.hours;
  const rawCode = String(r[7] || '').trim();
  const staffName = String(r[2] || '').trim();
  const cleanStaffKey = normalizeStaffNameKey(staffName);
  const matchedStaff = staffList?.find((s) => normalizeStaffNameKey(s.name) === cleanStaffKey);
  const matchedStaffCode = getStaffEmployeeCode(matchedStaff);
  const employeeCode = matchedStaffCode || (isValidEmployeeCodeValue(rawCode) ? rawCode : undefined);

  const homeClinic = String(r[4] || '').trim();
  const isLikelyExternal = isExternalOpdOtRecord(
    { staffName, homeClinic },
    staffList,
    knownOpdClinics,
    premiumSubClinics
  );

  const rawDate = String(r[0] || '').trim();
  const normDate = normalizeWorkloadDateStr(rawDate) || rawDate;

  return {
    id: fallbackId,
    date: normDate,
    shift,
    staffName,
    employeeCode,
    position: normalizeStaffPosition(rawPos),
    homeClinic,
    workClinic: cleanWorkClinic,
    ...(hours !== undefined ? { hours } : {}),
    ...(isLikelyExternal ? { isExternal: true, affiliation: homeClinic } : {}),
  };
}

function buildSettingsSheetRows(settings: SystemSettings, staffList?: StaffMember[]): string[][] {
  const rows: string[][] = [
    ['Key', 'Value'],
    ['NHPPD', settings.nhppd.toString()],
    ['Screening_NHPPD', (settings.screeningNhppd ?? 0.1).toString()],
    ['Clinic_NHPPD_Map', JSON.stringify(normalizeClinicNhppdMap(settings.clinicNhppdMap))],
    ['Std_Hr', settings.stdHr.toString()],
    ['Annual_Hr', settings.annualHr.toString()],
    ['Work_Days', settings.workDays.toString()],
    ['Admin_Emails', settings.adminEmails.join(', ')],
    ['In_Time_Clinics', (settings.inTimeClinics || []).join(', ')],
    ['Out_Time_Clinics', (settings.outTimeClinics || []).join(', ')],
    ['Out_Time_Weekly_Schedule', JSON.stringify(normalizeOutTimeWeeklySchedule(settings.outTimeWeeklySchedule))],
    ['Premium_Sub_Clinics', (settings.premiumSubClinics || [...DEFAULT_PREMIUM_SUB_CLINICS]).join(', ')],
    ['Leave_Types', (settings.leaveTypes || [...LEAVE_TYPES]).join(', ')],
    ['Custom_Holidays', JSON.stringify(settings.customHolidays || [])],
    ['Primary_Admin_Owner', settings.primaryAdminOwner || DEFAULT_PRIMARY_ADMIN_OWNER],
    ['Additional_Admin_Pins', JSON.stringify(settings.additionalAdminPins || buildDefaultAdditionalAdminPins())],
    ['Unit_Admin_Pins', JSON.stringify(normalizeUnitAdminPins(settings.unitAdminPins))],
    ['Gas_Web_App_URL', settings.gasUrl || ''],
    ['Default_Cost_Center', (settings.defaultCostCenter || DEFAULT_OT_COST_CENTER).trim()],
    ['Clinic_Cost_Centers', JSON.stringify(settings.clinicCostCenters || {})],
    ['OT_Hourly_Rates', JSON.stringify(settings.otHourlyRates || {})],
    ['OT_Controller_Name', (settings.otControllerName || DEFAULT_OT_CONTROLLER_NAME).trim()],
    ['External_OT_Staff_Presets', JSON.stringify(normalizeExternalOtStaffPresets(settings.externalOtStaffPresets))],
    ['Staff_Transfers', JSON.stringify(normalizeStaffTransfers(settings.staffTransfers))],
    ['OPD_Closure_Settings', JSON.stringify(normalizeOpdClosureSettings(settings.opdClosureSettings))],
    ['Line_Auto_Enabled', settings.lineAutoEnabled ? 'true' : 'false'],
    ['Line_Auto_Time', normalizeLineTimeString(settings.lineAutoTime, DEFAULT_LINE_AUTO_TIME)],
    ['Line_Auto_Report_Day', settings.lineAutoReportDayMode || 'TODAY'],
    ['Line_Auto_Shift', settings.lineAutoShift || 'ในเวลา 08:00-16:00'],
    ['Line_Target_Id', (settings.lineTargetId || DEFAULT_LINE_GROUP_ID).trim()],
    ['Line_Target_Groups', JSON.stringify(settings.lineTargetGroups || DEFAULT_LINE_TARGET_GROUPS)],
    ['Line_Schedules', JSON.stringify(settings.lineSchedules || DEFAULT_LINE_SCHEDULES)],
    ['Line_Send_As_Image', settings.lineSendAsImage !== false ? 'true' : 'false'],
    ['Line_Send_Format', resolveLineSendFormat(settings.lineSendFormat, settings.lineSendAsImage)],
    ['Booby_Owner_Name', (settings.boobyOwnerName || DEFAULT_BOOBY_OWNER_NAME).trim()],
    ['Booby_Owner_User_ID', (settings.boobyOwnerUserId || '').trim()],
    ['Booby_Group_Mention_Only', settings.boobyGroupMentionOnly !== false ? 'true' : 'false'],
    ['Storage_Provider', settings.storageProvider === 'supabase' ? 'supabase' : 'sheets'],
    ['Supabase_URL', (settings.supabaseUrl || '').trim()],
    ['Supabase_Anon_Key', (settings.supabaseAnonKey || '').trim()],
  ];
  const codeMap = buildStaffEmployeeCodesMap(staffList || []);
  if (Object.keys(codeMap).length > 0) {
    rows.push(['Staff_Employee_Codes', JSON.stringify(codeMap)]);
  }
  return rows;
}

export function computeChangedSettingsEntries(
  prevSettings: SystemSettings,
  nextSettings: SystemSettings
): Array<[string, string]> {
  const prevRows = buildSettingsSheetRows(prevSettings).slice(1);
  const nextRows = buildSettingsSheetRows(nextSettings).slice(1);
  const prevMap = new Map<string, string>();
  prevRows.forEach(([k, v]) => {
    if (k) prevMap.set(k, v ?? '');
  });
  const changed: Array<[string, string]> = [];
  nextRows.forEach(([k, v]) => {
    if (!k) return;
    if (prevMap.get(k) !== (v ?? '')) {
      changed.push([k, v ?? '']);
    }
  });
  if (
    typeof nextSettings.adminPin === 'string' &&
    nextSettings.adminPin.trim() &&
    nextSettings.adminPin.trim() !== (prevSettings.adminPin || '').trim()
  ) {
    changed.push(['Admin_Pin', nextSettings.adminPin.trim()]);
  }
  return changed;
}

const isDemoStaffId = (id?: string) => /^STF-\d{3}$/.test((id || '').trim());
const isDemoWorkloadId = (id?: string) => /^WL-\d{3}$/.test((id || '').trim());
const isDemoLeaveId = (id?: string) => /^LV-\d{3}$/.test((id || '').trim());
const isDemoOtId = (id?: string) => /^OT-\d{3}$/.test((id || '').trim());

type DirtyDomain = 'staff' | 'settings' | 'workloads' | 'leaves' | 'ot';

const DIRTY_KEY_MAP: Record<DirtyDomain, string> = {
  staff: STAFF_DIRTY_KEY,
  settings: SETTINGS_DIRTY_KEY,
  workloads: WORKLOADS_DIRTY_KEY,
  leaves: LEAVES_DIRTY_KEY,
  ot: OT_DIRTY_KEY,
};

function readStoredDirtyVersion(storageKey: string): number {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return 0;
    if (raw === 'true') return 1;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

const memDirtyVersions: Record<DirtyDomain, number> = {
  staff: readStoredDirtyVersion(STAFF_DIRTY_KEY),
  settings: readStoredDirtyVersion(SETTINGS_DIRTY_KEY),
  workloads: readStoredDirtyVersion(WORKLOADS_DIRTY_KEY),
  leaves: readStoredDirtyVersion(LEAVES_DIRTY_KEY),
  ot: readStoredDirtyVersion(OT_DIRTY_KEY),
};

function getDomainDirtyVersion(domain: DirtyDomain): number {
  const stored = readStoredDirtyVersion(DIRTY_KEY_MAP[domain]);
  if (stored > memDirtyVersions[domain]) {
    memDirtyVersions[domain] = stored;
  }
  return memDirtyVersions[domain];
}

function markDomainDirty(domain: DirtyDomain): number {
  const next = getDomainDirtyVersion(domain) + 1;
  memDirtyVersions[domain] = next;
  try {
    localStorage.setItem(DIRTY_KEY_MAP[domain], String(next));
  } catch {
    // ignore storage errors; in-memory version still protects current session
  }
  return next;
}

function clearDomainDirty(domain: DirtyDomain, expectedVersion?: number): void {
  const current = getDomainDirtyVersion(domain);
  if (expectedVersion !== undefined && current !== expectedVersion) {
    return;
  }
  memDirtyVersions[domain] = 0;
  try {
    localStorage.removeItem(DIRTY_KEY_MAP[domain]);
  } catch {
    // ignore
  }
}

export const getStaffMasterDirtyVersion = (): number => getDomainDirtyVersion('staff');
export const markStaffMasterDirty = (): number => markDomainDirty('staff');
export const clearStaffMasterDirty = (expectedVersion?: number): void =>
  clearDomainDirty('staff', expectedVersion);
export const isStaffMasterDirty = (): boolean => getDomainDirtyVersion('staff') > 0;

export const getSettingsDirtyVersion = (): number => getDomainDirtyVersion('settings');
export const markSettingsDirty = (): number => markDomainDirty('settings');
export const clearSettingsDirty = (expectedVersion?: number): void =>
  clearDomainDirty('settings', expectedVersion);
export const isSettingsDirty = (): boolean => getDomainDirtyVersion('settings') > 0;

export const getWorkloadsDirtyVersion = (): number => getDomainDirtyVersion('workloads');
export const markWorkloadsDirty = (): number => markDomainDirty('workloads');
export const clearWorkloadsDirty = (expectedVersion?: number): void =>
  clearDomainDirty('workloads', expectedVersion);
export const isWorkloadsDirty = (): boolean => getDomainDirtyVersion('workloads') > 0;

export const getLeavesDirtyVersion = (): number => getDomainDirtyVersion('leaves');
export const markLeavesDirty = (): number => markDomainDirty('leaves');
export const clearLeavesDirty = (expectedVersion?: number): void =>
  clearDomainDirty('leaves', expectedVersion);
export const isLeavesDirty = (): boolean => getDomainDirtyVersion('leaves') > 0;

export const getOtDirtyVersion = (): number => getDomainDirtyVersion('ot');
export const markOtDirty = (): number => markDomainDirty('ot');
export const clearOtDirty = (expectedVersion?: number): void =>
  clearDomainDirty('ot', expectedVersion);
export const isOtDirty = (): boolean => getDomainDirtyVersion('ot') > 0;

interface DeletedTombstonesState {
  workloads: Record<string, number>;
  leaves: Record<string, number>;
  ot: Record<string, number>;
}

const TOMBSTONE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function pruneExpiredTombstones(raw: Partial<DeletedTombstonesState> | null): DeletedTombstonesState {
  const cutoff = Date.now() - TOMBSTONE_TTL_MS;
  const cleanBucket = (bucket: unknown): Record<string, number> => {
    if (!bucket || typeof bucket !== 'object') return {};
    const out: Record<string, number> = {};
    Object.entries(bucket as Record<string, unknown>).forEach(([k, ts]) => {
      const n = Number(ts);
      if (k && Number.isFinite(n) && n >= cutoff) {
        out[k] = n;
      }
    });
    return out;
  };
  return {
    workloads: cleanBucket(raw?.workloads),
    leaves: cleanBucket(raw?.leaves),
    ot: cleanBucket(raw?.ot),
  };
}

let memTombstones: DeletedTombstonesState = (() => {
  try {
    const raw = localStorage.getItem(TOMBSTONES_STORAGE_KEY);
    if (raw) {
      return pruneExpiredTombstones(JSON.parse(raw));
    }
  } catch {
    // ignore
  }
  return { workloads: {}, leaves: {}, ot: {} };
})();

function persistTombstones(): void {
  try {
    localStorage.setItem(TOMBSTONES_STORAGE_KEY, JSON.stringify(memTombstones));
  } catch {
    // ignore
  }
}

export const getDeletedWorkloadKeySet = (): Set<string> => {
  memTombstones = pruneExpiredTombstones(memTombstones);
  return new Set(Object.keys(memTombstones.workloads));
};

export const getDeletedLeaveKeySet = (): Set<string> => {
  memTombstones = pruneExpiredTombstones(memTombstones);
  return new Set(Object.keys(memTombstones.leaves));
};

export const getDeletedOtKeySet = (): Set<string> => {
  memTombstones = pruneExpiredTombstones(memTombstones);
  return new Set(Object.keys(memTombstones.ot));
};

export const recordDeletedWorkloadTombstone = (w: DailyWorkload): void => {
  const key = getWorkloadKey(w);
  memTombstones.workloads[key] = Date.now();
  persistTombstones();
};

export const clearWorkloadTombstone = (w: DailyWorkload): void => {
  const key = getWorkloadKey(w);
  if (key in memTombstones.workloads) {
    delete memTombstones.workloads[key];
    persistTombstones();
  }
};

export const clearAllWorkloadTombstones = (): void => {
  memTombstones.workloads = {};
  persistTombstones();
};

export const recordDeletedLeaveTombstone = (l: LeaveRecord): void => {
  const key = getLeaveKey(l);
  memTombstones.leaves[key] = Date.now();
  persistTombstones();
};

export const clearLeaveTombstone = (l: LeaveRecord): void => {
  const key = getLeaveKey(l);
  if (key in memTombstones.leaves) {
    delete memTombstones.leaves[key];
    persistTombstones();
  }
};

export const clearAllLeaveTombstones = (): void => {
  memTombstones.leaves = {};
  persistTombstones();
};

export const recordDeletedOtTombstone = (o: OTAttendance): void => {
  const key = getOtKey(o);
  memTombstones.ot[key] = Date.now();
  persistTombstones();
};

export const clearOtTombstone = (o: OTAttendance): void => {
  const key = getOtKey(o);
  if (key in memTombstones.ot) {
    delete memTombstones.ot[key];
    persistTombstones();
  }
};

export const clearAllOtTombstones = (): void => {
  memTombstones.ot = {};
  persistTombstones();
};

export const clearAllTombstones = (): void => {
  memTombstones = { workloads: {}, leaves: {}, ot: {} };
  persistTombstones();
};

interface PendingOutboxState {
  workloads: DailyWorkload[];
  leaves: LeaveRecord[];
  ot: OTAttendance[];
  auditLogs: AuditLogEntry[];
}

const emptyPendingOutbox = (): PendingOutboxState => ({
  workloads: [],
  leaves: [],
  ot: [],
  auditLogs: [],
});

let memPendingOutbox: PendingOutboxState = (() => {
  try {
    const raw = localStorage.getItem(PENDING_OUTBOX_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        workloads: Array.isArray(parsed?.workloads) ? parsed.workloads : [],
        leaves: Array.isArray(parsed?.leaves) ? parsed.leaves : [],
        ot: Array.isArray(parsed?.ot) ? parsed.ot : [],
        auditLogs: Array.isArray(parsed?.auditLogs) ? parsed.auditLogs : [],
      };
    }
  } catch {
    // ignore
  }
  return emptyPendingOutbox();
})();

function persistPendingOutbox(): void {
  try {
    localStorage.setItem(PENDING_OUTBOX_KEY, JSON.stringify(memPendingOutbox));
  } catch {
    // ignore storage quota errors
  }
}

function readPendingOutboxFresh(): PendingOutboxState {
  try {
    const raw = localStorage.getItem(PENDING_OUTBOX_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      memPendingOutbox = {
        workloads: Array.isArray(parsed?.workloads) ? parsed.workloads : [],
        leaves: Array.isArray(parsed?.leaves) ? parsed.leaves : [],
        ot: Array.isArray(parsed?.ot) ? parsed.ot : [],
        auditLogs: Array.isArray(parsed?.auditLogs) ? parsed.auditLogs : [],
      };
    }
  } catch {
    // ignore
  }
  return memPendingOutbox;
}

export const getPendingOutboxWorkloads = (): DailyWorkload[] => [
  ...readPendingOutboxFresh().workloads,
];

export const getPendingOutboxLeaves = (): LeaveRecord[] => [
  ...readPendingOutboxFresh().leaves,
];

export const getPendingOutboxOt = (): OTAttendance[] => [
  ...readPendingOutboxFresh().ot,
];

export const getPendingOutboxAuditLogs = (): AuditLogEntry[] => [
  ...readPendingOutboxFresh().auditLogs,
];

const inFlightWorkloadSlotKeys = new Set<string>();
const activeWorkloadAppendPromises = new Set<Promise<unknown>>();

export const isWorkloadSlotInFlight = (w: DailyWorkload): boolean =>
  inFlightWorkloadSlotKeys.has(getWorkloadSlotKey(w));

export const waitForInFlightWorkloadAppends = async (): Promise<void> => {
  if (activeWorkloadAppendPromises.size === 0) return;
  try {
    await Promise.allSettled(Array.from(activeWorkloadAppendPromises));
  } catch {
    // ignore
  }
};

export const enqueuePendingOutboxWorkloads = (items: DailyWorkload[]): void => {
  if (!items || items.length === 0) return;
  const box = readPendingOutboxFresh();
  const seenIds = new Set(box.workloads.map((w) => w.id));
  const seenSlots = new Set(box.workloads.map(getWorkloadSlotKey));
  items.forEach((w) => {
    if (!w) return;
    const slotKey = getWorkloadSlotKey(w);
    if (!seenIds.has(w.id) && !seenSlots.has(slotKey)) {
      seenIds.add(w.id);
      seenSlots.add(slotKey);
      box.workloads.push(w);
    }
  });
  memPendingOutbox = box;
  persistPendingOutbox();
};

export const markWorkloadOutboxSynced = (items: DailyWorkload[]): void => {
  if (!items || items.length === 0) return;
  const box = readPendingOutboxFresh();
  const removeIds = new Set(items.map((w) => w.id).filter(Boolean));
  const removeKeys = new Set(items.map(workloadKey));
  const removeSlots = new Set(items.map(getWorkloadSlotKey));
  box.workloads = box.workloads.filter(
    (w) =>
      !removeIds.has(w.id) &&
      !removeKeys.has(workloadKey(w)) &&
      !removeSlots.has(getWorkloadSlotKey(w))
  );
  memPendingOutbox = box;
  persistPendingOutbox();
};

export const enqueuePendingOutboxLeaves = (items: LeaveRecord[]): void => {
  if (!items || items.length === 0) return;
  const box = readPendingOutboxFresh();
  const seenIds = new Set(box.leaves.map((l) => l.id));
  items.forEach((l) => {
    if (l && !seenIds.has(l.id)) {
      seenIds.add(l.id);
      box.leaves.push(l);
    }
  });
  memPendingOutbox = box;
  persistPendingOutbox();
};

export const markLeaveOutboxSynced = (items: LeaveRecord[]): void => {
  if (!items || items.length === 0) return;
  const box = readPendingOutboxFresh();
  const removeIds = new Set(items.map((l) => l.id).filter(Boolean));
  const removeKeys = new Set(items.map(leaveKey));
  box.leaves = box.leaves.filter(
    (l) => !removeIds.has(l.id) && !removeKeys.has(leaveKey(l))
  );
  memPendingOutbox = box;
  persistPendingOutbox();
};

export const enqueuePendingOutboxOt = (items: OTAttendance[]): void => {
  if (!items || items.length === 0) return;
  const box = readPendingOutboxFresh();
  const seenIds = new Set(box.ot.map((o) => o.id));
  items.forEach((o) => {
    if (o && !seenIds.has(o.id)) {
      seenIds.add(o.id);
      box.ot.push(o);
    }
  });
  memPendingOutbox = box;
  persistPendingOutbox();
};

export const markOtOutboxSynced = (items: OTAttendance[]): void => {
  if (!items || items.length === 0) return;
  const box = readPendingOutboxFresh();
  const removeIds = new Set(items.map((o) => o.id).filter(Boolean));
  const removeKeys = new Set(items.map(otKey));
  box.ot = box.ot.filter((o) => !removeIds.has(o.id) && !removeKeys.has(otKey(o)));
  memPendingOutbox = box;
  persistPendingOutbox();
};

export const enqueuePendingOutboxAuditLogs = (items: AuditLogEntry[]): void => {
  if (!items || items.length === 0) return;
  const box = readPendingOutboxFresh();
  const seenIds = new Set(box.auditLogs.map((a) => a.id));
  items.forEach((a) => {
    if (a && !seenIds.has(a.id)) {
      seenIds.add(a.id);
      box.auditLogs.push(a);
    }
  });
  memPendingOutbox = box;
  persistPendingOutbox();
};

export const markAuditOutboxSynced = (items: AuditLogEntry[]): void => {
  if (!items || items.length === 0) return;
  const box = readPendingOutboxFresh();
  const removeIds = new Set(items.map((a) => a.id).filter(Boolean));
  const removeKeys = new Set(items.map(auditLogKey));
  box.auditLogs = box.auditLogs.filter(
    (a) => !removeIds.has(a.id) && !removeKeys.has(auditLogKey(a))
  );
  memPendingOutbox = box;
  persistPendingOutbox();
};

export const clearAllPendingOutbox = (): void => {
  memPendingOutbox = emptyPendingOutbox();
  persistPendingOutbox();
};

// Short-lived optimistic protection cache (90s TTL):
// Ensures newly saved items remain immediately visible across background syncs
// even after outbox removal, preventing brief flicker/delay if remote read lags.
const RECENT_SAVED_TTL_MS = 90 * 1000;
let recentSavedWorkloads: Array<{ key: string; id: string; item: DailyWorkload; expiresAt: number }> = [];
let recentSavedLeaves: Array<{ key: string; id: string; item: LeaveRecord; expiresAt: number }> = [];
let recentSavedOt: Array<{ key: string; id: string; item: OTAttendance; expiresAt: number }> = [];

function pruneExpiredRecentSaved(): void {
  const now = Date.now();
  recentSavedWorkloads = recentSavedWorkloads.filter((x) => x.expiresAt > now);
  recentSavedLeaves = recentSavedLeaves.filter((x) => x.expiresAt > now);
  recentSavedOt = recentSavedOt.filter((x) => x.expiresAt > now);
}

export const markWorkloadsRecentlySaved = (items: DailyWorkload[]): void => {
  if (!items || items.length === 0) return;
  pruneExpiredRecentSaved();
  const expiresAt = Date.now() + RECENT_SAVED_TTL_MS;
  items.forEach((item) => {
    const key = workloadKey(item);
    recentSavedWorkloads = recentSavedWorkloads.filter((x) => x.key !== key && x.id !== item.id);
    recentSavedWorkloads.unshift({ key, id: item.id, item, expiresAt });
  });
};

export const removeWorkloadRecentlySaved = (item: DailyWorkload): void => {
  const key = workloadKey(item);
  recentSavedWorkloads = recentSavedWorkloads.filter((x) => x.key !== key && x.id !== item.id);
};

export const markLeavesRecentlySaved = (items: LeaveRecord[]): void => {
  if (!items || items.length === 0) return;
  pruneExpiredRecentSaved();
  const expiresAt = Date.now() + RECENT_SAVED_TTL_MS;
  items.forEach((item) => {
    const key = leaveKey(item);
    recentSavedLeaves = recentSavedLeaves.filter((x) => x.key !== key && x.id !== item.id);
    recentSavedLeaves.unshift({ key, id: item.id, item, expiresAt });
  });
};

export const removeLeaveRecentlySaved = (item: LeaveRecord): void => {
  const key = leaveKey(item);
  recentSavedLeaves = recentSavedLeaves.filter((x) => x.key !== key && x.id !== item.id);
};

export const markOtRecentlySaved = (items: OTAttendance[]): void => {
  if (!items || items.length === 0) return;
  pruneExpiredRecentSaved();
  const expiresAt = Date.now() + RECENT_SAVED_TTL_MS;
  items.forEach((item) => {
    const key = otKey(item);
    recentSavedOt = recentSavedOt.filter((x) => x.key !== key && x.id !== item.id);
    recentSavedOt.unshift({ key, id: item.id, item, expiresAt });
  });
};

export const removeOtRecentlySaved = (item: OTAttendance): void => {
  const key = otKey(item);
  recentSavedOt = recentSavedOt.filter((x) => x.key !== key && x.id !== item.id);
};

export const clearAllRecentlySaved = (): void => {
  recentSavedWorkloads = [];
  recentSavedLeaves = [];
  recentSavedOt = [];
};

function pruneOutboxSyncedAgainstRemote(params: {
  remoteWKeys?: Set<string>;
  remoteLKeys?: Set<string>;
  remoteOKeys?: Set<string>;
  remoteAuditKeys?: Set<string>;
}): void {
  const box = readPendingOutboxFresh();
  let changed = false;
  if (params.remoteWKeys && box.workloads.length > 0) {
    const next = box.workloads.filter((w) => !params.remoteWKeys!.has(workloadKey(w)));
    if (next.length !== box.workloads.length) {
      box.workloads = next;
      changed = true;
    }
  }
  if (params.remoteLKeys && box.leaves.length > 0) {
    const next = box.leaves.filter((l) => !params.remoteLKeys!.has(leaveKey(l)));
    if (next.length !== box.leaves.length) {
      box.leaves = next;
      changed = true;
    }
  }
  if (params.remoteOKeys && box.ot.length > 0) {
    const next = box.ot.filter((o) => !params.remoteOKeys!.has(otKey(o)));
    if (next.length !== box.ot.length) {
      box.ot = next;
      changed = true;
    }
  }
  if (params.remoteAuditKeys && box.auditLogs.length > 0) {
    const next = box.auditLogs.filter((a) => !params.remoteAuditKeys!.has(auditLogKey(a)));
    if (next.length !== box.auditLogs.length) {
      box.auditLogs = next;
      changed = true;
    }
  }
  if (changed) {
    memPendingOutbox = box;
    persistPendingOutbox();
  }
}

function normalizeAdditionalAdminPins(raw: unknown): AdminPinEntry[] {
  const defaults = buildDefaultAdditionalAdminPins();
  if (!Array.isArray(raw) || raw.length === 0) return defaults;
  return defaults.map((def, idx) => {
    const found = raw.find((item: any) => item?.id === def.id) || raw[idx];
    return {
      id: def.id,
      ownerName: typeof found?.ownerName === 'string' && found.ownerName.trim()
        ? found.ownerName.trim()
        : def.ownerName,
      pin: typeof found?.pin === 'string' ? found.pin.trim() : '',
      role: 'system',
    };
  });
}

function normalizeUnitAdminPins(raw: unknown): AdminPinEntry[] {
  const defaults = buildDefaultUnitAdminPins();
  if (!Array.isArray(raw) || raw.length === 0) return defaults;
  const cleaned: AdminPinEntry[] = [];
  const seenIds = new Set<string>();
  raw.forEach((item: any, idx: number) => {
    if (!item || typeof item !== 'object') return;
    const rawId = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `unit-custom-${idx + 1}`;
    const id = seenIds.has(rawId) ? `${rawId}-${idx + 1}` : rawId;
    seenIds.add(id);
    const clinic = typeof item.clinic === 'string' ? item.clinic.trim() : '';
    const ownerName =
      typeof item.ownerName === 'string' && item.ownerName.trim()
        ? item.ownerName.trim()
        : clinic
        ? `แอดมิน ${clinic}`
        : `แอดมินหน่วยงาน ${idx + 1}`;
    cleaned.push({
      id,
      ownerName,
      clinic,
      pin: typeof item.pin === 'string' ? item.pin.trim() : '',
      role: 'unit',
    });
  });
  return cleaned.length > 0 ? cleaned : defaults;
}

export const loadLocalDatabase = (): AppDatabase => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const needsDemoPurge = localStorage.getItem(DEMO_PURGED_KEY) !== 'true';

      const rawStaff: StaffMember[] = parsed.staff || INITIAL_STAFF_LIST;
      const migratedStaff = (needsDemoPurge
        ? rawStaff.filter((s) => !isDemoStaffId(s.staffId))
        : rawStaff
      ).map((s: StaffMember) => ({
        ...s,
        position: normalizeStaffPosition(s.position),
        startDate: s.startDate ? normalizeWorkloadDateStr(s.startDate) || s.startDate : undefined,
        endDate: s.endDate ? normalizeWorkloadDateStr(s.endDate) || s.endDate : undefined,
      }));

      const mergedPremiumClinics =
        Array.isArray(parsed.settings?.premiumSubClinics) && parsed.settings.premiumSubClinics.length > 0
          ? parsed.settings.premiumSubClinics
          : INITIAL_SETTINGS.premiumSubClinics || [...DEFAULT_PREMIUM_SUB_CLINICS];

      const rawWorkloads: any[] = parsed.workloads || INITIAL_WORKLOADS;
      const migratedWorkloads = (needsDemoPurge
        ? rawWorkloads.filter((w) => !isDemoWorkloadId(w.id))
        : rawWorkloads
      ).map((w: any) => {
        const adult = Number(w.adultPt) || 0;
        const child = Number(w.childPt) || 0;
        const total = Math.max(Number(w.totalPt) || 0, adult + child);
        return normalizeWorkloadRecord(
          {
            ...w,
            totalPt: total,
            na: w.na !== undefined ? Number(w.na) : Number(w.pca || 0),
          },
          mergedPremiumClinics
        );
      });

      const rawLeaves: any[] = parsed.leaves || INITIAL_LEAVES;
      const migratedLeaves = (needsDemoPurge
        ? rawLeaves.filter((l) => !isDemoLeaveId(l.id))
        : rawLeaves
      ).map((l: any) => {
        const { start, end } = normalizeLeaveRange(l.startDate, l.endDate);
        return {
          ...l,
          startDate: start || String(l.startDate || '').trim(),
          endDate: end || start || String(l.endDate || l.startDate || '').trim(),
          staffName: normalizeStaffNameKey(l.staffName),
          position: normalizeStaffPosition(l.position),
        };
      });

      const rawOt: any[] = parsed.ot || INITIAL_OT;
      const migratedOt = (needsDemoPurge
        ? rawOt.filter((o) => !isDemoOtId(o.id))
        : rawOt
      ).map((o: any) => ({
        ...o,
        date: normalizeWorkloadDateStr(o.date) || String(o.date || '').trim(),
        position: normalizeStaffPosition(o.position),
      }));

      const isUnlinked = Boolean(parsed.settings?.isUnlinked);
      const storedSpreadsheetId =
        typeof parsed.settings?.spreadsheetId === 'string'
          ? healDefaultSheetId(parsed.settings.spreadsheetId)
          : '';
      const rawStoredSpreadsheetUrl =
        typeof parsed.settings?.spreadsheetUrl === 'string' ? parsed.settings.spreadsheetUrl.trim() : '';
      const storedSpreadsheetUrl = rawStoredSpreadsheetUrl.includes(LEGACY_TYPO_SPREADSHEET_ID)
        ? DEFAULT_SPREADSHEET_URL
        : rawStoredSpreadsheetUrl;
      const storedGasUrl =
        typeof parsed.settings?.gasUrl === 'string'
          ? healDefaultGasUrl(parsed.settings.gasUrl)
          : '';

      const mergedSettings: SystemSettings = {
        ...INITIAL_SETTINGS,
        ...(parsed.settings || {}),
        screeningNhppd:
          Number(parsed.settings?.screeningNhppd) > 0
            ? Number(parsed.settings.screeningNhppd)
            : 0.1,
        clinicNhppdMap: normalizeClinicNhppdMap(parsed.settings?.clinicNhppdMap),
        inTimeClinics: ensureReferralInClinicList(
          Array.isArray(parsed.settings?.inTimeClinics) && parsed.settings.inTimeClinics.length > 0
            ? parsed.settings.inTimeClinics
            : INITIAL_SETTINGS.inTimeClinics
        ),
        outTimeClinics:
          Array.isArray(parsed.settings?.outTimeClinics) && parsed.settings.outTimeClinics.length > 0
            ? parsed.settings.outTimeClinics
            : INITIAL_SETTINGS.outTimeClinics,
        outTimeWeeklySchedule: normalizeOutTimeWeeklySchedule(parsed.settings?.outTimeWeeklySchedule),
        premiumSubClinics: mergedPremiumClinics,
        leaveTypes:
          Array.isArray(parsed.settings?.leaveTypes) && parsed.settings.leaveTypes.length > 0
            ? parsed.settings.leaveTypes
            : INITIAL_SETTINGS.leaveTypes,
        customHolidays: Array.isArray(parsed.settings?.customHolidays)
          ? parsed.settings.customHolidays
          : INITIAL_SETTINGS.customHolidays,
        opdClosureSettings: normalizeOpdClosureSettings(parsed.settings?.opdClosureSettings),
        primaryAdminOwner:
          typeof parsed.settings?.primaryAdminOwner === 'string' && parsed.settings.primaryAdminOwner.trim()
            ? parsed.settings.primaryAdminOwner.trim()
            : INITIAL_SETTINGS.primaryAdminOwner || DEFAULT_PRIMARY_ADMIN_OWNER,
        additionalAdminPins: normalizeAdditionalAdminPins(parsed.settings?.additionalAdminPins),
        unitAdminPins: normalizeUnitAdminPins(parsed.settings?.unitAdminPins),
        spreadsheetId: isUnlinked
          ? undefined
          : storedSpreadsheetId || INITIAL_SETTINGS.spreadsheetId,
        spreadsheetUrl: isUnlinked
          ? undefined
          : storedSpreadsheetUrl ||
            (storedSpreadsheetId && storedSpreadsheetId !== INITIAL_SETTINGS.spreadsheetId
              ? `https://docs.google.com/spreadsheets/d/${storedSpreadsheetId}/edit`
              : INITIAL_SETTINGS.spreadsheetUrl),
        gasUrl: isUnlinked
          ? ''
          : parsed.settings?.gasUrl !== undefined
          ? storedGasUrl
          : !storedSpreadsheetId || storedSpreadsheetId === INITIAL_SETTINGS.spreadsheetId
          ? INITIAL_SETTINGS.gasUrl || ''
          : '',
        isUnlinked,
        autoSync: parsed.settings?.autoSync !== undefined ? Boolean(parsed.settings.autoSync) : true,
      };

      const resolvedSettings = resolveAutoSupabaseSettings(mergedSettings);
      const hydratedLocal = hydrateUnifiedStaffAndOt(migratedStaff, migratedOt);

      const cleanDb: AppDatabase = {
        staff: hydratedLocal.staff,
        workloads: deduplicateWorkloads(migratedWorkloads, mergedPremiumClinics),
        leaves: deduplicateLeaves(migratedLeaves),
        ot: hydratedLocal.ot,
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        settings: resolvedSettings,
      };

      if (needsDemoPurge) {
        localStorage.setItem(DEMO_PURGED_KEY, 'true');
        localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanDb));
      }

      return cleanDb;
    } else {
      localStorage.setItem(DEMO_PURGED_KEY, 'true');
    }
  } catch (err) {
    console.error('Error loading local DB:', err);
  }

  return {
    staff: INITIAL_STAFF_LIST,
    workloads: INITIAL_WORKLOADS,
    leaves: INITIAL_LEAVES,
    ot: INITIAL_OT,
    auditLogs: [],
    settings: resolveAutoSupabaseSettings(INITIAL_SETTINGS),
  };
};

export interface ServerTombstones {
  workloads: Record<string, number>;
  leaves: Record<string, number>;
  ot: Record<string, number>;
}

export interface ServerSnapshotResponse {
  ok: boolean;
  version: number;
  updatedAt?: string;
  staleRejected?: boolean;
  unchanged?: boolean;
  db: Partial<AppDatabase>;
  tombstones?: ServerTombstones;
}

export const getAllTombstonesSnapshot = (): ServerTombstones => {
  memTombstones = pruneExpiredTombstones(memTombstones);
  return {
    workloads: { ...memTombstones.workloads },
    leaves: { ...memTombstones.leaves },
    ot: { ...memTombstones.ot },
  };
};

export const applyServerTombstonesLocally = (remoteTombstones?: Partial<ServerTombstones>): void => {
  if (!remoteTombstones) return;
  const cleanRemote = pruneExpiredTombstones(remoteTombstones);
  let changed = false;

  const mergeBucket = (
    target: Record<string, number>,
    src: Record<string, number>
  ) => {
    Object.entries(src).forEach(([k, ts]) => {
      if (!target[k] || ts > target[k]) {
        target[k] = ts;
        changed = true;
      }
    });
  };

  mergeBucket(memTombstones.workloads, cleanRemote.workloads);
  mergeBucket(memTombstones.leaves, cleanRemote.leaves);
  mergeBucket(memTombstones.ot, cleanRemote.ot);

  if (changed) {
    persistTombstones();
  }

  // Prune any outbox or recentSaved entries matching tombstones propagated from another machine
  const box = readPendingOutboxFresh();
  let boxChanged = false;
  const nextBoxW = box.workloads.filter(
    (w) => !(workloadKey(w) in memTombstones.workloads) && !(`id:${w.id}` in memTombstones.workloads)
  );
  if (nextBoxW.length !== box.workloads.length) {
    box.workloads = nextBoxW;
    boxChanged = true;
  }
  const nextBoxL = box.leaves.filter(
    (l) => !(leaveKey(l) in memTombstones.leaves) && !(`id:${l.id}` in memTombstones.leaves)
  );
  if (nextBoxL.length !== box.leaves.length) {
    box.leaves = nextBoxL;
    boxChanged = true;
  }
  const nextBoxO = box.ot.filter(
    (o) => !(otKey(o) in memTombstones.ot) && !(`id:${o.id}` in memTombstones.ot)
  );
  if (nextBoxO.length !== box.ot.length) {
    box.ot = nextBoxO;
    boxChanged = true;
  }
  if (boxChanged) {
    memPendingOutbox = box;
    persistPendingOutbox();
  }

  recentSavedWorkloads = recentSavedWorkloads.filter(
    (x) => !(x.key in memTombstones.workloads) && !(`id:${x.id}` in memTombstones.workloads)
  );
  recentSavedLeaves = recentSavedLeaves.filter(
    (x) => !(x.key in memTombstones.leaves) && !(`id:${x.id}` in memTombstones.leaves)
  );
  recentSavedOt = recentSavedOt.filter(
    (x) => !(x.key in memTombstones.ot) && !(`id:${x.id}` in memTombstones.ot)
  );
};

export const normalizeIncomingServerDb = (
  rawDb: Partial<AppDatabase> | null | undefined,
  fallbackDb: AppDatabase
): AppDatabase => {
  const src = rawDb || {};
  const rawSettings: any = src.settings && typeof src.settings === 'object' ? src.settings : {};
  const mergedPremiumClinics =
    Array.isArray(rawSettings.premiumSubClinics) && rawSettings.premiumSubClinics.length > 0
      ? rawSettings.premiumSubClinics
      : fallbackDb.settings.premiumSubClinics || [...DEFAULT_PREMIUM_SUB_CLINICS];

  const isUnlinked = Boolean(rawSettings.isUnlinked);
  const storedSheetId =
    typeof rawSettings.spreadsheetId === 'string' ? healDefaultSheetId(rawSettings.spreadsheetId) : '';
  const rawStoredSheetUrl =
    typeof rawSettings.spreadsheetUrl === 'string' ? rawSettings.spreadsheetUrl.trim() : '';
  const storedSheetUrl = rawStoredSheetUrl.includes(LEGACY_TYPO_SPREADSHEET_ID)
    ? DEFAULT_SPREADSHEET_URL
    : rawStoredSheetUrl;
  const storedGasUrl =
    typeof rawSettings.gasUrl === 'string' ? healDefaultGasUrl(rawSettings.gasUrl) : '';

  const mergedSettings: SystemSettings = {
    ...INITIAL_SETTINGS,
    ...fallbackDb.settings,
    ...rawSettings,
    screeningNhppd:
      Number(rawSettings.screeningNhppd) > 0
        ? Number(rawSettings.screeningNhppd)
        : fallbackDb.settings.screeningNhppd || 0.1,
    clinicNhppdMap: normalizeClinicNhppdMap(
      rawSettings.clinicNhppdMap ?? fallbackDb.settings.clinicNhppdMap
    ),
    inTimeClinics: ensureReferralInClinicList(
      Array.isArray(rawSettings.inTimeClinics) && rawSettings.inTimeClinics.length > 0
        ? rawSettings.inTimeClinics
        : fallbackDb.settings.inTimeClinics
    ),
    outTimeClinics:
      Array.isArray(rawSettings.outTimeClinics) && rawSettings.outTimeClinics.length > 0
        ? rawSettings.outTimeClinics
        : fallbackDb.settings.outTimeClinics,
    outTimeWeeklySchedule: normalizeOutTimeWeeklySchedule(
      rawSettings.outTimeWeeklySchedule ?? fallbackDb.settings.outTimeWeeklySchedule
    ),
    premiumSubClinics: mergedPremiumClinics,
    leaveTypes:
      Array.isArray(rawSettings.leaveTypes) && rawSettings.leaveTypes.length > 0
        ? rawSettings.leaveTypes
        : fallbackDb.settings.leaveTypes,
    customHolidays: Array.isArray(rawSettings.customHolidays)
      ? rawSettings.customHolidays
      : fallbackDb.settings.customHolidays || [],
    opdClosureSettings: normalizeOpdClosureSettings(
      rawSettings.opdClosureSettings ?? fallbackDb.settings.opdClosureSettings
    ),
    primaryAdminOwner:
      typeof rawSettings.primaryAdminOwner === 'string' && rawSettings.primaryAdminOwner.trim()
        ? rawSettings.primaryAdminOwner.trim()
        : fallbackDb.settings.primaryAdminOwner || DEFAULT_PRIMARY_ADMIN_OWNER,
    additionalAdminPins: normalizeAdditionalAdminPins(
      rawSettings.additionalAdminPins || fallbackDb.settings.additionalAdminPins
    ),
    unitAdminPins: normalizeUnitAdminPins(
      rawSettings.unitAdminPins ?? fallbackDb.settings.unitAdminPins
    ),
    spreadsheetId: isUnlinked
      ? undefined
      : storedSheetId || fallbackDb.settings.spreadsheetId || INITIAL_SETTINGS.spreadsheetId,
    spreadsheetUrl: isUnlinked
      ? undefined
      : storedSheetUrl ||
        (storedSheetId && storedSheetId !== fallbackDb.settings.spreadsheetId
          ? `https://docs.google.com/spreadsheets/d/${storedSheetId}/edit`
          : fallbackDb.settings.spreadsheetUrl || INITIAL_SETTINGS.spreadsheetUrl),
    gasUrl: isUnlinked
      ? ''
      : rawSettings.gasUrl !== undefined
      ? storedGasUrl
      : storedSheetId && storedSheetId !== (fallbackDb.settings.spreadsheetId || INITIAL_SETTINGS.spreadsheetId)
      ? ''
      : fallbackDb.settings.gasUrl ?? INITIAL_SETTINGS.gasUrl ?? '',
    isUnlinked,
    autoSync:
      rawSettings.autoSync !== undefined
        ? Boolean(rawSettings.autoSync)
        : fallbackDb.settings.autoSync !== false,
  };

  const finalNormalizedSettings = resolveAutoSupabaseSettings(mergedSettings, {
    trustRemoteSheetsProvider: rawSettings.storageProvider === 'sheets',
  });
  if (
    finalNormalizedSettings.storageProvider === 'supabase' &&
    finalNormalizedSettings.supabaseUrl &&
    finalNormalizedSettings.supabaseAnonKey
  ) {
    saveLocalSupabaseConfig({
      url: finalNormalizedSettings.supabaseUrl,
      anonKey: finalNormalizedSettings.supabaseAnonKey,
    });
    if (rawSettings.storageProvider === 'supabase') {
      setExplicitSheetsOverrideFlag(false);
    }
  } else if (rawSettings.storageProvider === 'sheets') {
    setExplicitSheetsOverrideFlag(true);
  }

  const rawStaff = Array.isArray(src.staff) ? src.staff : fallbackDb.staff;
  const rawWorkloads = Array.isArray(src.workloads) ? src.workloads : fallbackDb.workloads;
  const rawLeaves = Array.isArray(src.leaves) ? src.leaves : fallbackDb.leaves;
  const rawOt = Array.isArray(src.ot) ? src.ot : fallbackDb.ot;

  const migratedWorkloads = rawWorkloads.map((w: any) => {
    const adult = Number(w.adultPt) || 0;
    const child = Number(w.childPt) || 0;
    const total = Math.max(Number(w.totalPt) || 0, adult + child);
    return normalizeWorkloadRecord(
      {
        ...w,
        totalPt: total,
        na: w.na !== undefined ? Number(w.na) : Number(w.pca || 0),
      },
      mergedPremiumClinics
    );
  });

  const migratedLeaves = rawLeaves.map((l: any) => {
    const { start, end } = normalizeLeaveRange(l.startDate, l.endDate);
    return {
      ...l,
      startDate: start || String(l.startDate || '').trim(),
      endDate: end || start || String(l.endDate || l.startDate || '').trim(),
      staffName: normalizeStaffNameKey(l.staffName),
      position: normalizeStaffPosition(l.position),
    };
  });

  const migratedOt = rawOt.map((o: any) => ({
    ...o,
    date: normalizeWorkloadDateStr(o.date) || String(o.date || '').trim(),
    position: normalizeStaffPosition(o.position),
  }));

  const hydrated = hydrateUnifiedStaffAndOt(
    rawStaff.map((s: StaffMember) => ({
      ...s,
      position: normalizeStaffPosition(s.position),
      startDate: s.startDate ? normalizeWorkloadDateStr(s.startDate) || s.startDate : undefined,
      endDate: s.endDate ? normalizeWorkloadDateStr(s.endDate) || s.endDate : undefined,
    })),
    migratedOt
  );

  return {
    staff: hydrated.staff,
    workloads: deduplicateWorkloads(migratedWorkloads, mergedPremiumClinics),
    leaves: deduplicateLeaves(migratedLeaves),
    ot: hydrated.ot,
    auditLogs: Array.isArray(src.auditLogs) ? src.auditLogs : fallbackDb.auditLogs || [],
    settings: finalNormalizedSettings,
  };
};

let backendAvailableCache: boolean | null = null;

export const isServerBackendAvailable = (): boolean => {
  if (typeof window === 'undefined') return false;
  if (backendAvailableCache === false) return false;
  const host = String(window.location.hostname || '').toLowerCase();
  if (host.endsWith('.github.io')) {
    backendAvailableCache = false;
    return false;
  }
  return true;
};

export const markServerBackendUnavailable = (): void => {
  backendAvailableCache = false;
};

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  timeoutMs: number
): Promise<Response> {
  if (typeof AbortController === 'undefined' || timeoutMs <= 0) {
    return fetch(input, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, {
      ...(init || {}),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export const fetchServerDatabaseSnapshot = async (): Promise<ServerSnapshotResponse | null> => {
  if (!isServerBackendAvailable()) return null;
  try {
    const res = await fetchWithTimeout('/api/db', { cache: 'no-store' }, 6000);
    const contentType = res.headers.get('content-type') || '';
    if (res.status === 404 || res.status === 405 || !contentType.includes('application/json')) {
      markServerBackendUnavailable();
      return null;
    }
    if (!res.ok) return null;
    const data = (await res.json()) as ServerSnapshotResponse;
    if (data && data.ok) {
      backendAvailableCache = true;
      return data;
    }
    return null;
  } catch {
    return null;
  }
};

export const pushServerMutation = async (params: {
  clientId: string;
  action: string;
  payload: any;
}): Promise<ServerSnapshotResponse | null> => {
  if (!isServerBackendAvailable()) return null;
  try {
    const res = await fetchWithTimeout(
      '/api/db/mutate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      },
      8000
    );
    const contentType = res.headers.get('content-type') || '';
    if (res.status === 404 || res.status === 405 || !contentType.includes('application/json')) {
      markServerBackendUnavailable();
      return null;
    }
    if (!res.ok) return null;
    const data = (await res.json()) as ServerSnapshotResponse;
    return data && data.ok ? data : null;
  } catch {
    return null;
  }
};

export const pushServerSync = async (params: {
  clientId: string;
  baseVersion?: number;
  forceOverwrite?: boolean;
  mergeFromRemote?: boolean;
  syncSource?: 'gas' | 'oauth' | 'public' | 'supabase';
  db: AppDatabase;
}): Promise<ServerSnapshotResponse | null> => {
  if (!isServerBackendAvailable()) return null;
  try {
    const res = await fetchWithTimeout(
      '/api/db/sync',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: params.clientId,
          baseVersion: params.baseVersion,
          forceOverwrite: params.forceOverwrite,
          mergeFromRemote: params.mergeFromRemote,
          syncSource: params.syncSource,
          db: params.db,
          tombstones: getAllTombstonesSnapshot(),
        }),
      },
      8000
    );
    const contentType = res.headers.get('content-type') || '';
    if (res.status === 404 || res.status === 405 || !contentType.includes('application/json')) {
      markServerBackendUnavailable();
      return null;
    }
    if (!res.ok) return null;
    const data = (await res.json()) as ServerSnapshotResponse;
    return data && data.ok ? data : null;
  } catch {
    return null;
  }
};

export const saveLocalDatabase = (db: AppDatabase): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (err) {
    console.error('Error saving local DB:', err);
    try {
      const trimmedDb: AppDatabase = {
        ...db,
        auditLogs: (db.auditLogs || []).slice(0, 150),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmedDb));
    } catch (retryErr) {
      console.error('Retry saving trimmed local DB failed:', retryErr);
    }
  }
};

function parseSheetsApiError(errorText: string, defaultPrefix: string): Error {
  let friendlyMsg = '';
  try {
    const parsedErr = JSON.parse(errorText);
    const errMsg = parsedErr?.error?.message || '';
    if (errorText.includes('SERVICE_DISABLED')) {
      friendlyMsg =
        'ยังไม่ได้เปิดใช้งาน Google Sheets API ใน Google Cloud Console กรุณากดเปิดใช้งาน "Google Sheets API" (และ "Google Drive API") ในโปรเจกต์ของคุณ แล้วรอ 1-2 นาทีแล้วลองใหม่อีกครั้ง';
    } else if (parsedErr?.error?.code === 401 || parsedErr?.error?.status === 'UNAUTHENTICATED') {
      friendlyMsg = 'ไม่สามารถซิงค์ผ่านโทเคนเดิมได้ กรุณาใช้ Web App URL (/exec) จาก Code.gs เพื่อซิงค์โดยไม่ต้อง Sign in Google';
    } else if (parsedErr?.error?.code === 403 || parsedErr?.error?.status === 'PERMISSION_DENIED') {
      friendlyMsg = `ไม่มีสิทธิ์เข้าถึง Google Sheets นี้ (${errMsg || 'กรุณาตรวจสอบสิทธิ์การแก้ไขชีท'})`;
    } else if (parsedErr?.error?.code === 404) {
      friendlyMsg = 'ไม่พบ Google Sheets ตามลิงก์/ID ที่ระบุ กรุณาตรวจสอบว่าลิงก์ถูกต้องและไม่ถูกลบ';
    } else if (errMsg) {
      friendlyMsg = `${defaultPrefix}: ${errMsg}`;
    }
  } catch {
    // Fallback
  }
  return new Error(friendlyMsg || `${defaultPrefix}: ${errorText}`);
}

const REQUIRED_SHEETS = [
  'Staff_Master',
  'Daily_Workload',
  'Leave_Records',
  'OT_Attendance',
  'Settings',
  'Audit_Logs',
] as const;

/**
 * Ensures all required tabs exist in an already-linked Google Spreadsheet
 */
export const ensureSpreadsheetTabs = async (
  accessToken: string,
  spreadsheetId: string
): Promise<void> => {
  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=properties.title,sheets.properties.title`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!metaRes.ok) {
    const errText = await metaRes.text();
    throw parseSheetsApiError(errText, 'ไม่สามารถเปิดอ่านข้อมูล Google Sheets');
  }

  const meta = await metaRes.json();
  const existingTitles = new Set<string>(
    (meta.sheets || []).map((s: any) => String(s?.properties?.title || ''))
  );

  const missingSheets = REQUIRED_SHEETS.filter((name) => !existingTitles.has(name));
  if (missingSheets.length > 0) {
    const batchRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: missingSheets.map((title) => ({
            addSheet: {
              properties: {
                title,
                gridProperties: { frozenRowCount: 1 },
              },
            },
          })),
        }),
      }
    );

    if (!batchRes.ok) {
      const errText = await batchRes.text();
      throw parseSheetsApiError(errText, 'สร้างแท็บชีทเพิ่มเติมไม่สำเร็จ');
    }
  }
};

/**
 * Creates a brand-new Google Spreadsheet with the 5 sheets when none is linked yet
 */
export const createGoogleSpreadsheet = async (
  accessToken: string,
  staffList: StaffMember[],
  settings: SystemSettings
): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> => {
  const requestBody = {
    properties: {
      title: 'PCMC_OPD_Database_โรงพยาบาลชลประทาน',
      timeZone: 'Asia/Bangkok',
    },
    sheets: REQUIRED_SHEETS.map((title) => ({
      properties: { title, gridProperties: { frozenRowCount: 1 } },
    })),
  };

  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
  });

  if (!createRes.ok) {
    const errorText = await createRes.text();
    throw parseSheetsApiError(errorText, 'สร้าง Google Sheets ไม่สำเร็จ');
  }

  const createdData = await createRes.json();
  const spreadsheetId = createdData.spreadsheetId;
  const spreadsheetUrl = createdData.spreadsheetUrl;

  const staffRows = staffList.map(prepareStaffRowForSheet);
  const settingsRows = buildSettingsSheetRows(settings, staffList);

  const batchUpdateValues = {
    valueInputOption: 'USER_ENTERED',
    data: [
      {
        range: 'Staff_Master!A1:H',
        values: [
          ['Staff_ID', 'Name', 'Position', 'Home_Clinic', 'Status', 'Start_Date', 'End_Date', 'Employee_Code'],
          ...staffRows,
        ],
      },
      {
        range: 'Daily_Workload!A1:R1',
        values: [
          [
            'Date',
            'Shift',
            'Clinic',
            'Total_Pt',
            'Adult_Pt',
            'Child_Pt',
            'Admit',
            'HN',
            'RN',
            'PN',
            'NA',
            'Clerk',
            'Service_Worker',
            'Note',
            'Reporter',
            'Clinic_Group',
            'Pool_ID',
            'Record_Type',
          ],
        ],
      },
      {
        range: 'Leave_Records!A1:H1',
        values: [['Start_Date', 'End_Date', 'Staff_Name', 'Position', 'Clinic', 'Leave_Type', 'Days', 'Note']],
      },
      {
        range: 'OT_Attendance!A1:H1',
        values: [['Date', 'Shift', 'Staff_Name', 'Position', 'Home_Clinic', 'Work_Clinic', 'Hours', 'Employee_Code']],
      },
      {
        range: `Settings!A1:B${settingsRows.length}`,
        values: settingsRows,
      },
      {
        range: 'Audit_Logs!A1:F1',
        values: [['Timestamp', 'Action', 'Target_Name', 'Summary', 'Reason', 'Edited_By']],
      },
    ],
  };

  const populateRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(batchUpdateValues),
    }
  );

  if (!populateRes.ok) {
    console.warn('Initial data populate warning, spreadsheet created:', spreadsheetId);
  }

  clearStaffMasterDirty();
  return { spreadsheetId, spreadsheetUrl };
};

/**
 * Overwrites Staff_Master sheet cleanly with the latest Admin roster (Add / Delete / Status change)
 */
export const syncStaffMasterToSheet = async (
  accessToken: string,
  spreadsheetId: string,
  staffList: StaffMember[]
): Promise<boolean> => {
  try {
    await ensureSpreadsheetTabs(accessToken, spreadsheetId);

    const bodyRows = staffList.map(prepareStaffRowForSheet);

    const clearRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent('Staff_Master!A2:H')}:clear`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (!clearRes.ok) {
      const errText = await clearRes.text();
      throw parseSheetsApiError(errText, 'ล้างข้อมูลชีท Staff_Master ไม่สำเร็จ');
    }

    if (bodyRows.length > 0) {
      const putRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`Staff_Master!A2:H${bodyRows.length + 1}`)}?valueInputOption=USER_ENTERED`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ values: bodyRows }),
        }
      );
      if (!putRes.ok) {
        const errText = await putRes.text();
        throw parseSheetsApiError(errText, 'บันทึกชีท Staff_Master ไม่สำเร็จ');
      }
    }

    clearStaffMasterDirty();
    return true;
  } catch (err) {
    console.error('Failed to sync Staff_Master:', err);
    return false;
  }
};

export function getWorkloadKey(w: DailyWorkload): string {
  const parsedNote = parseWorkloadMetaFromSheetNote(w.note);
  const effectiveNote = parsedNote.cleanNote;
  const effectiveReferral = w.referralData || parsedNote.referralData;
  const refSig = getCanonicalReferralSignature(effectiveReferral);
  const effectiveIsOffDuty = Boolean(w.isOffDuty) || parsedNote.isOffDuty;
  const effectiveOffReason = (w.offDutyReason || '').trim() || parsedNote.offDutyReason || '';
  const effectiveOffStaff = getWorkloadOffDutyStaff(w);
  const offStaffSig = getCanonicalOffDutyStaffSignature(effectiveOffStaff);
  const parts: Array<string | number> = [
    (w.date || '').trim(),
    (w.shift || '').trim(),
    (w.clinic || '').trim(),
    getEffectiveTotalPt(w),
    Number(w.adultPt || 0),
    Number(w.childPt || 0),
    Number(w.admit || 0),
    Number(w.hn || 0),
    Number(w.rn || 0),
    Number(w.pn || 0),
    Number(w.na !== undefined ? w.na : (w.pca || 0)),
    Number(w.clerk || 0),
    Number(w.serviceWorker || 0),
    effectiveNote,
    (w.reporter || '').trim(),
    (w.clinicGroup || '').trim(),
    (w.recordType || 'STANDARD').trim(),
  ];
  if (refSig) {
    parts.push(refSig);
  }
  if (effectiveIsOffDuty) {
    parts.push(`OFF:${effectiveOffReason}`);
  }
  if (offStaffSig) {
    parts.push(`OFFS:${offStaffSig}`);
  }
  return parts.join('|');
}

export function getWorkloadSlotKey(w: DailyWorkload): string {
  const normDate = normalizeWorkloadDateStr(w?.date) || String(w?.date || '').trim();
  const normShift = normalizeWorkloadShiftStr(w?.shift);
  const normClinic = String(w?.clinic || '').trim();
  const recGroup =
    w?.recordType === 'PREMIUM_SUB' || w?.recordType === 'PREMIUM_POOL'
      ? w.recordType
      : 'STANDARD';
  return `${normDate}|${normShift}|${normClinic}|${recGroup}`;
}

function scoreWorkloadRecord(w: DailyWorkload): number {
  const totalPt = getEffectiveTotalPt(w);
  const admit = Number(w.admit || 0);
  const offDuty = isOffDutyWorkload(w);
  const staffSum =
    Number(w.hn || 0) +
    Number(w.rn || 0) +
    Number(w.pn || 0) +
    Number(w.na !== undefined ? w.na : (w.pca || 0)) +
    Number(w.clerk || 0) +
    Number(w.serviceWorker || 0);
  let score = 0;
  if (totalPt > 0 || admit > 0) score += 100000;
  if (offDuty) score += 50000;
  if (w.lastEditedAt) score += 20000;
  if ((w.note || '').trim()) score += 500;
  if ((w.reporter || '').trim()) score += 100;
  score += totalPt * 10 + admit * 20 + staffSum;
  return score;
}

export function deduplicateWorkloads(
  items: DailyWorkload[],
  premiumSubClinics?: string[]
): DailyWorkload[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const bySlot = new Map<string, DailyWorkload>();
  for (const rawItem of items) {
    if (!rawItem || !rawItem.date || !rawItem.clinic) continue;
    const item = normalizeWorkloadRecord(
      { ...rawItem, totalPt: getEffectiveTotalPt(rawItem) },
      premiumSubClinics
    );
    const slotKey = getWorkloadSlotKey(item);
    const existing = bySlot.get(slotKey);
    if (!existing) {
      bySlot.set(slotKey, item);
      continue;
    }
    const existingEdited = Boolean(existing.lastEditedAt);
    const itemEdited = Boolean(item.lastEditedAt);
    if (itemEdited && !existingEdited) {
      bySlot.set(slotKey, item);
    } else if (itemEdited && existingEdited) {
      const cmp = String(item.lastEditedAt).localeCompare(String(existing.lastEditedAt));
      if (cmp > 0 || (cmp === 0 && scoreWorkloadRecord(item) > scoreWorkloadRecord(existing))) {
        bySlot.set(slotKey, item);
      }
    } else if (!itemEdited && !existingEdited) {
      if (scoreWorkloadRecord(item) > scoreWorkloadRecord(existing)) {
        bySlot.set(slotKey, item);
      }
    }
  }
  return Array.from(bySlot.values());
}

function workloadKey(w: DailyWorkload): string {
  return getWorkloadKey(w);
}

export function getLeaveKey(l: LeaveRecord): string {
  const { start: sDate, end: eDate } = normalizeLeaveRange(l.startDate, l.endDate);
  const isTrain = isTrainingLeaveType(l.leaveType);
  const daysNum = Number(l.days || 1);
  const period = daysNum === 0.5 ? parseLeavePeriodFromNote(l.note) : '';
  return [
    sDate,
    eDate,
    normalizeStaffNameKey(l.staffName),
    isTrain ? 'TRAIN' : 'LEAVE',
    ...(period ? [period] : []),
  ].join('|');
}

function leaveKey(l: LeaveRecord): string {
  return getLeaveKey(l);
}

export function getOtKey(o: OTAttendance): string {
  const parsedClinic = parseOtWorkClinic(o.workClinic);
  const normalizedWorkClinic = formatOtWorkClinicValue(
    parsedClinic.clinic,
    parsedClinic.amount,
    parsedClinic.periodLabel
  );
  const effHours = getEffectiveOtHours(o);
  const normDate = normalizeWorkloadDateStr(o.date) || (o.date || '').trim();
  return [
    normDate,
    (o.shift || '').trim(),
    (o.staffName || '').trim(),
    (o.homeClinic || '').trim(),
    normalizedWorkClinic,
    String(effHours),
  ].join('|');
}

function otKey(o: OTAttendance): string {
  return getOtKey(o);
}

function auditLogKey(a: AuditLogEntry): string {
  return [
    (a.timestamp || '').trim(),
    (a.action || '').trim(),
    (a.targetName || '').trim(),
    (a.reason || '').trim(),
  ].join('|');
}

/**
 * Full 2-way Sync with an existing Google Spreadsheet (never creates a duplicate spreadsheet)
 */
export const syncAllWithGoogleSheet = async (
  accessToken: string,
  spreadsheetId: string,
  db: AppDatabase,
  options?: { pushLocalStaff?: boolean; backupFromPrimaryOnly?: boolean }
): Promise<{
  mergedDb: AppDatabase;
  pushedWorkloads: number;
  pulledWorkloads: number;
  staffCount: number;
  switchedToSupabase?: boolean;
}> => {
  await ensureSpreadsheetTabs(accessToken, spreadsheetId);

  const batchGetRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?ranges=${encodeURIComponent(
      'Staff_Master!A:H'
    )}&ranges=${encodeURIComponent('Daily_Workload!A:R')}&ranges=${encodeURIComponent(
      'Leave_Records!A:H'
    )}&ranges=${encodeURIComponent('OT_Attendance!A:H')}&ranges=${encodeURIComponent(
      'Settings!A:B'
    )}&ranges=${encodeURIComponent('Audit_Logs!A:F')}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!batchGetRes.ok) {
    const errText = await batchGetRes.text();
    throw parseSheetsApiError(errText, 'อ่านข้อมูลจาก Google Sheets ไม่สำเร็จ');
  }

  const batchData = await batchGetRes.json();
  const valueRanges = batchData.valueRanges || [];

  const staffRawRows: string[][] = valueRanges[0]?.values || [];
  const workloadRawRows: string[][] = valueRanges[1]?.values || [];
  const leaveRawRows: string[][] = valueRanges[2]?.values || [];
  const otRawRows: string[][] = valueRanges[3]?.values || [];
  const settingsRawRows: string[][] = valueRanges[4]?.values || [];
  const auditRawRows: string[][] = valueRanges[5]?.values || [];

  const earlySettingsMap: Record<string, string> = {};
  settingsRawRows.slice(1).forEach((r) => {
    if (r[0]) earlySettingsMap[String(r[0]).trim()] = String(r[1] || '').trim();
  });

  // If Sheet Settings already switched to Supabase (and not doing backup export or explicit local override),
  // abort any 2-way write back to Google Sheets and switch client to Supabase immediately.
  if (
    !options?.backupFromPrimaryOnly &&
    !isExplicitSheetsOverrideActive() &&
    String(earlySettingsMap['Storage_Provider'] || '').trim().toLowerCase() === 'supabase'
  ) {
    const discoveredSb = resolveSupabaseConfig({
      ...db.settings,
      supabaseUrl: earlySettingsMap['Supabase_URL'] || db.settings.supabaseUrl,
      supabaseAnonKey: earlySettingsMap['Supabase_Anon_Key'] || db.settings.supabaseAnonKey,
    });
    if (isValidSupabaseCredentials(discoveredSb)) {
      saveLocalSupabaseConfig(discoveredSb);
      setExplicitSheetsOverrideFlag(false);
      return {
        mergedDb: {
          ...db,
          settings: {
            ...db.settings,
            storageProvider: 'supabase',
            supabaseUrl: discoveredSb.url,
            supabaseAnonKey: discoveredSb.anonKey,
            gasUrl: db.settings.gasUrl || earlySettingsMap['Gas_Web_App_URL'] || undefined,
          },
        },
        pushedWorkloads: 0,
        pulledWorkloads: 0,
        staffCount: db.staff.length,
        switchedToSupabase: true,
      };
    }
  }

  // Strict 1-way Backup Export mode when Supabase is primary: overwrite backup tabs cleanly from db without merging old Sheet rows back.
  if (options?.backupFromPrimaryOnly) {
    const premSubs =
      db.settings.premiumSubClinics && db.settings.premiumSubClinics.length > 0
        ? db.settings.premiumSubClinics
        : [...DEFAULT_PREMIUM_SUB_CLINICS];
    const cleanWorkloads = deduplicateWorkloads(db.workloads, premSubs);
    const cleanLeaves = deduplicateLeaves(db.leaves);
    const cleanOt = db.ot;
    const backupSettings: SystemSettings = {
      ...db.settings,
      spreadsheetId,
      spreadsheetUrl:
        db.settings.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
      isUnlinked: false,
    };
    const clearTab = (range: string) =>
      fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:clear`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
    await Promise.all([
      clearTab('Staff_Master!A:H'),
      clearTab('Daily_Workload!A:R'),
      clearTab('Leave_Records!A:H'),
      clearTab('OT_Attendance!A:H'),
      clearTab('Settings!A:B'),
    ]);
    const fullSettingsRows = buildSettingsSheetRows(backupSettings, db.staff);
    const backupWriteData: { range: string; values: (string | number)[][] }[] = [
      {
        range: 'Staff_Master!A1:H',
        values: [
          ['Staff_ID', 'Name', 'Position', 'Home_Clinic', 'Status', 'Start_Date', 'End_Date', 'Employee_Code'],
          ...db.staff.map(prepareStaffRowForSheet),
        ],
      },
      {
        range: 'Daily_Workload!A1:R',
        values: [
          [
            'Date',
            'Shift',
            'Clinic',
            'Total_Pt',
            'Adult_Pt',
            'Child_Pt',
            'Admit',
            'HN',
            'RN',
            'PN',
            'NA',
            'Clerk',
            'Service_Worker',
            'Note',
            'Reporter',
            'Clinic_Group',
            'Pool_ID',
            'Record_Type',
          ],
          ...cleanWorkloads.map((w) => [
            w.date,
            w.shift,
            w.clinic,
            getEffectiveTotalPt(w),
            w.adultPt,
            w.childPt,
            w.admit,
            w.hn,
            w.rn,
            w.pn,
            w.na ?? w.pca ?? 0,
            w.clerk,
            w.serviceWorker,
            encodeWorkloadNoteForSheet(w),
            w.reporter,
            w.clinicGroup || '',
            w.poolId || '',
            w.recordType || 'STANDARD',
          ]),
        ],
      },
      {
        range: 'Leave_Records!A1:H',
        values: [
          ['Start_Date', 'End_Date', 'Staff_Name', 'Position', 'Clinic', 'Leave_Type', 'Days', 'Note'],
          ...cleanLeaves.map((l) => [
            l.startDate,
            l.endDate,
            l.staffName,
            l.position,
            l.clinic,
            l.leaveType,
            l.days,
            l.note || '',
          ]),
        ],
      },
      {
        range: 'OT_Attendance!A1:H',
        values: [
          ['Date', 'Shift', 'Staff_Name', 'Position', 'Home_Clinic', 'Work_Clinic', 'Hours', 'Employee_Code'],
          ...cleanOt.map((o) => [
            o.date,
            o.shift,
            o.staffName,
            o.position,
            o.homeClinic,
            formatOtWorkClinicForSheet(o.workClinic, o.hours, o.shift),
            getEffectiveOtHours(o),
            o.employeeCode || '',
          ]),
        ],
      },
      {
        range: `Settings!A1:B${fullSettingsRows.length}`,
        values: fullSettingsRows,
      },
    ];
    const batchWriteRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: backupWriteData,
        }),
      }
    );
    if (!batchWriteRes.ok) {
      const errText = await batchWriteRes.text();
      throw parseSheetsApiError(errText, 'ส่งออกสำรองข้อมูลไปยัง Google Sheets ไม่สำเร็จ');
    }
    return {
      mergedDb: { ...db, settings: backupSettings },
      pushedWorkloads: cleanWorkloads.length,
      pulledWorkloads: 0,
      staffCount: db.staff.length,
    };
  }

  const remoteStaffCodeMap = parseJsonRecordSafe<Record<string, string>>(
    earlySettingsMap['Staff_Employee_Codes']
  );

  // 1. Parse Staff_Master from sheet
  const sheetStaffRows = staffRawRows
    .slice(1)
    .filter((r) => (r[1] || '').trim().length > 0)
    .map((r, idx): StaffMember => {
      const rawPos = (r[2] || 'RN').trim();
      const pos = normalizeStaffPosition(rawPos);
      const rawStatus = (r[4] || 'Active').trim();
      const status: StaffStatus =
        rawStatus === 'Resigned' || rawStatus === 'Retired' ? rawStatus : 'Active';
      const rawColA = (r[0] || `STF-GS-${idx + 1}`).trim();
      const name = (r[1] || '').trim();
      const colCode = (r[7] || '').trim();
      const prevMatch = db.staff.find((s) => s.staffId === rawColA || s.name.trim() === name);
      const resolvedCode =
        (isValidEmployeeCodeValue(colCode) ? colCode : '') ||
        (!isLegacyGeneratedStaffId(rawColA) ? rawColA : '') ||
        remoteStaffCodeMap?.[rawColA] ||
        remoteStaffCodeMap?.[name] ||
        getStaffEmployeeCode(prevMatch);
      const staffId = isValidEmployeeCodeValue(resolvedCode) ? resolvedCode : rawColA;
      return {
        staffId,
        employeeCode: isValidEmployeeCodeValue(resolvedCode) ? resolvedCode : undefined,
        name,
        position: pos,
        homeClinic: (r[3] || '').trim(),
        status,
        startDate: (r[5] || '').trim() || undefined,
        endDate: (r[6] || '').trim() || undefined,
      };
    });

  const baseFinalStaff =
    isStaffMasterDirty() || options?.pushLocalStaff || sheetStaffRows.length === 0
      ? db.staff
      : sheetStaffRows;

  // 2. Parse Daily_Workload from sheet & merge with local
  const sheetWorkloads: DailyWorkload[] = workloadRawRows
    .slice(1)
    .filter((r) => (r[0] || '').trim() && (r[2] || '').trim())
    .map((r, idx) => {
      const adultPt = Number(r[4] || 0);
      const childPt = Number(r[5] || 0);
      const totalPt = Math.max(Number(r[3] || 0), adultPt + childPt);
      const rawRecordType = String(r[17] || '').trim();
      const recordType: WorkloadRecordType | undefined =
        rawRecordType === 'PREMIUM_POOL' || rawRecordType === 'PREMIUM_SUB' || rawRecordType === 'STANDARD'
          ? rawRecordType
          : undefined;
      return normalizeWorkloadRecord(
        {
          id: `REC-GS-${Date.now()}-${idx}`,
          date: String(r[0] || '').trim(),
          shift: String(r[1] || 'ในเวลา 08:00-16:00').trim() as WorkShift,
          clinic: String(r[2] || '').trim(),
          totalPt,
          adultPt,
          childPt,
          admit: Number(r[6] || 0),
          hn: Number(r[7] || 0),
          rn: Number(r[8] || 0),
          pn: Number(r[9] || 0),
          na: Number(r[10] || 0),
          clerk: Number(r[11] || 0),
          serviceWorker: Number(r[12] || 0),
          note: String(r[13] || '').trim(),
          reporter: String(r[14] || '').trim(),
          clinicGroup: String(r[15] || '').trim() || undefined,
          poolId: String(r[16] || '').trim() || undefined,
          recordType,
        },
        db.settings.premiumSubClinics
      );
    });

  const shouldOverwriteWorkloads = isWorkloadsDirty();
  const sheetWKeys = new Set(sheetWorkloads.map(workloadKey));
  const sheetWSlots = new Set(sheetWorkloads.map(getWorkloadSlotKey));
  const localWKeys = new Set(db.workloads.map(workloadKey));
  pruneOutboxSyncedAgainstRemote({ remoteWKeys: sheetWKeys });

  const workloadsToPush = shouldOverwriteWorkloads
    ? []
    : getPendingOutboxWorkloads().filter(
        (w) =>
          !sheetWKeys.has(workloadKey(w)) &&
          !sheetWSlots.has(getWorkloadSlotKey(w)) &&
          !isWorkloadSlotInFlight(w)
      );
  const workloadsPulled = shouldOverwriteWorkloads
    ? []
    : sheetWorkloads.filter((w) => !localWKeys.has(workloadKey(w)));

  const existingWorkloadQueue = new Map<string, DailyWorkload[]>();
  db.workloads.forEach((w) => {
    const k = workloadKey(w);
    const arr = existingWorkloadQueue.get(k);
    if (arr) arr.push(w);
    else existingWorkloadQueue.set(k, [w]);
  });

  const mergedWorkloads = deduplicateWorkloads(
    shouldOverwriteWorkloads
      ? db.workloads
      : [
          ...workloadsToPush,
          ...sheetWorkloads.map((sw) => {
            const matches = existingWorkloadQueue.get(workloadKey(sw));
            const prev = matches && matches.length > 0 ? matches.shift() : undefined;
            if (!prev) return sw;
            return {
              ...sw,
              id: prev.id,
              lastEditedAt: prev.lastEditedAt,
              lastEditReason: prev.lastEditReason,
              lastEditedBy: prev.lastEditedBy,
            };
          }),
        ],
    db.settings.premiumSubClinics
  ).sort((a, b) => b.date.localeCompare(a.date));

  // 3. Parse Leave_Records from sheet & merge cleanly (Sheet + Pending Outbox)
  const rawSheetLeaves: LeaveRecord[] = leaveRawRows
    .slice(1)
    .filter((r) => (r[0] || '').trim() && (r[2] || '').trim())
    .map((r, idx) => {
      const rawPos = (r[3] || 'RN').trim();
      const { start: sDate, end: eDate } = normalizeLeaveRange(
        String(r[0] || '').trim(),
        String(r[1] || r[0] || '').trim()
      );
      const rawDays = Number(r[6]);
      return {
        id: `LV-GS-${Date.now()}-${idx}`,
        startDate: sDate,
        endDate: eDate,
        staffName: normalizeStaffNameKey(String(r[2] || '').trim()),
        position: normalizeStaffPosition(rawPos),
        clinic: String(r[4] || '').trim(),
        leaveType: (String(r[5] || 'ลาป่วย').trim()) as LeaveType,
        days: Number.isFinite(rawDays) && rawDays > 0 ? rawDays : 1,
        note: String(r[7] || '').trim(),
      };
    });
  const sheetLeaves = deduplicateLeaves(rawSheetLeaves);
  const hasRemoteLeaveDuplicates = rawSheetLeaves.length > sheetLeaves.length;

  const shouldOverwriteLeaves = isLeavesDirty() || hasRemoteLeaveDuplicates;
  const sheetLKeys = new Set(sheetLeaves.map(leaveKey));
  pruneOutboxSyncedAgainstRemote({ remoteLKeys: sheetLKeys });
  const leavesToPush = isLeavesDirty()
    ? []
    : getPendingOutboxLeaves().filter(
        (l) => !sheetLKeys.has(leaveKey(l)) && !sheetLeaves.some((sl) => isLeaveDuplicateConflict(sl, l))
      );

  const existingLeaveQueue = new Map<string, LeaveRecord[]>();
  db.leaves.forEach((l) => {
    const k = leaveKey(l);
    const arr = existingLeaveQueue.get(k);
    if (arr) arr.push(l);
    else existingLeaveQueue.set(k, [l]);
  });

  const mergedLeaves = deduplicateLeaves(
    isLeavesDirty()
      ? db.leaves
      : [
          ...leavesToPush,
          ...sheetLeaves.map((sl) => {
            const matches = existingLeaveQueue.get(leaveKey(sl));
            const prev = matches && matches.length > 0 ? matches.shift() : undefined;
            if (!prev) return sl;
            return {
              ...sl,
              id: prev.id,
              lastEditedAt: prev.lastEditedAt,
              lastEditReason: prev.lastEditReason,
              lastEditedBy: prev.lastEditedBy,
            };
          }),
        ]
  ).sort((a, b) => b.startDate.localeCompare(a.startDate));

  // 4. Parse OT_Attendance from sheet & merge cleanly (Sheet + Pending Outbox)
  const earlyInClinics = earlySettingsMap['In_Time_Clinics']
    ? earlySettingsMap['In_Time_Clinics'].split(',').map((s) => s.trim()).filter(Boolean)
    : db.settings.inTimeClinics;
  const earlyOutClinics = earlySettingsMap['Out_Time_Clinics']
    ? earlySettingsMap['Out_Time_Clinics'].split(',').map((s) => s.trim()).filter(Boolean)
    : db.settings.outTimeClinics;
  const earlyPremiumClinics = earlySettingsMap['Premium_Sub_Clinics']
    ? earlySettingsMap['Premium_Sub_Clinics'].split(',').map((s) => s.trim()).filter(Boolean)
    : db.settings.premiumSubClinics;
  const earlyKnownOpdClinics = Array.from(
    new Set([
      ...(earlyInClinics && earlyInClinics.length > 0 ? earlyInClinics : IN_TIME_CLINICS),
      ...(earlyOutClinics && earlyOutClinics.length > 0 ? earlyOutClinics : OUT_TIME_CLINICS),
      ...(earlyPremiumClinics && earlyPremiumClinics.length > 0
        ? earlyPremiumClinics
        : DEFAULT_PREMIUM_SUB_CLINICS),
    ])
  );
  const sheetOt: OTAttendance[] = otRawRows
    .slice(1)
    .filter((r) => (r[0] || '').trim() && (r[2] || '').trim())
    .map((r, idx) =>
      parseSheetOtRecord(
        r,
        `OT-GS-${Date.now()}-${idx}`,
        baseFinalStaff,
        earlyKnownOpdClinics,
        earlyPremiumClinics
      )
    );

  const shouldOverwriteOt = isOtDirty();
  const sheetOKeys = new Set(sheetOt.map(otKey));
  pruneOutboxSyncedAgainstRemote({ remoteOKeys: sheetOKeys });
  const otToPush = shouldOverwriteOt
    ? []
    : getPendingOutboxOt().filter((o) => !sheetOKeys.has(otKey(o)));

  const existingOtQueue = new Map<string, OTAttendance[]>();
  db.ot.forEach((o) => {
    const k = otKey(o);
    const arr = existingOtQueue.get(k);
    if (arr) arr.push(o);
    else existingOtQueue.set(k, [o]);
  });

  const rawMergedOt = (
    shouldOverwriteOt
      ? db.ot
      : [
          ...otToPush,
          ...sheetOt.map((so) => {
            const matches = existingOtQueue.get(otKey(so));
            const prev = matches && matches.length > 0 ? matches.shift() : undefined;
            if (!prev) return so;
            const mergedIsExt = Boolean(so.isExternal || prev.isExternal);
            return {
              ...so,
              id: prev.id,
              hours: so.hours ?? prev.hours,
              employeeCode: so.employeeCode || prev.employeeCode,
              ...(mergedIsExt
                ? {
                    isExternal: true,
                    affiliation: prev.affiliation || so.affiliation || so.homeClinic,
                  }
                : {}),
              lastEditedAt: prev.lastEditedAt,
              lastEditReason: prev.lastEditReason,
              lastEditedBy: prev.lastEditedBy,
            };
          }),
        ]
  ).sort((a, b) => b.date.localeCompare(a.date));

  const hydratedOAuth = hydrateUnifiedStaffAndOt(baseFinalStaff, rawMergedOt, remoteStaffCodeMap);
  const finalStaff = hydratedOAuth.staff;
  const mergedOt = hydratedOAuth.ot;
  const remoteNeedsStaffIdUpgrade = staffRawRows
    .slice(1)
    .filter((r) => (r[1] || '').trim().length > 0)
    .some((r) => {
      const rawColA = (r[0] || '').trim();
      const rawName = (r[1] || '').trim();
      const rawColH = (r[7] || '').trim();
      const matched = finalStaff.find((s) => s.name.trim() === rawName);
      const targetCode = getStaffEmployeeCode(matched);
      return Boolean(targetCode && (rawColA !== targetCode || rawColH !== targetCode));
    });
  const shouldPushStaff = Boolean(
    options?.pushLocalStaff ||
      isStaffMasterDirty() ||
      sheetStaffRows.length === 0 ||
      remoteNeedsStaffIdUpgrade
  );

  // 4.5 Parse Audit_Logs from sheet & merge with pending outbox audits
  const sheetAuditLogs: AuditLogEntry[] = auditRawRows
    .slice(1)
    .filter((r) => (r[0] || '').trim() && (r[1] || '').trim())
    .map((r, idx) => ({
      id: `AUD-GS-${Date.now()}-${idx}`,
      timestamp: String(r[0] || '').trim(),
      action: String(r[1] || 'แก้ไขวันลา').trim() as AuditLogEntry['action'],
      targetName: String(r[2] || '').trim(),
      summary: String(r[3] || '').trim(),
      reason: String(r[4] || '').trim(),
      editedBy: String(r[5] || '').trim() || undefined,
    }));

  const sheetAuditKeys = new Set(sheetAuditLogs.map(auditLogKey));
  pruneOutboxSyncedAgainstRemote({ remoteAuditKeys: sheetAuditKeys });
  const auditLogsToPush = getPendingOutboxAuditLogs().filter(
    (a) => !sheetAuditKeys.has(auditLogKey(a))
  );
  const existingAuditMap = new Map<string, AuditLogEntry>();
  (db.auditLogs || []).forEach((a) => {
    const k = auditLogKey(a);
    if (!existingAuditMap.has(k)) existingAuditMap.set(k, a);
  });
  const mergedAuditLogs = [
    ...auditLogsToPush,
    ...sheetAuditLogs.map((sa) => {
      const prev = existingAuditMap.get(auditLogKey(sa));
      return prev ? { ...sa, id: prev.id } : sa;
    }),
  ].sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  // 5. Parse or Push Settings
  const settingsMap: Record<string, string> = {};
  settingsRawRows.slice(1).forEach((r) => {
    if (r[0]) settingsMap[String(r[0]).trim()] = String(r[1] || '').trim();
  });

  const settingsDirty = isSettingsDirty();
  const parsedRemoteHolidays = (() => {
    try {
      const raw = settingsMap['Custom_Holidays'];
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore malformed JSON
    }
    return [];
  })();

  const parsedRemoteAdminPins = (() => {
    try {
      const raw = settingsMap['Additional_Admin_Pins'];
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return normalizeAdditionalAdminPins(parsed);
      }
    } catch {
      // ignore malformed JSON
    }
    return null;
  })();

  const parsedRemoteUnitAdminPins = (() => {
    try {
      const raw = settingsMap['Unit_Admin_Pins'];
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return normalizeUnitAdminPins(parsed);
      }
    } catch {
      // ignore malformed JSON
    }
    return null;
  })();

  const finalSettings: SystemSettings = {
    ...db.settings,
    nhppd: settingsDirty
      ? Number(db.settings.nhppd) || 0.4
      : Number(settingsMap['NHPPD']) || Number(db.settings.nhppd) || 0.4,
    screeningNhppd: settingsDirty
      ? Number(db.settings.screeningNhppd) || 0.1
      : Number(settingsMap['Screening_NHPPD']) || Number(db.settings.screeningNhppd) || 0.1,
    clinicNhppdMap: settingsDirty
      ? normalizeClinicNhppdMap(db.settings.clinicNhppdMap)
      : normalizeClinicNhppdMap(
          parseJsonRecordSafe<Record<string, number>>(settingsMap['Clinic_NHPPD_Map']) ||
            db.settings.clinicNhppdMap
        ),
    stdHr: db.settings.stdHr || Number(settingsMap['Std_Hr']) || 7,
    annualHr: db.settings.annualHr || Number(settingsMap['Annual_Hr']) || 2080,
    workDays: db.settings.workDays || Number(settingsMap['Work_Days']) || 245,
    inTimeClinics: ensureReferralInClinicList(
      db.settings.inTimeClinics && db.settings.inTimeClinics.length > 0
        ? db.settings.inTimeClinics
        : settingsMap['In_Time_Clinics']
        ? settingsMap['In_Time_Clinics'].split(',').map((s) => s.trim()).filter(Boolean)
        : [...IN_TIME_CLINICS]
    ),
    outTimeClinics:
      db.settings.outTimeClinics && db.settings.outTimeClinics.length > 0
        ? db.settings.outTimeClinics
        : settingsMap['Out_Time_Clinics']
        ? settingsMap['Out_Time_Clinics'].split(',').map((s) => s.trim()).filter(Boolean)
        : [...OUT_TIME_CLINICS],
    outTimeWeeklySchedule: settingsDirty
      ? normalizeOutTimeWeeklySchedule(db.settings.outTimeWeeklySchedule)
      : settingsMap['Out_Time_Weekly_Schedule'] !== undefined
      ? normalizeOutTimeWeeklySchedule(settingsMap['Out_Time_Weekly_Schedule'])
      : normalizeOutTimeWeeklySchedule(db.settings.outTimeWeeklySchedule),
    premiumSubClinics: settingsDirty
      ? db.settings.premiumSubClinics && db.settings.premiumSubClinics.length > 0
        ? db.settings.premiumSubClinics
        : [...DEFAULT_PREMIUM_SUB_CLINICS]
      : settingsMap['Premium_Sub_Clinics']
      ? settingsMap['Premium_Sub_Clinics'].split(',').map((s) => s.trim()).filter(Boolean)
      : db.settings.premiumSubClinics && db.settings.premiumSubClinics.length > 0
      ? db.settings.premiumSubClinics
      : [...DEFAULT_PREMIUM_SUB_CLINICS],
    leaveTypes:
      db.settings.leaveTypes && db.settings.leaveTypes.length > 0
        ? db.settings.leaveTypes
        : settingsMap['Leave_Types']
        ? settingsMap['Leave_Types'].split(',').map((s) => s.trim()).filter(Boolean)
        : [...LEAVE_TYPES],
    customHolidays: settingsDirty
      ? db.settings.customHolidays || []
      : db.settings.customHolidays && db.settings.customHolidays.length > 0
      ? db.settings.customHolidays
      : parsedRemoteHolidays,
    primaryAdminOwner: settingsDirty
      ? db.settings.primaryAdminOwner || DEFAULT_PRIMARY_ADMIN_OWNER
      : settingsMap['Primary_Admin_Owner'] ||
        db.settings.primaryAdminOwner ||
        DEFAULT_PRIMARY_ADMIN_OWNER,
    additionalAdminPins: settingsDirty
      ? normalizeAdditionalAdminPins(db.settings.additionalAdminPins)
      : parsedRemoteAdminPins || normalizeAdditionalAdminPins(db.settings.additionalAdminPins),
    unitAdminPins: settingsDirty
      ? normalizeUnitAdminPins(db.settings.unitAdminPins)
      : parsedRemoteUnitAdminPins || normalizeUnitAdminPins(db.settings.unitAdminPins),
    gasUrl: settingsDirty
      ? db.settings.gasUrl || ''
      : db.settings.gasUrl || settingsMap['Gas_Web_App_URL'] || '',
    defaultCostCenter: settingsDirty
      ? db.settings.defaultCostCenter || DEFAULT_OT_COST_CENTER
      : settingsMap['Default_Cost_Center'] ||
        db.settings.defaultCostCenter ||
        DEFAULT_OT_COST_CENTER,
    clinicCostCenters: settingsDirty
      ? db.settings.clinicCostCenters || {}
      : parseJsonRecordSafe<Record<string, string>>(settingsMap['Clinic_Cost_Centers']) ||
        db.settings.clinicCostCenters ||
        {},
    otHourlyRates: settingsDirty
      ? db.settings.otHourlyRates || {}
      : parseJsonRecordSafe<Partial<Record<StaffPosition, number>>>(settingsMap['OT_Hourly_Rates']) ||
        db.settings.otHourlyRates ||
        {},
    otControllerName: settingsDirty
      ? db.settings.otControllerName || DEFAULT_OT_CONTROLLER_NAME
      : settingsMap['OT_Controller_Name'] ||
        db.settings.otControllerName ||
        DEFAULT_OT_CONTROLLER_NAME,
    externalOtStaffPresets: settingsDirty
      ? normalizeExternalOtStaffPresets(db.settings.externalOtStaffPresets)
      : normalizeExternalOtStaffPresets(
          settingsMap['External_OT_Staff_Presets'] !== undefined
            ? settingsMap['External_OT_Staff_Presets']
            : db.settings.externalOtStaffPresets
        ),
    staffTransfers: settingsDirty
      ? normalizeStaffTransfers(db.settings.staffTransfers)
      : normalizeStaffTransfers(
          settingsMap['Staff_Transfers'] !== undefined
            ? settingsMap['Staff_Transfers']
            : db.settings.staffTransfers
        ),
    opdClosureSettings: settingsDirty
      ? normalizeOpdClosureSettings(db.settings.opdClosureSettings)
      : normalizeOpdClosureSettings(
          settingsMap['OPD_Closure_Settings'] !== undefined
            ? settingsMap['OPD_Closure_Settings']
            : db.settings.opdClosureSettings
        ),
    lineAutoEnabled: settingsDirty
      ? Boolean(db.settings.lineAutoEnabled)
      : settingsMap['Line_Auto_Enabled'] !== undefined
      ? settingsMap['Line_Auto_Enabled'].toLowerCase() === 'true'
      : Boolean(db.settings.lineAutoEnabled),
    lineAutoTime: normalizeLineTimeString(
      settingsDirty
        ? db.settings.lineAutoTime
        : settingsMap['Line_Auto_Time'] || db.settings.lineAutoTime,
      DEFAULT_LINE_AUTO_TIME
    ),
    lineAutoReportDayMode: ((): LineAutoReportDayMode => {
      const raw = settingsDirty
        ? db.settings.lineAutoReportDayMode
        : settingsMap['Line_Auto_Report_Day'] || db.settings.lineAutoReportDayMode;
      return raw === 'YESTERDAY' || raw === 'LATEST_WITH_DATA' ? raw : 'TODAY';
    })(),
    lineAutoShift: settingsDirty
      ? db.settings.lineAutoShift || 'ในเวลา 08:00-16:00'
      : ((settingsMap['Line_Auto_Shift'] as 'ALL' | WorkShift) ||
          db.settings.lineAutoShift ||
          'ในเวลา 08:00-16:00'),
    lineTargetId: settingsDirty
      ? db.settings.lineTargetId || DEFAULT_LINE_GROUP_ID
      : settingsMap['Line_Target_Id'] !== undefined && settingsMap['Line_Target_Id'] !== ''
      ? settingsMap['Line_Target_Id']
      : db.settings.lineTargetId || DEFAULT_LINE_GROUP_ID,
    lineTargetGroups: settingsDirty
      ? db.settings.lineTargetGroups || DEFAULT_LINE_TARGET_GROUPS
      : parseJsonArraySafe<LineTargetGroup>(settingsMap['Line_Target_Groups']) ||
        db.settings.lineTargetGroups ||
        DEFAULT_LINE_TARGET_GROUPS,
    lineSchedules: ((): LineReportSchedule[] => {
      const rawArr = settingsDirty
        ? db.settings.lineSchedules
        : parseJsonArraySafe<LineReportSchedule>(settingsMap['Line_Schedules']) ||
          db.settings.lineSchedules;
      const list = rawArr && rawArr.length > 0 ? rawArr : DEFAULT_LINE_SCHEDULES;
      return list.map((s) => ({
        ...s,
        time: normalizeLineTimeString(s.time, DEFAULT_LINE_AUTO_TIME),
      }));
    })(),
    lineSendAsImage: settingsDirty
      ? db.settings.lineSendAsImage !== false
      : settingsMap['Line_Send_As_Image'] !== undefined
      ? settingsMap['Line_Send_As_Image'].toLowerCase() !== 'false'
      : db.settings.lineSendAsImage !== false,
    lineSendFormat: settingsDirty
      ? resolveLineSendFormat(db.settings.lineSendFormat, db.settings.lineSendAsImage)
      : resolveLineSendFormat(
          settingsMap['Line_Send_Format'],
          settingsMap['Line_Send_As_Image'] !== undefined
            ? settingsMap['Line_Send_As_Image'].toLowerCase() !== 'false'
            : db.settings.lineSendAsImage
        ),
    lineChannelTokenSet:
      settingsMap['Line_Channel_Token_Set'] !== undefined
        ? settingsMap['Line_Channel_Token_Set'].toLowerCase() === 'true'
        : Boolean(db.settings.lineChannelTokenSet),
    lineLastSentAt:
      settingsMap['Line_Last_Sent_At'] !== undefined
        ? settingsMap['Line_Last_Sent_At']
        : db.settings.lineLastSentAt,
    lineLastSentReportDate:
      settingsMap['Line_Last_Sent_Report_Date'] !== undefined
        ? settingsMap['Line_Last_Sent_Report_Date']
        : db.settings.lineLastSentReportDate,
    lineLastStatus:
      settingsMap['Line_Last_Status'] !== undefined
        ? settingsMap['Line_Last_Status']
        : db.settings.lineLastStatus,
    lineDetectedGroupId:
      settingsMap['Line_Detected_Group_ID'] !== undefined
        ? settingsMap['Line_Detected_Group_ID']
        : db.settings.lineDetectedGroupId,
    lineDetectedGroupName:
      settingsMap['Line_Detected_Group_Name'] !== undefined
        ? settingsMap['Line_Detected_Group_Name']
        : db.settings.lineDetectedGroupName,
    boobyOwnerName: settingsDirty
      ? db.settings.boobyOwnerName || DEFAULT_BOOBY_OWNER_NAME
      : settingsMap['Booby_Owner_Name'] || db.settings.boobyOwnerName || DEFAULT_BOOBY_OWNER_NAME,
    boobyOwnerUserId: settingsDirty
      ? db.settings.boobyOwnerUserId || ''
      : settingsMap['Booby_Owner_User_ID'] !== undefined
      ? settingsMap['Booby_Owner_User_ID']
      : db.settings.boobyOwnerUserId || '',
    boobyGroupMentionOnly: settingsDirty
      ? db.settings.boobyGroupMentionOnly !== false
      : settingsMap['Booby_Group_Mention_Only'] !== undefined
      ? settingsMap['Booby_Group_Mention_Only'].toLowerCase() !== 'false'
      : db.settings.boobyGroupMentionOnly !== false,
    ...((): Partial<SystemSettings> => {
      const remoteProv = (settingsMap['Storage_Provider'] || '').trim().toLowerCase();
      const remoteSbUrl = (settingsMap['Supabase_URL'] || '').trim().replace(/\/+$/, '');
      const remoteSbKey = (settingsMap['Supabase_Anon_Key'] || '').trim();
      const resolvedCfg = resolveSupabaseConfig({
        ...db.settings,
        ...(remoteSbUrl ? { supabaseUrl: remoteSbUrl } : {}),
        ...(remoteSbKey ? { supabaseAnonKey: remoteSbKey } : {}),
      });
      if (
        !settingsDirty &&
        remoteProv === 'sheets'
      ) {
        setExplicitSheetsOverrideFlag(true);
        return {
          storageProvider: 'sheets' as const,
          ...(resolvedCfg.url ? { supabaseUrl: resolvedCfg.url } : {}),
          ...(resolvedCfg.anonKey ? { supabaseAnonKey: resolvedCfg.anonKey } : {}),
        };
      }
      if (
        !settingsDirty &&
        !isExplicitSheetsOverrideActive() &&
        remoteProv === 'supabase' &&
        isValidSupabaseCredentials(resolvedCfg)
      ) {
        saveLocalSupabaseConfig(resolvedCfg);
        return {
          storageProvider: 'supabase',
          supabaseUrl: resolvedCfg.url,
          supabaseAnonKey: resolvedCfg.anonKey,
        };
      }
      return {
        ...(db.settings.storageProvider ? { storageProvider: db.settings.storageProvider } : {}),
        ...(resolvedCfg.url ? { supabaseUrl: resolvedCfg.url } : {}),
        ...(resolvedCfg.anonKey ? { supabaseAnonKey: resolvedCfg.anonKey } : {}),
      };
    })(),
  };

  // 6. Push headers + updated tabs back to Google Sheets cleanly
  const writeData: { range: string; values: (string | number)[][] }[] = [];

  if (shouldPushStaff) {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Staff_Master!A:H:clear`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    writeData.push({
      range: 'Staff_Master!A1:H',
      values: [
        ['Staff_ID', 'Name', 'Position', 'Home_Clinic', 'Status', 'Start_Date', 'End_Date', 'Employee_Code'],
        ...finalStaff.map(prepareStaffRowForSheet),
      ],
    });
  }

  if (shouldOverwriteWorkloads) {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Daily_Workload!A:R:clear`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    writeData.push({
      range: 'Daily_Workload!A1:R',
      values: [
        [
          'Date',
          'Shift',
          'Clinic',
          'Total_Pt',
          'Adult_Pt',
          'Child_Pt',
          'Admit',
          'HN',
          'RN',
          'PN',
          'NA',
          'Clerk',
          'Service_Worker',
          'Note',
          'Reporter',
          'Clinic_Group',
          'Pool_ID',
          'Record_Type',
        ],
        ...mergedWorkloads.map((w) => [
          w.date,
          w.shift,
          w.clinic,
          getEffectiveTotalPt(w),
          w.adultPt,
          w.childPt,
          w.admit,
          w.hn,
          w.rn,
          w.pn,
          w.na ?? w.pca ?? 0,
          w.clerk,
          w.serviceWorker,
          encodeWorkloadNoteForSheet(w),
          w.reporter,
          w.clinicGroup || '',
          w.poolId || '',
          w.recordType || 'STANDARD',
        ]),
      ],
    });
  } else if (workloadRawRows.length === 0) {
    writeData.push({
      range: 'Daily_Workload!A1:R1',
      values: [
        [
          'Date',
          'Shift',
          'Clinic',
          'Total_Pt',
          'Adult_Pt',
          'Child_Pt',
          'Admit',
          'HN',
          'RN',
          'PN',
          'NA',
          'Clerk',
          'Service_Worker',
          'Note',
          'Reporter',
          'Clinic_Group',
          'Pool_ID',
          'Record_Type',
        ],
      ],
    });
  }

  if (shouldOverwriteLeaves) {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Leave_Records!A:H:clear`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    writeData.push({
      range: 'Leave_Records!A1:H',
      values: [
        ['Start_Date', 'End_Date', 'Staff_Name', 'Position', 'Clinic', 'Leave_Type', 'Days', 'Note'],
        ...mergedLeaves.map((l) => [
          l.startDate,
          l.endDate,
          l.staffName,
          l.position,
          l.clinic,
          l.leaveType,
          l.days,
          l.note || '',
        ]),
      ],
    });
  } else if (leaveRawRows.length === 0) {
    writeData.push({
      range: 'Leave_Records!A1:H1',
      values: [['Start_Date', 'End_Date', 'Staff_Name', 'Position', 'Clinic', 'Leave_Type', 'Days', 'Note']],
    });
  }

  if (shouldOverwriteOt) {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/OT_Attendance!A:H:clear`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    writeData.push({
      range: 'OT_Attendance!A1:H',
      values: [
        ['Date', 'Shift', 'Staff_Name', 'Position', 'Home_Clinic', 'Work_Clinic', 'Hours', 'Employee_Code'],
        ...mergedOt.map((o) => [
          o.date,
          o.shift,
          o.staffName,
          o.position,
          o.homeClinic,
          formatOtWorkClinicForSheet(o.workClinic, o.hours, o.shift),
          getEffectiveOtHours(o),
          o.employeeCode || '',
        ]),
      ],
    });
  } else if (otRawRows.length === 0) {
    writeData.push({
      range: 'OT_Attendance!A1:H1',
      values: [['Date', 'Shift', 'Staff_Name', 'Position', 'Home_Clinic', 'Work_Clinic', 'Hours', 'Employee_Code']],
    });
  }

  if (auditRawRows.length === 0) {
    writeData.push({
      range: 'Audit_Logs!A1:F1',
      values: [['Timestamp', 'Action', 'Target_Name', 'Summary', 'Reason', 'Edited_By']],
    });
  }

  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Settings!A:B:clear`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const fullSettingsRows = buildSettingsSheetRows(finalSettings, finalStaff);
  writeData.push({
    range: `Settings!A1:B${fullSettingsRows.length}`,
    values: fullSettingsRows,
  });

  if (writeData.length > 0) {
    const batchWriteRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: writeData,
        }),
      }
    );
    if (!batchWriteRes.ok) {
      const errText = await batchWriteRes.text();
      throw parseSheetsApiError(errText, 'อัปเดตข้อมูลไปยัง Google Sheets ไม่สำเร็จ');
    }
  }

  // Append missing local transaction rows
  if (workloadsToPush.length > 0) {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Daily_Workload!A1:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          values: workloadsToPush.map((w) => [
            w.date,
            w.shift,
            w.clinic,
            getEffectiveTotalPt(w),
            w.adultPt,
            w.childPt,
            w.admit,
            w.hn,
            w.rn,
            w.pn,
            w.na ?? w.pca ?? 0,
            w.clerk,
            w.serviceWorker,
            encodeWorkloadNoteForSheet(w),
            w.reporter,
            w.clinicGroup || '',
            w.poolId || '',
            w.recordType || 'STANDARD',
          ]),
        }),
      }
    );
  }

  if (leavesToPush.length > 0) {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Leave_Records!A1:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          values: leavesToPush.map((l) => [
            l.startDate,
            l.endDate,
            l.staffName,
            l.position,
            l.clinic,
            l.leaveType,
            l.days,
            l.note || '',
          ]),
        }),
      }
    );
  }

  if (otToPush.length > 0) {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/OT_Attendance!A1:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          values: otToPush.map((o) => [
            o.date,
            o.shift,
            o.staffName,
            o.position,
            o.homeClinic,
            formatOtWorkClinicForSheet(o.workClinic, o.hours, o.shift),
            getEffectiveOtHours(o),
            o.employeeCode || '',
          ]),
        }),
      }
    );
  }

  if (auditLogsToPush.length > 0) {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Audit_Logs!A1:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          values: auditLogsToPush.map((a) => [
            a.timestamp,
            a.action,
            a.targetName,
            a.summary,
            a.reason,
            a.editedBy || '',
          ]),
        }),
      }
    );
  }

  clearStaffMasterDirty();
  clearSettingsDirty();
  clearWorkloadsDirty();
  clearLeavesDirty();
  clearOtDirty();
  if (workloadsToPush.length > 0) markWorkloadOutboxSynced(workloadsToPush);
  if (leavesToPush.length > 0) markLeaveOutboxSynced(leavesToPush);
  if (otToPush.length > 0) markOtOutboxSynced(otToPush);
  if (auditLogsToPush.length > 0) markAuditOutboxSynced(auditLogsToPush);
  if (shouldOverwriteWorkloads) clearAllWorkloadTombstones();
  if (shouldOverwriteLeaves) clearAllLeaveTombstones();
  if (shouldOverwriteOt) clearAllOtTombstones();

  return {
    mergedDb: {
      staff: finalStaff,
      workloads: mergedWorkloads,
      leaves: mergedLeaves,
      ot: mergedOt,
      auditLogs: mergedAuditLogs,
      settings: finalSettings,
    },
    pushedWorkloads: workloadsToPush.length,
    pulledWorkloads: workloadsPulled.length,
    staffCount: finalStaff.length,
  };
};

export interface OAuthAppendResult {
  ok: boolean;
  appended: number;
  skippedDuplicates: number;
  duplicateConflict?: boolean;
  duplicateLabels?: string[];
  error?: string;
}

/**
 * Appends a daily workload entry to Google Sheets with pre-append slot duplicate verification
 */
export const appendDailyWorkloadToSheetDetailed = async (
  accessToken: string,
  spreadsheetId: string,
  entryOrEntries: DailyWorkload | DailyWorkload[]
): Promise<OAuthAppendResult> => {
  try {
    const rawEntries = Array.isArray(entryOrEntries) ? entryOrEntries : [entryOrEntries];
    if (rawEntries.length === 0) return { ok: true, appended: 0, skippedDuplicates: 0 };

    // Read existing sheet rows to prevent same-date/shift/clinic duplicate inserts
    const getRes = await fetchWithTimeout(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent('Daily_Workload!A:R')}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
      15000
    );
    if (!getRes.ok) {
      return {
        ok: false,
        appended: 0,
        skippedDuplicates: 0,
        error: parseSheetsApiError(await getRes.text(), 'ตรวจสอบข้อมูลเดิมใน Daily_Workload ไม่สำเร็จ').message,
      };
    }
    const getData = await getRes.json();
    const existingWorkloads = parseRemoteWorkloadsOnly((getData.values || []).slice(1));
    const existingSlotMap = new Map<string, DailyWorkload>();
    existingWorkloads.forEach((w) => {
      const slot = getWorkloadSlotKey(w);
      if (!existingSlotMap.has(slot)) existingSlotMap.set(slot, w);
    });

    const toAppend: DailyWorkload[] = [];
    const seenBatchSlots = new Set<string>();
    const duplicateLabels: string[] = [];
    let skippedDuplicates = 0;

    for (const entry of rawEntries) {
      const slot = getWorkloadSlotKey(entry);
      const existing = existingSlotMap.get(slot);
      if (existing || seenBatchSlots.has(slot)) {
        skippedDuplicates += 1;
        duplicateLabels.push(
          existing
            ? `${entry.clinic} (ผู้ป่วย ${getEffectiveTotalPt(existing)} คน • รายงานโดย ${existing.reporter || '-'})`
            : entry.clinic
        );
        continue;
      }
      seenBatchSlots.add(slot);
      toAppend.push(entry);
    }

    if (toAppend.length === 0) {
      return {
        ok: false,
        appended: 0,
        skippedDuplicates,
        duplicateConflict: true,
        duplicateLabels,
        error: `ไม่สามารถบันทึกซ้ำได้: ${duplicateLabels.join(', ')} มีข้อมูลในวันและกะเวลาเดียวกันแล้วใน Google Sheets`,
      };
    }

    const rows = toAppend.map((entry) => [
      normalizeWorkloadDateStr(entry.date) || entry.date,
      normalizeWorkloadShiftStr(entry.shift) || entry.shift,
      entry.clinic,
      getEffectiveTotalPt(entry),
      entry.adultPt,
      entry.childPt,
      entry.admit,
      entry.hn,
      entry.rn,
      entry.pn,
      entry.na ?? entry.pca ?? 0,
      entry.clerk,
      entry.serviceWorker,
      encodeWorkloadNoteForSheet(entry),
      entry.reporter,
      entry.clinicGroup || '',
      entry.poolId || '',
      entry.recordType || 'STANDARD',
    ]);

    const res = await fetchWithTimeout(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Daily_Workload!A1:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: rows }),
      },
      20000
    );
    if (!res.ok) {
      return {
        ok: false,
        appended: 0,
        skippedDuplicates,
        error: parseSheetsApiError(await res.text(), 'บันทึก Daily_Workload ไม่สำเร็จ').message,
      };
    }
    return { ok: true, appended: toAppend.length, skippedDuplicates, duplicateLabels };
  } catch (err: any) {
    console.error('Failed to append daily workload to sheet:', err);
    return { ok: false, appended: 0, skippedDuplicates: 0, error: String(err?.message || err || 'Network error') };
  }
};

export const appendDailyWorkloadToSheet = async (
  accessToken: string,
  spreadsheetId: string,
  entryOrEntries: DailyWorkload | DailyWorkload[]
): Promise<boolean> => {
  const res = await appendDailyWorkloadToSheetDetailed(accessToken, spreadsheetId, entryOrEntries);
  return res.ok;
};

/**
 * Appends a leave record to Google Sheets with pre-append duplicate verification
 */
export const appendLeaveToSheetDetailed = async (
  accessToken: string,
  spreadsheetId: string,
  leave: LeaveRecord
): Promise<OAuthAppendResult> => {
  try {
    const getRes = await fetchWithTimeout(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent('Leave_Records!A:H')}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
      15000
    );
    if (!getRes.ok) {
      return {
        ok: false,
        appended: 0,
        skippedDuplicates: 0,
        error: parseSheetsApiError(await getRes.text(), 'ตรวจสอบข้อมูลเดิมใน Leave_Records ไม่สำเร็จ').message,
      };
    }
    const getData = await getRes.json();
    const existingLeaves = parseRemoteLeavesOnly((getData.values || []).slice(1));
    if (existingLeaves.some((ex) => isLeaveDuplicateConflict(ex, leave))) {
      return {
        ok: false,
        appended: 0,
        skippedDuplicates: 1,
        duplicateConflict: true,
        duplicateLabels: [leave.staffName],
        error: `ไม่สามารถบันทึกซ้ำได้: ${leave.staffName} มีรายการลาซ้ำซ้อนในวันที่เลือกแล้วใน Google Sheets`,
      };
    }

    const sDate = normalizeLeaveDateStr(leave.startDate) || leave.startDate;
    const eDate = normalizeLeaveDateStr(leave.endDate || leave.startDate) || sDate;
    const row = [
      sDate,
      eDate,
      normalizeStaffNameKey(leave.staffName),
      leave.position,
      leave.clinic,
      leave.leaveType,
      leave.days,
      leave.note || '',
    ];

    const res = await fetchWithTimeout(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Leave_Records!A1:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: [row] }),
      },
      20000
    );
    if (!res.ok) {
      return {
        ok: false,
        appended: 0,
        skippedDuplicates: 0,
        error: parseSheetsApiError(await res.text(), 'บันทึก Leave_Records ไม่สำเร็จ').message,
      };
    }
    return { ok: true, appended: 1, skippedDuplicates: 0 };
  } catch (err: any) {
    console.error('Failed to append leave to sheet:', err);
    return { ok: false, appended: 0, skippedDuplicates: 0, error: String(err?.message || err || 'Network error') };
  }
};

export const appendLeaveToSheet = async (
  accessToken: string,
  spreadsheetId: string,
  leave: LeaveRecord
): Promise<boolean> => {
  const res = await appendLeaveToSheetDetailed(accessToken, spreadsheetId, leave);
  return res.ok;
};

/**
 * Appends an OT record to Google Sheets with pre-append duplicate verification
 */
export const appendOTToSheetDetailed = async (
  accessToken: string,
  spreadsheetId: string,
  otOrList: OTAttendance | OTAttendance[]
): Promise<OAuthAppendResult> => {
  try {
    const rawList = Array.isArray(otOrList) ? otOrList : [otOrList];
    if (rawList.length === 0) return { ok: true, appended: 0, skippedDuplicates: 0 };

    const getRes = await fetchWithTimeout(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent('OT_Attendance!A:H')}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
      15000
    );
    if (!getRes.ok) {
      return {
        ok: false,
        appended: 0,
        skippedDuplicates: 0,
        error: parseSheetsApiError(await getRes.text(), 'ตรวจสอบข้อมูลเดิมใน OT_Attendance ไม่สำเร็จ').message,
      };
    }
    const getData = await getRes.json();
    const existingOt = parseRemoteOtOnly((getData.values || []).slice(1));

    const toAppend: OTAttendance[] = [];
    const duplicateLabels: string[] = [];
    let skippedDuplicates = 0;

    for (const ot of rawList) {
      const dup =
        existingOt.some((ex) => isOtDuplicateConflict(ex, ot)) ||
        toAppend.some((ex) => isOtDuplicateConflict(ex, ot));
      if (dup) {
        skippedDuplicates += 1;
        duplicateLabels.push(ot.staffName);
        continue;
      }
      toAppend.push(ot);
    }

    if (toAppend.length === 0) {
      return {
        ok: false,
        appended: 0,
        skippedDuplicates,
        duplicateConflict: true,
        duplicateLabels,
        error: `ไม่สามารถบันทึก OT ซ้ำในวันและกะเวลาเดียวกันได้ (${duplicateLabels.join(', ')})`,
      };
    }

    const rows = toAppend.map((ot) => [
      normalizeWorkloadDateStr(ot.date) || ot.date,
      normalizeWorkloadShiftStr(ot.shift) || ot.shift,
      normalizeStaffNameKey(ot.staffName),
      ot.position,
      ot.homeClinic,
      formatOtWorkClinicForSheet(ot.workClinic, ot.hours, ot.shift),
      getEffectiveOtHours(ot),
      ot.employeeCode || '',
    ]);

    const res = await fetchWithTimeout(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/OT_Attendance!A1:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: rows }),
      },
      20000
    );
    if (!res.ok) {
      return {
        ok: false,
        appended: 0,
        skippedDuplicates,
        error: parseSheetsApiError(await res.text(), 'บันทึก OT_Attendance ไม่สำเร็จ').message,
      };
    }
    return { ok: true, appended: toAppend.length, skippedDuplicates, duplicateLabels };
  } catch (err: any) {
    console.error('Failed to append OT to sheet:', err);
    return { ok: false, appended: 0, skippedDuplicates: 0, error: String(err?.message || err || 'Network error') };
  }
};

export const appendOTToSheet = async (
  accessToken: string,
  spreadsheetId: string,
  ot: OTAttendance
): Promise<boolean> => {
  const res = await appendOTToSheetDetailed(accessToken, spreadsheetId, ot);
  return res.ok;
};

/**
 * Appends an audit log entry to Google Sheets (Audit_Logs tab)
 */
export const appendAuditLogToSheet = async (
  accessToken: string,
  spreadsheetId: string,
  entry: AuditLogEntry
): Promise<boolean> => {
  try {
    const row = [
      entry.timestamp,
      entry.action,
      entry.targetName,
      entry.summary,
      entry.reason,
      entry.editedBy || '',
    ];

    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Audit_Logs!A1:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: [row] }),
      }
    );
    return res.ok;
  } catch (err) {
    console.error('Failed to append audit log to sheet:', err);
    return false;
  }
};

/**
 * Grants anyone-with-link READ-ONLY permission on the spreadsheet when Admin shares the link,
 * allowing shared OPD staff to view staff master & schedules automatically without login.
 */
export const ensureSheetAnyoneReaderPermission = async (
  accessToken: string,
  spreadsheetId: string
): Promise<boolean> => {
  if (!accessToken || !spreadsheetId) return false;
  try {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(spreadsheetId)}/permissions`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          role: 'reader',
          type: 'anyone',
        }),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
};

function formatGvizCell(cell: any): string {
  if (!cell || cell.v === null || cell.v === undefined) return '';
  if (typeof cell.v === 'string') {
    const dateMatch = cell.v.match(/^Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+),(\d+))?\)/);
    if (dateMatch) {
      const y = Number(dateMatch[1]);
      const m = Number(dateMatch[2]) + 1;
      const d = Number(dateMatch[3]);
      if (dateMatch[4] !== undefined && y < 1900) {
        return String(cell.f || cell.v);
      }
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return cell.v;
  }
  if (typeof cell.f === 'string' && /^\d{4}-\d{2}-\d{2}/.test(cell.f.trim())) {
    return cell.f.trim();
  }
  return String(cell.v);
}

export interface SheetConnectionStatus {
  checked: boolean;
  ok: boolean;
  via?: 'gas' | 'oauth' | 'public';
  sheetOk?: boolean;
  sheetStatus?: number;
  sheetError?: string;
  gasOk?: boolean;
  gasStatus?: number;
  gasError?: string;
  discoveredGasUrl?: string;
  error?: string;
  rowCounts?: {
    staff: number;
    workloads: number;
    leaves: number;
    ot: number;
  };
}

export interface GasEndpointResult {
  ok: boolean;
  httpStatus: number;
  data?: any;
  errorCode?: string;
  error?: string;
}

export async function requestGasEndpoint(
  gasUrl: string,
  options: {
    method: 'GET' | 'POST';
    action?: string;
    body?: unknown;
    timeoutMs?: number;
  }
): Promise<GasEndpointResult> {
  const trimmed = String(gasUrl || '').trim();
  const effectiveTimeoutMs = Math.min(60_000, Math.max(5_000, Number(options.timeoutMs) || 25_000));
  if (!trimmed) {
    return { ok: false, httpStatus: 0, errorCode: 'MISSING_URL', error: 'ยังไม่ได้ระบุ Apps Script Web App URL (/exec)' };
  }
  if (/\/dev(\?.*)?$/i.test(trimmed)) {
    return {
      ok: false,
      httpStatus: 400,
      errorCode: 'DEV_URL',
      error: 'URL ลงท้ายด้วย /dev ใช้ภายนอกไม่ได้ กรุณาคัดลอกลิงก์ที่ลงท้ายด้วย /exec จากการ Deploy Web App',
    };
  }

  // Prefer same-origin Node server proxy when available to eliminate CORS/302 iframe issues and get exact HTTP/auth diagnostics
  if (isServerBackendAvailable()) {
    try {
      const proxyRes = await fetchWithTimeout(
        '/api/sheets/gas-proxy',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            gasUrl: trimmed,
            method: options.method,
            action: options.action,
            body: options.body,
            timeoutMs: effectiveTimeoutMs,
          }),
        },
        effectiveTimeoutMs + 3_000
      );
      const contentType = proxyRes.headers.get('content-type') || '';
      if (proxyRes.status === 404 || proxyRes.status === 405 || !contentType.includes('application/json')) {
        markServerBackendUnavailable();
      } else {
        const parsed = await proxyRes.json();
        if (parsed && typeof parsed.ok === 'boolean') {
          return {
            ok: Boolean(parsed.ok),
            httpStatus: Number(parsed.httpStatus ?? proxyRes.status) || 0,
            data: parsed.data,
            errorCode: parsed.errorCode,
            error: parsed.error,
          };
        }
      }
    } catch {
      // Static build / offline proxy fallback -> continue to direct browser fetch
    }
  }

  // Direct browser fetch fallback (e.g., GitHub Pages static deployment)
  try {
    const sep = trimmed.includes('?') ? '&' : '?';
    const targetUrl =
      options.method === 'GET'
        ? `${trimmed}${sep}action=${encodeURIComponent(options.action || 'readAll')}&_ts=${Date.now()}`
        : trimmed;
    const res = await fetchWithTimeout(
      targetUrl,
      {
        method: options.method,
        cache: 'no-store',
        ...(options.method === 'POST'
          ? {
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: typeof options.body === 'string' ? options.body : JSON.stringify(options.body ?? {}),
            }
          : {}),
      },
      effectiveTimeoutMs
    );

    if (res.status === 404) {
      return {
        ok: false,
        httpStatus: 404,
        errorCode: 'NOT_FOUND',
        error: 'ไม่พบ Apps Script Web App URL นี้ (HTTP 404) — กรุณาตรวจสอบหรือ Deploy Code.gs ใหม่',
      };
    }
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        httpStatus: res.status,
        errorCode: 'FORBIDDEN',
        error: `ไม่มีสิทธิ์เข้าถึง Apps Script (HTTP ${res.status}) — กรุณาตั้ง Who has access: Anyone`,
      };
    }

    const rawText = await res.text();
    if (!res.ok) {
      return {
        ok: false,
        httpStatus: res.status,
        errorCode: 'HTTP_ERROR',
        error: `Apps Script ตอบกลับ HTTP ${res.status}`,
      };
    }

    try {
      const data = JSON.parse(rawText);
      if (data && data.success === false) {
        return {
          ok: false,
          httpStatus: res.status,
          data,
          errorCode: 'SCRIPT_REJECTED',
          error: String(data.error || 'Apps Script ปฏิเสธคำสั่ง'),
        };
      }
      return { ok: true, httpStatus: res.status, data };
    } catch {
      const needsAnyone = /accounts\.google\.com|ServiceLogin/i.test(rawText.slice(0, 1200));
      return {
        ok: false,
        httpStatus: res.status,
        errorCode: needsAnyone ? 'AUTH_REQUIRED' : 'NON_JSON',
        error: needsAnyone
          ? 'Apps Script Web App ยังไม่ได้เปิดสิทธิ์ "Who has access: Anyone"'
          : 'Apps Script ส่งค่ากลับมาไม่ใช่ JSON (ตรวจสอบสิทธิ์ Anyone และลิงก์ /exec)',
      };
    }
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError';
    return {
      ok: false,
      httpStatus: 0,
      errorCode: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
      error: isAbort
        ? `หมดเวลาการเชื่อมต่อ Apps Script (เกิน ${Math.round(effectiveTimeoutMs / 1000)} วินาที) กรุณาลองใหม่อีกครั้ง`
        : `เชื่อมต่อ Apps Script ไม่สำเร็จ (${err?.message || 'CORS หรือ Web App URL ไม่ถูกต้อง/ยังไม่ได้เปิดสิทธิ์ Anyone'})`,
    };
  }
}

async function fetchGvizSheetRowsWithMeta(
  spreadsheetId: string,
  sheetName: string
): Promise<{ ok: boolean; httpStatus: number; rows: string[][] | null; errorCode?: string; error?: string }> {
  const cleanId = String(spreadsheetId || '').trim();
  if (!cleanId) {
    return { ok: false, httpStatus: 0, rows: null, errorCode: 'MISSING_ID', error: 'ยังไม่ได้ระบุ Google Sheet ID' };
  }

  if (isServerBackendAvailable()) {
    try {
      const proxyRes = await fetchWithTimeout(
        `/api/sheets/gviz-proxy?spreadsheetId=${encodeURIComponent(cleanId)}&sheet=${encodeURIComponent(sheetName)}`,
        { method: 'GET', cache: 'no-store' },
        15000
      );
      const contentType = proxyRes.headers.get('content-type') || '';
      if (proxyRes.status === 404 || proxyRes.status === 405 || !contentType.includes('application/json')) {
        markServerBackendUnavailable();
      } else {
        const parsed = await proxyRes.json();
        if (parsed && typeof parsed.ok === 'boolean') {
          return {
            ok: Boolean(parsed.ok),
            httpStatus: Number(parsed.httpStatus ?? proxyRes.status) || 0,
            rows: Array.isArray(parsed.rows) ? parsed.rows : null,
            errorCode: parsed.errorCode,
            error: parsed.error,
          };
        }
      }
    } catch {
      // Static build fallback -> direct browser fetch below
    }
  }

  try {
    const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
      cleanId
    )}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(sheetName)}&_ts=${Date.now()}`;
    const res = await fetchWithTimeout(url, { method: 'GET', cache: 'no-store' }, 15000);
    if (res.status === 404) {
      return {
        ok: false,
        httpStatus: 404,
        rows: null,
        errorCode: 'NOT_FOUND',
        error: `ไม่พบ Google Sheet (${cleanId.slice(0, 12)}...) — HTTP 404`,
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        httpStatus: res.status,
        rows: null,
        errorCode: 'HTTP_ERROR',
        error: `ไม่สามารถอ่าน Google Sheet ได้ (HTTP ${res.status})`,
      };
    }
    const text = await res.text();
    if (!text || text.trim().startsWith('<') || !text.includes('setResponse(')) {
      return {
        ok: false,
        httpStatus: 401,
        rows: null,
        errorCode: 'PRIVATE_SHEET',
        error: 'Google Sheet ยังไม่ได้เปิดสิทธิ์แชร์แบบ "ทุกคนที่มีลิงก์อ่านได้ (Viewer)"',
      };
    }
    const startIdx = text.indexOf('{');
    const endIdx = text.lastIndexOf('}');
    if (startIdx < 0 || endIdx <= startIdx) {
      return { ok: false, httpStatus: res.status, rows: null, errorCode: 'PARSE_ERROR', error: 'ข้อมูลชีทไม่สมบูรณ์' };
    }
    const parsed = JSON.parse(text.slice(startIdx, endIdx + 1));
    if (parsed.status === 'error' || !parsed.table) {
      return { ok: false, httpStatus: 200, rows: null, errorCode: 'SHEET_TAB_ERROR', error: 'ไม่พบแท็บชีทที่กำหนด' };
    }
    const rows: any[] = Array.isArray(parsed.table.rows) ? parsed.table.rows : [];
    return {
      ok: true,
      httpStatus: 200,
      rows: rows.map((row) => (Array.isArray(row.c) ? row.c : []).map((cell: any) => formatGvizCell(cell))),
    };
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError';
    return {
      ok: false,
      httpStatus: 0,
      rows: null,
      errorCode: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
      error: isAbort
        ? 'หมดเวลาการอ่านข้อมูลจาก Google Sheets (เกิน 15 วินาที)'
        : String(err?.message || err || 'เชื่อมต่อ Google Sheets ไม่สำเร็จ'),
    };
  }
}

async function fetchGvizSheetRows(spreadsheetId: string, sheetName: string): Promise<string[][] | null> {
  const res = await fetchGvizSheetRowsWithMeta(spreadsheetId, sheetName);
  return res.rows;
}

interface MergeRemoteExtraOptions {
  justPushedWorkloads?: DailyWorkload[];
  justPushedLeaves?: LeaveRecord[];
  justPushedOt?: OTAttendance[];
  justPushedAudits?: AuditLogEntry[];
}

function mergeRemoteDataRows(
  params: {
    staffRows: string[][] | null;
    workloadRows: string[][] | null;
    leaveRows: string[][] | null;
    otRows: string[][] | null;
    settingsRows: string[][] | null;
    auditRows: string[][] | null;
  },
  db: AppDatabase,
  extra?: MergeRemoteExtraOptions
): AppDatabase {
  const settingsMap: Record<string, string> = {};
  (params.settingsRows || []).forEach((r) => {
    if (r[0]) settingsMap[String(r[0]).trim()] = String(r[1] || '').trim();
  });
  const remoteStaffCodeMap = parseJsonRecordSafe<Record<string, string>>(
    settingsMap['Staff_Employee_Codes']
  );

  const sheetStaff: StaffMember[] = (params.staffRows || [])
    .filter((r) => (r[1] || '').trim().length > 0)
    .map((r, idx) => {
      const rawPos = (r[2] || 'RN').trim();
      const pos = normalizeStaffPosition(rawPos);
      const rawStatus = (r[4] || 'Active').trim();
      const status: StaffStatus =
        rawStatus === 'Resigned' || rawStatus === 'Retired' ? rawStatus : 'Active';
      const rawColA = (r[0] || `STF-GS-${idx + 1}`).trim();
      const name = (r[1] || '').trim();
      const colCode = (r[7] || '').trim();
      const prevMatch = db.staff.find((s) => s.staffId === rawColA || s.name.trim() === name);
      const resolvedCode =
        (isValidEmployeeCodeValue(colCode) ? colCode : '') ||
        (!isLegacyGeneratedStaffId(rawColA) ? rawColA : '') ||
        remoteStaffCodeMap?.[rawColA] ||
        remoteStaffCodeMap?.[name] ||
        getStaffEmployeeCode(prevMatch);
      const staffId = isValidEmployeeCodeValue(resolvedCode) ? resolvedCode : rawColA;
      return {
        staffId,
        employeeCode: isValidEmployeeCodeValue(resolvedCode) ? resolvedCode : undefined,
        name,
        position: pos,
        homeClinic: (r[3] || '').trim(),
        status,
        startDate: r[5] ? normalizeWorkloadDateStr(String(r[5] || '').trim()) || undefined : undefined,
        endDate: r[6] ? normalizeWorkloadDateStr(String(r[6] || '').trim()) || undefined : undefined,
      };
    });

  const baseFinalStaff = isStaffMasterDirty() ? db.staff : sheetStaff.length > 0 ? sheetStaff : db.staff;
  const remotePremiumClinics = settingsMap['Premium_Sub_Clinics']
    ? settingsMap['Premium_Sub_Clinics'].split(',').map((s) => s.trim()).filter(Boolean)
    : db.settings.premiumSubClinics;

  const deletedWKeys = getDeletedWorkloadKeySet();
  let mergedWorkloads: DailyWorkload[];
  if (params.workloadRows === null) {
    mergedWorkloads = deduplicateWorkloads([...db.workloads], remotePremiumClinics);
  } else {
    const existingWorkloadQueue = new Map<string, DailyWorkload[]>();
    const existingWorkloadBySlot = new Map<string, DailyWorkload>();
    db.workloads.forEach((w) => {
      const k = workloadKey(w);
      const arr = existingWorkloadQueue.get(k);
      if (arr) arr.push(w);
      else existingWorkloadQueue.set(k, [w]);
      const slot = getWorkloadSlotKey(w);
      if (!existingWorkloadBySlot.has(slot)) {
        existingWorkloadBySlot.set(slot, w);
      }
    });

    const sheetWorkloads: DailyWorkload[] = params.workloadRows
      .filter((r) => (r[0] || '').trim() && (r[2] || '').trim())
      .map((r, idx) => {
        const adultPt = Number(r[4] || 0);
        const childPt = Number(r[5] || 0);
        const totalPt = Math.max(Number(r[3] || 0), adultPt + childPt);
        const rawRecordType = String(r[17] || '').trim();
        const recordType: WorkloadRecordType | undefined =
          rawRecordType === 'PREMIUM_POOL' || rawRecordType === 'PREMIUM_SUB' || rawRecordType === 'STANDARD'
            ? rawRecordType
            : undefined;
        const normalized = normalizeWorkloadRecord(
          {
            id: `REC-GS-${Date.now()}-${idx}`,
            date: String(r[0] || '').trim(),
            shift: String(r[1] || 'ในเวลา 08:00-16:00').trim() as WorkShift,
            clinic: String(r[2] || '').trim(),
            totalPt,
            adultPt,
            childPt,
            admit: Number(r[6] || 0),
            hn: Number(r[7] || 0),
            rn: Number(r[8] || 0),
            pn: Number(r[9] || 0),
            na: Number(r[10] || 0),
            clerk: Number(r[11] || 0),
            serviceWorker: Number(r[12] || 0),
            note: String(r[13] || '').trim(),
            reporter: String(r[14] || '').trim(),
            clinicGroup: String(r[15] || '').trim() || undefined,
            poolId: String(r[16] || '').trim() || undefined,
            recordType,
          },
          remotePremiumClinics
        );
        const matches = existingWorkloadQueue.get(workloadKey(normalized));
        let prev = matches && matches.length > 0 ? matches.shift() : undefined;
        if (!prev) {
          const slotMatch = existingWorkloadBySlot.get(getWorkloadSlotKey(normalized));
          if (
            slotMatch &&
            getEffectiveTotalPt(slotMatch) === getEffectiveTotalPt(normalized) &&
            Number(slotMatch.admit || 0) === Number(normalized.admit || 0)
          ) {
            prev = slotMatch;
          }
        }
        if (!prev) return normalized;
        return {
          ...normalized,
          id: prev.id,
          lastEditedAt: prev.lastEditedAt,
          lastEditReason: prev.lastEditReason,
          lastEditedBy: prev.lastEditedBy,
        };
      })
      .filter((w) => !deletedWKeys.has(workloadKey(w)));

    if (isWorkloadsDirty()) {
      // Preserve dirty local edits/deletes while still merging concurrent remote rows from OTHER slots
      const localSlots = new Set(db.workloads.map(getWorkloadSlotKey));
      const nonConflictingRemote = sheetWorkloads.filter(
        (sw) => !localSlots.has(getWorkloadSlotKey(sw))
      );
      mergedWorkloads = deduplicateWorkloads(
        [...db.workloads, ...nonConflictingRemote],
        remotePremiumClinics
      ).sort((a, b) => b.date.localeCompare(a.date));
    } else {
      const sheetWKeys = new Set(sheetWorkloads.map(workloadKey));
      pruneOutboxSyncedAgainstRemote({ remoteWKeys: sheetWKeys });

      pruneExpiredRecentSaved();
      recentSavedWorkloads = recentSavedWorkloads.filter((x) => !sheetWKeys.has(x.key));

      const outboxAndJustPushedW: DailyWorkload[] = [];
      const seenPendingW = new Set<string>();
      [
        ...getPendingOutboxWorkloads(),
        ...(extra?.justPushedWorkloads || []),
        ...recentSavedWorkloads.map((x) => x.item),
      ].forEach((w) => {
        const normalized = normalizeWorkloadRecord(
          { ...w, totalPt: getEffectiveTotalPt(w) },
          remotePremiumClinics
        );
        const k = workloadKey(normalized);
        if (!deletedWKeys.has(k) && !sheetWKeys.has(k) && !seenPendingW.has(w.id || k)) {
          seenPendingW.add(w.id || k);
          outboxAndJustPushedW.push(normalized);
        }
      });

      mergedWorkloads = deduplicateWorkloads(
        [...outboxAndJustPushedW, ...sheetWorkloads],
        remotePremiumClinics
      ).sort((a, b) => b.date.localeCompare(a.date));
    }
  }

  const deletedLKeys = getDeletedLeaveKeySet();
  let mergedLeaves: LeaveRecord[];
  if (params.leaveRows === null) {
    mergedLeaves = deduplicateLeaves([...db.leaves]).sort((a, b) =>
      b.startDate.localeCompare(a.startDate)
    );
  } else {
    const existingLeaveQueue = new Map<string, LeaveRecord[]>();
    db.leaves.forEach((l) => {
      const k = leaveKey(l);
      const arr = existingLeaveQueue.get(k);
      if (arr) arr.push(l);
      else existingLeaveQueue.set(k, [l]);
    });

    const rawSheetLeaves: LeaveRecord[] = params.leaveRows
      .filter((r) => (r[0] || '').trim() && (r[2] || '').trim())
      .map((r, idx) => {
        const rawPos = (r[3] || 'RN').trim();
        const { start: sDate, end: eDate } = normalizeLeaveRange(
          String(r[0] || '').trim(),
          String(r[1] || r[0] || '').trim()
        );
        const rawDays = Number(r[6]);
        const item: LeaveRecord = {
          id: `LV-GS-${Date.now()}-${idx}`,
          startDate: sDate,
          endDate: eDate,
          staffName: normalizeStaffNameKey(String(r[2] || '').trim()),
          position: normalizeStaffPosition(rawPos),
          clinic: String(r[4] || '').trim(),
          leaveType: String(r[5] || 'ลาป่วย').trim() as LeaveType,
          days: Number.isFinite(rawDays) && rawDays > 0 ? rawDays : 1,
          note: String(r[7] || '').trim(),
        };
        const matches = existingLeaveQueue.get(leaveKey(item));
        const prev = matches && matches.length > 0 ? matches.shift() : undefined;
        if (!prev) return item;
        return {
          ...item,
          id: prev.id,
          lastEditedAt: prev.lastEditedAt,
          lastEditReason: prev.lastEditReason,
          lastEditedBy: prev.lastEditedBy,
        };
      })
      .filter((l) => !deletedLKeys.has(leaveKey(l)));

    const sheetLeaves = deduplicateLeaves(rawSheetLeaves);
    if (isLeavesDirty()) {
      const nonConflictingRemoteL = sheetLeaves.filter(
        (sl) => !db.leaves.some((ll) => isLeaveDuplicateConflict(ll, sl))
      );
      mergedLeaves = deduplicateLeaves([...db.leaves, ...nonConflictingRemoteL]).sort((a, b) =>
        b.startDate.localeCompare(a.startDate)
      );
    } else {
      const sheetLKeys = new Set(sheetLeaves.map(leaveKey));
      pruneOutboxSyncedAgainstRemote({ remoteLKeys: sheetLKeys });

      pruneExpiredRecentSaved();
      recentSavedLeaves = recentSavedLeaves.filter((x) => !sheetLKeys.has(x.key));

      const outboxAndJustPushedL: LeaveRecord[] = [];
      const seenPendingL = new Set<string>();
      [
        ...getPendingOutboxLeaves(),
        ...(extra?.justPushedLeaves || []),
        ...recentSavedLeaves.map((x) => x.item),
      ].forEach((l) => {
        const k = leaveKey(l);
        if (
          !deletedLKeys.has(k) &&
          !sheetLKeys.has(k) &&
          !sheetLeaves.some((sl) => isLeaveDuplicateConflict(sl, l)) &&
          !seenPendingL.has(l.id || k)
        ) {
          seenPendingL.add(l.id || k);
          outboxAndJustPushedL.push(l);
        }
      });

      mergedLeaves = deduplicateLeaves([...outboxAndJustPushedL, ...sheetLeaves]).sort((a, b) =>
        b.startDate.localeCompare(a.startDate)
      );
    }
  }

  const deletedOKeys = getDeletedOtKeySet();
  let rawMergedOt: OTAttendance[];
  if (params.otRows === null) {
    rawMergedOt = [...db.ot];
  } else {
    const existingOtQueue = new Map<string, OTAttendance[]>();
    db.ot.forEach((o) => {
      const k = otKey(o);
      const arr = existingOtQueue.get(k);
      if (arr) arr.push(o);
      else existingOtQueue.set(k, [o]);
    });

    const remoteInClinics = settingsMap['In_Time_Clinics']
      ? settingsMap['In_Time_Clinics'].split(',').map((s) => s.trim()).filter(Boolean)
      : db.settings.inTimeClinics;
    const remoteOutClinics = settingsMap['Out_Time_Clinics']
      ? settingsMap['Out_Time_Clinics'].split(',').map((s) => s.trim()).filter(Boolean)
      : db.settings.outTimeClinics;
    const remoteKnownOpdClinics = Array.from(
      new Set([
        ...(remoteInClinics && remoteInClinics.length > 0 ? remoteInClinics : IN_TIME_CLINICS),
        ...(remoteOutClinics && remoteOutClinics.length > 0 ? remoteOutClinics : OUT_TIME_CLINICS),
        ...(remotePremiumClinics && remotePremiumClinics.length > 0
          ? remotePremiumClinics
          : DEFAULT_PREMIUM_SUB_CLINICS),
      ])
    );

    const sheetOt: OTAttendance[] = params.otRows
      .filter((r) => (r[0] || '').trim() && (r[2] || '').trim())
      .map((r, idx) => {
        const item = parseSheetOtRecord(
          r,
          `OT-GS-${Date.now()}-${idx}`,
          baseFinalStaff,
          remoteKnownOpdClinics,
          remotePremiumClinics
        );
        const matches = existingOtQueue.get(otKey(item));
        const prev = matches && matches.length > 0 ? matches.shift() : undefined;
        if (!prev) return item;
        const mergedIsExt = Boolean(item.isExternal || prev.isExternal);
        return {
          ...item,
          id: prev.id,
          hours: item.hours ?? prev.hours,
          employeeCode: item.employeeCode || prev.employeeCode,
          ...(mergedIsExt
            ? {
                isExternal: true,
                affiliation: prev.affiliation || item.affiliation || item.homeClinic,
              }
            : {}),
          lastEditedAt: prev.lastEditedAt,
          lastEditReason: prev.lastEditReason,
          lastEditedBy: prev.lastEditedBy,
        };
      })
      .filter((o) => !deletedOKeys.has(otKey(o)));

    const sheetOKeys = new Set(sheetOt.map(otKey));
    pruneOutboxSyncedAgainstRemote({ remoteOKeys: sheetOKeys });

    pruneExpiredRecentSaved();
    recentSavedOt = recentSavedOt.filter((x) => !sheetOKeys.has(x.key));

    const outboxAndJustPushedO: OTAttendance[] = [];
    const seenPendingO = new Set<string>();
    [
      ...getPendingOutboxOt(),
      ...(extra?.justPushedOt || []),
      ...recentSavedOt.map((x) => x.item),
    ].forEach((o) => {
      const k = otKey(o);
      if (!deletedOKeys.has(k) && !sheetOKeys.has(k) && !seenPendingO.has(o.id || k)) {
        seenPendingO.add(o.id || k);
        outboxAndJustPushedO.push(o);
      }
    });

    rawMergedOt = [...outboxAndJustPushedO, ...sheetOt].sort((a, b) => b.date.localeCompare(a.date));
  }

  const hydratedMerge = hydrateUnifiedStaffAndOt(baseFinalStaff, rawMergedOt, remoteStaffCodeMap);
  const finalStaff = hydratedMerge.staff;
  const mergedOt = hydratedMerge.ot;

  let mergedAuditLogs: AuditLogEntry[];
  if (params.auditRows === null) {
    mergedAuditLogs = [...(db.auditLogs || [])];
  } else {
    const existingAuditMap = new Map<string, AuditLogEntry>();
    (db.auditLogs || []).forEach((a) => {
      const k = auditLogKey(a);
      if (!existingAuditMap.has(k)) existingAuditMap.set(k, a);
    });

    const sheetAuditLogs: AuditLogEntry[] = params.auditRows
      .filter((r) => (r[0] || '').trim() && (r[1] || '').trim())
      .map((r, idx) => {
        const entry: AuditLogEntry = {
          id: `AUD-GS-${Date.now()}-${idx}`,
          timestamp: String(r[0] || '').trim(),
          action: String(r[1] || 'แก้ไขวันลา').trim() as AuditLogEntry['action'],
          targetName: String(r[2] || '').trim(),
          summary: String(r[3] || '').trim(),
          reason: String(r[4] || '').trim(),
          editedBy: String(r[5] || '').trim() || undefined,
        };
        const prev = existingAuditMap.get(auditLogKey(entry));
        return prev ? { ...entry, id: prev.id } : entry;
      });

    const sheetAuditKeys = new Set(sheetAuditLogs.map(auditLogKey));
    pruneOutboxSyncedAgainstRemote({ remoteAuditKeys: sheetAuditKeys });

    const outboxAndJustPushedA: AuditLogEntry[] = [];
    const seenPendingA = new Set<string>();
    [...getPendingOutboxAuditLogs(), ...(extra?.justPushedAudits || [])].forEach((a) => {
      const k = auditLogKey(a);
      if (!sheetAuditKeys.has(k) && !seenPendingA.has(k)) {
        seenPendingA.add(k);
        outboxAndJustPushedA.push(a);
      }
    });

    mergedAuditLogs = [...outboxAndJustPushedA, ...sheetAuditLogs].sort((a, b) =>
      b.timestamp.localeCompare(a.timestamp)
    );
  }

  const settingsDirty = isSettingsDirty();
  const parsedHolidays = (() => {
    try {
      const raw = settingsMap['Custom_Holidays'];
      if (raw) {
        const p = JSON.parse(raw);
        if (Array.isArray(p)) return p;
      }
    } catch {
      // ignore
    }
    return null;
  })();

  const parsedPins = (() => {
    try {
      const raw = settingsMap['Additional_Admin_Pins'];
      if (raw) {
        const p = JSON.parse(raw);
        if (Array.isArray(p)) return normalizeAdditionalAdminPins(p);
      }
    } catch {
      // ignore
    }
    return null;
  })();

  const parsedUnitPins = (() => {
    try {
      const raw = settingsMap['Unit_Admin_Pins'];
      if (raw) {
        const p = JSON.parse(raw);
        if (Array.isArray(p)) return normalizeUnitAdminPins(p);
      }
    } catch {
      // ignore
    }
    return null;
  })();

  const finalSettings: SystemSettings = {
    ...db.settings,
    nhppd: settingsDirty
      ? Number(db.settings.nhppd) || 0.4
      : Number(settingsMap['NHPPD']) || db.settings.nhppd || 0.4,
    screeningNhppd: settingsDirty
      ? Number(db.settings.screeningNhppd) || 0.1
      : Number(settingsMap['Screening_NHPPD']) || db.settings.screeningNhppd || 0.1,
    clinicNhppdMap: settingsDirty
      ? normalizeClinicNhppdMap(db.settings.clinicNhppdMap)
      : normalizeClinicNhppdMap(
          parseJsonRecordSafe<Record<string, number>>(settingsMap['Clinic_NHPPD_Map']) ||
            db.settings.clinicNhppdMap
        ),
    stdHr: settingsDirty
      ? Number(db.settings.stdHr) || 7
      : Number(settingsMap['Std_Hr']) || db.settings.stdHr || 7,
    annualHr: settingsDirty
      ? Number(db.settings.annualHr) || 2080
      : Number(settingsMap['Annual_Hr']) || db.settings.annualHr || 2080,
    workDays: settingsDirty
      ? Number(db.settings.workDays) || 245
      : Number(settingsMap['Work_Days']) || db.settings.workDays || 245,
    inTimeClinics: ensureReferralInClinicList(
      settingsDirty
        ? db.settings.inTimeClinics
        : settingsMap['In_Time_Clinics']
        ? settingsMap['In_Time_Clinics'].split(',').map((s) => s.trim()).filter(Boolean)
        : db.settings.inTimeClinics
    ),
    outTimeClinics: settingsDirty
      ? db.settings.outTimeClinics
      : settingsMap['Out_Time_Clinics']
      ? settingsMap['Out_Time_Clinics'].split(',').map((s) => s.trim()).filter(Boolean)
      : db.settings.outTimeClinics,
    outTimeWeeklySchedule: settingsDirty
      ? normalizeOutTimeWeeklySchedule(db.settings.outTimeWeeklySchedule)
      : settingsMap['Out_Time_Weekly_Schedule'] !== undefined
      ? normalizeOutTimeWeeklySchedule(settingsMap['Out_Time_Weekly_Schedule'])
      : normalizeOutTimeWeeklySchedule(db.settings.outTimeWeeklySchedule),
    premiumSubClinics: settingsDirty
      ? db.settings.premiumSubClinics && db.settings.premiumSubClinics.length > 0
        ? db.settings.premiumSubClinics
        : [...DEFAULT_PREMIUM_SUB_CLINICS]
      : settingsMap['Premium_Sub_Clinics']
      ? settingsMap['Premium_Sub_Clinics'].split(',').map((s) => s.trim()).filter(Boolean)
      : db.settings.premiumSubClinics && db.settings.premiumSubClinics.length > 0
      ? db.settings.premiumSubClinics
      : [...DEFAULT_PREMIUM_SUB_CLINICS],
    leaveTypes: settingsDirty
      ? db.settings.leaveTypes
      : settingsMap['Leave_Types']
      ? settingsMap['Leave_Types'].split(',').map((s) => s.trim()).filter(Boolean)
      : db.settings.leaveTypes,
    customHolidays: settingsDirty
      ? db.settings.customHolidays || []
      : parsedHolidays || db.settings.customHolidays || [],
    primaryAdminOwner: settingsDirty
      ? db.settings.primaryAdminOwner || DEFAULT_PRIMARY_ADMIN_OWNER
      : settingsMap['Primary_Admin_Owner'] ||
        db.settings.primaryAdminOwner ||
        DEFAULT_PRIMARY_ADMIN_OWNER,
    additionalAdminPins: settingsDirty
      ? normalizeAdditionalAdminPins(db.settings.additionalAdminPins)
      : parsedPins || normalizeAdditionalAdminPins(db.settings.additionalAdminPins),
    unitAdminPins: settingsDirty
      ? normalizeUnitAdminPins(db.settings.unitAdminPins)
      : parsedUnitPins || normalizeUnitAdminPins(db.settings.unitAdminPins),
    gasUrl: db.settings.isUnlinked
      ? ''
      : settingsDirty
      ? db.settings.gasUrl ?? ''
      : settingsMap['Gas_Web_App_URL'] &&
        (!db.settings.gasUrl || db.settings.gasUrl === INITIAL_SETTINGS.gasUrl)
      ? settingsMap['Gas_Web_App_URL']
      : db.settings.gasUrl || settingsMap['Gas_Web_App_URL'] || '',
    defaultCostCenter: settingsDirty
      ? db.settings.defaultCostCenter || DEFAULT_OT_COST_CENTER
      : settingsMap['Default_Cost_Center'] ||
        db.settings.defaultCostCenter ||
        DEFAULT_OT_COST_CENTER,
    clinicCostCenters: settingsDirty
      ? db.settings.clinicCostCenters || {}
      : parseJsonRecordSafe<Record<string, string>>(settingsMap['Clinic_Cost_Centers']) ||
        db.settings.clinicCostCenters ||
        {},
    otHourlyRates: settingsDirty
      ? db.settings.otHourlyRates || {}
      : parseJsonRecordSafe<Partial<Record<StaffPosition, number>>>(settingsMap['OT_Hourly_Rates']) ||
        db.settings.otHourlyRates ||
        {},
    otControllerName: settingsDirty
      ? db.settings.otControllerName || DEFAULT_OT_CONTROLLER_NAME
      : settingsMap['OT_Controller_Name'] ||
        db.settings.otControllerName ||
        DEFAULT_OT_CONTROLLER_NAME,
    externalOtStaffPresets: settingsDirty
      ? normalizeExternalOtStaffPresets(db.settings.externalOtStaffPresets)
      : normalizeExternalOtStaffPresets(
          settingsMap['External_OT_Staff_Presets'] !== undefined
            ? settingsMap['External_OT_Staff_Presets']
            : db.settings.externalOtStaffPresets
        ),
    staffTransfers: settingsDirty
      ? normalizeStaffTransfers(db.settings.staffTransfers)
      : normalizeStaffTransfers(
          settingsMap['Staff_Transfers'] !== undefined
            ? settingsMap['Staff_Transfers']
            : db.settings.staffTransfers
        ),
    opdClosureSettings: settingsDirty
      ? normalizeOpdClosureSettings(db.settings.opdClosureSettings)
      : normalizeOpdClosureSettings(
          settingsMap['OPD_Closure_Settings'] !== undefined
            ? settingsMap['OPD_Closure_Settings']
            : db.settings.opdClosureSettings
        ),
    lineAutoEnabled: settingsDirty
      ? Boolean(db.settings.lineAutoEnabled)
      : settingsMap['Line_Auto_Enabled'] !== undefined
      ? settingsMap['Line_Auto_Enabled'].toLowerCase() === 'true'
      : Boolean(db.settings.lineAutoEnabled),
    lineAutoTime: normalizeLineTimeString(
      settingsDirty
        ? db.settings.lineAutoTime
        : settingsMap['Line_Auto_Time'] || db.settings.lineAutoTime,
      DEFAULT_LINE_AUTO_TIME
    ),
    lineAutoReportDayMode: ((): LineAutoReportDayMode => {
      const raw = settingsDirty
        ? db.settings.lineAutoReportDayMode
        : settingsMap['Line_Auto_Report_Day'] || db.settings.lineAutoReportDayMode;
      return raw === 'YESTERDAY' || raw === 'LATEST_WITH_DATA' ? raw : 'TODAY';
    })(),
    lineAutoShift: settingsDirty
      ? db.settings.lineAutoShift || 'ในเวลา 08:00-16:00'
      : ((settingsMap['Line_Auto_Shift'] as 'ALL' | WorkShift) ||
          db.settings.lineAutoShift ||
          'ในเวลา 08:00-16:00'),
    lineTargetId: settingsDirty
      ? db.settings.lineTargetId || DEFAULT_LINE_GROUP_ID
      : settingsMap['Line_Target_Id'] !== undefined && settingsMap['Line_Target_Id'] !== ''
      ? settingsMap['Line_Target_Id']
      : db.settings.lineTargetId || DEFAULT_LINE_GROUP_ID,
    lineTargetGroups: settingsDirty
      ? db.settings.lineTargetGroups || DEFAULT_LINE_TARGET_GROUPS
      : parseJsonArraySafe<LineTargetGroup>(settingsMap['Line_Target_Groups']) ||
        db.settings.lineTargetGroups ||
        DEFAULT_LINE_TARGET_GROUPS,
    lineSchedules: ((): LineReportSchedule[] => {
      const rawArr = settingsDirty
        ? db.settings.lineSchedules
        : parseJsonArraySafe<LineReportSchedule>(settingsMap['Line_Schedules']) ||
          db.settings.lineSchedules;
      const list = rawArr && rawArr.length > 0 ? rawArr : DEFAULT_LINE_SCHEDULES;
      return list.map((s) => ({
        ...s,
        time: normalizeLineTimeString(s.time, DEFAULT_LINE_AUTO_TIME),
      }));
    })(),
    lineSendAsImage: settingsDirty
      ? db.settings.lineSendAsImage !== false
      : settingsMap['Line_Send_As_Image'] !== undefined
      ? settingsMap['Line_Send_As_Image'].toLowerCase() !== 'false'
      : db.settings.lineSendAsImage !== false,
    lineSendFormat: settingsDirty
      ? resolveLineSendFormat(db.settings.lineSendFormat, db.settings.lineSendAsImage)
      : resolveLineSendFormat(
          settingsMap['Line_Send_Format'],
          settingsMap['Line_Send_As_Image'] !== undefined
            ? settingsMap['Line_Send_As_Image'].toLowerCase() !== 'false'
            : db.settings.lineSendAsImage
        ),
    lineChannelTokenSet:
      settingsMap['Line_Channel_Token_Set'] !== undefined
        ? settingsMap['Line_Channel_Token_Set'].toLowerCase() === 'true'
        : Boolean(db.settings.lineChannelTokenSet),
    lineLastSentAt:
      settingsMap['Line_Last_Sent_At'] !== undefined
        ? settingsMap['Line_Last_Sent_At']
        : db.settings.lineLastSentAt,
    lineLastSentReportDate:
      settingsMap['Line_Last_Sent_Report_Date'] !== undefined
        ? settingsMap['Line_Last_Sent_Report_Date']
        : db.settings.lineLastSentReportDate,
    lineLastStatus:
      settingsMap['Line_Last_Status'] !== undefined
        ? settingsMap['Line_Last_Status']
        : db.settings.lineLastStatus,
    lineDetectedGroupId:
      settingsMap['Line_Detected_Group_ID'] !== undefined
        ? settingsMap['Line_Detected_Group_ID']
        : db.settings.lineDetectedGroupId,
    lineDetectedGroupName:
      settingsMap['Line_Detected_Group_Name'] !== undefined
        ? settingsMap['Line_Detected_Group_Name']
        : db.settings.lineDetectedGroupName,
    boobyOwnerName: settingsDirty
      ? db.settings.boobyOwnerName || DEFAULT_BOOBY_OWNER_NAME
      : settingsMap['Booby_Owner_Name'] || db.settings.boobyOwnerName || DEFAULT_BOOBY_OWNER_NAME,
    boobyOwnerUserId: settingsDirty
      ? db.settings.boobyOwnerUserId || ''
      : settingsMap['Booby_Owner_User_ID'] !== undefined
      ? settingsMap['Booby_Owner_User_ID']
      : db.settings.boobyOwnerUserId || '',
    boobyGroupMentionOnly: settingsDirty
      ? db.settings.boobyGroupMentionOnly !== false
      : settingsMap['Booby_Group_Mention_Only'] !== undefined
      ? settingsMap['Booby_Group_Mention_Only'].toLowerCase() !== 'false'
      : db.settings.boobyGroupMentionOnly !== false,
    ...((): Partial<SystemSettings> => {
      const remoteProv = (settingsMap['Storage_Provider'] || '').trim().toLowerCase();
      const remoteSbUrl = (settingsMap['Supabase_URL'] || '').trim().replace(/\/+$/, '');
      const remoteSbKey = (settingsMap['Supabase_Anon_Key'] || '').trim();
      const resolvedCfg = resolveSupabaseConfig({
        ...db.settings,
        ...(remoteSbUrl ? { supabaseUrl: remoteSbUrl } : {}),
        ...(remoteSbKey ? { supabaseAnonKey: remoteSbKey } : {}),
      });
      if (
        !settingsDirty &&
        remoteProv === 'sheets'
      ) {
        setExplicitSheetsOverrideFlag(true);
        return {
          storageProvider: 'sheets' as const,
          ...(resolvedCfg.url ? { supabaseUrl: resolvedCfg.url } : {}),
          ...(resolvedCfg.anonKey ? { supabaseAnonKey: resolvedCfg.anonKey } : {}),
        };
      }
      if (
        !settingsDirty &&
        !isExplicitSheetsOverrideActive() &&
        remoteProv === 'supabase' &&
        isValidSupabaseCredentials(resolvedCfg)
      ) {
        saveLocalSupabaseConfig(resolvedCfg);
        return {
          storageProvider: 'supabase',
          supabaseUrl: resolvedCfg.url,
          supabaseAnonKey: resolvedCfg.anonKey,
        };
      }
      return {
        ...(db.settings.storageProvider ? { storageProvider: db.settings.storageProvider } : {}),
        ...(resolvedCfg.url ? { supabaseUrl: resolvedCfg.url } : {}),
        ...(resolvedCfg.anonKey ? { supabaseAnonKey: resolvedCfg.anonKey } : {}),
      };
    })(),
  };

  return {
    staff: finalStaff,
    workloads: mergedWorkloads,
    leaves: mergedLeaves,
    ot: mergedOt,
    auditLogs: mergedAuditLogs,
    settings: finalSettings,
  };
}

/**
 * Reads all tabs from a shared Google Sheet without OAuth (via GViz public JSON feed / server proxy).
 * Works whenever the Sheet allows "Anyone with the link" to view.
 */
export const readPublicGoogleSheet = async (
  spreadsheetId: string,
  db: AppDatabase
): Promise<{ accessible: boolean; mergedDb: AppDatabase; httpStatus?: number; error?: string }> => {
  const [staffRes, workloadRes, leaveRes, otRes, settingsRes, auditRes] = await Promise.all([
    fetchGvizSheetRowsWithMeta(spreadsheetId, 'Staff_Master'),
    fetchGvizSheetRowsWithMeta(spreadsheetId, 'Daily_Workload'),
    fetchGvizSheetRowsWithMeta(spreadsheetId, 'Leave_Records'),
    fetchGvizSheetRowsWithMeta(spreadsheetId, 'OT_Attendance'),
    fetchGvizSheetRowsWithMeta(spreadsheetId, 'Settings'),
    fetchGvizSheetRowsWithMeta(spreadsheetId, 'Audit_Logs'),
  ]);

  if (!staffRes.rows && !settingsRes.rows && !workloadRes.rows && !leaveRes.rows && !otRes.rows) {
    const firstErr = [settingsRes, staffRes, workloadRes, leaveRes, otRes].find((r) => r.error);
    return {
      accessible: false,
      mergedDb: db,
      httpStatus: firstErr?.httpStatus,
      error: firstErr?.error || 'ไม่สามารถอ่าน Google Sheet ได้ (ตรวจสอบ ID และสิทธิ์ทุกคนที่มีลิงก์อ่านได้)',
    };
  }

  const mergedDb = mergeRemoteDataRows(
    {
      staffRows: staffRes.rows,
      workloadRows: workloadRes.rows,
      leaveRows: leaveRes.rows,
      otRows: otRes.rows,
      settingsRows: settingsRes.rows,
      auditRows: auditRes.rows,
    },
    db
  );

  return { accessible: true, mergedDb, httpStatus: 200 };
};

/**
 * Reads all tabs via an Apps Script Web App URL (zero Google login needed).
 */
export const readViaAppsScript = async (
  gasUrl: string,
  db: AppDatabase
): Promise<{ accessible: boolean; mergedDb: AppDatabase; httpStatus?: number; error?: string }> => {
  try {
    const gasRes = await requestGasEndpoint(gasUrl, { method: 'GET', action: 'readAll' });
    if (!gasRes.ok || !gasRes.data) {
      return {
        accessible: false,
        mergedDb: db,
        httpStatus: gasRes.httpStatus,
        error: gasRes.error || 'เชื่อมต่อ Apps Script Web App ไม่สำเร็จ',
      };
    }
    const data = gasRes.data;

    const mergedDb = mergeRemoteDataRows(
      {
        staffRows: Array.isArray(data.staffRows) ? data.staffRows : [],
        workloadRows: Array.isArray(data.workloadRows) ? data.workloadRows : [],
        leaveRows: Array.isArray(data.leaveRows) ? data.leaveRows : [],
        otRows: Array.isArray(data.otRows) ? data.otRows : [],
        settingsRows: Array.isArray(data.settingsRows) ? data.settingsRows : [],
        auditRows: Array.isArray(data.auditRows) ? data.auditRows : [],
      },
      db
    );
    const resolvedSheetId = mergedDb.settings.spreadsheetId || String(data.spreadsheetId || '').trim();
    return {
      accessible: true,
      httpStatus: gasRes.httpStatus,
      mergedDb: {
        ...mergedDb,
        settings: {
          ...mergedDb.settings,
          spreadsheetId: resolvedSheetId || undefined,
          spreadsheetUrl:
            mergedDb.settings.spreadsheetUrl ||
            (resolvedSheetId ? `https://docs.google.com/spreadsheets/d/${resolvedSheetId}/edit` : undefined),
          gasUrl: mergedDb.settings.gasUrl || String(data.gasUrl || gasUrl).trim(),
        },
      },
    };
  } catch (err: any) {
    return {
      accessible: false,
      mergedDb: db,
      error: String(err?.message || err || 'เชื่อมต่อ Apps Script Web App ไม่สำเร็จ'),
    };
  }
};

export const buildMergedAppDatabaseFromReadAll = (
  data: any,
  db: AppDatabase,
  extra?: MergeRemoteExtraOptions & { gasUrl?: string }
): AppDatabase => {
  const merged = mergeRemoteDataRows(
    {
      staffRows: Array.isArray(data?.staffRows) ? data.staffRows : [],
      workloadRows: Array.isArray(data?.workloadRows) ? data.workloadRows : [],
      leaveRows: Array.isArray(data?.leaveRows) ? data.leaveRows : [],
      otRows: Array.isArray(data?.otRows) ? data.otRows : [],
      settingsRows: Array.isArray(data?.settingsRows) ? data.settingsRows : [],
      auditRows: Array.isArray(data?.auditRows) ? data.auditRows : [],
    },
    db,
    extra
  );
  const resolvedSheetId =
    merged.settings.spreadsheetId || String(data?.spreadsheetId || '').trim();
  const resolvedGasUrl =
    merged.settings.gasUrl || String(data?.gasUrl || extra?.gasUrl || '').trim();
  return {
    ...merged,
    settings: {
      ...merged.settings,
      spreadsheetId: resolvedSheetId || undefined,
      spreadsheetUrl:
        merged.settings.spreadsheetUrl ||
        (resolvedSheetId
          ? `https://docs.google.com/spreadsheets/d/${resolvedSheetId}/edit`
          : undefined),
      gasUrl: resolvedGasUrl || undefined,
    },
  };
};

export interface AppsScriptDuplicateSlotInfo {
  slotKey?: string;
  date?: string;
  shift?: string;
  clinic?: string;
  totalPt?: number;
  admit?: number;
  reporter?: string;
}

export interface AppsScriptAppendDetailResult {
  ok: boolean;
  httpStatus?: number;
  error?: string;
  appended?: number;
  skippedDuplicates?: number;
  duplicateConflict?: boolean;
  duplicateSlots?: AppsScriptDuplicateSlotInfo[];
  duplicateNames?: string[];
  readAll?: any;
  data?: any;
}

/**
 * Appends new data-entry records ONLY via Apps Script Web App URL and returns rich diagnostics.
 */
export const appendViaAppsScriptDetailed = async (
  gasUrl: string,
  action: 'appendWorkload' | 'appendLeave' | 'appendOT',
  payload: unknown,
  options?: { includeReadAll?: boolean }
): Promise<AppsScriptAppendDetailResult> => {
  const claimedWorkloadSlots: string[] = [];
  if (action === 'appendWorkload') {
    const rawItems = (Array.isArray(payload) ? payload : [payload]) as DailyWorkload[];
    const uniqueItems: DailyWorkload[] = [];
    const seenBatchSlots = new Set<string>();
    for (const item of rawItems) {
      if (!item || !item.date || !item.clinic) continue;
      const slot = getWorkloadSlotKey(item);
      if (seenBatchSlots.has(slot) || inFlightWorkloadSlotKeys.has(slot)) {
        continue;
      }
      seenBatchSlots.add(slot);
      inFlightWorkloadSlotKeys.add(slot);
      claimedWorkloadSlots.push(slot);
      uniqueItems.push(item);
    }
    if (uniqueItems.length === 0) {
      return { ok: true, appended: 0, skippedDuplicates: 0 };
    }
    payload = Array.isArray(payload) ? uniqueItems : uniqueItems[0];
  }

  const runPromise = (async (): Promise<AppsScriptAppendDetailResult> => {
    try {
      const normalizedPayload =
        action === 'appendWorkload'
          ? Array.isArray(payload)
            ? (payload as DailyWorkload[]).map(prepareWorkloadForRemote)
            : prepareWorkloadForRemote(payload as DailyWorkload)
          : action === 'appendOT'
          ? Array.isArray(payload)
            ? (payload as OTAttendance[]).map(prepareOtForRemote)
            : prepareOtForRemote(payload as OTAttendance)
          : payload;
      const includeReadAll = Boolean(options?.includeReadAll);
      const bodyObj =
        action === 'appendWorkload'
          ? {
              action,
              includeReadAll,
              payload: normalizedPayload,
              records: Array.isArray(normalizedPayload) ? normalizedPayload : [normalizedPayload],
            }
          : { action, includeReadAll, payload: normalizedPayload };
      const res = await requestGasEndpoint(gasUrl, {
        method: 'POST',
        body: bodyObj,
      });
      if (!res.ok) {
        console.error(`Apps Script failed for ${action}:`, res.error);
        return { ok: false, httpStatus: res.httpStatus, error: res.error, data: res.data };
      }
      const appended = typeof res.data?.appended === 'number' ? res.data.appended : undefined;
      const skippedDuplicates =
        typeof res.data?.skippedDuplicates === 'number' ? res.data.skippedDuplicates : 0;
      const duplicateSlots: AppsScriptDuplicateSlotInfo[] | undefined = Array.isArray(
        res.data?.duplicateSlots
      )
        ? res.data.duplicateSlots
        : undefined;
      const duplicateNames: string[] | undefined = Array.isArray(res.data?.duplicateNames)
        ? res.data.duplicateNames
        : undefined;
      const duplicateConflict = appended === 0 && skippedDuplicates > 0;
      let duplicateError: string | undefined;
      if (duplicateConflict) {
        if (action === 'appendWorkload' && duplicateSlots && duplicateSlots.length > 0) {
          const first = duplicateSlots[0];
          duplicateError = `ไม่สามารถบันทึกซ้ำได้: แผนก ${first.clinic || ''} มีข้อมูลในวันและกะเวลานี้แล้วใน Google Sheets (ผู้ป่วย ${Number(first.totalPt || 0)} ราย • รายงานโดย ${first.reporter || '-'}) — หากต้องการแก้ไขยอด กรุณาใช้ปุ่ม "ปรับยอดผู้ป่วย"`;
        } else if (duplicateNames && duplicateNames.length > 0) {
          duplicateError = `ไม่สามารถบันทึกซ้ำได้: ${duplicateNames.join(', ')} มีข้อมูลซ้ำซ้อนอยู่ใน Google Sheets แล้ว`;
        } else {
          duplicateError = 'ไม่สามารถบันทึกซ้ำได้: พบข้อมูลวันและกะเวลาเดียวกันอยู่แล้วใน Google Sheets';
        }
      }
      return {
        ok: !duplicateConflict,
        httpStatus: res.httpStatus,
        appended,
        skippedDuplicates,
        duplicateConflict,
        duplicateSlots,
        duplicateNames,
        readAll: res.data?.readAll,
        error: duplicateError,
        data: res.data,
      };
    } catch (err: any) {
      console.error(`Failed to ${action} via Apps Script:`, err);
      return { ok: false, error: String(err?.message || err || 'Network error') };
    } finally {
      claimedWorkloadSlots.forEach((slot) => inFlightWorkloadSlotKeys.delete(slot));
    }
  })();

  if (action === 'appendWorkload') {
    const boolPromise = runPromise.then((r) => r.ok);
    activeWorkloadAppendPromises.add(boolPromise);
    boolPromise.finally(() => activeWorkloadAppendPromises.delete(boolPromise));
  }

  return await runPromise;
};

/**
 * Atomically appends workloads, leaves, and OT records inside one Apps Script LockService lock
 * when Code.gs supports `appendBundle`, seamlessly falling back to sequential appends on older Code.gs.
 */
export const appendBundleViaAppsScriptDetailed = async (
  gasUrl: string,
  bundle: {
    workloads?: DailyWorkload[];
    leaves?: LeaveRecord[];
    ot?: OTAttendance[];
    includeReadAll?: boolean;
  }
): Promise<{
  ok: boolean;
  httpStatus?: number;
  error?: string;
  workloadsOk: boolean;
  leavesOk: boolean;
  otOk: boolean;
  workloadsDuplicateConflict?: boolean;
  leavesDuplicateConflict?: boolean;
  otDuplicateConflict?: boolean;
  duplicateSlots?: AppsScriptDuplicateSlotInfo[];
  duplicateLeaveNames?: string[];
  duplicateOtNames?: string[];
  readAll?: any;
}> => {
  const rawWorkloads = Array.isArray(bundle.workloads) ? bundle.workloads : [];
  const rawLeaves = Array.isArray(bundle.leaves) ? bundle.leaves : [];
  const rawOt = Array.isArray(bundle.ot) ? bundle.ot : [];

  if (rawWorkloads.length === 0 && rawLeaves.length === 0 && rawOt.length === 0) {
    return { ok: true, workloadsOk: true, leavesOk: true, otOk: true };
  }

  // Single-table requests reuse appendViaAppsScriptDetailed directly (1 round-trip, works on all Code.gs versions)
  const activeTables =
    (rawWorkloads.length > 0 ? 1 : 0) + (rawLeaves.length > 0 ? 1 : 0) + (rawOt.length > 0 ? 1 : 0);
  if (activeTables === 1) {
    if (rawWorkloads.length > 0) {
      const r = await appendViaAppsScriptDetailed(gasUrl, 'appendWorkload', rawWorkloads, {
        includeReadAll: bundle.includeReadAll,
      });
      return {
        ok: r.ok,
        httpStatus: r.httpStatus,
        error: r.error,
        workloadsOk: r.ok,
        leavesOk: true,
        otOk: true,
        workloadsDuplicateConflict: r.duplicateConflict,
        duplicateSlots: r.duplicateSlots,
        readAll: r.readAll,
      };
    }
    if (rawLeaves.length > 0) {
      const r = await appendViaAppsScriptDetailed(gasUrl, 'appendLeave', rawLeaves, {
        includeReadAll: bundle.includeReadAll,
      });
      return {
        ok: r.ok,
        httpStatus: r.httpStatus,
        error: r.error,
        workloadsOk: true,
        leavesOk: r.ok,
        otOk: true,
        leavesDuplicateConflict: r.duplicateConflict,
        duplicateLeaveNames: r.duplicateNames,
        readAll: r.readAll,
      };
    }
    const r = await appendViaAppsScriptDetailed(gasUrl, 'appendOT', rawOt, {
      includeReadAll: bundle.includeReadAll,
    });
    return {
      ok: r.ok,
      httpStatus: r.httpStatus,
      error: r.error,
      workloadsOk: true,
      leavesOk: true,
      otOk: r.ok,
      otDuplicateConflict: r.duplicateConflict,
      duplicateOtNames: r.duplicateNames,
      readAll: r.readAll,
    };
  }

  const claimedWorkloadSlots: string[] = [];
  const uniqueWorkloads: DailyWorkload[] = [];
  const seenBatchSlots = new Set<string>();
  for (const item of rawWorkloads) {
    if (!item || !item.date || !item.clinic) continue;
    const slot = getWorkloadSlotKey(item);
    if (seenBatchSlots.has(slot) || inFlightWorkloadSlotKeys.has(slot)) continue;
    seenBatchSlots.add(slot);
    inFlightWorkloadSlotKeys.add(slot);
    claimedWorkloadSlots.push(slot);
    uniqueWorkloads.push(item);
  }

  const runBundlePromise = (async () => {
    try {
      const res = await requestGasEndpoint(gasUrl, {
        method: 'POST',
        body: {
          action: 'appendBundle',
          payload: {
            workloads: uniqueWorkloads.map(prepareWorkloadForRemote),
            leaves: rawLeaves,
            ot: rawOt.map(prepareOtForRemote),
            includeReadAll: Boolean(bundle.includeReadAll),
          },
        },
      });
      if (res.ok && res.data?.bundled) {
        const wApp = Number(res.data.workloadsAppended || 0);
        const wSkip = Number(res.data.workloadsSkippedDuplicates || 0);
        const lApp = Number(res.data.leavesAppended || 0);
        const lSkip = Number(res.data.leavesSkippedDuplicates || 0);
        const oApp = Number(res.data.otAppended || 0);
        const oSkip = Number(res.data.otSkippedDuplicates || 0);

        const workloadsDuplicateConflict = uniqueWorkloads.length > 0 && wApp === 0 && wSkip > 0;
        const leavesDuplicateConflict = rawLeaves.length > 0 && lApp === 0 && lSkip > 0;
        const otDuplicateConflict = rawOt.length > 0 && oApp === 0 && oSkip > 0;

        const duplicateSlots: AppsScriptDuplicateSlotInfo[] = Array.isArray(
          res.data.workloadsDuplicates
        )
          ? res.data.workloadsDuplicates
          : [];
        const duplicateLeaveNames: string[] = Array.isArray(res.data.leavesDuplicates)
          ? res.data.leavesDuplicates
          : [];
        const duplicateOtNames: string[] = Array.isArray(res.data.otDuplicates)
          ? res.data.otDuplicates
          : [];

        let dupMsg: string | undefined;
        if (workloadsDuplicateConflict) {
          const first = duplicateSlots[0];
          dupMsg = first
            ? `ไม่สามารถบันทึกซ้ำได้: แผนก ${first.clinic || ''} มีข้อมูลในวันและกะเวลานี้แล้วใน Google Sheets (ผู้ป่วย ${Number(first.totalPt || 0)} ราย • รายงานโดย ${first.reporter || '-'})`
            : 'ไม่สามารถบันทึกซ้ำได้: พบข้อมูลภาระงานวันและกะเวลาเดียวกันใน Google Sheets แล้ว';
        } else if (uniqueWorkloads.length === 0 && (leavesDuplicateConflict || otDuplicateConflict)) {
          const dupNames = [...duplicateLeaveNames, ...duplicateOtNames];
          dupMsg = dupNames.length > 0
            ? `ไม่สามารถบันทึกซ้ำได้: ${dupNames.join(', ')} มีข้อมูลซ้ำซ้อนอยู่ใน Google Sheets แล้ว`
            : 'ไม่สามารถบันทึกซ้ำได้: พบข้อมูลซ้ำซ้อนอยู่ใน Google Sheets แล้ว';
        }

        const workloadsOk = !workloadsDuplicateConflict;
        const leavesOk = !leavesDuplicateConflict;
        const otOk = !otDuplicateConflict;

        return {
          ok: uniqueWorkloads.length > 0 ? workloadsOk : (leavesOk || otOk),
          httpStatus: res.httpStatus,
          error: dupMsg,
          workloadsOk,
          leavesOk,
          otOk,
          workloadsDuplicateConflict,
          leavesDuplicateConflict,
          otDuplicateConflict,
          duplicateSlots,
          duplicateLeaveNames,
          duplicateOtNames,
          readAll: res.data.readAll,
        };
      }
      const errMsg = String(res.error || res.data?.error || '');
      const unsupportedAction = !res.ok && errMsg.includes('สงวนสิทธิ์');
      if (!unsupportedAction) {
        const stage = String(res.data?.stage || '');
        return {
          ok: false,
          httpStatus: res.httpStatus,
          error: errMsg || 'บันทึกข้อมูลลง Google Sheet ไม่สำเร็จ',
          workloadsOk: stage === '' ? false : stage !== 'workloads',
          leavesOk: stage === 'ot',
          otOk: false,
        };
      }
    } catch (err: any) {
      return {
        ok: false,
        error: String(err?.message || err || 'Network error'),
        workloadsOk: false,
        leavesOk: rawLeaves.length === 0,
        otOk: rawOt.length === 0,
      };
    } finally {
      claimedWorkloadSlots.forEach((slot) => inFlightWorkloadSlotKeys.delete(slot));
    }

    // Fallback for older Code.gs without `appendBundle`: run strictly sequentially to avoid LockService contention
    let workloadsOk = true;
    let leavesOk = true;
    let otOk = true;
    let workloadsDuplicateConflict = false;
    let leavesDuplicateConflict = false;
    let otDuplicateConflict = false;
    let duplicateSlots: AppsScriptDuplicateSlotInfo[] | undefined;
    let duplicateLeaveNames: string[] | undefined;
    let duplicateOtNames: string[] | undefined;
    let latestReadAll: any;
    const errors: string[] = [];
    let lastStatus: number | undefined;

    const wantReadAllOnLast = Boolean(bundle.includeReadAll);
    const hasOt = rawOt.length > 0;
    const hasLeaves = rawLeaves.length > 0;

    if (uniqueWorkloads.length > 0) {
      const wr = await appendViaAppsScriptDetailed(gasUrl, 'appendWorkload', uniqueWorkloads, {
        includeReadAll: wantReadAllOnLast && !hasLeaves && !hasOt,
      });
      workloadsOk = wr.ok;
      workloadsDuplicateConflict = Boolean(wr.duplicateConflict);
      duplicateSlots = wr.duplicateSlots;
      latestReadAll = wr.readAll || latestReadAll;
      lastStatus = wr.httpStatus ?? lastStatus;
      if (!wr.ok && wr.error) errors.push(wr.error);
    }
    if (hasLeaves && !workloadsDuplicateConflict) {
      const lr = await appendViaAppsScriptDetailed(gasUrl, 'appendLeave', rawLeaves, {
        includeReadAll: wantReadAllOnLast && !hasOt,
      });
      leavesOk = lr.ok;
      leavesDuplicateConflict = Boolean(lr.duplicateConflict);
      duplicateLeaveNames = lr.duplicateNames;
      latestReadAll = lr.readAll || latestReadAll;
      lastStatus = lr.httpStatus ?? lastStatus;
      if (!lr.ok && lr.error) errors.push(lr.error);
    }
    if (hasOt && !workloadsDuplicateConflict) {
      const or = await appendViaAppsScriptDetailed(gasUrl, 'appendOT', rawOt, {
        includeReadAll: wantReadAllOnLast,
      });
      otOk = or.ok;
      otDuplicateConflict = Boolean(or.duplicateConflict);
      duplicateOtNames = or.duplicateNames;
      latestReadAll = or.readAll || latestReadAll;
      lastStatus = or.httpStatus ?? lastStatus;
      if (!or.ok && or.error) errors.push(or.error);
    }

    return {
      ok: uniqueWorkloads.length > 0 ? workloadsOk : (leavesOk || otOk),
      httpStatus: lastStatus,
      error: errors.length > 0 ? errors.join(' • ') : undefined,
      workloadsOk,
      leavesOk,
      otOk,
      workloadsDuplicateConflict,
      leavesDuplicateConflict,
      otDuplicateConflict,
      duplicateSlots,
      duplicateLeaveNames,
      duplicateOtNames,
      readAll: latestReadAll,
    };
  })();

  if (uniqueWorkloads.length > 0) {
    const boolPromise = runBundlePromise.then((r) => r.workloadsOk);
    activeWorkloadAppendPromises.add(boolPromise);
    boolPromise.finally(() => activeWorkloadAppendPromises.delete(boolPromise));
  }

  return await runBundlePromise;
};

/**
 * Appends new data-entry records ONLY (no edit/delete) via Apps Script Web App URL.
 */
export const appendViaAppsScript = async (
  gasUrl: string,
  action: 'appendWorkload' | 'appendLeave' | 'appendOT',
  payload: unknown
): Promise<boolean> => {
  const res = await appendViaAppsScriptDetailed(gasUrl, action, payload);
  return res.ok;
};

export const hasPendingAdminDirtyFlags = (): boolean =>
  isStaffMasterDirty() ||
  isSettingsDirty() ||
  isWorkloadsDirty() ||
  isLeavesDirty() ||
  isOtDirty();

/**
 * 2-Way Apps Script sync for general OPD staff (zero Google Sign-In, zero Admin PIN):
 * - Treats Google Sheets as authoritative single source of truth across all clients
 * - Pushes ONLY unsent local records queued in PendingOutbox (never re-uploads deleted/edited rows)
 */
export const syncPublicViaAppsScript = async (
  gasUrl: string,
  db: AppDatabase,
  options?: { skipOutboxPushIfSupabase?: boolean }
): Promise<{
  accessible: boolean;
  mergedDb: AppDatabase;
  pushedCount: number;
  needsStaffIdUpgrade?: boolean;
  needsLeaveDedupWriteback?: boolean;
  switchedToSupabase?: boolean;
  httpStatus?: number;
  error?: string;
}> => {
  try {
    // Wait for any in-flight direct workload appends before reading remote Sheet to prevent double-append race!
    await waitForInFlightWorkloadAppends();

    const gasRes = await requestGasEndpoint(gasUrl, { method: 'GET', action: 'readAll' });
    if (!gasRes.ok || !gasRes.data) {
      return {
        accessible: false,
        mergedDb: db,
        pushedCount: 0,
        httpStatus: gasRes.httpStatus,
        error: gasRes.error || 'เชื่อมต่อ Apps Script Web App ไม่สำเร็จ',
      };
    }
    const data = gasRes.data;

    const remoteSettingsMap: Record<string, string> = {};
    if (Array.isArray(data.settingsRows)) {
      data.settingsRows.forEach((r: any) => {
        if (Array.isArray(r) && r[0]) {
          remoteSettingsMap[String(r[0]).trim()] = String(r[1] || '').trim();
        }
      });
    }
    if (
      options?.skipOutboxPushIfSupabase !== false &&
      !isExplicitSheetsOverrideActive() &&
      String(remoteSettingsMap['Storage_Provider'] || '').trim().toLowerCase() === 'supabase'
    ) {
      const discoveredSb = resolveSupabaseConfig({
        ...db.settings,
        supabaseUrl: remoteSettingsMap['Supabase_URL'] || db.settings.supabaseUrl,
        supabaseAnonKey: remoteSettingsMap['Supabase_Anon_Key'] || db.settings.supabaseAnonKey,
      });
      if (isValidSupabaseCredentials(discoveredSb)) {
        saveLocalSupabaseConfig(discoveredSb);
        setExplicitSheetsOverrideFlag(false);
        const switchedMerged = mergeRemoteDataRows(
          {
            staffRows: Array.isArray(data.staffRows) ? data.staffRows : [],
            workloadRows: Array.isArray(data.workloadRows) ? data.workloadRows : [],
            leaveRows: Array.isArray(data.leaveRows) ? data.leaveRows : [],
            otRows: Array.isArray(data.otRows) ? data.otRows : [],
            settingsRows: Array.isArray(data.settingsRows) ? data.settingsRows : [],
            auditRows: Array.isArray(data.auditRows) ? data.auditRows : [],
          },
          db
        );
        const resolvedSheetId =
          switchedMerged.settings.spreadsheetId || String(data.spreadsheetId || '').trim();
        return {
          accessible: true,
          pushedCount: 0,
          switchedToSupabase: true,
          httpStatus: gasRes.httpStatus,
          mergedDb: {
            ...switchedMerged,
            settings: {
              ...switchedMerged.settings,
              storageProvider: 'supabase',
              supabaseUrl: discoveredSb.url,
              supabaseAnonKey: discoveredSb.anonKey,
              spreadsheetId: resolvedSheetId || undefined,
              spreadsheetUrl:
                switchedMerged.settings.spreadsheetUrl ||
                (resolvedSheetId
                  ? `https://docs.google.com/spreadsheets/d/${resolvedSheetId}/edit`
                  : undefined),
              gasUrl: switchedMerged.settings.gasUrl || String(data.gasUrl || gasUrl).trim(),
            },
          },
        };
      }
    }

    const deletedWKeys = getDeletedWorkloadKeySet();
    const deletedLKeys = getDeletedLeaveKeySet();
    const deletedOKeys = getDeletedOtKeySet();

    const remoteWorkloads = parseRemoteWorkloadsOnly(
      data.workloadRows,
      db.settings.premiumSubClinics
    ).filter((w: DailyWorkload) => !deletedWKeys.has(workloadKey(w)));

    const rawRemoteLeaves = parseRemoteLeavesOnly(data.leaveRows).filter(
      (l: LeaveRecord) => !deletedLKeys.has(leaveKey(l))
    );
    const remoteLeaves = deduplicateLeaves(rawRemoteLeaves);
    const needsLeaveDedupWriteback = rawRemoteLeaves.length > remoteLeaves.length;

    const remoteOt = parseRemoteOtOnly(data.otRows).filter(
      (o: OTAttendance) => !deletedOKeys.has(otKey(o))
    );

    const remoteWKeys = new Set(remoteWorkloads.map(workloadKey));
    const remoteWSlots = new Set(remoteWorkloads.map(getWorkloadSlotKey));
    const remoteLKeys = new Set(remoteLeaves.map(leaveKey));
    const remoteOKeys = new Set(remoteOt.map(otKey));

    // Prune any outbox records that already arrived in Google Sheets
    pruneOutboxSyncedAgainstRemote({ remoteWKeys, remoteLKeys, remoteOKeys });

    const workloadsToPush = !isWorkloadsDirty()
      ? getPendingOutboxWorkloads().filter(
          (w) =>
            !deletedWKeys.has(workloadKey(w)) &&
            !remoteWKeys.has(workloadKey(w)) &&
            !remoteWSlots.has(getWorkloadSlotKey(w)) &&
            !isWorkloadSlotInFlight(w)
        )
      : [];
    const leavesToPush = !isLeavesDirty()
      ? getPendingOutboxLeaves().filter(
          (l) =>
            !deletedLKeys.has(leaveKey(l)) &&
            !remoteLKeys.has(leaveKey(l)) &&
            !remoteLeaves.some((rl) => isLeaveDuplicateConflict(rl, l))
        )
      : [];
    const otToPush = !isOtDirty()
      ? getPendingOutboxOt().filter(
          (o) => !deletedOKeys.has(otKey(o)) && !remoteOKeys.has(otKey(o))
        )
      : [];

    let pushedCount = 0;
    let justPushedWorkloads: DailyWorkload[] = [];
    let justPushedLeaves: LeaveRecord[] = [];
    let justPushedOt: OTAttendance[] = [];

    if (workloadsToPush.length > 0 || leavesToPush.length > 0 || otToPush.length > 0) {
      const pushRes = await appendBundleViaAppsScriptDetailed(gasUrl, {
        workloads: workloadsToPush,
        leaves: leavesToPush,
        ot: otToPush,
        includeReadAll: true,
      });
      if (pushRes.workloadsOk && workloadsToPush.length > 0) {
        pushedCount += workloadsToPush.length;
        justPushedWorkloads = workloadsToPush;
        markWorkloadOutboxSynced(workloadsToPush);
      }
      if (pushRes.leavesOk && leavesToPush.length > 0) {
        pushedCount += leavesToPush.length;
        justPushedLeaves = leavesToPush;
        markLeaveOutboxSynced(leavesToPush);
      }
      if (pushRes.otOk && otToPush.length > 0) {
        pushedCount += otToPush.length;
        justPushedOt = otToPush;
        markOtOutboxSynced(otToPush);
      }
      if (pushRes.readAll && pushRes.readAll.success) {
        Object.assign(data, pushRes.readAll);
      }
    }

    const mergedDb = mergeRemoteDataRows(
      {
        staffRows: Array.isArray(data.staffRows) ? data.staffRows : [],
        workloadRows: Array.isArray(data.workloadRows) ? data.workloadRows : [],
        leaveRows: Array.isArray(data.leaveRows) ? data.leaveRows : [],
        otRows: Array.isArray(data.otRows) ? data.otRows : [],
        settingsRows: Array.isArray(data.settingsRows) ? data.settingsRows : [],
        auditRows: Array.isArray(data.auditRows) ? data.auditRows : [],
      },
      db,
      {
        justPushedWorkloads,
        justPushedLeaves,
        justPushedOt,
      }
    );
    const resolvedSheetId =
      mergedDb.settings.spreadsheetId || String(data.spreadsheetId || '').trim();
    const needsStaffIdUpgrade =
      Array.isArray(data.staffRows) &&
      data.staffRows.some((r: string[]) => {
        const rawColA = String(r[0] || '').trim();
        const rawName = String(r[1] || '').trim();
        const rawColH = String(r[7] || '').trim();
        if (!rawName) return false;
        const matched = mergedDb.staff.find((s) => s.name.trim() === rawName);
        const targetCode = getStaffEmployeeCode(matched);
        return Boolean(targetCode && (rawColA !== targetCode || rawColH !== targetCode));
      });

    return {
      accessible: true,
      pushedCount,
      needsStaffIdUpgrade,
      needsLeaveDedupWriteback,
      httpStatus: gasRes.httpStatus,
      mergedDb: {
        ...mergedDb,
        settings: {
          ...mergedDb.settings,
          spreadsheetId: resolvedSheetId || undefined,
          spreadsheetUrl:
            mergedDb.settings.spreadsheetUrl ||
            (resolvedSheetId
              ? `https://docs.google.com/spreadsheets/d/${resolvedSheetId}/edit`
              : undefined),
          gasUrl: mergedDb.settings.gasUrl || String(data.gasUrl || gasUrl).trim(),
        },
      },
    };
  } catch (err: any) {
    return {
      accessible: false,
      mergedDb: db,
      pushedCount: 0,
      error: String(err?.message || err || 'เชื่อมต่อ Apps Script Web App ไม่สำเร็จ'),
    };
  }
};

function parseRemoteWorkloadsOnly(
  workloadRows: unknown,
  premiumSubClinics?: string[]
): DailyWorkload[] {
  if (!Array.isArray(workloadRows)) return [];
  return workloadRows
    .filter((r: string[]) => (r[0] || '').trim() && (r[2] || '').trim())
    .map((r: string[], idx: number) => {
      const adultPt = Number(r[4] || 0);
      const childPt = Number(r[5] || 0);
      const rawRecordType = String(r[17] || '').trim();
      const recordType: WorkloadRecordType | undefined =
        rawRecordType === 'PREMIUM_POOL' || rawRecordType === 'PREMIUM_SUB' || rawRecordType === 'STANDARD'
          ? rawRecordType
          : undefined;
      return normalizeWorkloadRecord(
        {
          id: `REC-CHK-${idx}`,
          date: String(r[0] || '').trim(),
          shift: String(r[1] || 'ในเวลา 08:00-16:00').trim() as WorkShift,
          clinic: String(r[2] || '').trim(),
          totalPt: Math.max(Number(r[3] || 0), adultPt + childPt),
          adultPt,
          childPt,
          admit: Number(r[6] || 0),
          hn: Number(r[7] || 0),
          rn: Number(r[8] || 0),
          pn: Number(r[9] || 0),
          na: Number(r[10] || 0),
          clerk: Number(r[11] || 0),
          serviceWorker: Number(r[12] || 0),
          note: String(r[13] || '').trim(),
          reporter: String(r[14] || '').trim(),
          clinicGroup: String(r[15] || '').trim() || undefined,
          poolId: String(r[16] || '').trim() || undefined,
          recordType,
        },
        premiumSubClinics
      );
    });
}

function parseRemoteLeavesOnly(leaveRows: unknown): LeaveRecord[] {
  if (!Array.isArray(leaveRows)) return [];
  return leaveRows
    .filter((r: string[]) => (r[0] || '').trim() && (r[2] || '').trim())
    .map((r: string[], idx: number) => {
      const rawPos = (r[3] || 'RN').trim();
      const { start: sDate, end: eDate } = normalizeLeaveRange(
        String(r[0] || '').trim(),
        String(r[1] || r[0] || '').trim()
      );
      const rawDays = Number(r[6]);
      return {
        id: `LV-CHK-${idx}`,
        startDate: sDate,
        endDate: eDate,
        staffName: normalizeStaffNameKey(String(r[2] || '').trim()),
        position: normalizeStaffPosition(rawPos),
        clinic: String(r[4] || '').trim(),
        leaveType: String(r[5] || 'ลาป่วย').trim() as LeaveType,
        days: Number.isFinite(rawDays) && rawDays > 0 ? rawDays : 1,
        note: String(r[7] || '').trim(),
      };
    });
}

function parseRemoteOtOnly(otRows: unknown): OTAttendance[] {
  if (!Array.isArray(otRows)) return [];
  return otRows
    .filter((r: string[]) => (r[0] || '').trim() && (r[2] || '').trim())
    .map((r: string[], idx: number) => parseSheetOtRecord(r, `OT-CHK-${idx}`));
}

/**
 * Direct immediate Admin overwrite for a specific modified table via Apps Script Web App URL.
 * Bypasses GET pre-sync and verifies the remote sheet reflects the exact overwrite/deletion.
 */
export const pushAdminTableViaAppsScript = async (params: {
  gasUrl: string;
  adminPin: string;
  table: DirtyDomain;
  db: AppDatabase;
  auditEntry?: AuditLogEntry;
  expectedDirtyVersion: number;
}): Promise<{ ok: boolean; error?: string }> => {
  const { gasUrl, adminPin, table, db, auditEntry, expectedDirtyVersion } = params;
  if (!gasUrl || !adminPin) {
    return { ok: false, error: 'ไม่มี Web App URL หรือรหัส Admin PIN' };
  }

  try {
    const payload: Record<string, unknown> = {
      dirty: {
        staff: table === 'staff',
        settings: table === 'settings',
        workloads: table === 'workloads',
        leaves: table === 'leaves',
        ot: table === 'ot',
      },
    };
    if (table === 'staff') {
      payload.staff = db.staff.map(prepareStaffForRemote);
    }
    if (table === 'workloads') payload.workloads = db.workloads.map(prepareWorkloadForRemote);
    if (table === 'leaves') payload.leaves = db.leaves;
    if (table === 'ot') payload.ot = db.ot.map(prepareOtForRemote);
    if (table === 'settings') {
      payload.settings = {
        ...db.settings,
        staffEmployeeCodes: buildStaffEmployeeCodesMap(db.staff),
      };
    }
    if (auditEntry) payload.auditLogs = [auditEntry];

    const gasRes = await requestGasEndpoint(gasUrl, {
      method: 'POST',
      body: {
        action: 'syncAdminAll',
        adminPin,
        payload,
      },
    });

    if (!gasRes.ok || !gasRes.data) {
      return { ok: false, error: String(gasRes.error || 'Apps Script ปฏิเสธการบันทึก') };
    }

    const data = gasRes.data;

    if (table === 'workloads' && Array.isArray(data.workloadRows)) {
      const remoteParsed = parseRemoteWorkloadsOnly(
        data.workloadRows,
        db.settings.premiumSubClinics
      );
      const deletedSet = getDeletedWorkloadKeySet();
      const stillHasDeleted = remoteParsed.some((r) => deletedSet.has(workloadKey(r)));
      if (stillHasDeleted || remoteParsed.length !== db.workloads.length) {
        return {
          ok: false,
          error: 'Google Sheet ยังคืนค่ารายการเดิมหลังลบ/แก้ไข กรุณาอัปเดตและ Deploy Code.gs เวอร์ชันล่าสุด',
        };
      }
      clearWorkloadsDirty(expectedDirtyVersion);
      if (getWorkloadsDirtyVersion() === 0) {
        clearAllWorkloadTombstones();
      }
    } else if (table === 'leaves' && Array.isArray(data.leaveRows)) {
      const remoteParsed = parseRemoteLeavesOnly(data.leaveRows);
      const deletedSet = getDeletedLeaveKeySet();
      const stillHasDeleted = remoteParsed.some((r) => deletedSet.has(leaveKey(r)));
      if (stillHasDeleted || remoteParsed.length !== db.leaves.length) {
        return {
          ok: false,
          error: 'Google Sheet ยังคืนค่าวันลาเดิมหลังลบ/แก้ไข กรุณาอัปเดตและ Deploy Code.gs เวอร์ชันล่าสุด',
        };
      }
      clearLeavesDirty(expectedDirtyVersion);
      if (getLeavesDirtyVersion() === 0) {
        clearAllLeaveTombstones();
      }
    } else if (table === 'ot' && Array.isArray(data.otRows)) {
      const remoteParsed = parseRemoteOtOnly(data.otRows);
      const deletedSet = getDeletedOtKeySet();
      const stillHasDeleted = remoteParsed.some((r) => deletedSet.has(otKey(r)));
      if (stillHasDeleted || remoteParsed.length !== db.ot.length) {
        return {
          ok: false,
          error: 'Google Sheet ยังคืนค่ารายการ OT เดิมหลังลบ/แก้ไข กรุณาอัปเดตและ Deploy Code.gs เวอร์ชันล่าสุด',
        };
      }
      clearOtDirty(expectedDirtyVersion);
      if (getOtDirtyVersion() === 0) {
        clearAllOtTombstones();
      }
    } else if (table === 'staff') {
      clearStaffMasterDirty(expectedDirtyVersion);
    } else if (table === 'settings') {
      clearSettingsDirty(expectedDirtyVersion);
    }

    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err || 'Network error') };
  }
};

/**
 * Direct immediate Admin overwrite for a specific modified table via Google OAuth API.
 */
export const pushAdminTableViaOAuth = async (params: {
  accessToken: string;
  spreadsheetId: string;
  table: DirtyDomain;
  db: AppDatabase;
  auditEntry?: AuditLogEntry;
  expectedDirtyVersion: number;
}): Promise<{ ok: boolean; error?: string }> => {
  const { accessToken, spreadsheetId, table, db, auditEntry, expectedDirtyVersion } = params;
  try {
    await ensureSpreadsheetTabs(accessToken, spreadsheetId);

    const clearAndPut = async (
      clearRange: string,
      putRange: string,
      values: (string | number)[][]
    ) => {
      const clearRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(clearRange)}:clear`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (!clearRes.ok) {
        throw parseSheetsApiError(await clearRes.text(), 'ล้างข้อมูลเดิมในชีทไม่สำเร็จ');
      }
      const putRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(putRange)}?valueInputOption=USER_ENTERED`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ values }),
        }
      );
      if (!putRes.ok) {
        throw parseSheetsApiError(await putRes.text(), 'บันทึกทับลงชีทไม่สำเร็จ');
      }
    };

    if (table === 'workloads') {
      const bodyRows = db.workloads.map((w) => [
        w.date,
        w.shift,
        w.clinic,
        getEffectiveTotalPt(w),
        w.adultPt,
        w.childPt,
        w.admit,
        w.hn,
        w.rn,
        w.pn,
        w.na ?? w.pca ?? 0,
        w.clerk,
        w.serviceWorker,
        encodeWorkloadNoteForSheet(w),
        w.reporter,
        w.clinicGroup || '',
        w.poolId || '',
        w.recordType || 'STANDARD',
      ]);
      await clearAndPut('Daily_Workload!A2:R', `Daily_Workload!A2:R${bodyRows.length + 1}`, bodyRows);
      clearWorkloadsDirty(expectedDirtyVersion);
      if (getWorkloadsDirtyVersion() === 0) clearAllWorkloadTombstones();
    } else if (table === 'leaves') {
      const bodyRows = db.leaves.map((l) => [
        l.startDate,
        l.endDate,
        l.staffName,
        l.position,
        l.clinic,
        l.leaveType,
        l.days,
        l.note || '',
      ]);
      await clearAndPut('Leave_Records!A2:H', `Leave_Records!A2:H${bodyRows.length + 1}`, bodyRows);
      clearLeavesDirty(expectedDirtyVersion);
      if (getLeavesDirtyVersion() === 0) clearAllLeaveTombstones();
    } else if (table === 'ot') {
      const bodyRows = db.ot.map((o) => [
        o.date,
        o.shift,
        o.staffName,
        o.position,
        o.homeClinic,
        formatOtWorkClinicForSheet(o.workClinic, o.hours, o.shift),
        getEffectiveOtHours(o),
        o.employeeCode || '',
      ]);
      await clearAndPut('OT_Attendance!A2:H', `OT_Attendance!A2:H${bodyRows.length + 1}`, bodyRows);
      clearOtDirty(expectedDirtyVersion);
      if (getOtDirtyVersion() === 0) clearAllOtTombstones();
    } else if (table === 'staff') {
      const ok = await syncStaffMasterToSheet(accessToken, spreadsheetId, db.staff);
      if (!ok) return { ok: false, error: 'อัปเดต Staff_Master ไม่สำเร็จ' };
      clearStaffMasterDirty(expectedDirtyVersion);
    } else if (table === 'settings') {
      const bodyRows = buildSettingsSheetRows(db.settings, db.staff).slice(1);
      await clearAndPut('Settings!A2:B', `Settings!A2:B${bodyRows.length + 1}`, bodyRows);
      clearSettingsDirty(expectedDirtyVersion);
    }

    if (auditEntry) {
      await appendAuditLogToSheet(accessToken, spreadsheetId, auditEntry);
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err || 'OAuth write error') };
  }
};

/**
 * Atomic targeted single-row Admin Edit/Delete via Apps Script Web App URL.
 * Serialized under LockService on Code.gs so concurrent clinic saves from other devices are never lost.
 * Falls back cleanly to a fresh Read-Modify-Write over syncAdminAll if deployed Code.gs is an older version.
 */
export const pushTargetedAdminRowMutationViaAppsScript = async (params: {
  gasUrl: string;
  adminPin: string;
  action: 'updateWorkload' | 'deleteWorkload' | 'updateLeave' | 'deleteLeave' | 'updateOT' | 'deleteOT';
  table: 'workloads' | 'leaves' | 'ot';
  target: DailyWorkload | LeaveRecord | OTAttendance;
  updated?: DailyWorkload | LeaveRecord | OTAttendance;
  db: AppDatabase;
  auditEntry: AuditLogEntry;
  expectedDirtyVersion?: number;
  insertIfMissing?: boolean;
}): Promise<{
  ok: boolean;
  notFound?: boolean;
  error?: string;
  syncedDb?: AppDatabase;
}> => {
  const {
    gasUrl,
    adminPin,
    action,
    table,
    target,
    updated,
    db,
    auditEntry,
    expectedDirtyVersion,
    insertIfMissing,
  } = params;
  if (!gasUrl || !adminPin) {
    return { ok: false, error: 'ไม่มี Web App URL หรือรหัส Admin PIN' };
  }

  const buildSyncedDbFromPayload = (
    data: any,
    sourceDb: AppDatabase,
    pendingAudits?: AuditLogEntry[]
  ): AppDatabase => {
    const merged = mergeRemoteDataRows(
      {
        staffRows: Array.isArray(data.staffRows) ? data.staffRows : [],
        workloadRows: Array.isArray(data.workloadRows) ? data.workloadRows : [],
        leaveRows: Array.isArray(data.leaveRows) ? data.leaveRows : [],
        otRows: Array.isArray(data.otRows) ? data.otRows : [],
        settingsRows: Array.isArray(data.settingsRows) ? data.settingsRows : [],
        auditRows: Array.isArray(data.auditRows) ? data.auditRows : [],
      },
      sourceDb,
      pendingAudits ? { justPushedAudits: pendingAudits } : undefined
    );
    const resolvedSheetId =
      merged.settings.spreadsheetId || String(data.spreadsheetId || '').trim();
    return {
      ...merged,
      settings: {
        ...merged.settings,
        spreadsheetId: resolvedSheetId || undefined,
        spreadsheetUrl:
          merged.settings.spreadsheetUrl ||
          (resolvedSheetId ? `https://docs.google.com/spreadsheets/d/${resolvedSheetId}/edit` : undefined),
        gasUrl: merged.settings.gasUrl || String(data.gasUrl || gasUrl).trim(),
      },
    };
  };

  try {
    const serializedTarget =
      table === 'workloads'
        ? prepareWorkloadForRemote(target as DailyWorkload)
        : table === 'ot'
        ? prepareOtForRemote(target as OTAttendance)
        : target;
    const serializedUpdated =
      updated && table === 'workloads'
        ? prepareWorkloadForRemote(updated as DailyWorkload)
        : updated && table === 'ot'
        ? prepareOtForRemote(updated as OTAttendance)
        : updated;

    const gasRes = await requestGasEndpoint(gasUrl, {
      method: 'POST',
      body: {
        action,
        adminPin,
        payload: {
          target: serializedTarget,
          updated: serializedUpdated,
          auditEntry,
          ...(insertIfMissing ? { insertIfMissing: true } : {}),
        },
      },
    });

    if (!gasRes.ok && !gasRes.data) {
      return { ok: false, error: gasRes.error || `HTTP ${gasRes.httpStatus}` };
    }

    const data = gasRes.data;

    // Case 1: New Code.gs responded to targeted endpoint
    if (data && data.targeted === true) {
      if (data.notFound) {
        if (table === 'workloads') {
          if (expectedDirtyVersion !== undefined) clearWorkloadsDirty(expectedDirtyVersion);
          clearWorkloadTombstone(target as DailyWorkload);
        } else if (table === 'leaves') {
          if (expectedDirtyVersion !== undefined) clearLeavesDirty(expectedDirtyVersion);
          clearLeaveTombstone(target as LeaveRecord);
        } else {
          if (expectedDirtyVersion !== undefined) clearOtDirty(expectedDirtyVersion);
          clearOtTombstone(target as OTAttendance);
        }
        const syncedDb = buildSyncedDbFromPayload(data, db);
        return {
          ok: false,
          notFound: true,
          error: String(data.error || 'ไม่พบรายการเดิมใน Google Sheets'),
          syncedDb,
        };
      }

      if (data.success === false) {
        return { ok: false, error: String(data.error || 'Apps Script ปฏิเสธการบันทึก') };
      }

      if (table === 'workloads') {
        if (expectedDirtyVersion !== undefined) clearWorkloadsDirty(expectedDirtyVersion);
        if (getWorkloadsDirtyVersion() === 0) clearAllWorkloadTombstones();
      } else if (table === 'leaves') {
        if (expectedDirtyVersion !== undefined) clearLeavesDirty(expectedDirtyVersion);
        if (getLeavesDirtyVersion() === 0) clearAllLeaveTombstones();
      } else {
        if (expectedDirtyVersion !== undefined) clearOtDirty(expectedDirtyVersion);
        if (getOtDirtyVersion() === 0) clearAllOtTombstones();
      }
      markAuditOutboxSynced([auditEntry]);

      const syncedDb = buildSyncedDbFromPayload(data, db, [auditEntry]);
      return { ok: true, syncedDb };
    }

    // Case 2: PIN rejected or explicit failure unrelated to missing targeted route
    const errText = String(data?.error || '');
    const isUnsupportedActionFallback =
      data && data.success === false && errText.includes('สงวนสิทธิ์');
    if (data && data.success === false && !isUnsupportedActionFallback) {
      return { ok: false, error: errText || 'Apps Script ปฏิเสธการบันทึก' };
    }

    // Case 3: Older Code.gs deployed — perform safe Read-Modify-Write on freshest remote rows
    const freshRes = await requestGasEndpoint(gasUrl, { method: 'GET', action: 'readAll' });
    if (!freshRes.ok || !freshRes.data) {
      return { ok: false, error: String(freshRes.error || 'อ่านข้อมูลล่าสุดจากชีทไม่สำเร็จ') };
    }
    const freshData = freshRes.data;

    let nextTableRows: unknown[] = [];
    if (table === 'workloads') {
      const remoteList = parseRemoteWorkloadsOnly(
        freshData.workloadRows,
        db.settings.premiumSubClinics
      );
      const targetFullKey = workloadKey(target as DailyWorkload);
      const matchIdx = remoteList.findIndex((w) => workloadKey(w) === targetFullKey);
      if (action === 'updateWorkload' && updated) {
        if (matchIdx >= 0) {
          remoteList[matchIdx] = updated as DailyWorkload;
        } else {
          remoteList.unshift(updated as DailyWorkload);
        }
      } else if (matchIdx >= 0) {
        remoteList.splice(matchIdx, 1);
      }
      nextTableRows = remoteList.map(prepareWorkloadForRemote);
    } else if (table === 'leaves') {
      const remoteList = parseRemoteLeavesOnly(freshData.leaveRows);
      const targetFullKey = leaveKey(target as LeaveRecord);
      const matchIdx = remoteList.findIndex((l) => leaveKey(l) === targetFullKey);
      if (action === 'updateLeave' && updated) {
        if (matchIdx >= 0) {
          remoteList[matchIdx] = updated as LeaveRecord;
        } else {
          remoteList.unshift(updated as LeaveRecord);
        }
      } else if (matchIdx >= 0) {
        remoteList.splice(matchIdx, 1);
      }
      nextTableRows = remoteList;
    } else {
      const remoteList = parseRemoteOtOnly(freshData.otRows);
      const targetFullKey = otKey(target as OTAttendance);
      const matchIdx = remoteList.findIndex((o) => otKey(o) === targetFullKey);
      if (action === 'updateOT' && updated) {
        if (matchIdx >= 0) {
          remoteList[matchIdx] = updated as OTAttendance;
        } else {
          remoteList.unshift(updated as OTAttendance);
        }
      } else if (matchIdx >= 0) {
        remoteList.splice(matchIdx, 1);
      }
      nextTableRows = remoteList.map(prepareOtForRemote);
    }

    const rmwRes = await requestGasEndpoint(gasUrl, {
      method: 'POST',
      body: {
        action: 'syncAdminAll',
        adminPin,
        payload: {
          dirty: {
            staff: false,
            settings: false,
            workloads: table === 'workloads',
            leaves: table === 'leaves',
            ot: table === 'ot',
          },
          [table]: nextTableRows,
          auditLogs: [auditEntry],
        },
      },
    });

    if (!rmwRes.ok || !rmwRes.data) {
      return { ok: false, error: String(rmwRes.error || 'Apps Script ปฏิเสธการบันทึก') };
    }
    const rmwData = rmwRes.data;

    if (table === 'workloads' && Array.isArray(rmwData.workloadRows)) {
      const remoteParsed = parseRemoteWorkloadsOnly(
        rmwData.workloadRows,
        db.settings.premiumSubClinics
      );
      const deletedSet = getDeletedWorkloadKeySet();
      if (remoteParsed.some((r) => deletedSet.has(workloadKey(r)))) {
        return {
          ok: false,
          error: 'Google Sheet ยังคืนค่ารายการเดิมหลังลบ/แก้ไข กรุณาอัปเดตและ Deploy Code.gs เวอร์ชันล่าสุด',
        };
      }
      if (expectedDirtyVersion !== undefined) clearWorkloadsDirty(expectedDirtyVersion);
      if (getWorkloadsDirtyVersion() === 0) clearAllWorkloadTombstones();
    } else if (table === 'leaves' && Array.isArray(rmwData.leaveRows)) {
      const remoteParsed = parseRemoteLeavesOnly(rmwData.leaveRows);
      const deletedSet = getDeletedLeaveKeySet();
      if (remoteParsed.some((r) => deletedSet.has(leaveKey(r)))) {
        return {
          ok: false,
          error: 'Google Sheet ยังคืนค่าวันลาเดิมหลังลบ/แก้ไข กรุณาอัปเดตและ Deploy Code.gs เวอร์ชันล่าสุด',
        };
      }
      if (expectedDirtyVersion !== undefined) clearLeavesDirty(expectedDirtyVersion);
      if (getLeavesDirtyVersion() === 0) clearAllLeaveTombstones();
    } else if (table === 'ot' && Array.isArray(rmwData.otRows)) {
      const remoteParsed = parseRemoteOtOnly(rmwData.otRows);
      const deletedSet = getDeletedOtKeySet();
      if (remoteParsed.some((r) => deletedSet.has(otKey(r)))) {
        return {
          ok: false,
          error: 'Google Sheet ยังคืนค่ารายการ OT เดิมหลังลบ/แก้ไข กรุณาอัปเดตและ Deploy Code.gs เวอร์ชันล่าสุด',
        };
      }
      if (expectedDirtyVersion !== undefined) clearOtDirty(expectedDirtyVersion);
      if (getOtDirtyVersion() === 0) clearAllOtTombstones();
    }
    markAuditOutboxSynced([auditEntry]);

    const syncedDb = buildSyncedDbFromPayload(rmwData, db, [auditEntry]);
    return { ok: true, syncedDb };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err || 'Network error') };
  }
};

/**
 * Public (non-Admin) targeted patient-count adjustment via Apps Script Web App URL.
 * Code.gs updates ONLY Total_Pt, Adult_Pt, Child_Pt, Admit (and referral JSON if referral clinic)
 * while preserving original staffing, date, shift, clinic, and off-duty metadata.
 */
export const pushPublicWorkloadPatientAdjustmentViaAppsScript = async (params: {
  gasUrl: string;
  target: DailyWorkload;
  updated: DailyWorkload;
  db: AppDatabase;
  auditEntry: AuditLogEntry;
  expectedDirtyVersion?: number;
}): Promise<{
  ok: boolean;
  notFound?: boolean;
  unsupportedAction?: boolean;
  error?: string;
  syncedDb?: AppDatabase;
}> => {
  const { gasUrl, target, updated, db, auditEntry, expectedDirtyVersion } = params;
  if (!gasUrl) {
    return { ok: false, error: 'ไม่มี Web App URL' };
  }

  const buildSyncedDbFromPayload = (
    data: any,
    sourceDb: AppDatabase,
    pendingAudits?: AuditLogEntry[]
  ): AppDatabase => {
    const merged = mergeRemoteDataRows(
      {
        staffRows: Array.isArray(data.staffRows) ? data.staffRows : [],
        workloadRows: Array.isArray(data.workloadRows) ? data.workloadRows : [],
        leaveRows: Array.isArray(data.leaveRows) ? data.leaveRows : [],
        otRows: Array.isArray(data.otRows) ? data.otRows : [],
        settingsRows: Array.isArray(data.settingsRows) ? data.settingsRows : [],
        auditRows: Array.isArray(data.auditRows) ? data.auditRows : [],
      },
      sourceDb,
      pendingAudits ? { justPushedAudits: pendingAudits } : undefined
    );
    const resolvedSheetId =
      merged.settings.spreadsheetId || String(data.spreadsheetId || '').trim();
    return {
      ...merged,
      settings: {
        ...merged.settings,
        spreadsheetId: resolvedSheetId || undefined,
        spreadsheetUrl:
          merged.settings.spreadsheetUrl ||
          (resolvedSheetId ? `https://docs.google.com/spreadsheets/d/${resolvedSheetId}/edit` : undefined),
        gasUrl: merged.settings.gasUrl || String(data.gasUrl || gasUrl).trim(),
      },
    };
  };

  try {
    await waitForInFlightWorkloadAppends();
    const gasRes = await requestGasEndpoint(gasUrl, {
      method: 'POST',
      body: {
        action: 'adjustWorkloadPatients',
        payload: {
          target: prepareWorkloadForRemote(target),
          updated: prepareWorkloadForRemote(updated),
          auditEntry,
        },
      },
    });

    if (!gasRes.ok && !gasRes.data) {
      return { ok: false, error: gasRes.error || `HTTP ${gasRes.httpStatus}` };
    }
    const data = gasRes.data;

    if (data && data.targeted === true) {
      if (data.notFound) {
        if (expectedDirtyVersion !== undefined) {
          clearWorkloadsDirty(expectedDirtyVersion);
        }
        clearWorkloadTombstone(target);
        const syncedDb = buildSyncedDbFromPayload(data, db);
        return {
          ok: false,
          notFound: true,
          error: String(data.error || 'ไม่พบรายการเดิมใน Google Sheets'),
          syncedDb,
        };
      }
      if (data.success === false) {
        return { ok: false, error: String(data.error || 'Apps Script ปฏิเสธการปรับยอดผู้ป่วย') };
      }
      if (expectedDirtyVersion !== undefined) {
        clearWorkloadsDirty(expectedDirtyVersion);
        if (getWorkloadsDirtyVersion() === 0) clearAllWorkloadTombstones();
      } else {
        clearWorkloadTombstone(target);
      }
      markAuditOutboxSynced([auditEntry]);
      const syncedDb = buildSyncedDbFromPayload(data, db, [auditEntry]);
      return { ok: true, syncedDb };
    }

    const errText = String(data?.error || '');
    if (data && data.success === false && errText.includes('สงวนสิทธิ์')) {
      return {
        ok: false,
        unsupportedAction: true,
        error: 'Apps Script เวอร์ชันที่ใช้งานยังไม่รองรับการปรับยอดผู้ป่วยทั่วไป กรุณาให้ผู้ดูแลระบบ Deploy Code.gs เวอร์ชันล่าสุด',
      };
    }

    return { ok: false, error: errText || 'Apps Script ปฏิเสธการปรับยอดผู้ป่วย' };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err || 'Network error') };
  }
};

/**
 * Targeted single-row Admin Staff mutation via Apps Script Web App URL.
 * Updates/inserts/deletes ONLY the affected Staff_Master row (and matching OT rows' name/code cells).
 */
export const pushTargetedAdminStaffMutationViaAppsScript = async (params: {
  gasUrl: string;
  adminPin: string;
  action: 'addStaff' | 'updateStaff' | 'deleteStaff';
  target?: StaffMember;
  updated?: StaffMember;
  previousStaffId?: string;
  propagateOt?: boolean;
  insertIfMissing?: boolean;
  db: AppDatabase;
  auditEntry?: AuditLogEntry;
  expectedDirtyVersion: number;
  expectedOtDirtyVersion?: number | null;
}): Promise<{
  ok: boolean;
  notFound?: boolean;
  error?: string;
  syncedDb?: AppDatabase;
}> => {
  const {
    gasUrl,
    adminPin,
    action,
    target,
    updated,
    previousStaffId,
    propagateOt,
    insertIfMissing,
    db,
    auditEntry,
    expectedDirtyVersion,
    expectedOtDirtyVersion,
  } = params;
  if (!gasUrl || !adminPin) {
    return { ok: false, error: 'ไม่มี Web App URL หรือรหัส Admin PIN' };
  }

  const buildSyncedDb = (data: any): AppDatabase => {
    const merged = mergeRemoteDataRows(
      {
        staffRows: Array.isArray(data.staffRows) ? data.staffRows : [],
        workloadRows: Array.isArray(data.workloadRows) ? data.workloadRows : [],
        leaveRows: Array.isArray(data.leaveRows) ? data.leaveRows : [],
        otRows: Array.isArray(data.otRows) ? data.otRows : [],
        settingsRows: Array.isArray(data.settingsRows) ? data.settingsRows : [],
        auditRows: Array.isArray(data.auditRows) ? data.auditRows : [],
      },
      db,
      auditEntry ? { justPushedAudits: [auditEntry] } : undefined
    );
    const resolvedSheetId =
      merged.settings.spreadsheetId || String(data.spreadsheetId || '').trim();
    return {
      ...merged,
      settings: {
        ...merged.settings,
        spreadsheetId: resolvedSheetId || undefined,
        spreadsheetUrl:
          merged.settings.spreadsheetUrl ||
          (resolvedSheetId ? `https://docs.google.com/spreadsheets/d/${resolvedSheetId}/edit` : undefined),
        gasUrl: merged.settings.gasUrl || String(data.gasUrl || gasUrl).trim(),
      },
    };
  };

  try {
    const gasRes = await requestGasEndpoint(gasUrl, {
      method: 'POST',
      body: {
        action,
        adminPin,
        payload: {
          ...(target ? { target: prepareStaffForRemote(target) } : {}),
          ...(updated ? { updated: prepareStaffForRemote(updated) } : {}),
          ...(previousStaffId ? { previousStaffId } : {}),
          ...(propagateOt ? { propagateOt: true } : {}),
          ...(insertIfMissing ? { insertIfMissing: true } : {}),
          ...(auditEntry ? { auditEntry } : {}),
        },
      },
    });

    if (!gasRes.ok && !gasRes.data) {
      return { ok: false, error: String(gasRes.error || `HTTP ${gasRes.httpStatus}`) };
    }
    const data = gasRes.data;

    if (data && data.targeted === true) {
      if (data.notFound) {
        clearStaffMasterDirty(expectedDirtyVersion);
        return {
          ok: false,
          notFound: true,
          error: String(data.error || 'ไม่พบรายชื่อบุคลากรเดิมใน Google Sheets'),
          syncedDb: buildSyncedDb(data),
        };
      }
      if (data.success === false) {
        return { ok: false, error: String(data.error || 'Apps Script ปฏิเสธการบันทึก') };
      }
      clearStaffMasterDirty(expectedDirtyVersion);
      if (propagateOt && expectedOtDirtyVersion !== undefined && expectedOtDirtyVersion !== null) {
        clearOtDirty(expectedOtDirtyVersion);
      }
      if (auditEntry) markAuditOutboxSynced([auditEntry]);
      return { ok: true, syncedDb: buildSyncedDb(data) };
    }

    const errText = String(data?.error || '');
    const isUnsupportedActionFallback =
      data && data.success === false && errText.includes('สงวนสิทธิ์');
    if (data && data.success === false && !isUnsupportedActionFallback) {
      return { ok: false, error: errText || 'Apps Script ปฏิเสธการบันทึก' };
    }

    // Fallback for older Code.gs without targeted staff route: send via syncAdminAll for staff (never touch settings)
    const fallbackRes = await pushAdminTableViaAppsScript({
      gasUrl,
      adminPin,
      table: 'staff',
      db,
      auditEntry,
      expectedDirtyVersion,
    });
    if (fallbackRes.ok && propagateOt && expectedOtDirtyVersion !== undefined && expectedOtDirtyVersion !== null) {
      await pushAdminTableViaAppsScript({
        gasUrl,
        adminPin,
        table: 'ot',
        db,
        expectedDirtyVersion: expectedOtDirtyVersion,
      });
    }
    return fallbackRes;
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err || 'Network error') };
  }
};

/**
 * Targeted Settings key-only update via Apps Script Web App URL.
 * Updates ONLY the changed Settings key rows without rewriting unrelated keys or headers.
 */
export const pushTargetedSettingsKeysViaAppsScript = async (params: {
  gasUrl: string;
  adminPin: string;
  changedEntries: Array<[string, string]>;
  db: AppDatabase;
  auditEntry?: AuditLogEntry;
  expectedDirtyVersion: number;
}): Promise<{
  ok: boolean;
  error?: string;
  syncedDb?: AppDatabase;
}> => {
  const { gasUrl, adminPin, changedEntries, db, auditEntry, expectedDirtyVersion } = params;
  if (changedEntries.length === 0) {
    clearSettingsDirty(expectedDirtyVersion);
    return { ok: true };
  }
  if (!gasUrl || !adminPin) {
    return { ok: false, error: 'ไม่มี Web App URL หรือรหัส Admin PIN' };
  }

  try {
    const gasRes = await requestGasEndpoint(gasUrl, {
      method: 'POST',
      body: {
        action: 'updateSettingsKeys',
        adminPin,
        payload: {
          entries: changedEntries,
          ...(auditEntry ? { auditEntry } : {}),
        },
      },
    });

    if (!gasRes.ok && !gasRes.data) {
      return { ok: false, error: String(gasRes.error || `HTTP ${gasRes.httpStatus}`) };
    }
    const data = gasRes.data;

    if (data && data.targeted === true) {
      if (data.success === false) {
        return { ok: false, error: String(data.error || 'Apps Script ปฏิเสธการบันทึก') };
      }
      clearSettingsDirty(expectedDirtyVersion);
      if (auditEntry) markAuditOutboxSynced([auditEntry]);
      const merged = mergeRemoteDataRows(
        {
          staffRows: Array.isArray(data.staffRows) ? data.staffRows : [],
          workloadRows: Array.isArray(data.workloadRows) ? data.workloadRows : [],
          leaveRows: Array.isArray(data.leaveRows) ? data.leaveRows : [],
          otRows: Array.isArray(data.otRows) ? data.otRows : [],
          settingsRows: Array.isArray(data.settingsRows) ? data.settingsRows : [],
          auditRows: Array.isArray(data.auditRows) ? data.auditRows : [],
        },
        db,
        auditEntry ? { justPushedAudits: [auditEntry] } : undefined
      );
      const resolvedSheetId =
        merged.settings.spreadsheetId || String(data.spreadsheetId || '').trim();
      return {
        ok: true,
        syncedDb: {
          ...merged,
          settings: {
            ...merged.settings,
            spreadsheetId: resolvedSheetId || undefined,
            spreadsheetUrl:
              merged.settings.spreadsheetUrl ||
              (resolvedSheetId ? `https://docs.google.com/spreadsheets/d/${resolvedSheetId}/edit` : undefined),
            gasUrl: merged.settings.gasUrl || String(data.gasUrl || gasUrl).trim(),
          },
        },
      };
    }

    const errText = String(data?.error || '');
    const isUnsupportedActionFallback =
      data && data.success === false && errText.includes('สงวนสิทธิ์');
    if (data && data.success === false && !isUnsupportedActionFallback) {
      return { ok: false, error: errText || 'Apps Script ปฏิเสธการบันทึก' };
    }

    return await pushAdminTableViaAppsScript({
      gasUrl,
      adminPin,
      table: 'settings',
      db,
      auditEntry,
      expectedDirtyVersion,
    });
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err || 'Network error') };
  }
};

/**
 * Publishes active storageProvider ('supabase' | 'sheets') and Supabase public connection pointers
 * into the legacy Google Sheet Settings tab so other PCs & Chrome-installed web apps automatically switch over.
 * Never mutates React state with stale Google Sheet rows.
 */
/**
 * Lightweight (<1 KB) check of Google Sheet Settings!A:B to discover if Admin switched
 * Storage_Provider ('sheets' | 'supabase') from another computer or deployment.
 */
export const readStoragePointerFromSheet = async (
  spreadsheetId: string
): Promise<{ ok: boolean; storageProvider?: 'sheets' | 'supabase'; supabaseUrl?: string; supabaseAnonKey?: string }> => {
  const rawSheet = String(spreadsheetId || '').trim();
  const cleanId = rawSheet.match(/\/d\/([a-zA-Z0-9_-]+)/)?.[1] || rawSheet;
  if (!cleanId) return { ok: false };
  try {
    const res = await fetchGvizSheetRowsWithMeta(cleanId, 'Settings');
    if (!res.ok || !Array.isArray(res.rows)) {
      return { ok: false };
    }
    const map: Record<string, string> = {};
    for (const r of res.rows) {
      if (Array.isArray(r) && r[0]) {
        map[String(r[0]).trim()] = String(r[1] || '').trim();
      }
    }
    const rawProv = String(map['Storage_Provider'] || '').trim().toLowerCase();
    const storageProvider: 'sheets' | 'supabase' | undefined =
      rawProv === 'sheets' ? 'sheets' : rawProv === 'supabase' ? 'supabase' : undefined;
    return {
      ok: true,
      storageProvider,
      supabaseUrl: map['Supabase_URL'] || undefined,
      supabaseAnonKey: map['Supabase_Anon_Key'] || undefined,
    };
  } catch {
    return { ok: false };
  }
};

export const pushStoragePointersViaAppsScript = async (params: {
  gasUrl: string;
  adminPin: string;
  settings: SystemSettings;
}): Promise<{ ok: boolean; error?: string }> => {
  const { gasUrl, adminPin, settings } = params;
  if (!gasUrl.trim() || !adminPin.trim()) {
    return { ok: false, error: 'ไม่มี Web App URL หรือ Admin PIN' };
  }
  const entries: Array<[string, string]> = [
    ['Storage_Provider', settings.storageProvider === 'supabase' ? 'supabase' : 'sheets'],
    ['Supabase_URL', (settings.supabaseUrl || '').trim()],
    ['Supabase_Anon_Key', (settings.supabaseAnonKey || '').trim()],
  ];
  try {
    const gasRes = await requestGasEndpoint(gasUrl.trim(), {
      method: 'POST',
      body: {
        action: 'updateSettingsKeys',
        adminPin: adminPin.trim(),
        payload: { entries },
      },
    });
    if (!gasRes.ok || gasRes.data?.success === false) {
      return { ok: false, error: String(gasRes.error || gasRes.data?.error || 'อัปเดตตัวชี้ในชีทไม่สำเร็จ') };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err || 'Network error') };
  }
};

export const pushStoragePointersViaOAuth = async (params: {
  accessToken: string;
  spreadsheetId: string;
  settings: SystemSettings;
}): Promise<{ ok: boolean; error?: string }> => {
  const { accessToken, spreadsheetId, settings } = params;
  if (!accessToken || !spreadsheetId.trim()) {
    return { ok: false, error: 'ไม่มีสิทธิ์ OAuth หรือ Spreadsheet ID' };
  }
  try {
    await ensureSpreadsheetTabs(accessToken, spreadsheetId);
    const getRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent('Settings!A:B')}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!getRes.ok) {
      return { ok: false, error: 'อ่าน Settings ในชีทไม่สำเร็จ' };
    }
    const existingData = await getRes.json();
    const existingRows: string[][] = Array.isArray(existingData?.values) ? existingData.values : [];
    const header = existingRows.length > 0 ? existingRows[0] : ['Key', 'Value'];
    const map = new Map<string, string>();
    existingRows.slice(1).forEach((r) => {
      const k = String(r[0] || '').trim();
      if (k) map.set(k, String(r[1] || ''));
    });
    map.set('Storage_Provider', settings.storageProvider === 'supabase' ? 'supabase' : 'sheets');
    if (settings.supabaseUrl !== undefined) map.set('Supabase_URL', (settings.supabaseUrl || '').trim());
    if (settings.supabaseAnonKey !== undefined) map.set('Supabase_Anon_Key', (settings.supabaseAnonKey || '').trim());
    const nextRows = [header, ...Array.from(map.entries())];

    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Settings!A:B:clear`,
      { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const putRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`Settings!A1:B${nextRows.length}`)}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: nextRows }),
      }
    );
    if (!putRes.ok) {
      return { ok: false, error: 'เขียน Settings ลงชีทไม่สำเร็จ' };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err || 'OAuth settings write error') };
  }
};

/**
 * Triggers automatic staffing recalculation for Daily_Workload rows in Google Sheets
 * (all dates or specific YYYY-MM-DD dates) via Apps Script Web App URL.
 */
export const recalculateWorkloadsViaAppsScript = async (params: {
  gasUrl: string;
  dates?: string[];
  db: AppDatabase;
}): Promise<{
  ok: boolean;
  unsupportedAction?: boolean;
  recalculatedCount: number;
  recalculatedDates: string[];
  syncedDb?: AppDatabase;
  error?: string;
}> => {
  const { gasUrl, dates, db } = params;
  const cleanGasUrl = (gasUrl || '').trim();
  if (!cleanGasUrl) {
    return {
      ok: false,
      recalculatedCount: 0,
      recalculatedDates: [],
      error: 'ไม่มี Web App URL (/exec)',
    };
  }

  try {
    const cleanDates = Array.isArray(dates)
      ? Array.from(
          new Set(
            dates
              .map((d) => normalizeWorkloadDateStr(d))
              .filter(Boolean)
          )
        )
      : [];

    const gasRes = await requestGasEndpoint(cleanGasUrl, {
      method: 'POST',
      body: {
        action: 'recalculateWorkloads',
        payload: cleanDates.length > 0 ? { dates: cleanDates } : {},
      },
    });

    if (!gasRes.ok && !gasRes.data) {
      return {
        ok: false,
        recalculatedCount: 0,
        recalculatedDates: [],
        error: String(gasRes.error || `HTTP ${gasRes.httpStatus}`),
      };
    }

    const data = gasRes.data;
    if (data && data.targeted === true && data.success !== false) {
      const merged = mergeRemoteDataRows(
        {
          staffRows: Array.isArray(data.staffRows) ? data.staffRows : [],
          workloadRows: Array.isArray(data.workloadRows) ? data.workloadRows : [],
          leaveRows: Array.isArray(data.leaveRows) ? data.leaveRows : [],
          otRows: Array.isArray(data.otRows) ? data.otRows : [],
          settingsRows: Array.isArray(data.settingsRows) ? data.settingsRows : [],
          auditRows: Array.isArray(data.auditRows) ? data.auditRows : [],
        },
        db
      );
      const resolvedSheetId =
        merged.settings.spreadsheetId || String(data.spreadsheetId || '').trim();
      return {
        ok: true,
        recalculatedCount: Number(data.recalculatedCount || 0),
        recalculatedDates: Array.isArray(data.recalculatedDates)
          ? data.recalculatedDates
          : [],
        syncedDb: {
          ...merged,
          settings: {
            ...merged.settings,
            spreadsheetId: resolvedSheetId || undefined,
            spreadsheetUrl:
              merged.settings.spreadsheetUrl ||
              (resolvedSheetId
                ? `https://docs.google.com/spreadsheets/d/${resolvedSheetId}/edit`
                : undefined),
            gasUrl: merged.settings.gasUrl || String(data.gasUrl || cleanGasUrl).trim(),
          },
        },
      };
    }

    const errText = String(data?.error || '');
    const unsupportedAction =
      Boolean(data && data.success === false) &&
      (errText.includes('สงวนสิทธิ์') || errText.includes('Unknown action'));
    if (unsupportedAction) {
      return {
        ok: false,
        unsupportedAction: true,
        recalculatedCount: 0,
        recalculatedDates: [],
        error:
          'Apps Script เวอร์ชันที่ใช้งานยังไม่รองรับการคำนวณยอดเจ้าหน้าที่อัตโนมัติ (กรุณาอัปเดต Code.gs และ Deploy New version)',
      };
    }

    return {
      ok: false,
      recalculatedCount: 0,
      recalculatedDates: [],
      error: errText || 'Apps Script ปฏิเสธการคำนวณยอดเจ้าหน้าที่ใหม่',
    };
  } catch (err: any) {
    return {
      ok: false,
      recalculatedCount: 0,
      recalculatedDates: [],
      error: String(err?.message || err || 'Network error'),
    };
  }
};

async function getOAuthSheetNumericId(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string
): Promise<number | null> {
  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!metaRes.ok) return null;
  const meta = await metaRes.json();
  const matched = (meta.sheets || []).find(
    (s: any) => s?.properties?.title === sheetTitle
  );
  return typeof matched?.properties?.sheetId === 'number' ? matched.properties.sheetId : null;
}

async function deleteOAuthSheetRowAt(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  rowNumber1Based: number
): Promise<void> {
  if (rowNumber1Based < 2) return;
  const numericSheetId = await getOAuthSheetNumericId(accessToken, spreadsheetId, sheetTitle);
  if (numericSheetId === null) {
    throw new Error(`ไม่พบแท็บ ${sheetTitle} ใน Google Sheets`);
  }
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId: numericSheetId,
                dimension: 'ROWS',
                startIndex: rowNumber1Based - 1,
                endIndex: rowNumber1Based,
              },
            },
          },
        ],
      }),
    }
  );
  if (!res.ok) {
    throw parseSheetsApiError(await res.text(), `ลบแถวใน ${sheetTitle} ไม่สำเร็จ`);
  }
}

/**
 * Targeted single-row Admin Edit/Delete for Daily_Workload / Leave_Records / OT_Attendance via OAuth.
 */
export const pushTargetedAdminRowViaOAuth = async (params: {
  accessToken: string;
  spreadsheetId: string;
  action: 'updateWorkload' | 'deleteWorkload' | 'updateLeave' | 'deleteLeave' | 'updateOT' | 'deleteOT';
  table: 'workloads' | 'leaves' | 'ot';
  target: DailyWorkload | LeaveRecord | OTAttendance;
  updated?: DailyWorkload | LeaveRecord | OTAttendance;
  insertIfMissing?: boolean;
  auditEntry?: AuditLogEntry;
  expectedDirtyVersion?: number;
}): Promise<{ ok: boolean; error?: string }> => {
  const {
    accessToken,
    spreadsheetId,
    action,
    table,
    target,
    updated,
    insertIfMissing,
    auditEntry,
    expectedDirtyVersion,
  } = params;
  try {
    await ensureSpreadsheetTabs(accessToken, spreadsheetId);
    const sheetTitle =
      table === 'workloads'
        ? 'Daily_Workload'
        : table === 'leaves'
        ? 'Leave_Records'
        : 'OT_Attendance';
    const maxColLetter = table === 'workloads' ? 'S' : 'I';

    const readRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${sheetTitle}!A1:${maxColLetter}`)}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!readRes.ok) {
      throw parseSheetsApiError(await readRes.text(), `อ่านข้อมูลจาก ${sheetTitle} ไม่สำเร็จ`);
    }
    const readJson = await readRes.json();
    const values: any[][] = Array.isArray(readJson.values) ? readJson.values : [];
    const header0 = String(values[0]?.[0] || '').trim();

    let matchRowNum = -1;
    let hasId = false;

    if (table === 'workloads') {
      hasId = header0 === 'Record_ID';
      const wTarget = target as DailyWorkload;
      const targetFullKey = workloadKey(wTarget);
      if (hasId && wTarget.id) {
        const idx = values.findIndex((r, i) => i > 0 && String(r[0] || '').trim() === wTarget.id);
        if (idx > 0) matchRowNum = idx + 1;
      }
      if (matchRowNum === -1) {
        const idx = values.findIndex((r, i) => {
          if (i === 0) return false;
          const sliced = hasId ? r.slice(1, 19) : r.slice(0, 18);
          const parsed = parseRemoteWorkloadsOnly([sliced])[0];
          return parsed ? workloadKey(parsed) === targetFullKey : false;
        });
        if (idx > 0) matchRowNum = idx + 1;
      }
    } else if (table === 'leaves') {
      hasId = header0 === 'Leave_ID';
      const lTarget = target as LeaveRecord;
      const targetFullKey = leaveKey(lTarget);
      if (hasId && lTarget.id) {
        const idx = values.findIndex((r, i) => i > 0 && String(r[0] || '').trim() === lTarget.id);
        if (idx > 0) matchRowNum = idx + 1;
      }
      if (matchRowNum === -1) {
        const idx = values.findIndex((r, i) => {
          if (i === 0) return false;
          const sliced = hasId ? r.slice(1, 9) : r.slice(0, 8);
          const parsed = parseRemoteLeavesOnly([sliced])[0];
          return parsed ? leaveKey(parsed) === targetFullKey : false;
        });
        if (idx > 0) matchRowNum = idx + 1;
      }
    } else {
      hasId = header0 === 'OT_ID';
      const oTarget = target as OTAttendance;
      const targetFullKey = otKey(oTarget);
      if (hasId && oTarget.id) {
        const idx = values.findIndex((r, i) => i > 0 && String(r[0] || '').trim() === oTarget.id);
        if (idx > 0) matchRowNum = idx + 1;
      }
      if (matchRowNum === -1) {
        const idx = values.findIndex((r, i) => {
          if (i === 0) return false;
          const sliced = hasId ? r.slice(1, 9) : r.slice(0, 8);
          if (!(String(sliced[0] || '').trim() && String(sliced[2] || '').trim())) return false;
          return otKey(parseSheetOtRecord(sliced, `O-${i}`)) === targetFullKey;
        });
        if (idx > 0) matchRowNum = idx + 1;
      }
    }

    const isDelete = action.startsWith('delete');
    if (isDelete) {
      if (matchRowNum !== -1) {
        await deleteOAuthSheetRowAt(accessToken, spreadsheetId, sheetTitle, matchRowNum);
      }
    } else if (updated) {
      let baseRow: (string | number)[] = [];
      let fallbackId = '';
      if (table === 'workloads') {
        const u = updated as DailyWorkload;
        fallbackId = u.id;
        baseRow = [
          u.date,
          u.shift,
          u.clinic,
          getEffectiveTotalPt(u),
          u.adultPt,
          u.childPt,
          u.admit,
          u.hn,
          u.rn,
          u.pn,
          u.na ?? u.pca ?? 0,
          u.clerk,
          u.serviceWorker,
          encodeWorkloadNoteForSheet(u),
          u.reporter,
          u.clinicGroup || '',
          u.poolId || '',
          u.recordType || 'STANDARD',
        ];
      } else if (table === 'leaves') {
        const u = updated as LeaveRecord;
        fallbackId = u.id;
        baseRow = [
          u.startDate,
          u.endDate,
          u.staffName,
          u.position,
          u.clinic,
          u.leaveType,
          u.days,
          u.note || '',
        ];
      } else {
        const u = updated as OTAttendance;
        fallbackId = u.id;
        baseRow = [
          u.date,
          u.shift,
          u.staffName,
          u.position,
          u.homeClinic,
          formatOtWorkClinicForSheet(u.workClinic, u.hours, u.shift),
          getEffectiveOtHours(u),
          u.employeeCode || '',
        ];
      }

      if (matchRowNum !== -1) {
        const existingId = hasId ? String(values[matchRowNum - 1]?.[0] || '').trim() : '';
        const rowValues = hasId ? [existingId || fallbackId, ...baseRow] : baseRow;
        const endCol = table === 'workloads' ? (hasId ? 'S' : 'R') : (hasId ? 'I' : 'H');
        const putRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${sheetTitle}!A${matchRowNum}:${endCol}${matchRowNum}`)}?valueInputOption=USER_ENTERED`,
          {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ values: [rowValues] }),
          }
        );
        if (!putRes.ok) {
          throw parseSheetsApiError(await putRes.text(), `อัปเดตแถวใน ${sheetTitle} ไม่สำเร็จ`);
        }
      } else if (insertIfMissing) {
        const rowValues = hasId ? [fallbackId, ...baseRow] : baseRow;
        const endCol = table === 'workloads' ? (hasId ? 'S' : 'R') : (hasId ? 'I' : 'H');
        const appRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${sheetTitle}!A:${endCol}`)}:append?valueInputOption=USER_ENTERED`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ values: [rowValues] }),
          }
        );
        if (!appRes.ok) {
          throw parseSheetsApiError(await appRes.text(), `เพิ่มแถวใหม่ใน ${sheetTitle} ไม่สำเร็จ`);
        }
      }
    }

    if (table === 'workloads') {
      if (expectedDirtyVersion !== undefined) clearWorkloadsDirty(expectedDirtyVersion);
      if (isDelete) clearWorkloadTombstone(target as DailyWorkload);
      if (getWorkloadsDirtyVersion() === 0) clearAllWorkloadTombstones();
    } else if (table === 'leaves') {
      if (expectedDirtyVersion !== undefined) clearLeavesDirty(expectedDirtyVersion);
      if (isDelete) clearLeaveTombstone(target as LeaveRecord);
      if (getLeavesDirtyVersion() === 0) clearAllLeaveTombstones();
    } else {
      if (expectedDirtyVersion !== undefined) clearOtDirty(expectedDirtyVersion);
      if (isDelete) clearOtTombstone(target as OTAttendance);
      if (getOtDirtyVersion() === 0) clearAllOtTombstones();
    }
    if (auditEntry) {
      await appendAuditLogToSheet(accessToken, spreadsheetId, auditEntry);
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err || 'OAuth row error') };
  }
};

/**
 * Targeted single-row Admin Staff mutation via OAuth.
 */
export const pushTargetedStaffViaOAuth = async (params: {
  accessToken: string;
  spreadsheetId: string;
  action: 'addStaff' | 'updateStaff' | 'deleteStaff';
  target?: StaffMember;
  updated?: StaffMember;
  previousStaffId?: string;
  propagateOt?: boolean;
  insertIfMissing?: boolean;
  auditEntry?: AuditLogEntry;
  expectedDirtyVersion: number;
  expectedOtDirtyVersion?: number | null;
}): Promise<{ ok: boolean; error?: string }> => {
  const {
    accessToken,
    spreadsheetId,
    action,
    target,
    updated,
    previousStaffId,
    propagateOt,
    insertIfMissing,
    auditEntry,
    expectedDirtyVersion,
    expectedOtDirtyVersion,
  } = params;
  try {
    await ensureSpreadsheetTabs(accessToken, spreadsheetId);
    const readRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent('Staff_Master!A1:H')}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!readRes.ok) {
      throw parseSheetsApiError(await readRes.text(), 'อ่านข้อมูล Staff_Master ไม่สำเร็จ');
    }
    const readJson = await readRes.json();
    const values: any[][] = Array.isArray(readJson.values) ? readJson.values : [];

    const lookupTarget = target || updated;
    const candidates = [
      previousStaffId,
      lookupTarget?.staffId,
      lookupTarget?.employeeCode && isValidEmployeeCodeValue(lookupTarget.employeeCode)
        ? lookupTarget.employeeCode
        : undefined,
    ]
      .map((c) => String(c || '').trim())
      .filter(Boolean);

    let matchRowNum = -1;
    for (const needle of candidates) {
      const idx = values.findIndex((r, i) => {
        if (i === 0) return false;
        const cId = String(r[0] || '').trim();
        const cCode = String(r[7] || '').trim();
        return cId === needle || (isValidEmployeeCodeValue(needle) && cCode === needle);
      });
      if (idx > 0) {
        matchRowNum = idx + 1;
        break;
      }
    }
    if (matchRowNum === -1 && lookupTarget?.name) {
      const needleName = lookupTarget.name.trim();
      const idx = values.findIndex(
        (r, i) => i > 0 && String(r[1] || '').trim() === needleName
      );
      if (idx > 0) matchRowNum = idx + 1;
    }

    if (action === 'deleteStaff') {
      if (matchRowNum !== -1) {
        await deleteOAuthSheetRowAt(accessToken, spreadsheetId, 'Staff_Master', matchRowNum);
      }
    } else if (updated) {
      const rowValues = prepareStaffRowForSheet(updated);
      if (matchRowNum !== -1) {
        const putRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`Staff_Master!A${matchRowNum}:H${matchRowNum}`)}?valueInputOption=USER_ENTERED`,
          {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ values: [rowValues] }),
          }
        );
        if (!putRes.ok) {
          throw parseSheetsApiError(await putRes.text(), 'อัปเดตข้อมูลบุคลากรไม่สำเร็จ');
        }
      } else if (action === 'addStaff' || insertIfMissing) {
        const appRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent('Staff_Master!A:H')}:append?valueInputOption=USER_ENTERED`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ values: [rowValues] }),
          }
        );
        if (!appRes.ok) {
          throw parseSheetsApiError(await appRes.text(), 'เพิ่มรายชื่อบุคลากรไม่สำเร็จ');
        }
      }

      if (propagateOt) {
        const newCode = getStaffEmployeeCode(updated);
        const oldName = (target?.name || updated.name).trim();
        const newName = updated.name.trim();
        const otReadRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent('OT_Attendance!A1:I')}`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (otReadRes.ok) {
          const otJson = await otReadRes.json();
          const otValues: any[][] = Array.isArray(otJson.values) ? otJson.values : [];
          const hasId = String(otValues[0]?.[0] || '').trim() === 'OT_ID';
          const offset = hasId ? 1 : 0;
          const updates: Array<{ range: string; values: string[][] }> = [];
          const nameCol = String.fromCharCode(65 + offset + 2);
          const codeCol = String.fromCharCode(65 + offset + 7);
          otValues.forEach((r, idx) => {
            if (idx === 0) return;
            const rName = String(r[offset + 2] || '').trim();
            const rCode = String(r[offset + 7] || '').trim();
            const matched =
              (newCode && rCode === newCode) ||
              (previousStaffId && isValidEmployeeCodeValue(previousStaffId) && rCode === previousStaffId) ||
              rName === oldName ||
              rName === newName;
            if (!matched) return;
            const rowNum = idx + 1;
            if (newName && rName !== newName) {
              updates.push({ range: `OT_Attendance!${nameCol}${rowNum}`, values: [[newName]] });
            }
            if (newCode && rCode !== newCode) {
              updates.push({ range: `OT_Attendance!${codeCol}${rowNum}`, values: [[newCode]] });
            }
          });
          if (updates.length > 0) {
            await fetch(
              `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  valueInputOption: 'USER_ENTERED',
                  data: updates,
                }),
              }
            );
          }
        }
      }
    }

    clearStaffMasterDirty(expectedDirtyVersion);
    if (propagateOt && expectedOtDirtyVersion !== undefined && expectedOtDirtyVersion !== null) {
      clearOtDirty(expectedOtDirtyVersion);
    }
    if (auditEntry) {
      await appendAuditLogToSheet(accessToken, spreadsheetId, auditEntry);
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err || 'OAuth staff error') };
  }
};

/**
 * Targeted Settings key-only update via OAuth (modifies ONLY changed key rows in Settings sheet).
 */
export const pushTargetedSettingsKeysViaOAuth = async (params: {
  accessToken: string;
  spreadsheetId: string;
  changedEntries: Array<[string, string]>;
  auditEntry?: AuditLogEntry;
  expectedDirtyVersion: number;
}): Promise<{ ok: boolean; error?: string }> => {
  const { accessToken, spreadsheetId, changedEntries, auditEntry, expectedDirtyVersion } = params;
  if (changedEntries.length === 0) {
    clearSettingsDirty(expectedDirtyVersion);
    return { ok: true };
  }
  try {
    await ensureSpreadsheetTabs(accessToken, spreadsheetId);
    const readRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent('Settings!A1:B')}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!readRes.ok) {
      throw parseSheetsApiError(await readRes.text(), 'อ่านข้อมูล Settings ไม่สำเร็จ');
    }
    const readJson = await readRes.json();
    const values: any[][] = Array.isArray(readJson.values) ? readJson.values : [];
    const keyToRowNum = new Map<string, number>();
    values.forEach((r, i) => {
      if (i === 0) return;
      const k = String(r[0] || '').trim();
      if (k && !keyToRowNum.has(k)) {
        keyToRowNum.set(k, i + 1);
      }
    });

    const batchUpdates: Array<{ range: string; values: string[][] }> = [];
    const toAppend: string[][] = [];
    changedEntries.forEach(([k, v]) => {
      const existingRow = keyToRowNum.get(k);
      if (existingRow) {
        batchUpdates.push({ range: `Settings!B${existingRow}`, values: [[v]] });
      } else {
        toAppend.push([k, v]);
      }
    });

    if (batchUpdates.length > 0) {
      const batchRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            valueInputOption: 'USER_ENTERED',
            data: batchUpdates,
          }),
        }
      );
      if (!batchRes.ok) {
        throw parseSheetsApiError(await batchRes.text(), 'อัปเดตคีย์ Settings ไม่สำเร็จ');
      }
    }

    if (toAppend.length > 0) {
      const appRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent('Settings!A:B')}:append?valueInputOption=USER_ENTERED`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ values: toAppend }),
        }
      );
      if (!appRes.ok) {
        throw parseSheetsApiError(await appRes.text(), 'เพิ่มคีย์ Settings ใหม่ไม่สำเร็จ');
      }
    }

    clearSettingsDirty(expectedDirtyVersion);
    if (auditEntry) {
      await appendAuditLogToSheet(accessToken, spreadsheetId, auditEntry);
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err || 'OAuth settings error') };
  }
};

/**
 * Targeted batch update of ONLY the 6 staffing columns (HN, RN, PN, NA, Clerk, Service_Worker)
 * for existing Daily_Workload rows via OAuth, preserving patient counts and metadata.
 */
export const updateSpecificWorkloadsViaOAuth = async (params: {
  accessToken: string;
  spreadsheetId: string;
  workloads: DailyWorkload[];
}): Promise<{ ok: boolean; updatedCount: number; error?: string }> => {
  const { accessToken, spreadsheetId, workloads } = params;
  if (!workloads || workloads.length === 0) {
    return { ok: true, updatedCount: 0 };
  }
  try {
    await ensureSpreadsheetTabs(accessToken, spreadsheetId);
    const readRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent('Daily_Workload!A1:S')}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!readRes.ok) {
      throw parseSheetsApiError(await readRes.text(), 'อ่านข้อมูล Daily_Workload ไม่สำเร็จ');
    }
    const readJson = await readRes.json();
    const values: any[][] = Array.isArray(readJson.values) ? readJson.values : [];
    const hasId = String(values[0]?.[0] || '').trim() === 'Record_ID';
    const offset = hasId ? 1 : 0;

    const rowById = new Map<string, number>();
    const rowBySlot = new Map<string, number>();
    values.forEach((r, idx) => {
      if (idx === 0) return;
      const rowNum = idx + 1;
      if (hasId) {
        const rid = String(r[0] || '').trim();
        if (rid && !rowById.has(rid)) rowById.set(rid, rowNum);
      }
      const sliced = hasId ? r.slice(1, 19) : r.slice(0, 18);
      const parsed = parseRemoteWorkloadsOnly([sliced])[0];
      if (parsed) {
        const slot = getWorkloadSlotKey(parsed);
        if (slot && !rowBySlot.has(slot)) rowBySlot.set(slot, rowNum);
      }
    });

    const startCol = hasId ? 'I' : 'H';
    const endCol = hasId ? 'N' : 'M';
    const batchData: Array<{ range: string; values: number[][] }> = [];
    const seenRows = new Set<number>();

    workloads.forEach((w) => {
      const rowNum =
        (hasId && w.id ? rowById.get(w.id) : undefined) ??
        rowBySlot.get(getWorkloadSlotKey(w));
      if (!rowNum || seenRows.has(rowNum)) return;
      const rawRow = values[rowNum - 1] || [];
      const nextStaffing = [
        Number(w.hn || 0),
        Number(w.rn || 0),
        Number(w.pn || 0),
        Number(w.na ?? w.pca ?? 0),
        Number(w.clerk || 0),
        Number(w.serviceWorker || 0),
      ];
      const existingStaffing = [
        Number(rawRow[offset + 7] || 0),
        Number(rawRow[offset + 8] || 0),
        Number(rawRow[offset + 9] || 0),
        Number(rawRow[offset + 10] || 0),
        Number(rawRow[offset + 11] || 0),
        Number(rawRow[offset + 12] || 0),
      ];
      const differs = nextStaffing.some(
        (val, i) => Math.abs(val - existingStaffing[i]) > 0.001
      );
      if (!differs) return;
      seenRows.add(rowNum);
      batchData.push({
        range: `Daily_Workload!${startCol}${rowNum}:${endCol}${rowNum}`,
        values: [nextStaffing],
      });
    });

    if (batchData.length > 0) {
      const batchRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            valueInputOption: 'USER_ENTERED',
            data: batchData,
          }),
        }
      );
      if (!batchRes.ok) {
        throw parseSheetsApiError(await batchRes.text(), 'อัปเดตยอดเจ้าหน้าที่ใน Daily_Workload ไม่สำเร็จ');
      }
    }

    return { ok: true, updatedCount: batchData.length };
  } catch (err: any) {
    return {
      ok: false,
      updatedCount: 0,
      error: String(err?.message || err || 'OAuth workload staffing update error'),
    };
  }
};

/**
 * Full 2-Way Apps Script sync for Admin PIN-unlocked session (zero Google Sign-In).
 */
export const syncAdminViaAppsScript = async (
  gasUrl: string,
  adminPin: string,
  db: AppDatabase,
  options?: { skipOutboxPushIfSupabase?: boolean }
): Promise<{
  accessible: boolean;
  adminSynced: boolean;
  mergedDb: AppDatabase;
  pushedCount: number;
  switchedToSupabase?: boolean;
  httpStatus?: number;
  error?: string;
}> => {
  const pubRes = await syncPublicViaAppsScript(gasUrl, db, options);
  if (!pubRes.accessible) {
    return {
      accessible: false,
      adminSynced: false,
      mergedDb: db,
      pushedCount: 0,
      httpStatus: pubRes.httpStatus,
      error: pubRes.error,
    };
  }
  if (pubRes.switchedToSupabase) {
    return {
      accessible: true,
      adminSynced: true,
      switchedToSupabase: true,
      mergedDb: pubRes.mergedDb,
      pushedCount: 0,
      httpStatus: pubRes.httpStatus,
    };
  }

  const workingDb = pubRes.mergedDb;
  const dirtyVersions = {
    staff: getStaffMasterDirtyVersion(),
    settings: getSettingsDirtyVersion(),
    workloads: getWorkloadsDirtyVersion(),
    leaves: getLeavesDirtyVersion(),
    ot: getOtDirtyVersion(),
  };
  const dirty = {
    staff: dirtyVersions.staff > 0 || Boolean(pubRes.needsStaffIdUpgrade),
    settings: dirtyVersions.settings > 0,
    workloads: dirtyVersions.workloads > 0,
    leaves: dirtyVersions.leaves > 0 || Boolean(pubRes.needsLeaveDedupWriteback),
    ot: dirtyVersions.ot > 0,
  };
  const pendingAudits = getPendingOutboxAuditLogs();
  const anyDirty =
    dirty.staff ||
    dirty.settings ||
    dirty.workloads ||
    dirty.leaves ||
    dirty.ot ||
    pendingAudits.length > 0;

  if (!adminPin || !anyDirty) {
    return {
      accessible: true,
      adminSynced: true,
      mergedDb: workingDb,
      pushedCount: pubRes.pushedCount,
    };
  }

  try {
    const gasRes = await requestGasEndpoint(gasUrl, {
      method: 'POST',
      body: {
        action: 'syncAdminAll',
        adminPin,
        payload: {
          dirty: {
            ...dirty,
            settings: dirty.settings || dirty.staff,
          },
          staff: workingDb.staff.map(prepareStaffForRemote),
          workloads: workingDb.workloads.map(prepareWorkloadForRemote),
          leaves: workingDb.leaves,
          ot: workingDb.ot.map(prepareOtForRemote),
          deletedWorkloadKeys: Array.from(getDeletedWorkloadKeySet()),
          deletedLeaveKeys: Array.from(getDeletedLeaveKeySet()),
          deletedOtKeys: Array.from(getDeletedOtKeySet()),
          auditLogs: pendingAudits,
          settings: {
            ...workingDb.settings,
            staffEmployeeCodes: buildStaffEmployeeCodesMap(workingDb.staff),
          },
        },
      },
    });

    if (!gasRes.ok || !gasRes.data) {
      return {
        accessible: true,
        adminSynced: false,
        mergedDb: workingDb,
        pushedCount: pubRes.pushedCount,
        httpStatus: gasRes.httpStatus,
        error: String(gasRes.error || 'Apps Script syncAdminAll failed'),
      };
    }

    const data = gasRes.data;

    // Verify dirty tables actually cleared deleted items before clearing dirty versions
    if (dirty.workloads && Array.isArray(data.workloadRows)) {
      const remoteParsed = parseRemoteWorkloadsOnly(
        data.workloadRows,
        workingDb.settings.premiumSubClinics
      );
      const deletedSet = getDeletedWorkloadKeySet();
      if (remoteParsed.some((r) => deletedSet.has(workloadKey(r)))) {
        return {
          accessible: true,
          adminSynced: false,
          mergedDb: workingDb,
          pushedCount: pubRes.pushedCount,
          error: 'Google Sheet ยังแสดงรายการที่ลบไปแล้ว (กรุณาตรวจสอบการ Deploy Code.gs)',
        };
      }
    }

    if (dirty.staff) clearStaffMasterDirty(dirtyVersions.staff);
    if (dirty.settings) clearSettingsDirty(dirtyVersions.settings);
    if (dirty.workloads) {
      clearWorkloadsDirty(dirtyVersions.workloads);
      if (getWorkloadsDirtyVersion() === 0) clearAllWorkloadTombstones();
    }
    if (dirty.leaves) {
      clearLeavesDirty(dirtyVersions.leaves);
      if (getLeavesDirtyVersion() === 0) clearAllLeaveTombstones();
    }
    if (dirty.ot) {
      clearOtDirty(dirtyVersions.ot);
      if (getOtDirtyVersion() === 0) clearAllOtTombstones();
    }
    if (pendingAudits.length > 0) {
      markAuditOutboxSynced(pendingAudits);
    }

    const refreshed = mergeRemoteDataRows(
      {
        staffRows: Array.isArray(data.staffRows) ? data.staffRows : [],
        workloadRows: Array.isArray(data.workloadRows) ? data.workloadRows : [],
        leaveRows: Array.isArray(data.leaveRows) ? data.leaveRows : [],
        otRows: Array.isArray(data.otRows) ? data.otRows : [],
        settingsRows: Array.isArray(data.settingsRows) ? data.settingsRows : [],
        auditRows: Array.isArray(data.auditRows) ? data.auditRows : [],
      },
      workingDb,
      { justPushedAudits: pendingAudits }
    );

    const authoritativeDb: AppDatabase = {
      ...refreshed,
      staff: dirty.staff ? workingDb.staff : refreshed.staff,
      workloads: dirty.workloads ? workingDb.workloads : refreshed.workloads,
      leaves: dirty.leaves ? workingDb.leaves : refreshed.leaves,
      ot: dirty.ot ? workingDb.ot : refreshed.ot,
      settings: dirty.settings ? workingDb.settings : refreshed.settings,
    };

    const resolvedSheetId =
      authoritativeDb.settings.spreadsheetId || String(data.spreadsheetId || '').trim();

    return {
      accessible: true,
      adminSynced: true,
      pushedCount: pubRes.pushedCount,
      mergedDb: {
        ...authoritativeDb,
        settings: {
          ...authoritativeDb.settings,
          spreadsheetId: resolvedSheetId || undefined,
          spreadsheetUrl:
            authoritativeDb.settings.spreadsheetUrl ||
            (resolvedSheetId
              ? `https://docs.google.com/spreadsheets/d/${resolvedSheetId}/edit`
              : undefined),
          gasUrl: authoritativeDb.settings.gasUrl || String(data.gasUrl || gasUrl).trim(),
        },
      },
    };
  } catch (err: any) {
    return {
      accessible: true,
      adminSynced: false,
      mergedDb: workingDb,
      pushedCount: pubRes.pushedCount,
      error: String(err?.message || err || 'Network error'),
    };
  }
};

export const appendAuditViaAppsScript = async (
  gasUrl: string,
  adminPin: string,
  entry: AuditLogEntry
): Promise<boolean> => {
  if (!gasUrl || !adminPin) return false;
  const gasRes = await requestGasEndpoint(gasUrl, {
    method: 'POST',
    body: {
      action: 'appendAudit',
      adminPin,
      payload: entry,
    },
  });
  return gasRes.ok;
};

export interface LineAutomationStatusInfo {
  enabled: boolean;
  time: string;
  triggerInstalled: boolean;
  triggerCount: number;
  nextRunAt: string;
  hasToken: boolean;
  tokenVerified?: boolean;
  tokenError?: string;
  botName?: string;
  groupVerified?: boolean;
  groupName?: string;
  targetId?: string;
  detectedGroupId?: string;
  detectedGroupName?: string;
  lastSentAt?: string;
  lastSentReportDate?: string;
  lastStatus?: string;
  quotaType?: string;
  quotaLimit?: number | null;
  quotaUsed?: number | null;
  quotaRemaining?: number | null;
  quotaPausedMonth?: string;
}

export interface LineServerStatusInfo {
  ok: boolean;
  hasServerToken: boolean;
  tokenVerified?: boolean;
  tokenError?: string;
  defaultGroupId: string;
  targetId: string;
  botName: string;
  groupName: string;
  groupVerified: boolean;
  groupError: string;
  serverAutoEnabled: boolean;
  serverAutoTime: string;
  serverNextRunAt: string;
  lastSentAt: string;
  lastStatus: string;
  detectedGroupId?: string;
  detectedGroupName?: string;
  quotaType?: string;
  quotaLimit?: number | null;
  quotaUsed?: number | null;
  quotaRemaining?: number | null;
  quotaPausedMonth?: string;
}

export const fetchServerLineStatus = async (
  targetId?: string,
  refresh = false
): Promise<LineServerStatusInfo | null> => {
  if (!isServerBackendAvailable()) return null;
  try {
    const qs = new URLSearchParams();
    if (targetId && targetId.trim()) qs.set('targetId', targetId.trim());
    if (refresh) qs.set('refresh', '1');
    const url = `/api/line/status${qs.toString() ? `?${qs.toString()}` : ''}`;
    const res = await fetchWithTimeout(url, undefined, 8000);
    const contentType = res.headers.get('content-type') || '';
    if (res.status === 404 || res.status === 405 || !contentType.includes('application/json')) {
      markServerBackendUnavailable();
      return null;
    }
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || data.ok === false) return null;
    return data as LineServerStatusInfo;
  } catch {
    return null;
  }
};

export const sendLineMessageViaServerProxy = async (params: {
  targetId?: string;
  targetIds?: string[];
  message: string;
  missingNoticeText?: string;
  imageUrl?: string;
  previewImageUrl?: string;
  sendFormat?: LineSendFormat;
}): Promise<{
  available: boolean;
  ok: boolean;
  quotaExceeded?: boolean;
  statusText?: string;
  sentAt?: string;
  groupName?: string;
  sentCount?: number;
  error?: string;
}> => {
  if (!isServerBackendAvailable()) return { available: false, ok: false };
  try {
    const res = await fetchWithTimeout(
      '/api/line/send',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetId: (params.targetId || DEFAULT_LINE_GROUP_ID).trim(),
          ...(params.targetIds && params.targetIds.length > 0 ? { targetIds: params.targetIds } : {}),
          message: params.message,
          ...(params.missingNoticeText ? { missingNoticeText: params.missingNoticeText } : {}),
          ...(params.imageUrl ? { imageUrl: params.imageUrl } : {}),
          ...(params.previewImageUrl ? { previewImageUrl: params.previewImageUrl } : {}),
          ...(params.sendFormat ? { sendFormat: params.sendFormat } : {}),
        }),
      },
      15000
    );
    const contentType = res.headers.get('content-type') || '';
    if (res.status === 404 || res.status === 405 || !contentType.includes('application/json')) {
      markServerBackendUnavailable();
      return { available: false, ok: false };
    }
    const data = await res.json();
    const errStr = typeof data?.error === 'string' ? data.error : '';
    const quotaExceeded =
      Boolean(data?.quotaExceeded) ||
      res.status === 429 ||
      /429|monthly limit|โควต้าส่งข้อความ Push รายเดือน/i.test(errStr);
    return {
      available: true,
      ok: Boolean(res.ok && data?.ok),
      quotaExceeded,
      statusText: data?.statusText,
      sentAt: data?.sentAt,
      groupName: data?.groupName,
      sentCount: data?.sentCount,
      error: data?.error,
    };
  } catch {
    return { available: false, ok: false };
  }
};

export const configureLineViaServerProxy = async (params: {
  enabled: boolean;
  time: string;
  reportDayMode: LineAutoReportDayMode;
  shift: 'ALL' | WorkShift;
  targetId: string;
  targetGroups?: LineTargetGroup[];
  schedules?: LineReportSchedule[];
  sendAsImage?: boolean;
  sendFormat?: LineSendFormat;
  boobyOwnerName?: string;
  boobyOwnerUserId?: string;
  boobyGroupMentionOnly?: boolean;
  clearQuotaPause?: boolean;
  gasUrl?: string;
  adminPin?: string;
}): Promise<{
  available: boolean;
  ok: boolean;
  hasServerToken?: boolean;
  botName?: string;
  groupName?: string;
  groupVerified?: boolean;
  groupError?: string;
  serverNextRunAt?: string;
  gasSynced?: boolean;
  gasError?: string;
  gasData?: Record<string, unknown> | null;
}> => {
  if (!isServerBackendAvailable()) return { available: false, ok: false };
  try {
    const res = await fetchWithTimeout(
      '/api/line/configure',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      },
      12000
    );
    const contentType = res.headers.get('content-type') || '';
    if (res.status === 404 || res.status === 405 || !contentType.includes('application/json')) {
      markServerBackendUnavailable();
      return { available: false, ok: false };
    }
    const data = await res.json();
    return {
      available: true,
      ok: Boolean(res.ok && data?.ok),
      hasServerToken: Boolean(data?.hasServerToken),
      botName: data?.botName,
      groupName: data?.groupName,
      groupVerified: data?.groupVerified,
      groupError: data?.groupError,
      serverNextRunAt: data?.serverNextRunAt,
      gasSynced: Boolean(data?.gasSynced),
      gasError: data?.gasError,
      gasData: data?.gasData || null,
    };
  } catch {
    return { available: false, ok: false };
  }
};

export const configureLineAutomationViaAppsScript = async (params: {
  gasUrl: string;
  adminPin: string;
  config: {
    enabled: boolean;
    time: string;
    reportDayMode: LineAutoReportDayMode;
    shift: 'ALL' | WorkShift;
    targetId: string;
    targetGroups?: LineTargetGroup[];
    schedules?: LineReportSchedule[];
    sendAsImage?: boolean;
    sendFormat?: LineSendFormat;
    boobyOwnerName?: string;
    boobyOwnerUserId?: string;
    boobyGroupMentionOnly?: boolean;
    clearQuotaPause?: boolean;
  };
  db: AppDatabase;
  expectedDirtyVersion?: number;
}): Promise<{
  ok: boolean;
  error?: string;
  syncedDb?: AppDatabase;
  lineAutomation?: LineAutomationStatusInfo;
}> => {
  const { gasUrl, adminPin, config, db, expectedDirtyVersion } = params;
  if (!gasUrl || !adminPin) {
    return { ok: false, error: 'ไม่มี Web App URL หรือรหัส Admin PIN' };
  }
  try {
    const gasRes = await requestGasEndpoint(gasUrl, {
      method: 'POST',
      body: {
        action: 'configureLineAutomation',
        adminPin,
        payload: config,
      },
    });
    if (!gasRes.ok || !gasRes.data) {
      return {
        ok: false,
        error: String(gasRes.error || 'Google Apps Script ปฏิเสธการตั้งค่า LINE อัตโนมัติ (กรุณาตรวจสอบการ Deploy Code.gs)'),
      };
    }
    const data = gasRes.data;
    clearSettingsDirty(expectedDirtyVersion);
    const merged = mergeRemoteDataRows(
      {
        staffRows: Array.isArray(data.staffRows) ? data.staffRows : [],
        workloadRows: Array.isArray(data.workloadRows) ? data.workloadRows : [],
        leaveRows: Array.isArray(data.leaveRows) ? data.leaveRows : [],
        otRows: Array.isArray(data.otRows) ? data.otRows : [],
        settingsRows: Array.isArray(data.settingsRows) ? data.settingsRows : [],
        auditRows: Array.isArray(data.auditRows) ? data.auditRows : [],
      },
      db
    );
    const resolvedSheetId =
      merged.settings.spreadsheetId || String(data.spreadsheetId || '').trim();
    return {
      ok: true,
      syncedDb: {
        ...merged,
        settings: {
          ...merged.settings,
          spreadsheetId: resolvedSheetId || undefined,
          spreadsheetUrl:
            merged.settings.spreadsheetUrl ||
            (resolvedSheetId
              ? `https://docs.google.com/spreadsheets/d/${resolvedSheetId}/edit`
              : undefined),
          gasUrl: merged.settings.gasUrl || String(data.gasUrl || gasUrl).trim(),
        },
      },
      lineAutomation: data.lineAutomation,
    };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err || 'Network error') };
  }
};

export const uploadLineReportJpegViaAppsScript = async (params: {
  gasUrl: string;
  base64Jpeg: string;
  filename?: string;
}): Promise<{ ok: boolean; imageUrl?: string; previewImageUrl?: string; error?: string }> => {
  const { gasUrl, base64Jpeg, filename } = params;
  if (!gasUrl) {
    return { ok: false, error: 'ยังไม่ได้เชื่อมต่อ Google Apps Script Web App URL' };
  }
  try {
    const gasRes = await requestGasEndpoint(gasUrl, {
      method: 'POST',
      body: {
        action: 'uploadLineReportJpeg',
        payload: {
          base64Jpeg: base64Jpeg.replace(/^data:image\/\w+;base64,/, ''),
          filename: filename || `OPD_Census_${Date.now()}.jpeg`,
        },
      },
    });
    if (!gasRes.ok || !gasRes.data || !gasRes.data.imageUrl) {
      return { ok: false, error: String(gasRes.error || 'อัปโหลดภาพ .jpeg ไปยัง Google Drive ไม่สำเร็จ') };
    }
    const data = gasRes.data;
    return {
      ok: true,
      imageUrl: String(data.imageUrl),
      previewImageUrl: String(data.previewImageUrl || data.imageUrl),
    };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err || 'Network error') };
  }
};

export const saveUnitCostCenterViaAppsScript = async (params: {
  gasUrl: string;
  clinic: string;
  costCenter: string;
}): Promise<{ ok: boolean; error?: string }> => {
  const { gasUrl, clinic, costCenter } = params;
  if (!gasUrl) return { ok: false, error: 'ไม่มี Web App URL' };
  const gasRes = await requestGasEndpoint(gasUrl, {
    method: 'POST',
    body: {
      action: 'saveUnitCostCenter',
      payload: { clinic, costCenter },
    },
  });
  if (!gasRes.ok) {
    return { ok: false, error: String(gasRes.error || 'บันทึก Cost Center ไม่สำเร็จ') };
  }
  return { ok: true };
};

export const saveExternalOtPresetsViaAppsScript = async (params: {
  gasUrl: string;
  presets: ExternalOtStaffPreset[];
}): Promise<{ ok: boolean; error?: string }> => {
  const { gasUrl, presets } = params;
  if (!gasUrl) return { ok: false, error: 'ไม่มี Web App URL' };
  const normalized = normalizeExternalOtStaffPresets(presets);
  const gasRes = await requestGasEndpoint(gasUrl, {
    method: 'POST',
    body: {
      action: 'saveExternalOtStaffPresets',
      payload: { presets: normalized },
    },
  });
  if (!gasRes.ok) {
    return { ok: false, error: String(gasRes.error || 'บันทึกรายชื่อเจ้าหน้าที่เฉพาะกิจไม่สำเร็จ') };
  }
  return { ok: true };
};

export const sendLineDailyCensusNowViaAppsScript = async (params: {
  gasUrl: string;
  adminPin?: string;
  targetId?: string;
  targetIds?: string[];
  date?: string;
  shift?: string;
  dayRule?: LineReportDayRule;
  reportDayMode?: LineAutoReportDayMode;
  message?: string;
  missingNoticeText?: string;
  imageUrl?: string;
  previewImageUrl?: string;
  imageBase64?: string;
  sendFormat?: LineSendFormat;
  scheduleId?: string;
  manualTest?: boolean;
  db: AppDatabase;
}): Promise<{
  ok: boolean;
  quotaExceeded?: boolean;
  error?: string;
  statusText?: string;
  sentAt?: string;
  targetDate?: string;
  syncedDb?: AppDatabase;
}> => {
  const {
    gasUrl,
    adminPin,
    targetId,
    targetIds,
    date,
    shift,
    dayRule,
    reportDayMode,
    message,
    missingNoticeText,
    imageUrl,
    previewImageUrl,
    imageBase64,
    sendFormat,
    scheduleId,
    manualTest,
    db,
  } = params;
  if (!gasUrl || !adminPin) {
    return { ok: false, error: 'ไม่มี Web App URL หรือรหัส Admin PIN' };
  }
  try {
    const gasRes = await requestGasEndpoint(gasUrl, {
      method: 'POST',
      body: {
        action: 'sendLineReportNow',
        adminPin,
        payload: {
          targetId: (targetId || DEFAULT_LINE_GROUP_ID).trim(),
          ...(targetIds && targetIds.length > 0 ? { targetIds } : {}),
          ...(date ? { date } : {}),
          ...(shift ? { shift } : {}),
          ...(dayRule ? { dayRule } : {}),
          ...(reportDayMode ? { reportDayMode } : {}),
          ...(message ? { message } : {}),
          ...(missingNoticeText ? { missingNoticeText } : {}),
          ...(imageUrl ? { imageUrl } : {}),
          ...(previewImageUrl ? { previewImageUrl } : {}),
          ...(imageBase64 ? { imageBase64 } : {}),
          ...(sendFormat ? { sendFormat } : {}),
          ...(scheduleId ? { scheduleId } : {}),
          ...(manualTest ? { manualTest: true } : {}),
        },
      },
    });
    const data = gasRes.data;
    const merged = Array.isArray(data?.settingsRows)
      ? mergeRemoteDataRows(
          {
            staffRows: Array.isArray(data.staffRows) ? data.staffRows : [],
            workloadRows: Array.isArray(data.workloadRows) ? data.workloadRows : [],
            leaveRows: Array.isArray(data.leaveRows) ? data.leaveRows : [],
            otRows: Array.isArray(data.otRows) ? data.otRows : [],
            settingsRows: data.settingsRows,
            auditRows: Array.isArray(data.auditRows) ? data.auditRows : [],
          },
          db
        )
      : undefined;

    if (!gasRes.ok || !data || data.success === false) {
      const errStr = String(gasRes.error || data?.error || 'ส่งรายงานเข้า LINE ไม่สำเร็จ');
      const quotaExceeded =
        Boolean(data?.quotaExceeded) ||
        /429|monthly limit|โควต้าส่งข้อความ Push รายเดือน/i.test(errStr);
      return {
        ok: false,
        quotaExceeded,
        error: errStr,
        statusText: data?.statusText,
        syncedDb: merged,
      };
    }

    return {
      ok: true,
      statusText: data.statusText,
      sentAt: data.sentAt,
      targetDate: data.targetDate,
      syncedDb: merged,
    };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err || 'Network error') };
  }
};

export const fetchLineAutomationStatusViaAppsScript = async (params: {
  gasUrl: string;
  adminPin: string;
}): Promise<{
  ok: boolean;
  error?: string;
  status?: LineAutomationStatusInfo;
}> => {
  const { gasUrl, adminPin } = params;
  if (!gasUrl || !adminPin) {
    return { ok: false, error: 'ไม่มี Web App URL หรือรหัส Admin PIN' };
  }
  try {
    const gasRes = await requestGasEndpoint(gasUrl, {
      method: 'POST',
      body: {
        action: 'getLineAutomationStatus',
        adminPin,
        payload: {},
      },
    });
    if (!gasRes.ok || !gasRes.data) {
      return {
        ok: false,
        error: String(gasRes.error || 'ไม่สามารถอ่านสถานะ LINE อัตโนมัติได้'),
      };
    }
    const data = gasRes.data;
    return {
      ok: true,
      status: {
        enabled: Boolean(data.enabled),
        time: String(data.time || DEFAULT_LINE_AUTO_TIME),
        triggerInstalled: Boolean(data.triggerInstalled),
        triggerCount: Number(data.triggerCount) || 0,
        nextRunAt: String(data.nextRunAt || ''),
        hasToken: Boolean(data.hasToken),
        tokenVerified: typeof data.tokenVerified === 'boolean' ? data.tokenVerified : undefined,
        tokenError: String(data.tokenError || ''),
        botName: String(data.botName || ''),
        groupVerified: typeof data.groupVerified === 'boolean' ? data.groupVerified : undefined,
        groupName: String(data.groupName || ''),
        targetId: String(data.targetId || DEFAULT_LINE_GROUP_ID),
        detectedGroupId: String(data.detectedGroupId || ''),
        detectedGroupName: String(data.detectedGroupName || ''),
        lastSentAt: String(data.lastSentAt || ''),
        lastSentReportDate: String(data.lastSentReportDate || ''),
        lastStatus: String(data.lastStatus || ''),
        quotaType: typeof data.quotaType === 'string' ? data.quotaType : undefined,
        quotaLimit: typeof data.quotaLimit === 'number' ? data.quotaLimit : null,
        quotaUsed: typeof data.quotaUsed === 'number' ? data.quotaUsed : null,
        quotaRemaining: typeof data.quotaRemaining === 'number' ? data.quotaRemaining : null,
        quotaPausedMonth: typeof data.quotaPausedMonth === 'string' ? data.quotaPausedMonth : undefined,
      },
    };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err || 'Network error') };
  }
};

/**
 * Tests live reachability of both Google Sheet (GViz/public view) and Apps Script Web App (/exec).
 */
export const testGoogleSheetConnection = async (params: {
  spreadsheetId?: string;
  gasUrl?: string;
}): Promise<SheetConnectionStatus> => {
  const spreadsheetId = String(params.spreadsheetId || '').trim();
  let gasUrl = String(params.gasUrl || '').trim();

  if (!spreadsheetId && !gasUrl) {
    return {
      checked: true,
      ok: false,
      error: 'ยังไม่ได้ตั้งค่าลิงก์ Google Sheets หรือ Web App URL (/exec)',
    };
  }

  let sheetOk = false;
  let sheetStatus: number | undefined;
  let sheetError: string | undefined;
  let discoveredGasUrl = '';

  if (spreadsheetId) {
    const [settingsRes, staffRes] = await Promise.all([
      fetchGvizSheetRowsWithMeta(spreadsheetId, 'Settings'),
      fetchGvizSheetRowsWithMeta(spreadsheetId, 'Staff_Master'),
    ]);
    sheetOk = Boolean(settingsRes.ok || staffRes.ok);
    sheetStatus = settingsRes.httpStatus || staffRes.httpStatus;
    if (!sheetOk) {
      sheetError = settingsRes.error || staffRes.error || 'ไม่สามารถเปิดอ่าน Google Sheet ได้';
    } else if (Array.isArray(settingsRes.rows)) {
      const foundRow = settingsRes.rows.find((r) => String(r[0] || '').trim() === 'Gas_Web_App_URL');
      if (foundRow && foundRow[1]) {
        discoveredGasUrl = String(foundRow[1]).trim();
      }
    }
  }

  let gasOk = false;
  let gasStatus: number | undefined;
  let gasError: string | undefined;
  let rowCounts: SheetConnectionStatus['rowCounts'] | undefined;

  const gasCandidates = Array.from(
    new Set([gasUrl, discoveredGasUrl].filter((u) => Boolean(u && u.trim())))
  );

  for (const candidate of gasCandidates) {
    const gasRes = await requestGasEndpoint(candidate, { method: 'GET', action: 'readAll' });
    gasStatus = gasRes.httpStatus;
    if (gasRes.ok && gasRes.data) {
      gasOk = true;
      gasError = undefined;
      gasUrl = candidate;
      rowCounts = {
        staff: Array.isArray(gasRes.data.staffRows) ? gasRes.data.staffRows.length : 0,
        workloads: Array.isArray(gasRes.data.workloadRows) ? gasRes.data.workloadRows.length : 0,
        leaves: Array.isArray(gasRes.data.leaveRows) ? gasRes.data.leaveRows.length : 0,
        ot: Array.isArray(gasRes.data.otRows) ? gasRes.data.otRows.length : 0,
      };
      if (!spreadsheetId && gasRes.data.spreadsheetId) {
        sheetOk = true;
      }
      break;
    } else {
      gasError = gasRes.error || `เชื่อมต่อ Web App ไม่สำเร็จ (HTTP ${gasRes.httpStatus})`;
    }
  }

  const ok = Boolean(gasOk || sheetOk);
  const error = ok
    ? gasUrl && !gasOk
      ? `อ่านชีทได้ แต่ส่งข้อมูลกลับ via Web App URL ไม่สำเร็จ: ${gasError}`
      : undefined
    : [gasError, sheetError].filter(Boolean).join(' • ') || 'ไม่สามารถเชื่อมต่อ Google Sheets ได้';

  return {
    checked: true,
    ok,
    via: gasOk ? 'gas' : sheetOk ? 'public' : undefined,
    sheetOk,
    sheetStatus,
    sheetError,
    gasOk,
    gasStatus,
    gasError,
    discoveredGasUrl: discoveredGasUrl || (gasOk ? gasUrl : undefined),
    error,
    rowCounts,
  };
};

/**
 * Exports ALL local records (workloads, leaves, OT, and—when Admin PIN is provided—Staff Master & Settings)
 * up to Google Sheets without erasing remote data, verifying delivery and clearing outbox/dirty flags.
 */
export const exportAllToGoogleSheetViaAppsScript = async (params: {
  gasUrl: string;
  adminPin?: string;
  db: AppDatabase;
  backupFromPrimaryOnly?: boolean;
}): Promise<{
  ok: boolean;
  error?: string;
  httpStatus?: number;
  mergedDb: AppDatabase;
  exportedWorkloads: number;
  exportedLeaves: number;
  exportedOt: number;
  staffCount: number;
  adminSynced: boolean;
}> => {
  const { gasUrl, adminPin, db, backupFromPrimaryOnly } = params;
  if (!gasUrl.trim()) {
    return {
      ok: false,
      error: 'ยังไม่ได้ตั้งค่า Apps Script Web App URL (/exec) — กรุณานำลิงก์ /exec จาก Code.gs มาวางก่อนส่งออกข้อมูล',
      mergedDb: db,
      exportedWorkloads: 0,
      exportedLeaves: 0,
      exportedOt: 0,
      staffCount: db.staff.length,
      adminSynced: false,
    };
  }

  await waitForInFlightWorkloadAppends();

  const hasAdminPin = Boolean(adminPin && adminPin.trim());
  const skipInitialReadAll = Boolean(backupFromPrimaryOnly && hasAdminPin);

  let data: any = {};
  if (!skipInitialReadAll) {
    // 1. Read current remote sheet contents so we count deltas cleanly
    const readRes = await requestGasEndpoint(gasUrl, { method: 'GET', action: 'readAll', timeoutMs: 35000 });
    if (!readRes.ok || !readRes.data) {
      return {
        ok: false,
        httpStatus: readRes.httpStatus,
        error: readRes.error || 'ไม่สามารถเชื่อมต่อ Google Apps Script Web App ได้',
        mergedDb: db,
        exportedWorkloads: 0,
        exportedLeaves: 0,
        exportedOt: 0,
        staffCount: db.staff.length,
        adminSynced: false,
      };
    }
    data = readRes.data;
  }

  const deletedWKeys = getDeletedWorkloadKeySet();
  const deletedLKeys = getDeletedLeaveKeySet();
  const deletedOKeys = getDeletedOtKeySet();

  const remoteWorkloads = skipInitialReadAll
    ? []
    : parseRemoteWorkloadsOnly(
        data.workloadRows,
        db.settings.premiumSubClinics
      ).filter((w) => !deletedWKeys.has(workloadKey(w)));
  const rawRemoteLeaves = skipInitialReadAll
    ? []
    : parseRemoteLeavesOnly(data.leaveRows).filter((l) => !deletedLKeys.has(leaveKey(l)));
  const remoteLeaves = deduplicateLeaves(rawRemoteLeaves);
  const remoteOt = skipInitialReadAll
    ? []
    : parseRemoteOtOnly(data.otRows).filter((o) => !deletedOKeys.has(otKey(o)));

  const remoteWKeys = new Set(remoteWorkloads.map(workloadKey));
  const remoteWSlots = new Set(remoteWorkloads.map(getWorkloadSlotKey));
  const remoteLKeys = new Set(remoteLeaves.map(leaveKey));
  const remoteOKeys = new Set(remoteOt.map(otKey));

  const missingWorkloads = db.workloads.filter(
    (w) =>
      !deletedWKeys.has(workloadKey(w)) &&
      !remoteWKeys.has(workloadKey(w)) &&
      !remoteWSlots.has(getWorkloadSlotKey(w))
  );
  const missingLeaves = db.leaves.filter(
    (l) =>
      !deletedLKeys.has(leaveKey(l)) &&
      !remoteLKeys.has(leaveKey(l)) &&
      !remoteLeaves.some((rl) => isLeaveDuplicateConflict(rl, l))
  );
  const missingOt = db.ot.filter(
    (o) => !deletedOKeys.has(otKey(o)) && !remoteOKeys.has(otKey(o))
  );

  // 2. If Admin PIN is unlocked, perform full export via syncAdminAll
  // When backupFromPrimaryOnly=true (Supabase active), overwrite backup tabs strictly from Supabase db without pulling stale Sheet rows back.
  if (hasAdminPin) {
    const unionWorkloads = backupFromPrimaryOnly
      ? deduplicateWorkloads(db.workloads, db.settings.premiumSubClinics)
      : isWorkloadsDirty()
      ? db.workloads
      : deduplicateWorkloads([...missingWorkloads, ...remoteWorkloads], db.settings.premiumSubClinics);
    const unionLeaves = backupFromPrimaryOnly
      ? deduplicateLeaves(db.leaves)
      : isLeavesDirty()
      ? deduplicateLeaves(db.leaves)
      : deduplicateLeaves([...missingLeaves, ...remoteLeaves]);
    const unionOt = backupFromPrimaryOnly ? db.ot : isOtDirty() ? db.ot : [...missingOt, ...remoteOt];

    const resolvedSheetId =
      db.settings.spreadsheetId || String(data.spreadsheetId || '').trim() || undefined;
    const settingsToPush: SystemSettings = {
      ...db.settings,
      spreadsheetId: resolvedSheetId,
      spreadsheetUrl:
        db.settings.spreadsheetUrl ||
        (resolvedSheetId ? `https://docs.google.com/spreadsheets/d/${resolvedSheetId}/edit` : undefined),
      gasUrl: gasUrl.trim(),
      isUnlinked: false,
    };

    const staffToPush =
      db.staff.length > 0 || backupFromPrimaryOnly
        ? db.staff
        : mergeRemoteDataRows(
            {
              staffRows: Array.isArray(data.staffRows) ? data.staffRows : [],
              workloadRows: null,
              leaveRows: null,
              otRows: null,
              settingsRows: null,
              auditRows: null,
            },
            db
          ).staff;

    const remoteAuditSet = new Set(
      (Array.isArray(data.auditRows) ? data.auditRows : []).map((r: string[]) =>
        `${String(r[0] || '').trim()}|${String(r[1] || '').trim()}|${String(r[2] || '').trim()}`
      )
    );
    const auditsToPush = skipInitialReadAll
      ? (db.auditLogs || []).slice(0, 100)
      : (db.auditLogs || []).filter(
          (a) => !remoteAuditSet.has(`${a.timestamp}|${a.action}|${a.targetName}`)
        );

    const writeRes = await requestGasEndpoint(gasUrl, {
      method: 'POST',
      timeoutMs: 55000,
      body: {
        action: 'syncAdminAll',
        adminPin: adminPin!.trim(),
        payload: {
          backupOverwriteOnly: Boolean(backupFromPrimaryOnly),
          skipRecalculate: Boolean(backupFromPrimaryOnly),
          skipReadAllResponse: Boolean(backupFromPrimaryOnly),
          dirty: {
            staff: true,
            settings: true,
            workloads:
              Boolean(backupFromPrimaryOnly) ||
              missingWorkloads.length > 0 ||
              isWorkloadsDirty() ||
              unionWorkloads.length > 0,
            leaves:
              Boolean(backupFromPrimaryOnly) ||
              missingLeaves.length > 0 ||
              isLeavesDirty() ||
              unionLeaves.length > 0,
            ot:
              Boolean(backupFromPrimaryOnly) ||
              missingOt.length > 0 ||
              isOtDirty() ||
              unionOt.length > 0,
          },
          staff: staffToPush.map(prepareStaffForRemote),
          workloads: unionWorkloads.map(prepareWorkloadForRemote),
          leaves: unionLeaves,
          ot: unionOt.map(prepareOtForRemote),
          auditLogs: auditsToPush.slice(0, 100),
          settings: {
            ...settingsToPush,
            staffEmployeeCodes: buildStaffEmployeeCodesMap(staffToPush),
          },
        },
      },
    });

    if (!writeRes.ok || !writeRes.data) {
      return {
        ok: false,
        httpStatus: writeRes.httpStatus,
        error: writeRes.error || 'ส่งออกข้อมูลทั้งหมดไปยัง Google Sheet ไม่สำเร็จ',
        mergedDb: db,
        exportedWorkloads: 0,
        exportedLeaves: 0,
        exportedOt: 0,
        staffCount: staffToPush.length,
        adminSynced: false,
      };
    }

    clearStaffMasterDirty();
    clearSettingsDirty();
    clearWorkloadsDirty();
    clearLeavesDirty();
    clearOtDirty();
    if (missingWorkloads.length > 0) markWorkloadOutboxSynced(missingWorkloads);
    if (missingLeaves.length > 0) markLeaveOutboxSynced(missingLeaves);
    if (missingOt.length > 0) markOtOutboxSynced(missingOt);
    if (auditsToPush.length > 0) markAuditOutboxSynced(auditsToPush);

    if (backupFromPrimaryOnly) {
      return {
        ok: true,
        mergedDb: {
          ...db,
          staff: staffToPush,
          workloads: unionWorkloads,
          leaves: unionLeaves,
          ot: unionOt,
          settings: settingsToPush,
        },
        exportedWorkloads: missingWorkloads.length,
        exportedLeaves: missingLeaves.length,
        exportedOt: missingOt.length,
        staffCount: staffToPush.length,
        adminSynced: true,
      };
    }

    const wData = writeRes.data;
    const refreshed = mergeRemoteDataRows(
      {
        staffRows: Array.isArray(wData.staffRows) ? wData.staffRows : [],
        workloadRows: Array.isArray(wData.workloadRows) ? wData.workloadRows : [],
        leaveRows: Array.isArray(wData.leaveRows) ? wData.leaveRows : [],
        otRows: Array.isArray(wData.otRows) ? wData.otRows : [],
        settingsRows: Array.isArray(wData.settingsRows) ? wData.settingsRows : [],
        auditRows: Array.isArray(wData.auditRows) ? wData.auditRows : [],
      },
      { ...db, staff: staffToPush, settings: settingsToPush }
    );

    return {
      ok: true,
      mergedDb: {
        ...refreshed,
        settings: {
          ...refreshed.settings,
          spreadsheetId: resolvedSheetId || refreshed.settings.spreadsheetId,
          spreadsheetUrl:
            settingsToPush.spreadsheetUrl ||
            refreshed.settings.spreadsheetUrl ||
            (resolvedSheetId ? `https://docs.google.com/spreadsheets/d/${resolvedSheetId}/edit` : undefined),
          gasUrl: gasUrl.trim(),
          isUnlinked: false,
        },
      },
      exportedWorkloads: missingWorkloads.length,
      exportedLeaves: missingLeaves.length,
      exportedOt: missingOt.length,
      staffCount: staffToPush.length,
      adminSynced: true,
    };
  }

  // 3. Non-admin fallback: append missing workloads, leaves, OT in batches
  if (missingWorkloads.length > 0) {
    const wPush = await appendViaAppsScriptDetailed(gasUrl, 'appendWorkload', missingWorkloads);
    if (!wPush.ok) {
      return {
        ok: false,
        httpStatus: wPush.httpStatus,
        error: wPush.error || 'ส่งออกข้อมูลภาระงานไม่สำเร็จ',
        mergedDb: db,
        exportedWorkloads: 0,
        exportedLeaves: 0,
        exportedOt: 0,
        staffCount: db.staff.length,
        adminSynced: false,
      };
    }
    markWorkloadOutboxSynced(missingWorkloads);
  }
  if (missingLeaves.length > 0) {
    const lPush = await appendViaAppsScriptDetailed(gasUrl, 'appendLeave', missingLeaves);
    if (!lPush.ok) {
      return {
        ok: false,
        httpStatus: lPush.httpStatus,
        error: lPush.error || 'ส่งออกข้อมูลวันลาไม่สำเร็จ',
        mergedDb: db,
        exportedWorkloads: missingWorkloads.length,
        exportedLeaves: 0,
        exportedOt: 0,
        staffCount: db.staff.length,
        adminSynced: false,
      };
    }
    markLeaveOutboxSynced(missingLeaves);
  }
  if (missingOt.length > 0) {
    const oPush = await appendViaAppsScriptDetailed(gasUrl, 'appendOT', missingOt);
    if (!oPush.ok) {
      return {
        ok: false,
        httpStatus: oPush.httpStatus,
        error: oPush.error || 'ส่งออกข้อมูลเวร OT ไม่สำเร็จ',
        mergedDb: db,
        exportedWorkloads: missingWorkloads.length,
        exportedLeaves: missingLeaves.length,
        exportedOt: 0,
        staffCount: db.staff.length,
        adminSynced: false,
      };
    }
    markOtOutboxSynced(missingOt);
  }

  if (backupFromPrimaryOnly) {
    return {
      ok: true,
      mergedDb: db,
      exportedWorkloads: missingWorkloads.length,
      exportedLeaves: missingLeaves.length,
      exportedOt: missingOt.length,
      staffCount: db.staff.length,
      adminSynced: false,
    };
  }

  const mergedDb = mergeRemoteDataRows(
    {
      staffRows: Array.isArray(data.staffRows) ? data.staffRows : [],
      workloadRows: Array.isArray(data.workloadRows) ? data.workloadRows : [],
      leaveRows: Array.isArray(data.leaveRows) ? data.leaveRows : [],
      otRows: Array.isArray(data.otRows) ? data.otRows : [],
      settingsRows: Array.isArray(data.settingsRows) ? data.settingsRows : [],
      auditRows: Array.isArray(data.auditRows) ? data.auditRows : [],
    },
    db,
    {
      justPushedWorkloads: missingWorkloads,
      justPushedLeaves: missingLeaves,
      justPushedOt: missingOt,
    }
  );

  return {
    ok: true,
    mergedDb,
    exportedWorkloads: missingWorkloads.length,
    exportedLeaves: missingLeaves.length,
    exportedOt: missingOt.length,
    staffCount: mergedDb.staff.length,
    adminSynced: false,
  };
};



