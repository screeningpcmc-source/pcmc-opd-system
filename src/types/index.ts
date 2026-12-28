/**
 * PCMC OPD Workload & Productivity System Types
 * โรงพยาบาลศูนย์การแพทย์ปัญญานันทภิกขุ ชลประทาน (PCMC)
 */

export type StaffPosition =
  | 'HN'
  | 'RN'
  | 'PN'
  | 'NA'
  | 'Clerk'
  | 'Clerk (Referral)'
  | 'Service Worker'
  | 'RN (Daily Wage)'
  | 'PN (Daily Wage)'
  | 'NA (Daily Wage)'
  | 'Clerk (Daily Wage)'
  | 'Service Worker (Daily Wage)'
  | 'PCA';

export const DAILY_WAGE_POSITIONS: StaffPosition[] = [
  'RN (Daily Wage)',
  'PN (Daily Wage)',
  'NA (Daily Wage)',
  'Clerk (Daily Wage)',
  'Service Worker (Daily Wage)',
];

export const isDailyWagePosition = (pos?: string): boolean => {
  const compact = (pos || '').trim().replace(/\s+/g, ' ');
  if (!compact) return false;
  return (
    compact === 'RN (Daily Wage)' ||
    compact === 'PN (Daily Wage)' ||
    compact === 'NA (Daily Wage)' ||
    compact === 'PCA (Daily Wage)' ||
    compact === 'Clerk (Daily Wage)' ||
    compact === 'Service Worker (Daily Wage)' ||
    compact === 'Daily Wage' ||
    compact === 'Daily Nurse' ||
    compact === 'Daily Hire' ||
    compact.includes('จ้างรายวัน')
  );
};

export const normalizeStaffPosition = (pos?: string): StaffPosition => {
  const trimmed = (pos || '').trim().replace(/\s+/g, ' ');
  if (trimmed === 'PCA') return 'NA';
  if (
    trimmed === 'RN (Daily Wage)' ||
    trimmed === 'พยาบาล(จ้างรายวัน)' ||
    trimmed === 'พยาบาล (จ้างรายวัน)' ||
    trimmed === 'พยาบาลวิชาชีพ(จ้างรายวัน)' ||
    trimmed === 'พยาบาลวิชาชีพ (จ้างรายวัน)' ||
    trimmed === 'Daily Wage' ||
    trimmed === 'Daily Nurse' ||
    trimmed === 'Daily Hire' ||
    trimmed === 'จ้างรายวัน' ||
    trimmed === 'พยาบาลจ้างรายวัน'
  ) {
    return 'RN (Daily Wage)';
  }
  if (
    trimmed === 'PN (Daily Wage)' ||
    trimmed === 'ผู้ช่วยพยาบาล(จ้างรายวัน)' ||
    trimmed === 'ผู้ช่วยพยาบาล (จ้างรายวัน)'
  ) {
    return 'PN (Daily Wage)';
  }
  if (
    trimmed === 'NA (Daily Wage)' ||
    trimmed === 'PCA (Daily Wage)' ||
    trimmed === 'ผู้ช่วยคนไข้(จ้างรายวัน)' ||
    trimmed === 'ผู้ช่วยคนไข้ (จ้างรายวัน)' ||
    trimmed === 'ผู้ช่วยเหลือคนไข้(จ้างรายวัน)' ||
    trimmed === 'ผู้ช่วยเหลือคนไข้ (จ้างรายวัน)'
  ) {
    return 'NA (Daily Wage)';
  }
  if (
    trimmed === 'Clerk (Daily Wage)' ||
    trimmed === 'ผู้ปฏิบัติงานทั่วไป(จ้างรายวัน)' ||
    trimmed === 'ผู้ปฏิบัติงานทั่วไป (จ้างรายวัน)'
  ) {
    return 'Clerk (Daily Wage)';
  }
  if (
    trimmed === 'Service Worker (Daily Wage)' ||
    trimmed === 'พนักงานบริการ(จ้างรายวัน)' ||
    trimmed === 'พนักงานบริการ (จ้างรายวัน)'
  ) {
    return 'Service Worker (Daily Wage)';
  }
  if (
    trimmed === 'Clerk (Referral)' ||
    trimmed === 'ผู้ปฏิบัติงานทั่วไป (ศูนย์รับ-ส่งต่อผู้ป่วย)' ||
    trimmed === 'ผู้ปฏิบัติงานทั่วไป(ศูนย์รับ-ส่งต่อผู้ป่วย)' ||
    trimmed === 'ผู้ปฏิบัติงานทั่วไป (ศูนย์รับ - ส่งต่อผู้ป่วย)' ||
    trimmed === 'ผู้ปฏิบัติงานทั่วไป (ศูนย์รับ-ส่งต่อ)' ||
    trimmed === 'ผู้ปฏิบัติงานทั่วไป(ศูนย์รับ-ส่งต่อ)' ||
    trimmed === 'ผู้ปฏิบัติงานทั่วไป (ศูนย์รับ-ส่งต่อผู้ป่วย • เทียบเท่า NA)' ||
    (trimmed.includes('ผู้ปฏิบัติงานทั่วไป') && trimmed.includes('ศูนย์รับ'))
  ) {
    return 'Clerk (Referral)';
  }
  if (
    trimmed === 'HN' ||
    trimmed === 'RN' ||
    trimmed === 'PN' ||
    trimmed === 'NA' ||
    trimmed === 'Clerk' ||
    trimmed === 'Service Worker'
  ) {
    return trimmed;
  }
  return 'RN';
};

export const isNaEquivalentPosition = (pos?: string): boolean => {
  const norm = normalizeStaffPosition(pos);
  return norm === 'NA' || norm === 'PCA' || norm === 'Clerk (Referral)' || norm === 'NA (Daily Wage)';
};

/** Maps daily-wage and equivalent special positions to their core workload bucket while keeping Staff_Master/OT role distinct. */
export const getWorkloadRolePosition = (pos?: string): StaffPosition => {
  const norm = normalizeStaffPosition(pos);
  if (norm === 'RN (Daily Wage)') return 'RN';
  if (norm === 'PN (Daily Wage)') return 'PN';
  if (norm === 'NA (Daily Wage)' || norm === 'PCA' || norm === 'Clerk (Referral)') return 'NA';
  if (norm === 'Clerk (Daily Wage)') return 'Clerk';
  if (norm === 'Service Worker (Daily Wage)') return 'Service Worker';
  return norm;
};

export type StaffStatus = 'Active' | 'Resigned' | 'Retired';

export type WorkShift = 
  | 'ในเวลา 08:00-16:00'
  | 'นอกเวลาเย็น 16:00-20:00'
  | 'นอกเวลาวันหยุด 08:00-12:00'
  | 'OT ในเวลาราชการ 08:00-16:00';

export type LeaveType = string;

export interface StaffMember {
  staffId: string;
  employeeCode?: string; // รหัสบุคลากร (ใช้ค่าเดียวกับ Staff_ID เช่น 20708302)
  name: string;
  position: StaffPosition;
  homeClinic: string;
  status: StaffStatus;
  startDate?: string; // วันที่เริ่มปฏิบัติงาน (YYYY-MM-DD)
  endDate?: string; // วันที่ลาออก/เกษียณ (YYYY-MM-DD)
}

export type StaffTransferType = 'INTERNAL_OPD' | 'EXTERNAL_UNIT';

export interface StaffTransferRecord {
  id: string;
  staffId: string;
  employeeCode?: string;
  staffName: string;
  position: StaffPosition;
  transferType: StaffTransferType;
  fromClinic: string;
  toClinic: string;
  effectiveDate: string; // YYYY-MM-DD
  fiscalYear: number; // ปีงบประมาณ พ.ศ. (เช่น 2570 สำหรับ ต.ค. 2569 - ก.ย. 2570)
  note?: string;
  createdAt: string;
  createdBy?: string;
}

export function getThaiFiscalYearFromIso(isoDate?: string): number {
  const clean = String(isoDate || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})-/);
  if (match) {
    const gYear = Number(match[1]);
    const month = Number(match[2]);
    if (Number.isFinite(gYear) && Number.isFinite(month)) {
      return month >= 10 ? gYear + 544 : gYear + 543;
    }
  }
  const now = new Date();
  return now.getMonth() + 1 >= 10 ? now.getFullYear() + 544 : now.getFullYear() + 543;
}

export function normalizeStaffTransfers(raw: unknown): StaffTransferRecord[] {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      list = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  const out: StaffTransferRecord[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = String(obj.id || '').trim();
    const staffId = String(obj.staffId || '').trim();
    const staffName = String(obj.staffName || '').trim();
    const fromClinic = String(obj.fromClinic || '').trim();
    const toClinic = String(obj.toClinic || '').trim();
    const effectiveDate = String(obj.effectiveDate || '').trim();
    const transferType: StaffTransferType =
      obj.transferType === 'EXTERNAL_UNIT' ? 'EXTERNAL_UNIT' : 'INTERNAL_OPD';
    if (!id || !staffName || !toClinic || !effectiveDate || seen.has(id)) continue;
    seen.add(id);
    const fyRaw = Number(obj.fiscalYear);
    out.push({
      id,
      staffId,
      ...(obj.employeeCode ? { employeeCode: String(obj.employeeCode).trim() } : {}),
      staffName,
      position: normalizeStaffPosition(String(obj.position || 'RN')),
      transferType,
      fromClinic,
      toClinic,
      effectiveDate,
      fiscalYear: Number.isFinite(fyRaw) && fyRaw > 2400 ? fyRaw : getThaiFiscalYearFromIso(effectiveDate),
      ...(obj.note ? { note: String(obj.note).trim() } : {}),
      createdAt: String(obj.createdAt || new Date().toISOString()),
      ...(obj.createdBy ? { createdBy: String(obj.createdBy).trim() } : {}),
    });
  }
  return out.sort((a, b) => (b.effectiveDate || '').localeCompare(a.effectiveDate || '') || b.createdAt.localeCompare(a.createdAt));
}

export function isLegacyGeneratedStaffId(id?: string): boolean {
  const s = (id || '').trim();
  return !s || /^STF-/i.test(s);
}

export function isValidEmployeeCodeValue(code?: string): boolean {
  const s = (code || '').trim();
  if (!s) return false;
  if (/^STF-/i.test(s)) return false;
  if (s === 'External' || s === 'OPD' || s === '-') return false;
  return true;
}

export function getStaffEmployeeCode(
  staff?: Pick<StaffMember, 'staffId' | 'employeeCode'> | null
): string {
  if (!staff) return '';
  const emp = (staff.employeeCode || '').trim();
  if (isValidEmployeeCodeValue(emp)) return emp;
  const sid = (staff.staffId || '').trim();
  if (isValidEmployeeCodeValue(sid)) return sid;
  return '';
}

export type WorkloadRecordType = 'STANDARD' | 'PREMIUM_POOL' | 'PREMIUM_SUB';

export const PREMIUM_CLINIC_GROUP = 'ศูนย์ปัญญาภิรมย์';
export const LEGACY_PREMIUM_CLINIC_GROUP = 'คลินิกพิเศษ PREMIUM';
export const PREMIUM_POOL_CLINIC_NAME = 'ศูนย์ปัญญาภิรมย์ (กำลังคนรวม)';
export const LEGACY_PREMIUM_POOL_CLINIC_NAME = 'คลินิกพิเศษ PREMIUM (กำลังคนรวม)';

export const DEFAULT_PREMIUM_SUB_CLINICS = [
  'อายุรกรรม-Premium',
  'ศัลยกรรม-Premium',
  'จักษุวิทยา-Premium',
  'โสต ศอ นาสิก-Premium',
  'ศัลยกรรม-กระดูก-Premium',
  'เวชศาสตร์ฟื้นฟู-Premium',
  'กุมารเวชกรรม-Premium',
  'สูติ-นรีเวชกรรม-Premium',
  'คลินิกหัวใจฯ-Premium',
  'คลินิกภูมิแพ้ฯ-Premium',
  'จิตเวช-Premium',
  'เวชศาสตร์ครอบครัว-Premium',
] as const;

export const REFERRAL_CLINIC_NAME = 'ศูนย์รับ - ส่งต่อผู้ป่วย';

export type ReferralItemKey =
  | 'admitPrivate'
  | 'admitGeneral'
  | 'referIn'
  | 'referOut'
  | 'reservePrivateRoom'
  | 'cancelPrivateRoom';

export interface ReferralItemEntry {
  count: number;
  reason: string;
}

export type ReferralCenterData = Record<ReferralItemKey, ReferralItemEntry>;

export const REFERRAL_ITEM_DEFINITIONS: { key: ReferralItemKey; label: string }[] = [
  { key: 'admitPrivate', label: 'Admit พิเศษ' },
  { key: 'admitGeneral', label: 'Admit สามัญ' },
  { key: 'referIn', label: 'Refer in' },
  { key: 'referOut', label: 'Refer out' },
  { key: 'reservePrivateRoom', label: 'จองห้องพิเศษ' },
  { key: 'cancelPrivateRoom', label: 'ยกเลิกห้องพิเศษ' },
];

export function createEmptyReferralData(): ReferralCenterData {
  return {
    admitPrivate: { count: 0, reason: '' },
    admitGeneral: { count: 0, reason: '' },
    referIn: { count: 0, reason: '' },
    referOut: { count: 0, reason: '' },
    reservePrivateRoom: { count: 0, reason: '' },
    cancelPrivateRoom: { count: 0, reason: '' },
  };
}

export function normalizeReferralData(raw?: Partial<Record<string, any>> | null): ReferralCenterData {
  const base = createEmptyReferralData();
  if (!raw || typeof raw !== 'object') return base;
  REFERRAL_ITEM_DEFINITIONS.forEach(({ key }) => {
    const entry = raw[key];
    if (entry && typeof entry === 'object') {
      const cnt = Number(entry.count);
      base[key] = {
        count: Number.isFinite(cnt) && cnt >= 0 ? cnt : 0,
        reason: typeof entry.reason === 'string' ? entry.reason.trim() : '',
      };
    }
  });
  return base;
}

export function getReferralTotalCount(data?: ReferralCenterData | null): number {
  if (!data) return 0;
  return REFERRAL_ITEM_DEFINITIONS.reduce((sum, { key }) => sum + (Number(data[key]?.count) || 0), 0);
}

export function getReferralAdmitCount(data?: ReferralCenterData | null): number {
  if (!data) return 0;
  return (Number(data.admitPrivate?.count) || 0) + (Number(data.admitGeneral?.count) || 0);
}

export function isReferralClinicName(clinic?: string): boolean {
  return (clinic || '').trim() === REFERRAL_CLINIC_NAME;
}

export type OffDutyPeriodLabel = HalfDayPeriod | 'ครึ่งเวร';

export interface OffDutyStaffEntry {
  staffName: string;
  position: StaffPosition;
  amount: 1 | 0.5;
  periodLabel?: OffDutyPeriodLabel;
  reason?: string;
}

export const OFF_DUTY_REASON_PRESETS = [
  'ยอดผู้ป่วยน้อยลง (Off เวรรายวัน)',
  'ยอดผู้ป่วยน้อยลง (Off ครึ่งเวร)',
  'ปรับลดอัตรากำลังรายวันตามปริมาณผู้ป่วย',
] as const;

export const OFF_DUTY_STAFF_REASON_PRESETS = [
  'ยอดผู้ป่วยน้อยลง (Off เวรรายวัน)',
  'ยอดผู้ป่วยน้อยลง (Off ครึ่งเวร)',
  'ปรับลดอัตรากำลังรายวันตามปริมาณผู้ป่วย',
] as const;

export interface DailyWorkload {
  id: string;
  date: string; // YYYY-MM-DD
  shift: WorkShift;
  clinic: string;
  totalPt: number;
  adultPt: number;
  childPt: number;
  admit: number;
  hn: number;
  rn: number;
  pn: number;
  na: number;
  pca?: number;
  clerk: number;
  serviceWorker: number;
  note: string;
  reporter: string;
  clinicGroup?: string;
  poolId?: string;
  recordType?: WorkloadRecordType;
  referralData?: ReferralCenterData;
  isOffDuty?: boolean;
  offDutyReason?: string;
  offDutyStaff?: OffDutyStaffEntry[];
  timestamp?: string;
  lastEditedAt?: string;
  lastEditReason?: string;
  lastEditedBy?: string;
}

export function isReferralWorkload(
  w: Pick<DailyWorkload, 'clinic' | 'referralData'>
): boolean {
  return isReferralClinicName(w.clinic) || Boolean(w.referralData);
}

const REFERRAL_TAG_REGEX = /\[\[REFERRAL_JSON:([\s\S]*?)\]\]/;
const OFF_DUTY_TAG_REGEX = /\[\[OFF_DUTY_JSON:([\s\S]*?)\]\]/;
const OFF_STAFF_TAG_REGEX = /\[\[OFF_STAFF_JSON:([\s\S]*?)\]\]/;

export function stripReferralTagFromNote(note?: string): string {
  return (note || '')
    .replace(REFERRAL_TAG_REGEX, '')
    .replace(OFF_DUTY_TAG_REGEX, '')
    .replace(OFF_STAFF_TAG_REGEX, '')
    .trim();
}

export function stripAllWorkloadTagsFromNote(note?: string): string {
  return stripReferralTagFromNote(note);
}

export function normalizeOffDutyStaffEntries(raw?: any): OffDutyStaffEntry[] {
  if (!Array.isArray(raw)) return [];
  const list: OffDutyStaffEntry[] = [];
  raw.forEach((item) => {
    if (!item || typeof item !== 'object') return;
    const staffName = String(item.staffName || item.n || '').trim();
    if (!staffName) return;
    const rawPos = String(item.position || item.p || 'RN').trim();
    const amt = Number(item.amount ?? item.a) === 0.5 ? 0.5 : 1;
    const rawPeriod = String(item.periodLabel || item.l || '').trim();
    const periodLabel: OffDutyPeriodLabel =
      rawPeriod === 'ครึ่งวันเช้า' || rawPeriod === 'ครึ่งวันบ่าย' || rawPeriod === 'ครึ่งเวร'
        ? rawPeriod
        : amt === 0.5
        ? 'ครึ่งเวร'
        : '';
    const reason = String(item.reason || item.r || '').trim();
    list.push({
      staffName,
      position: normalizeStaffPosition(rawPos),
      amount: amt,
      ...(amt === 0.5 && periodLabel ? { periodLabel } : {}),
      ...(reason ? { reason } : {}),
    });
  });
  return list;
}

export function parseWorkloadMetaFromSheetNote(rawNote?: string): {
  cleanNote: string;
  referralData?: ReferralCenterData;
  isOffDuty: boolean;
  offDutyReason?: string;
  offDutyStaff?: OffDutyStaffEntry[];
} {
  const txt = (rawNote || '').trim();
  if (!txt) return { cleanNote: '', isOffDuty: false };

  let referralData: ReferralCenterData | undefined;
  const refMatch = txt.match(REFERRAL_TAG_REGEX);
  if (refMatch) {
    try {
      referralData = normalizeReferralData(JSON.parse(refMatch[1]));
    } catch {
      referralData = undefined;
    }
  }

  let isOffDuty = false;
  let offDutyReason: string | undefined;
  const offDutyMatch = txt.match(OFF_DUTY_TAG_REGEX);
  if (offDutyMatch) {
    isOffDuty = true;
    try {
      const parsed = JSON.parse(offDutyMatch[1]);
      const r = typeof parsed?.r === 'string' ? parsed.r.trim() : typeof parsed?.reason === 'string' ? parsed.reason.trim() : '';
      if (r) offDutyReason = r;
    } catch {
      // keep isOffDuty = true
    }
  }

  let offDutyStaff: OffDutyStaffEntry[] | undefined;
  const offStaffMatch = txt.match(OFF_STAFF_TAG_REGEX);
  if (offStaffMatch) {
    try {
      const parsed = normalizeOffDutyStaffEntries(JSON.parse(offStaffMatch[1]));
      if (parsed.length > 0) offDutyStaff = parsed;
    } catch {
      offDutyStaff = undefined;
    }
  }

  const cleanNote = stripAllWorkloadTagsFromNote(txt);
  return {
    cleanNote,
    ...(referralData ? { referralData } : {}),
    isOffDuty,
    ...(offDutyReason ? { offDutyReason } : {}),
    ...(offDutyStaff && offDutyStaff.length > 0 ? { offDutyStaff } : {}),
  };
}

export function parseReferralFromSheetNote(rawNote?: string): {
  cleanNote: string;
  referralData?: ReferralCenterData;
} {
  const parsed = parseWorkloadMetaFromSheetNote(rawNote);
  return {
    cleanNote: parsed.cleanNote,
    ...(parsed.referralData ? { referralData: parsed.referralData } : {}),
  };
}

export function isOffDutyWorkload(
  w?: Pick<DailyWorkload, 'isOffDuty' | 'note'> | null
): boolean {
  if (!w) return false;
  if (w.isOffDuty) return true;
  return OFF_DUTY_TAG_REGEX.test(w.note || '');
}

export function getWorkloadOffDutyReason(
  w?: Pick<DailyWorkload, 'offDutyReason' | 'note'> | null
): string {
  if (!w) return '';
  if ((w.offDutyReason || '').trim()) return (w.offDutyReason || '').trim();
  const parsed = parseWorkloadMetaFromSheetNote(w.note);
  return parsed.offDutyReason || '';
}

export const OUT_TIME_CLOSED_REASON = 'ปิดให้บริการ';

export function isOutTimeClosedWorkload(
  w?: Pick<DailyWorkload, 'isOffDuty' | 'offDutyReason' | 'note'> | null
): boolean {
  if (!isOffDutyWorkload(w)) return false;
  return getWorkloadOffDutyReason(w).includes(OUT_TIME_CLOSED_REASON);
}

export function formatClosedClinicLabel(clinicName: string): string {
  const clean = String(clinicName || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'ปิดให้บริการ';
  if (clean.startsWith('คลินิก') || clean.startsWith('ศูนย์') || clean.startsWith('หน่วย')) {
    return `${clean} ปิดให้บริการ`;
  }
  return `คลินิก${clean} ปิดให้บริการ`;
}

export function getWorkloadOffDutyStaff(
  w?: Pick<DailyWorkload, 'offDutyStaff' | 'note'> | null
): OffDutyStaffEntry[] {
  if (!w) return [];
  if (Array.isArray(w.offDutyStaff) && w.offDutyStaff.length > 0) {
    return normalizeOffDutyStaffEntries(w.offDutyStaff);
  }
  return parseWorkloadMetaFromSheetNote(w.note).offDutyStaff || [];
}

export function getCanonicalOffDutyStaffSignature(entries?: OffDutyStaffEntry[] | null): string {
  if (!entries || entries.length === 0) return '';
  return entries
    .map(
      (e) =>
        `${(e.staffName || '').trim()}:${e.position}:${e.amount}:${(e.periodLabel || '').trim()}:${(
          e.reason || ''
        ).trim()}`
    )
    .join(';');
}

export function formatOffDutyStaffSummaryText(entries?: OffDutyStaffEntry[] | null): string {
  if (!entries || entries.length === 0) return '';
  return entries
    .map((e) => {
      const halfSuffix =
        e.amount === 0.5 ? ` 0.5 ${e.periodLabel || 'ครึ่งเวร'}` : '';
      const posSuffix = isDailyWagePosition(e.position) ? ' [รายวัน]' : '';
      const rSuffix = e.reason ? ` - ${e.reason}` : '';
      return `${e.staffName}${posSuffix} (Off เวร${halfSuffix}${rSuffix})`;
    })
    .join(', ');
}

export function formatWorkloadNoteForSheet(
  note?: string,
  referralData?: ReferralCenterData,
  offDutyMeta?: {
    isOffDuty?: boolean;
    offDutyReason?: string;
    offDutyStaff?: OffDutyStaffEntry[];
  }
): string {
  const parts: string[] = [];
  const cleaned = stripAllWorkloadTagsFromNote(note);
  if (cleaned) parts.push(cleaned);

  if (referralData) {
    const normalized = normalizeReferralData(referralData);
    const compact: Record<string, { count: number; reason: string }> = {};
    REFERRAL_ITEM_DEFINITIONS.forEach(({ key }) => {
      compact[key] = {
        count: Number(normalized[key]?.count) || 0,
        reason: (normalized[key]?.reason || '').trim(),
      };
    });
    parts.push(`[[REFERRAL_JSON:${JSON.stringify(compact)}]]`);
  }

  if (offDutyMeta?.isOffDuty) {
    const reason = (offDutyMeta.offDutyReason || '').trim();
    parts.push(`[[OFF_DUTY_JSON:${JSON.stringify({ r: reason })}]]`);
  }

  const normalizedStaff = normalizeOffDutyStaffEntries(offDutyMeta?.offDutyStaff);
  if (normalizedStaff.length > 0) {
    const compactStaff = normalizedStaff.map((s) => ({
      n: s.staffName,
      p: s.position,
      a: s.amount,
      ...(s.amount === 0.5 && s.periodLabel ? { l: s.periodLabel } : {}),
      ...(s.reason ? { r: s.reason } : {}),
    }));
    parts.push(`[[OFF_STAFF_JSON:${JSON.stringify(compactStaff)}]]`);
  }

  return parts.join(' ');
}

export function formatReferralSummaryText(data?: ReferralCenterData | null): string {
  if (!data) return '';
  return REFERRAL_ITEM_DEFINITIONS.map(({ key, label }) => {
    const item = data[key] || { count: 0, reason: '' };
    const cnt = Number(item.count) || 0;
    const reason = (item.reason || '').trim();
    return reason ? `${label} ${cnt} (${reason})` : `${label} ${cnt}`;
  }).join(', ');
}

export function getCanonicalReferralSignature(data?: ReferralCenterData | null): string {
  if (!data) return '';
  return REFERRAL_ITEM_DEFINITIONS.map(({ key }) => {
    const item = data[key];
    return `${key}:${Number(item?.count) || 0}:${(item?.reason || '').trim()}`;
  }).join(';');
}

export interface LeaveRecord {
  id: string;
  startDate: string;
  endDate: string;
  staffName: string;
  position: StaffPosition;
  clinic: string;
  leaveType: LeaveType;
  days: number;
  note?: string;
  lastEditedAt?: string;
  lastEditReason?: string;
  lastEditedBy?: string;
}

export interface OTAttendance {
  id: string;
  date: string;
  shift: WorkShift;
  staffName: string;
  employeeCode?: string; // รหัสบุคลากร
  position: StaffPosition;
  homeClinic: string;
  workClinic: string;
  hours?: number; // จำนวนชั่วโมงที่ปฏิบัติงานจริง (เช่น 4, 4.5, 5, 6, 7, 8)
  isExternal?: boolean; // true if substitute staff from outside OPD
  affiliation?: string; // สังกัด / หน่วยงานต้นสังกัด
  lastEditedAt?: string;
  lastEditReason?: string;
  lastEditedBy?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: 'แก้ไขวันลา' | 'ลบวันลา' | 'แก้ไขเวร OT' | 'ลบเวร OT' | 'แก้ไขภาระงาน' | 'ลบภาระงาน' | 'ปรับยอดผู้ป่วย';
  targetName: string;
  summary: string;
  reason: string;
  editedBy?: string;
}

export interface AdminPinEntry {
  id: string;
  ownerName: string;
  pin: string; // empty = uses built-in hashed slot code (system) or unconfigured (unit)
  clinic?: string; // assigned clinic/department name (for unit admins)
  role?: 'system' | 'unit';
}

export interface CustomHoliday {
  date: string; // YYYY-MM-DD
  name: string;
}

export type OpdClosureStatus = 'CLOSED' | 'OPEN';
export type OpdClosureCategory = 'NEW_YEAR' | 'SONGKRAN' | 'CUSTOM';

export interface OpdClosureEntry {
  date: string; // YYYY-MM-DD
  status: OpdClosureStatus;
  reason: string;
  category?: OpdClosureCategory;
  updatedAt?: string;
  updatedBy?: string;
}

export interface OpdClosureSettings {
  autoNewYearClosed: boolean; // default true: 31 ธ.ค. – 2 ม.ค. หรือ 3 ม.ค. ตามปฏิทินประจำปี
  autoSongkranClosed: boolean; // default true: เทศกาลสงกรานต์ตามปฏิทินไทยประจำปี
  entries: OpdClosureEntry[];
}

export const DEFAULT_OPD_CLOSURE_REASON_PRESETS = [
  'ปิดให้บริการช่วงเทศกาลปีใหม่',
  'ปิดให้บริการช่วงเทศกาลสงกรานต์',
  'วันหยุดพิเศษตามประกาศโรงพยาบาล',
  'ปิดปรับปรุงสถานที่ / ระบบไฟฟ้า',
  'กิจกรรม/ประชุมวิชาการทั้งหน่วยงาน OPD',
  'เหตุสุดวิสัย / ภัยพิบัติ',
] as const;

export function normalizeOpdClosureSettings(raw: unknown): OpdClosureSettings {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) {
      return { autoNewYearClosed: true, autoSongkranClosed: true, entries: [] };
    }
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return { autoNewYearClosed: true, autoSongkranClosed: true, entries: [] };
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { autoNewYearClosed: true, autoSongkranClosed: true, entries: [] };
  }
  const rec = obj as Record<string, unknown>;
  const autoNewYearClosed =
    typeof rec.autoNewYearClosed === 'boolean' ? rec.autoNewYearClosed : true;
  const autoSongkranClosed =
    typeof rec.autoSongkranClosed === 'boolean' ? rec.autoSongkranClosed : true;

  const byDate = new Map<string, OpdClosureEntry>();
  if (Array.isArray(rec.entries)) {
    for (const item of rec.entries) {
      if (!item || typeof item !== 'object') continue;
      const e = item as Record<string, unknown>;
      const dateStr = String(e.date || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;
      const status: OpdClosureStatus = e.status === 'OPEN' ? 'OPEN' : 'CLOSED';
      const reason = String(e.reason || '').replace(/\s+/g, ' ').trim();
      const catRaw = String(e.category || '').trim().toUpperCase();
      const category: OpdClosureCategory =
        catRaw === 'NEW_YEAR' || catRaw === 'SONGKRAN' ? catRaw : 'CUSTOM';
      byDate.set(dateStr, {
        date: dateStr,
        status,
        reason,
        category,
        ...(e.updatedAt ? { updatedAt: String(e.updatedAt) } : {}),
        ...(e.updatedBy ? { updatedBy: String(e.updatedBy).trim() } : {}),
      });
    }
  }
  const entries = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  return { autoNewYearClosed, autoSongkranClosed, entries };
}

export interface SystemSettings {
  nhppd: number; // default 0.4 (all clinics except หน่วยคัดกรอง)
  screeningNhppd?: number; // default 0.1 (เฉพาะหน่วยคัดกรอง)
  clinicNhppdMap?: Record<string, number>; // optional per-unit / special-unit custom NHPPD overrides
  stdHr: number; // default 7
  annualHr: number; // default 2080
  workDays: number; // default 245
  adminEmails: string[];
  adminPin?: string;
  primaryAdminOwner?: string;
  additionalAdminPins?: AdminPinEntry[];
  unitAdminPins?: AdminPinEntry[]; // 17+ department/unit ops admins (can edit Menus 1-4 only)
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  gasUrl?: string;
  isUnlinked?: boolean;
  inTimeClinics?: string[];
  outTimeClinics?: string[];
  outTimeWeeklySchedule?: Record<string, IsoWeekday[]>;
  premiumSubClinics?: string[];
  leaveTypes?: string[];
  customHolidays?: CustomHoliday[];
  autoSync?: boolean;
  defaultCostCenter?: string;
  clinicCostCenters?: Record<string, string>;
  otHourlyRates?: Partial<Record<StaffPosition, number>>;
  otControllerName?: string;
  // LINE Messaging API Daily Patient Report Automation
  lineAutoEnabled?: boolean;
  lineAutoTime?: string; // Default '15:55' (Asia/Bangkok)
  lineAutoReportDayMode?: 'YESTERDAY' | 'TODAY' | 'LATEST_WITH_DATA';
  lineAutoShift?: 'ALL' | WorkShift;
  lineTargetId?: string;
  lineTargetGroups?: LineTargetGroup[];
  lineSchedules?: LineReportSchedule[];
  lineSendAsImage?: boolean;
  lineSendFormat?: LineSendFormat;
  lineChannelTokenSet?: boolean;
  lineLastSentAt?: string;
  lineLastSentReportDate?: string;
  lineLastStatus?: string;
  lineDetectedGroupId?: string;
  lineDetectedGroupName?: string;
  // Booby Executive Secretary AI Persona & Chat Environment Config
  boobyOwnerName?: string;
  boobyOwnerUserId?: string;
  boobyGroupMentionOnly?: boolean;
  // Primary Relational Database (Supabase / PostgreSQL)
  storageProvider?: 'sheets' | 'supabase';
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  supabaseLastSyncedAt?: string;
  // Remembered Frequent External / Guest OT Staff (Synced across machines)
  externalOtStaffPresets?: ExternalOtStaffPreset[];
  // Staff Transfer History (Internal OPD clinic move & External IPD/ER move for Unit Cost / FY)
  staffTransfers?: StaffTransferRecord[];
  // Full OPD Closure Settings (New Year, Songkran auto rules + custom open/close overrides with reason)
  opdClosureSettings?: OpdClosureSettings;
}

export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7; // 1 = จันทร์ ... 7 = อาทิตย์

export const ALL_ISO_WEEKDAYS: IsoWeekday[] = [1, 2, 3, 4, 5, 6, 7];

export const WEEKDAY_OPTIONS: ReadonlyArray<{
  day: IsoWeekday;
  short: string;
  label: string;
}> = [
  { day: 1, short: 'จ', label: 'จันทร์' },
  { day: 2, short: 'อ', label: 'อังคาร' },
  { day: 3, short: 'พ', label: 'พุธ' },
  { day: 4, short: 'พฤ', label: 'พฤหัสบดี' },
  { day: 5, short: 'ศ', label: 'ศุกร์' },
  { day: 6, short: 'ส', label: 'เสาร์' },
  { day: 7, short: 'อา', label: 'อาทิตย์' },
];

export function normalizeOutTimeWeeklySchedule(
  raw: unknown
): Record<string, IsoWeekday[]> {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return {};
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const out: Record<string, IsoWeekday[]> = {};
  Object.entries(obj as Record<string, unknown>).forEach(([clinicKey, val]) => {
    const cleanKey = String(clinicKey || '').replace(/\s+/g, ' ').trim();
    if (!cleanKey || !Array.isArray(val)) return;
    const validDays = Array.from(
      new Set(
        val
          .map((d) => Number(d))
          .filter((d): d is IsoWeekday => Number.isInteger(d) && d >= 1 && d <= 7)
      )
    ).sort((a, b) => a - b);
    out[cleanKey] = validDays;
  });
  return out;
}

export function getIsoWeekdayFromDate(isoDate: string): IsoWeekday | null {
  const m = String(isoDate || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (!y || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const jsDay = new Date(Date.UTC(y, mo - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  return (jsDay === 0 ? 7 : jsDay) as IsoWeekday;
}

export function getThaiWeekdayNameFromDate(isoDate: string): string {
  const wd = getIsoWeekdayFromDate(isoDate);
  if (!wd) return '';
  const match = WEEKDAY_OPTIONS.find((w) => w.day === wd);
  return match ? `วัน${match.label}` : '';
}

export function getOutTimeClinicOperatingDays(
  clinicName: string,
  schedule?: Record<string, number[]>
): IsoWeekday[] {
  const clean = String(clinicName || '').replace(/\s+/g, ' ').trim();
  if (!schedule || !Object.prototype.hasOwnProperty.call(schedule, clean)) {
    return [...ALL_ISO_WEEKDAYS];
  }
  const rawArr = schedule[clean];
  if (!Array.isArray(rawArr)) return [...ALL_ISO_WEEKDAYS];
  return Array.from(
    new Set(
      rawArr
        .map((d) => Number(d))
        .filter((d): d is IsoWeekday => Number.isInteger(d) && d >= 1 && d <= 7)
    )
  ).sort((a, b) => a - b);
}

export function isOutTimeClinicOpenOnDate(
  clinicName: string,
  isoDate: string,
  schedule?: Record<string, number[]>
): boolean {
  const wd = getIsoWeekdayFromDate(isoDate);
  if (!wd) return true;
  const openDays = getOutTimeClinicOperatingDays(clinicName, schedule);
  return openDays.includes(wd);
}

export function formatOutTimeOperatingDaysShort(days: readonly number[]): string {
  const clean = Array.from(
    new Set(
      days
        .map((d) => Number(d))
        .filter((d): d is IsoWeekday => Number.isInteger(d) && d >= 1 && d <= 7)
    )
  ).sort((a, b) => a - b);
  if (clean.length === 0) return 'ยังไม่เปิดวันใดเลย';
  if (clean.length === 7) return 'ทุกวัน (จ–อา)';
  if (clean.length === 5 && clean[0] === 1 && clean[4] === 5) return 'จ–ศ';
  if (clean.length === 2 && clean[0] === 6 && clean[1] === 7) return 'ส–อา';
  return clean
    .map((d) => WEEKDAY_OPTIONS.find((w) => w.day === d)?.short || String(d))
    .join(', ');
}

export interface ExternalOtStaffPreset {
  id: string;
  name: string;
  employeeCode?: string;
  position: StaffPosition;
  affiliation: string;
  defaultHours?: number;
  lastUsedAt?: string;
}

export function normalizeExternalOtStaffPresets(raw: unknown): ExternalOtStaffPreset[] {
  let arr: unknown[] = [];
  if (Array.isArray(raw)) {
    arr = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) arr = parsed;
    } catch {
      arr = [];
    }
  }
  const byName = new Map<string, ExternalOtStaffPreset>();
  arr.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const cleanName = String(obj.name || '').replace(/\s+/g, ' ').trim();
    const cleanAff = String(obj.affiliation || '').replace(/\s+/g, ' ').trim();
    if (!cleanName || !cleanAff) return;
    const cleanCode = String(obj.employeeCode || '').trim();
    const rawHours = Number(obj.defaultHours);
    const defaultHours =
      Number.isFinite(rawHours) && rawHours > 0 ? Math.min(24, Math.max(0.5, rawHours)) : undefined;
    const nameKey = normalizeStaffNameKey(cleanName) || cleanName.toLowerCase();
    const cleanId = String(obj.id || '').trim() || `EXT-PRESET-${idx}-${nameKey}`;
    const entry: ExternalOtStaffPreset = {
      id: cleanId,
      name: cleanName,
      ...(cleanCode ? { employeeCode: cleanCode } : {}),
      position: normalizeStaffPosition(String(obj.position || 'RN')),
      affiliation: cleanAff,
      ...(defaultHours !== undefined ? { defaultHours } : {}),
      ...(obj.lastUsedAt ? { lastUsedAt: String(obj.lastUsedAt) } : {}),
    };
    byName.set(nameKey, entry);
  });
  return Array.from(byName.values());
}

export const DEFAULT_BOOBY_OWNER_NAME = 'คุณทรงยศ';
export const DEFAULT_LINE_AUTO_TIME = '15:55';
export const DEFAULT_LINE_GROUP_ID = 'C21630721218bccf814848fcf793e1746';
export type LineAutoReportDayMode = 'YESTERDAY' | 'TODAY' | 'LATEST_WITH_DATA';
export type LineReportDayRule = 'ALL_DAYS' | 'WORKDAYS_MON_FRI' | 'WEEKENDS_AND_HOLIDAYS';
export type LineSendFormat = 'BOTH' | 'IMAGE_ONLY' | 'TEXT_ONLY';

export type LineGroupReportScope = 'ALL_SHIFTS' | 'AFTER_HOURS_AND_HOLIDAYS' | 'IN_TIME_ONLY';

export function resolveLineSendFormat(
  rawFormat?: string | null,
  legacySendAsImage?: boolean
): LineSendFormat {
  const norm = String(rawFormat || '').trim().toUpperCase();
  if (norm === 'IMAGE_ONLY' || norm === 'IMAGE') return 'IMAGE_ONLY';
  if (norm === 'TEXT_ONLY' || norm === 'TEXT') return 'TEXT_ONLY';
  if (norm === 'BOTH') return 'BOTH';
  if (legacySendAsImage === false) return 'TEXT_ONLY';
  return 'IMAGE_ONLY';
}

export interface LineTargetGroup {
  id: string;
  name?: string;
  enabled: boolean;
  reportScope?: LineGroupReportScope;
}

export interface LineReportSchedule {
  id: string;
  label: string;
  enabled: boolean;
  time: string; // HH:mm
  dayRule: LineReportDayRule;
  reportDayMode: LineAutoReportDayMode;
  shift: 'ALL' | WorkShift;
  sendAsImage?: boolean;
}

export const DEFAULT_LINE_TARGET_GROUPS: LineTargetGroup[] = [
  {
    id: DEFAULT_LINE_GROUP_ID,
    name: 'หัวหน้าห้องตรวจ OPD',
    enabled: true,
    reportScope: 'ALL_SHIFTS',
  },
];

export function normalizeLineGroupReportScope(
  rawScope?: string | null,
  groupName?: string | null
): LineGroupReportScope {
  const s = String(rawScope || '').trim().toUpperCase();
  if (s === 'AFTER_HOURS_AND_HOLIDAYS' || s === 'AFTER_HOURS' || s === 'OT_AND_HOLIDAY') {
    return 'AFTER_HOURS_AND_HOLIDAYS';
  }
  if (s === 'IN_TIME_ONLY' || s === 'IN_TIME') {
    return 'IN_TIME_ONLY';
  }
  if (s === 'ALL_SHIFTS' || s === 'ALL') {
    return 'ALL_SHIFTS';
  }
  const nm = String(groupName || '').trim();
  if (nm.includes('เวรตรวจการ')) {
    return 'AFTER_HOURS_AND_HOLIDAYS';
  }
  return 'ALL_SHIFTS';
}

export function isAfterHoursOrHolidaySchedule(schedule: {
  shift?: string | null;
  dayRule?: LineReportDayRule | string | null;
}): boolean {
  const dayRule = String(schedule.dayRule || '').trim().toUpperCase();
  if (dayRule === 'WEEKENDS_AND_HOLIDAYS') return true;
  const shiftNorm = String(schedule.shift || '').replace(/\s+/g, ' ').trim();
  if (
    shiftNorm.includes('นอกเวลา') ||
    shiftNorm.includes('16:00-20:00') ||
    shiftNorm.includes('08:00-12:00') ||
    shiftNorm.includes('วันหยุด') ||
    /^OT\b/i.test(shiftNorm)
  ) {
    return true;
  }
  return false;
}

export function doesLineGroupMatchSchedule(
  group: Pick<LineTargetGroup, 'name' | 'enabled' | 'reportScope'>,
  schedule: { shift?: string | null; dayRule?: LineReportDayRule | string | null }
): boolean {
  if (!group.enabled) return false;
  const scope = normalizeLineGroupReportScope(group.reportScope, group.name);
  if (scope === 'ALL_SHIFTS') return true;
  const isAfterHours = isAfterHoursOrHolidaySchedule(schedule);
  if (scope === 'AFTER_HOURS_AND_HOLIDAYS') return isAfterHours;
  return !isAfterHours;
}

export function filterLineTargetsForSchedule(
  groups: ReadonlyArray<LineTargetGroup> | undefined,
  fallbackTargetId: string | undefined,
  schedule: { shift?: string | null; dayRule?: LineReportDayRule | string | null }
): string[] {
  if (Array.isArray(groups) && groups.length > 0) {
    return Array.from(
      new Set(
        groups
          .filter((g) => doesLineGroupMatchSchedule(g, schedule) && (g.id || '').trim())
          .map((g) => (g.id || '').trim())
          .filter(Boolean)
      )
    );
  }
  const fallback = (fallbackTargetId || DEFAULT_LINE_GROUP_ID).trim();
  return fallback ? [fallback] : [];
}

export const DEFAULT_LINE_SCHEDULES: LineReportSchedule[] = [
  {
    id: 'sch-regular',
    label: 'ในเวลาราชการ (จันทร์–ศุกร์)',
    enabled: true,
    time: '15:55',
    dayRule: 'WORKDAYS_MON_FRI',
    reportDayMode: 'TODAY',
    shift: 'ในเวลา 08:00-16:00',
    sendAsImage: true,
  },
  {
    id: 'sch-ot-weekday',
    label: 'นอกเวลา (จันทร์–ศุกร์)',
    enabled: true,
    time: '20:00',
    dayRule: 'WORKDAYS_MON_FRI',
    reportDayMode: 'TODAY',
    shift: 'นอกเวลาเย็น 16:00-20:00',
    sendAsImage: true,
  },
  {
    id: 'sch-ot-holiday',
    label: 'นอกเวลา (เสาร์–อาทิตย์ / นักขัตฤกษ์)',
    enabled: true,
    time: '12:30',
    dayRule: 'WEEKENDS_AND_HOLIDAYS',
    reportDayMode: 'TODAY',
    shift: 'นอกเวลาวันหยุด 08:00-12:00',
    sendAsImage: true,
  },
];

/**
 * Normalizes time string (including accidental Google Sheets 1899-12-30 serialized dates) into HH:mm.
 */
export function normalizeLineTimeString(
  raw?: string | null,
  fallback: string = DEFAULT_LINE_AUTO_TIME
): string {
  const s = String(raw || '').trim().replace(/^'+/, '');
  if (!s) return fallback;
  const direct = s.match(/^(\d{1,2}):(\d{1,2})(?::\d{1,2})?$/);
  if (direct) {
    const hh = Math.min(23, Math.max(0, Number(direct[1])));
    const mm = Math.min(59, Math.max(0, Number(direct[2])));
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }
  // Google Sheets serial time (1899-12-30T...) or JS Date string
  if (s.includes('1899') || s.includes('GMT') || s.includes('T')) {
    const dt = new Date(s);
    if (!Number.isNaN(dt.getTime())) {
      try {
        const bkk = new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Bangkok',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).format(dt);
        const m = bkk.match(/^(\d{2}):(\d{2})$/);
        if (m) return `${m[1]}:${m[2]}`;
      } catch {
        // Fallback below
      }
    }
    const embedded = s.match(/(\d{1,2}):(\d{2})(?::\d{2})?/);
    if (embedded && !s.startsWith('1899-12-30')) {
      return `${embedded[1].padStart(2, '0')}:${embedded[2]}`;
    }
    return fallback;
  }
  return fallback;
}

export const DEFAULT_OT_COST_CENTER = '2012000000';
export const DEFAULT_OT_CONTROLLER_NAME = 'นางสาว ประภัสสร พันธุ์วา';

export const DEFAULT_OT_HOURLY_RATES: Record<StaffPosition, number> = {
  HN: 150,
  RN: 150,
  'RN (Daily Wage)': 150,
  PN: 95,
  'PN (Daily Wage)': 95,
  NA: 95,
  PCA: 95,
  'NA (Daily Wage)': 95,
  Clerk: 75,
  'Clerk (Referral)': 75,
  'Clerk (Daily Wage)': 75,
  'Service Worker': 75,
  'Service Worker (Daily Wage)': 75,
};

export function getOtHourlyRate(
  position: StaffPosition | string,
  customRates?: Partial<Record<StaffPosition, number>>
): number {
  const norm = normalizeStaffPosition(position);
  const custom = Number(customRates?.[norm]);
  if (Number.isFinite(custom) && custom > 0) return custom;
  return DEFAULT_OT_HOURLY_RATES[norm] ?? 95;
}

export function getDefaultOtHoursForShift(shift?: WorkShift | string, stdHr: number = 7): number {
  const s = (shift || '').trim();
  if (s === 'นอกเวลาเย็น 16:00-20:00' || s === 'นอกเวลาวันหยุด 08:00-12:00') {
    return 4;
  }
  if (s === 'OT ในเวลาราชการ 08:00-16:00' || s === 'ในเวลา 08:00-16:00') {
    return Number.isFinite(stdHr) && stdHr > 0 ? stdHr : 7;
  }
  return 4;
}

export function formatOtPaySheetPositionLabel(pos: StaffPosition | string): string {
  const norm = normalizeStaffPosition(pos);
  if (norm === 'HN' || norm === 'RN' || norm === 'RN (Daily Wage)') return 'พยาบาล';
  if (norm === 'PN' || norm === 'PN (Daily Wage)') return 'ผู้ช่วยพยาบาล';
  if (norm === 'NA' || norm === 'PCA' || norm === 'NA (Daily Wage)') return 'ผู้ช่วยคนไข้';
  if (norm === 'Clerk' || norm === 'Clerk (Referral)' || norm === 'Clerk (Daily Wage)') return 'ผู้ปฏิบัติงานทั่วไป';
  if (norm === 'Service Worker' || norm === 'Service Worker (Daily Wage)') return 'พนักงานบริการ';
  return pos;
}

export const SCREENING_CLINIC_NAME = 'หน่วยคัดกรอง';
export const DEFAULT_SCREENING_NHPPD = 0.1;

export function isPremiumGroupName(group?: string): boolean {
  const g = (group || '').trim();
  return g === PREMIUM_CLINIC_GROUP || g === LEGACY_PREMIUM_CLINIC_GROUP;
}

export function isPremiumPoolClinicName(clinic?: string): boolean {
  const c = (clinic || '').trim();
  return c === PREMIUM_POOL_CLINIC_NAME || c === LEGACY_PREMIUM_POOL_CLINIC_NAME;
}

export function isPremiumWorkloadRecord(
  w: Pick<DailyWorkload, 'clinic' | 'clinicGroup' | 'recordType'>,
  premiumSubClinics?: string[]
): boolean {
  const clinic = (w.clinic || '').trim();
  if (w.recordType === 'PREMIUM_POOL' || w.recordType === 'PREMIUM_SUB') return true;
  if (isPremiumGroupName(w.clinicGroup)) return true;
  if (isPremiumPoolClinicName(clinic)) return true;
  if (/-Premium$/i.test(clinic)) return true;
  if (premiumSubClinics && premiumSubClinics.includes(clinic)) return true;
  if (w.recordType !== 'STANDARD' && (clinic === PREMIUM_CLINIC_GROUP || clinic === LEGACY_PREMIUM_CLINIC_GROUP)) {
    return true;
  }
  return false;
}

export function normalizeWorkloadRecord(
  w: DailyWorkload,
  premiumSubClinics?: string[]
): DailyWorkload {
  const clinic = (w.clinic || '').trim();
  const normDate = normalizeWorkloadDateStr(w.date) || String(w.date || '').trim();
  const subList =
    premiumSubClinics && premiumSubClinics.length > 0
      ? premiumSubClinics
      : [...DEFAULT_PREMIUM_SUB_CLINICS];
  const fallbackPoolId = (w.poolId || '').trim() || `POOL-${normDate}-${w.shift}`;

  const parsedFromNote = parseWorkloadMetaFromSheetNote(w.note);
  const resolvedReferralData = w.referralData
    ? normalizeReferralData(w.referralData)
    : parsedFromNote.referralData;
  const resolvedIsOffDuty = Boolean(w.isOffDuty) || parsedFromNote.isOffDuty;
  const resolvedOffDutyReason =
    (w.offDutyReason || '').trim() || parsedFromNote.offDutyReason || '';
  const resolvedOffDutyStaff =
    Array.isArray(w.offDutyStaff) && w.offDutyStaff.length > 0
      ? normalizeOffDutyStaffEntries(w.offDutyStaff)
      : parsedFromNote.offDutyStaff;
  const cleanedNote = parsedFromNote.cleanNote;

  const offDutyExtras: Partial<DailyWorkload> = {
    ...(resolvedIsOffDuty ? { isOffDuty: true } : {}),
    ...(resolvedIsOffDuty && resolvedOffDutyReason
      ? { offDutyReason: resolvedOffDutyReason }
      : {}),
    ...(resolvedOffDutyStaff && resolvedOffDutyStaff.length > 0
      ? { offDutyStaff: resolvedOffDutyStaff }
      : {}),
  };

  if (w.recordType === 'PREMIUM_POOL' || isPremiumPoolClinicName(clinic)) {
    return {
      ...w,
      date: normDate,
      note: cleanedNote,
      ...(resolvedReferralData ? { referralData: resolvedReferralData } : {}),
      ...offDutyExtras,
      clinicGroup: PREMIUM_CLINIC_GROUP,
      poolId: fallbackPoolId,
      recordType: 'PREMIUM_POOL',
    };
  }

  if (
    w.recordType === 'PREMIUM_SUB' ||
    isPremiumGroupName(w.clinicGroup) ||
    /-Premium$/i.test(clinic) ||
    subList.includes(clinic)
  ) {
    return {
      ...w,
      date: normDate,
      note: cleanedNote,
      ...(resolvedReferralData ? { referralData: resolvedReferralData } : {}),
      ...offDutyExtras,
      clinicGroup: PREMIUM_CLINIC_GROUP,
      poolId: fallbackPoolId,
      recordType: 'PREMIUM_SUB',
    };
  }

  return {
    ...w,
    date: normDate,
    note: cleanedNote,
    ...(resolvedReferralData ? { referralData: resolvedReferralData } : {}),
    ...offDutyExtras,
    clinicGroup: w.clinicGroup || '',
    poolId: w.poolId || '',
    recordType: w.recordType || 'STANDARD',
  };
}

export function normalizeClinicNhppdMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  Object.entries(raw as Record<string, unknown>).forEach(([k, v]) => {
    const cleanKey = String(k || '').replace(/\s+/g, ' ').trim();
    const num = Number(v);
    if (cleanKey && Number.isFinite(num) && num > 0) {
      out[cleanKey] = Math.round(num * 1000) / 1000;
    }
  });
  return out;
}

export function getClinicNhppd(
  clinicName: string,
  settings?: Pick<SystemSettings, 'nhppd' | 'screeningNhppd' | 'clinicNhppdMap'>
): number {
  const rawTrimmed = (clinicName || '').trim();
  const normalized = rawTrimmed.replace(/\s+/g, ' ').trim();
  const map = settings?.clinicNhppdMap;
  if (map && typeof map === 'object') {
    const directVal = Number(map[rawTrimmed] ?? map[normalized]);
    if (Number.isFinite(directVal) && directVal > 0) {
      return directVal;
    }
    const compact = normalized.replace(/\s+/g, '');
    for (const [k, v] of Object.entries(map)) {
      const kNorm = k.replace(/\s+/g, ' ').trim();
      if (kNorm === normalized || (compact && kNorm.replace(/\s+/g, '') === compact)) {
        const matchedVal = Number(v);
        if (Number.isFinite(matchedVal) && matchedVal > 0) return matchedVal;
      }
    }
  }
  if (normalized === SCREENING_CLINIC_NAME) {
    const val = Number(settings?.screeningNhppd);
    return val > 0 ? val : DEFAULT_SCREENING_NHPPD;
  }
  const general = Number(settings?.nhppd);
  return general > 0 ? general : 0.4;
}

export const IN_TIME_CLINICS = [
  'กุมารเวชกรรม',
  'สูติ-นรีเวชกรรม',
  'ศัลยกรรมกระดูก',
  'เวชศาสตร์ฟื้นฟู',
  'ศัลยกรรม',
  'จักษุวิทยา',
  'ศูนย์เลสิก',
  'โสต ศอ นาสิก',
  'อายุรกรรม',
  'ตรวจโรคทั่วไป',
  'Echo',
  'AAIRC',
  'ODS',
  'ประกันสังคม',
  'หน่วยคัดกรอง',
  'ศูนย์รับ - ส่งต่อผู้ป่วย'
] as const;

export const OUT_TIME_CLINICS = [
  'ตรวจโรคทั่วไป',
  'กุมารเวชกรรม',
  'สูติ-นรีเวชกรรม',
  'ศัลยกรรมกระดูก',
  'ศัลยกรรม',
  'จักษุวิทยา',
  'โสต ศอ นาสิก',
  'อายุรกรรม',
  'คลินิกหัวใจ',
  'หน่วยคัดกรอง',
  'ศูนย์ปัญญาภิรมย์'
] as const;

export const EXCLUDED_REPORT_UNITS = ['หัวหน้าหน่วย OPD'] as const;

/**
 * Exact canonical display & reporting order (17 units, excluding "หัวหน้าหน่วย OPD").
 * Any extra/future clinics sort cleanly after these in Thai alphabetical order.
 */
export const CANONICAL_REPORT_CLINIC_ORDER = [
  'กุมารเวชกรรม',
  'สูติ-นรีเวชกรรม',
  'ศัลยกรรมกระดูก',
  'เวชศาสตร์ฟื้นฟู',
  'ศัลยกรรม',
  'จักษุวิทยา',
  'ศูนย์เลสิก',
  'โสต ศอ นาสิก',
  'อายุรกรรม',
  'ตรวจโรคทั่วไป',
  'คลินิกหัวใจ',
  'AAIRC',
  'ODS',
  'ประกันสังคม',
  'หน่วยคัดกรอง',
  'ศูนย์รับ - ส่งต่อผู้ป่วย',
  'ศูนย์ปัญญาภิรมย์',
] as const;

export function isExcludedFromCensusReport(clinicName?: string | null): boolean {
  const norm = String(clinicName || '').replace(/\s+/g, ' ').trim();
  if (!norm) return true;
  return EXCLUDED_REPORT_UNITS.some((ex) => ex === norm);
}

export function getCanonicalReportClinicOrderIndex(
  clinicName?: string | null,
  premiumSubClinics: readonly string[] = DEFAULT_PREMIUM_SUB_CLINICS
): number {
  const raw = String(clinicName || '').replace(/\s+/g, ' ').trim();
  if (!raw) return 9999;

  if (
    raw === PREMIUM_CLINIC_GROUP ||
    raw === LEGACY_PREMIUM_CLINIC_GROUP ||
    isPremiumPoolClinicName(raw) ||
    /-Premium$/i.test(raw) ||
    premiumSubClinics.includes(raw)
  ) {
    return CANONICAL_REPORT_CLINIC_ORDER.indexOf('ศูนย์ปัญญาภิรมย์');
  }

  const normalizedKey = raw.replace(/\s*-\s*/g, ' - ');
  if (/^echo$/i.test(raw)) {
    return CANONICAL_REPORT_CLINIC_ORDER.indexOf('คลินิกหัวใจ');
  }

  const exactIdx = (CANONICAL_REPORT_CLINIC_ORDER as readonly string[]).indexOf(raw);
  if (exactIdx !== -1) return exactIdx;

  const dashIdx = (CANONICAL_REPORT_CLINIC_ORDER as readonly string[]).indexOf(normalizedKey);
  if (dashIdx !== -1) return dashIdx;

  const lower = raw.toLowerCase();
  const ciIdx = (CANONICAL_REPORT_CLINIC_ORDER as readonly string[]).findIndex(
    (c) => c.toLowerCase() === lower
  );
  if (ciIdx !== -1) return ciIdx;

  return 999;
}

export function compareClinicsByReportOrder(
  clinicA?: string | null,
  clinicB?: string | null,
  premiumSubClinics: readonly string[] = DEFAULT_PREMIUM_SUB_CLINICS
): number {
  const ia = getCanonicalReportClinicOrderIndex(clinicA, premiumSubClinics);
  const ib = getCanonicalReportClinicOrderIndex(clinicB, premiumSubClinics);
  if (ia !== ib) return ia - ib;
  return String(clinicA || '').localeCompare(String(clinicB || ''), 'th');
}

export function sortClinicsByReportOrder<T extends string>(
  clinics: readonly T[],
  premiumSubClinics: readonly string[] = DEFAULT_PREMIUM_SUB_CLINICS
): T[] {
  return [...clinics].sort((a, b) => compareClinicsByReportOrder(a, b, premiumSubClinics));
}

export const ALL_POSITIONS: StaffPosition[] = [
  'HN',
  'RN',
  'PN',
  'NA',
  'Clerk',
  'Clerk (Referral)',
  'Service Worker',
  'RN (Daily Wage)',
  'PN (Daily Wage)',
  'NA (Daily Wage)',
  'Clerk (Daily Wage)',
  'Service Worker (Daily Wage)',
];

export const POSITION_LABELS: Record<StaffPosition, string> = {
  HN: 'หัวหน้าพยาบาล/หัวหน้าเวร',
  RN: 'พยาบาลวิชาชีพ',
  PN: 'ผู้ช่วยพยาบาล',
  NA: 'ผู้ช่วยเหลือคนไข้',
  PCA: 'ผู้ช่วยเหลือคนไข้',
  Clerk: 'ผู้ปฏิบัติงานทั่วไป',
  'Clerk (Referral)': 'ผู้ปฏิบัติงานทั่วไป (ศูนย์รับ-ส่งต่อผู้ป่วย • เทียบเท่า NA)',
  'Service Worker': 'พนักงานบริการ',
  'RN (Daily Wage)': 'พยาบาล(จ้างรายวัน)',
  'PN (Daily Wage)': 'ผู้ช่วยพยาบาล(จ้างรายวัน)',
  'NA (Daily Wage)': 'ผู้ช่วยคนไข้(จ้างรายวัน)',
  'Clerk (Daily Wage)': 'ผู้ปฏิบัติงานทั่วไป(จ้างรายวัน)',
  'Service Worker (Daily Wage)': 'พนักงานบริการ(จ้างรายวัน)',
};

export const formatPositionLabel = (pos: StaffPosition | string): string => {
  if (pos === 'HN') return 'หัวหน้าพยาบาล/หัวหน้าเวร';
  if (pos === 'RN') return 'พยาบาลวิชาชีพ';
  if (pos === 'PN') return 'ผู้ช่วยพยาบาล';
  if (pos === 'NA' || pos === 'PCA') return 'ผู้ช่วยเหลือคนไข้';
  if (pos === 'Clerk') return 'ผู้ปฏิบัติงานทั่วไป';
  if (pos === 'Clerk (Referral)') return 'ผู้ปฏิบัติงานทั่วไป (ศูนย์รับ-ส่งต่อ)';
  if (pos === 'Service Worker') return 'พนักงานบริการ';
  if (pos === 'RN (Daily Wage)' || pos === 'Daily Wage' || pos === 'จ้างรายวัน') {
    return 'พยาบาล(จ้างรายวัน)';
  }
  if (pos === 'PN (Daily Wage)') return 'ผู้ช่วยพยาบาล(จ้างรายวัน)';
  if (pos === 'NA (Daily Wage)') return 'ผู้ช่วยคนไข้(จ้างรายวัน)';
  if (pos === 'Clerk (Daily Wage)') return 'ผู้ปฏิบัติงานทั่วไป(จ้างรายวัน)';
  if (pos === 'Service Worker (Daily Wage)') return 'พนักงานบริการ(จ้างรายวัน)';
  if (isDailyWagePosition(pos)) return POSITION_LABELS[normalizeStaffPosition(pos)];
  return pos;
};

export const POSITION_SORT_ORDER: Record<StaffPosition, number> = {
  HN: 1,
  RN: 2,
  PN: 3,
  NA: 4,
  PCA: 4,
  Clerk: 5,
  'Clerk (Referral)': 6,
  'Service Worker': 7,
  'RN (Daily Wage)': 8,
  'PN (Daily Wage)': 9,
  'NA (Daily Wage)': 10,
  'Clerk (Daily Wage)': 11,
  'Service Worker (Daily Wage)': 12,
};

export const compareStaffByPositionAndStartDate = (
  a: Pick<StaffMember, 'position' | 'startDate' | 'name'> & { status?: StaffStatus },
  b: Pick<StaffMember, 'position' | 'startDate' | 'name'> & { status?: StaffStatus }
): number => {
  const statusRank = (s?: StaffStatus) => (s === 'Resigned' || s === 'Retired' ? 1 : 0);
  const statDiff = statusRank(a.status) - statusRank(b.status);
  if (statDiff !== 0) return statDiff;

  const rankA = POSITION_SORT_ORDER[a.position] ?? 99;
  const rankB = POSITION_SORT_ORDER[b.position] ?? 99;
  if (rankA !== rankB) return rankA - rankB;

  const startA = (a.startDate || '').trim();
  const startB = (b.startDate || '').trim();
  if (startA && startB && startA !== startB) {
    return startA.localeCompare(startB);
  }
  if (startA && !startB) return -1;
  if (!startA && startB) return 1;

  return (a.name || '').localeCompare(b.name || '', 'th');
};

export const LEAVE_TYPES: LeaveType[] = [
  'ลาป่วย',
  'ลากิจ',
  'ลาพักผ่อน',
  'ลาคลอด',
  'ลาบวช',
  'ลาศึกษาต่อ',
  'ไปอบรม/ประชุม'
];

export const REGULAR_LEAVE_TYPES: LeaveType[] = [
  'ลาป่วย',
  'ลากิจ',
  'ลาพักผ่อน',
  'ลาคลอด',
  'ลาบวช',
  'ลาศึกษาต่อ'
];

export const WORKLOAD_SHIFTS: WorkShift[] = [
  'ในเวลา 08:00-16:00',
  'นอกเวลาเย็น 16:00-20:00',
  'นอกเวลาวันหยุด 08:00-12:00'
];

export const OT_SHIFTS: { value: WorkShift; label: string }[] = [
  { value: 'นอกเวลาเย็น 16:00-20:00', label: 'นอกเวลาเย็น 16:00-20:00' },
  { value: 'นอกเวลาวันหยุด 08:00-12:00', label: 'นอกเวลาวันหยุด 08:00-12:00' },
  { value: 'OT ในเวลาราชการ 08:00-16:00', label: 'OT ในเวลาราชการ 08:00-16:00 (มาปฏิบัติหน้าที่แทน)' }
];

export const SHIFTS: WorkShift[] = [
  'ในเวลา 08:00-16:00',
  'นอกเวลาเย็น 16:00-20:00',
  'นอกเวลาวันหยุด 08:00-12:00',
  'OT ในเวลาราชการ 08:00-16:00'
];

export const getEffectiveTotalPt = (
  w: Pick<DailyWorkload, 'totalPt' | 'adultPt' | 'childPt'>
): number => {
  const total = Number(w.totalPt) || 0;
  const adult = Number(w.adultPt) || 0;
  const child = Number(w.childPt) || 0;
  return Math.max(total, adult + child);
};

export type HalfDayPeriod = '' | 'ครึ่งวันเช้า' | 'ครึ่งวันบ่าย';

export const isTrainingLeaveType = (leaveType?: string): boolean =>
  (leaveType || '').trim() === 'ไปอบรม/ประชุม';

export function parseLeavePeriodFromNote(note?: string): HalfDayPeriod {
  const txt = (note || '').trim();
  if (!txt) return '';
  if (/ครึ่งวันเช้า/.test(txt)) return 'ครึ่งวันเช้า';
  if (/ครึ่งวันบ่าย/.test(txt)) return 'ครึ่งวันบ่าย';
  return '';
}

export function stripLeavePeriodFromNote(note?: string): string {
  return (note || '')
    .replace(/\[(ครึ่งวันเช้า|ครึ่งวันบ่าย)\]\s*/g, '')
    .replace(/\((ครึ่งวันเช้า|ครึ่งวันบ่าย)\)\s*/g, '')
    .trim();
}

export function formatLeaveNoteWithPeriod(note: string, days: number, periodLabel?: HalfDayPeriod): string {
  const cleaned = stripLeavePeriodFromNote(note);
  if (days === 0.5 && (periodLabel === 'ครึ่งวันเช้า' || periodLabel === 'ครึ่งวันบ่าย')) {
    return cleaned ? `[${periodLabel}] ${cleaned}` : `[${periodLabel}]`;
  }
  return cleaned;
}

export function parseOtWorkClinic(raw?: string): {
  clinic: string;
  amount: number;
  periodLabel: HalfDayPeriod;
  hours?: number;
} {
  let txt = (raw || '').replace(/\s+/g, ' ').trim();
  if (!txt) return { clinic: '', amount: 1, periodLabel: '' };

  let parsedHours: number | undefined;
  let explicitHalf = false;
  let periodLabel: HalfDayPeriod = '';

  for (let pass = 0; pass < 3; pass++) {
    const hrMatch = txt.match(/^(.*?)\s*\((\d+(?:\.\d+)?)\s*ชม\.?\)\s*$/);
    if (hrMatch) {
      const h = Number(hrMatch[2]);
      if (Number.isFinite(h) && h > 0) {
        parsedHours = h;
      }
      txt = hrMatch[1].trim();
      continue;
    }

    const halfPeriodMatch = txt.match(
      /^(.*?)\s*\(\s*(?:0\.5\s*(?:แรง|วัน)?\s*)?(ครึ่งวันเช้า|ครึ่งวันบ่าย|ครึ่งวัน|เช้า|บ่าย)\s*(?:0\.5\s*(?:แรง|วัน)?)?\s*\)\s*$/
    );
    if (halfPeriodMatch) {
      explicitHalf = true;
      const rawPeriod = halfPeriodMatch[2] || '';
      if (rawPeriod.includes('บ่าย')) periodLabel = 'ครึ่งวันบ่าย';
      else if (rawPeriod.includes('เช้า')) periodLabel = 'ครึ่งวันเช้า';
      txt = halfPeriodMatch[1].trim();
      continue;
    }

    const numHalfMatch = txt.match(/^(.*?)\s*\(\s*0\.5(?:\s*(?:แรง|วัน))?\s*\)\s*$/);
    if (numHalfMatch) {
      explicitHalf = true;
      txt = numHalfMatch[1].trim();
      continue;
    }
    break;
  }

  return {
    clinic: txt,
    amount: explicitHalf ? 0.5 : 1,
    periodLabel: explicitHalf ? periodLabel : '',
    ...(parsedHours !== undefined ? { hours: parsedHours } : {}),
  };
}

export function formatOtWorkClinicValue(
  clinic: string,
  amount: number = 1,
  periodLabel?: HalfDayPeriod
): string {
  const parsed = parseOtWorkClinic(clinic);
  const clean = parsed.clinic;
  if (!clean) return '';
  if (amount === 0.5 && (periodLabel === 'ครึ่งวันเช้า' || periodLabel === 'ครึ่งวันบ่าย')) {
    return `${clean} (0.5 ${periodLabel})`;
  }
  return clean;
}

export function formatOtWorkClinicForSheet(
  rawWorkClinic: string,
  hours?: number,
  shift?: WorkShift | string
): string {
  const parsed = parseOtWorkClinic(rawWorkClinic);
  const baseClinic = formatOtWorkClinicValue(parsed.clinic, parsed.amount, parsed.periodLabel);
  if (!baseClinic) return '';
  const fullDefaultHrs = getDefaultOtHoursForShift(shift);
  const defaultHrs =
    parsed.amount === 0.5 ? Math.round(fullDefaultHrs * 0.5 * 100) / 100 : fullDefaultHrs;
  const effectiveHrs =
    hours !== undefined && Number.isFinite(Number(hours)) && Number(hours) > 0
      ? Number(hours)
      : parsed.hours;
  const isLegacyFullInTimeOnHalf =
    parsed.amount === 0.5 &&
    (shift === 'ในเวลา 08:00-16:00' || shift === 'OT ในเวลาราชการ 08:00-16:00') &&
    effectiveHrs !== undefined &&
    Math.abs(effectiveHrs - fullDefaultHrs) < 0.001;
  if (
    effectiveHrs !== undefined &&
    !isLegacyFullInTimeOnHalf &&
    Math.abs(effectiveHrs - defaultHrs) > 0.001
  ) {
    return `${baseClinic} (${effectiveHrs} ชม.)`;
  }
  return baseClinic;
}

export function getEffectiveOtHours(
  ot: Pick<OTAttendance, 'hours' | 'shift' | 'workClinic'>,
  stdHr: number = 7
): number {
  const parsed = parseOtWorkClinic(ot.workClinic);
  const fullDefault = getDefaultOtHoursForShift(ot.shift, stdHr);
  const expectedDefault =
    parsed.amount === 0.5 ? Math.round(fullDefault * 0.5 * 100) / 100 : fullDefault;
  const isInTimeShift =
    ot.shift === 'ในเวลา 08:00-16:00' || ot.shift === 'OT ในเวลาราชการ 08:00-16:00';

  const explicit = Number(ot.hours);
  if (Number.isFinite(explicit) && explicit > 0) {
    // Legacy fix: previously 0.5-force in-time help records defaulted to full stdHr (7h)
    if (
      parsed.amount === 0.5 &&
      isInTimeShift &&
      Math.abs(explicit - fullDefault) < 0.001
    ) {
      return expectedDefault;
    }
    return explicit;
  }
  if (parsed.hours !== undefined && parsed.hours > 0) {
    if (
      parsed.amount === 0.5 &&
      isInTimeShift &&
      Math.abs(parsed.hours - fullDefault) < 0.001
    ) {
      return expectedDefault;
    }
    return parsed.hours;
  }
  return expectedDefault;
}

export interface WorkloadLeavePayload {
  staffName: string;
  leaveType: LeaveType;
  days?: number;
  periodLabel?: HalfDayPeriod;
  note: string;
}

export interface WorkloadCrossCoveragePayload {
  direction?: 'outgoing' | 'incoming';
  staffName: string;
  position?: StaffPosition;
  homeClinic?: string;
  targetClinic: string;
  amount?: number;
  periodLabel?: HalfDayPeriod;
  isExternal?: boolean;
  affiliation?: string;
  shift?: WorkShift;
}

export interface WorkloadTrainingPayload {
  staffName: string;
  days?: number;
  periodLabel?: HalfDayPeriod;
  topic: string;
  note: string;
}

export function isOtDuplicateConflict(
  existing: Pick<OTAttendance, 'id' | 'date' | 'shift' | 'staffName' | 'workClinic'>,
  candidate: Pick<OTAttendance, 'date' | 'shift' | 'staffName' | 'workClinic'>,
  excludeId?: string
): boolean {
  if (excludeId && existing.id === excludeId) return false;
  const exName = (existing.staffName || '').trim().replace(/\s+/g, ' ');
  const caName = (candidate.staffName || '').trim().replace(/\s+/g, ' ');
  if (!exName || !caName || exName !== caName) return false;
  if ((existing.date || '').trim() !== (candidate.date || '').trim()) return false;
  if ((existing.shift || '').trim() !== (candidate.shift || '').trim()) return false;
  const exParsed = parseOtWorkClinic(existing.workClinic);
  const caParsed = parseOtWorkClinic(candidate.workClinic);
  if (exParsed.amount >= 1 || caParsed.amount >= 1) return true;
  if (!exParsed.periodLabel || !caParsed.periodLabel) return true;
  return exParsed.periodLabel === caParsed.periodLabel;
}

const EN_MONTH_PREFIX_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function formatNormalizedYmd(year: number, month: number, day: number): string {
  let y = year;
  if (y >= 2400) y -= 543;
  if (!Number.isFinite(y) || y < 1900 || y > 2200) return '';
  if (!Number.isFinite(month) || month < 1 || month > 12) return '';
  if (!Number.isFinite(day) || day < 1 || day > 31) return '';
  return `${String(y).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function normalizeWorkloadDateStr(raw?: string | null): string {
  const s = String(raw || '').trim();
  if (!s) return '';

  // ISO timestamp with explicit UTC/timezone offset -> shift to Asia/Bangkok (UTC+7) so 17:00Z becomes next ICT day
  if (/^\d{4}-\d{1,2}-\d{1,2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
    const ms = Date.parse(s);
    if (!Number.isNaN(ms)) {
      const bkk = new Date(ms + 7 * 3600 * 1000);
      const ymd = formatNormalizedYmd(
        bkk.getUTCFullYear(),
        bkk.getUTCMonth() + 1,
        bkk.getUTCDate()
      );
      if (ymd) return ymd;
    }
  }

  const iso = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:$|[\sT])/);
  if (iso) {
    const ymd = formatNormalizedYmd(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    if (ymd) return ymd;
  }

  const slash = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:$|\s)/);
  if (slash) {
    const d = Number(slash[1]);
    const m = Number(slash[2]);
    let yr = Number(slash[3]);
    if (yr < 100) yr += yr >= 55 ? 2500 - 543 : 2000;
    const ymd = formatNormalizedYmd(yr, m, d);
    if (ymd) return ymd;
  }

  // Google Visualization Date(yyyy,m,d,...) where m is 0-indexed
  const gviz = s.match(/^Date\(\s*(\d{4})\s*,\s*(\d{1,2})\s*,\s*(\d{1,2})(?:\s*,|\s*\))/i);
  if (gviz) {
    const ymd = formatNormalizedYmd(Number(gviz[1]), Number(gviz[2]) + 1, Number(gviz[3]));
    if (ymd) return ymd;
  }

  // Legacy JS Date.toString() e.g. "Fri Nov 13 2026 00:00:00 GMT+0700 (เวลาอินโดจีน)" or "Nov 13, 2026"
  const enMdy = s.match(
    /^(?:[A-Za-z]{3,9},?\s+)?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s.-]+(\d{1,2}),?[\s-]+(\d{4})(?:\s|$)/i
  );
  if (enMdy) {
    const m = EN_MONTH_PREFIX_MAP[enMdy[1].toLowerCase()];
    const ymd = formatNormalizedYmd(Number(enMdy[3]), m, Number(enMdy[2]));
    if (ymd) return ymd;
  }

  // "13 Nov 2026" or "13-Nov-2026"
  const enDmy = s.match(
    /^(\d{1,2})[\s-]+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s,-]+(\d{4})(?:\s|$)/i
  );
  if (enDmy) {
    const m = EN_MONTH_PREFIX_MAP[enDmy[2].toLowerCase()];
    const ymd = formatNormalizedYmd(Number(enDmy[3]), m, Number(enDmy[1]));
    if (ymd) return ymd;
  }

  return s;
}

export function normalizeWorkloadShiftStr(raw?: string | null): string {
  return String(raw || '').trim().replace(/\s+/g, ' ');
}

export function normalizeStaffNameKey(name?: string | null): string {
  return String(name || '').trim().replace(/\s+/g, ' ');
}

export function normalizeLeaveDateStr(raw?: string | null): string {
  return normalizeWorkloadDateStr(raw);
}

export function normalizeLeaveRange(
  startRaw?: string | null,
  endRaw?: string | null
): { start: string; end: string } {
  const s = normalizeLeaveDateStr(startRaw);
  const e = normalizeLeaveDateStr(endRaw || startRaw) || s;
  if (!s) return { start: '', end: '' };
  return s <= e ? { start: s, end: e } : { start: e, end: s };
}

export function isLeaveDuplicateConflict(
  existing: Pick<LeaveRecord, 'id' | 'staffName' | 'leaveType' | 'startDate' | 'endDate' | 'days' | 'note'>,
  candidate: Pick<LeaveRecord, 'staffName' | 'leaveType' | 'startDate' | 'endDate' | 'days' | 'note'>,
  excludeId?: string
): boolean {
  if (excludeId && existing.id === excludeId) return false;
  const exName = normalizeStaffNameKey(existing.staffName);
  const caName = normalizeStaffNameKey(candidate.staffName);
  if (!exName || !caName || exName !== caName) return false;

  const exRange = normalizeLeaveRange(existing.startDate, existing.endDate);
  const caRange = normalizeLeaveRange(candidate.startDate, candidate.endDate);
  if (!exRange.start || !caRange.start) return false;
  if (!(exRange.start <= caRange.end && exRange.end >= caRange.start)) return false;

  const exIsTrain = isTrainingLeaveType(existing.leaveType);
  const caIsTrain = isTrainingLeaveType(candidate.leaveType);
  // Same category (two regular leaves or two trainings) for the same person on overlapping dates is always duplicate/conflict
  if (exIsTrain === caIsTrain) return true;

  // Regular leave vs Training on overlapping dates: only allow if BOTH are single-day 0.5 with distinct explicit periods (เช้า vs บ่าย)
  const exDays = Number(existing.days) || 1;
  const caDays = Number(candidate.days) || 1;
  const exPeriod = parseLeavePeriodFromNote(existing.note);
  const caPeriod = parseLeavePeriodFromNote(candidate.note);
  if (
    exRange.start === exRange.end &&
    caRange.start === caRange.end &&
    exDays === 0.5 &&
    caDays === 0.5 &&
    exPeriod &&
    caPeriod &&
    exPeriod !== caPeriod
  ) {
    return false;
  }
  return true;
}

export function scoreLeaveRecordQuality(l: Partial<LeaveRecord>): number {
  let score = 0;
  if (l.lastEditedAt) score += 2000;
  if (l.lastEditReason) score += 200;
  const cleanNote = stripLeavePeriodFromNote(l.note);
  if (cleanNote) {
    const isAutoNote =
      /^บันทึกอัตโนมัติจากห้องตรวจ/.test(cleanNote) ||
      /^ไปอบรม\/ประชุม\s*\(บันทึกจาก/.test(cleanNote);
    score += isAutoNote ? 10 : 300;
  }
  const id = String(l.id || '').trim();
  if (id && !/^(LV-AUTO-|TRN-AUTO-|LV-GS-|LV-CHK-)/.test(id)) {
    score += 50;
  } else if (/^(LV-AUTO-|TRN-AUTO-)/.test(id)) {
    score += 20;
  }
  const days = Number(l.days) || 0;
  score += Math.min(30, days);
  if (String(l.clinic || '').trim()) score += 5;
  return score;
}

export function deduplicateLeaves(items: LeaveRecord[]): LeaveRecord[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const seenIds = new Set<string>();
  const keptByStaff = new Map<string, number[]>();
  const result: LeaveRecord[] = [];

  for (const rawItem of items) {
    if (!rawItem) continue;
    const staffName = normalizeStaffNameKey(rawItem.staffName);
    const { start, end } = normalizeLeaveRange(rawItem.startDate, rawItem.endDate);
    if (!staffName || !start) continue;

    const item: LeaveRecord = {
      ...rawItem,
      staffName,
      startDate: start,
      endDate: end,
      position: normalizeStaffPosition(rawItem.position),
      clinic: String(rawItem.clinic || '').trim(),
      leaveType: String(rawItem.leaveType || 'ลาป่วย').trim() as LeaveType,
      days: Number(rawItem.days) > 0 ? Number(rawItem.days) : 1,
      note: String(rawItem.note || '').trim(),
    };

    const cleanId = String(item.id || '').trim();
    if (cleanId && seenIds.has(cleanId)) continue;

    const indices = keptByStaff.get(staffName) || [];
    const conflictIdx = indices.find((idx) => isLeaveDuplicateConflict(result[idx], item));

    if (conflictIdx !== undefined) {
      const existing = result[conflictIdx];
      const itemScore = scoreLeaveRecordQuality(item);
      const exScore = scoreLeaveRecordQuality(existing);
      const itemEdited = String(item.lastEditedAt || '');
      const exEdited = String(existing.lastEditedAt || '');
      const shouldReplace =
        itemScore > exScore ||
        (itemScore === exScore && itemEdited > exEdited);
      if (shouldReplace) {
        result[conflictIdx] = item;
      }
      if (cleanId) seenIds.add(cleanId);
      continue;
    }

    if (cleanId) seenIds.add(cleanId);
    const newIdx = result.length;
    result.push(item);
    indices.push(newIdx);
    keptByStaff.set(staffName, indices);
  }

  return result;
}

export function isLeaveReasonRequired(leaveType?: string | null): boolean {
  const lt = String(leaveType || '').trim();
  if (!lt || lt === 'ลาพักผ่อน') return false;
  return lt.includes('ลากิจ') || lt.includes('ลาป่วย');
}

export function extractCleanLeaveReason(note?: string | null): string {
  const clean = stripLeavePeriodFromNote(note || '');
  if (!clean) return '';
  if (/^บันทึกอัตโนมัติจากห้องตรวจ/.test(clean)) return '';
  return clean;
}

export function hasValidLeaveReason(leaveType?: string | null, note?: string | null): boolean {
  if (!isLeaveReasonRequired(leaveType)) return true;
  return extractCleanLeaveReason(note).length > 0;
}

export function normalizeWorkloadUnitName(
  clinic?: string | null,
  premiumSubClinics: readonly string[] = DEFAULT_PREMIUM_SUB_CLINICS
): string {
  const trimmed = String(clinic || '').trim();
  if (!trimmed) return '';
  if (
    isPremiumGroupName(trimmed) ||
    isPremiumPoolClinicName(trimmed) ||
    /-Premium$/i.test(trimmed) ||
    premiumSubClinics.includes(trimmed)
  ) {
    return PREMIUM_CLINIC_GROUP;
  }
  return trimmed;
}

export function isStaffActiveOnDate(
  staff: Pick<StaffMember, 'status' | 'startDate' | 'endDate'>,
  dateYmd: string
): boolean {
  const normDate = normalizeWorkloadDateStr(dateYmd) || String(dateYmd || '').trim();
  if (!normDate) return staff.status === 'Active';
  const start = staff.startDate ? normalizeWorkloadDateStr(staff.startDate) : '';
  const end = staff.endDate ? normalizeWorkloadDateStr(staff.endDate) : '';
  if (start && normDate < start) return false;
  if (staff.status !== 'Active') {
    // Allow historical dates strictly before the recorded resignation/retirement endDate
    if (!end || normDate >= end) return false;
    return true;
  }
  if (end && normDate > end) return false;
  return true;
}

/**
 * Resolves which OPD department/clinic a staff member actually belonged to
 * on a specific working date (`dateYmd`), taking recorded StaffTransferRecord
 * history into account so backdated workload entry and Unit Cost reports
 * always assign staff to their true unit as of that date.
 */
export function getStaffHomeClinicOnDate(
  staff: Pick<StaffMember, 'staffId' | 'name' | 'homeClinic' | 'employeeCode'>,
  dateYmd: string,
  transfers?: ReadonlyArray<StaffTransferRecord> | null
): string {
  const fallback = (staff.homeClinic || '').trim();
  const normDate = normalizeWorkloadDateStr(dateYmd) || String(dateYmd || '').trim();
  if (!normDate || !transfers || transfers.length === 0) return fallback;

  const staffNameKey = normalizeStaffNameKey(staff.name);
  const staffCode = (staff.employeeCode || '').trim();
  const staffId = (staff.staffId || '').trim();

  const relevant = transfers
    .filter((tr) => {
      if (staffId && tr.staffId && tr.staffId === staffId) return true;
      if (staffCode && tr.employeeCode && tr.employeeCode === staffCode) return true;
      if (staffNameKey && tr.staffName && normalizeStaffNameKey(tr.staffName) === staffNameKey) {
        return true;
      }
      return false;
    })
    .map((tr) => ({
      ...tr,
      effDate: normalizeWorkloadDateStr(tr.effectiveDate) || String(tr.effectiveDate || '').trim(),
    }))
    .filter((tr) => Boolean(tr.effDate))
    .sort((a, b) => a.effDate.localeCompare(b.effDate) || a.createdAt.localeCompare(b.createdAt));

  if (relevant.length === 0) return fallback;

  // Earliest transfer strictly AFTER normDate tells us which clinic they were in right before moving
  const firstFuture = relevant.find((tr) => tr.effDate > normDate);
  if (firstFuture && firstFuture.fromClinic) {
    return firstFuture.fromClinic.trim();
  }

  // Otherwise all recorded transfers took effect on or before normDate
  const last = relevant[relevant.length - 1];
  if (last.transferType === 'INTERNAL_OPD' && last.toClinic) {
    return last.toClinic.trim();
  }
  if (last.transferType === 'EXTERNAL_UNIT' && last.fromClinic) {
    return last.fromClinic.trim();
  }
  return fallback;
}

export function collectAffectedDatesForLeaveRanges(
  workloads: ReadonlyArray<Pick<DailyWorkload, 'date'>>,
  ranges: ReadonlyArray<{ startDate?: string | null; endDate?: string | null }>
): string[] {
  const normRanges = ranges
    .map((r) => normalizeLeaveRange(r.startDate, r.endDate))
    .filter((r) => Boolean(r.start));
  if (normRanges.length === 0) return [];

  const matched = new Set<string>();
  for (const w of workloads) {
    const wd = normalizeWorkloadDateStr(w.date);
    if (!wd || matched.has(wd)) continue;
    for (const r of normRanges) {
      if (wd >= r.start && wd <= r.end) {
        matched.add(wd);
        break;
      }
    }
  }
  return Array.from(matched);
}

export interface ExpectedInTimeStaffingResult {
  hasManagedBaseline: boolean;
  baselineCount: number;
  incomingCount: number;
  hn: number;
  rn: number;
  pn: number;
  na: number;
  clerk: number;
  serviceWorker: number;
}

type TrackedBucketPos = 'RN' | 'PN' | 'NA' | 'Clerk' | 'Service Worker';

function createEmptyBucketCounts(): Record<TrackedBucketPos, number> {
  return { RN: 0, PN: 0, NA: 0, Clerk: 0, 'Service Worker': 0 };
}

function toTrackedBucketPos(pos?: string | null): TrackedBucketPos | null {
  const role = getWorkloadRolePosition(pos ?? undefined);
  if (
    role === 'RN' ||
    role === 'PN' ||
    role === 'NA' ||
    role === 'Clerk' ||
    role === 'Service Worker'
  ) {
    return role;
  }
  return null;
}

function computeExpectedInTimeStaffingInternal(params: {
  normDate: string;
  targetUnit: string;
  staffList: ReadonlyArray<StaffMember>;
  staffUnitMap: Map<string, string>;
  staffPosMap: Map<string, StaffPosition>;
  uniqueLeaves: ReadonlyArray<LeaveRecord>;
  dayOtRecords: ReadonlyArray<OTAttendance>;
  offDutyStaff: ReadonlyArray<OffDutyStaffEntry>;
  premiumSubClinics: readonly string[];
  staffTransfers?: ReadonlyArray<StaffTransferRecord>;
}): ExpectedInTimeStaffingResult {
  const {
    normDate,
    targetUnit,
    staffList,
    staffUnitMap,
    staffPosMap,
    uniqueLeaves,
    dayOtRecords,
    offDutyStaff,
    premiumSubClinics,
    staffTransfers,
  } = params;

  const fullCounts = createEmptyBucketCounts();
  const absentCounts = createEmptyBucketCounts();
  const incomingCounts = createEmptyBucketCounts();
  const activeOnDateNameSet = new Set<string>();
  let baselineCount = 0;

  for (const s of staffList) {
    if (!s.name) continue;
    if (!isStaffActiveOnDate(s, normDate)) continue;
    const clinicOnDate = getStaffHomeClinicOnDate(s, normDate, staffTransfers);
    if (normalizeWorkloadUnitName(clinicOnDate, premiumSubClinics) !== targetUnit) continue;
    const role = getWorkloadRolePosition(s.position);
    if (role === 'HN') continue;
    const bucket = toTrackedBucketPos(role);
    if (!bucket) continue;
    baselineCount += 1;
    fullCounts[bucket] += 1;
    const cleanName = normalizeStaffNameKey(s.name);
    if (cleanName) activeOnDateNameSet.add(cleanName);
  }

  const absentTrackKeys = new Set<string>();
  const incomingTrackKeys = new Set<string>();
  let incomingCount = 0;

  // 1. Leaves & Trainings overlapping normDate for this unit
  for (const l of uniqueLeaves) {
    const name = normalizeStaffNameKey(l.staffName);
    if (!name) continue;
    const { start: sDate, end: eDate } = normalizeLeaveRange(l.startDate, l.endDate);
    if (!sDate || normDate < sDate || normDate > eDate) continue;
    const unit =
      staffUnitMap.get(name) ||
      normalizeWorkloadUnitName(l.clinic, premiumSubClinics);
    if (unit !== targetUnit) continue;
    if (staffList.length > 0 && staffPosMap.has(name) && !activeOnDateNameSet.has(name)) continue;

    const resolvedRole = staffPosMap.get(name) || getWorkloadRolePosition(l.position);
    const bucket = toTrackedBucketPos(resolvedRole);
    if (!bucket) continue;

    const isSingleDayHalf = sDate === eDate && Number(l.days) === 0.5;
    const amt = isSingleDayHalf ? 0.5 : 1;
    const pLabel = isSingleDayHalf ? parseLeavePeriodFromNote(l.note) : '';
    const tKey = `${isTrainingLeaveType(l.leaveType) ? 'TRN' : 'LV'}|${name}|${pLabel || 'FULL'}`;
    if (absentTrackKeys.has(tKey)) continue;
    absentTrackKeys.add(tKey);
    absentCounts[bucket] += amt;
  }

  // 2. Per-person Daily Wage Off-Duty stored inside this DailyWorkload
  for (const entry of offDutyStaff) {
    const name = normalizeStaffNameKey(entry?.staffName);
    if (!name) continue;
    if (staffList.length > 0 && staffPosMap.has(name) && !activeOnDateNameSet.has(name)) continue;
    const resolvedRole = staffPosMap.get(name) || getWorkloadRolePosition(entry.position);
    const bucket = toTrackedBucketPos(resolvedRole);
    if (!bucket) continue;
    const amt = entry.amount === 0.5 ? 0.5 : 1;
    const pLabel = amt === 0.5 ? (entry.periodLabel || 'ครึ่งวันเช้า') : '';
    const tKey = `OFFS|${name}|${pLabel || 'FULL'}`;
    if (absentTrackKeys.has(tKey)) continue;
    absentTrackKeys.add(tKey);
    absentCounts[bucket] += amt;
  }

  // 3. Daytime Cross-Cover & OT in work hours on normDate
  for (const o of dayOtRecords) {
    const cleanOtName = normalizeStaffNameKey(o.staffName);
    if (!cleanOtName) continue;
    const shiftNorm = normalizeWorkloadShiftStr(o.shift);
    if (shiftNorm !== 'ในเวลา 08:00-16:00' && shiftNorm !== 'OT ในเวลาราชการ 08:00-16:00') {
      continue;
    }
    const resolvedRole = staffPosMap.get(cleanOtName) || getWorkloadRolePosition(o.position);
    const bucket = toTrackedBucketPos(resolvedRole);
    if (!bucket) continue;

    const parsedWork = parseOtWorkClinic(o.workClinic);
    const hUnit = normalizeWorkloadUnitName(
      o.homeClinic || staffUnitMap.get(cleanOtName) || '',
      premiumSubClinics
    );
    const wUnit = normalizeWorkloadUnitName(parsedWork.clinic, premiumSubClinics);
    const isExtOt = isExternalOpdOtRecord(o, staffList, undefined, premiumSubClinics);
    const effHours = Number(o.hours || parsedWork.hours || 0);
    const amt = parsedWork.amount === 0.5 || (effHours > 0 && effHours <= 4) ? 0.5 : 1;
    const periodKey = parsedWork.periodLabel || (amt === 0.5 ? 'HALF' : 'FULL');

    if (!isExtOt && hUnit === targetUnit && wUnit !== targetUnit && wUnit) {
      if (!(staffList.length > 0 && staffPosMap.has(cleanOtName) && !activeOnDateNameSet.has(cleanOtName))) {
        const outKey = `OUT|${cleanOtName}|${wUnit}|${periodKey}`;
        if (!absentTrackKeys.has(outKey)) {
          absentTrackKeys.add(outKey);
          absentCounts[bucket] += amt;
        }
      }
    }

    if (
      wUnit === targetUnit &&
      (hUnit !== targetUnit ||
        isExtOt ||
        shiftNorm === 'OT ในเวลาราชการ 08:00-16:00')
    ) {
      const inKey = `IN|${cleanOtName}|${periodKey}`;
      if (!incomingTrackKeys.has(inKey)) {
        incomingTrackKeys.add(inKey);
        incomingCounts[bucket] += amt;
        incomingCount += 1;
      }
    }
  }

  const calcExpected = (bucket: TrackedBucketPos): number =>
    Math.max(0, Number((fullCounts[bucket] - absentCounts[bucket] + incomingCounts[bucket]).toFixed(1)));

  return {
    hasManagedBaseline: baselineCount > 0 || incomingCount > 0,
    baselineCount,
    incomingCount,
    hn: 0,
    rn: calcExpected('RN'),
    pn: calcExpected('PN'),
    na: calcExpected('NA'),
    clerk: calcExpected('Clerk'),
    serviceWorker: calcExpected('Service Worker'),
  };
}

export function computeExpectedInTimeStaffing(params: {
  date: string;
  clinic: string;
  staffList: ReadonlyArray<StaffMember>;
  leaves: ReadonlyArray<LeaveRecord>;
  otRecords: ReadonlyArray<OTAttendance>;
  offDutyStaff?: ReadonlyArray<OffDutyStaffEntry>;
  premiumSubClinics?: readonly string[];
  staffTransfers?: ReadonlyArray<StaffTransferRecord>;
}): ExpectedInTimeStaffingResult {
  const premiumSubClinics = params.premiumSubClinics || DEFAULT_PREMIUM_SUB_CLINICS;
  const normDate = normalizeWorkloadDateStr(params.date) || String(params.date || '').trim();
  const targetUnit = normalizeWorkloadUnitName(params.clinic, premiumSubClinics);
  const staffUnitMap = new Map<string, string>();
  const staffPosMap = new Map<string, StaffPosition>();
  for (const s of params.staffList) {
    if (!s.name) continue;
    const cleanName = normalizeStaffNameKey(s.name);
    if (!cleanName) continue;
    const clinicOnDate = getStaffHomeClinicOnDate(s, normDate, params.staffTransfers);
    staffUnitMap.set(cleanName, normalizeWorkloadUnitName(clinicOnDate, premiumSubClinics));
    staffPosMap.set(cleanName, getWorkloadRolePosition(s.position));
  }
  const uniqueLeaves = deduplicateLeaves([...params.leaves]);
  const dayOtRecords = params.otRecords.filter(
    (o) => normalizeWorkloadDateStr(o.date) === normDate
  );

  return computeExpectedInTimeStaffingInternal({
    normDate,
    targetUnit,
    staffList: params.staffList,
    staffUnitMap,
    staffPosMap,
    uniqueLeaves,
    dayOtRecords,
    offDutyStaff: params.offDutyStaff || [],
    premiumSubClinics,
    staffTransfers: params.staffTransfers,
  });
}

export function recalculateWorkloadsForRoster(params: {
  workloads: ReadonlyArray<DailyWorkload>;
  staffList: ReadonlyArray<StaffMember>;
  leaves: ReadonlyArray<LeaveRecord>;
  otRecords: ReadonlyArray<OTAttendance>;
  premiumSubClinics?: readonly string[];
  staffTransfers?: ReadonlyArray<StaffTransferRecord>;
  targetDates?: ReadonlySet<string> | ReadonlyArray<string>;
}): {
  workloads: DailyWorkload[];
  updatedWorkloads: DailyWorkload[];
  changedCount: number;
  affectedDates: string[];
} {
  const premiumSubClinics = params.premiumSubClinics || DEFAULT_PREMIUM_SUB_CLINICS;
  let filterDateSet: Set<string> | null = null;
  if (params.targetDates) {
    filterDateSet = new Set<string>();
    params.targetDates.forEach((d) => {
      const norm = normalizeWorkloadDateStr(d);
      if (norm) filterDateSet!.add(norm);
    });
    if (filterDateSet.size === 0) {
      return {
        workloads: [...params.workloads],
        updatedWorkloads: [],
        changedCount: 0,
        affectedDates: [],
      };
    }
  }

  const staffPosMap = new Map<string, StaffPosition>();
  for (const s of params.staffList) {
    if (!s.name) continue;
    const cleanName = normalizeStaffNameKey(s.name);
    if (!cleanName) continue;
    staffPosMap.set(cleanName, getWorkloadRolePosition(s.position));
  }
  const staffUnitMapByDate = new Map<string, Map<string, string>>();
  const getStaffUnitMapForDate = (wDate: string): Map<string, string> => {
    const cached = staffUnitMapByDate.get(wDate);
    if (cached) return cached;
    const map = new Map<string, string>();
    for (const s of params.staffList) {
      if (!s.name) continue;
      const cleanName = normalizeStaffNameKey(s.name);
      if (!cleanName) continue;
      const clinicOnDate = getStaffHomeClinicOnDate(s, wDate, params.staffTransfers);
      map.set(cleanName, normalizeWorkloadUnitName(clinicOnDate, premiumSubClinics));
    }
    staffUnitMapByDate.set(wDate, map);
    return map;
  };

  const uniqueLeaves = deduplicateLeaves([...params.leaves]);
  const otByDate = new Map<string, OTAttendance[]>();
  for (const o of params.otRecords) {
    const od = normalizeWorkloadDateStr(o.date);
    if (!od) continue;
    const shiftNorm = normalizeWorkloadShiftStr(o.shift);
    if (shiftNorm !== 'ในเวลา 08:00-16:00' && shiftNorm !== 'OT ในเวลาราชการ 08:00-16:00') {
      continue;
    }
    const bucket = otByDate.get(od);
    if (bucket) bucket.push(o);
    else otByDate.set(od, [o]);
  }

  const updatedWorkloads: DailyWorkload[] = [];
  const affectedDateSet = new Set<string>();
  const resultWorkloads: DailyWorkload[] = params.workloads.map((w) => {
    const wDate = normalizeWorkloadDateStr(w.date);
    if (!wDate) return w;
    if (filterDateSet && !filterDateSet.has(wDate)) return w;
    if (normalizeWorkloadShiftStr(w.shift) !== 'ในเวลา 08:00-16:00') return w;
    if (w.recordType === 'PREMIUM_SUB' || isOffDutyWorkload(w)) return w;

    const targetUnit = normalizeWorkloadUnitName(w.clinic, premiumSubClinics);
    if (!targetUnit) return w;

    const expected = computeExpectedInTimeStaffingInternal({
      normDate: wDate,
      targetUnit,
      staffList: params.staffList,
      staffUnitMap: getStaffUnitMapForDate(wDate),
      staffPosMap,
      uniqueLeaves,
      dayOtRecords: otByDate.get(wDate) || [],
      offDutyStaff: getWorkloadOffDutyStaff(w),
      premiumSubClinics,
      staffTransfers: params.staffTransfers,
    });

    if (!expected.hasManagedBaseline) return w;

    const curHn = Number(w.hn || 0);
    const curRn = Number(w.rn || 0);
    const curPn = Number(w.pn || 0);
    const curNa = Number(w.na ?? w.pca ?? 0);
    const curClerk = Number(w.clerk || 0);
    const curSw = Number(w.serviceWorker || 0);

    const changed =
      Math.abs(curHn - expected.hn) > 0.001 ||
      Math.abs(curRn - expected.rn) > 0.001 ||
      Math.abs(curPn - expected.pn) > 0.001 ||
      Math.abs(curNa - expected.na) > 0.001 ||
      Math.abs(curClerk - expected.clerk) > 0.001 ||
      Math.abs(curSw - expected.serviceWorker) > 0.001;

    if (!changed) return w;

    const nextW: DailyWorkload = {
      ...w,
      hn: expected.hn,
      rn: expected.rn,
      pn: expected.pn,
      na: expected.na,
      pca: expected.na,
      clerk: expected.clerk,
      serviceWorker: expected.serviceWorker,
    };
    updatedWorkloads.push(nextW);
    affectedDateSet.add(wDate);
    return nextW;
  });

  return {
    workloads: resultWorkloads,
    updatedWorkloads,
    changedCount: updatedWorkloads.length,
    affectedDates: Array.from(affectedDateSet),
  };
}

export function buildKnownOpdUnitSet(
  knownOpdClinics?: ReadonlyArray<string>,
  premiumSubClinics: readonly string[] = DEFAULT_PREMIUM_SUB_CLINICS
): Set<string> {
  const baseList =
    knownOpdClinics && knownOpdClinics.length > 0
      ? knownOpdClinics
      : [
          ...IN_TIME_CLINICS,
          ...OUT_TIME_CLINICS,
          ...premiumSubClinics,
          PREMIUM_CLINIC_GROUP,
          LEGACY_PREMIUM_CLINIC_GROUP,
          REFERRAL_CLINIC_NAME,
        ];
  const out = new Set<string>();
  for (const c of baseList) {
    const norm = normalizeWorkloadUnitName(c, premiumSubClinics);
    if (norm) out.add(norm);
    const trimmed = String(c || '').trim();
    if (trimmed) out.add(trimmed);
  }
  out.add(PREMIUM_CLINIC_GROUP);
  out.add(LEGACY_PREMIUM_CLINIC_GROUP);
  out.add(REFERRAL_CLINIC_NAME);
  out.add('หัวหน้าหน่วย OPD');
  return out;
}

export function isExternalOpdOtRecord(
  ot: Pick<OTAttendance, 'staffName' | 'homeClinic' | 'isExternal' | 'affiliation'>,
  staffList?: ReadonlyArray<StaffMember>,
  knownOpdClinics?: ReadonlyArray<string>,
  premiumSubClinics: readonly string[] = DEFAULT_PREMIUM_SUB_CLINICS
): boolean {
  if (ot.isExternal) return true;
  const rawHome = String(ot.homeClinic || '').trim();
  const rawAff = String(ot.affiliation || '').trim();
  const extRegex = /^(?:ภายนอก|external|นอก\s*opd|เฉพาะกิจ)/i;
  if (extRegex.test(rawHome) || rawHome.toLowerCase().includes('external')) return true;
  if (extRegex.test(rawAff) || rawAff.toLowerCase().includes('external')) return true;

  const knownOpdSet = buildKnownOpdUnitSet(knownOpdClinics, premiumSubClinics);
  if (rawAff) {
    const affUnit = normalizeWorkloadUnitName(rawAff, premiumSubClinics);
    if (!affUnit || !knownOpdSet.has(affUnit)) return true;
  }

  const cleanName = normalizeStaffNameKey(ot.staffName);
  const matchedStaff =
    cleanName && staffList
      ? staffList.find((s) => normalizeStaffNameKey(s.name) === cleanName)
      : undefined;

  if (matchedStaff) {
    const staffUnit = normalizeWorkloadUnitName(matchedStaff.homeClinic, premiumSubClinics);
    if (staffUnit && !knownOpdSet.has(staffUnit)) return true;
    return false;
  }

  const homeUnit = normalizeWorkloadUnitName(rawHome, premiumSubClinics);
  if (rawHome && (!homeUnit || !knownOpdSet.has(homeUnit))) {
    return true;
  }
  if (!rawHome && staffList && staffList.length > 0) {
    return true;
  }
  return false;
}

export interface OutTimeOtHeadcountResult {
  rn: number;
  pn: number;
  na: number;
  clerk: number;
  serviceWorker: number;
  totalUnits: number;
  totalPeople: number;
}

export function isAfterHoursWorkloadShift(shift?: string | null): boolean {
  const norm = normalizeWorkloadShiftStr(shift || '');
  return (
    norm === 'นอกเวลาเย็น 16:00-20:00' ||
    norm === 'นอกเวลาวันหยุด 08:00-12:00'
  );
}

/**
 * Deduplicates OT records by normalized staffName for a single (date, shift, unit) slot
 * so duplicate rows (e.g., 4h and 4.5h entries for the same person) are only counted once.
 */
export function computeOutTimeOtHeadcount(
  matchingOtRecords: ReadonlyArray<Pick<OTAttendance, 'staffName' | 'position' | 'workClinic'>>
): OutTimeOtHeadcountResult {
  const byPerson = new Map<string, { position: StaffPosition; amount: number }>();
  for (const o of matchingOtRecords) {
    const rawName = (o.staffName || '').trim();
    const key = normalizeStaffNameKey(rawName) || rawName.toLowerCase();
    const parsed = parseOtWorkClinic(o.workClinic);
    const amt = parsed.amount === 0.5 ? 0.5 : 1;
    const role = getWorkloadRolePosition(o.position);
    if (!key) continue;
    const existing = byPerson.get(key);
    if (!existing) {
      byPerson.set(key, { position: role, amount: amt });
    } else if (amt > existing.amount) {
      byPerson.set(key, { position: role, amount: amt });
    }
  }

  let rn = 0;
  let pn = 0;
  let na = 0;
  let clerk = 0;
  let serviceWorker = 0;
  let totalUnits = 0;

  byPerson.forEach(({ position, amount }) => {
    if (position === 'RN' || position === 'HN') rn += amount;
    else if (position === 'PN') pn += amount;
    else if (position === 'NA') na += amount;
    else if (position === 'Clerk') clerk += amount;
    else if (position === 'Service Worker') serviceWorker += amount;
    totalUnits += amount;
  });

  const round1 = (v: number) => Math.round(v * 10) / 10;
  return {
    rn: round1(rn),
    pn: round1(pn),
    na: round1(na),
    clerk: round1(clerk),
    serviceWorker: round1(serviceWorker),
    totalUnits: round1(totalUnits),
    totalPeople: byPerson.size,
  };
}

/**
 * Fills zeroed out-time workload staffing from deduplicated OT attendance records for the same
 * (date, shift, unit). Off-duty/closed rows, in-time rows, PREMIUM_SUB rows, and rows that already
 * have any non-zero staffing are left unchanged.
 */
export function applyOutTimeOtFallbackToWorkloads(
  workloads: ReadonlyArray<DailyWorkload>,
  otRecords?: ReadonlyArray<OTAttendance> | null,
  premiumSubClinics: readonly string[] = DEFAULT_PREMIUM_SUB_CLINICS
): DailyWorkload[] {
  if (!otRecords || otRecords.length === 0 || workloads.length === 0) {
    return workloads as DailyWorkload[];
  }

  const otIndex = new Map<string, OTAttendance[]>();
  for (const o of otRecords) {
    const oShift = normalizeWorkloadShiftStr(o.shift);
    if (!isAfterHoursWorkloadShift(oShift)) continue;
    const oDate = normalizeWorkloadDateStr(o.date) || String(o.date || '').trim();
    if (!oDate) continue;
    const rawWorkClinic = parseOtWorkClinic(o.workClinic).clinic || o.workClinic;
    const unit = normalizeWorkloadUnitName(rawWorkClinic, premiumSubClinics);
    if (!unit) continue;
    const key = `${oDate}|${oShift}|${unit}`;
    const bucket = otIndex.get(key);
    if (bucket) bucket.push(o);
    else otIndex.set(key, [o]);
  }

  if (otIndex.size === 0) return workloads as DailyWorkload[];

  let anyChanged = false;
  const enriched = workloads.map((w) => {
    if (isOffDutyWorkload(w)) return w;
    if (w.recordType === 'PREMIUM_SUB') return w;
    const wShift = normalizeWorkloadShiftStr(w.shift);
    if (!isAfterHoursWorkloadShift(wShift)) return w;

    const currentTotal =
      (Number(w.hn) || 0) +
      (Number(w.rn) || 0) +
      (Number(w.pn) || 0) +
      (Number(w.na !== undefined ? w.na : w.pca) || 0) +
      (Number(w.clerk) || 0) +
      (Number(w.serviceWorker) || 0);
    if (currentTotal > 0) return w;

    const wDate = normalizeWorkloadDateStr(w.date) || String(w.date || '').trim();
    const targetUnit = normalizeWorkloadUnitName(w.clinic, premiumSubClinics);
    if (!wDate || !targetUnit) return w;

    const matches = otIndex.get(`${wDate}|${wShift}|${targetUnit}`);
    if (!matches || matches.length === 0) return w;

    const breakdown = computeOutTimeOtHeadcount(matches);
    if (breakdown.totalUnits <= 0) return w;

    anyChanged = true;
    return {
      ...w,
      rn: breakdown.rn,
      pn: breakdown.pn,
      na: breakdown.na,
      pca: breakdown.na,
      clerk: breakdown.clerk,
      serviceWorker: breakdown.serviceWorker,
    };
  });

  return anyChanged ? enriched : (workloads as DailyWorkload[]);
}

