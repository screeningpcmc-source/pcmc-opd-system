export interface HnDutyDateEntry {
  date: string;
  hnCount: number;
  onLeave: boolean;
  leaveAmount: number;
}

export interface HnDutyResolution {
  totalHn: number;
  onDutyDays: number;
  onLeaveDays: number;
  evaluatedDays: number;
  perDate: HnDutyDateEntry[];
}

export function normalizeHnCheckDateYmd(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s) return '';

  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (iso) {
    let y = Number(iso[1]);
    if (y >= 2400) y -= 543;
    const m = String(Number(iso[2])).padStart(2, '0');
    const d = String(Number(iso[3])).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  const dmy = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})(?:\s.*)?$/);
  if (dmy) {
    let y = Number(dmy[3]);
    if (y < 100) y += 2500;
    if (y >= 2400) y -= 543;
    const m = String(Number(dmy[2])).padStart(2, '0');
    const d = String(Number(dmy[1])).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return '';
}

export function normalizeHnStaffCompactName(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(
      /^(?:นางสาว|นาง|นาย|น\.ส\.|ดร\.|ผศ\.|รศ\.|ศ\.|พว\.|นพ\.|พญ\.|ทพ\.|ภก\.|คุณ|พี่|น้อง|หัวหน้า)\s*/g,
      ''
    )
    .replace(/\s+/g, '')
    .trim();
}

function isStaffActiveOnDateForHnCheck(staff: any, dateYmd: string): boolean {
  if (!staff || typeof staff !== 'object') return false;
  const normDate = normalizeHnCheckDateYmd(dateYmd) || String(dateYmd || '').trim();
  const start = normalizeHnCheckDateYmd(staff.startDate);
  const end = normalizeHnCheckDateYmd(staff.endDate);
  if (start && normDate && start > normDate) return false;
  const status = String(staff.status || 'Active').trim() || 'Active';
  if (status === 'Active') {
    if (end && normDate && end < normDate) return false;
    return true;
  }
  if (status === 'Resigned' || status === 'Retired') {
    if (end && normDate && normDate < end) return true;
    return false;
  }
  return false;
}

function isHeadNurseRoleOrUnit(positionRaw: unknown, clinicRaw: unknown): boolean {
  const pos = String(positionRaw || '')
    .replace(/\s*\(Daily Wage\)\s*$/i, '')
    .trim()
    .toUpperCase();
  const clinic = String(clinicRaw || '').trim();
  return (
    pos === 'HN' ||
    pos.includes('หัวหน้าหน่วย') ||
    clinic.includes('หัวหน้าหน่วย')
  );
}

/**
 * Evaluates Head Nurse (หัวหน้าหน่วย / HN) presence across each in-time report date.
 * Rule:
 * - No leave on that date -> 1.0
 * - Half-day leave (0.5) on that date -> 0.5
 * - Full-day leave (1.0 or combined >= 1.0) on that date -> 0.0
 */
export function resolveBoobyHeadNurseDuty(params: {
  targetDates: string[];
  staffList: any[];
  leavesList: any[];
}): HnDutyResolution {
  const uniqueDates = Array.from(
    new Set(
      (Array.isArray(params.targetDates) ? params.targetDates : [])
        .map((d) => normalizeHnCheckDateYmd(d))
        .filter(Boolean)
    )
  ).sort();

  const staffList = Array.isArray(params.staffList) ? params.staffList : [];
  const leavesList = Array.isArray(params.leavesList) ? params.leavesList : [];

  const normalizedLeaves = leavesList
    .map((l) => {
      const sRaw = normalizeHnCheckDateYmd(l?.startDate);
      const eRaw = normalizeHnCheckDateYmd(l?.endDate || l?.startDate) || sRaw;
      if (!sRaw) return null;
      const start = sRaw <= eRaw ? sRaw : eRaw;
      const end = sRaw <= eRaw ? eRaw : sRaw;
      const parsedDays = Number(l?.days);
      return {
        start,
        end,
        days: Number.isFinite(parsedDays) && parsedDays > 0 ? parsedDays : 1,
        compactName: normalizeHnStaffCompactName(l?.staffName || l?.staffId),
        position: l?.position,
        clinic: l?.clinic,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const perDate: HnDutyDateEntry[] = [];
  let totalHn = 0;
  let onDutyDays = 0;
  let onLeaveDays = 0;

  for (const dateYmd of uniqueDates) {
    const activeHnNames = new Set<string>();
    const staffEntriesByName = new Map<string, any[]>();

    for (const st of staffList) {
      const compactName = normalizeHnStaffCompactName(st?.name);
      if (compactName) {
        const list = staffEntriesByName.get(compactName) || [];
        list.push(st);
        staffEntriesByName.set(compactName, list);
      }
      if (
        isStaffActiveOnDateForHnCheck(st, dateYmd) &&
        isHeadNurseRoleOrUnit(st?.position, st?.homeClinic) &&
        compactName
      ) {
        activeHnNames.add(compactName);
      }
    }

    let hnLeaveTotal = 0;
    for (const lv of normalizedLeaves) {
      if (lv.start > dateYmd || lv.end < dateYmd) continue;

      let matchesHn = false;
      if (lv.compactName && activeHnNames.has(lv.compactName)) {
        matchesHn = true;
      } else if (isHeadNurseRoleOrUnit(lv.position, lv.clinic)) {
        const knownStaffRows = lv.compactName ? staffEntriesByName.get(lv.compactName) : undefined;
        if (knownStaffRows && knownStaffRows.length > 0) {
          matchesHn = knownStaffRows.some((st) => isStaffActiveOnDateForHnCheck(st, dateYmd));
        } else {
          matchesHn = true;
        }
      }

      if (!matchesHn) continue;

      const dayLeaveAmt = lv.start === lv.end && lv.days > 0 && lv.days < 1 ? lv.days : 1;
      hnLeaveTotal += dayLeaveAmt;
      if (hnLeaveTotal >= 1) break;
    }

    const leaveAmount = Math.min(1, Math.max(0, Number(hnLeaveTotal.toFixed(1))));
    const hnCount = Math.max(0, Number((1 - leaveAmount).toFixed(1)));
    const hnOnLeave = hnCount === 0;
    totalHn += hnCount;
    onDutyDays += hnCount;
    onLeaveDays += leaveAmount;
    perDate.push({ date: dateYmd, hnCount, onLeave: hnOnLeave, leaveAmount });
  }

  return {
    totalHn: Number(totalHn.toFixed(1)),
    onDutyDays: Number(onDutyDays.toFixed(1)),
    onLeaveDays: Number(onLeaveDays.toFixed(1)),
    evaluatedDays: uniqueDates.length,
    perDate,
  };
}
