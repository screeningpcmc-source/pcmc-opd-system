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

/* -------------------------------------------------------------------------- */
/* 1. Leave Summary Report (Menu 2) -> LINE Mobile Optimized .jpeg            */
/* -------------------------------------------------------------------------- */

export interface LeaveLineJpegColumn {
  type: string;
  shortLabel: string;
}

export interface LeaveLineJpegRow {
  firstName: string;
  lastName: string;
  positionLabel: string;
  clinic?: string;
  daysByType: Record<string, number>;
  totalLeaveDays: number;
  details: string[];
}

export interface ExportLeaveLineJpegParams {
  filename: string;
  periodLabel: string;
  clinicFilterLabel?: string;
  columns: LeaveLineJpegColumn[];
  rows: LeaveLineJpegRow[];
  totalsByType: Record<string, number>;
  grandTotalDays: number;
}

export async function exportLeaveReportLineJpeg(params: ExportLeaveLineJpegParams): Promise<void> {
  const widthPx = 920;
  const colCount = params.columns.length;
  // Shrink leave-type column width slightly only if there are many dynamic extra leave types
  const typeColW = colCount <= 4 ? 62 : colCount <= 6 ? 54 : 46;

  const dataUrl = await renderOffscreenNodeAsJpegDataUrl(() => {
    const wrap = document.createElement('div');
    wrap.style.fontFamily = FONT_STACK;
    wrap.style.background = '#ffffff';
    wrap.style.color = '#0f172a';
    wrap.style.padding = '22px 24px';
    wrap.style.boxSizing = 'border-box';
    wrap.style.width = `${widthPx}px`;

    const headerCells = params.columns
      .map(
        (col) =>
          `<th style="border:1.2px solid #475569;padding:8px 4px;text-align:center;width:${typeColW}px;font-size:14.5px;line-height:1.25;background:#f1f5f9;">${esc(
            col.shortLabel
          )}</th>`
      )
      .join('');

    const bodyHtml =
      params.rows.length === 0
        ? `<tr><td colspan="${4 + colCount}" style="border:1.2px solid #64748b;padding:28px;text-align:center;color:#64748b;font-size:17px;">ไม่พบข้อมูลการลาในตัวกรองที่เลือก</td></tr>`
        : params.rows
            .map((row, idx) => {
              const rowBg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
              const typeCells = params.columns
                .map((col) => {
                  const v = row.daysByType[col.type] || 0;
                  return `<td style="border:1px solid #94a3b8;padding:8px 4px;text-align:center;font-size:16.5px;font-variant-numeric:tabular-nums;${
                    v > 0
                      ? 'font-weight:800;color:#92400e;background:#fffbeb;'
                      : 'color:#94a3b8;'
                  }">${v > 0 ? esc(v) : ''}</td>`;
                })
                .join('');

              const detailsHtml =
                row.details.length > 0
                  ? `<ul style="margin:0;padding-left:18px;list-style:disc;line-height:1.45;">${row.details
                      .map((d) => `<li style="margin-bottom:2px;">${esc(d)}</li>`)
                      .join('')}</ul>`
                  : '<span style="color:#94a3b8;">-</span>';

              const fullName = `${row.firstName} ${row.lastName}`.trim();
              const metaParts = [row.positionLabel, row.clinic && row.clinic !== '-' ? row.clinic : '']
                .filter(Boolean)
                .join(' • ');

              return `<tr style="background:${rowBg};">
                <td style="border:1px solid #94a3b8;padding:8px 4px;text-align:center;font-size:15.5px;font-weight:700;color:#475569;vertical-align:top;">${idx + 1}</td>
                <td style="border:1px solid #94a3b8;padding:8px 10px;text-align:left;vertical-align:top;">
                  <div style="font-size:16.5px;font-weight:800;color:#0f172a;line-height:1.3;">${esc(fullName)}</div>
                  ${
                    metaParts
                      ? `<div style="font-size:13.5px;font-weight:600;color:#475569;margin-top:2px;">${esc(metaParts)}</div>`
                      : ''
                  }
                </td>
                ${typeCells}
                <td style="border:1px solid #94a3b8;padding:8px 4px;text-align:center;font-size:17.5px;font-weight:900;color:#78350f;background:#fef3c7;font-variant-numeric:tabular-nums;vertical-align:middle;">${
                  row.totalLeaveDays > 0 ? esc(row.totalLeaveDays) : ''
                }</td>
                <td style="border:1px solid #94a3b8;padding:8px 10px;text-align:left;font-size:14.5px;color:#1e293b;vertical-align:top;">${detailsHtml}</td>
              </tr>`;
            })
            .join('');

    const footerHtml =
      params.rows.length > 0
        ? `<tfoot>
            <tr style="background:#e2e8f0;font-weight:800;">
              <td colspan="2" style="border:1.4px solid #475569;padding:10px 12px;text-align:right;font-size:16.5px;color:#0f172a;">
                รวมทั้งหมด (${params.rows.length} คน)
              </td>
              ${params.columns
                .map((col) => {
                  const t = params.totalsByType[col.type] || 0;
                  return `<td style="border:1.4px solid #475569;padding:10px 4px;text-align:center;font-size:16.5px;font-variant-numeric:tabular-nums;color:#0f172a;">${
                    t > 0 ? esc(t) : '-'
                  }</td>`;
                })
                .join('')}
              <td style="border:1.4px solid #475569;padding:10px 4px;text-align:center;font-size:18px;font-weight:900;background:#fde68a;color:#78350f;font-variant-numeric:tabular-nums;">
                ${esc(params.grandTotalDays)}
              </td>
              <td style="border:1.4px solid #475569;padding:10px 10px;font-size:14.5px;font-weight:600;color:#334155;">
                หน่วยนับ: วันทำการ / วันลา
              </td>
            </tr>
          </tfoot>`
        : '';

    wrap.innerHTML = `
      <div style="text-align:center;border-bottom:2px solid #cbd5e1;padding-bottom:12px;margin-bottom:14px;">
        <div style="font-size:23px;font-weight:900;color:#0f172a;">ชื่อหน่วยงาน : หน่วยการพยาบาลผู้ป่วยนอก</div>
        <div style="font-size:17px;font-weight:700;color:#1e3a8a;margin-top:4px;">
          รายงานสรุปวันลาบุคลากร • ${esc(params.periodLabel)}${
      params.clinicFilterLabel ? ` • คลินิก: ${esc(params.clinicFilterLabel)}` : ''
    }
        </div>
        <div style="display:flex;justify-content:center;gap:12px;margin-top:10px;">
          <span style="background:#eff6ff;border:1.2px solid #93c5fd;color:#1e3a8a;border-radius:8px;padding:5px 14px;font-size:15.5px;font-weight:800;">
            บุคลากรในรายงาน: ${params.rows.length} คน
          </span>
          <span style="background:#fffbeb;border:1.2px solid #fcd34d;color:#92400e;border-radius:8px;padding:5px 14px;font-size:15.5px;font-weight:800;">
            รวมวันลาทั้งหมด: ${params.grandTotalDays} วัน
          </span>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;table-layout:fixed;">
        <thead>
          <tr>
            <th style="border:1.2px solid #475569;padding:8px 4px;text-align:center;width:42px;font-size:15px;background:#f1f5f9;">ที่</th>
            <th style="border:1.2px solid #475569;padding:8px 10px;text-align:left;width:196px;font-size:15.5px;background:#f1f5f9;">ชื่อ - สกุล / ตำแหน่ง</th>
            ${headerCells}
            <th style="border:1.2px solid #475569;padding:8px 4px;text-align:center;width:58px;font-size:15px;background:#fef3c7;color:#78350f;">รวม<br/>วันลา</th>
            <th style="border:1.2px solid #475569;padding:8px 10px;text-align:left;font-size:15.5px;background:#f1f5f9;">เหตุผลการลาและวันที่ลา</th>
          </tr>
        </thead>
        <tbody>${bodyHtml}</tbody>
        ${footerHtml}
      </table>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:26px;text-align:center;font-size:15.5px;color:#1e293b;">
        <div>
          <div style="font-weight:700;margin-bottom:30px;">ผู้จัดทำรายงาน</div>
          <div>ลงชื่อ ......................................................</div>
          <div style="margin-top:4px;">(......................................................)</div>
        </div>
        <div>
          <div style="font-weight:700;margin-bottom:30px;">ผู้ตรวจทาน / รับรองข้อมูล</div>
          <div>ลงชื่อ ......................................................</div>
          <div style="margin-top:4px;">(หัวหน้าหน่วยการพยาบาลผู้ป่วยนอก)</div>
        </div>
      </div>
    `;
    return wrap;
  }, widthPx);

  downloadJpegDataUrl(dataUrl, params.filename);
}

/* -------------------------------------------------------------------------- */
/* 2. OT Payment Evidence Report (Menu 2) -> LINE Mobile Optimized .jpeg      */
/* -------------------------------------------------------------------------- */

export interface OtPayLineJpegDayCol {
  dayNum: number;
  isShaded: boolean;
}

export interface OtPayLineJpegRow {
  employeeCode: string;
  staffName: string;
  positionLabel: string;
  dayHours: Record<number, number>;
  hourlyRate: number;
  totalHours: number;
  grossAmount: number;
  taxAmount: number;
  netAmount: number;
}

export interface ExportOtPayLineJpegParams {
  filename: string;
  costCenter: string;
  clinicTitleText: string;
  monthName: string;
  yearBE: number;
  dayColumns: OtPayLineJpegDayCol[];
  rows: OtPayLineJpegRow[];
  grandTotalHours: number;
  grandTotalGross: number;
  grandTotalTax: number;
  grandTotalNet: number;
  bahtText: string;
  controllerName: string;
  formatHourNum: (n: number) => string;
  formatMoney: (n: number) => string;
}

export async function exportOtPaymentReportLineJpeg(
  params: ExportOtPayLineJpegParams
): Promise<void> {
  const widthPx = 940;
  const shadedSet = new Set(params.dayColumns.filter((d) => d.isShaded).map((d) => d.dayNum));

  const dataUrl = await renderOffscreenNodeAsJpegDataUrl(() => {
    const wrap = document.createElement('div');
    wrap.style.fontFamily = FONT_STACK;
    wrap.style.background = '#ffffff';
    wrap.style.color = '#000000';
    wrap.style.padding = '22px 24px';
    wrap.style.boxSizing = 'border-box';
    wrap.style.width = `${widthPx}px`;

    const bodyHtml =
      params.rows.length === 0
        ? `<tr><td colspan="8" style="border:1.2px solid #334155;padding:28px;text-align:center;color:#64748b;font-size:17px;">ไม่พบข้อมูลการปฏิบัติงานนอกเวลา (OT) ในเดือน ${esc(
            params.monthName
          )} พ.ศ. ${esc(params.yearBE)}</td></tr>`
        : params.rows
            .map((row, idx) => {
              const rowBg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
              const workedDayEntries = Object.entries(row.dayHours)
                .map(([dStr, hrs]) => ({ day: Number(dStr), hrs: Number(hrs) || 0 }))
                .filter((x) => x.hrs > 0)
                .sort((a, b) => a.day - b.day);

              const workedChips =
                workedDayEntries.length === 0
                  ? '<span style="color:#94a3b8;">-</span>'
                  : workedDayEntries
                      .map((entry) => {
                        const isHoliday = shadedSet.has(entry.day);
                        return `<span style="display:inline-block;margin:2px 3px 2px 0;padding:2px 7px;border-radius:6px;font-size:14.5px;font-weight:700;font-variant-numeric:tabular-nums;border:1px solid ${
                          isHoliday ? '#94a3b8' : '#cbd5e1'
                        };background:${isHoliday ? '#e2e8f0' : '#f8fafc'};color:#0f172a;">ว.${entry.day}(${esc(
                          params.formatHourNum(entry.hrs)
                        )})</span>`;
                      })
                      .join('');

              const subInfo = [
                row.positionLabel,
                row.employeeCode ? `รหัส ${row.employeeCode}` : '',
              ]
                .filter(Boolean)
                .join(' • ');

              return `<tr style="background:${rowBg};">
                <td style="border:1px solid #475569;padding:8px 4px;text-align:center;font-size:15.5px;font-weight:700;vertical-align:top;">${idx + 1}</td>
                <td style="border:1px solid #475569;padding:8px 10px;text-align:left;vertical-align:top;">
                  <div style="font-size:16.5px;font-weight:800;color:#0f172a;line-height:1.3;">${esc(row.staffName)}</div>
                  <div style="font-size:13.5px;font-weight:600;color:#334155;margin-top:2px;">${esc(subInfo)}</div>
                </td>
                <td style="border:1px solid #475569;padding:7px 8px;text-align:left;vertical-align:top;line-height:1.45;">
                  ${workedChips}
                </td>
                <td style="border:1px solid #475569;padding:8px 4px;text-align:center;font-size:16px;font-variant-numeric:tabular-nums;vertical-align:middle;">${esc(
                  row.hourlyRate
                )}</td>
                <td style="border:1px solid #475569;padding:8px 4px;text-align:center;font-size:16.5px;font-weight:800;font-variant-numeric:tabular-nums;vertical-align:middle;">${esc(
                  params.formatHourNum(row.totalHours)
                )}</td>
                <td style="border:1px solid #475569;padding:8px 8px;text-align:right;font-size:16.5px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;vertical-align:middle;">${esc(
                  params.formatMoney(row.grossAmount)
                )}</td>
                <td style="border:1px solid #475569;padding:8px 8px;text-align:right;font-size:15.5px;color:#334155;font-variant-numeric:tabular-nums;white-space:nowrap;vertical-align:middle;">${esc(
                  params.formatMoney(row.taxAmount)
                )}</td>
                <td style="border:1px solid #475569;padding:8px 8px;text-align:right;font-size:17px;font-weight:900;color:#065f46;background:#ecfdf5;font-variant-numeric:tabular-nums;white-space:nowrap;vertical-align:middle;">${esc(
                  params.formatMoney(row.netAmount)
                )}</td>
              </tr>`;
            })
            .join('');

    wrap.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:15px;font-weight:700;color:#1e293b;margin-bottom:6px;">
        <span>สรุปรายงานค่าตอบแทน (ฉบับส่งตรวจใน LINE)</span>
        <span>Cost Center ${esc(params.costCenter)}</span>
      </div>

      <div style="text-align:center;border-bottom:2px solid #334155;padding-bottom:10px;margin-bottom:14px;">
        <div style="font-size:21px;font-weight:900;color:#000000;line-height:1.35;">
          หลักฐานการจ่ายเงินค่าตอบแทนการปฏิบัติงานคลินิกนอกเวลาราชการ
        </div>
        <div style="font-size:18px;font-weight:800;color:#1e293b;margin-top:4px;">
          หน่วยงาน การพยาบาลผู้ป่วยนอก ${esc(params.clinicTitleText)} &nbsp;•&nbsp; ประจำเดือน ${esc(
      params.monthName
    )} พ.ศ. ${esc(params.yearBE)}
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;table-layout:fixed;">
        <thead>
          <tr style="background:#f1f5f9;font-weight:800;text-align:center;font-size:14.5px;">
            <th style="border:1.3px solid #334155;padding:9px 4px;width:40px;">ที่</th>
            <th style="border:1.3px solid #334155;padding:9px 10px;width:210px;text-align:left;">ชื่อ - สกุล / ตำแหน่ง / รหัส</th>
            <th style="border:1.3px solid #334155;padding:9px 8px;text-align:left;">วันที่ขึ้นเวร (ชั่วโมง) <span style="font-weight:600;font-size:13px;color:#475569;">[สีเทา = วันหยุด]</span></th>
            <th style="border:1.3px solid #334155;padding:9px 4px;width:62px;">อัตรา<br/>/ชม.</th>
            <th style="border:1.3px solid #334155;padding:9px 4px;width:58px;">รวม<br/>ชม.</th>
            <th style="border:1.3px solid #334155;padding:9px 8px;width:96px;text-align:right;">เงินที่เบิก</th>
            <th style="border:1.3px solid #334155;padding:9px 8px;width:82px;text-align:right;">หัก 5%</th>
            <th style="border:1.3px solid #334155;padding:9px 8px;width:102px;text-align:right;background:#ecfdf5;">คงเหลือ</th>
          </tr>
        </thead>
        <tbody>${bodyHtml}</tbody>
        <tfoot>
          <tr style="font-weight:900;background:#fef08a;">
            <td colspan="4" style="border:1.4px solid #334155;padding:10px 10px;text-align:right;font-size:16px;background:#ffffff;">
              รวมทั้งสิ้น (${params.rows.length} คน)
            </td>
            <td style="border:1.4px solid #334155;padding:10px 4px;text-align:center;font-size:17px;font-variant-numeric:tabular-nums;">
              ${esc(params.formatHourNum(params.grandTotalHours))}
            </td>
            <td style="border:1.4px solid #334155;padding:10px 8px;text-align:right;font-size:17px;font-variant-numeric:tabular-nums;white-space:nowrap;">
              ${esc(params.formatMoney(params.grandTotalGross))}
            </td>
            <td style="border:1.4px solid #334155;padding:10px 8px;text-align:right;font-size:16.5px;font-variant-numeric:tabular-nums;white-space:nowrap;">
              ${esc(params.formatMoney(params.grandTotalTax))}
            </td>
            <td style="border:1.4px solid #334155;padding:10px 8px;text-align:right;font-size:18px;font-variant-numeric:tabular-nums;white-space:nowrap;color:#064e3b;">
              ${esc(params.formatMoney(params.grandTotalNet))}
            </td>
          </tr>
          <tr>
            <td colspan="8" style="border:1.4px solid #334155;padding:9px 12px;text-align:center;font-size:16.5px;font-weight:800;background:#fffbeb;">
              (ตัวอักษร) &nbsp; ${esc(params.bahtText)}
            </td>
          </tr>
        </tfoot>
      </table>

      <div style="display:grid;grid-template-columns:1fr 1fr;border:1.4px solid #334155;margin-top:16px;font-size:15.5px;text-align:center;">
        <div style="border-right:1.4px solid #334155;padding:18px 14px;display:flex;flex-direction:column;justify-content:center;gap:12px;">
          <div style="font-weight:700;">ได้ตรวจสอบจำนวนเงินถูกต้องแล้ว</div>
          <div>ลงชื่อ .................................................... ผู้ตรวจ</div>
        </div>
        <div style="padding:14px;display:flex;flex-direction:column;justify-content:center;gap:6px;">
          <div style="font-weight:700;">ขอรับรองว่าผู้มีรายชื่อข้างต้นได้ปฏิบัติงานนอกเวลาจริง</div>
          <div style="margin-top:6px;">ลงชื่อ .................................................... ผู้ควบคุม</div>
          <div style="font-weight:700;">(${esc(params.controllerName)})</div>
          <div>หัวหน้าหน่วยการพยาบาลผู้ป่วยนอก</div>
          <div>วันที่ ............................................................</div>
        </div>
      </div>
    `;
    return wrap;
  }, widthPx);

  downloadJpegDataUrl(dataUrl, params.filename);
}

/* -------------------------------------------------------------------------- */
/* 3. Ophthalmology Out-of-Hours Report (Menu 3 & Menu 4) -> LINE .jpeg       */
/* -------------------------------------------------------------------------- */

export interface EyeOutTimeLineJpegRow {
  dayAbbrev: string;
  shortDate: string;
  timeIn: string;
  timeOut: string;
  actualPatients: number;
  nurseCount: number;
  pnCount: number;
  techCount: number;
  naCountedAsTech: number;
  extraNaCount: number;
  swCount: number;
  totalExpense: number;
  targetPatients: number;
  diffPatients: number;
  productivityPct?: number;
  isOffDuty: boolean;
  noteText: string;
  isSelectedDay?: boolean;
}

export interface EyeOutTimeLineJpegSummary {
  actualPatients: number;
  nurseCount: number;
  pnCount: number;
  techCount: number;
  extraNaCount: number;
  swCount: number;
  totalExpense: number;
  targetPatients: number;
  diffPatients: number;
  productivityPct?: number;
  costPerPatient?: number;
}

export interface ExportEyeOutTimeLineJpegParams {
  filename: string;
  title: string;
  subtitle: string;
  showExtraNaColumn: boolean;
  includeProductivityCol?: boolean;
  rows: EyeOutTimeLineJpegRow[];
  summary: EyeOutTimeLineJpegSummary;
}

export async function exportEyeOutTimeReportLineJpeg(
  params: ExportEyeOutTimeLineJpegParams
): Promise<void> {
  const widthPx = 940;
  const showProd = Boolean(params.includeProductivityCol);
  const staffColsCount = params.showExtraNaColumn ? 5 : 4;
  const totalColsCount = 4 + staffColsCount + 3 + (showProd ? 1 : 0) + 1;

  const dataUrl = await renderOffscreenNodeAsJpegDataUrl(() => {
    const wrap = document.createElement('div');
    wrap.style.fontFamily = FONT_STACK;
    wrap.style.background = '#ffffff';
    wrap.style.color = '#0f172a';
    wrap.style.padding = '22px 24px';
    wrap.style.boxSizing = 'border-box';
    wrap.style.width = `${widthPx}px`;

    const prodVal = params.summary.productivityPct ?? 0;
    const prodPositive = prodVal >= 100;
    const diffPositive = params.summary.diffPatients >= 0;

    const kpiCardsHtml = `
      <div style="display:grid;grid-template-columns:repeat(${showProd ? 4 : 4}, 1fr);gap:10px;margin-bottom:14px;">
        <div style="background:#eff6ff;border:1.4px solid #93c5fd;border-radius:10px;padding:10px 12px;">
          <div style="font-size:13.5px;font-weight:800;color:#1d4ed8;">ผู้รับบริการรวม</div>
          <div style="font-size:22px;font-weight:900;color:#1e3a8a;margin-top:2px;">${params.summary.actualPatients.toLocaleString()} คน</div>
          <div style="font-size:13px;color:#334155;">รวม ${params.rows.length} เวร</div>
        </div>
        <div style="background:#fffbeb;border:1.4px solid #fcd34d;border-radius:10px;padding:10px 12px;">
          <div style="font-size:13.5px;font-weight:800;color:#b45309;">รายจ่าย จนท.รวม</div>
          <div style="font-size:22px;font-weight:900;color:#78350f;margin-top:2px;">${params.summary.totalExpense.toLocaleString()} บ.</div>
          <div style="font-size:13px;color:#334155;">${
            params.summary.actualPatients > 0 && params.summary.costPerPatient !== undefined
              ? `ต้นทุน ${params.summary.costPerPatient.toFixed(0)} บ./ราย`
              : 'สูตรหาร 150 บ./ราย'
          }</div>
        </div>
        <div style="background:#ecfeff;border:1.4px solid #67e8f9;border-radius:10px;padding:10px 12px;">
          <div style="font-size:13.5px;font-weight:800;color:#0e7490;">ควรรับขั้นต่ำ (÷150)</div>
          <div style="font-size:22px;font-weight:900;color:#164e63;margin-top:2px;">${params.summary.targetPatients.toFixed(2)} คน</div>
          <div style="font-size:13px;color:#334155;">ขั้นต่ำ ${Math.ceil(params.summary.targetPatients)} คน</div>
        </div>
        <div style="background:${
          showProd
            ? prodPositive
              ? '#ecfdf5'
              : '#fff1f2'
            : diffPositive
            ? '#ecfdf5'
            : '#fff1f2'
        };border:1.4px solid ${
      (showProd ? prodPositive : diffPositive) ? '#6ee7b7' : '#fda4af'
    };border-radius:10px;padding:10px 12px;">
          <div style="font-size:13.5px;font-weight:800;color:${
            (showProd ? prodPositive : diffPositive) ? '#047857' : '#be123c'
          };">${showProd ? 'Productivity' : 'เทียบเกณฑ์'}</div>
          <div style="font-size:22px;font-weight:900;color:${
            (showProd ? prodPositive : diffPositive) ? '#064e3b' : '#881337'
          };margin-top:2px;">${
      showProd
        ? `${prodVal.toFixed(1)}%`
        : `${diffPositive ? '+' : ''}${params.summary.diffPatients.toFixed(2)} คน`
    }</div>
          <div style="font-size:13px;color:#334155;">เทียบเกณฑ์ ${diffPositive ? '+' : ''}${params.summary.diffPatients.toFixed(2)} คน</div>
        </div>
      </div>
    `;

    const bodyHtml =
      params.rows.length === 0
        ? `<tr><td colspan="${totalColsCount}" style="border:1px solid #64748b;padding:24px;text-align:center;color:#64748b;font-size:17px;">ยังไม่มีข้อมูลนอกเวลาราชการของแผนกจักษุวิทยาในเดือนที่เลือก</td></tr>`
        : params.rows
            .map((row, idx) => {
              const bg = row.isOffDuty
                ? '#f5f3ff'
                : row.isSelectedDay
                ? '#ecfeff'
                : idx % 2 === 1
                ? '#f8fafc'
                : '#ffffff';
              const diffColor = row.isOffDuty
                ? '#5b21b6'
                : row.diffPatients >= 0
                ? '#047857'
                : '#be123c';
              const prodCell = showProd
                ? `<td style="border:1px solid #94a3b8;padding:8px 5px;text-align:right;font-size:16px;font-weight:900;font-variant-numeric:tabular-nums;color:${
                    row.isOffDuty
                      ? '#5b21b6'
                      : (row.productivityPct ?? 0) >= 100
                      ? '#047857'
                      : '#be123c'
                  };background:${
                    row.isOffDuty
                      ? 'transparent'
                      : (row.productivityPct ?? 0) >= 100
                      ? '#ecfdf5'
                      : '#fff1f2'
                  };">${row.isOffDuty ? '-' : `${(row.productivityPct ?? 0).toFixed(1)}%`}</td>`
                : '';

              return `<tr style="background:${bg};">
                <td style="border:1px solid #94a3b8;padding:7px 8px;text-align:left;vertical-align:middle;">
                  <div style="font-size:15.5px;font-weight:800;color:#0f172a;white-space:nowrap;">${esc(
                    row.dayAbbrev
                  )} • ${esc(row.shortDate)}</div>
                </td>
                <td style="border:1px solid #94a3b8;padding:7px 5px;text-align:center;font-size:14.5px;font-weight:600;color:#334155;white-space:nowrap;font-variant-numeric:tabular-nums;">
                  ${esc(row.timeIn)}-${esc(row.timeOut)}
                </td>
                <td style="border:1px solid #94a3b8;padding:7px 6px;text-align:right;font-size:17px;font-weight:900;color:#1e3a8a;background:rgba(219,234,254,0.32);font-variant-numeric:tabular-nums;">
                  ${row.actualPatients.toLocaleString()}
                </td>
                <td style="border:1px solid #94a3b8;padding:7px 4px;text-align:center;font-size:16px;font-variant-numeric:tabular-nums;">${row.nurseCount}</td>
                <td style="border:1px solid #94a3b8;padding:7px 4px;text-align:center;font-size:16px;font-variant-numeric:tabular-nums;">${row.pnCount}</td>
                <td style="border:1px solid #94a3b8;padding:7px 4px;text-align:center;font-size:16px;font-variant-numeric:tabular-nums;">${row.techCount}${
                  row.naCountedAsTech > 0 ? '<span style="color:#0e7490;font-size:12px;">*</span>' : ''
                }</td>
                ${
                  params.showExtraNaColumn
                    ? `<td style="border:1px solid #94a3b8;padding:7px 4px;text-align:center;font-size:16px;font-variant-numeric:tabular-nums;">${row.extraNaCount}</td>`
                    : ''
                }
                <td style="border:1px solid #94a3b8;padding:7px 4px;text-align:center;font-size:16px;font-variant-numeric:tabular-nums;">${row.swCount}</td>
                <td style="border:1px solid #94a3b8;padding:7px 6px;text-align:right;font-size:16px;font-weight:700;color:#78350f;background:rgba(254,243,199,0.28);font-variant-numeric:tabular-nums;">
                  ${row.totalExpense.toLocaleString()}
                </td>
                <td style="border:1px solid #94a3b8;padding:7px 6px;text-align:right;font-size:16px;font-weight:800;color:#155e75;background:rgba(207,250,254,0.32);font-variant-numeric:tabular-nums;">
                  ${row.targetPatients.toFixed(2)}
                </td>
                <td style="border:1px solid #94a3b8;padding:7px 6px;text-align:right;font-size:16px;font-weight:800;color:${diffColor};font-variant-numeric:tabular-nums;">
                  ${row.isOffDuty ? 'Off เวร' : `${row.diffPatients >= 0 ? '+' : ''}${row.diffPatients.toFixed(2)}`}
                </td>
                ${prodCell}
                <td style="border:1px solid #94a3b8;padding:7px 8px;text-align:left;font-size:14.5px;color:#334155;line-height:1.35;">
                  ${esc(row.noteText || '-')}
                </td>
              </tr>`;
            })
            .join('');

    const footerHtml =
      params.rows.length > 0
        ? `<tfoot>
            <tr style="background:#e2e8f0;font-weight:900;color:#0f172a;">
              <td colspan="2" style="border:1.4px solid #475569;padding:9px 8px;text-align:center;font-size:15.5px;">
                รวมทั้งเดือน (${params.rows.length} เวร)
              </td>
              <td style="border:1.4px solid #475569;padding:9px 6px;text-align:right;font-size:17.5px;color:#1e3a8a;background:#dbeafe;font-variant-numeric:tabular-nums;">
                ${params.summary.actualPatients.toLocaleString()}
              </td>
              <td style="border:1.4px solid #475569;padding:9px 4px;text-align:center;font-size:16px;font-variant-numeric:tabular-nums;">${params.summary.nurseCount}</td>
              <td style="border:1.4px solid #475569;padding:9px 4px;text-align:center;font-size:16px;font-variant-numeric:tabular-nums;">${params.summary.pnCount}</td>
              <td style="border:1.4px solid #475569;padding:9px 4px;text-align:center;font-size:16px;font-variant-numeric:tabular-nums;">${params.summary.techCount}</td>
              ${
                params.showExtraNaColumn
                  ? `<td style="border:1.4px solid #475569;padding:9px 4px;text-align:center;font-size:16px;font-variant-numeric:tabular-nums;">${params.summary.extraNaCount}</td>`
                  : ''
              }
              <td style="border:1.4px solid #475569;padding:9px 4px;text-align:center;font-size:16px;font-variant-numeric:tabular-nums;">${params.summary.swCount}</td>
              <td style="border:1.4px solid #475569;padding:9px 6px;text-align:right;font-size:16.5px;color:#78350f;background:#fef3c7;font-variant-numeric:tabular-nums;">
                ${params.summary.totalExpense.toLocaleString()}
              </td>
              <td style="border:1.4px solid #475569;padding:9px 6px;text-align:right;font-size:16.5px;color:#155e75;background:#cffafe;font-variant-numeric:tabular-nums;">
                ${params.summary.targetPatients.toFixed(2)}
              </td>
              <td style="border:1.4px solid #475569;padding:9px 6px;text-align:right;font-size:16.5px;color:${
                diffPositive ? '#047857' : '#be123c'
              };background:${diffPositive ? '#d1fae5' : '#ffe4e6'};font-variant-numeric:tabular-nums;">
                ${diffPositive ? '+' : ''}${params.summary.diffPatients.toFixed(2)}
              </td>
              ${
                showProd
                  ? `<td style="border:1.4px solid #475569;padding:9px 5px;text-align:right;font-size:17px;color:${
                      prodPositive ? '#065f46' : '#9f1239'
                    };background:${prodPositive ? '#a7f3d0' : '#fecdd3'};font-variant-numeric:tabular-nums;">${prodVal.toFixed(
                      1
                    )}%</td>`
                  : ''
              }
              <td style="border:1.4px solid #475569;padding:9px 8px;text-align:right;font-size:14px;font-weight:700;">
                ${
                  params.summary.actualPatients > 0 && params.summary.costPerPatient !== undefined
                    ? `เฉลี่ย ${params.summary.costPerPatient.toFixed(1)} บ./ราย`
                    : '-'
                }
              </td>
            </tr>
          </tfoot>`
        : '';

    wrap.innerHTML = `
      <div style="text-align:center;border-bottom:2px solid #cbd5e1;padding-bottom:10px;margin-bottom:14px;">
        <div style="font-size:22px;font-weight:900;color:#0f172a;">${esc(params.title)}</div>
        <div style="font-size:16.5px;font-weight:700;color:#334155;margin-top:4px;">${esc(params.subtitle)}</div>
      </div>

      ${kpiCardsHtml}

      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr style="background:#f1f5f9;font-weight:800;font-size:14px;color:#0f172a;">
            <th rowspan="2" style="border:1.2px solid #475569;padding:7px 8px;text-align:left;width:118px;">วัน / วันที่</th>
            <th rowspan="2" style="border:1.2px solid #475569;padding:7px 5px;text-align:center;width:88px;">เวลา</th>
            <th rowspan="2" style="border:1.2px solid #475569;padding:7px 6px;text-align:right;width:68px;background:#dbeafe;">ผู้รับบริการ<br/>(คน)</th>
            <th colspan="${staffColsCount}" style="border:1.2px solid #475569;padding:6px 4px;text-align:center;background:#fef3c7;">จำนวน จนท.ปฏิบัติงาน</th>
            <th rowspan="2" style="border:1.2px solid #475569;padding:7px 6px;text-align:right;width:78px;background:#fef3c7;">รายจ่าย<br/>(บาท)</th>
            <th rowspan="2" style="border:1.2px solid #475569;padding:7px 6px;text-align:right;width:72px;background:#cffafe;">ควรรับ<br/>(÷150)</th>
            <th rowspan="2" style="border:1.2px solid #475569;padding:7px 6px;text-align:right;width:72px;">เทียบ<br/>เกณฑ์</th>
            ${
              showProd
                ? `<th rowspan="2" style="border:1.2px solid #475569;padding:7px 5px;text-align:right;width:74px;background:#d1fae5;">Prod.<br/>(%)</th>`
                : ''
            }
            <th rowspan="2" style="border:1.2px solid #475569;padding:7px 8px;text-align:left;">หมายเหตุ</th>
          </tr>
          <tr style="background:#ffffff;font-weight:800;font-size:13px;color:#1e293b;">
            <th style="border:1.2px solid #475569;padding:5px 3px;text-align:center;width:48px;">พยบ.<br/>(600)</th>
            <th style="border:1.2px solid #475569;padding:5px 3px;text-align:center;width:44px;">PN<br/>(380)</th>
            <th style="border:1.2px solid #475569;padding:5px 3px;text-align:center;width:46px;">Tech<br/>(300)</th>
            ${
              params.showExtraNaColumn
                ? `<th style="border:1.2px solid #475569;padding:5px 3px;text-align:center;width:44px;">NA<br/>(380)</th>`
                : ''
            }
            <th style="border:1.2px solid #475569;padding:5px 3px;text-align:center;width:50px;">บริการ<br/>(300)</th>
          </tr>
        </thead>
        <tbody>${bodyHtml}</tbody>
        ${footerHtml}
      </table>

      <div style="margin-top:12px;font-size:14.5px;color:#334155;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <div><strong>วิธีคำนวณ:</strong> คนไข้ที่ควรรับ = รายจ่าย จนท.รวม ÷ 150${
          showProd ? ' • Productivity (%) = (ผู้รับบริการจริง ÷ คนไข้ที่ควรรับ) × 100' : ''
        }</div>
        <div>อัตราต่อเวร: พยาบาล 600 • PN 380 • Tech 300 • บริการ 300 บ.</div>
      </div>
    `;
    return wrap;
  }, widthPx);

  downloadJpegDataUrl(dataUrl, params.filename);
}
