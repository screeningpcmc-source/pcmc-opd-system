import {
  DailyWorkload,
  WorkShift,
  PREMIUM_CLINIC_GROUP,
  DEFAULT_PREMIUM_SUB_CLINICS,
  isPremiumWorkloadRecord,
  normalizeWorkloadRecord,
  getEffectiveTotalPt,
  isReferralWorkload,
  normalizeReferralData,
  REFERRAL_ITEM_DEFINITIONS,
  getReferralTotalCount,
  getReferralAdmitCount,
  isOffDutyWorkload,
  isOutTimeClosedWorkload,
  formatClosedClinicLabel,
  getWorkloadOffDutyReason,
  getWorkloadOffDutyStaff,
  formatOffDutyStaffSummaryText,
  normalizeWorkloadDateStr,
  normalizeWorkloadShiftStr,
  isExcludedFromCensusReport,
  compareClinicsByReportOrder,
  sortClinicsByReportOrder,
} from '../types';
import { formatThaiFullDate, formatThaiDateTime } from './thaiDate';

export interface RenderCensusJpegOptions {
  workloads: DailyWorkload[];
  date: string;
  shiftFilter?: 'ALL' | WorkShift | string;
  premiumSubClinics?: string[];
  missingInTimeClinics?: string[];
  reportedInTimeCount?: number;
  expectedInTimeCount?: number;
  /** Optional banner heading override (e.g. for after-hours missing clinics) */
  missingSectionTitle?: string;
  /** Optional override when exporting filtered/sorted rows directly from Menu 3 */
  preserveOrder?: boolean;
  /** Optional subtitle notice (e.g. search filter active in Menu 3) */
  filterNote?: string;
  /** Optional full-OPD closure reason (e.g. New Year, Songkran, or custom special closure) */
  opdClosureReason?: string;
}

interface TableRowVisual {
  noText: string;
  clinicText: string;
  badgeText?: string;
  shiftText: string;
  totalPt: string;
  adultPt: string;
  childPt: string;
  admit: string;
  hn: string;
  rn: string;
  pn: string;
  na: string;
  clerk: string;
  sw: string;
  reporter: string;
  note: string;
  kind: 'normal' | 'referralHeader' | 'referralSub' | 'premiumHeader' | 'premiumSub' | 'offDuty';
}

const FONT_FAMILY = '"Sarabun", "Prompt", "Noto Sans Thai", "Tahoma", sans-serif';

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 6
): string[] {
  const raw = String(text || '').replace(/\r\n/g, '\n').trim();
  if (!raw) return [];

  const paragraphs = raw.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmedPara = para.trim();
    if (!trimmedPara) continue;
    const words = trimmedPara.split(/\s+/);
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
        continue;
      }

      if (current) {
        lines.push(current);
        current = '';
        if (lines.length >= maxLines) break;
      }

      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        // Long Thai segment without spaces: wrap character by character cleanly
        let chunk = '';
        for (const ch of Array.from(word)) {
          const nextChunk = chunk + ch;
          if (chunk && ctx.measureText(nextChunk).width > maxWidth) {
            lines.push(chunk);
            chunk = ch;
            if (lines.length >= maxLines) break;
          } else {
            chunk = nextChunk;
          }
        }
        current = chunk;
      }
      if (lines.length >= maxLines) break;
    }

    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    if (lines.length >= maxLines) break;
  }

  if (lines.length > maxLines) {
    return lines.slice(0, maxLines);
  }
  return lines;
}

function buildVisualRows(options: RenderCensusJpegOptions): {
  rows: TableRowVisual[];
  totals: {
    clinicCount: number;
    totalPt: number;
    adultPt: number;
    childPt: number;
    admit: number;
    hn: number;
    rn: number;
    pn: number;
    na: number;
    clerk: number;
    sw: number;
  };
} {
  const shiftFilter = normalizeWorkloadShiftStr(options.shiftFilter || 'ในเวลา 08:00-16:00');
  const targetDateNorm = normalizeWorkloadDateStr(options.date);
  const premiumSubClinics = options.premiumSubClinics || [...DEFAULT_PREMIUM_SUB_CLINICS];
  const filtered = options.workloads.filter((w) => {
    const matchDate = normalizeWorkloadDateStr(w.date) === targetDateNorm;
    const matchShift =
      shiftFilter === 'ALL' || normalizeWorkloadShiftStr(w.shift) === shiftFilter;
    return matchDate && matchShift;
  });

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
      groupMap.set(key, { date: w.date, shift: w.shift, poolRows: [], subRows: [] });
    }
    const grp = groupMap.get(key)!;
    if (w.recordType === 'PREMIUM_POOL') grp.poolRows.push(w);
    else grp.subRows.push(w);
  });

  if (!options.preserveOrder) {
    regularWorkloads.sort((a, b) => {
      const cmp = compareClinicsByReportOrder(a.clinic, b.clinic, premiumSubClinics);
      if (cmp !== 0) return cmp;
      return String(a.shift || '').localeCompare(String(b.shift || ''), 'th');
    });
  }

  const rows: TableRowVisual[] = [];
  let idxCounter = 0;

  let totPt = 0;
  let totAdult = 0;
  let totChild = 0;
  let totAdmit = 0;
  let totHn = 0;
  let totRn = 0;
  let totPn = 0;
  let totNa = 0;
  let totClerk = 0;
  let totSw = 0;

  regularWorkloads.forEach((w) => {
    idxCounter += 1;
    const isRef = isReferralWorkload(w);
    const refData = isRef ? normalizeReferralData(w.referralData) : null;
    const effTotal = isRef && refData ? getReferralTotalCount(refData) : getEffectiveTotalPt(w);
    const effAdmit = isRef && refData ? getReferralAdmitCount(refData) : w.admit || 0;
    const naVal = w.na !== undefined ? w.na : w.pca || 0;
    const offDuty = isOffDutyWorkload(w);
    const closedService = isOutTimeClosedWorkload(w);
    const offStaff = getWorkloadOffDutyStaff(w);
    const offNote = closedService
      ? `${formatClosedClinicLabel(w.clinic)}${w.note ? ` • ${w.note}` : ''}`
      : offDuty
      ? `Off เวร${getWorkloadOffDutyReason(w) ? `: ${getWorkloadOffDutyReason(w)}` : ''}${w.note ? ` • ${w.note}` : ''}`
      : offStaff.length > 0
      ? `Off รายวัน: ${formatOffDutyStaffSummaryText(offStaff)}${w.note ? ` | ${w.note}` : ''}`
      : w.note || '-';

    totPt += effTotal;
    totAdult += w.adultPt || 0;
    totChild += w.childPt || 0;
    totAdmit += effAdmit;
    totHn += w.hn || 0;
    totRn += w.rn || 0;
    totPn += w.pn || 0;
    totNa += naVal;
    totClerk += w.clerk || 0;
    totSw += w.serviceWorker || 0;

    rows.push({
      noText: String(idxCounter),
      clinicText: w.clinic,
      badgeText: isRef
        ? `รวม ${REFERRAL_ITEM_DEFINITIONS.length} รายการ`
        : closedService
        ? 'ปิดให้บริการ'
        : offDuty
        ? 'Off เวร'
        : offStaff.length > 0
        ? `Off รายวัน ${offStaff.length} คน`
        : undefined,
      shiftText: w.shift,
      totalPt: effTotal.toLocaleString(),
      adultPt: (w.adultPt || 0).toLocaleString(),
      childPt: (w.childPt || 0).toLocaleString(),
      admit: effAdmit.toLocaleString(),
      hn: String(w.hn || 0),
      rn: String(w.rn || 0),
      pn: String(w.pn || 0),
      na: String(naVal),
      clerk: String(w.clerk || 0),
      sw: String(w.serviceWorker || 0),
      reporter: w.reporter || '-',
      note: isRef ? (w.note || 'รายละเอียดตามรายการย่อย') : offNote,
      kind: isRef ? 'referralHeader' : offDuty ? 'offDuty' : 'normal',
    });

    if (isRef && refData) {
      REFERRAL_ITEM_DEFINITIONS.forEach((def) => {
        const item = refData[def.key];
        const isAdmitSub = def.key === 'admitPrivate' || def.key === 'admitGeneral';
        rows.push({
          noText: '•',
          clinicText: `↳ ${def.label}`,
          shiftText: w.shift,
          totalPt: String(item.count || 0),
          adultPt: '-',
          childPt: '-',
          admit: isAdmitSub ? String(item.count || 0) : '-',
          hn: '',
          rn: '',
          pn: 'ใช้กำลังคนร่วม (Pooled Staffing)',
          na: '',
          clerk: '',
          sw: '',
          reporter: w.reporter || '-',
          note: item.reason || '-',
          kind: 'referralSub',
        });
      });
    }
  });

  const subOrder = new Map<string, number>();
  premiumSubClinics.forEach((n, i) => subOrder.set(n, i));

  Array.from(groupMap.values()).forEach((grp) => {
    idxCounter += 1;
    const staffSrc = grp.poolRows.length > 0 ? grp.poolRows : grp.subRows;
    const isGroupOffDuty =
      grp.subRows.length === 0 && grp.poolRows.length > 0 && grp.poolRows.every(isOffDutyWorkload);
    const isGroupClosed = isGroupOffDuty && grp.poolRows.some(isOutTimeClosedWorkload);
    const groupOffReason = grp.poolRows.map(getWorkloadOffDutyReason).filter(Boolean).join(', ');
    const groupOffStaff = grp.poolRows.flatMap(getWorkloadOffDutyStaff);

    const sortedSubs = [...grp.subRows].sort((a, b) => {
      const ra = subOrder.has(a.clinic) ? subOrder.get(a.clinic)! : 999;
      const rb = subOrder.has(b.clinic) ? subOrder.get(b.clinic)! : 999;
      if (ra !== rb) return ra - rb;
      return a.clinic.localeCompare(b.clinic, 'th');
    });
    const adultPt = grp.subRows.reduce((s, r) => s + (r.adultPt || 0), 0);
    const childPt = grp.subRows.reduce((s, r) => s + (r.childPt || 0), 0);
    const totalPt = Math.max(
      grp.subRows.reduce((s, r) => s + getEffectiveTotalPt(r), 0),
      adultPt + childPt
    );
    const admit = grp.subRows.reduce((s, r) => s + (r.admit || 0), 0);
    const hn = staffSrc.reduce((s, r) => s + (r.hn || 0), 0);
    const rn = staffSrc.reduce((s, r) => s + (r.rn || 0), 0);
    const pn = staffSrc.reduce((s, r) => s + (r.pn || 0), 0);
    const na = staffSrc.reduce((s, r) => s + (r.na !== undefined ? r.na : r.pca || 0), 0);
    const clerk = staffSrc.reduce((s, r) => s + (r.clerk || 0), 0);
    const sw = staffSrc.reduce((s, r) => s + (r.serviceWorker || 0), 0);
    const reporters = Array.from(new Set([...grp.poolRows, ...grp.subRows].map((r) => r.reporter).filter(Boolean)));
    const notes = Array.from(new Set(grp.poolRows.map((r) => r.note).filter(Boolean)));
    const rawPoolNote = notes.join(' | ');
    const grpNote = isGroupClosed
      ? `${formatClosedClinicLabel(PREMIUM_CLINIC_GROUP)}${rawPoolNote ? ` • ${rawPoolNote}` : ''}`
      : isGroupOffDuty
      ? `Off เวร${groupOffReason ? `: ${groupOffReason}` : ''}${rawPoolNote ? ` • ${rawPoolNote}` : ''}`
      : groupOffStaff.length > 0
      ? `Off รายวัน: ${formatOffDutyStaffSummaryText(groupOffStaff)}${rawPoolNote ? ` | ${rawPoolNote}` : ''}`
      : rawPoolNote || 'กำลังคนรวมทั้งคลินิก';

    totPt += totalPt;
    totAdult += adultPt;
    totChild += childPt;
    totAdmit += admit;
    totHn += hn;
    totRn += rn;
    totPn += pn;
    totNa += na;
    totClerk += clerk;
    totSw += sw;

    rows.push({
      noText: String(idxCounter),
      clinicText: PREMIUM_CLINIC_GROUP,
      badgeText: isGroupClosed
        ? 'ปิดให้บริการ'
        : isGroupOffDuty
        ? 'Off เวร'
        : `รวม ${sortedSubs.length} แผนก`,
      shiftText: grp.shift,
      totalPt: totalPt.toLocaleString(),
      adultPt: adultPt.toLocaleString(),
      childPt: childPt.toLocaleString(),
      admit: admit.toLocaleString(),
      hn: String(hn),
      rn: String(rn),
      pn: String(pn),
      na: String(na),
      clerk: String(clerk),
      sw: String(sw),
      reporter: reporters.join(', ') || '-',
      note: grpNote,
      kind: isGroupOffDuty ? 'offDuty' : 'premiumHeader',
    });

    sortedSubs.forEach((sub) => {
      rows.push({
        noText: '•',
        clinicText: `↳ ${sub.clinic}`,
        shiftText: sub.shift,
        totalPt: getEffectiveTotalPt(sub).toLocaleString(),
        adultPt: (sub.adultPt || 0).toLocaleString(),
        childPt: (sub.childPt || 0).toLocaleString(),
        admit: (sub.admit || 0).toLocaleString(),
        hn: '',
        rn: '',
        pn: 'ใช้กำลังคนร่วม (Pooled Staffing)',
        na: '',
        clerk: '',
        sw: '',
        reporter: sub.reporter || '-',
        note: sub.note || '-',
        kind: 'premiumSub',
      });
    });
  });

  return {
    rows,
    totals: {
      clinicCount: idxCounter,
      totalPt: totPt,
      adultPt: totAdult,
      childPt: totChild,
      admit: totAdmit,
      hn: totHn,
      rn: totRn,
      pn: totPn,
      na: totNa,
      clerk: totClerk,
      sw: totSw,
    },
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Renders the Daily OPD Census Report optimized specifically for LINE mobile chat readability:
 * - Compact 1080px logical width (rendered at 2x Retina sharpness) so text appears ~2.2x larger on phones
 * - Multi-line text wrapping without truncating clinic names, reporters, or notes
 * - Top 4 KPI summary cards for instant glance inside LINE chat
 */
export function renderDailyCensusReportJpegDataUrl(options: RenderCensusJpegOptions): {
  dataUrl: string;
  base64: string;
} {
  const { rows, totals } = buildVisualRows(options);
  const shiftLabel = !options.shiftFilter || options.shiftFilter === 'ALL' ? 'ทุกกะเวลา' : options.shiftFilter;
  const thaiDate = formatThaiFullDate(options.date);
  const printedAt = formatThaiDateTime(new Date().toISOString());

  // 1080px logical width -> crisp, high font-to-width ratio on LINE mobile screens
  const width = 1080;
  const padX = 22;
  const tableWidth = width - padX * 2; // 1036px

  // 13 Smart Columns (sum = 1036px): combines กะเวลา beneath ห้องตรวจ and ผู้รายงาน + หมายเหตุ stacked cleanly
  const cols = [
    { labelTop: 'ที่', labelBot: '', w: 38, align: 'center' as const },
    { labelTop: 'ห้องตรวจ / แผนก', labelBot: '(กะเวลา)', w: 254, align: 'left' as const },
    { labelTop: 'ผู้ป่วย', labelBot: 'รวม', w: 66, align: 'right' as const },
    { labelTop: 'ผู้ใหญ่', labelBot: '', w: 58, align: 'right' as const },
    { labelTop: 'เด็ก', labelBot: '', w: 50, align: 'right' as const },
    { labelTop: 'Admit', labelBot: '', w: 58, align: 'right' as const },
    { labelTop: 'HN', labelBot: '', w: 44, align: 'center' as const },
    { labelTop: 'RN', labelBot: '', w: 46, align: 'center' as const },
    { labelTop: 'PN', labelBot: '', w: 46, align: 'center' as const },
    { labelTop: 'NA', labelBot: '', w: 46, align: 'center' as const },
    { labelTop: 'จนท.', labelBot: 'ทั่วไป', w: 52, align: 'center' as const },
    { labelTop: 'พนง.', labelBot: 'บริการ', w: 52, align: 'center' as const },
    { labelTop: 'ผู้รายงาน /', labelBot: 'หมายเหตุ', w: 226, align: 'left' as const },
  ];

  // Measurement pass using temporary 2d context
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;

  const fontClinic = `bold 17.5px ${FONT_FAMILY}`;
  const fontClinicSub = `bold 15.5px ${FONT_FAMILY}`;
  const fontMeta = `14px ${FONT_FAMILY}`;
  const fontMetaBold = `bold 14.5px ${FONT_FAMILY}`;
  const fontNum = `17px ${FONT_FAMILY}`;
  const fontNumBold = `bold 18px ${FONT_FAMILY}`;
  const fontTotalNum = `bold 19px ${FONT_FAMILY}`;
  const fontReporter = `bold 15px ${FONT_FAMILY}`;
  const fontNote = `14.5px ${FONT_FAMILY}`;

  interface MeasuredRow {
    row: TableRowVisual;
    clinicLines: string[];
    shiftLine: string;
    reporterLines: string[];
    noteLines: string[];
    rowH: number;
  }

  const measuredRows: MeasuredRow[] = rows.map((row) => {
    const isSub = row.kind === 'referralSub' || row.kind === 'premiumSub';
    const clinicTitle = row.badgeText ? `${row.clinicText} [${row.badgeText}]` : row.clinicText;
    mctx.font = isSub ? fontClinicSub : fontClinic;
    const clinicLines = wrapTextLines(mctx, clinicTitle, cols[1].w - 16, 3);
    const shiftLine = isSub ? '' : row.shiftText;

    mctx.font = fontReporter;
    const reporterLines = wrapTextLines(mctx, row.reporter, cols[12].w - 16, 2);

    mctx.font = fontNote;
    const noteText = row.note && row.note !== '-' ? row.note : '';
    const noteLines = noteText ? wrapTextLines(mctx, noteText, cols[12].w - 16, 3) : [];

    const leftContentH =
      clinicLines.length * 22 + (shiftLine ? 19 : 0) + 14;
    const rightContentH =
      reporterLines.length * 20 + (noteLines.length > 0 ? noteLines.length * 19 + 3 : 0) + 14;
    const minH = isSub ? 42 : 52;
    const rowH = Math.max(minH, leftContentH, rightContentH);

    return { row, clinicLines, shiftLine, reporterLines, noteLines, rowH };
  });

  const missingList = Array.isArray(options.missingInTimeClinics)
    ? sortClinicsByReportOrder(
        options.missingInTimeClinics
          .map((c) => String(c || '').trim())
          .filter((c) => Boolean(c) && !isExcludedFromCensusReport(c)),
        options.premiumSubClinics || DEFAULT_PREMIUM_SUB_CLINICS
      )
    : [];
  mctx.font = `16px ${FONT_FAMILY}`;
  const missingTextAll = missingList.map((c, idx) => `${idx + 1}. ${c}`).join('   •   ');
  const missingJoinedLines = missingList.length > 0
    ? wrapTextLines(mctx, missingTextAll, tableWidth - 32, 12)
    : [];
  const missingBannerH =
    missingJoinedLines.length > 0 ? 44 + missingJoinedLines.length * 24 + 16 : 0;

  const headerH = options.filterNote || options.opdClosureReason ? 132 : 114;
  const kpiStripH = 98;
  const colHeaderH = 56;
  const bodyTotalH =
    measuredRows.length === 0
      ? 64
      : measuredRows.reduce((sum, mr) => sum + mr.rowH, 0);
  const totalH = 56;
  const footerH = 104;
  const logicalHeight =
    headerH + kpiStripH + colHeaderH + bodyTotalH + totalH + missingBannerH + footerH + 20;

  // Use 2x pixel density for razor-sharp LINE mobile viewing, capped safely below browser canvas limit
  const dpr = logicalHeight * 2 <= 14000 ? 2 : 1.5;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(logicalHeight * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);

  // Solid crisp white background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, logicalHeight);

  // 1. Hospital Title Header
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0f172a';
  ctx.font = `bold 23px ${FONT_FAMILY}`;
  ctx.fillText(
    'โรงพยาบาลศูนย์การแพทย์ปัญญานันทภิกขุ ชลประทาน มหาวิทยาลัยศรีนครินทรวิโรฒ',
    width / 2,
    30
  );

  ctx.fillStyle = '#1e3a8a';
  ctx.font = `bold 20px ${FONT_FAMILY}`;
  ctx.fillText('รายงานสถิติผู้ป่วยนอกและอัตรากำลังประจำวัน (Daily OPD Census Report)', width / 2, 60);

  ctx.fillStyle = '#334155';
  ctx.font = `600 16.5px ${FONT_FAMILY}`;
  ctx.fillText(
    `วันที่: ${thaiDate}   •   กะเวลา: ${shiftLabel}   •   ส่งเมื่อ: ${printedAt}`,
    width / 2,
    88
  );

  if (options.opdClosureReason) {
    ctx.fillStyle = '#9f1239';
    ctx.font = `bold 15px ${FONT_FAMILY}`;
    ctx.fillText(`ปิดให้บริการทั้ง OPD (ในและนอกเวลาราชการ) • เหตุผล: ${options.opdClosureReason}`, width / 2, 112);
  } else if (options.filterNote) {
    ctx.fillStyle = '#0369a1';
    ctx.font = `600 14.5px ${FONT_FAMILY}`;
    ctx.fillText(options.filterNote, width / 2, 112);
  }

  // 2. Top 4 LINE Quick-Glance KPI Cards
  const kpiTop = headerH - 4;
  const cardGap = 12;
  const cardW = (tableWidth - cardGap * 3) / 4;
  const cardH = 84;
  const nursingSum = totals.rn + totals.pn + totals.na;
  const admitRate = totals.totalPt > 0 ? ((totals.admit / totals.totalPt) * 100).toFixed(2) : '0.00';

  const kpiCards = [
    {
      label: 'ผู้ป่วยนอกรวม',
      value: `${totals.totalPt.toLocaleString()} คน`,
      sub: `ผู้ใหญ่ ${totals.adultPt.toLocaleString()} • เด็ก ${totals.childPt.toLocaleString()}`,
      bg: '#eff6ff',
      border: '#93c5fd',
      labelColor: '#1d4ed8',
      valueColor: '#1e3a8a',
    },
    {
      label: 'ยอดรับไว้รักษา (Admit)',
      value: `${totals.admit.toLocaleString()} เตียง`,
      sub: `Admit Rate ${admitRate}%`,
      bg: '#fef2f2',
      border: '#fca5a5',
      labelColor: '#b91c1c',
      valueColor: '#991b1b',
    },
    {
      label: 'กำลังคนพยาบาล',
      value: `${nursingSum.toFixed(1)} แรง`,
      sub: `RN ${totals.rn.toFixed(1)} • PN ${totals.pn.toFixed(1)} • NA ${totals.na.toFixed(1)}`,
      bg: '#ecfdf5',
      border: '#6ee7b7',
      labelColor: '#047857',
      valueColor: '#064e3b',
    },
    {
      label: 'คลินิกที่รายงานผล',
      value: `${totals.clinicCount} คลินิก`,
      sub: `จนท.ทั่วไป ${totals.clerk.toFixed(1)} • บริการ ${totals.sw.toFixed(1)}`,
      bg: '#f5f3ff',
      border: '#c4b5fd',
      labelColor: '#6d28d9',
      valueColor: '#4c1d95',
    },
  ];

  kpiCards.forEach((card, idx) => {
    const cx = padX + idx * (cardW + cardGap);
    ctx.fillStyle = card.bg;
    drawRoundedRect(ctx, cx, kpiTop, cardW, cardH, 10);
    ctx.fill();
    ctx.strokeStyle = card.border;
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, cx, kpiTop, cardW, cardH, 10);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = card.labelColor;
    ctx.font = `bold 14.5px ${FONT_FAMILY}`;
    ctx.fillText(card.label, cx + 14, kpiTop + 20);

    ctx.fillStyle = card.valueColor;
    ctx.font = `bold 24px ${FONT_FAMILY}`;
    ctx.fillText(card.value, cx + 14, kpiTop + 47);

    ctx.fillStyle = '#334155';
    ctx.font = `600 13.5px ${FONT_FAMILY}`;
    ctx.fillText(card.sub, cx + 14, kpiTop + 70);
  });

  // 3. Table Header
  let curY = kpiTop + cardH + 14;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(padX, curY, tableWidth, colHeaderH);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(padX, curY, tableWidth, colHeaderH);

  // Subtle colored column header highlights
  const colStartX = (idx: number) => padX + cols.slice(0, idx).reduce((s, c) => s + c.w, 0);
  ctx.fillStyle = '#dbeafe';
  ctx.fillRect(colStartX(2) + 1, curY + 1, cols[2].w - 1, colHeaderH - 2);
  ctx.fillStyle = '#fee2e2';
  ctx.fillRect(colStartX(5) + 1, curY + 1, cols[5].w - 1, colHeaderH - 2);
  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(colStartX(7) + 1, curY + 1, cols[7].w - 1, colHeaderH - 2);
  ctx.fillStyle = '#dcfce7';
  ctx.fillRect(colStartX(8) + 1, curY + 1, cols[8].w + cols[9].w - 1, colHeaderH - 2);

  let curX = padX;
  cols.forEach((col, i) => {
    if (i > 0) {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(curX, curY);
      ctx.lineTo(curX, curY + colHeaderH);
      ctx.stroke();
    }

    ctx.fillStyle = i === 2 ? '#1e3a8a' : i === 5 ? '#991b1b' : i === 7 ? '#1d4ed8' : '#0f172a';
    ctx.font = `bold 15px ${FONT_FAMILY}`;
    ctx.textBaseline = 'middle';

    const drawX =
      col.align === 'center'
        ? curX + col.w / 2
        : col.align === 'right'
        ? curX + col.w - 8
        : curX + 10;
    ctx.textAlign = col.align;

    if (col.labelBot) {
      ctx.fillText(col.labelTop, drawX, curY + 19);
      ctx.font = i === 1 ? `600 13.5px ${FONT_FAMILY}` : `bold 14.5px ${FONT_FAMILY}`;
      ctx.fillText(col.labelBot, drawX, curY + 39);
    } else {
      ctx.fillText(col.labelTop, drawX, curY + colHeaderH / 2);
    }
    curX += col.w;
  });

  curY += colHeaderH;

  // 4. Table Rows
  if (measuredRows.length === 0) {
    ctx.fillStyle = options.opdClosureReason ? '#fff1f2' : '#ffffff';
    ctx.fillRect(padX, curY, tableWidth, 64);
    ctx.strokeStyle = options.opdClosureReason ? '#fda4af' : '#94a3b8';
    ctx.lineWidth = 1;
    ctx.strokeRect(padX, curY, tableWidth, 64);
    ctx.fillStyle = options.opdClosureReason ? '#9f1239' : '#64748b';
    ctx.textAlign = 'center';
    ctx.font = `600 18px ${FONT_FAMILY}`;
    ctx.fillText(
      options.opdClosureReason
        ? `ปิดให้บริการทั้ง OPD (ในและนอกเวลาราชการ) — ${options.opdClosureReason}`
        : 'ยังไม่มีข้อมูลบันทึกภาระงานในวันที่และกะเวลาที่เลือก',
      width / 2,
      curY + 32
    );
    curY += 64;
  } else {
    measuredRows.forEach((mr, rIdx) => {
      const { row, clinicLines, shiftLine, reporterLines, noteLines, rowH } = mr;
      const bg =
        row.kind === 'referralHeader'
          ? '#eff6ff'
          : row.kind === 'referralSub'
          ? '#f8fafc'
          : row.kind === 'premiumHeader'
          ? '#fff7ed'
          : row.kind === 'premiumSub'
          ? '#fffbf2'
          : row.kind === 'offDuty'
          ? '#f5f3ff'
          : rIdx % 2 === 1
          ? '#f8fafc'
          : '#ffffff';

      ctx.fillStyle = bg;
      ctx.fillRect(padX, curY, tableWidth, rowH);

      // Highlight key numeric cells slightly
      if (row.kind === 'normal' || row.kind === 'premiumHeader' || row.kind === 'referralHeader') {
        ctx.fillStyle = 'rgba(219, 234, 254, 0.32)';
        ctx.fillRect(colStartX(2), curY, cols[2].w, rowH);
        ctx.fillStyle = 'rgba(254, 226, 226, 0.28)';
        ctx.fillRect(colStartX(5), curY, cols[5].w, rowH);
        ctx.fillStyle = 'rgba(219, 234, 254, 0.25)';
        ctx.fillRect(colStartX(7), curY, cols[7].w, rowH);
      }

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.strokeRect(padX, curY, tableWidth, rowH);

      const isGroupHeader = row.kind === 'referralHeader' || row.kind === 'premiumHeader';
      const isSub = row.kind === 'referralSub' || row.kind === 'premiumSub';

      const simpleVals = [
        row.noText,
        '', // col 1 custom multiline
        row.totalPt,
        row.adultPt,
        row.childPt,
        row.admit,
        row.hn,
        row.rn,
        row.pn,
        row.na,
        row.clerk,
        row.sw,
        '', // col 12 custom multiline
      ];

      let cx = padX;
      cols.forEach((col, cIdx) => {
        if (cIdx > 0 && !(isSub && cIdx >= 7 && cIdx <= 11)) {
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(cx, curY);
          ctx.lineTo(cx, curY + rowH);
          ctx.stroke();
        }

        // Merged pooled staffing banner across HN..SW columns (indices 6..11)
        if (isSub && cIdx === 6) {
          const spanW = cols.slice(6, 12).reduce((s, c) => s + c.w, 0);
          ctx.fillStyle = '#c2410c';
          ctx.font = `italic 600 14.5px ${FONT_FAMILY}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('ใช้กำลังคนร่วม (Pooled Staffing)', cx + spanW / 2, curY + rowH / 2);
          cx += col.w;
          return;
        }
        if (isSub && cIdx > 6 && cIdx <= 11) {
          cx += col.w;
          return;
        }

        // Column 1: Clinic + shift wrapped lines
        if (cIdx === 1) {
          const totalBlockH = clinicLines.length * 22 + (shiftLine ? 18 : 0);
          let lineY = curY + Math.max(8, (rowH - totalBlockH) / 2) + 11;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.font = isSub ? fontClinicSub : fontClinic;
          ctx.fillStyle =
            row.kind === 'offDuty'
              ? '#5b21b6'
              : row.kind === 'referralHeader'
              ? '#1e3a8a'
              : row.kind === 'premiumHeader'
              ? '#9a3412'
              : isSub
              ? '#334155'
              : '#0f172a';
          clinicLines.forEach((lineTxt) => {
            ctx.fillText(lineTxt, cx + 10, lineY);
            lineY += 22;
          });
          if (shiftLine) {
            ctx.font = fontMeta;
            ctx.fillStyle = row.kind === 'offDuty' ? '#6d28d9' : '#475569';
            ctx.fillText(shiftLine, cx + 10, lineY);
          }
          cx += col.w;
          return;
        }

        // Column 12: Reporter + Note stacked cleanly
        if (cIdx === 12) {
          const totalBlockH =
            reporterLines.length * 20 + (noteLines.length > 0 ? noteLines.length * 19 + 2 : 0);
          let lineY = curY + Math.max(8, (rowH - totalBlockH) / 2) + 10;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.font = isSub ? fontNote : fontReporter;
          ctx.fillStyle = isSub ? '#475569' : '#0f172a';
          reporterLines.forEach((lineTxt) => {
            ctx.fillText(lineTxt, cx + 10, lineY);
            lineY += 20;
          });
          if (noteLines.length > 0) {
            lineY += 2;
            ctx.font = fontNote;
            ctx.fillStyle =
              row.kind === 'offDuty'
                ? '#5b21b6'
                : row.kind === 'referralHeader'
                ? '#1e40af'
                : '#334155';
            noteLines.forEach((lineTxt) => {
              ctx.fillText(lineTxt, cx + 10, lineY);
              lineY += 19;
            });
          }
          cx += col.w;
          return;
        }

        const rawVal = simpleVals[cIdx] || '';
        ctx.textBaseline = 'middle';
        if (cIdx === 2) {
          ctx.fillStyle = '#1e3a8a';
          ctx.font = fontNumBold;
        } else if (cIdx === 5 && Number(rawVal.replace(/,/g, '')) > 0) {
          ctx.fillStyle = '#dc2626';
          ctx.font = fontNumBold;
        } else if (cIdx === 7) {
          ctx.fillStyle = '#1d4ed8';
          ctx.font = fontNumBold;
        } else if (cIdx === 0) {
          ctx.fillStyle = isGroupHeader ? '#0f172a' : '#475569';
          ctx.font = isGroupHeader ? fontNumBold : fontMetaBold;
        } else {
          ctx.fillStyle = isGroupHeader ? '#0f172a' : '#1e293b';
          ctx.font = isGroupHeader ? fontNumBold : fontNum;
        }

        if (col.align === 'center') {
          ctx.textAlign = 'center';
          ctx.fillText(rawVal, cx + col.w / 2, curY + rowH / 2);
        } else if (col.align === 'right') {
          ctx.textAlign = 'right';
          ctx.fillText(rawVal, cx + col.w - 8, curY + rowH / 2);
        } else {
          ctx.textAlign = 'left';
          ctx.fillText(rawVal, cx + 10, curY + rowH / 2);
        }
        cx += col.w;
      });

      curY += rowH;
    });
  }

  // 5. Totals Footer Row
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(padX, curY, tableWidth, totalH);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(padX, curY, tableWidth, totalH);

  ctx.fillStyle = '#dbeafe';
  ctx.fillRect(colStartX(2) + 1, curY + 1, cols[2].w - 1, totalH - 2);
  ctx.fillStyle = '#fee2e2';
  ctx.fillRect(colStartX(5) + 1, curY + 1, cols[5].w - 1, totalH - 2);
  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(colStartX(7) + 1, curY + 1, cols[7].w - 1, totalH - 2);
  ctx.fillStyle = '#dcfce7';
  ctx.fillRect(colStartX(8) + 1, curY + 1, cols[8].w + cols[9].w - 1, totalH - 2);

  const totalValues = [
    '',
    `ยอดรวมทั้งสิ้น (${totals.clinicCount} คลินิก)`,
    totals.totalPt.toLocaleString(),
    totals.adultPt.toLocaleString(),
    totals.childPt.toLocaleString(),
    totals.admit.toLocaleString(),
    totals.hn.toFixed(1),
    totals.rn.toFixed(1),
    totals.pn.toFixed(1),
    totals.na.toFixed(1),
    totals.clerk.toFixed(1),
    totals.sw.toFixed(1),
    `กำลังคนพยาบาลรวม: ${nursingSum.toFixed(1)} แรง`,
  ];

  let tx = padX;
  cols.forEach((col, i) => {
    if (i >= 2) {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tx, curY);
      ctx.lineTo(tx, curY + totalH);
      ctx.stroke();
    }

    ctx.textBaseline = 'middle';
    if (i === 1) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0f172a';
      ctx.font = `bold 18px ${FONT_FAMILY}`;
      ctx.fillText(totalValues[1], padX + (cols[0].w + col.w) / 2, curY + totalH / 2);
    } else if (i === 12) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#065f46';
      ctx.font = `bold 16.5px ${FONT_FAMILY}`;
      ctx.fillText(totalValues[12], tx + col.w / 2, curY + totalH / 2);
    } else if (i >= 2) {
      ctx.font = fontTotalNum;
      ctx.fillStyle = i === 5 ? '#991b1b' : i === 2 ? '#1e3a8a' : i === 7 ? '#1d4ed8' : '#0f172a';
      if (col.align === 'right') {
        ctx.textAlign = 'right';
        ctx.fillText(totalValues[i], tx + col.w - 8, curY + totalH / 2);
      } else {
        ctx.textAlign = 'center';
        ctx.fillText(totalValues[i], tx + col.w / 2, curY + totalH / 2);
      }
    }
    tx += col.w;
  });

  // 6. Missing Clinics Banner (if any)
  let postTableY = curY + totalH;
  if (missingJoinedLines.length > 0) {
    const boxTop = postTableY + 14;
    const boxH = 40 + missingJoinedLines.length * 24;
    ctx.fillStyle = '#fffbeb';
    drawRoundedRect(ctx, padX, boxTop, tableWidth, boxH, 8);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, padX, boxTop, tableWidth, boxH, 8);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 17px ${FONT_FAMILY}`;
    ctx.fillStyle = '#92400e';
    const completenessNote =
      typeof options.expectedInTimeCount === 'number' && options.expectedInTimeCount > 0
        ? ` (รายงานแล้ว ${options.reportedInTimeCount ?? 0}/${options.expectedInTimeCount} แผนก)`
        : '';
    const bannerHeading =
      (options.missingSectionTitle || '').trim() ||
      `⏳ แจ้งเตือนแผนกในเวลาราชการที่ยังไม่รายงาน (${missingList.length} แผนก)${completenessNote}:`;
    ctx.fillText(bannerHeading, padX + 16, boxTop + 20);

    ctx.font = `600 16px ${FONT_FAMILY}`;
    ctx.fillStyle = '#78350f';
    missingJoinedLines.forEach((lineTxt, lIdx) => {
      ctx.fillText(lineTxt, padX + 16, boxTop + 46 + lIdx * 24);
    });
    postTableY = boxTop + boxH;
  }

  // 7. Signature lines
  const sigY = postTableY + 56;
  ctx.font = `600 16px ${FONT_FAMILY}`;
  ctx.fillStyle = '#1e293b';
  ctx.textAlign = 'center';
  ctx.fillText('ลงชื่อ ............................................................................', width * 0.27, sigY);
  ctx.fillText('ลงชื่อ ............................................................................', width * 0.73, sigY);
  ctx.font = `14.5px ${FONT_FAMILY}`;
  ctx.fillStyle = '#475569';
  ctx.fillText('(ผู้รวบรวมรายงาน / พยาบาลเวรตรวจการ)', width * 0.27, sigY + 24);
  ctx.fillText('(หัวหน้าหน่วยการพยาบาลผู้ป่วยนอก)', width * 0.73, sigY + 24);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.91);
  const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
  return { dataUrl, base64 };
}
