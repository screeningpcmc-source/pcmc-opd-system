import {
  downloadJpegDataUrl,
  renderOffscreenNodeAsJpegDataUrl,
} from './exportImage';

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const FONT_STACK = '"Sarabun", "Prompt", "Noto Sans Thai", "Tahoma", sans-serif';

export interface ExecJpegHeaderMeta {
  monthIso: string;
  monthFullLabel: string;
  shiftLabel: string;
  scopeNotes?: string;
  generatedAtLabel: string;
}

export interface ExecDailyPoint {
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

export interface ExecMonthlyPoint {
  monthIso: string;
  shortLabel: string;
  fullLabel: string;
  totalPt: number;
  admit: number;
  productivity: number;
  nursingDays: number;
  activeDays: number;
}

export interface ExecClinicRow {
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

export interface ExecWorkforceItem {
  label: string;
  value: number;
  color: string;
  pct: number;
}

export interface ExecLeaveTypeItem {
  leaveType: string;
  days: number;
  count: number;
}

export interface ExecIncompleteItem {
  clinic: string;
  reportedDays: number;
  missingDays: number;
  pct: number;
}

function getProdStatusColor(status: 'high' | 'optimal' | 'low' | 'empty'): {
  text: string;
  bg: string;
  bar: string;
  short: string;
} {
  if (status === 'high') {
    return { text: '#b91c1c', bg: '#fef2f2', bar: '#dc2626', short: 'สูงเกินเกณฑ์' };
  }
  if (status === 'optimal') {
    return { text: '#047857', bg: '#ecfdf5', bar: '#059669', short: 'เหมาะสม' };
  }
  if (status === 'low') {
    return { text: '#b45309', bg: '#fffbeb', bar: '#d97706', short: 'ต่ำกว่าเกณฑ์' };
  }
  return { text: '#64748b', bg: '#f1f5f9', bar: '#94a3b8', short: 'ไม่มีข้อมูล' };
}

function prodColorFromValue(prod: number): string {
  if (prod <= 0) return '#64748b';
  if (prod < 85) return '#b45309';
  if (prod <= 115) return '#047857';
  return '#b91c1c';
}

function buildHeaderHtml(title: string, subtitle: string, meta: ExecJpegHeaderMeta): string {
  const scopeExtra = meta.scopeNotes ? ` • ${esc(meta.scopeNotes)}` : '';
  return `
    <div style="border-bottom:3px solid #0f766e;padding-bottom:16px;margin-bottom:20px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px;">
        <div style="font-size:15px;font-weight:700;color:#0f766e;letter-spacing:0.01em;">
          โรงพยาบาลศูนย์การแพทย์ปัญญานันทภิกขุ ชลประทาน • กลุ่มงานการพยาบาลผู้ป่วยนอก (OPD)
        </div>
        <div style="font-size:14px;font-weight:700;color:#334155;background:#f1f5f9;padding:4px 12px;border-radius:8px;white-space:nowrap;">
          แดชบอร์ดผู้บริหาร
        </div>
      </div>
      <div style="font-size:29px;font-weight:800;color:#0f172a;line-height:1.25;">${esc(title)}</div>
      <div style="font-size:17px;font-weight:600;color:#334155;margin-top:6px;line-height:1.4;">
        ประจำเดือน ${esc(meta.monthFullLabel)} • ${esc(meta.shiftLabel)}${scopeExtra}
      </div>
      ${
        subtitle
          ? `<div style="font-size:15px;color:#64748b;margin-top:4px;line-height:1.4;">${esc(subtitle)}</div>`
          : ''
      }
    </div>
  `;
}

function buildFooterHtml(meta: ExecJpegHeaderMeta, note?: string): string {
  return `
    <div style="margin-top:20px;padding-top:12px;border-top:1.5px solid #e2e8f0;display:flex;align-items:center;justify-content:space-between;gap:16px;font-size:13.5px;color:#64748b;">
      <div style="line-height:1.35;">${note ? esc(note) : 'สรุปจากระบบบริหารจัดการภาระงานและ Productivity (PCMC OPD)'}</div>
      <div style="white-space:nowrap;font-weight:600;">ข้อมูล ณ ${esc(meta.generatedAtLabel)}</div>
    </div>
  `;
}

function createWrap(widthPx: number): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.style.fontFamily = FONT_STACK;
  wrap.style.background = '#ffffff';
  wrap.style.color = '#0f172a';
  wrap.style.padding = '28px 32px';
  wrap.style.boxSizing = 'border-box';
  wrap.style.width = `${widthPx}px`;
  return wrap;
}

function kpiBoxHtml(label: string, value: string, sub?: string, color = '#0f172a'): string {
  return `
    <div style="flex:1;background:#f8fafc;border:1.5px solid #e2e8f0;border-radius:14px;padding:14px 16px;">
      <div style="font-size:14.5px;font-weight:700;color:#475569;margin-bottom:4px;">${esc(label)}</div>
      <div style="font-size:28px;font-weight:800;color:${color};line-height:1.2;font-variant-numeric:tabular-nums;">${esc(value)}</div>
      ${sub ? `<div style="font-size:13.5px;color:#64748b;margin-top:4px;font-variant-numeric:tabular-nums;">${esc(sub)}</div>` : ''}
    </div>
  `;
}

/* -------------------------------------------------------------------------- */
/* 1. แนวโน้มผู้ป่วยนอกรายวัน (Daily Patient Volume Trend)                    */
/* -------------------------------------------------------------------------- */

export async function exportExecDailyTrendLineJpeg(params: {
  meta: ExecJpegHeaderMeta;
  dailyPoints: ExecDailyPoint[];
  totalPt: number;
  avgPtPerDay: number;
  totalAdmit: number;
  avgProductivity: number;
}): Promise<void> {
  const widthPx = 940;
  const pts = params.dailyPoints;
  const maxPt = Math.max(10, ...pts.map((p) => p.totalPt));
  const peak = pts.reduce<ExecDailyPoint | null>(
    (best, cur) => (!best || cur.totalPt > best.totalPt ? cur : best),
    null
  );
  const workPts = pts.filter((p) => !p.isWeekendOrHoliday && p.totalPt > 0);
  const lowWork = workPts.reduce<ExecDailyPoint | null>(
    (best, cur) => (!best || cur.totalPt < best.totalPt ? cur : best),
    null
  );

  const svgW = 876;
  const showRotatedLabels = pts.length > 18;
  const svgH = showRotatedLabels ? 406 : 380;
  const padL = 68;
  const padR = 24;
  const padT = showRotatedLabels ? 64 : 38;
  const padB = 54;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const step = pts.length > 0 ? plotW / pts.length : plotW;
  const barW = Math.min(34, Math.max(10, step * 0.68));
  const yTicks = [0, 0.25, 0.5, 0.75, 1];

  const gridLines = yTicks
    .map((f) => {
      const y = padT + plotH - f * plotH;
      const val = Math.round(maxPt * f);
      return `
        <line x1="${padL}" x2="${svgW - padR}" y1="${y}" y2="${y}" stroke="${f === 0 ? '#64748b' : '#e2e8f0'}" stroke-width="${f === 0 ? 1.5 : 1}" />
        <text x="${padL - 10}" y="${y + 5}" text-anchor="end" font-size="14" font-weight="600" fill="#475569">${val.toLocaleString()}</text>
      `;
    })
    .join('');

  const barsSvg = pts
    .map((p, idx) => {
      const cx = padL + step * idx + step / 2;
      const bh = maxPt > 0 ? Math.max(p.totalPt > 0 ? 4 : 0, (p.totalPt / maxPt) * plotH) : 0;
      const by = padT + plotH - bh;
      const fill = p.isWeekendOrHoliday ? '#94a3b8' : '#0f766e';
      const isPeak = peak && p.date === peak.date;
      const barColor = isPeak ? '#0f172a' : fill;
      const showRotated = pts.length > 18;
      const valLabel =
        p.totalPt > 0
          ? showRotated
            ? `<text x="${cx + 4}" y="${by - 6}" font-size="11.5" font-weight="700" fill="${isPeak ? '#0f172a' : '#334155'}" text-anchor="start" transform="rotate(-60 ${cx + 4} ${by - 6})">${p.totalPt.toLocaleString()}</text>`
            : `<text x="${cx}" y="${by - 8}" font-size="13" font-weight="700" fill="${isPeak ? '#0f172a' : '#334155'}" text-anchor="middle">${p.totalPt.toLocaleString()}</text>`
          : '';
      return `
        <rect x="${cx - barW / 2}" y="${by}" width="${barW}" height="${bh}" rx="4" fill="${barColor}" />
        ${valLabel}
        <text x="${cx}" y="${padT + plotH + 22}" font-size="13.5" font-weight="${isPeak ? '800' : '600'}" fill="${p.isWeekendOrHoliday ? '#64748b' : '#0f172a'}" text-anchor="middle">${p.dayNum}</text>
      `;
    })
    .join('');

  const dataUrl = await renderOffscreenNodeAsJpegDataUrl(() => {
    const wrap = createWrap(widthPx);
    wrap.innerHTML = `
      ${buildHeaderHtml(
        'แนวโน้มผู้ป่วยนอกรายวัน',
        `สรุปยอดผู้รับบริการรายวัน ตลอดเดือน ${params.meta.monthFullLabel}`,
        params.meta
      )}
      <div style="display:flex;gap:14px;margin-bottom:20px;">
        ${kpiBoxHtml('ผู้ป่วยรวมทั้งเดือน', `${params.totalPt.toLocaleString()} ราย`, `${pts.length} วันที่มีข้อมูล`)}
        ${kpiBoxHtml('เฉลี่ยต่อวัน', `${params.avgPtPerDay.toFixed(1)} ราย/วัน`, `Admit รวม ${params.totalAdmit.toLocaleString()} ราย`)}
        ${kpiBoxHtml('สูงสุดในวันเดียว', peak ? `${peak.totalPt.toLocaleString()} ราย` : '-', peak ? `วันที่ ${peak.dayNum}` : '')}
        ${kpiBoxHtml('Productivity เฉลี่ย', `${params.avgProductivity.toFixed(1)}%`, 'เกณฑ์ 85%–115%', prodColorFromValue(params.avgProductivity))}
      </div>
      <div style="border:1.5px solid #e2e8f0;border-radius:16px;padding:16px 14px 10px 14px;background:#ffffff;">
        <svg viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" style="display:block;font-family:${FONT_STACK};">
          ${gridLines}
          ${barsSvg}
          <text x="${padL + plotW / 2}" y="${svgH - 8}" text-anchor="middle" font-size="14" font-weight="700" fill="#475569">วันที่ของเดือน</text>
        </svg>
        <div style="display:flex;align-items:center;justify-content:center;gap:24px;margin-top:6px;padding-top:10px;border-top:1px solid #f1f5f9;font-size:14.5px;color:#334155;font-weight:600;">
          <span style="display:inline-flex;align-items:center;gap:7px;"><span style="width:14px;height:14px;background:#0f766e;border-radius:3px;display:inline-block;"></span>วันทำการปกติ</span>
          <span style="display:inline-flex;align-items:center;gap:7px;"><span style="width:14px;height:14px;background:#0f172a;border-radius:3px;display:inline-block;"></span>วันที่ผู้ป่วยสูงสุด</span>
          <span style="display:inline-flex;align-items:center;gap:7px;"><span style="width:14px;height:14px;background:#94a3b8;border-radius:3px;display:inline-block;"></span>วันหยุดเสาร์–อาทิตย์ / นักขัตฤกษ์</span>
        </div>
      </div>
      ${
        peak || lowWork
          ? `<div style="margin-top:16px;background:#f8fafc;border:1.5px solid #e2e8f0;border-radius:12px;padding:12px 18px;display:flex;justify-content:space-between;gap:16px;font-size:15.5px;color:#334155;font-variant-numeric:tabular-nums;">
              <div><strong>วันที่สูงสุด:</strong> ${peak ? `วันที่ ${peak.dayNum} (${peak.totalPt.toLocaleString()} ราย · Admit ${peak.admit} · Prod ${peak.productivity.toFixed(1)}%)` : '-'}</div>
              <div><strong>วันทำการต่ำสุด:</strong> ${lowWork ? `วันที่ ${lowWork.dayNum} (${lowWork.totalPt.toLocaleString()} ราย)` : '-'}</div>
            </div>`
          : ''
      }
      ${buildFooterHtml(params.meta)}
    `;
    return wrap;
  }, widthPx, 0.93);

  downloadJpegDataUrl(dataUrl, `OPD_Exec_1_แนวโน้มรายวัน_${params.meta.monthIso}.jpeg`);
}

/* -------------------------------------------------------------------------- */
/* 2. แนวโน้มย้อนหลัง 6 เดือน (6-Month Trend)                                 */
/* -------------------------------------------------------------------------- */

export async function exportExecMonthlyTrendLineJpeg(params: {
  meta: ExecJpegHeaderMeta;
  monthlyPoints: ExecMonthlyPoint[];
}): Promise<void> {
  const widthPx = 940;
  const pts = params.monthlyPoints;
  const maxPt = Math.max(10, ...pts.map((p) => p.totalPt));
  const maxProd = Math.max(
    140,
    Math.ceil((Math.max(...pts.map((p) => p.productivity), 120) + 15) / 20) * 20
  );

  const svgW = 876;
  const svgH = 374;
  const padL = 74;
  const padR = 64;
  const padT = 48;
  const padB = 48;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const step = pts.length > 0 ? plotW / pts.length : plotW;
  const barW = Math.min(72, step * 0.56);

  const yForPt = (v: number) => padT + plotH - (maxPt > 0 ? (v / maxPt) * plotH : 0);
  const yForProd = (p: number) => padT + plotH - Math.min(1, Math.max(0, p / maxProd)) * plotH;

  const y115 = yForProd(115);
  const y85 = yForProd(85);
  const linePts: string[] = [];

  const barSvgs = pts
    .map((m, idx) => {
      const cx = padL + step * idx + step / 2;
      const by = yForPt(m.totalPt);
      const bh = padT + plotH - by;
      const isCur = m.monthIso === params.meta.monthIso;
      if (m.totalPt > 0) linePts.push(`${cx},${yForProd(m.productivity)}`);
      const barValLabel =
        m.totalPt > 0
          ? bh >= 32
            ? `<text x="${cx}" y="${by + 22}" text-anchor="middle" font-size="13.5" font-weight="800" fill="${isCur ? '#ffffff' : '#1e293b'}">${m.totalPt.toLocaleString()}</text>`
            : `<text x="${cx}" y="${Math.max(padT + 12, by - 7)}" text-anchor="middle" font-size="13" font-weight="800" fill="#1e293b">${m.totalPt.toLocaleString()}</text>`
          : '';
      return `
        <rect x="${cx - barW / 2}" y="${by}" width="${barW}" height="${Math.max(m.totalPt > 0 ? 4 : 0, bh)}" rx="6" fill="${isCur ? '#0f766e' : '#cbd5e1'}" />
        ${barValLabel}
        <text x="${cx}" y="${padT + plotH + 28}" text-anchor="middle" font-size="15.5" font-weight="${isCur ? '800' : '600'}" fill="${isCur ? '#0f172a' : '#475569'}">${esc(m.shortLabel)}</text>
      `;
    })
    .join('');

  const dotSvgs = pts
    .map((m, idx) => {
      if (m.totalPt <= 0) return '';
      const cx = padL + step * idx + step / 2;
      const py = yForProd(m.productivity);
      const pColor = prodColorFromValue(m.productivity);
      const pillY = Math.max(4, py - 30);
      return `
        <circle cx="${cx}" cy="${py}" r="7" fill="#ffffff" stroke="#0f172a" stroke-width="3" />
        <rect x="${cx - 32}" y="${pillY}" width="64" height="22" rx="5" fill="#0f172a" />
        <text x="${cx}" y="${pillY + 16}" text-anchor="middle" font-size="13" font-weight="800" fill="#ffffff">${m.productivity.toFixed(1)}%</text>
        <circle cx="${cx}" cy="${py}" r="3" fill="${pColor}" />
      `;
    })
    .join('');

  const tableRows = pts
    .map((m, idx) => {
      const isCur = m.monthIso === params.meta.monthIso;
      const bg = isCur ? '#f0fdfa' : idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      const pColor = prodColorFromValue(m.productivity);
      return `
        <tr style="background:${bg};">
          <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:16px;font-weight:${isCur ? '800' : '600'};color:#0f172a;">
            ${esc(m.fullLabel)}${isCur ? ' <span style="color:#0f766e;font-size:13.5px;">(เดือนที่เลือก)</span>' : ''}
          </td>
          <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:16.5px;font-weight:700;font-variant-numeric:tabular-nums;">
            ${m.totalPt > 0 ? m.totalPt.toLocaleString() : '-'}
          </td>
          <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:16px;font-variant-numeric:tabular-nums;">
            ${m.totalPt > 0 ? m.admit.toLocaleString() : '-'}
          </td>
          <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:16px;font-variant-numeric:tabular-nums;">
            ${m.totalPt > 0 ? m.nursingDays.toFixed(1) : '-'}
          </td>
          <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:17px;font-weight:800;color:${pColor};font-variant-numeric:tabular-nums;">
            ${m.totalPt > 0 ? `${m.productivity.toFixed(1)}%` : '-'}
          </td>
        </tr>
      `;
    })
    .join('');

  const dataUrl = await renderOffscreenNodeAsJpegDataUrl(() => {
    const wrap = createWrap(widthPx);
    wrap.innerHTML = `
      ${buildHeaderHtml(
        'แนวโน้มย้อนหลัง 6 เดือน',
        'เปรียบเทียบจำนวนผู้ป่วยนอกรวม (แท่ง) และ Productivity เฉลี่ย (เส้น) เทียบเกณฑ์มาตรฐาน 85%–115%',
        params.meta
      )}
      <div style="border:1.5px solid #e2e8f0;border-radius:16px;padding:14px 12px 10px 12px;margin-bottom:18px;">
        <svg viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" style="display:block;font-family:${FONT_STACK};">
          <rect x="${padL}" y="${y115}" width="${plotW}" height="${Math.max(0, y85 - y115)}" fill="#ecfdf5" opacity="0.9" />
          <line x1="${padL}" x2="${svgW - padR}" y1="${y115}" y2="${y115}" stroke="#059669" stroke-dasharray="5 4" stroke-width="1.5" />
          <line x1="${padL}" x2="${svgW - padR}" y1="${y85}" y2="${y85}" stroke="#059669" stroke-dasharray="5 4" stroke-width="1.5" />
          <text x="${svgW - padR + 8}" y="${y115 + 5}" font-size="13.5" font-weight="800" fill="#047857">115%</text>
          <text x="${svgW - padR + 8}" y="${y85 + 5}" font-size="13.5" font-weight="800" fill="#047857">85%</text>

          <line x1="${padL}" x2="${svgW - padR}" y1="${padT + plotH}" y2="${padT + plotH}" stroke="#64748b" stroke-width="1.5" />
          <line x1="${padL}" x2="${svgW - padR}" y1="${padT + plotH / 2}" y2="${padT + plotH / 2}" stroke="#e2e8f0" stroke-width="1" />
          <text x="${padL - 10}" y="${padT + plotH + 5}" text-anchor="end" font-size="13.5" font-weight="600" fill="#475569">0</text>
          <text x="${padL - 10}" y="${padT + plotH / 2 + 5}" text-anchor="end" font-size="13.5" font-weight="600" fill="#475569">${Math.round(maxPt / 2).toLocaleString()}</text>
          <text x="${padL - 10}" y="${padT + 5}" text-anchor="end" font-size="13.5" font-weight="600" fill="#475569">${maxPt.toLocaleString()}</text>

          ${barSvgs}
          ${
            linePts.length > 1
              ? `<polyline fill="none" stroke="#0f172a" stroke-width="3" stroke-linejoin="round" points="${linePts.join(' ')}" />`
              : ''
          }
          ${dotSvgs}
        </svg>
        <div style="display:flex;align-items:center;justify-content:center;gap:22px;margin-top:4px;padding-top:10px;border-top:1px solid #f1f5f9;font-size:14px;font-weight:600;color:#334155;">
          <span style="display:inline-flex;align-items:center;gap:7px;"><span style="width:14px;height:14px;background:#0f766e;border-radius:3px;display:inline-block;"></span>ผู้ป่วยเดือนปัจจุบัน</span>
          <span style="display:inline-flex;align-items:center;gap:7px;"><span style="width:14px;height:14px;background:#cbd5e1;border-radius:3px;display:inline-block;"></span>เดือนก่อนหน้า</span>
          <span style="display:inline-flex;align-items:center;gap:7px;"><span style="width:18px;height:3px;background:#0f172a;display:inline-block;"></span>Productivity (%)</span>
          <span style="display:inline-flex;align-items:center;gap:7px;"><span style="width:14px;height:14px;background:#ecfdf5;border:1.5px dashed #059669;border-radius:3px;display:inline-block;"></span>เกณฑ์ 85%–115%</span>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;border:1.5px solid #cbd5e1;border-radius:12px;overflow:hidden;">
        <thead>
          <tr style="background:#0f172a;color:#ffffff;">
            <th style="padding:11px 14px;text-align:left;font-size:15.5px;font-weight:700;">เดือน</th>
            <th style="padding:11px 14px;text-align:right;font-size:15.5px;font-weight:700;">ผู้ป่วยรวม (ราย)</th>
            <th style="padding:11px 14px;text-align:right;font-size:15.5px;font-weight:700;">Admit (ราย)</th>
            <th style="padding:11px 14px;text-align:right;font-size:15.5px;font-weight:700;">กำลังคนรวม (แรง)</th>
            <th style="padding:11px 14px;text-align:right;font-size:15.5px;font-weight:700;">Productivity</th>
          </tr>
        </thead>
        <tbody>${tableRows}</tbody>
      </table>
      ${buildFooterHtml(params.meta)}
    `;
    return wrap;
  }, widthPx, 0.93);

  downloadJpegDataUrl(dataUrl, `OPD_Exec_2_แนวโน้ม6เดือน_${params.meta.monthIso}.jpeg`);
}

/* -------------------------------------------------------------------------- */
/* 3. เปรียบเทียบรายหน่วยงาน (Clinic Comparison)                              */
/* -------------------------------------------------------------------------- */

export async function exportExecClinicCompareLineJpeg(params: {
  meta: ExecJpegHeaderMeta;
  rows: ExecClinicRow[];
  mode: 'patients' | 'productivity' | 'canonical';
}): Promise<void> {
  const widthPx = 940;
  const isProdMode = params.mode === 'productivity';
  const modeLabel =
    params.mode === 'patients'
      ? 'เรียงตามจำนวนผู้ป่วย'
      : params.mode === 'productivity'
      ? 'เรียงตาม Productivity (%)'
      : 'เรียงตามลำดับ 17 หน่วยงานมาตรฐาน';

  const maxPt = Math.max(1, ...params.rows.map((r) => r.totalPt));
  const maxProd = Math.max(
    140,
    ...params.rows.map((r) => Math.ceil((r.productivity + 10) / 10) * 10)
  );
  const ref85 = (85 / maxProd) * 100;
  const ref115 = (115 / maxProd) * 100;

  const rowHtml = params.rows
    .map((r, idx) => {
      const val = isProdMode ? r.productivity : r.totalPt;
      const maxV = isProdMode ? maxProd : maxPt;
      const pct = maxV > 0 ? Math.min(100, (val / maxV) * 100) : 0;
      const st = getProdStatusColor(r.status);
      const barBg = isProdMode ? st.bar : '#0f766e';
      const rightText = isProdMode
        ? `<div style="font-size:17px;font-weight:800;color:${st.text};line-height:1.2;">${r.productivity.toFixed(1)}%</div><div style="font-size:13px;font-weight:600;color:${st.text};">${st.short}</div>`
        : `<div style="font-size:17px;font-weight:800;color:#0f172a;line-height:1.2;">${r.totalPt.toLocaleString()} ราย</div><div style="font-size:13.5px;font-weight:700;color:${st.text};">Prod ${r.productivity.toFixed(1)}%</div>`;

      return `
        <div style="display:flex;align-items:center;gap:14px;padding:10px 12px;background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};border-bottom:1px solid #e2e8f0;">
          <div style="width:28px;text-align:right;font-size:15.5px;font-weight:700;color:#64748b;font-variant-numeric:tabular-nums;flex-shrink:0;">${idx + 1}.</div>
          <div style="width:255px;font-size:16.5px;font-weight:700;color:#0f172a;line-height:1.3;flex-shrink:0;">${esc(r.clinicName)}</div>
          <div style="flex:1;position:relative;height:24px;background:#e2e8f0;border-radius:7px;overflow:hidden;">
            ${
              isProdMode
                ? `<div style="position:absolute;top:0;bottom:0;left:${ref85}%;border-left:2px dashed #047857;z-index:2;"></div>
                   <div style="position:absolute;top:0;bottom:0;left:${ref115}%;border-left:2px dashed #b91c1c;z-index:2;"></div>`
                : ''
            }
            <div style="height:100%;width:${Math.max(val > 0 ? 2 : 0, pct)}%;background:${barBg};border-radius:7px;"></div>
          </div>
          <div style="width:142px;text-align:right;font-variant-numeric:tabular-nums;flex-shrink:0;">
            ${rightText}
          </div>
        </div>
      `;
    })
    .join('');

  const dataUrl = await renderOffscreenNodeAsJpegDataUrl(() => {
    const wrap = createWrap(widthPx);
    wrap.innerHTML = `
      ${buildHeaderHtml(
        `เปรียบเทียบรายหน่วยงาน (${params.rows.length} หน่วยงาน)`,
        `${modeLabel} • รวมกำลังคนศูนย์ปัญญาภิรมย์เป็นหน่วยงานเดียว และไม่รวมหัวหน้าหน่วย OPD`,
        params.meta
      )}
      <div style="border:1.5px solid #cbd5e1;border-radius:14px;overflow:hidden;">
        ${rowHtml || `<div style="padding:36px;text-align:center;font-size:18px;color:#64748b;">ไม่มีข้อมูลหน่วยงานในเดือนนี้</div>`}
      </div>
      <div style="margin-top:14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:22px;font-size:14.5px;font-weight:700;">
        <span style="color:#b91c1c;">● สีแดง: ภาระงานสูง (&gt; 115%)</span>
        <span style="color:#047857;">● สีเขียว: เหมาะสม (85% – 115%)</span>
        <span style="color:#b45309;">● สีส้ม: ต่ำกว่าเกณฑ์ (&lt; 85%)</span>
      </div>
      ${buildFooterHtml(params.meta)}
    `;
    return wrap;
  }, widthPx, 0.93);

  downloadJpegDataUrl(dataUrl, `OPD_Exec_3_เปรียบเทียบรายหน่วยงาน_${params.meta.monthIso}.jpeg`);
}

/* -------------------------------------------------------------------------- */
/* 4. สัดส่วนกำลังคน & สรุปวันลา / OT                                         */
/* -------------------------------------------------------------------------- */

export async function exportExecWorkforceLeaveOtLineJpeg(params: {
  meta: ExecJpegHeaderMeta;
  totalStaffForce: number;
  skillMixRn: number;
  activeStaffCount: number;
  workforceItems: ExecWorkforceItem[];
  leaveTotalDays: number;
  leaveTotalRecords: number;
  leaveTopTypes: ExecLeaveTypeItem[];
  otTotalCost: number;
  otTotalHours: number;
  otShiftsCount: number;
  otInternalCount: number;
  otExternalCount: number;
}): Promise<void> {
  const widthPx = 940;

  const stackedSegs = params.workforceItems
    .filter((it) => it.pct > 0)
    .map(
      (it) =>
        `<div style="width:${it.pct}%;background:${it.color};height:100%;"></div>`
    )
    .join('');

  const wfLegend = params.workforceItems
    .map(
      (it) => `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
        <span style="display:inline-flex;align-items:center;gap:10px;font-size:16px;font-weight:700;color:#1e293b;">
          <span style="width:14px;height:14px;border-radius:4px;background:${it.color};display:inline-block;flex-shrink:0;"></span>
          ${esc(it.label)}
        </span>
        <span style="font-size:16.5px;font-weight:800;color:#0f172a;font-variant-numeric:tabular-nums;">
          ${it.value.toFixed(1)} <span style="font-size:14px;font-weight:600;color:#64748b;">(${it.pct.toFixed(1)}%)</span>
        </span>
      </div>
    `
    )
    .join('');

  const leaveBars =
    params.leaveTopTypes.length === 0
      ? `<div style="padding:20px;text-align:center;font-size:16px;color:#64748b;background:#f8fafc;border-radius:10px;">ไม่มีข้อมูลการลาในเดือนนี้</div>`
      : params.leaveTopTypes
          .map((lv) => {
            const pct = params.leaveTotalDays > 0 ? (lv.days / params.leaveTotalDays) * 100 : 0;
            return `
              <div style="margin-bottom:12px;">
                <div style="display:flex;justify-content:space-between;font-size:16px;margin-bottom:5px;font-variant-numeric:tabular-nums;">
                  <span style="font-weight:700;color:#1e293b;">${esc(lv.leaveType)}</span>
                  <span style="font-weight:800;color:#0f172a;">${lv.days.toFixed(1)} วัน <span style="font-weight:600;color:#64748b;">(${lv.count} รายการ • ${pct.toFixed(1)}%)</span></span>
                </div>
                <div style="height:14px;width:100%;background:#e2e8f0;border-radius:7px;overflow:hidden;">
                  <div style="height:100%;width:${Math.max(2, pct)}%;background:#334155;border-radius:7px;"></div>
                </div>
              </div>
            `;
          })
          .join('');

  const dataUrl = await renderOffscreenNodeAsJpegDataUrl(() => {
    const wrap = createWrap(widthPx);
    wrap.innerHTML = `
      ${buildHeaderHtml(
        'สัดส่วนกำลังคน & สรุปวันลา / OT',
        'การกระจายกำลังคนแยกตามวิชาชีพ ประเภทการลาหลัก และสรุปเวรนอกเวลา (OT)',
        params.meta
      )}
      <div style="display:flex;gap:14px;margin-bottom:22px;">
        ${kpiBoxHtml('กำลังคนรวมที่ขึ้นเวร', `${params.totalStaffForce.toFixed(1)} แรง`, `บุคลากรปฏิบัติงาน ${params.activeStaffCount} คน`)}
        ${kpiBoxHtml('Skill Mix RN', `${params.skillMixRn.toFixed(1)}%`, 'สัดส่วนพยาบาลวิชาชีพ', '#0f766e')}
        ${kpiBoxHtml('วันลาสะสม', `${params.leaveTotalDays.toFixed(1)} วัน`, `${params.leaveTotalRecords} รายการ`)}
        ${kpiBoxHtml('ค่าตอบแทน OT ประมาณการ', `${params.otTotalCost.toLocaleString()} บาท`, `${params.otTotalHours.toFixed(1)} ชม. • ${params.otShiftsCount} เวร`)}
      </div>

      <div style="border:1.5px solid #cbd5e1;border-radius:16px;padding:20px;margin-bottom:18px;">
        <div style="font-size:19px;font-weight:800;color:#0f172a;margin-bottom:14px;">สัดส่วนกำลังคนแยกตามวิชาชีพ</div>
        <div style="height:28px;width:100%;border-radius:10px;overflow:hidden;display:flex;background:#e2e8f0;margin-bottom:16px;">
          ${stackedSegs}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          ${wfLegend}
        </div>
      </div>

      <div style="border:1.5px solid #cbd5e1;border-radius:16px;padding:20px;">
        <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:14px;">
          <div style="font-size:19px;font-weight:800;color:#0f172a;">สรุปประเภทการลาหลัก</div>
          <div style="font-size:15.5px;font-weight:700;color:#475569;font-variant-numeric:tabular-nums;">รวม ${params.leaveTotalDays.toFixed(1)} วัน (${params.leaveTotalRecords} รายการ)</div>
        </div>
        ${leaveBars}
        <div style="margin-top:16px;padding-top:14px;border-top:1.5px solid #e2e8f0;display:flex;justify-content:space-between;gap:16px;font-size:16.5px;color:#334155;font-variant-numeric:tabular-nums;">
          <div><strong>เวร OT ใน OPD:</strong> <span style="font-weight:800;color:#0f172a;">${params.otInternalCount} เวร</span></div>
          <div><strong>นอก OPD / มาช่วย:</strong> <span style="font-weight:800;color:#0f172a;">${params.otExternalCount} เวร</span></div>
          <div><strong>ชั่วโมง OT รวม:</strong> <span style="font-weight:800;color:#0f766e;">${params.otTotalHours.toFixed(1)} ชม.</span></div>
        </div>
      </div>
      ${buildFooterHtml(params.meta, 'ค่าตอบแทน OT เป็นยอดประมาณการจากอัตราต่อชั่วโมงที่ตั้งค่าไว้ในระบบ')}
    `;
    return wrap;
  }, widthPx, 0.93);

  downloadJpegDataUrl(dataUrl, `OPD_Exec_4_กำลังคน_วันลา_OT_${params.meta.monthIso}.jpeg`);
}

/* -------------------------------------------------------------------------- */
/* 5. ความครบถ้วนการรายงาน & หน่วยงานที่ต้องติดตาม                           */
/* -------------------------------------------------------------------------- */

export async function exportExecCompletenessLineJpeg(params: {
  meta: ExecJpegHeaderMeta;
  expectedCount: number;
  elapsedWorkdays: number;
  overallPct: number;
  overloadedClinics: ExecClinicRow[];
  incompleteClinics: ExecIncompleteItem[];
}): Promise<void> {
  const widthPx = 940;
  const meterColor =
    params.overallPct >= 95 ? '#059669' : params.overallPct >= 80 ? '#d97706' : '#dc2626';
  const completeCount = Math.max(0, params.expectedCount - params.incompleteClinics.length);

  const overloadedHtml =
    params.overloadedClinics.length === 0
      ? `<div style="padding:18px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:12px;font-size:16.5px;font-weight:700;color:#047857;">ไม่มีหน่วยงานที่ภาระงานสูงเกินเกณฑ์มาตรฐาน (&gt; 115%) ในเดือนนี้</div>`
      : `<table style="width:100%;border-collapse:collapse;border:1px solid #fecaca;border-radius:10px;overflow:hidden;">
          <thead>
            <tr style="background:#fef2f2;color:#991b1b;">
              <th style="padding:10px 14px;text-align:left;font-size:15px;font-weight:700;">หน่วยงาน</th>
              <th style="padding:10px 14px;text-align:right;font-size:15px;font-weight:700;">เฉลี่ย/วัน</th>
              <th style="padding:10px 14px;text-align:right;font-size:15px;font-weight:700;">Productivity</th>
            </tr>
          </thead>
          <tbody>
            ${params.overloadedClinics
              .slice()
              .sort((a, b) => b.productivity - a.productivity)
              .map(
                (r, idx) => `
                  <tr style="background:${idx % 2 === 0 ? '#ffffff' : '#fff7f7'};">
                    <td style="padding:10px 14px;border-top:1px solid #fee2e2;font-size:16.5px;font-weight:700;color:#0f172a;">${esc(r.clinicName)}</td>
                    <td style="padding:10px 14px;border-top:1px solid #fee2e2;text-align:right;font-size:16px;color:#334155;font-variant-numeric:tabular-nums;">${r.avgPt.toFixed(1)} ราย</td>
                    <td style="padding:10px 14px;border-top:1px solid #fee2e2;text-align:right;font-size:17px;font-weight:800;color:#b91c1c;font-variant-numeric:tabular-nums;">${r.productivity.toFixed(1)}%</td>
                  </tr>
                `
              )
              .join('')}
          </tbody>
        </table>`;

  const incompleteHtml =
    params.incompleteClinics.length === 0
      ? `<div style="padding:18px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:12px;font-size:16.5px;font-weight:700;color:#047857;">ทุกหน่วยงานส่งรายงานในเวลาราชการครบถ้วนแล้ว</div>`
      : `<table style="width:100%;border-collapse:collapse;border:1px solid #fde68a;border-radius:10px;overflow:hidden;">
          <thead>
            <tr style="background:#fffbeb;color:#92400e;">
              <th style="padding:10px 14px;text-align:left;font-size:15px;font-weight:700;">หน่วยงาน</th>
              <th style="padding:10px 14px;text-align:right;font-size:15px;font-weight:700;">ส่งแล้ว</th>
              <th style="padding:10px 14px;text-align:right;font-size:15px;font-weight:700;">ขาดส่ง</th>
              <th style="padding:10px 14px;text-align:right;font-size:15px;font-weight:700;">ความครบถ้วน</th>
            </tr>
          </thead>
          <tbody>
            ${params.incompleteClinics
              .map(
                (c, idx) => `
                  <tr style="background:${idx % 2 === 0 ? '#ffffff' : '#fffdf5'};">
                    <td style="padding:9px 14px;border-top:1px solid #fef3c7;font-size:16px;font-weight:700;color:#0f172a;">${esc(c.clinic)}</td>
                    <td style="padding:9px 14px;border-top:1px solid #fef3c7;text-align:right;font-size:15.5px;color:#334155;font-variant-numeric:tabular-nums;">${c.reportedDays} วัน</td>
                    <td style="padding:9px 14px;border-top:1px solid #fef3c7;text-align:right;font-size:16px;font-weight:800;color:#b45309;font-variant-numeric:tabular-nums;">ขาด ${c.missingDays} วัน</td>
                    <td style="padding:9px 14px;border-top:1px solid #fef3c7;text-align:right;font-size:16px;font-weight:800;color:#0f172a;font-variant-numeric:tabular-nums;">${c.pct.toFixed(0)}%</td>
                  </tr>
                `
              )
              .join('')}
          </tbody>
        </table>`;

  const dataUrl = await renderOffscreenNodeAsJpegDataUrl(() => {
    const wrap = createWrap(widthPx);
    wrap.innerHTML = `
      ${buildHeaderHtml(
        'ความครบถ้วนการรายงาน & หน่วยงานที่ต้องติดตาม',
        `ตรวจสอบการส่งรายงานในเวลาราชการ (${params.elapsedWorkdays} วันทำการที่ผ่านไปแล้ว)`,
        params.meta
      )}
      <div style="border:1.5px solid #cbd5e1;border-radius:16px;padding:20px;margin-bottom:18px;background:#f8fafc;">
        <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:10px;">
          <div style="font-size:18px;font-weight:700;color:#334155;">อัตราการส่งรายงานในเวลา</div>
          <div style="font-size:38px;font-weight:800;color:${meterColor};font-variant-numeric:tabular-nums;line-height:1.1;">${params.overallPct.toFixed(1)}%</div>
        </div>
        <div style="height:20px;width:100%;background:#e2e8f0;border-radius:10px;overflow:hidden;margin-bottom:10px;">
          <div style="height:100%;width:${Math.min(100, params.overallPct)}%;background:${meterColor};border-radius:10px;"></div>
        </div>
        <div style="font-size:16px;font-weight:600;color:#334155;font-variant-numeric:tabular-nums;">
          ส่งครบทุกวันทำการแล้ว <strong style="color:#0f172a;">${completeCount}</strong> / ${params.expectedCount} หน่วยงาน
        </div>
      </div>

      <div style="margin-bottom:20px;">
        <div style="font-size:19px;font-weight:800;color:#991b1b;margin-bottom:10px;">
          หน่วยงานภาระงานหนัก (&gt; 115%) — ${params.overloadedClinics.length} แห่ง
        </div>
        ${overloadedHtml}
      </div>

      <div>
        <div style="font-size:19px;font-weight:800;color:#92400e;margin-bottom:10px;">
          หน่วยงานที่ยังมีวันที่ขาดรายงานในเวลา — ${params.incompleteClinics.length} แห่ง
        </div>
        ${incompleteHtml}
      </div>
      ${buildFooterHtml(params.meta)}
    `;
    return wrap;
  }, widthPx, 0.93);

  downloadJpegDataUrl(dataUrl, `OPD_Exec_5_ความครบถ้วนและติดตาม_${params.meta.monthIso}.jpeg`);
}

/* -------------------------------------------------------------------------- */
/* 6. ตารางสรุปรายหน่วยงานสำหรับผู้บริหาร                                     */
/* -------------------------------------------------------------------------- */

export async function exportExecSummaryTableLineJpeg(params: {
  meta: ExecJpegHeaderMeta;
  rows: ExecClinicRow[];
  totalStats: {
    totalPt: number;
    avgPtPerDay: number;
    admit: number;
    input: number;
    productivity: number;
    skillMix: number;
    otHours: number;
    leaveDays: number;
    clinicCount: number;
  };
  filterNote?: string;
  formulaNote: string;
}): Promise<void> {
  const widthPx = 1080;
  const totalStatus: 'high' | 'optimal' | 'low' | 'empty' =
    params.totalStats.productivity <= 0
      ? 'empty'
      : params.totalStats.productivity < 85
      ? 'low'
      : params.totalStats.productivity <= 115
      ? 'optimal'
      : 'high';
  const totalMeta = getProdStatusColor(totalStatus);

  const bodyHtml =
    params.rows.length === 0
      ? `<tr><td colspan="11" style="padding:36px;text-align:center;font-size:18px;color:#64748b;border-bottom:1px solid #e2e8f0;">ไม่พบหน่วยงานที่ตรงกับเงื่อนไขการค้นหา</td></tr>`
      : params.rows
          .map((r, idx) => {
            const st = getProdStatusColor(r.status);
            const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
            return `
              <tr style="background:${bg};">
                <td style="padding:10px 6px;border-bottom:1px solid #e2e8f0;text-align:center;font-size:15px;font-weight:700;color:#64748b;">${idx + 1}</td>
                <td style="padding:10px 10px;border-bottom:1px solid #e2e8f0;text-align:left;font-size:16px;font-weight:700;color:#0f172a;white-space:nowrap;">${esc(r.clinicName)}</td>
                <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:16px;font-weight:800;color:#0f172a;font-variant-numeric:tabular-nums;">${r.totalPt.toLocaleString()}</td>
                <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:15.5px;color:#334155;font-variant-numeric:tabular-nums;">${r.avgPt.toFixed(1)}</td>
                <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:15.5px;color:#334155;font-variant-numeric:tabular-nums;">${r.admit.toLocaleString()}</td>
                <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:15.5px;color:#334155;font-variant-numeric:tabular-nums;">${r.nursingPerDay.toFixed(1)}</td>
                <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:16.5px;font-weight:800;color:${st.text};background:${st.bg};font-variant-numeric:tabular-nums;">${r.productivity.toFixed(1)}%</td>
                <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:15.5px;color:#334155;font-variant-numeric:tabular-nums;">${r.skillMix.toFixed(1)}%</td>
                <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:15.5px;color:#334155;font-variant-numeric:tabular-nums;">${r.otHours > 0 ? r.otHours.toFixed(1) : '-'}</td>
                <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:15.5px;color:#334155;font-variant-numeric:tabular-nums;">${r.leaveDays > 0 ? r.leaveDays.toFixed(1) : '-'}</td>
                <td style="padding:10px 10px;border-bottom:1px solid #e2e8f0;text-align:left;font-size:14.5px;font-weight:800;color:${st.text};white-space:nowrap;">${st.short}</td>
              </tr>
            `;
          })
          .join('');

  const dataUrl = await renderOffscreenNodeAsJpegDataUrl(() => {
    const wrap = createWrap(widthPx);
    wrap.innerHTML = `
      ${buildHeaderHtml(
        'ตารางสรุปรายหน่วยงานสำหรับผู้บริหาร',
        params.filterNote || 'เรียงตามลำดับ 17 หน่วยงานมาตรฐาน (รวมศูนย์ปัญญาภิรมย์ และไม่รวมหัวหน้าหน่วย OPD)',
        params.meta
      )}
      <table style="width:100%;border-collapse:collapse;border:1.5px solid #cbd5e1;">
        <thead>
          <tr style="background:#0f172a;color:#ffffff;">
            <th style="padding:12px 6px;text-align:center;font-size:14.5px;font-weight:700;width:44px;">ที่</th>
            <th style="padding:12px 10px;text-align:left;font-size:15px;font-weight:700;">หน่วยงาน</th>
            <th style="padding:12px 8px;text-align:right;font-size:14.5px;font-weight:700;white-space:nowrap;">ผู้ป่วยรวม</th>
            <th style="padding:12px 8px;text-align:right;font-size:14.5px;font-weight:700;white-space:nowrap;">เฉลี่ย/วัน</th>
            <th style="padding:12px 8px;text-align:right;font-size:14.5px;font-weight:700;white-space:nowrap;">Admit</th>
            <th style="padding:12px 8px;text-align:right;font-size:14.5px;font-weight:700;white-space:nowrap;">พยาบาล/วัน</th>
            <th style="padding:12px 8px;text-align:right;font-size:14.5px;font-weight:700;white-space:nowrap;">Productivity</th>
            <th style="padding:12px 8px;text-align:right;font-size:14.5px;font-weight:700;white-space:nowrap;">Skill Mix</th>
            <th style="padding:12px 8px;text-align:right;font-size:14.5px;font-weight:700;white-space:nowrap;">ชม. OT</th>
            <th style="padding:12px 8px;text-align:right;font-size:14.5px;font-weight:700;white-space:nowrap;">วันลา</th>
            <th style="padding:12px 10px;text-align:left;font-size:14.5px;font-weight:700;white-space:nowrap;">สถานะ</th>
          </tr>
        </thead>
        <tbody>${bodyHtml}</tbody>
        <tfoot>
          <tr style="background:#f1f5f9;border-top:2.5px solid #0f172a;font-weight:800;color:#0f172a;font-variant-numeric:tabular-nums;">
            <td style="padding:12px 10px;font-size:15.5px;" colspan="2">รวมทั้งหมด (${params.totalStats.clinicCount} หน่วยงาน)</td>
            <td style="padding:12px 8px;text-align:right;font-size:16px;">${params.totalStats.totalPt.toLocaleString()}</td>
            <td style="padding:12px 8px;text-align:right;font-size:15.5px;">${params.totalStats.avgPtPerDay.toFixed(1)}</td>
            <td style="padding:12px 8px;text-align:right;font-size:15.5px;">${params.totalStats.admit.toLocaleString()}</td>
            <td style="padding:12px 8px;text-align:right;font-size:15.5px;">${params.totalStats.input.toFixed(1)}</td>
            <td style="padding:12px 8px;text-align:right;font-size:16.5px;color:${totalMeta.text};">${params.totalStats.productivity.toFixed(1)}%</td>
            <td style="padding:12px 8px;text-align:right;font-size:15.5px;">${params.totalStats.skillMix.toFixed(1)}%</td>
            <td style="padding:12px 8px;text-align:right;font-size:15.5px;">${params.totalStats.otHours > 0 ? params.totalStats.otHours.toFixed(1) : '-'}</td>
            <td style="padding:12px 8px;text-align:right;font-size:15.5px;">${params.totalStats.leaveDays > 0 ? params.totalStats.leaveDays.toFixed(1) : '-'}</td>
            <td style="padding:12px 10px;font-size:15px;color:${totalMeta.text};white-space:nowrap;">${totalMeta.short}</td>
          </tr>
        </tfoot>
      </table>
      ${buildFooterHtml(params.meta, params.formulaNote)}
    `;
    return wrap;
  }, widthPx, 0.93);

  downloadJpegDataUrl(dataUrl, `OPD_Exec_6_ตารางสรุปรายหน่วยงาน_${params.meta.monthIso}.jpeg`);
}
