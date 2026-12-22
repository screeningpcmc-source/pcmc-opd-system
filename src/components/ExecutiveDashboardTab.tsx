import React, { useMemo, useRef, useState } from 'react';
import {
  DailyWorkload,
  StaffMember,
  LeaveRecord,
  OTAttendance,
  SystemSettings,
  IN_TIME_CLINICS,
  OUT_TIME_CLINICS,
  PREMIUM_CLINIC_GROUP,
  LEGACY_PREMIUM_CLINIC_GROUP,
  DEFAULT_PREMIUM_SUB_CLINICS,
  REFERRAL_CLINIC_NAME,
  SCREENING_CLINIC_NAME,
  isPremiumWorkloadRecord,
  normalizeWorkloadRecord,
  normalizeWorkloadDateStr,
  normalizeWorkloadShiftStr,
  normalizeWorkloadUnitName,
  getEffectiveTotalPt,
  getClinicNhppd,
  isOffDutyWorkload,
  isExcludedFromCensusReport,
  compareClinicsByReportOrder,
  deduplicateLeaves,
  isExternalOpdOtRecord,
  getOtHourlyRate,
  isReferralClinicName,
  isReferralWorkload,
  isStaffActiveOnDate,
} from '../types';
import { ThaiMonthInput } from './ThaiDateInput';
import {
  THAI_MONTHS,
  THAI_SHORT_MONTHS,
  formatThaiShortDate,
  getLocalCurrentMonthIso,
  getLocalTodayIso,
} from '../utils/thaiDate';
import { isWeekendOrThaiHoliday } from '../utils/thaiHolidays';
import { getExpectedInTimeClinicsForCompleteness } from '../utils/lineReport';
import {
  ExecJpegHeaderMeta,
  exportExecDailyTrendLineJpeg,
  exportExecMonthlyTrendLineJpeg,
  exportExecClinicCompareLineJpeg,
  exportExecWorkforceLeaveOtLineJpeg,
  exportExecCompletenessLineJpeg,
  exportExecSummaryTableLineJpeg,
} from '../utils/executiveLineJpegExports';
import {
  Printer,
  ImageDown,
  Download,
  Search,
  ArrowUpDown,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  BarChart3,
  Layers,
  Info,
} from 'lucide-react';

interface ExecutiveDashboardTabProps {
  workloads: DailyWorkload[];
  staffList?: StaffMember[];
  leaves?: LeaveRecord[];
  otRecords?: OTAttendance[];
  settings: SystemSettings;
  inTimeClinics?: string[];
  outTimeClinics?: string[];
  premiumSubClinics?: string[];
  onNavigateTab?: (
    tab: 'workload' | 'leave_ot' | 'census' | 'productivity' | 'executive' | 'admin'
  ) => void;
}

type ShiftScope = 'ALL' | 'ในเวลา 08:00-16:00' | 'นอกเวลาเย็น 16:00-20:00' | 'นอกเวลาวันหยุด 08:00-12:00';
type ClinicChartMode = 'patients' | 'productivity' | 'canonical';
type TableSortKey =
  | 'canonical'
  | 'totalPt'
  | 'avgPt'
  | 'admit'
  | 'nursingPerDay'
  | 'productivity'
  | 'skillMix'
  | 'otHours'
  | 'leaveDays';

interface ClinicExecutiveRow {
  clinicName: string;
  clinicNhppd: number;
  totalPt: number;
  adultPt: number;
  childPt: number;
  admit: number;
  admitRate: number;
  activeDays: number;
  avgPt: number;
  sumRN: number;
  sumPN: number;
  sumNA: number;
  sumHN: number;
  nursingPerDay: number;
  ftc: number;
  output: number;
  productivity: number;
  skillMix: number;
  otHours: number;
  otCost: number;
  leaveDays: number;
  status: 'high' | 'optimal' | 'low' | 'empty';
}

interface DailyPoint {
  date: string;
  dayNum: number;
  totalPt: number;
  adultPt: number;
  childPt: number;
  admit: number;
  nursing: number;
  productivity: number;
  isWeekendOrHoliday: boolean;
}

interface MonthlyPoint {
  monthIso: string;
  shortLabel: string;
  fullLabel: string;
  totalPt: number;
  admit: number;
  productivity: number;
  nursingDays: number;
  activeDays: number;
}

function getPrevMonthIso(monthIso: string): string {
  const m = (monthIso || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return monthIso;
  const yr = Number(m[1]);
  const mo = Number(m[2]);
  const prev = new Date(Date.UTC(yr, mo - 2, 1));
  return `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, '0')}`;
}

function getTrailingMonths(endMonthIso: string, count: number): string[] {
  const m = (endMonthIso || '').match(/^(\d{4})-(\d{2})$/);
  const baseYear = m ? Number(m[1]) : new Date().getFullYear();
  const baseMonth = m ? Number(m[2]) : new Date().getMonth() + 1;
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const dt = new Date(Date.UTC(baseYear, baseMonth - 1 - i, 1));
    out.push(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

function formatThaiMonthFull(monthIso: string): string {
  const m = (monthIso || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return monthIso;
  return `${THAI_MONTHS[Number(m[2]) - 1] || ''} พ.ศ. ${Number(m[1]) + 543}`;
}

function formatThaiMonthShort(monthIso: string): string {
  const m = (monthIso || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return monthIso;
  const shortYr = String((Number(m[1]) + 543) % 100).padStart(2, '0');
  return `${THAI_SHORT_MONTHS[Number(m[2]) - 1] || ''} ${shortYr}`;
}

function isLasikClinic(name: string): boolean {
  const t = (name || '').trim().toLowerCase();
  return t.includes('เลสิก') || t.includes('lasik');
}

function resolveCanonicalUnit(
  raw: DailyWorkload,
  premiumSubClinics: readonly string[]
): { unitName: string; isPremium: boolean; normalized: DailyWorkload } {
  const clinicTrim = (raw.clinic || '').trim();
  const isPremium =
    isPremiumWorkloadRecord(raw, [...premiumSubClinics]) ||
    clinicTrim === PREMIUM_CLINIC_GROUP ||
    clinicTrim === LEGACY_PREMIUM_CLINIC_GROUP;
  const normalized = isPremium ? normalizeWorkloadRecord(raw, [...premiumSubClinics]) : raw;
  const unitName = isPremium ? PREMIUM_CLINIC_GROUP : normalizeWorkloadUnitName(raw.clinic, [...premiumSubClinics]);
  return { unitName, isPremium, normalized };
}

function computeProductivityStatus(prod: number): 'high' | 'optimal' | 'low' | 'empty' {
  if (prod <= 0) return 'empty';
  if (prod < 85) return 'low';
  if (prod <= 115) return 'optimal';
  return 'high';
}

function getStatusMeta(status: 'high' | 'optimal' | 'low' | 'empty'): {
  label: string;
  shortLabel: string;
  textClass: string;
  barColor: string;
} {
  if (status === 'high') {
    return {
      label: 'ภาระงานสูงเกินเกณฑ์ (> 115%)',
      shortLabel: 'สูงเกินเกณฑ์',
      textClass: 'text-red-700',
      barColor: '#dc2626',
    };
  }
  if (status === 'optimal') {
    return {
      label: 'เหมาะสมตามเกณฑ์ (85% – 115%)',
      shortLabel: 'เหมาะสม',
      textClass: 'text-emerald-700',
      barColor: '#059669',
    };
  }
  if (status === 'low') {
    return {
      label: 'ต่ำกว่าเกณฑ์ (< 85%)',
      shortLabel: 'ต่ำกว่าเกณฑ์',
      textClass: 'text-amber-700',
      barColor: '#d97706',
    };
  }
  return {
    label: 'ยังไม่มีข้อมูล',
    shortLabel: 'ไม่มีข้อมูล',
    textClass: 'text-slate-400',
    barColor: '#94a3b8',
  };
}

function computeAggregateMetrics(
  records: DailyWorkload[],
  settings: SystemSettings
): {
  totalPt: number;
  adultPt: number;
  childPt: number;
  admit: number;
  admitRate: number;
  sumRN: number;
  sumPN: number;
  sumNA: number;
  sumHN: number;
  sumClerk: number;
  sumSW: number;
  totalNursing: number;
  activeDays: number;
  avgPtPerDay: number;
  ftc: number;
  output: number;
  input: number;
  productivity: number;
  skillMix: number;
} {
  const activeDaySet = new Set<string>();
  let totalPt = 0;
  let adultPt = 0;
  let childPt = 0;
  let admit = 0;
  let sumRN = 0;
  let sumPN = 0;
  let sumNA = 0;
  let sumHN = 0;
  let sumClerk = 0;
  let sumSW = 0;
  let totalReqHours = 0;

  records.forEach((w) => {
    const d = normalizeWorkloadDateStr(w.date);
    if (d && !isOffDutyWorkload(w)) activeDaySet.add(d);
    const pt = getEffectiveTotalPt(w);
    totalPt += pt;
    adultPt += w.adultPt || 0;
    childPt += w.childPt || 0;
    admit += w.admit || 0;
    sumRN += w.rn || 0;
    sumPN += w.pn || 0;
    sumNA += w.na !== undefined ? w.na : w.pca || 0;
    sumHN += w.hn || 0;
    sumClerk += w.clerk || 0;
    sumSW += w.serviceWorker || 0;
    totalReqHours += pt * getClinicNhppd(w.clinic, settings);
  });

  const activeDays = activeDaySet.size;
  const divisor = activeDays || 1;
  const totalNursing = sumRN + sumPN + sumNA;
  const stdHr = Number(settings.stdHr) > 0 ? Number(settings.stdHr) : 7;
  const annualHr = Number(settings.annualHr) > 0 ? Number(settings.annualHr) : 2080;
  const workDays = Number(settings.workDays) > 0 ? Number(settings.workDays) : 245;

  const avgPtPerDay = activeDays > 0 ? totalPt / divisor : 0;
  const ftc = activeDays > 0 ? totalReqHours / divisor / stdHr : 0;
  const output = (ftc * annualHr) / (workDays * 8);
  const input = activeDays > 0 ? totalNursing / divisor : 0;
  const productivity = input > 0 ? (output / input) * 100 : 0;
  const skillMix = totalNursing > 0 ? (sumRN / totalNursing) * 100 : 0;
  const admitRate = totalPt > 0 ? (admit / totalPt) * 100 : 0;

  return {
    totalPt,
    adultPt,
    childPt,
    admit,
    admitRate,
    sumRN,
    sumPN,
    sumNA,
    sumHN,
    sumClerk,
    sumSW,
    totalNursing,
    activeDays,
    avgPtPerDay,
    ftc,
    output,
    input,
    productivity,
    skillMix,
  };
}

function defaultOtHoursForShift(shift: string): number {
  const s = normalizeWorkloadShiftStr(shift);
  if (s === 'นอกเวลาเย็น 16:00-20:00' || s === 'นอกเวลาวันหยุด 08:00-12:00') return 4;
  return 7;
}

export const ExecutiveDashboardTab: React.FC<ExecutiveDashboardTabProps> = ({
  workloads,
  staffList = [],
  leaves = [],
  otRecords = [],
  settings,
  inTimeClinics = [...IN_TIME_CLINICS],
  outTimeClinics = [...OUT_TIME_CLINICS],
  premiumSubClinics = [...DEFAULT_PREMIUM_SUB_CLINICS],
  onNavigateTab,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(getLocalCurrentMonthIso());
  const [shiftScope, setShiftScope] = useState<ShiftScope>('ในเวลา 08:00-16:00');
  const [excludeLasik, setExcludeLasik] = useState<boolean>(true);
  const [excludeReferral, setExcludeReferral] = useState<boolean>(false);
  const [clinicChartMode, setClinicChartMode] = useState<ClinicChartMode>('patients');
  const [tableSearch, setTableSearch] = useState<string>('');
  const [tableStatusFilter, setTableStatusFilter] = useState<'ALL' | 'high' | 'optimal' | 'low'>('ALL');
  const [sortKey, setSortKey] = useState<TableSortKey>('canonical');
  const [sortDesc, setSortDesc] = useState<boolean>(true);
  const [hoveredDailyIdx, setHoveredDailyIdx] = useState<number | null>(null);
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);
  const [exportingKey, setExportingKey] = useState<
    null | 'ALL' | 'daily' | 'monthly' | 'clinic' | 'workforce' | 'completeness' | 'table'
  >(null);
  const [exportProgressLabel, setExportProgressLabel] = useState<string>('');
  const dashboardRef = useRef<HTMLDivElement | null>(null);

  const uniqueLeaves = useMemo(() => deduplicateLeaves(leaves), [leaves]);
  const knownOpdClinics = useMemo(
    () => [
      ...inTimeClinics,
      ...outTimeClinics,
      ...premiumSubClinics,
      PREMIUM_CLINIC_GROUP,
      LEGACY_PREMIUM_CLINIC_GROUP,
      REFERRAL_CLINIC_NAME,
    ],
    [inTimeClinics, outTimeClinics, premiumSubClinics]
  );

  const latestMonthWithData = useMemo(() => {
    let latest = '';
    workloads.forEach((w) => {
      const m = normalizeWorkloadDateStr(w.date).slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(m) && m > latest) latest = m;
    });
    return latest;
  }, [workloads]);

  const filterWorkloadRecord = React.useCallback(
    (w: DailyWorkload, monthIso: string, shift: ShiftScope): boolean => {
      if (isExcludedFromCensusReport(w.clinic)) return false;
      const d = normalizeWorkloadDateStr(w.date);
      if (!d || d.slice(0, 7) !== monthIso) return false;
      if (shift !== 'ALL' && normalizeWorkloadShiftStr(w.shift) !== shift) return false;
      if (excludeLasik && isLasikClinic(w.clinic)) return false;
      if (excludeReferral && (isReferralClinicName(w.clinic) || isReferralWorkload(w))) return false;
      return true;
    },
    [excludeLasik, excludeReferral]
  );

  const monthWorkloads = useMemo(
    () => workloads.filter((w) => filterWorkloadRecord(w, selectedMonth, shiftScope)),
    [workloads, selectedMonth, shiftScope, filterWorkloadRecord]
  );

  const prevMonthIso = useMemo(() => getPrevMonthIso(selectedMonth), [selectedMonth]);
  const prevMonthWorkloads = useMemo(
    () => workloads.filter((w) => filterWorkloadRecord(w, prevMonthIso, shiftScope)),
    [workloads, prevMonthIso, shiftScope, filterWorkloadRecord]
  );

  const currentStats = useMemo(
    () => computeAggregateMetrics(monthWorkloads, settings),
    [monthWorkloads, settings]
  );
  const prevStats = useMemo(
    () => computeAggregateMetrics(prevMonthWorkloads, settings),
    [prevMonthWorkloads, settings]
  );

  const monthLeaves = useMemo(() => {
    return uniqueLeaves.filter((lv) => {
      const sd = normalizeWorkloadDateStr(lv.startDate);
      const ed = normalizeWorkloadDateStr(lv.endDate || lv.startDate);
      if (!sd) return false;
      return sd.slice(0, 7) === selectedMonth || ed.slice(0, 7) === selectedMonth;
    });
  }, [uniqueLeaves, selectedMonth]);

  const monthOt = useMemo(() => {
    return otRecords.filter((ot) => {
      const d = normalizeWorkloadDateStr(ot.date);
      if (!d || d.slice(0, 7) !== selectedMonth) return false;
      if (shiftScope !== 'ALL' && normalizeWorkloadShiftStr(ot.shift) !== shiftScope) return false;
      return true;
    });
  }, [otRecords, selectedMonth, shiftScope]);

  const otSummary = useMemo(() => {
    let totalHours = 0;
    let totalCost = 0;
    let externalCount = 0;
    const byClinicHours = new Map<string, number>();
    const byClinicCost = new Map<string, number>();

    monthOt.forEach((ot) => {
      const hrs =
        ot.hours !== undefined && ot.hours !== null && Number(ot.hours) > 0
          ? Number(ot.hours)
          : defaultOtHoursForShift(ot.shift);
      const rate = getOtHourlyRate(ot.position, settings.otHourlyRates);
      const cost = hrs * rate;
      totalHours += hrs;
      totalCost += cost;
      if (isExternalOpdOtRecord(ot, staffList, knownOpdClinics, premiumSubClinics)) {
        externalCount += 1;
      }
      const targetClinic = normalizeWorkloadUnitName(
        (ot.workClinic || ot.homeClinic || '').replace(/\s*\(.*?\)\s*/g, '').trim(),
        premiumSubClinics
      );
      if (targetClinic) {
        byClinicHours.set(targetClinic, (byClinicHours.get(targetClinic) || 0) + hrs);
        byClinicCost.set(targetClinic, (byClinicCost.get(targetClinic) || 0) + cost);
      }
    });

    return {
      shiftsCount: monthOt.length,
      totalHours,
      totalCost,
      externalCount,
      internalCount: monthOt.length - externalCount,
      byClinicHours,
      byClinicCost,
    };
  }, [monthOt, settings.otHourlyRates, staffList, knownOpdClinics, premiumSubClinics]);

  const leaveSummary = useMemo(() => {
    let totalDays = 0;
    const byType = new Map<string, { days: number; count: number }>();
    const byClinicDays = new Map<string, number>();

    monthLeaves.forEach((lv) => {
      const days = Number(lv.days) > 0 ? Number(lv.days) : 1;
      totalDays += days;
      const t = (lv.leaveType || 'ไม่ระบุ').trim();
      const prev = byType.get(t) || { days: 0, count: 0 };
      byType.set(t, { days: prev.days + days, count: prev.count + 1 });

      const cl = normalizeWorkloadUnitName(lv.clinic || '', premiumSubClinics);
      if (cl) {
        byClinicDays.set(cl, (byClinicDays.get(cl) || 0) + days);
      }
    });

    const topTypes = Array.from(byType.entries())
      .map(([leaveType, val]) => ({ leaveType, ...val }))
      .sort((a, b) => b.days - a.days)
      .slice(0, 6);

    return {
      totalRecords: monthLeaves.length,
      totalDays,
      topTypes,
      byClinicDays,
    };
  }, [monthLeaves, premiumSubClinics]);

  const activeStaffCount = useMemo(() => {
    const refDate = `${selectedMonth}-15`;
    return staffList.filter((s) => isStaffActiveOnDate(s, refDate)).length;
  }, [staffList, selectedMonth]);

  // Daily trend chart points
  const dailyTrendPoints = useMemo<DailyPoint[]>(() => {
    const map = new Map<string, DailyWorkload[]>();
    monthWorkloads.forEach((w) => {
      const d = normalizeWorkloadDateStr(w.date);
      if (!d) return;
      if (!map.has(d)) map.set(d, []);
      map.get(d)!.push(w);
    });

    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, recs]) => {
        const metrics = computeAggregateMetrics(recs, settings);
        const dayNum = Number(date.slice(8, 10)) || 0;
        return {
          date,
          dayNum,
          totalPt: metrics.totalPt,
          adultPt: metrics.adultPt,
          childPt: metrics.childPt,
          admit: metrics.admit,
          nursing: Number(metrics.totalNursing.toFixed(1)),
          productivity: Number(metrics.productivity.toFixed(1)),
          isWeekendOrHoliday: isWeekendOrThaiHoliday(date, settings.customHolidays || []),
        };
      });
  }, [monthWorkloads, settings]);

  // 6-month trend points
  const monthlyTrendPoints = useMemo<MonthlyPoint[]>(() => {
    const months = getTrailingMonths(selectedMonth, 6);
    return months.map((mIso) => {
      const recs = workloads.filter((w) => filterWorkloadRecord(w, mIso, shiftScope));
      const metrics = computeAggregateMetrics(recs, settings);
      return {
        monthIso: mIso,
        shortLabel: formatThaiMonthShort(mIso),
        fullLabel: formatThaiMonthFull(mIso),
        totalPt: metrics.totalPt,
        admit: metrics.admit,
        productivity: Number(metrics.productivity.toFixed(1)),
        nursingDays: Number(metrics.totalNursing.toFixed(1)),
        activeDays: metrics.activeDays,
      };
    });
  }, [workloads, selectedMonth, shiftScope, settings, filterWorkloadRecord]);

  // Clinic breakdown (exact canonical grouping including ศูนย์ปัญญาภิรมย์ pooled)
  const clinicRows = useMemo<ClinicExecutiveRow[]>(() => {
    const map = new Map<
      string,
      {
        totalPt: number;
        adultPt: number;
        childPt: number;
        admit: number;
        rn: number;
        pn: number;
        na: number;
        hn: number;
        days: Set<string>;
        activeDays: Set<string>;
        totalReqHours: number;
      }
    >();

    monthWorkloads.forEach((raw) => {
      const { unitName, normalized } = resolveCanonicalUnit(raw, premiumSubClinics);
      if (!unitName || isExcludedFromCensusReport(unitName)) return;
      if (!map.has(unitName)) {
        map.set(unitName, {
          totalPt: 0,
          adultPt: 0,
          childPt: 0,
          admit: 0,
          rn: 0,
          pn: 0,
          na: 0,
          hn: 0,
          days: new Set(),
          activeDays: new Set(),
          totalReqHours: 0,
        });
      }
      const item = map.get(unitName)!;
      const pt = getEffectiveTotalPt(normalized);
      item.totalPt += pt;
      item.adultPt += normalized.adultPt || 0;
      item.childPt += normalized.childPt || 0;
      item.admit += normalized.admit || 0;
      item.rn += normalized.rn || 0;
      item.pn += normalized.pn || 0;
      item.na += normalized.na !== undefined ? normalized.na : normalized.pca || 0;
      item.hn += normalized.hn || 0;
      item.days.add(normalizeWorkloadDateStr(normalized.date));
      if (!isOffDutyWorkload(normalized)) {
        item.activeDays.add(normalizeWorkloadDateStr(normalized.date));
      }
      item.totalReqHours += pt * getClinicNhppd(normalized.clinic, settings);
    });

    const stdHr = Number(settings.stdHr) > 0 ? Number(settings.stdHr) : 7;
    const annualHr = Number(settings.annualHr) > 0 ? Number(settings.annualHr) : 2080;
    const workDays = Number(settings.workDays) > 0 ? Number(settings.workDays) : 245;

    return Array.from(map.entries())
      .map(([clinicName, val]) => {
        const activeDays = val.activeDays.size || val.days.size || 1;
        const avgPt = val.totalPt / activeDays;
        const ftc = val.totalReqHours / activeDays / stdHr;
        const output = (ftc * annualHr) / (workDays * 8);
        const totalNursing = val.rn + val.pn + val.na;
        const nursingPerDay = totalNursing / activeDays;
        const productivity = nursingPerDay > 0 ? (output / nursingPerDay) * 100 : 0;
        const skillMix = totalNursing > 0 ? (val.rn / totalNursing) * 100 : 0;
        const admitRate = val.totalPt > 0 ? (val.admit / val.totalPt) * 100 : 0;

        return {
          clinicName,
          clinicNhppd: getClinicNhppd(clinicName, settings),
          totalPt: val.totalPt,
          adultPt: val.adultPt,
          childPt: val.childPt,
          admit: val.admit,
          admitRate: Number(admitRate.toFixed(2)),
          activeDays,
          avgPt: Number(avgPt.toFixed(1)),
          sumRN: val.rn,
          sumPN: val.pn,
          sumNA: val.na,
          sumHN: val.hn,
          nursingPerDay: Number(nursingPerDay.toFixed(1)),
          ftc: Number(ftc.toFixed(2)),
          output: Number(output.toFixed(2)),
          productivity: Number(productivity.toFixed(1)),
          skillMix: Number(skillMix.toFixed(1)),
          otHours: Number((otSummary.byClinicHours.get(clinicName) || 0).toFixed(1)),
          otCost: Math.round(otSummary.byClinicCost.get(clinicName) || 0),
          leaveDays: Number((leaveSummary.byClinicDays.get(clinicName) || 0).toFixed(1)),
          status: computeProductivityStatus(productivity),
        };
      })
      .sort((a, b) => compareClinicsByReportOrder(a.clinicName, b.clinicName, premiumSubClinics));
  }, [monthWorkloads, settings, premiumSubClinics, otSummary, leaveSummary]);

  const chartSortedClinics = useMemo(() => {
    const copy = [...clinicRows];
    if (clinicChartMode === 'patients') {
      return copy.sort((a, b) => b.totalPt - a.totalPt);
    }
    if (clinicChartMode === 'productivity') {
      return copy.sort((a, b) => b.productivity - a.productivity);
    }
    return copy;
  }, [clinicRows, clinicChartMode]);

  const tableSortedClinics = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    const filtered = clinicRows.filter((row) => {
      if (q && !row.clinicName.toLowerCase().includes(q)) return false;
      if (tableStatusFilter !== 'ALL' && row.status !== tableStatusFilter) return false;
      return true;
    });

    if (sortKey === 'canonical') return filtered;
    const dir = sortDesc ? -1 : 1;
    return [...filtered].sort((a, b) => (a[sortKey] - b[sortKey]) * dir);
  }, [clinicRows, tableSearch, tableStatusFilter, sortKey, sortDesc]);

  // In-time reporting completeness watchlist
  const completenessAudit = useMemo(() => {
    const customHols = settings.customHolidays || [];
    const expectedClinics = getExpectedInTimeClinicsForCompleteness(inTimeClinics, premiumSubClinics);
    const todayIso = getLocalTodayIso();
    const mMatch = (selectedMonth || '').match(/^(\d{4})-(\d{2})$/);
    if (!mMatch) {
      return {
        expectedCount: expectedClinics.length,
        elapsedWorkdays: 0,
        overallPct: 0,
        incomplete: [] as Array<{ clinic: string; reportedDays: number; missingDays: number; pct: number }>,
      };
    }

    const yr = Number(mMatch[1]);
    const mo = Number(mMatch[2]);
    const daysInMonth = new Date(yr, mo, 0).getDate();
    const workdays: string[] = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${yr}-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (iso > todayIso) break;
      if (!isWeekendOrThaiHoliday(iso, customHols)) workdays.push(iso);
    }

    const reportedByDate = new Map<string, Set<string>>();
    workdays.forEach((d) => reportedByDate.set(d, new Set()));
    workloads.forEach((w) => {
      const wd = normalizeWorkloadDateStr(w.date);
      if (!wd || !reportedByDate.has(wd)) return;
      if (normalizeWorkloadShiftStr(w.shift) !== 'ในเวลา 08:00-16:00') return;
      const { unitName } = resolveCanonicalUnit(w, premiumSubClinics);
      if (!unitName || isExcludedFromCensusReport(unitName)) return;
      reportedByDate.get(wd)!.add(unitName);
    });

    let totalSlots = 0;
    let totalReported = 0;
    const perClinic = expectedClinics.map((clinic) => {
      let reportedDays = 0;
      workdays.forEach((iso) => {
        if (reportedByDate.get(iso)?.has(clinic)) reportedDays += 1;
      });
      const missingDays = Math.max(0, workdays.length - reportedDays);
      totalSlots += workdays.length;
      totalReported += reportedDays;
      return {
        clinic,
        reportedDays,
        missingDays,
        pct: workdays.length > 0 ? (reportedDays / workdays.length) * 100 : 100,
      };
    });

    const incomplete = perClinic
      .filter((c) => c.missingDays > 0)
      .sort((a, b) => b.missingDays - a.missingDays || compareClinicsByReportOrder(a.clinic, b.clinic, premiumSubClinics));

    return {
      expectedCount: expectedClinics.length,
      elapsedWorkdays: workdays.length,
      overallPct: totalSlots > 0 ? (totalReported / totalSlots) * 100 : 100,
      incomplete,
    };
  }, [workloads, selectedMonth, settings.customHolidays, inTimeClinics, premiumSubClinics]);

  const statusDistribution = useMemo(() => {
    const high = clinicRows.filter((r) => r.status === 'high');
    const optimal = clinicRows.filter((r) => r.status === 'optimal');
    const low = clinicRows.filter((r) => r.status === 'low');
    return { high, optimal, low };
  }, [clinicRows]);

  const workforceMix = useMemo(() => {
    const totalAll =
      currentStats.sumRN +
      currentStats.sumPN +
      currentStats.sumNA +
      currentStats.sumHN +
      currentStats.sumClerk +
      currentStats.sumSW;
    const items = [
      { label: 'RN (พยาบาลวิชาชีพ)', value: currentStats.sumRN, color: '#0f766e' },
      { label: 'PN (ผู้ช่วยพยาบาล)', value: currentStats.sumPN, color: '#0284c7' },
      { label: 'NA (ผู้ช่วยคนไข้)', value: currentStats.sumNA, color: '#6366f1' },
      { label: 'HN (หัวหน้าหน่วย)', value: currentStats.sumHN, color: '#64748b' },
      { label: 'จนท.ทั่วไป / พนง.บริการ', value: currentStats.sumClerk + currentStats.sumSW, color: '#94a3b8' },
    ];
    return {
      totalAll,
      items: items.map((it) => ({
        ...it,
        pct: totalAll > 0 ? (it.value / totalAll) * 100 : 0,
      })),
    };
  }, [currentStats]);

  const pctDelta = (curr: number, prev: number): number | null => {
    if (prev <= 0) return null;
    return ((curr - prev) / prev) * 100;
  };

  const visitsDelta = pctDelta(currentStats.totalPt, prevStats.totalPt);
  const admitDelta = pctDelta(currentStats.admit, prevStats.admit);
  const prodDelta =
    prevStats.productivity > 0 ? currentStats.productivity - prevStats.productivity : null;

  const currentProdMeta = getStatusMeta(computeProductivityStatus(currentStats.productivity));

  const toggleSort = (key: TableSortKey) => {
    if (sortKey === key) {
      if (key === 'canonical') return;
      setSortDesc((d) => !d);
    } else {
      setSortKey(key);
      setSortDesc(key !== 'canonical');
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'ลำดับ',
      'หน่วยงาน',
      'NHPPD',
      'ผู้ป่วยรวม',
      'ผู้ใหญ่',
      'เด็ก',
      'เฉลี่ย/วัน',
      'Admit',
      'Admit Rate (%)',
      'วันที่มีรายงาน',
      'กำลังคนพยาบาลเฉลี่ย/วัน',
      'Output (FTE)',
      'Productivity (%)',
      'สถานะภาระงาน',
      'Skill Mix RN (%)',
      'ชั่วโมง OT',
      'ค่าตอบแทน OT (ประมาณการ)',
      'วันลา (วัน)',
    ];
    const rows = tableSortedClinics.map((r, idx) => [
      idx + 1,
      `"${r.clinicName}"`,
      r.clinicNhppd,
      r.totalPt,
      r.adultPt,
      r.childPt,
      r.avgPt,
      r.admit,
      r.admitRate,
      r.activeDays,
      r.nursingPerDay,
      r.output,
      r.productivity,
      `"${getStatusMeta(r.status).shortLabel}"`,
      r.skillMix,
      r.otHours,
      r.otCost,
      r.leaveDays,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `OPD_Executive_Dashboard_${selectedMonth}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const buildJpegMeta = (): ExecJpegHeaderMeta => {
    const scopeParts: string[] = [];
    if (excludeLasik) scopeParts.push('ตัดศูนย์เลสิก');
    if (excludeReferral) scopeParts.push('ตัดศูนย์รับ-ส่งต่อ');
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return {
      monthIso: selectedMonth,
      monthFullLabel: formatThaiMonthFull(selectedMonth),
      shiftLabel: shiftScope === 'ALL' ? 'รวมทุกกะเวลา' : shiftScope,
      scopeNotes: scopeParts.length > 0 ? scopeParts.join(' • ') : undefined,
      generatedAtLabel: `${formatThaiShortDate(getLocalTodayIso())} เวลา ${hh}:${mm} น.`,
    };
  };

  const runSectionJpegExport = async (
    key: 'daily' | 'monthly' | 'clinic' | 'workforce' | 'completeness' | 'table',
    metaOverride?: ExecJpegHeaderMeta
  ) => {
    const meta = metaOverride || buildJpegMeta();
    if (key === 'daily') {
      await exportExecDailyTrendLineJpeg({
        meta,
        dailyPoints: dailyTrendPoints,
        totalPt: currentStats.totalPt,
        avgPtPerDay: currentStats.avgPtPerDay,
        totalAdmit: currentStats.admit,
        avgProductivity: currentStats.productivity,
      });
      return;
    }
    if (key === 'monthly') {
      await exportExecMonthlyTrendLineJpeg({
        meta,
        monthlyPoints: monthlyTrendPoints,
      });
      return;
    }
    if (key === 'clinic') {
      await exportExecClinicCompareLineJpeg({
        meta,
        rows: chartSortedClinics,
        mode: clinicChartMode,
      });
      return;
    }
    if (key === 'workforce') {
      await exportExecWorkforceLeaveOtLineJpeg({
        meta,
        totalStaffForce: workforceMix.totalAll,
        skillMixRn: currentStats.skillMix,
        activeStaffCount,
        workforceItems: workforceMix.items,
        leaveTotalDays: leaveSummary.totalDays,
        leaveTotalRecords: leaveSummary.totalRecords,
        leaveTopTypes: leaveSummary.topTypes,
        otTotalCost: otSummary.totalCost,
        otTotalHours: otSummary.totalHours,
        otShiftsCount: otSummary.shiftsCount,
        otInternalCount: otSummary.internalCount,
        otExternalCount: otSummary.externalCount,
      });
      return;
    }
    if (key === 'completeness') {
      await exportExecCompletenessLineJpeg({
        meta,
        expectedCount: completenessAudit.expectedCount,
        elapsedWorkdays: completenessAudit.elapsedWorkdays,
        overallPct: completenessAudit.overallPct,
        overloadedClinics: statusDistribution.high,
        incompleteClinics: completenessAudit.incomplete,
      });
      return;
    }
    const filterNotes: string[] = [];
    if (tableSearch.trim()) filterNotes.push(`คำค้น: "${tableSearch.trim()}"`);
    if (tableStatusFilter !== 'ALL') {
      filterNotes.push(
        tableStatusFilter === 'high'
          ? 'เฉพาะภาระงานสูง (>115%)'
          : tableStatusFilter === 'optimal'
          ? 'เฉพาะเหมาะสม (85%–115%)'
          : 'เฉพาะต่ำกว่าเกณฑ์ (<85%)'
      );
    }
    await exportExecSummaryTableLineJpeg({
      meta,
      rows: tableSortedClinics,
      totalStats: {
        totalPt: currentStats.totalPt,
        avgPtPerDay: currentStats.avgPtPerDay,
        admit: currentStats.admit,
        input: currentStats.input,
        productivity: currentStats.productivity,
        skillMix: currentStats.skillMix,
        otHours: otSummary.totalHours,
        leaveDays: leaveSummary.totalDays,
        clinicCount: clinicRows.length,
      },
      filterNote: filterNotes.length > 0 ? `ตัวกรอง: ${filterNotes.join(' • ')}` : undefined,
      formulaNote: `สูตรคำนวณมาตรฐานเดียวกับหน้า Productivity (NHPPD ${settings.nhppd || 0.4} / หน่วยคัดกรอง ${settings.screeningNhppd ?? 0.1} / Std ${settings.stdHr || 7} ชม. / ${settings.annualHr || 2080} ชม.ต่อปี)`,
    });
  };

  const handleExportSingleJpeg = async (
    key: 'daily' | 'monthly' | 'clinic' | 'workforce' | 'completeness' | 'table'
  ) => {
    if (exportingKey) return;
    setExportingKey(key);
    setExportProgressLabel('');
    try {
      await runSectionJpegExport(key);
    } catch (err) {
      console.error(`Executive JPEG export (${key}) failed:`, err);
    } finally {
      setExportingKey(null);
      setExportProgressLabel('');
    }
  };

  const handleExportAllJpegs = async () => {
    if (exportingKey || monthWorkloads.length === 0) return;
    const keys: Array<'daily' | 'monthly' | 'clinic' | 'workforce' | 'completeness' | 'table'> = [
      'daily',
      'monthly',
      'clinic',
      'workforce',
      'completeness',
      'table',
    ];
    const meta = buildJpegMeta();
    setExportingKey('ALL');
    try {
      for (let i = 0; i < keys.length; i++) {
        setExportProgressLabel(`${i + 1}/${keys.length}`);
        await runSectionJpegExport(keys[i], meta);
        if (i < keys.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 350));
        }
      }
    } catch (err) {
      console.error('Executive batch JPEG export failed:', err);
    } finally {
      setExportingKey(null);
      setExportProgressLabel('');
    }
  };

  // SVG Dimensions for Daily Trend Chart
  const dailyChartMax = useMemo(
    () => Math.max(10, ...dailyTrendPoints.map((d) => d.totalPt)),
    [dailyTrendPoints]
  );

  // SVG Dimensions for 6-Month Trend Chart
  const monthlyMaxPt = useMemo(
    () => Math.max(10, ...monthlyTrendPoints.map((m) => m.totalPt)),
    [monthlyTrendPoints]
  );
  const monthlyMaxProd = useMemo(
    () => Math.max(140, Math.ceil((Math.max(...monthlyTrendPoints.map((m) => m.productivity), 120) + 10) / 20) * 20),
    [monthlyTrendPoints]
  );

  const clinicChartMaxPt = useMemo(
    () => Math.max(1, ...chartSortedClinics.map((c) => c.totalPt)),
    [chartSortedClinics]
  );
  const clinicChartMaxProd = useMemo(
    () => Math.max(140, ...chartSortedClinics.map((c) => Math.ceil((c.productivity + 10) / 10) * 10)),
    [chartSortedClinics]
  );

  const hoveredDaily = hoveredDailyIdx !== null ? dailyTrendPoints[hoveredDailyIdx] : null;
  const hoveredMonth = hoveredMonthIdx !== null ? monthlyTrendPoints[hoveredMonthIdx] : null;

  return (
    <div ref={dashboardRef} className="space-y-6">
      {/* Header & Control Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              แดชบอร์ดสรุปผู้บริหาร OPD
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
              <span>โรงพยาบาลศูนย์การแพทย์ปัญญานันทภิกขุ ชลประทาน</span>
              <span aria-hidden="true">·</span>
              <span>ประจำเดือน {formatThaiMonthFull(selectedMonth)}</span>
              <span aria-hidden="true">·</span>
              <span>{shiftScope === 'ALL' ? 'รวมทุกกะเวลา' : shiftScope}</span>
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            <div className="w-[175px]">
              <ThaiMonthInput value={selectedMonth} onChange={setSelectedMonth} />
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={clinicRows.length === 0}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportAllJpegs}
              disabled={exportingKey !== null || monthWorkloads.length === 0}
              className="px-3.5 py-2 rounded-lg border border-teal-600/35 bg-teal-50 hover:bg-teal-100 disabled:opacity-45 text-xs font-semibold text-teal-900 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              title="บันทึกรูปภาพแยก 6 หัวข้อสำหรับส่งทาง LINE"
            >
              <ImageDown className="w-3.5 h-3.5" />
              <span>
                {exportingKey === 'ALL'
                  ? `กำลังบันทึก ${exportProgressLabel}...`
                  : 'บันทึกครบ 6 รูป (LINE)'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์รายงาน</span>
            </button>
          </div>
        </div>

        {/* Interactive Scope Filters */}
        <div className="no-print pt-3 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'ในเวลา 08:00-16:00', label: 'ในเวลา' },
                { id: 'นอกเวลาเย็น 16:00-20:00', label: 'นอกเวลาเย็น' },
                { id: 'นอกเวลาวันหยุด 08:00-12:00', label: 'นอกเวลาวันหยุด' },
                { id: 'ALL', label: 'รวมทุกกะ' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setShiftScope(opt.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  shiftScope === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={excludeLasik}
                onChange={(e) => setExcludeLasik(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span>ตัดศูนย์เลสิก (ตามสูตร OPD)</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={excludeReferral}
                onChange={(e) => setExcludeReferral(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span>ตัดศูนย์รับ-ส่งต่อผู้ป่วย</span>
            </label>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {monthWorkloads.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl px-6 py-16 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 mx-auto flex items-center justify-center">
            <Calendar className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900">
              ยังไม่มีข้อมูลภาระงานในเดือน {formatThaiMonthFull(selectedMonth)}
            </h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              เมื่อมีการบันทึกภาระงานประจำวันในเมนูที่ 1 ระบบจะสรุปกราฟแนวโน้ม ตัวชี้วัด Productivity และสถิติสำหรับผู้บริหารให้อัตโนมัติ
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center justify-center gap-2.5 pt-2">
            {latestMonthWithData && latestMonthWithData !== selectedMonth && (
              <button
                type="button"
                onClick={() => setSelectedMonth(latestMonthWithData)}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                ดูเดือนล่าสุดที่มีข้อมูล ({formatThaiMonthShort(latestMonthWithData)})
              </button>
            )}
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('workload')}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                ไปบันทึกภาระงาน
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Section 1: 4 Primary Executive KPIs (Flat single-elevation strip) */}
          <section className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* KPI 1: Total Visits */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
                <div className="text-xs font-semibold text-slate-500">ผู้ป่วยนอกรวม</div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                    {currentStats.totalPt.toLocaleString()}
                  </span>
                  <span className="text-xs font-medium text-slate-500">ราย</span>
                </div>
                <div className="text-xs text-slate-500 tabular-nums flex flex-wrap items-center gap-x-1.5">
                  <span>เฉลี่ย {currentStats.avgPtPerDay.toFixed(1)} ราย/วัน</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    ผู้ใหญ่ {currentStats.adultPt.toLocaleString()} / เด็ก {currentStats.childPt.toLocaleString()}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-100 text-xs tabular-nums flex items-center gap-1">
                  {visitsDelta !== null ? (
                    <>
                      {visitsDelta >= 0 ? (
                        <TrendingUp className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                      ) : (
                        <TrendingDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      )}
                      <span className={visitsDelta >= 0 ? 'font-semibold text-teal-700' : 'font-semibold text-slate-600'}>
                        {visitsDelta >= 0 ? '+' : ''}
                        {visitsDelta.toFixed(1)}%
                      </span>
                      <span className="text-slate-400">เทียบเดือนก่อน ({formatThaiMonthShort(prevMonthIso)})</span>
                    </>
                  ) : (
                    <span className="text-slate-400">ไม่มีข้อมูลเดือนก่อนเพื่อเปรียบเทียบ</span>
                  )}
                </div>
              </div>

              {/* KPI 2: Admit & Admit Rate */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
                <div className="text-xs font-semibold text-slate-500">ยอดรับไว้รักษา (Admit)</div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                    {currentStats.admit.toLocaleString()}
                  </span>
                  <span className="text-xs font-medium text-slate-500">ราย</span>
                </div>
                <div className="text-xs text-slate-500 tabular-nums">
                  Admit Rate <span className="font-semibold text-slate-800">{currentStats.admitRate.toFixed(2)}%</span> ของผู้ป่วยทั้งหมด
                </div>
                <div className="pt-2 border-t border-slate-100 text-xs tabular-nums flex items-center gap-1">
                  {admitDelta !== null ? (
                    <>
                      <span className={admitDelta >= 0 ? 'font-semibold text-red-700' : 'font-semibold text-emerald-700'}>
                        {admitDelta >= 0 ? '+' : ''}
                        {admitDelta.toFixed(1)}%
                      </span>
                      <span className="text-slate-400">เทียบเดือนก่อน ({prevStats.admit.toLocaleString()} ราย)</span>
                    </>
                  ) : (
                    <span className="text-slate-400">ไม่มีข้อมูลเดือนก่อนเพื่อเปรียบเทียบ</span>
                  )}
                </div>
              </div>

              {/* KPI 3: Productivity % */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
                <div className="text-xs font-semibold text-slate-500">Productivity เฉลี่ยทั้งหน่วย</div>
                <div className="flex items-baseline gap-2">
                  <span className={`text-3xl font-bold tracking-tight tabular-nums ${currentProdMeta.textClass}`}>
                    {currentStats.productivity.toFixed(1)}%
                  </span>
                </div>
                <div className="text-xs text-slate-500 tabular-nums">
                  Output {currentStats.output.toFixed(1)} · Input {currentStats.input.toFixed(1)} แรง/วัน
                </div>
                <div className="pt-2 border-t border-slate-100 text-xs flex flex-wrap items-center gap-x-1.5">
                  <span className={`font-semibold ${currentProdMeta.textClass}`}>{currentProdMeta.shortLabel}</span>
                  {prodDelta !== null && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="text-slate-500 tabular-nums">
                        {prodDelta >= 0 ? '+' : ''}
                        {prodDelta.toFixed(1)} จุดจากเดือนก่อน
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* KPI 4: OT & Leave */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
                <div className="text-xs font-semibold text-slate-500">ค่าตอบแทน OT (ประมาณการ)</div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                    {otSummary.totalCost.toLocaleString()}
                  </span>
                  <span className="text-xs font-medium text-slate-500">บาท</span>
                </div>
                <div className="text-xs text-slate-500 tabular-nums">
                  {otSummary.totalHours.toFixed(1)} ชม. · {otSummary.shiftsCount} เวร (มาช่วย/ภายนอก {otSummary.externalCount})
                </div>
                <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 tabular-nums">
                  วันลาสะสมทั้งเดือน <span className="font-semibold text-slate-800">{leaveSummary.totalDays.toFixed(1)} วัน</span> ({leaveSummary.totalRecords} รายการ)
                </div>
              </div>
            </div>

            {/* Quiet unboxed summary metadata line */}
            <div className="px-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums">
              <span>
                Skill Mix RN: <strong className="text-slate-800">{currentStats.skillMix.toFixed(1)}%</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                บุคลากรที่ปฏิบัติงานอยู่: <strong className="text-slate-800">{activeStaffCount} คน</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                หน่วยงานที่มีรายงาน: <strong className="text-slate-800">{clinicRows.length} หน่วยงาน</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                วันที่มีบันทึก: <strong className="text-slate-800">{currentStats.activeDays} วัน</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                หน่วยงานภาระงานหนัก (&gt;115%):{' '}
                <strong className={statusDistribution.high.length > 0 ? 'text-red-700' : 'text-slate-800'}>
                  {statusDistribution.high.length} หน่วยงาน
                </strong>
              </span>
            </div>
          </section>

          {/* Section 2: Dual Trend Charts */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            {/* Daily Patient Volume Trend */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">แนวโน้มผู้ป่วยนอกรายวัน</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    แสดงยอดผู้ป่วยรายวันในเดือน {formatThaiMonthShort(selectedMonth)} (แตะหรือชี้ที่แท่งเพื่อดูรายละเอียด)
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap hidden sm:inline">
                    สูงสุด {dailyChartMax.toLocaleString()} ราย
                  </span>
                  <button
                    type="button"
                    onClick={() => handleExportSingleJpeg('daily')}
                    disabled={exportingKey !== null}
                    className="no-print px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="บันทึกรูปแนวโน้มผู้ป่วยนอกรายวันสำหรับส่ง LINE"
                  >
                    <ImageDown className="w-3.5 h-3.5" />
                    <span>{exportingKey === 'daily' ? 'กำลังสร้าง...' : '.JPEG'}</span>
                  </button>
                </div>
              </div>

              <div className="relative h-[220px] w-full flex flex-col justify-end">
                {/* Horizontal gridlines */}
                <div className="absolute inset-0 flex flex-col justify-between pointer-events-none pb-6">
                  {[1, 0.5, 0].map((frac) => (
                    <div key={frac} className="w-full border-t border-slate-100 flex items-center">
                      <span className="-mt-4 text-[10px] text-slate-400 tabular-nums bg-white pr-1">
                        {Math.round(dailyChartMax * frac).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Bars */}
                <div className="relative z-10 h-full flex items-end gap-1 pl-8 pb-6">
                  {dailyTrendPoints.map((pt, idx) => {
                    const heightPct = dailyChartMax > 0 ? Math.max(2, (pt.totalPt / dailyChartMax) * 100) : 0;
                    const isHovered = hoveredDailyIdx === idx;
                    return (
                      <button
                        key={pt.date}
                        type="button"
                        onMouseEnter={() => setHoveredDailyIdx(idx)}
                        onMouseLeave={() => setHoveredDailyIdx(null)}
                        onFocus={() => setHoveredDailyIdx(idx)}
                        onClick={() => setHoveredDailyIdx(isHovered ? null : idx)}
                        aria-label={`วันที่ ${pt.dayNum}: ${pt.totalPt} ราย`}
                        className="flex-1 h-full flex flex-col justify-end items-center group cursor-pointer focus:outline-none min-w-[6px]"
                      >
                        <div
                          className="w-full rounded-t-[4px] transition-opacity duration-150"
                          style={{
                            height: `${heightPct}%`,
                            backgroundColor: isHovered
                              ? '#0f172a'
                              : pt.isWeekendOrHoliday
                              ? '#cbd5e1'
                              : '#0f766e',
                          }}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* X-axis day ticks */}
                <div className="absolute bottom-0 left-8 right-0 flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
                  {dailyTrendPoints.length > 0 && (
                    <>
                      <span>{dailyTrendPoints[0].dayNum}</span>
                      {dailyTrendPoints.length > 2 && (
                        <span>{dailyTrendPoints[Math.floor(dailyTrendPoints.length / 2)].dayNum}</span>
                      )}
                      {dailyTrendPoints.length > 1 && (
                        <span>{dailyTrendPoints[dailyTrendPoints.length - 1].dayNum}</span>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Detail readout row (zero layout shift) */}
              <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 min-h-[22px] flex flex-wrap items-center justify-between gap-2 tabular-nums">
                {hoveredDaily ? (
                  <>
                    <span className="font-semibold text-slate-900">
                      {formatThaiShortDate(hoveredDaily.date)}
                      {hoveredDaily.isWeekendOrHoliday ? ' (วันหยุด)' : ''}
                    </span>
                    <span>
                      ผู้ป่วย <strong>{hoveredDaily.totalPt.toLocaleString()}</strong> · Admit{' '}
                      <strong>{hoveredDaily.admit}</strong> · พยาบาล <strong>{hoveredDaily.nursing}</strong> · Prod{' '}
                      <strong className={getStatusMeta(computeProductivityStatus(hoveredDaily.productivity)).textClass}>
                        {hoveredDaily.productivity.toFixed(1)}%
                      </strong>
                    </span>
                  </>
                ) : (
                  <span className="text-slate-400">
                    แท่งสีเขียวเข้ม: วันทำการ · แท่งสีเทา: วันหยุดเสาร์–อาทิตย์/นักขัตฤกษ์
                  </span>
                )}
              </div>
            </div>

            {/* 6-Month Comparison Chart */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">แนวโน้มย้อนหลัง 6 เดือน</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    เปรียบเทียบจำนวนผู้ป่วยนอกรวม (แท่ง) และ Productivity เฉลี่ย (เส้น)
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-slate-500 whitespace-nowrap hidden sm:inline">เกณฑ์ 85%–115%</span>
                  <button
                    type="button"
                    onClick={() => handleExportSingleJpeg('monthly')}
                    disabled={exportingKey !== null}
                    className="no-print px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="บันทึกรูปแนวโน้มย้อนหลัง 6 เดือนสำหรับส่ง LINE"
                  >
                    <ImageDown className="w-3.5 h-3.5" />
                    <span>{exportingKey === 'monthly' ? 'กำลังสร้าง...' : '.JPEG'}</span>
                  </button>
                </div>
              </div>

              <div className="relative h-[220px] w-full">
                <svg
                  viewBox="0 0 560 220"
                  className="w-full h-full overflow-visible"
                  role="img"
                  aria-label="กราฟแนวโน้มผู้ป่วยและ Productivity ย้อนหลัง 6 เดือน"
                >
                  {/* Reference band 85-115% mapped on right axis */}
                  {(() => {
                    const top = 16;
                    const bot = 186;
                    const h = bot - top;
                    const yForProd = (p: number) => bot - Math.min(1, Math.max(0, p / monthlyMaxProd)) * h;
                    const y115 = yForProd(115);
                    const y85 = yForProd(85);
                    return (
                      <>
                        <rect x={44} y={y115} width={472} height={Math.max(0, y85 - y115)} fill="#ecfdf5" opacity={0.85} />
                        <line x1={44} x2={516} y1={y115} y2={y115} stroke="#059669" strokeDasharray="3 3" strokeWidth={1} opacity={0.5} />
                        <line x1={44} x2={516} y1={y85} y2={y85} stroke="#059669" strokeDasharray="3 3" strokeWidth={1} opacity={0.5} />
                        <text x={522} y={y115 + 3} fontSize={9.5} fill="#047857">115%</text>
                        <text x={522} y={y85 + 3} fontSize={9.5} fill="#047857">85%</text>
                      </>
                    );
                  })()}

                  {/* Y-axis baseline & mid */}
                  <line x1={44} x2={516} y1={186} y2={186} stroke="#e2e8f0" strokeWidth={1} />
                  <line x1={44} x2={516} y1={101} y2={101} stroke="#f1f5f9" strokeWidth={1} />
                  <text x={38} y={189} textAnchor="end" fontSize={10} fill="#94a3b8">0</text>
                  <text x={38} y={104} textAnchor="end" fontSize={10} fill="#94a3b8">
                    {Math.round(monthlyMaxPt / 2).toLocaleString()}
                  </text>
                  <text x={38} y={20} textAnchor="end" fontSize={10} fill="#94a3b8">
                    {monthlyMaxPt.toLocaleString()}
                  </text>

                  {/* Bars + Line Points */}
                  {(() => {
                    const top = 16;
                    const bot = 186;
                    const h = bot - top;
                    const step = 472 / monthlyTrendPoints.length;
                    const linePts: string[] = [];

                    const barEls = monthlyTrendPoints.map((mp, idx) => {
                      const cx = 44 + step * idx + step / 2;
                      const barW = Math.min(44, step * 0.56);
                      const barH = monthlyMaxPt > 0 ? (mp.totalPt / monthlyMaxPt) * h : 0;
                      const py = bot - Math.min(1, Math.max(0, mp.productivity / monthlyMaxProd)) * h;
                      if (mp.totalPt > 0) linePts.push(`${cx},${py}`);
                      const isCurrent = mp.monthIso === selectedMonth;
                      const isHovered = hoveredMonthIdx === idx;
                      return (
                        <g
                          key={mp.monthIso}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredMonthIdx(idx)}
                          onMouseLeave={() => setHoveredMonthIdx(null)}
                          onClick={() => setSelectedMonth(mp.monthIso)}
                        >
                          <rect x={cx - step / 2} y={top} width={step} height={h + 24} fill="transparent" />
                          <rect
                            x={cx - barW / 2}
                            y={bot - barH}
                            width={barW}
                            height={Math.max(mp.totalPt > 0 ? 3 : 0, barH)}
                            rx={4}
                            fill={isHovered ? '#0f172a' : isCurrent ? '#0f766e' : '#cbd5e1'}
                          />
                          <text
                            x={cx}
                            y={206}
                            textAnchor="middle"
                            fontSize={10.5}
                            fontWeight={isCurrent ? 700 : 500}
                            fill={isCurrent ? '#0f172a' : '#64748b'}
                          >
                            {mp.shortLabel}
                          </text>
                        </g>
                      );
                    });

                    const dotEls = monthlyTrendPoints.map((mp, idx) => {
                      if (mp.totalPt <= 0) return null;
                      const cx = 44 + step * idx + step / 2;
                      const py = bot - Math.min(1, Math.max(0, mp.productivity / monthlyMaxProd)) * h;
                      return (
                        <circle
                          key={`dot-${mp.monthIso}`}
                          cx={cx}
                          cy={py}
                          r={hoveredMonthIdx === idx ? 5.5 : 4}
                          fill="#ffffff"
                          stroke="#0f172a"
                          strokeWidth={2}
                          pointerEvents="none"
                        />
                      );
                    });

                    return (
                      <>
                        {barEls}
                        {linePts.length > 1 && (
                          <polyline
                            fill="none"
                            stroke="#0f172a"
                            strokeWidth={2}
                            strokeLinejoin="round"
                            points={linePts.join(' ')}
                            pointerEvents="none"
                          />
                        )}
                        {dotEls}
                      </>
                    );
                  })()}
                </svg>
              </div>

              <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 min-h-[22px] flex flex-wrap items-center justify-between gap-2 tabular-nums">
                {hoveredMonth ? (
                  <>
                    <span className="font-semibold text-slate-900">{hoveredMonth.fullLabel}</span>
                    <span>
                      ผู้ป่วย <strong>{hoveredMonth.totalPt.toLocaleString()}</strong> · Admit{' '}
                      <strong>{hoveredMonth.admit.toLocaleString()}</strong> · Productivity{' '}
                      <strong className={getStatusMeta(computeProductivityStatus(hoveredMonth.productivity)).textClass}>
                        {hoveredMonth.productivity.toFixed(1)}%
                      </strong>
                    </span>
                  </>
                ) : (
                  <span className="text-slate-400">
                    แถบสีเขียวอ่อนคือช่วงมาตรฐาน 85%–115% · คลิกแท่งเดือนเพื่อสลับดูข้อมูลเดือนนั้น
                  </span>
                )}
              </div>
            </div>
          </section>

          {/* Section 3: 17-Clinic Horizontal Comparison Chart */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-slate-500" />
                  <span>เปรียบเทียบรายหน่วยงาน ({clinicRows.length} หน่วยงาน)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  รวมกำลังคนของศูนย์ปัญญาภิรมย์เป็นหน่วยงานเดียว และไม่รวมหัวหน้าหน่วย OPD
                </p>
              </div>

              <div className="no-print flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'patients', label: 'เรียงตามผู้ป่วย' },
                      { id: 'productivity', label: 'เรียงตาม Productivity' },
                      { id: 'canonical', label: 'ลำดับ 17 หน่วย' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setClinicChartMode(mode.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        clinicChartMode === mode.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => handleExportSingleJpeg('clinic')}
                  disabled={exportingKey !== null}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  title="บันทึกรูปเปรียบเทียบรายหน่วยงานสำหรับส่ง LINE"
                >
                  <ImageDown className="w-3.5 h-3.5" />
                  <span>{exportingKey === 'clinic' ? 'กำลังสร้าง...' : '.JPEG'}</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {chartSortedClinics.map((row, idx) => {
                const isProdMode = clinicChartMode === 'productivity';
                const maxVal = isProdMode ? clinicChartMaxProd : clinicChartMaxPt;
                const val = isProdMode ? row.productivity : row.totalPt;
                const widthPct = maxVal > 0 ? Math.min(100, (val / maxVal) * 100) : 0;
                const meta = getStatusMeta(row.status);
                const ref85 = (85 / clinicChartMaxProd) * 100;
                const ref115 = (115 / clinicChartMaxProd) * 100;

                return (
                  <div
                    key={row.clinicName}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 sm:gap-3 items-center text-xs"
                  >
                    <div className="sm:col-span-3 flex items-center gap-2 min-w-0">
                      <span className="text-[11px] text-slate-400 tabular-nums w-5 text-right shrink-0">
                        {idx + 1}.
                      </span>
                      <span className="font-medium text-slate-800 truncate">{row.clinicName}</span>
                    </div>

                    <div className="sm:col-span-6 relative h-5 bg-slate-100 rounded-md overflow-hidden">
                      {isProdMode && (
                        <>
                          <div
                            className="absolute top-0 bottom-0 border-l border-dashed border-emerald-700/40 pointer-events-none z-10"
                            style={{ left: `${ref85}%` }}
                            title="เกณฑ์ 85%"
                          />
                          <div
                            className="absolute top-0 bottom-0 border-l border-dashed border-red-700/40 pointer-events-none z-10"
                            style={{ left: `${ref115}%` }}
                            title="เกณฑ์ 115%"
                          />
                        </>
                      )}
                      <div
                        className="h-full rounded-md transition-all duration-300"
                        style={{
                          width: `${Math.max(val > 0 ? 1.5 : 0, widthPct)}%`,
                          backgroundColor: isProdMode ? meta.barColor : '#0f766e',
                        }}
                      />
                    </div>

                    <div className="sm:col-span-3 flex items-center justify-between sm:justify-end gap-2 tabular-nums">
                      {isProdMode ? (
                        <>
                          <span className={`font-semibold ${meta.textClass}`}>
                            {row.productivity.toFixed(1)}%
                          </span>
                          <span className="text-[11px] text-slate-500">{meta.shortLabel}</span>
                        </>
                      ) : (
                        <>
                          <span className="font-semibold text-slate-900">
                            {row.totalPt.toLocaleString()} ราย
                          </span>
                          <span className={`text-[11px] font-medium ${meta.textClass}`}>
                            {row.productivity.toFixed(0)}%
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {clinicChartMode === 'productivity' && (
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                <span className="text-red-700 font-medium">แดง: สูงเกินเกณฑ์ (&gt; 115%)</span>
                <span className="text-emerald-700 font-medium">เขียว: เหมาะสม (85% – 115%)</span>
                <span className="text-amber-700 font-medium">ส้ม: ต่ำกว่าเกณฑ์ (&lt; 85%)</span>
              </div>
            )}
          </section>

          {/* Section 4: Two Balanced Executive Watchlists */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            {/* Workforce Mix & Leave Summary */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Layers className="w-4 h-4 text-slate-500" />
                    <span>สัดส่วนกำลังคน &amp; สรุปวันลา / OT</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    การกระจายชั่วโมงปฏิบัติงานแยกตามวิชาชีพและประเภทการลาหลักของเดือนนี้
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleExportSingleJpeg('workforce')}
                  disabled={exportingKey !== null}
                  className="no-print px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  title="บันทึกรูปสัดส่วนกำลังคน & สรุปวันลา / OT สำหรับส่ง LINE"
                >
                  <ImageDown className="w-3.5 h-3.5" />
                  <span>{exportingKey === 'workforce' ? 'กำลังสร้าง...' : '.JPEG'}</span>
                </button>
              </div>

              {/* Stacked Workforce Bar */}
              <div className="space-y-2.5">
                <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-slate-100">
                  {workforceMix.items.map((it) =>
                    it.pct > 0 ? (
                      <div
                        key={it.label}
                        style={{ width: `${it.pct}%`, backgroundColor: it.color }}
                        title={`${it.label}: ${it.pct.toFixed(1)}%`}
                      />
                    ) : null
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs tabular-nums">
                  {workforceMix.items.map((it) => (
                    <div key={it.label} className="flex items-center justify-between gap-2 py-0.5">
                      <span className="flex items-center gap-2 text-slate-700 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                          style={{ backgroundColor: it.color }}
                        />
                        <span className="truncate">{it.label}</span>
                      </span>
                      <span className="font-semibold text-slate-900 shrink-0">
                        {it.value.toFixed(1)} <span className="text-slate-400 font-normal">({it.pct.toFixed(1)}%)</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-2.5 flex-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">สรุปประเภทการลา</span>
                  <span className="text-slate-500 tabular-nums">
                    รวม {leaveSummary.totalDays.toFixed(1)} วัน ({leaveSummary.totalRecords} รายการ)
                  </span>
                </div>
                {leaveSummary.topTypes.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3">ไม่มีข้อมูลการลาในเดือนนี้</p>
                ) : (
                  <div className="space-y-2">
                    {leaveSummary.topTypes.map((lv) => {
                      const pct = leaveSummary.totalDays > 0 ? (lv.days / leaveSummary.totalDays) * 100 : 0;
                      return (
                        <div key={lv.leaveType} className="space-y-1">
                          <div className="flex items-center justify-between text-xs tabular-nums">
                            <span className="text-slate-700 truncate">{lv.leaveType}</span>
                            <span className="font-semibold text-slate-900 shrink-0">
                              {lv.days.toFixed(1)} วัน ({lv.count})
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-slate-600 rounded-full"
                              style={{ width: `${Math.max(2, pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="border-t border-slate-100 pt-3 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2 tabular-nums">
                <span>
                  เวร OT ใน OPD: <strong className="text-slate-800">{otSummary.internalCount} เวร</strong>
                </span>
                <span>
                  นอก OPD / มาช่วย: <strong className="text-slate-800">{otSummary.externalCount} เวร</strong>
                </span>
              </div>
            </div>

            {/* Reporting Completeness & Overloaded Watchlist */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-slate-500" />
                    <span>ความครบถ้วนการรายงาน &amp; หน่วยงานที่ต้องติดตาม</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ตรวจสอบการส่งรายงานในเวลาราชการ ({completenessAudit.elapsedWorkdays} วันทำการที่ผ่านไปแล้ว)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleExportSingleJpeg('completeness')}
                  disabled={exportingKey !== null}
                  className="no-print px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  title="บันทึกรูปความครบถ้วนการรายงาน & หน่วยงานที่ต้องติดตามสำหรับส่ง LINE"
                >
                  <ImageDown className="w-3.5 h-3.5" />
                  <span>{exportingKey === 'completeness' ? 'กำลังสร้าง...' : '.JPEG'}</span>
                </button>
              </div>

              {/* Overall completeness meter */}
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2 tabular-nums">
                  <span className="text-xs font-semibold text-slate-700">อัตราการส่งรายงานในเวลา</span>
                  <span className="text-2xl font-bold text-slate-900">
                    {completenessAudit.overallPct.toFixed(1)}%
                  </span>
                </div>
                <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, completenessAudit.overallPct)}%`,
                      backgroundColor:
                        completenessAudit.overallPct >= 95
                          ? '#059669'
                          : completenessAudit.overallPct >= 80
                          ? '#d97706'
                          : '#dc2626',
                    }}
                  />
                </div>
                <div className="text-xs text-slate-500 tabular-nums">
                  ส่งครบทุกวันทำการ{' '}
                  <strong className="text-slate-800">
                    {completenessAudit.expectedCount - completenessAudit.incomplete.length}
                  </strong>
                  /{completenessAudit.expectedCount} หน่วยงาน
                </div>
              </div>

              {/* Overloaded clinics */}
              <div className="border-t border-slate-100 pt-4 space-y-2">
                <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                  <span>หน่วยงานภาระงานหนัก (&gt; 115%) — {statusDistribution.high.length} แห่ง</span>
                </div>
                {statusDistribution.high.length === 0 ? (
                  <p className="text-xs text-emerald-700">ไม่มีหน่วยงานที่ภาระงานสูงเกินเกณฑ์มาตรฐานในเดือนนี้</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {statusDistribution.high
                      .slice()
                      .sort((a, b) => b.productivity - a.productivity)
                      .slice(0, 5)
                      .map((r) => (
                        <div key={r.clinicName} className="py-1.5 flex items-center justify-between text-xs tabular-nums">
                          <span className="text-slate-800 font-medium truncate pr-2">{r.clinicName}</span>
                          <span className="text-red-700 font-semibold shrink-0">
                            {r.productivity.toFixed(1)}% · เฉลี่ย {r.avgPt.toFixed(0)} ราย/วัน
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Missing report clinics */}
              <div className="border-t border-slate-100 pt-4 space-y-2 flex-1">
                <div className="text-xs font-semibold text-slate-800">
                  หน่วยงานที่ยังมีวันที่ขาดรายงานในเวลา ({completenessAudit.incomplete.length} แห่ง)
                </div>
                {completenessAudit.incomplete.length === 0 ? (
                  <p className="text-xs text-emerald-700">ทุกหน่วยงานส่งรายงานในเวลาราชการครบถ้วนแล้ว</p>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-[160px] overflow-y-auto pr-1">
                    {completenessAudit.incomplete.slice(0, 8).map((c) => (
                      <div key={c.clinic} className="py-1.5 flex items-center justify-between text-xs tabular-nums">
                        <span className="text-slate-700 truncate pr-2">{c.clinic}</span>
                        <span className="text-amber-700 font-semibold shrink-0">
                          ขาด {c.missingDays} วัน ({c.pct.toFixed(0)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Section 5: Compact Executive Summary Table */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">ตารางสรุปรายหน่วยงานสำหรับผู้บริหาร</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  ค่าเริ่มต้นเรียงตามลำดับ 17 หน่วยงานมาตรฐาน · คลิกหัวตารางเพื่อเรียงลำดับตามตัวชี้วัด
                </p>
              </div>

              <div className="no-print flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder="ค้นหาหน่วยงาน..."
                    className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white w-[180px] focus:outline-none focus:ring-2 focus:ring-slate-300"
                  />
                </div>

                <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'ALL', label: 'ทั้งหมด' },
                      { id: 'high', label: 'สูง >115%' },
                      { id: 'optimal', label: 'เหมาะสม' },
                      { id: 'low', label: 'ต่ำ <85%' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTableStatusFilter(f.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                        tableStatusFilter === f.id
                          ? 'bg-white text-slate-900 shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => handleExportSingleJpeg('table')}
                  disabled={exportingKey !== null}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  title="บันทึกรูปตารางสรุปรายหน่วยงานสำหรับผู้บริหารสำหรับส่ง LINE"
                >
                  <ImageDown className="w-3.5 h-3.5" />
                  <span>{exportingKey === 'table' ? 'กำลังสร้าง...' : '.JPEG'}</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto -mx-5 px-5">
              <table className="w-full text-xs border-collapse min-w-[820px]">
                <thead>
                  <tr className="border-y border-slate-200 bg-slate-50/70 text-slate-600">
                    <th className="py-2.5 px-2 text-center font-semibold w-10">ที่</th>
                    <th className="py-2.5 px-2 text-left font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSort('canonical')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        หน่วยงาน
                      </button>
                    </th>
                    {(
                      [
                        { key: 'totalPt', label: 'ผู้ป่วยรวม' },
                        { key: 'avgPt', label: 'เฉลี่ย/วัน' },
                        { key: 'admit', label: 'Admit' },
                        { key: 'nursingPerDay', label: 'พยาบาล/วัน' },
                        { key: 'productivity', label: 'Productivity' },
                        { key: 'skillMix', label: 'Skill Mix' },
                        { key: 'otHours', label: 'ชม. OT' },
                        { key: 'leaveDays', label: 'วันลา' },
                      ] as const
                    ).map((col) => (
                      <th key={col.key} className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleSort(col.key)}
                          className={`inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer ${
                            sortKey === col.key ? 'text-slate-900 underline underline-offset-4' : ''
                          }`}
                        >
                          <span>{col.label}</span>
                          <ArrowUpDown className="w-3 h-3 opacity-50" />
                        </button>
                      </th>
                    ))}
                    <th className="py-2.5 px-2 text-left font-semibold pl-4">สถานะ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {tableSortedClinics.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-8 text-center text-slate-400">
                        ไม่พบหน่วยงานที่ตรงกับเงื่อนไขการค้นหา
                      </td>
                    </tr>
                  ) : (
                    tableSortedClinics.map((r, idx) => {
                      const meta = getStatusMeta(r.status);
                      return (
                        <tr key={r.clinicName} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-2 text-center text-slate-400">{idx + 1}</td>
                          <td className="py-2.5 px-2 font-medium text-slate-900 whitespace-nowrap">
                            {r.clinicName}
                          </td>
                          <td className="py-2.5 px-2 text-right font-semibold text-slate-900">
                            {r.totalPt.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-2 text-right text-slate-700">{r.avgPt.toFixed(1)}</td>
                          <td className="py-2.5 px-2 text-right text-slate-700">
                            {r.admit.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-2 text-right text-slate-700">
                            {r.nursingPerDay.toFixed(1)}
                          </td>
                          <td className={`py-2.5 px-2 text-right font-bold ${meta.textClass}`}>
                            {r.productivity.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-2 text-right text-slate-700">
                            {r.skillMix.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-2 text-right text-slate-700">
                            {r.otHours > 0 ? r.otHours.toFixed(1) : '-'}
                          </td>
                          <td className="py-2.5 px-2 text-right text-slate-700">
                            {r.leaveDays > 0 ? r.leaveDays.toFixed(1) : '-'}
                          </td>
                          <td className={`py-2.5 px-2 pl-4 font-medium whitespace-nowrap ${meta.textClass}`}>
                            {meta.shortLabel}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900 tabular-nums">
                    <td className="py-2.5 px-2" colSpan={2}>
                      รวมทั้งหมด ({clinicRows.length} หน่วยงาน)
                    </td>
                    <td className="py-2.5 px-2 text-right">{currentStats.totalPt.toLocaleString()}</td>
                    <td className="py-2.5 px-2 text-right">{currentStats.avgPtPerDay.toFixed(1)}</td>
                    <td className="py-2.5 px-2 text-right">{currentStats.admit.toLocaleString()}</td>
                    <td className="py-2.5 px-2 text-right">{currentStats.input.toFixed(1)}</td>
                    <td className={`py-2.5 px-2 text-right ${currentProdMeta.textClass}`}>
                      {currentStats.productivity.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-2 text-right">{currentStats.skillMix.toFixed(1)}%</td>
                    <td className="py-2.5 px-2 text-right">
                      {otSummary.totalHours > 0 ? otSummary.totalHours.toFixed(1) : '-'}
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      {leaveSummary.totalDays > 0 ? leaveSummary.totalDays.toFixed(1) : '-'}
                    </td>
                    <td className={`py-2.5 px-2 pl-4 whitespace-nowrap ${currentProdMeta.textClass}`}>
                      {currentProdMeta.shortLabel}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="pt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>
                สูตรคำนวณใช้มาตรฐานเดียวกันกับหน้า Productivity (NHPPD {settings.nhppd || 0.4} / หน่วยคัดกรอง {settings.screeningNhppd ?? 0.1} / Std {settings.stdHr || 7} ชม. / {settings.annualHr || 2080} ชม.ต่อปี) · ค่าตอบแทน OT ประมาณการจากอัตราต่อชั่วโมงที่ตั้งค่าไว้
              </span>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
