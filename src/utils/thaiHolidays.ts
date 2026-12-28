import {
  CustomHoliday,
  OpdClosureCategory,
  OpdClosureEntry,
  OpdClosureSettings,
  normalizeOpdClosureSettings,
} from '../types';

interface FixedHolidayDef {
  monthDay: string; // MM-DD
  name: string;
}

const THAI_FIXED_GOVERNMENT_HOLIDAYS: FixedHolidayDef[] = [
  { monthDay: '01-01', name: 'วันขึ้นปีใหม่' },
  { monthDay: '04-06', name: 'วันพระบาทสมเด็จพระพุทธยอดฟ้าจุฬาโลกมหาราช และวันที่ระลึกมหาจักรีบรมราชวงศ์' },
  { monthDay: '04-13', name: 'วันสงกรานต์' },
  { monthDay: '04-14', name: 'วันสงกรานต์' },
  { monthDay: '04-15', name: 'วันสงกรานต์' },
  { monthDay: '05-04', name: 'วันฉัตรมงคล' },
  { monthDay: '06-03', name: 'วันเฉลิมพระชนมพรรษา สมเด็จพระนางเจ้าฯ พระบรมราชินี' },
  { monthDay: '07-28', name: 'วันเฉลิมพระชนมพรรษา พระบาทสมเด็จพระเจ้าอยู่หัว' },
  { monthDay: '08-12', name: 'วันเฉลิมพระชนมพรรษา สมเด็จพระบรมราชชนนีพันปีหลวง และวันแม่แห่งชาติ' },
  { monthDay: '10-13', name: 'วันนวมินทรมหาราช' },
  { monthDay: '10-23', name: 'วันปิยมหาราช' },
  { monthDay: '12-05', name: 'วันคล้ายวันพระบรมราชสมภพ ร.9 / วันชาติ / วันพ่อแห่งชาติ' },
  { monthDay: '12-10', name: 'วันรัฐธรรมนูญ' },
  { monthDay: '12-31', name: 'วันสิ้นปี' },
];

// Official Thai lunar government holidays & Royal Ploughing Ceremony dates (CE year -> list)
const THAI_LUNAR_HOLIDAYS_BY_YEAR: Record<number, { date: string; name: string; noSubstitute?: boolean }[]> = {
  2024: [
    { date: '2024-02-24', name: 'วันมาฆบูชา' },
    { date: '2024-05-10', name: 'วันพืชมงคล', noSubstitute: true },
    { date: '2024-05-22', name: 'วันวิสาขบูชา' },
    { date: '2024-07-20', name: 'วันอาสาฬหบูชา' },
    { date: '2024-07-21', name: 'วันเข้าพรรษา' },
  ],
  2025: [
    { date: '2025-02-12', name: 'วันมาฆบูชา' },
    { date: '2025-05-09', name: 'วันพืชมงคล', noSubstitute: true },
    { date: '2025-05-11', name: 'วันวิสาขบูชา' },
    { date: '2025-07-10', name: 'วันอาสาฬหบูชา' },
    { date: '2025-07-11', name: 'วันเข้าพรรษา' },
  ],
  2026: [
    { date: '2026-03-03', name: 'วันมาฆบูชา' },
    { date: '2026-05-13', name: 'วันพืชมงคล', noSubstitute: true },
    { date: '2026-05-31', name: 'วันวิสาขบูชา' },
    { date: '2026-07-29', name: 'วันอาสาฬหบูชา' },
    { date: '2026-07-30', name: 'วันเข้าพรรษา' },
  ],
  2027: [
    { date: '2027-02-21', name: 'วันมาฆบูชา' },
    { date: '2027-05-20', name: 'วันวิสาขบูชา' },
    { date: '2027-07-18', name: 'วันอาสาฬหบูชา' },
    { date: '2027-07-19', name: 'วันเข้าพรรษา' },
  ],
  2028: [
    { date: '2028-02-10', name: 'วันมาฆบูชา' },
    { date: '2028-05-08', name: 'วันวิสาขบูชา' },
    { date: '2028-07-06', name: 'วันอาสาฬหบูชา' },
    { date: '2028-07-07', name: 'วันเข้าพรรษา' },
  ],
};

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoLocal(iso: string): Date | null {
  const match = (iso || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return new Date(y, m - 1, d);
}

function addDays(d: Date, days: number): Date {
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
  return next;
}

/**
 * Returns a map of YYYY-MM-DD -> { name, isCustom } for all Thai public holidays
 * (including weekend substitution days) plus hospital-configured custom holidays in a given CE year.
 */
export function getHolidaysForYear(
  year: number,
  customHolidays: CustomHoliday[] = []
): Map<string, { name: string; isCustom: boolean }> {
  const map = new Map<string, { name: string; isCustom: boolean }>();
  const pendingSubstitutes: { baseDate: Date; name: string }[] = [];

  // 1. Register fixed annual holidays
  for (const item of THAI_FIXED_GOVERNMENT_HOLIDAYS) {
    const iso = `${year}-${item.monthDay}`;
    const d = parseIsoLocal(iso);
    if (!d) continue;
    map.set(iso, { name: item.name, isCustom: false });
    const dow = d.getDay();
    if (dow === 0 || dow === 6) {
      pendingSubstitutes.push({ baseDate: d, name: `วันหยุดชดเชย${item.name}` });
    }
  }

  // Check if previous year's Dec 31 fell on Sat/Sun and its substitute spills into January of this year
  const prevDec31 = new Date(year - 1, 11, 31);
  if (prevDec31.getDay() === 0 || prevDec31.getDay() === 6) {
    pendingSubstitutes.push({ baseDate: prevDec31, name: 'วันหยุดชดเชยวันสิ้นปี' });
  }

  // 2. Register lunar holidays for the year
  const lunarList = THAI_LUNAR_HOLIDAYS_BY_YEAR[year] || [];
  for (const item of lunarList) {
    const d = parseIsoLocal(item.date);
    if (!d) continue;
    map.set(item.date, { name: item.name, isCustom: false });
    const dow = d.getDay();
    if (!item.noSubstitute && (dow === 0 || dow === 6)) {
      pendingSubstitutes.push({ baseDate: d, name: `วันหยุดชดเชย${item.name}` });
    }
  }

  // 3. Apply Thai substitution rule: shift to next available Mon-Fri not already a holiday
  for (const sub of pendingSubstitutes) {
    let candidate = addDays(sub.baseDate, 1);
    let guard = 0;
    while (guard < 14) {
      const dow = candidate.getDay();
      const iso = toIsoDate(candidate);
      if (dow !== 0 && dow !== 6 && !map.has(iso)) {
        if (candidate.getFullYear() === year) {
          map.set(iso, { name: sub.name, isCustom: false });
        }
        break;
      }
      candidate = addDays(candidate, 1);
      guard++;
    }
  }

  // 4. Overlay custom hospital holidays
  for (const ch of customHolidays) {
    if (!ch.date) continue;
    const d = parseIsoLocal(ch.date);
    if (!d || d.getFullYear() !== year) continue;
    const iso = toIsoDate(d);
    map.set(iso, { name: ch.name || 'วันหยุดพิเศษที่โรงพยาบาลกำหนด', isCustom: true });
  }

  return map;
}

export interface GovernmentLeaveStats {
  workDays: number;
  totalCalendarDays: number;
  weekendCount: number;
  holidaysInRange: { date: string; name: string; isCustom: boolean }[];
}

/**
 * Calculates official government working days between startIso and endIso (inclusive),
 * excluding Saturdays, Sundays, Thai public holidays (+ substitutes), and custom hospital holidays.
 */
export function calculateGovernmentLeaveStats(
  startIso: string,
  endIso: string,
  customHolidays: CustomHoliday[] = []
): GovernmentLeaveStats {
  const start = parseIsoLocal(startIso);
  const end = parseIsoLocal(endIso || startIso);
  if (!start || !end) {
    return { workDays: 1, totalCalendarDays: 1, weekendCount: 0, holidaysInRange: [] };
  }

  const from = start <= end ? start : end;
  const to = start <= end ? end : start;

  // Preload holiday maps for spanned years
  const yearMaps = new Map<number, Map<string, { name: string; isCustom: boolean }>>();
  for (let y = from.getFullYear(); y <= to.getFullYear(); y++) {
    yearMaps.set(y, getHolidaysForYear(y, customHolidays));
  }

  let workDays = 0;
  let totalCalendarDays = 0;
  let weekendCount = 0;
  const holidaysInRange: { date: string; name: string; isCustom: boolean }[] = [];

  let cursor = from;
  let safety = 0;
  while (cursor <= to && safety < 1500) {
    totalCalendarDays++;
    const dow = cursor.getDay();
    const iso = toIsoDate(cursor);
    const holidayInfo = yearMaps.get(cursor.getFullYear())?.get(iso);

    if (dow === 0 || dow === 6) {
      weekendCount++;
    } else if (holidayInfo) {
      holidaysInRange.push({
        date: iso,
        name: holidayInfo.name,
        isCustom: holidayInfo.isCustom,
      });
    } else {
      workDays++;
    }

    cursor = addDays(cursor, 1);
    safety++;
  }

  return { workDays, totalCalendarDays, weekendCount, holidaysInRange };
}

export function countGovernmentWorkdaysInRange(
  startIso: string,
  endIso: string,
  customHolidays: CustomHoliday[] = []
): number {
  return calculateGovernmentLeaveStats(startIso, endIso, customHolidays).workDays;
}

export function isWeekendOrThaiHoliday(
  isoDate: string,
  customHolidays: CustomHoliday[] = []
): boolean {
  const d = parseIsoLocal(isoDate);
  if (!d) return false;
  const dow = d.getDay();
  if (dow === 0 || dow === 6) return true;
  const holidayMap = getHolidaysForYear(d.getFullYear(), customHolidays);
  return holidayMap.has(toIsoDate(d));
}

export function doesDateMatchLineDayRule(
  isoDate: string,
  dayRule: 'ALL_DAYS' | 'WORKDAYS_MON_FRI' | 'WEEKENDS_AND_HOLIDAYS' = 'ALL_DAYS',
  customHolidays: CustomHoliday[] = []
): boolean {
  if (dayRule === 'ALL_DAYS') return true;
  const isHol = isWeekendOrThaiHoliday(isoDate, customHolidays);
  return dayRule === 'WEEKENDS_AND_HOLIDAYS' ? isHol : !isHol;
}

export function getBangkokNowParts(now: Date = new Date()): {
  ymd: string;
  hour: number;
  minute: number;
  hm: string;
} {
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
    const rawHour = parts.hour === '24' ? '00' : (parts.hour || '00');
    const rawMin = parts.minute || '00';
    return {
      ymd: `${parts.year}-${parts.month}-${parts.day}`,
      hour: Number(rawHour) || 0,
      minute: Number(rawMin) || 0,
      hm: `${rawHour.padStart(2, '0')}:${rawMin.padStart(2, '0')}`,
    };
  } catch {
    const bkk = new Date(now.getTime() + 7 * 3600 * 1000);
    const y = bkk.getUTCFullYear();
    const m = String(bkk.getUTCMonth() + 1).padStart(2, '0');
    const d = String(bkk.getUTCDate()).padStart(2, '0');
    const hh = bkk.getUTCHours();
    const mm = bkk.getUTCMinutes();
    return {
      ymd: `${y}-${m}-${d}`,
      hour: hh,
      minute: mm,
      hm: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
    };
  }
}

/**
 * Computes default Daily Workload shift based on real Bangkok date/time & Thai holidays:
 * - Weekends / Thai public or hospital holidays -> 'นอกเวลาวันหยุด 08:00-12:00'
 * - Mon–Fri workday on today after 16:00 -> 'นอกเวลาเย็น 16:00-20:00'
 * - Mon–Fri workday 08:00–16:00 (or past workday) -> 'ในเวลา 08:00-16:00'
 */
export function getDefaultWorkloadShiftForDateTime(
  isoDate: string,
  customHolidays: CustomHoliday[] = [],
  now: Date = new Date()
): 'ในเวลา 08:00-16:00' | 'นอกเวลาเย็น 16:00-20:00' | 'นอกเวลาวันหยุด 08:00-12:00' {
  if (isWeekendOrThaiHoliday(isoDate, customHolidays)) {
    return 'นอกเวลาวันหยุด 08:00-12:00';
  }
  const bkk = getBangkokNowParts(now);
  if (isoDate === bkk.ymd && bkk.hour >= 16) {
    return 'นอกเวลาเย็น 16:00-20:00';
  }
  return 'ในเวลา 08:00-16:00';
}

export interface AutoFestivalClosureItem {
  date: string; // YYYY-MM-DD
  category: 'NEW_YEAR' | 'SONGKRAN';
  reason: string;
  holidayName: string;
}

export interface ResolvedOpdClosureInfo {
  date: string;
  isClosed: boolean;
  source: 'NONE' | 'NEW_YEAR' | 'SONGKRAN' | 'CUSTOM' | 'OVERRIDE_OPEN';
  reason: string;
  holidayName?: string;
  isAutoFestival: boolean;
  entry?: OpdClosureEntry;
}

export interface EffectiveOpdClosurePreviewRow {
  date: string;
  isClosed: boolean;
  source: ResolvedOpdClosureInfo['source'];
  category: OpdClosureCategory;
  reason: string;
  isAutoFestival: boolean;
  hasOverride: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

/**
 * Dynamically computes annual New Year (31 ธ.ค. – 2 ม.ค. หรือ 3 ม.ค. เมื่อตรงวันหยุดสุดสัปดาห์/ชดเชย)
 * and Songkran (วันสงกรานต์ 13–15 เม.ย. พร้อมวันหยุดชดเชย/เสาร์-อาทิตย์ที่ติดกันตามปฏิทินไทยประจำปี)
 * full-OPD closure dates for the given CE year.
 */
export function getAutoFestivalClosuresForYear(
  year: number,
  customHolidays: CustomHoliday[] = [],
  closureSettings?: Partial<OpdClosureSettings> | null
): Map<string, AutoFestivalClosureItem> {
  const map = new Map<string, AutoFestivalClosureItem>();
  if (!Number.isFinite(year) || year < 2000 || year > 2150) return map;

  const autoNewYear = closureSettings?.autoNewYearClosed !== false;
  const autoSongkran = closureSettings?.autoSongkranClosed !== false;
  const holidayMap = getHolidaysForYear(year, customHolidays);

  const isWeekendOrHol = (d: Date): boolean => {
    const dow = d.getDay();
    if (dow === 0 || dow === 6) return true;
    const hMap = d.getFullYear() === year ? holidayMap : getHolidaysForYear(d.getFullYear(), customHolidays);
    return hMap.has(toIsoDate(d));
  };

  if (autoNewYear) {
    // Jan 1 & Jan 2 are always closed for New Year festival
    const jan1Iso = `${year}-01-01`;
    const jan2Iso = `${year}-01-02`;
    map.set(jan1Iso, {
      date: jan1Iso,
      category: 'NEW_YEAR',
      reason: 'ปิดให้บริการช่วงเทศกาลปีใหม่',
      holidayName: holidayMap.get(jan1Iso)?.name || 'วันขึ้นปีใหม่',
    });
    map.set(jan2Iso, {
      date: jan2Iso,
      category: 'NEW_YEAR',
      reason: 'ปิดให้บริการช่วงเทศกาลปีใหม่',
      holidayName: holidayMap.get(jan2Iso)?.name || 'วันหยุดต่อเนื่องเทศกาลปีใหม่',
    });

    // Jan 3 is closed when it falls on Sat/Sun or an official substitute/holiday in the annual calendar
    const jan3Date = new Date(year, 0, 3);
    const jan3Iso = toIsoDate(jan3Date);
    if (isWeekendOrHol(jan3Date)) {
      map.set(jan3Iso, {
        date: jan3Iso,
        category: 'NEW_YEAR',
        reason: 'ปิดให้บริการช่วงเทศกาลปีใหม่',
        holidayName: holidayMap.get(jan3Iso)?.name || 'วันหยุดต่อเนื่องเทศกาลปีใหม่ (เสาร์-อาทิตย์)',
      });
    }

    // Dec 31 is always closed for New Year's Eve
    const dec31Iso = `${year}-12-31`;
    map.set(dec31Iso, {
      date: dec31Iso,
      category: 'NEW_YEAR',
      reason: 'ปิดให้บริการช่วงเทศกาลปีใหม่',
      holidayName: holidayMap.get(dec31Iso)?.name || 'วันสิ้นปี',
    });
  }

  if (autoSongkran) {
    const songkranDates: string[] = [];
    // Core Thai Songkran dates 13–15 April
    ['04-13', '04-14', '04-15'].forEach((md) => songkranDates.push(`${year}-${md}`));
    // Also pick up any official substitute / extra Songkran holidays in April
    holidayMap.forEach((info, iso) => {
      if (iso.startsWith(`${year}-04-`) && info.name.includes('สงกรานต์')) {
        if (!songkranDates.includes(iso)) songkranDates.push(iso);
      }
    });
    songkranDates.sort();

    for (const iso of songkranDates) {
      map.set(iso, {
        date: iso,
        category: 'SONGKRAN',
        reason: 'ปิดให้บริการช่วงเทศกาลสงกรานต์',
        holidayName: holidayMap.get(iso)?.name || 'วันสงกรานต์',
      });
    }

    // Expand backward & forward through immediately adjacent weekends / Thai holidays (up to 3 days)
    const firstDate = parseIsoLocal(songkranDates[0]);
    if (firstDate) {
      let cur = addDays(firstDate, -1);
      for (let i = 0; i < 3; i += 1) {
        if (cur.getMonth() !== 3 || !isWeekendOrHol(cur)) break;
        const iso = toIsoDate(cur);
        map.set(iso, {
          date: iso,
          category: 'SONGKRAN',
          reason: 'ปิดให้บริการช่วงเทศกาลสงกรานต์',
          holidayName: holidayMap.get(iso)?.name || 'วันหยุดต่อเนื่องเทศกาลสงกรานต์',
        });
        cur = addDays(cur, -1);
      }
    }
    const lastDate = parseIsoLocal(songkranDates[songkranDates.length - 1]);
    if (lastDate) {
      let cur = addDays(lastDate, 1);
      for (let i = 0; i < 3; i += 1) {
        if (cur.getMonth() !== 3 || !isWeekendOrHol(cur)) break;
        const iso = toIsoDate(cur);
        map.set(iso, {
          date: iso,
          category: 'SONGKRAN',
          reason: 'ปิดให้บริการช่วงเทศกาลสงกรานต์',
          holidayName: holidayMap.get(iso)?.name || 'วันหยุดต่อเนื่องเทศกาลสงกรานต์',
        });
        cur = addDays(cur, 1);
      }
    }
  }

  return map;
}

/**
 * Resolves whether the entire OPD is closed on the given ISO date (YYYY-MM-DD),
 * respecting explicit admin open/close overrides first, then annual festival defaults.
 */
export function getOpdClosureInfo(
  isoDate: string,
  closureSettings?: OpdClosureSettings | null,
  customHolidays: CustomHoliday[] = []
): ResolvedOpdClosureInfo {
  const clean = (isoDate || '').trim();
  const parsed = parseIsoLocal(clean);
  if (!parsed) {
    return { date: clean, isClosed: false, source: 'NONE', reason: '', isAutoFestival: false };
  }
  const normDate = toIsoDate(parsed);
  const cfg = normalizeOpdClosureSettings(closureSettings);
  const autoMap = getAutoFestivalClosuresForYear(parsed.getFullYear(), customHolidays, cfg);
  const autoItem = autoMap.get(normDate);
  const explicit = cfg.entries.find((e) => e.date === normDate);

  if (explicit) {
    if (explicit.status === 'OPEN') {
      return {
        date: normDate,
        isClosed: false,
        source: 'OVERRIDE_OPEN',
        reason: explicit.reason || 'เปิดให้บริการกรณีพิเศษ',
        holidayName: autoItem?.holidayName,
        isAutoFestival: Boolean(autoItem),
        entry: explicit,
      };
    }
    const source: ResolvedOpdClosureInfo['source'] =
      explicit.category === 'NEW_YEAR' || explicit.category === 'SONGKRAN'
        ? explicit.category
        : autoItem?.category || 'CUSTOM';
    return {
      date: normDate,
      isClosed: true,
      source,
      reason: explicit.reason || autoItem?.reason || 'ปิดให้บริการทั้ง OPD',
      holidayName: autoItem?.holidayName,
      isAutoFestival: Boolean(autoItem),
      entry: explicit,
    };
  }

  if (autoItem) {
    return {
      date: normDate,
      isClosed: true,
      source: autoItem.category,
      reason: autoItem.reason,
      holidayName: autoItem.holidayName,
      isAutoFestival: true,
    };
  }

  return {
    date: normDate,
    isClosed: false,
    source: 'NONE',
    reason: '',
    isAutoFestival: false,
  };
}

/**
 * Builds the sorted list of all annual festival dates and explicit overrides for a given year.
 */
export function getEffectiveOpdClosuresForYear(
  year: number,
  closureSettings?: OpdClosureSettings | null,
  customHolidays: CustomHoliday[] = []
): EffectiveOpdClosurePreviewRow[] {
  const cfg = normalizeOpdClosureSettings(closureSettings);
  const autoMap = getAutoFestivalClosuresForYear(year, customHolidays, cfg);
  const explicitMap = new Map<string, OpdClosureEntry>();
  cfg.entries.forEach((e) => {
    if (e.date.startsWith(`${year}-`)) explicitMap.set(e.date, e);
  });

  const allDates = Array.from(new Set([...autoMap.keys(), ...explicitMap.keys()])).sort();
  return allDates.map((d) => {
    const autoItem = autoMap.get(d);
    const exp = explicitMap.get(d);
    if (exp) {
      const isClosed = exp.status === 'CLOSED';
      const category: OpdClosureCategory =
        exp.category === 'NEW_YEAR' || exp.category === 'SONGKRAN'
          ? exp.category
          : autoItem?.category || 'CUSTOM';
      return {
        date: d,
        isClosed,
        source: isClosed ? category : 'OVERRIDE_OPEN',
        category,
        reason: exp.reason || autoItem?.reason || (isClosed ? 'ปิดให้บริการทั้ง OPD' : 'เปิดให้บริการกรณีพิเศษ'),
        isAutoFestival: Boolean(autoItem),
        hasOverride: true,
        updatedAt: exp.updatedAt,
        updatedBy: exp.updatedBy,
      };
    }
    return {
      date: d,
      isClosed: true,
      source: autoItem!.category,
      category: autoItem!.category,
      reason: autoItem!.reason,
      isAutoFestival: true,
      hasOverride: false,
    };
  });
}

export function enumerateIsoDatesInclusive(startIso: string, endIso: string, maxDays = 90): string[] {
  const start = parseIsoLocal(startIso);
  const end = parseIsoLocal(endIso || startIso);
  if (!start || !end) return [];
  const from = start <= end ? start : end;
  const to = start <= end ? end : start;
  const dates: string[] = [];
  let cursor = from;
  for (let i = 0; i < maxDays && cursor <= to; i += 1) {
    dates.push(toIsoDate(cursor));
    cursor = addDays(cursor, 1);
  }
  return dates;
}


