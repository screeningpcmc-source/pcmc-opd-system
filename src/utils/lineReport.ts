import {
  DailyWorkload,
  WorkShift,
  IN_TIME_CLINICS,
  OUT_TIME_CLINICS,
  REFERRAL_CLINIC_NAME,
  PREMIUM_CLINIC_GROUP,
  LEGACY_PREMIUM_CLINIC_GROUP,
  DEFAULT_PREMIUM_SUB_CLINICS,
  isPremiumPoolClinicName,
  isPremiumWorkloadRecord,
  normalizeWorkloadRecord,
  getEffectiveTotalPt,
  isReferralWorkload,
  normalizeReferralData,
  REFERRAL_ITEM_DEFINITIONS,
  getReferralTotalCount,
  LineAutoReportDayMode,
  isOffDutyWorkload,
  isOutTimeClosedWorkload,
  formatClosedClinicLabel,
  getWorkloadOffDutyReason,
  getWorkloadOffDutyStaff,
  formatOffDutyStaffSummaryText,
  normalizeWorkloadDateStr,
  normalizeWorkloadShiftStr,
  CustomHoliday,
  OpdClosureSettings,
  LineTargetGroup,
  LineReportSchedule,
  LineSendFormat,
  doesLineGroupMatchSchedule,
  IsoWeekday,
  getIsoWeekdayFromDate,
  getThaiWeekdayNameFromDate,
  isOutTimeClinicOpenOnDate,
  isExcludedFromCensusReport,
  compareClinicsByReportOrder,
  sortClinicsByReportOrder,
} from '../types';
import { formatThaiFullDate, getLocalTodayIso } from './thaiDate';
import { calculateGovernmentLeaveStats, getOpdClosureInfo } from './thaiHolidays';

export const EXCLUDED_MISSING_REPORT_UNITS = ['หัวหน้าหน่วย OPD'] as const;

export function isExcludedFromMissingReport(clinicName?: string | null): boolean {
  return isExcludedFromCensusReport(clinicName);
}

export function getExpectedInTimeClinicsForCompleteness(
  inTimeClinics?: readonly string[],
  premiumSubClinics: readonly string[] = DEFAULT_PREMIUM_SUB_CLINICS
): string[] {
  const base =
    inTimeClinics && inTimeClinics.length > 0 ? inTimeClinics : IN_TIME_CLINICS;
  const seen = new Set<string>();
  const result: string[] = [];

  const pushUnit = (raw: string) => {
    const trimmed = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!trimmed) return;
    if (isExcludedFromMissingReport(trimmed)) return;
    const canonical =
      trimmed === PREMIUM_CLINIC_GROUP ||
      trimmed === LEGACY_PREMIUM_CLINIC_GROUP ||
      isPremiumPoolClinicName(trimmed) ||
      /-Premium$/i.test(trimmed) ||
      premiumSubClinics.includes(trimmed)
        ? PREMIUM_CLINIC_GROUP
        : trimmed;
    if (!seen.has(canonical)) {
      seen.add(canonical);
      result.push(canonical);
    }
  };

  base.forEach(pushUnit);
  pushUnit(PREMIUM_CLINIC_GROUP);
  pushUnit(REFERRAL_CLINIC_NAME);
  return sortClinicsByReportOrder(result, premiumSubClinics);
}

export function getMissingInTimeClinicsForDate(params: {
  workloads: ReadonlyArray<DailyWorkload>;
  date: string;
  inTimeClinics?: readonly string[];
  premiumSubClinics?: readonly string[];
  opdClosureSettings?: OpdClosureSettings | null;
  customHolidays?: CustomHoliday[];
}): {
  expectedClinics: string[];
  reportedClinics: string[];
  missingClinics: string[];
  offDutyClinics: string[];
  isOpdClosed?: boolean;
  opdClosureReason?: string;
} {
  const normDate = normalizeWorkloadDateStr(params.date) || String(params.date || '').trim();
  const closure = getOpdClosureInfo(normDate, params.opdClosureSettings, params.customHolidays || []);
  if (closure.isClosed) {
    return {
      expectedClinics: [],
      reportedClinics: [],
      missingClinics: [],
      offDutyClinics: [],
      isOpdClosed: true,
      opdClosureReason: closure.reason,
    };
  }
  const premSubs = params.premiumSubClinics || DEFAULT_PREMIUM_SUB_CLINICS;
  const expectedClinics = getExpectedInTimeClinicsForCompleteness(
    params.inTimeClinics,
    premSubs
  );

  const reportedSet = new Set<string>();
  const offDutySet = new Set<string>();

  params.workloads.forEach((w) => {
    if (normalizeWorkloadDateStr(w.date) !== normDate) return;
    if (normalizeWorkloadShiftStr(w.shift) !== 'ในเวลา 08:00-16:00') return;
    const unit = isPremiumWorkloadRecord(w, [...premSubs])
      ? PREMIUM_CLINIC_GROUP
      : String(w.clinic || '').replace(/\s+/g, ' ').trim();
    if (!unit) return;
    if (isOffDutyWorkload(w)) {
      offDutySet.add(unit);
    } else {
      reportedSet.add(unit);
    }
  });

  const reportedClinics = expectedClinics.filter(
    (c) => reportedSet.has(c) || offDutySet.has(c)
  );
  const missingClinics = expectedClinics.filter(
    (c) => !reportedSet.has(c) && !offDutySet.has(c)
  );
  const offDutyClinics = expectedClinics.filter((c) => offDutySet.has(c));

  return {
    expectedClinics,
    reportedClinics,
    missingClinics,
    offDutyClinics,
  };
}

export function buildInTimeMissingClinicsAlert(params: {
  workloads: ReadonlyArray<DailyWorkload>;
  date: string;
  inTimeClinics?: readonly string[];
  premiumSubClinics?: readonly string[];
  opdClosureSettings?: OpdClosureSettings | null;
  customHolidays?: CustomHoliday[];
}): string {
  const info = getMissingInTimeClinicsForDate(params);
  if (info.isOpdClosed) return '';
  if (info.missingClinics.length === 0) return '';
  const formattedThaiDate = formatThaiFullDate(params.date);
  const listLines = info.missingClinics.map((c, idx) => `${idx + 1}. ${c}`);
  return `⏳ แจ้งเตือนแผนกที่ยังไม่ได้รายงานภาระงาน (ในเวลา 08:00-16:00 น.)
📅 ประจำวันที่: ${formattedThaiDate} (รายงานแล้ว ${info.reportedClinics.length}/${info.expectedClinics.length} แผนก)
แผนกที่ยังไม่รายงาน (${info.missingClinics.length} แผนก):
${listLines.join('\n')}`;
}

export function getCanonicalOutTimeClinicsList(
  outTimeClinics?: readonly string[],
  premiumSubClinics: readonly string[] = DEFAULT_PREMIUM_SUB_CLINICS
): string[] {
  const base =
    outTimeClinics && outTimeClinics.length > 0 ? outTimeClinics : OUT_TIME_CLINICS;
  const seen = new Set<string>();
  const result: string[] = [];
  base.forEach((raw) => {
    const trimmed = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!trimmed || isExcludedFromMissingReport(trimmed)) return;
    const canonical =
      trimmed === PREMIUM_CLINIC_GROUP ||
      trimmed === LEGACY_PREMIUM_CLINIC_GROUP ||
      isPremiumPoolClinicName(trimmed) ||
      /-Premium$/i.test(trimmed) ||
      premiumSubClinics.includes(trimmed)
        ? PREMIUM_CLINIC_GROUP
        : trimmed;
    if (!seen.has(canonical)) {
      seen.add(canonical);
      result.push(canonical);
    }
  });
  return sortClinicsByReportOrder(result, premiumSubClinics);
}

export function getMissingOutTimeClinicsForDate(params: {
  workloads: ReadonlyArray<DailyWorkload>;
  date: string;
  shift: WorkShift | string;
  outTimeClinics?: readonly string[];
  outTimeWeeklySchedule?: Record<string, number[]>;
  premiumSubClinics?: readonly string[];
  opdClosureSettings?: OpdClosureSettings | null;
  customHolidays?: CustomHoliday[];
}): {
  allOutTimeClinics: string[];
  expectedClinics: string[];
  reportedClinics: string[];
  missingClinics: string[];
  offDutyClinics: string[];
  closedTodayClinics: string[];
  closedByScheduleClinics: string[];
  weekday: IsoWeekday | null;
  weekdayLabel: string;
  isOpdClosed?: boolean;
  opdClosureReason?: string;
} {
  const normDate = normalizeWorkloadDateStr(params.date) || String(params.date || '').trim();
  const shiftNorm = normalizeWorkloadShiftStr(params.shift);
  const premSubs = params.premiumSubClinics || DEFAULT_PREMIUM_SUB_CLINICS;
  const allOutTimeClinics = getCanonicalOutTimeClinicsList(params.outTimeClinics, premSubs);
  const weekday = getIsoWeekdayFromDate(normDate);
  const weekdayLabel = getThaiWeekdayNameFromDate(normDate);
  const closure = getOpdClosureInfo(normDate, params.opdClosureSettings, params.customHolidays || []);
  if (closure.isClosed) {
    return {
      allOutTimeClinics,
      expectedClinics: [],
      reportedClinics: [],
      missingClinics: [],
      offDutyClinics: [],
      closedTodayClinics: [],
      closedByScheduleClinics: [],
      weekday,
      weekdayLabel,
      isOpdClosed: true,
      opdClosureReason: closure.reason,
    };
  }

  const expectedClinics: string[] = [];
  const closedByScheduleClinics: string[] = [];
  allOutTimeClinics.forEach((c) => {
    if (isOutTimeClinicOpenOnDate(c, normDate, params.outTimeWeeklySchedule)) {
      expectedClinics.push(c);
    } else {
      closedByScheduleClinics.push(c);
    }
  });

  const reportedSet = new Set<string>();
  const offDutySet = new Set<string>();
  const closedTodaySet = new Set<string>();

  params.workloads.forEach((w) => {
    if (normalizeWorkloadDateStr(w.date) !== normDate) return;
    if (normalizeWorkloadShiftStr(w.shift) !== shiftNorm) return;
    const unit = isPremiumWorkloadRecord(w, [...premSubs])
      ? PREMIUM_CLINIC_GROUP
      : String(w.clinic || '').replace(/\s+/g, ' ').trim();
    if (!unit) return;
    if (isOffDutyWorkload(w)) {
      offDutySet.add(unit);
      if (isOutTimeClosedWorkload(w)) {
        closedTodaySet.add(unit);
      }
    } else {
      reportedSet.add(unit);
    }
  });

  const reportedClinics = expectedClinics.filter(
    (c) => reportedSet.has(c) || offDutySet.has(c)
  );
  const missingClinics = expectedClinics.filter(
    (c) => !reportedSet.has(c) && !offDutySet.has(c)
  );
  const offDutyClinics = expectedClinics.filter((c) => offDutySet.has(c));
  const closedTodayClinics = expectedClinics.filter((c) => closedTodaySet.has(c));

  return {
    allOutTimeClinics,
    expectedClinics,
    reportedClinics,
    missingClinics,
    offDutyClinics,
    closedTodayClinics,
    closedByScheduleClinics,
    weekday,
    weekdayLabel,
  };
}

export function buildOutTimeMissingClinicsAlert(params: {
  workloads: ReadonlyArray<DailyWorkload>;
  date: string;
  shift: WorkShift | string;
  outTimeClinics?: readonly string[];
  outTimeWeeklySchedule?: Record<string, number[]>;
  premiumSubClinics?: readonly string[];
  opdClosureSettings?: OpdClosureSettings | null;
  customHolidays?: CustomHoliday[];
}): string {
  const info = getMissingOutTimeClinicsForDate(params);
  const formattedThaiDate = formatThaiFullDate(params.date);
  if (info.isOpdClosed) {
    return `🏥 ปิดให้บริการทั้ง OPD ในและนอกเวลาราชการ (${formattedThaiDate})${info.opdClosureReason ? `\nเหตุผล: ${info.opdClosureReason}` : ''}`;
  }
  const closedTodayNote =
    info.closedTodayClinics.length > 0
      ? `\n(งดออกตรวจวันนี้ ${info.closedTodayClinics.length} แผนก: ${info.closedTodayClinics
          .map(formatClosedClinicLabel)
          .join(', ')})`
      : '';
  const closedNote =
    info.closedByScheduleClinics.length > 0
      ? `\n(ปิดตามตารางประจำสัปดาห์ ${info.closedByScheduleClinics.length} แผนก: ${info.closedByScheduleClinics.join(', ')})`
      : '';
  if (info.expectedClinics.length === 0) {
    return `ℹ️ ไม่มีแผนกที่เปิดตรวจนอกเวลาตามตารางประจำสัปดาห์ (${info.weekdayLabel || formattedThaiDate})${closedNote}`;
  }
  if (info.missingClinics.length === 0) {
    return `✅ รายงานภาระงานนอกเวลา (${params.shift}) ประจำวันที่ ${formattedThaiDate} ส่งครบทั้ง ${info.expectedClinics.length} แผนกที่เปิดบริการแล้ว!${closedTodayNote}${closedNote}`;
  }
  const listLines = info.missingClinics.map((c, idx) => `${idx + 1}. ${c}`);
  return `⏳ แจ้งเตือนแผนกที่ยังไม่ได้รายงานภาระงานนอกเวลา (${params.shift})
📅 ประจำวันที่: ${formattedThaiDate}${info.weekdayLabel ? ` (${info.weekdayLabel})` : ''} • รายงานแล้ว ${info.reportedClinics.length}/${info.expectedClinics.length} แผนกที่เปิดบริการ
แผนกที่ยังไม่รายงาน (${info.missingClinics.length} แผนก):
${listLines.join('\n')}${closedTodayNote}${closedNote}`;
}

export interface MonthlyLineQuotaScheduleBreakdown {
  scheduleId: string;
  label: string;
  runsPerMonth: number;
  matchedGroupCount: number;
  bubblesPerSend: number;
  messagesPerMonth: number;
}

export interface MonthlyLineQuotaEstimate {
  totalMessages: number;
  bubblesPerSend: number;
  totalDaysInMonth: number;
  workdaysCount: number;
  weekendHolidayCount: number;
  breakdown: MonthlyLineQuotaScheduleBreakdown[];
}

export function estimateMonthlyLineQuotaUsage(params: {
  schedules: ReadonlyArray<LineReportSchedule>;
  groups: ReadonlyArray<LineTargetGroup>;
  sendFormat: LineSendFormat;
  customHolidays?: CustomHoliday[];
  referenceYmd?: string;
}): MonthlyLineQuotaEstimate {
  const ref = (params.referenceYmd || getLocalTodayIso()).slice(0, 7);
  const parts = ref.split('-').map(Number);
  const yr = parts[0] || new Date().getFullYear();
  const mo = parts[1] || new Date().getMonth() + 1;
  const lastDay = new Date(yr, mo, 0).getDate();
  const startIso = `${yr}-${String(mo).padStart(2, '0')}-01`;
  const endIso = `${yr}-${String(mo).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  const cal = calculateGovernmentLeaveStats(startIso, endIso, params.customHolidays || []);
  const workdaysCount = cal.workDays;
  const weekendHolidayCount = Math.max(0, cal.totalCalendarDays - cal.workDays);
  const bubblesPerSend = params.sendFormat === 'BOTH' ? 2 : 1;

  const breakdown: MonthlyLineQuotaScheduleBreakdown[] = [];
  let totalMessages = 0;

  for (const sch of params.schedules) {
    if (!sch.enabled) continue;
    const runsPerMonth =
      sch.dayRule === 'ALL_DAYS'
        ? cal.totalCalendarDays
        : sch.dayRule === 'WEEKENDS_AND_HOLIDAYS'
        ? weekendHolidayCount
        : workdaysCount;
    const matchedGroups = params.groups.filter((g) => doesLineGroupMatchSchedule(g, sch));
    const matchedGroupCount = matchedGroups.length;
    const schedBubbles = sch.sendAsImage === false ? 1 : bubblesPerSend;
    const messagesPerMonth = runsPerMonth * matchedGroupCount * schedBubbles;
    totalMessages += messagesPerMonth;
    breakdown.push({
      scheduleId: sch.id,
      label: sch.label || sch.time,
      runsPerMonth,
      matchedGroupCount,
      bubblesPerSend: schedBubbles,
      messagesPerMonth,
    });
  }

  return {
    totalMessages,
    bubblesPerSend,
    totalDaysInMonth: cal.totalCalendarDays,
    workdaysCount,
    weekendHolidayCount,
    breakdown,
  };
}

export interface BuildDailyCensusLineOptions {
  workloads: DailyWorkload[];
  date: string;
  shiftFilter?: 'ALL' | WorkShift | string;
  inTimeClinics?: string[];
  outTimeClinics?: string[];
  outTimeWeeklySchedule?: Record<string, number[]>;
  premiumSubClinics?: string[];
  includeClinicBreakdown?: boolean;
  opdClosureSettings?: OpdClosureSettings | null;
  customHolidays?: CustomHoliday[];
}

export function addDaysToIsoDate(isoDate: string, deltaDays: number): string {
  const m = (isoDate || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return getLocalTodayIso();
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

export function resolveLineAutoReportDate(
  workloads: DailyWorkload[],
  mode: LineAutoReportDayMode = 'TODAY',
  referenceTodayIso: string = getLocalTodayIso()
): string {
  if (mode === 'YESTERDAY') return addDaysToIsoDate(referenceTodayIso, -1);
  if (mode === 'LATEST_WITH_DATA') {
    const dates = Array.from(
      new Set(
        workloads
          .map((w) => normalizeWorkloadDateStr(w.date))
          .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      )
    ).sort();
    return dates.length > 0 ? dates[dates.length - 1] : referenceTodayIso;
  }
  return referenceTodayIso;
}

export function buildDailyCensusLineMessage({
  workloads,
  date,
  shiftFilter = 'ในเวลา 08:00-16:00',
  inTimeClinics,
  outTimeClinics,
  outTimeWeeklySchedule,
  premiumSubClinics = [...DEFAULT_PREMIUM_SUB_CLINICS],
  includeClinicBreakdown = true,
  opdClosureSettings,
  customHolidays = [],
}: BuildDailyCensusLineOptions): string {
  const targetDateNorm = normalizeWorkloadDateStr(date);
  const opdClosure = getOpdClosureInfo(targetDateNorm, opdClosureSettings, customHolidays);
  const shiftFilterNorm = normalizeWorkloadShiftStr(shiftFilter);
  const filtered = workloads.filter((w) => {
    const matchDate = normalizeWorkloadDateStr(w.date) === targetDateNorm;
    const matchShift =
      shiftFilterNorm === 'ALL' || normalizeWorkloadShiftStr(w.shift) === shiftFilterNorm;
    return matchDate && matchShift;
  });

  const formattedThaiDate = formatThaiFullDate(date);
  const shiftLabel = shiftFilter === 'ALL' ? 'สรุปภาพรวมทุกกะ' : shiftFilter;
  const includeRowShiftTag = shiftFilter === 'ALL';

  const regularWorkloads: DailyWorkload[] = [];
  const groupMap = new Map<
    string,
    { date: string; shift: WorkShift; poolRows: DailyWorkload[]; subRows: DailyWorkload[] }
  >();

  filtered.forEach((raw) => {
    if (isExcludedFromCensusReport(raw.clinic)) return;
    if (!isPremiumWorkloadRecord(raw, premiumSubClinics)) {
      regularWorkloads.push(raw);
      return;
    }
    const w = normalizeWorkloadRecord(raw, premiumSubClinics);
    const key = `${w.date}|${w.shift}`;
    if (!groupMap.has(key)) {
      groupMap.set(key, {
        date: w.date,
        shift: w.shift,
        poolRows: [],
        subRows: [],
      });
    }
    const grp = groupMap.get(key)!;
    if (w.recordType === 'PREMIUM_POOL') grp.poolRows.push(w);
    else grp.subRows.push(w);
  });

  regularWorkloads.sort((a, b) => {
    const cmp = compareClinicsByReportOrder(a.clinic, b.clinic, premiumSubClinics);
    if (cmp !== 0) return cmp;
    return String(a.shift || '').localeCompare(String(b.shift || ''), 'th');
  });

  const premiumGroups = Array.from(groupMap.values()).map((grp) => {
    const staffSource = grp.poolRows.length > 0 ? grp.poolRows : grp.subRows;
    const subOrder = new Map<string, number>();
    premiumSubClinics.forEach((name, idx) => subOrder.set(name, idx));
    const sortedSubs = [...grp.subRows].sort((a, b) => {
      const ra = subOrder.has(a.clinic) ? subOrder.get(a.clinic)! : 999;
      const rb = subOrder.has(b.clinic) ? subOrder.get(b.clinic)! : 999;
      if (ra !== rb) return ra - rb;
      return a.clinic.localeCompare(b.clinic, 'th');
    });
    const adultPt = grp.subRows.reduce((s, r) => s + (r.adultPt || 0), 0);
    const childPt = grp.subRows.reduce((s, r) => s + (r.childPt || 0), 0);
    const totalPt = grp.subRows.reduce((s, r) => s + getEffectiveTotalPt(r), 0);
    const admit = grp.subRows.reduce((s, r) => s + (r.admit || 0), 0);
    const rn = staffSource.reduce((s, r) => s + (r.rn || 0), 0);
    const pn = staffSource.reduce((s, r) => s + (r.pn || 0), 0);
    const na = staffSource.reduce((s, r) => s + (r.na !== undefined ? r.na : r.pca || 0), 0);
    const isGroupOffDuty =
      grp.subRows.length === 0 &&
      grp.poolRows.length > 0 &&
      grp.poolRows.every((r) => isOffDutyWorkload(r));
    const isGroupClosed = isGroupOffDuty && grp.poolRows.some((r) => isOutTimeClosedWorkload(r));
    const groupOffDutyReason = grp.poolRows.map((r) => getWorkloadOffDutyReason(r)).find(Boolean) || '';
    const groupOffDutyStaff = grp.poolRows.flatMap((r) => getWorkloadOffDutyStaff(r));
    return {
      shift: grp.shift,
      subRows: sortedSubs,
      totalPt: Math.max(totalPt, adultPt + childPt),
      adultPt,
      childPt,
      admit,
      rn,
      pn,
      na,
      isGroupOffDuty,
      isGroupClosed,
      groupOffDutyReason,
      groupOffDutyStaff,
    };
  });

  const regularStats = regularWorkloads.reduce(
    (acc, w) => {
      const refTot =
        isReferralWorkload(w) && w.referralData
          ? getReferralTotalCount(normalizeReferralData(w.referralData))
          : 0;
      const effPt = isReferralWorkload(w) && w.referralData ? refTot : getEffectiveTotalPt(w);
      acc.totalPt += effPt;
      acc.adultPt += w.adultPt || 0;
      acc.childPt += w.childPt || 0;
      acc.admit += w.admit || 0;
      acc.rn += w.rn || 0;
      acc.pn += w.pn || 0;
      acc.na += w.na !== undefined ? w.na : w.pca || 0;
      return acc;
    },
    { totalPt: 0, adultPt: 0, childPt: 0, admit: 0, rn: 0, pn: 0, na: 0 }
  );

  const premiumStats = premiumGroups.reduce(
    (acc, g) => {
      acc.totalPt += g.totalPt;
      acc.adultPt += g.adultPt;
      acc.childPt += g.childPt;
      acc.admit += g.admit;
      acc.rn += g.rn;
      acc.pn += g.pn;
      acc.na += g.na;
      return acc;
    },
    { totalPt: 0, adultPt: 0, childPt: 0, admit: 0, rn: 0, pn: 0, na: 0 }
  );

  const totals = {
    totalPt: regularStats.totalPt + premiumStats.totalPt,
    adultPt: regularStats.adultPt + premiumStats.adultPt,
    childPt: regularStats.childPt + premiumStats.childPt,
    admit: regularStats.admit + premiumStats.admit,
    rn: regularStats.rn + premiumStats.rn,
    pn: regularStats.pn + premiumStats.pn,
    na: regularStats.na + premiumStats.na,
  };
  const totalNursing = totals.rn + totals.pn + totals.na;
  const clinicCount = regularWorkloads.length + premiumGroups.length;
  const offDutyCount =
    regularWorkloads.filter((w) => isOffDutyWorkload(w)).length +
    premiumGroups.filter((g) => g.isGroupOffDuty).length;

  let premiumSection = '';
  if (premiumGroups.length > 0) {
    const premiumLines = premiumGroups.map((grp) => {
      const rowShiftSuffix = includeRowShiftTag ? ` (${grp.shift})` : '';
      if (grp.isGroupClosed) {
        return `🌟 ${formatClosedClinicLabel(PREMIUM_CLINIC_GROUP)}${rowShiftSuffix}`;
      }
      if (grp.isGroupOffDuty) {
        return `🌟 ${PREMIUM_CLINIC_GROUP}${rowShiftSuffix}: ⏸️ Off เวร${
          grp.groupOffDutyReason ? ` (${grp.groupOffDutyReason})` : ''
        }`;
      }
      const nursing = grp.rn + grp.pn + grp.na;
      const groupOffText =
        grp.groupOffDutyStaff.length > 0
          ? ` | Off เวรรายวัน: ${formatOffDutyStaffSummaryText(grp.groupOffDutyStaff)}`
          : '';
      const headerLine = `🌟 ${PREMIUM_CLINIC_GROUP}${rowShiftSuffix}: ${grp.totalPt.toLocaleString()} ราย (Admit ${grp.admit}) | พยาบาล ${nursing.toFixed(1)} แรง${groupOffText}`;
      const subLines = grp.subRows.map(
        (sub) =>
          `  ↳ ${sub.clinic}: ${getEffectiveTotalPt(sub).toLocaleString()} ราย${
            sub.admit > 0 ? ` (Admit ${sub.admit})` : ''
          }`
      );
      return [headerLine, ...subLines].join('\n');
    });
    premiumSection = `\n──────────────────\n${premiumLines.join('\n')}`;
  }

  const referralRows = regularWorkloads.filter((w) => isReferralWorkload(w) && w.referralData);
  let referralSection = '';
  if (referralRows.length > 0) {
    const mergedCounts = REFERRAL_ITEM_DEFINITIONS.map(({ key, label }) => {
      let count = 0;
      const reasons: string[] = [];
      referralRows.forEach((w) => {
        const norm = normalizeReferralData(w.referralData);
        count += Number(norm[key]?.count) || 0;
        if (norm[key]?.reason) reasons.push(norm[key].reason);
      });
      return `  • ${label}: ${count > 0 ? count : '-'}${
        reasons.length > 0 ? ` (${Array.from(new Set(reasons)).join(', ')})` : ''
      }`;
    });
    const refTotal = referralRows.reduce(
      (s, w) => s + getReferralTotalCount(normalizeReferralData(w.referralData)),
      0
    );
    const reporters = Array.from(
      new Set(referralRows.map((w) => (w.reporter || '').trim()).filter(Boolean))
    );
    referralSection = `\n──────────────────\n🚑 ห้องรับ - ส่งต่อผู้ป่วย (รวม ${refTotal} รายการ)\n${mergedCounts.join(
      '\n'
    )}${reporters.length > 0 ? `\nผู้รายงาน: ${reporters.join(', ')}` : ''}`;
  }

  let regularBreakdown = '';
  if (includeClinicBreakdown && regularWorkloads.length > 0) {
    const lines = regularWorkloads.map((w) => {
      const rowShiftSuffix = includeRowShiftTag ? ` (${w.shift})` : '';
      if (isOffDutyWorkload(w)) {
        if (isOutTimeClosedWorkload(w)) {
          return `• ${formatClosedClinicLabel(w.clinic)}${rowShiftSuffix}`;
        }
        const offReason = getWorkloadOffDutyReason(w);
        return `• ${w.clinic}${rowShiftSuffix}: ⏸️ Off เวร${offReason ? ` (${offReason})` : ''}`;
      }
      const pt =
        isReferralWorkload(w) && w.referralData
          ? getReferralTotalCount(normalizeReferralData(w.referralData))
          : getEffectiveTotalPt(w);
      const nursing = (w.rn || 0) + (w.pn || 0) + (w.na !== undefined ? w.na : w.pca || 0);
      const offStaff = getWorkloadOffDutyStaff(w);
      const offStaffText =
        offStaff.length > 0 ? ` | Off เวรรายวัน: ${formatOffDutyStaffSummaryText(offStaff)}` : '';
      return `• ${w.clinic}${rowShiftSuffix}: ${pt.toLocaleString()} ราย${
        w.admit > 0 ? ` | Admit ${w.admit}` : ''
      } | พยาบาล ${nursing.toFixed(1)}${offStaffText}`;
    });
    regularBreakdown = `\n──────────────────\n📋 รายละเอียดแยกห้องตรวจ:\n${lines.join('\n')}`;
  }

  if (regularWorkloads.length === 0 && premiumGroups.length === 0) {
    if (opdClosure.isClosed) {
      return `📊 รายงานสถิติผู้ป่วยนอก OPD PCMC
🏥 รพ.ศูนย์การแพทย์ปัญญานันทภิกขุ ชลประทาน
📅 ประจำวันที่: ${formattedThaiDate} (${shiftLabel})
──────────────────
🔒 ปิดให้บริการทั้ง OPD (ทั้งในและนอกเวลาราชการ)${opdClosure.reason ? `\n📌 เหตุผล: ${opdClosure.reason}` : ''}`;
    }
    return `📊 รายงานสถิติผู้ป่วยนอก OPD PCMC
🏥 รพ.ศูนย์การแพทย์ปัญญานันทภิกขุ ชลประทาน
📅 ประจำวันที่: ${formattedThaiDate} (${shiftLabel})
──────────────────
⚠️ ยังไม่พบข้อมูลบันทึกภาระงานในวันที่และกะเวลาที่กำหนด`;
  }

  let missingSection = '';
  if (!opdClosure.isClosed && shiftFilterNorm === 'ในเวลา 08:00-16:00') {
    const missingInfo = getMissingInTimeClinicsForDate({
      workloads,
      date,
      inTimeClinics,
      premiumSubClinics,
      opdClosureSettings,
      customHolidays,
    });
    if (missingInfo.missingClinics.length > 0) {
      missingSection = `\n──────────────────\n⏳ แผนกที่ยังไม่รายงาน (${missingInfo.missingClinics.length} แผนก):\n${missingInfo.missingClinics
        .map((c, idx) => `${idx + 1}. ${c}`)
        .join('\n')}`;
    }
  } else if (
    !opdClosure.isClosed &&
    (shiftFilterNorm === 'นอกเวลาเย็น 16:00-20:00' ||
      shiftFilterNorm === 'นอกเวลาวันหยุด 08:00-12:00')
  ) {
    const missingOut = getMissingOutTimeClinicsForDate({
      workloads,
      date,
      shift: shiftFilterNorm,
      outTimeClinics,
      outTimeWeeklySchedule,
      premiumSubClinics,
      opdClosureSettings,
      customHolidays,
    });
    if (missingOut.missingClinics.length > 0) {
      const closedNote =
        missingOut.closedByScheduleClinics.length > 0
          ? `\n(ปิดตามตารางสัปดาห์ ${missingOut.closedByScheduleClinics.length} แผนก)`
          : '';
      missingSection = `\n──────────────────\n⏳ แผนกนอกเวลาที่ยังไม่รายงาน (${missingOut.missingClinics.length}/${missingOut.expectedClinics.length} แผนกที่เปิด${missingOut.weekdayLabel || ''}):\n${missingOut.missingClinics
        .map((c, idx) => `${idx + 1}. ${c}`)
        .join('\n')}${closedNote}`;
    }
  }

  const closureBannerLine = opdClosure.isClosed
    ? `\n🔒 หมายเหตุ: ปิดให้บริการทั้ง OPD (ทั้งในและนอกเวลาราชการ)${opdClosure.reason ? ` — ${opdClosure.reason}` : ''}`
    : '';

  const message = `📊 รายงานภาระงานผู้ป่วยนอก OPD PCMC
🏥 รพ.ศูนย์การแพทย์ปัญญานันทภิกขุ ชลประทาน
📅 ประจำวันที่: ${formattedThaiDate} (${shiftLabel})${closureBannerLine}
──────────────────
👥 ผู้ป่วยนอกรวม: ${totals.totalPt.toLocaleString()} ราย (ผู้ใหญ่ ${totals.adultPt.toLocaleString()} | เด็ก ${totals.childPt.toLocaleString()})
🛌 รับไว้รักษา (Admit): ${totals.admit.toLocaleString()} ราย
👩‍⚕️ กำลังคนพยาบาลปฏิบัติงาน (RN+PN+NA): ${totalNursing.toFixed(1)} แรง
(RN: ${totals.rn.toFixed(1)} | PN: ${totals.pn.toFixed(1)} | NA: ${totals.na.toFixed(1)})${regularBreakdown}${premiumSection}${referralSection}${missingSection}
──────────────────
บันทึกทั้งหมด ${clinicCount} คลินิกหลัก${
    offDutyCount > 0 ? ` (เปิดบริการ ${clinicCount - offDutyCount} | Off เวร ${offDutyCount})` : ''
  }`;

  // LINE Messaging API single text message limit is 5000 chars
  return message.length > 4950 ? `${message.slice(0, 4900)}\n...(ข้อความถูกย่อตามขีดจำกัด LINE)` : message;
}
