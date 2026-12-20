import React, { useMemo, useState, useEffect } from 'react';
import {
  StaffMember,
  StaffPosition,
  WorkShift,
  OTAttendance,
  ExternalOtStaffPreset,
  SystemSettings,
  ALL_POSITIONS,
  POSITION_LABELS,
  formatPositionLabel,
  getStaffEmployeeCode,
  normalizeExternalOtStaffPresets,
  normalizeStaffNameKey,
  normalizeStaffPosition,
  normalizeWorkloadDateStr,
  normalizeWorkloadShiftStr,
  normalizeWorkloadUnitName,
  isOtDuplicateConflict,
  getEffectiveOtHours,
  isExternalOpdOtRecord,
  parseOtWorkClinic,
  isStaffActiveOnDate,
  compareStaffByPositionAndStartDate,
  getWorkloadRolePosition,
  DEFAULT_PREMIUM_SUB_CLINICS,
} from '../types';
import { formatThaiShortDate } from '../utils/thaiDate';
import {
  Users,
  Clock,
  Search,
  CheckSquare,
  Square,
  UserPlus,
  Bookmark,
  BadgePlus,
  AlertCircle,
  Check,
  X,
  Trash2,
  Sparkles,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';

export interface InlineExternalOtDraft {
  tempId: string;
  employeeCode?: string;
  name: string;
  position: StaffPosition;
  affiliation: string;
  hours: number;
}

export interface OtHeadcountBreakdown {
  rn: number;
  pn: number;
  na: number;
  clerk: number;
  serviceWorker: number;
  totalPeople: number;
  totalUnits: number;
}

const formatOtHourNum = (h: number): string => {
  if (!Number.isFinite(h)) return '0';
  const rounded = Math.round(h * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace(/\.0$/, '');
};

export interface InlineOutTimeOtPanelProps {
  date: string;
  shift: WorkShift;
  clinic: string;
  staffList: StaffMember[];
  otRecords: OTAttendance[];
  existingOtForSlot: OTAttendance[];
  premiumSubClinics?: string[];
  settings?: SystemSettings;
  isAdmin?: boolean;
  otHours: number;
  onOtHoursChange: (hours: number) => void;
  selectedStaffIds: string[];
  onSelectedStaffIdsChange: React.Dispatch<React.SetStateAction<string[]>>;
  selectedOtHoursByStaffId: Record<string, number>;
  onSelectedOtHoursByStaffIdChange: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  externalOtStaff: InlineExternalOtDraft[];
  onExternalOtStaffChange: React.Dispatch<React.SetStateAction<InlineExternalOtDraft[]>>;
  extEmployeeCode: string;
  onExtEmployeeCodeChange: (v: string) => void;
  extName: string;
  onExtNameChange: (v: string) => void;
  extPosition: StaffPosition;
  onExtPositionChange: (v: StaffPosition) => void;
  extAffiliation: string;
  onExtAffiliationChange: (v: string) => void;
  extOtHours: number;
  onExtOtHoursChange: (v: number) => void;
  rememberExtOnAdd: boolean;
  onRememberExtOnAddChange: (v: boolean) => void;
  otValidationError?: string;
  onClearValidationError?: () => void;
  onSaveExternalOtPresets?: (
    presets: ExternalOtStaffPreset[]
  ) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string } | void;
  onDeleteOT?: (id: string, reason: string) => void;
  headcountBreakdown: OtHeadcountBreakdown;
  currentEnteredStaffSum: number;
  onApplyHeadcountFromOt: () => void;
  panelRef?: React.RefObject<HTMLDivElement | null>;
}

export const InlineOutTimeOtPanel: React.FC<InlineOutTimeOtPanelProps> = ({
  date,
  shift,
  clinic,
  staffList,
  otRecords,
  existingOtForSlot,
  premiumSubClinics = DEFAULT_PREMIUM_SUB_CLINICS,
  settings,
  isAdmin = false,
  otHours,
  onOtHoursChange,
  selectedStaffIds,
  onSelectedStaffIdsChange,
  selectedOtHoursByStaffId,
  onSelectedOtHoursByStaffIdChange,
  externalOtStaff,
  onExternalOtStaffChange,
  extEmployeeCode,
  onExtEmployeeCodeChange,
  extName,
  onExtNameChange,
  extPosition,
  onExtPositionChange,
  extAffiliation,
  onExtAffiliationChange,
  extOtHours,
  onExtOtHoursChange,
  rememberExtOnAdd,
  onRememberExtOnAddChange,
  otValidationError = '',
  onClearValidationError,
  onSaveExternalOtPresets,
  onDeleteOT,
  headcountBreakdown,
  currentEnteredStaffSum,
  onApplyHeadcountFromOt,
  panelRef,
}) => {
  const [otSearch, setOtSearch] = useState('');
  const [showExternalForm, setShowExternalForm] = useState(false);
  const [extError, setExtError] = useState('');
  const [extPresetSearch, setExtPresetSearch] = useState('');
  const [extPresetNotice, setExtPresetNotice] = useState('');
  const [isSavingExtPresets, setIsSavingExtPresets] = useState(false);
  const [pendingDeleteOtId, setPendingDeleteOtId] = useState<string | null>(null);

  // Remembered external/guest OT staff presets (synced with Supabase + Sheets backup + localStorage cache)
  const [localExternalPresets, setLocalExternalPresets] = useState<ExternalOtStaffPreset[]>(() => {
    if (Array.isArray(settings?.externalOtStaffPresets)) {
      return normalizeExternalOtStaffPresets(settings.externalOtStaffPresets);
    }
    try {
      const raw = localStorage.getItem('pcmc_external_ot_presets');
      return raw ? normalizeExternalOtStaffPresets(JSON.parse(raw)) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (settings?.externalOtStaffPresets === undefined) return;
    const normalized = normalizeExternalOtStaffPresets(settings.externalOtStaffPresets);
    setLocalExternalPresets(normalized);
    try {
      localStorage.setItem('pcmc_external_ot_presets', JSON.stringify(normalized));
    } catch {
      // ignore localStorage failure
    }
  }, [settings?.externalOtStaffPresets]);

  const savedExternalPresets = useMemo(() => {
    return [...localExternalPresets].sort((a, b) => {
      const ta = a.lastUsedAt || '';
      const tb = b.lastUsedAt || '';
      if (ta !== tb) return tb.localeCompare(ta);
      return a.name.localeCompare(b.name, 'th');
    });
  }, [localExternalPresets]);

  const historicalExternalCandidates = useMemo(() => {
    const savedKeys = new Set(
      savedExternalPresets.map((p) => normalizeStaffNameKey(p.name) || p.name.trim().toLowerCase())
    );
    const activeOpdKeys = new Set(
      staffList
        .filter((s) => s.status === 'Active')
        .map((s) => normalizeStaffNameKey(s.name) || s.name.trim().toLowerCase())
    );
    const byKey = new Map<
      string,
      {
        key: string;
        name: string;
        employeeCode?: string;
        position: StaffPosition;
        affiliation: string;
        defaultHours: number;
        count: number;
        latestDate: string;
      }
    >();
    otRecords.forEach((o) => {
      if (!isExternalOpdOtRecord(o, staffList)) return;
      const cleanName = (o.staffName || '').replace(/\s+/g, ' ').trim();
      if (!cleanName) return;
      const nameKey = normalizeStaffNameKey(cleanName) || cleanName.toLowerCase();
      if (savedKeys.has(nameKey) || activeOpdKeys.has(nameKey)) return;
      const aff = (o.affiliation || o.homeClinic || 'หน่วยงานภายนอก').replace(/\s+/g, ' ').trim();
      const hrs = getEffectiveOtHours(o);
      const dateStr = o.date || '';
      const existing = byKey.get(nameKey);
      if (!existing) {
        byKey.set(nameKey, {
          key: nameKey,
          name: cleanName,
          ...(o.employeeCode ? { employeeCode: String(o.employeeCode).trim() } : {}),
          position: normalizeStaffPosition(o.position),
          affiliation: aff,
          defaultHours: hrs,
          count: 1,
          latestDate: dateStr,
        });
      } else {
        existing.count += 1;
        if (dateStr >= existing.latestDate) {
          existing.latestDate = dateStr;
          existing.name = cleanName;
          if (o.employeeCode) existing.employeeCode = String(o.employeeCode).trim();
          existing.position = normalizeStaffPosition(o.position);
          if (aff) existing.affiliation = aff;
          if (hrs > 0) existing.defaultHours = hrs;
        }
      }
    });
    return Array.from(byKey.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return b.latestDate.localeCompare(a.latestDate);
    });
  }, [otRecords, staffList, savedExternalPresets]);

  const filteredSavedExternalPresets = useMemo(() => {
    const q = extPresetSearch.trim().toLowerCase();
    if (!q) return savedExternalPresets;
    return savedExternalPresets.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.employeeCode || '').toLowerCase().includes(q) ||
        p.affiliation.toLowerCase().includes(q) ||
        formatPositionLabel(p.position).toLowerCase().includes(q)
    );
  }, [savedExternalPresets, extPresetSearch]);

  const filteredHistoricalExternalCandidates = useMemo(() => {
    const q = extPresetSearch.trim().toLowerCase();
    if (!q) return historicalExternalCandidates;
    return historicalExternalCandidates.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.employeeCode || '').toLowerCase().includes(q) ||
        c.affiliation.toLowerCase().includes(q) ||
        formatPositionLabel(c.position).toLowerCase().includes(q)
    );
  }, [historicalExternalCandidates, extPresetSearch]);

  const activeStaff = useMemo(() => {
    const targetUnit = normalizeWorkloadUnitName(clinic, premiumSubClinics);
    return staffList
      .filter((s) => isStaffActiveOnDate(s, date))
      .sort((a, b) => {
        const aHome = normalizeWorkloadUnitName(a.homeClinic, premiumSubClinics) === targetUnit ? 0 : 1;
        const bHome = normalizeWorkloadUnitName(b.homeClinic, premiumSubClinics) === targetUnit ? 0 : 1;
        if (aHome !== bHome) return aHome - bHome;
        return compareStaffByPositionAndStartDate(a, b);
      });
  }, [staffList, date, clinic, premiumSubClinics]);

  const filteredActiveStaff = useMemo(() => {
    const q = otSearch.toLowerCase().trim();
    if (!q) return activeStaff;
    return activeStaff.filter((s) => {
      const code = getStaffEmployeeCode(s).toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        code.includes(q) ||
        s.position.toLowerCase().includes(q) ||
        formatPositionLabel(s.position).toLowerCase().includes(q) ||
        (s.homeClinic || '').toLowerCase().includes(q)
      );
    });
  }, [activeStaff, otSearch]);

  const findOtConflictForName = (name: string) => {
    const normDate = normalizeWorkloadDateStr(date) || date;
    const normShift = normalizeWorkloadShiftStr(shift) || shift;
    return (
      otRecords.find((o) =>
        isOtDuplicateConflict(
          {
            ...o,
            date: normalizeWorkloadDateStr(o.date) || o.date,
            shift: (normalizeWorkloadShiftStr(o.shift) || o.shift) as WorkShift,
          },
          {
            date: normDate,
            shift: normShift as WorkShift,
            staffName: name,
            workClinic: clinic,
          }
        )
      ) || null
    );
  };

  const persistExternalPresets = async (
    nextList: ExternalOtStaffPreset[],
    noticeText?: string
  ) => {
    const normalized = normalizeExternalOtStaffPresets(nextList);
    setLocalExternalPresets(normalized);
    try {
      localStorage.setItem('pcmc_external_ot_presets', JSON.stringify(normalized));
    } catch {
      // ignore localStorage failure
    }
    if (onSaveExternalOtPresets) {
      setIsSavingExtPresets(true);
      try {
        await Promise.resolve(onSaveExternalOtPresets(normalized));
      } finally {
        setIsSavingExtPresets(false);
      }
    }
    if (noticeText) {
      setExtPresetNotice(noticeText);
      setTimeout(() => setExtPresetNotice(''), 2800);
    }
  };

  const toggleSelectStaff = (id: string) => {
    onClearValidationError?.();
    onSelectedStaffIdsChange((prev) => {
      if (prev.includes(id)) {
        return prev.filter((x) => x !== id);
      }
      onSelectedOtHoursByStaffIdChange((hrsMap) => ({
        ...hrsMap,
        [id]: hrsMap[id] ?? otHours,
      }));
      return [...prev, id];
    });
  };

  const handleBatchOtHoursChange = (nextVal: number) => {
    const safeVal = Number.isFinite(nextVal) && nextVal > 0 ? Math.min(24, nextVal) : 0.5;
    onOtHoursChange(safeVal);
    onExtOtHoursChange(safeVal);
    onSelectedOtHoursByStaffIdChange((prev) => {
      const next = { ...prev };
      selectedStaffIds.forEach((id) => {
        next[id] = safeVal;
      });
      return next;
    });
  };

  const handleTogglePickRememberedExternal = (item: {
    name: string;
    employeeCode?: string;
    position: StaffPosition;
    affiliation: string;
    defaultHours?: number;
  }) => {
    onClearValidationError?.();
    setExtError('');
    const key = normalizeStaffNameKey(item.name) || item.name.trim().toLowerCase();
    const alreadyPicked = externalOtStaff.some(
      (x) => (normalizeStaffNameKey(x.name) || x.name.trim().toLowerCase()) === key
    );
    if (alreadyPicked) {
      onExternalOtStaffChange((prev) =>
        prev.filter((x) => (normalizeStaffNameKey(x.name) || x.name.trim().toLowerCase()) !== key)
      );
      return;
    }
    const conflict = findOtConflictForName(item.name);
    if (conflict) {
      const exClinic = parseOtWorkClinic(conflict.workClinic).clinic || conflict.workClinic;
      setExtError(
        `ไม่สามารถเลือก ${item.name} ซ้ำได้: มีบันทึกเวรที่ ${exClinic} วันที่ ${formatThaiShortDate(date)} กะ "${shift}" แล้ว`
      );
      return;
    }
    onExternalOtStaffChange((prev) => [
      ...prev,
      {
        tempId: `EXT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ...(item.employeeCode ? { employeeCode: item.employeeCode } : {}),
        name: item.name,
        position: item.position,
        affiliation: item.affiliation,
        hours:
          typeof item.defaultHours === 'number' &&
          Number.isFinite(item.defaultHours) &&
          item.defaultHours > 0
            ? item.defaultHours
            : otHours,
      },
    ]);
  };

  const handleAddExternalStaff = () => {
    setExtError('');
    onClearValidationError?.();
    const trimmedName = extName.trim().replace(/\s+/g, ' ');
    const trimmedAff = extAffiliation.trim().replace(/\s+/g, ' ');
    const trimmedCode = extEmployeeCode.trim();
    if (!trimmedName || !trimmedAff) {
      setExtError('กรุณากรอกทั้ง ชื่อ-สกุล และ สังกัด ของเจ้าหน้าที่เฉพาะกิจให้ครบ');
      return;
    }
    const normKey = normalizeStaffNameKey(trimmedName) || trimmedName.toLowerCase();
    const dupInBatch =
      externalOtStaff.some(
        (x) => (normalizeStaffNameKey(x.name) || x.name.trim().toLowerCase()) === normKey
      ) ||
      selectedStaffIds.some((id) => {
        const st = staffList.find((s) => s.staffId === id);
        return (normalizeStaffNameKey(st?.name || '') || '').toLowerCase() === normKey;
      });
    if (dupInBatch) {
      setExtError(`ไม่สามารถเพิ่มซ้ำได้: ${trimmedName} อยู่ในรายการที่เลือกแล้ว`);
      return;
    }
    const dupInDb = findOtConflictForName(trimmedName);
    if (dupInDb) {
      const exClinic = parseOtWorkClinic(dupInDb.workClinic).clinic || dupInDb.workClinic;
      setExtError(
        `ไม่สามารถเพิ่มซ้ำได้: ${trimmedName} มีบันทึกเวรที่ ${exClinic} วันที่ ${formatThaiShortDate(date)} กะ "${shift}" แล้ว`
      );
      return;
    }
    const safeHrs = Number.isFinite(extOtHours) && extOtHours > 0 ? Math.min(24, extOtHours) : otHours;
    onExternalOtStaffChange((prev) => [
      ...prev,
      {
        tempId: `EXT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ...(trimmedCode ? { employeeCode: trimmedCode } : {}),
        name: trimmedName,
        position: extPosition,
        affiliation: trimmedAff,
        hours: safeHrs,
      },
    ]);
    if (rememberExtOnAdd) {
      const nowIso = new Date().toISOString();
      const nextMap = new Map<string, ExternalOtStaffPreset>();
      localExternalPresets.forEach((p) => {
        nextMap.set(normalizeStaffNameKey(p.name) || p.name.trim().toLowerCase(), p);
      });
      const existing = nextMap.get(normKey);
      nextMap.set(normKey, {
        id: existing?.id || `EXTP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: trimmedName,
        ...(trimmedCode ? { employeeCode: trimmedCode } : existing?.employeeCode ? { employeeCode: existing.employeeCode } : {}),
        position: extPosition,
        affiliation: trimmedAff,
        defaultHours: safeHrs,
        lastUsedAt: nowIso,
      });
      void persistExternalPresets(Array.from(nextMap.values()), `จำชื่อ "${trimmedName}" ไว้แล้ว`);
    }
    onExtNameChange('');
    onExtEmployeeCodeChange('');
    onExtAffiliationChange('');
    onExtOtHoursChange(otHours);
  };

  const readyExtDraft = Boolean(extName.trim() && extAffiliation.trim());
  const newSelectedCount = selectedStaffIds.length + externalOtStaff.length + (readyExtDraft ? 1 : 0);
  const totalCoveredCount = existingOtForSlot.length + newSelectedCount;
  const hasAnyConflict = useMemo(() => {
    const opdConflicts = selectedStaffIds.filter((id) => {
      const st = staffList.find((s) => s.staffId === id);
      return st ? Boolean(findOtConflictForName(st.name)) : false;
    });
    const extConflicts = externalOtStaff.filter((ext) => Boolean(findOtConflictForName(ext.name)));
    return opdConflicts.length + extConflicts.length > 0;
  }, [selectedStaffIds, externalOtStaff, staffList, otRecords, date, shift, clinic]);

  const isHeadcountMismatch =
    totalCoveredCount > 0 && Math.abs(currentEnteredStaffSum - headcountBreakdown.totalUnits) > 0.001;

  return (
    <div
      ref={panelRef}
      className={`rounded-2xl border-2 p-4 space-y-3.5 shadow-2xs transition-colors ${
        totalCoveredCount === 0
          ? 'border-amber-400 bg-gradient-to-br from-amber-50/80 via-orange-50/40 to-white'
          : hasAnyConflict
          ? 'border-red-300 bg-red-50/40'
          : 'border-teal-300 bg-gradient-to-br from-teal-50/70 via-cyan-50/40 to-white'
      }`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-2xs text-white ${
              totalCoveredCount === 0 ? 'bg-amber-600' : 'bg-teal-700'
            }`}
          >
            <Users className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-extrabold text-gray-900">
                รายชื่อเจ้าหน้าที่ที่มาทำงาน OT (บังคับระบุก่อนลงยอดนอกเวลา)
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200">
                * จำเป็น
              </span>
            </div>
            <p className="text-[11px] text-gray-600 mt-0.5">
              วันที่ <strong>{formatThaiShortDate(date)}</strong> • กะ <strong>{shift}</strong> • แผนก{' '}
              <strong className="text-teal-900">{clinic}</strong> (บันทึกครั้งเดียวทั้ง OT และภาระงาน)
            </p>
          </div>
        </div>

        {/* Status Pill */}
        <div
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border shrink-0 self-start sm:self-center ${
            totalCoveredCount === 0
              ? 'bg-white border-amber-300 text-amber-900'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          {totalCoveredCount === 0 ? (
            <>
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
              <span>ยังไม่ได้ระบุ OT (0 คน)</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                ระบุแล้ว {totalCoveredCount} คน
                {existingOtForSlot.length > 0 && newSelectedCount > 0
                  ? ` (เดิม ${existingOtForSlot.length} + ใหม่ ${newSelectedCount})`
                  : existingOtForSlot.length > 0
                  ? ' (บันทึกไว้แล้ว)'
                  : ' (จะบันทึกพร้อมภาระงาน)'}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Existing OT already saved for this date+shift+clinic */}
      {existingOtForSlot.length > 0 && (
        <div className="rounded-xl bg-white/90 border border-teal-200 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-teal-950 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>เจ้าหน้าที่ OT ที่บันทึกไว้แล้วในรอบนี้ ({existingOtForSlot.length} คน)</span>
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {existingOtForSlot.map((o) => {
              const effHrs = getEffectiveOtHours(o);
              const isExt = isExternalOpdOtRecord(o, staffList);
              const isConfirming = pendingDeleteOtId === o.id;
              return (
                <div
                  key={o.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50/80 border border-teal-200 text-[11px] text-teal-950"
                >
                  <span className="font-bold">{o.staffName}</span>
                  <span className="text-teal-700">
                    ({formatPositionLabel(getWorkloadRolePosition(o.position))} • {formatOtHourNum(effHrs)} ชม.)
                  </span>
                  {isExt && (
                    <span className="text-[9.5px] font-semibold px-1 py-0.2 rounded bg-indigo-100 text-indigo-800">
                      ภายนอก
                    </span>
                  )}
                  {isAdmin && onDeleteOT && (
                    isConfirming ? (
                      <span className="inline-flex items-center gap-1 ml-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteOT(o.id, 'ลบรายการ OT จากหน้าบันทึกภาระงานนอกเวลา');
                            setPendingDeleteOtId(null);
                          }}
                          className="text-[10px] font-bold text-white bg-red-600 hover:bg-red-700 px-1.5 py-0.5 rounded cursor-pointer"
                        >
                          ยืนยันลบ
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteOtId(null)}
                          className="text-[10px] text-gray-500 hover:text-gray-800 px-1 cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPendingDeleteOtId(o.id)}
                        title="ลบรายการ OT นี้"
                        className="text-gray-400 hover:text-red-600 cursor-pointer ml-0.5"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sync Headcount Hint Bar */}
      {totalCoveredCount > 0 && (
        <div
          className={`rounded-xl px-3 py-2 border flex flex-wrap items-center justify-between gap-2 text-[11px] ${
            isHeadcountMismatch
              ? 'bg-sky-50/90 border-sky-300 text-sky-950'
              : 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
          }`}
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-bold">สรุปกำลังคนจากรายชื่อ OT:</span>
            <span>RN <strong>{headcountBreakdown.rn}</strong></span>
            <span>• PN <strong>{headcountBreakdown.pn}</strong></span>
            <span>• NA <strong>{headcountBreakdown.na}</strong></span>
            <span>• ทั่วไป <strong>{headcountBreakdown.clerk}</strong></span>
            <span>• บริการ <strong>{headcountBreakdown.serviceWorker}</strong></span>
            <span className="text-gray-600">(รวม {headcountBreakdown.totalUnits.toFixed(1)} แรง)</span>
          </div>
          {isHeadcountMismatch ? (
            <button
              type="button"
              onClick={onApplyHeadcountFromOt}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-600 text-white font-bold text-[11px] shadow-2xs cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>ดึงจำนวนกำลังคนจากรายชื่อ OT</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
              <Check className="w-3.5 h-3.5" />
              <span>ตรงกับช่องกำลังคนแล้ว</span>
            </span>
          )}
        </div>
      )}

      {/* Default OT Hours Setter */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white/90 border border-gray-200 rounded-xl px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-gray-800">
          <Clock className="w-3.5 h-3.5 text-teal-700" />
          <span>ชั่วโมง OT ค่าเริ่มต้น (ชม./คน):</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="number"
            step="0.5"
            min="0.5"
            max="24"
            value={otHours}
            onChange={(e) => handleBatchOtHoursChange(Number(e.target.value))}
            className="w-16 text-xs font-extrabold text-center rounded-lg border border-teal-300 bg-teal-50/50 py-1 px-1.5 text-teal-950 outline-none focus:ring-2 focus:ring-teal-500"
          />
          {[4, 4.5, 5, 6, 7, 8].map((hPreset) => (
            <button
              key={hPreset}
              type="button"
              onClick={() => handleBatchOtHoursChange(hPreset)}
              className={`px-2 py-1 text-[11px] font-bold rounded-md border transition-colors cursor-pointer ${
                Math.abs(otHours - hPreset) < 0.001
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-teal-50'
              }`}
            >
              {hPreset}
            </button>
          ))}
        </div>
      </div>

      {/* Selected New OT Drafts Summary Pills */}
      {(selectedStaffIds.length > 0 || externalOtStaff.length > 0) && (
        <div className="rounded-xl bg-teal-50/80 border border-teal-200 p-2.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-teal-950">
              รายชื่อที่จะเพิ่มบันทึก OT พร้อมภาระงานรอบนี้ ({selectedStaffIds.length + externalOtStaff.length} คน):
            </span>
            <button
              type="button"
              onClick={() => {
                onSelectedStaffIdsChange([]);
                onSelectedOtHoursByStaffIdChange({});
                onExternalOtStaffChange([]);
              }}
              className="text-[10.5px] font-semibold text-red-600 hover:underline cursor-pointer"
            >
              ล้างที่เลือกทั้งหมด
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {selectedStaffIds.map((id) => {
              const st = staffList.find((s) => s.staffId === id);
              const hrs = selectedOtHoursByStaffId[id] ?? otHours;
              const isConflict = st ? Boolean(findOtConflictForName(st.name)) : false;
              return (
                <div
                  key={id}
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] bg-white ${
                    isConflict ? 'border-red-300 text-red-900' : 'border-teal-300 text-teal-950'
                  }`}
                >
                  <span className="font-bold">{st?.name || id}</span>
                  <span className="text-[10px] text-gray-500">
                    ({formatPositionLabel(getWorkloadRolePosition(st?.position))})
                  </span>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="24"
                    value={hrs}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      onSelectedOtHoursByStaffIdChange((prev) => ({
                        ...prev,
                        [id]: Number.isFinite(v) && v > 0 ? Math.min(24, v) : 0.5,
                      }));
                    }}
                    className="w-10 text-[10.5px] font-bold text-center border border-teal-200 rounded bg-teal-50/40 px-0.5 py-0.2 outline-none"
                  />
                  <span className="text-[10px] text-teal-700">ชม.</span>
                  <button
                    type="button"
                    onClick={() => toggleSelectStaff(id)}
                    className="text-gray-400 hover:text-red-600 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}

            {externalOtStaff.map((ext) => (
              <div
                key={ext.tempId}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-indigo-300 bg-white text-[11px] text-indigo-950"
              >
                <span className="text-[9.5px] font-bold px-1 rounded bg-indigo-100 text-indigo-800">
                  นอก OPD
                </span>
                <span className="font-bold">{ext.name}</span>
                <span className="text-[10px] text-indigo-700">
                  ({formatPositionLabel(ext.position)} • {ext.affiliation})
                </span>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="24"
                  value={ext.hours}
                  onChange={(e) => {
                    const nextHrs = Math.min(24, Math.max(0.5, Number(e.target.value) || 0.5));
                    onExternalOtStaffChange((prev) =>
                      prev.map((item) =>
                        item.tempId === ext.tempId ? { ...item, hours: nextHrs } : item
                      )
                    );
                  }}
                  className="w-10 text-[10.5px] font-bold text-center border border-indigo-200 rounded bg-indigo-50/40 px-0.5 py-0.2 outline-none"
                />
                <span className="text-[10px] text-indigo-700">ชม.</span>
                <button
                  type="button"
                  onClick={() =>
                    onExternalOtStaffChange((prev) =>
                      prev.filter((item) => item.tempId !== ext.tempId)
                    )
                  }
                  className="text-gray-400 hover:text-red-600 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* OPD Staff Multi-Select List */}
      <div className="bg-white rounded-xl border border-gray-200 p-3 space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="text-xs font-bold text-gray-900">
            คลิกเลือกเจ้าหน้าที่ OPD ที่มาทำงาน OT ({activeStaff.length} คน)
          </span>
          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2" />
            <input
              type="text"
              placeholder="ค้นหาชื่อ, รหัส, ตำแหน่ง, คลินิก..."
              value={otSearch}
              onChange={(e) => setOtSearch(e.target.value)}
              className="w-full text-xs rounded-lg border border-gray-200 bg-slate-50/70 focus:bg-white pl-8 pr-7 py-1.5 outline-none focus:border-teal-400"
            />
            {otSearch && (
              <button
                type="button"
                onClick={() => setOtSearch('')}
                className="absolute right-2 top-1.5 text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="max-h-56 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
          {filteredActiveStaff.map((s) => {
            const isSelected = selectedStaffIds.includes(s.staffId);
            const existingOt = findOtConflictForName(s.name);
            const isBlockedDuplicate = Boolean(existingOt) && !isSelected;
            const existingOtClinic = existingOt
              ? parseOtWorkClinic(existingOt.workClinic).clinic || existingOt.workClinic
              : '';
            const staffCode = getStaffEmployeeCode(s);
            const isSameHome =
              normalizeWorkloadUnitName(s.homeClinic, premiumSubClinics) ===
              normalizeWorkloadUnitName(clinic, premiumSubClinics);
            return (
              <button
                key={s.staffId}
                type="button"
                onClick={() => {
                  if (isBlockedDuplicate) return;
                  toggleSelectStaff(s.staffId);
                }}
                disabled={isBlockedDuplicate}
                className={`text-left p-2 rounded-xl border flex items-center justify-between gap-2 transition-all ${
                  isBlockedDuplicate
                    ? 'bg-red-50/40 border-red-200 text-gray-400 cursor-not-allowed'
                    : isSelected
                    ? 'bg-teal-50 border-teal-400 text-teal-950 font-medium cursor-pointer shadow-2xs'
                    : isSameHome
                    ? 'bg-emerald-50/30 border-emerald-200/80 hover:border-teal-400 hover:bg-teal-50/40 text-gray-800 cursor-pointer'
                    : 'bg-slate-50/50 border-gray-100 hover:border-teal-300 text-gray-700 cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {isSelected ? (
                    <CheckSquare className="w-4 h-4 text-teal-600 shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-gray-300 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="text-[11.5px] font-bold truncate">{s.name}</span>
                      {existingOt && (
                        <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                          ลงแล้ว ({existingOtClinic})
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-gray-500 block truncate">
                      {formatPositionLabel(s.position)}
                      {staffCode ? ` • ${staffCode}` : ''} • {s.homeClinic}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
          {filteredActiveStaff.length === 0 && (
            <div className="col-span-full text-center text-xs text-gray-400 py-4">
              ไม่พบรายชื่อเจ้าหน้าที่ที่ค้นหา
            </div>
          )}
        </div>
      </div>

      {/* Collapsible External / Guest OT Staff Section */}
      <div className="rounded-xl border border-indigo-200/90 bg-indigo-50/50 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowExternalForm((prev) => !prev)}
          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-indigo-100/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-indigo-950">
            <UserPlus className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>เจ้าหน้าที่เฉพาะกิจ / นอกแผนก OPD (ที่จำไว้ {savedExternalPresets.length} คน)</span>
            {externalOtStaff.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white">
                +{externalOtStaff.length}
              </span>
            )}
          </div>
          <span className="text-[11px] font-semibold text-indigo-700 shrink-0">
            {showExternalForm ? 'ซ่อน' : 'เลือก / เพิ่มรายชื่อ'}
          </span>
        </button>

        {showExternalForm && (
          <div className="p-3 pt-1 space-y-2.5 border-t border-indigo-200/70">
            {(savedExternalPresets.length > 0 || historicalExternalCandidates.length > 0) && (
              <div className="bg-white/90 border border-indigo-200/80 rounded-xl p-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold text-indigo-950 flex items-center gap-1">
                    <Bookmark className="w-3 h-3 text-indigo-600" />
                    <span>รายชื่อที่มา OT บ่อย / ที่จำไว้</span>
                    {isSavingExtPresets && (
                      <span className="text-[10px] font-normal text-indigo-500">กำลังซิงค์...</span>
                    )}
                  </span>
                  {savedExternalPresets.length + historicalExternalCandidates.length > 4 && (
                    <input
                      type="text"
                      value={extPresetSearch}
                      onChange={(e) => setExtPresetSearch(e.target.value)}
                      placeholder="ค้นหาชื่อ/สังกัด..."
                      className="w-36 text-[10.5px] px-2 py-0.5 rounded-md border border-indigo-200 bg-indigo-50/40 focus:bg-white outline-none"
                    />
                  )}
                </div>

                {extPresetNotice && (
                  <div className="text-[10.5px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2 py-1 flex items-center gap-1">
                    <Check className="w-3 h-3 shrink-0" />
                    <span>{extPresetNotice}</span>
                  </div>
                )}

                <div className="max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1 pr-0.5">
                  {filteredSavedExternalPresets.map((preset) => {
                    const pKey = normalizeStaffNameKey(preset.name) || preset.name.trim().toLowerCase();
                    const isPicked = externalOtStaff.some(
                      (x) => (normalizeStaffNameKey(x.name) || x.name.trim().toLowerCase()) === pKey
                    );
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleTogglePickRememberedExternal(preset)}
                        className={`text-left px-2 py-1.5 rounded-lg border text-[11px] flex items-center gap-2 cursor-pointer transition-colors ${
                          isPicked
                            ? 'bg-indigo-100 border-indigo-400 text-indigo-950 font-semibold'
                            : 'bg-indigo-50/40 border-indigo-100 hover:border-indigo-300 text-gray-800'
                        }`}
                      >
                        {isPicked ? (
                          <CheckSquare className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="font-bold truncate">{preset.name}</div>
                          <div className="text-[10px] text-indigo-700 truncate">
                            {formatPositionLabel(preset.position)} • {preset.affiliation} •{' '}
                            {formatOtHourNum(preset.defaultHours || otHours)} ชม.
                          </div>
                        </div>
                      </button>
                    );
                  })}

                  {filteredHistoricalExternalCandidates.map((cand) => {
                    const isPicked = externalOtStaff.some(
                      (x) => (normalizeStaffNameKey(x.name) || x.name.trim().toLowerCase()) === cand.key
                    );
                    return (
                      <button
                        key={cand.key}
                        type="button"
                        onClick={() => handleTogglePickRememberedExternal(cand)}
                        className={`text-left px-2 py-1.5 rounded-lg border text-[11px] flex items-center gap-2 cursor-pointer transition-colors ${
                          isPicked
                            ? 'bg-indigo-100 border-indigo-400 text-indigo-950 font-semibold'
                            : 'bg-slate-50 border-slate-200 hover:border-indigo-300 text-gray-800'
                        }`}
                      >
                        {isPicked ? (
                          <CheckSquare className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold truncate flex items-center gap-1">
                            <span className="truncate">{cand.name}</span>
                            <span className="text-[9px] px-1 rounded bg-amber-100 text-amber-800 shrink-0">
                              {cand.count} ครั้ง
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-600 truncate">
                            {formatPositionLabel(cand.position)} • {cand.affiliation}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Add new external staff inline */}
            <div className="space-y-2 bg-white/80 rounded-xl border border-indigo-100 p-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={extName}
                  onChange={(e) => {
                    onExtNameChange(e.target.value);
                    setExtError('');
                  }}
                  placeholder="ชื่อ-สกุล * (เช่น พว.สุภาภรณ์ ดีมาก)"
                  className="sm:col-span-2 w-full text-xs rounded-lg border border-indigo-200 py-1.5 px-2.5 bg-white"
                />
                <input
                  type="text"
                  value={extEmployeeCode}
                  onChange={(e) => onExtEmployeeCodeChange(e.target.value)}
                  placeholder="รหัสบุคลากร (ถ้ามี)"
                  className="w-full text-xs rounded-lg border border-indigo-200 py-1.5 px-2.5 bg-white font-mono"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={extPosition}
                  onChange={(e) => onExtPositionChange(e.target.value as StaffPosition)}
                  className="w-full text-xs rounded-lg border border-indigo-200 py-1.5 px-2 bg-white"
                >
                  {ALL_POSITIONS.map((p) => (
                    <option key={p} value={p}>
                      {POSITION_LABELS[p]}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={extAffiliation}
                  onChange={(e) => {
                    onExtAffiliationChange(e.target.value);
                    setExtError('');
                  }}
                  placeholder="สังกัด * (เช่น ER, ICU)"
                  className="w-full text-xs rounded-lg border border-indigo-200 py-1.5 px-2.5 bg-white"
                />
                <div className="flex items-center gap-1 bg-white border border-indigo-200 rounded-lg px-2 py-1">
                  <span className="text-[10px] font-bold text-indigo-800 shrink-0">ชม.:</span>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="24"
                    value={extOtHours}
                    onChange={(e) => onExtOtHoursChange(Number(e.target.value) || otHours)}
                    className="w-full text-xs font-bold text-center outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[10.5px] text-indigo-900 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberExtOnAdd}
                    onChange={(e) => onRememberExtOnAddChange(e.target.checked)}
                    className="rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>จดจำรายชื่อนี้ไว้ใช้ครั้งถัดไป (ซิงค์ข้ามเครื่อง)</span>
                </label>
                <button
                  type="button"
                  onClick={handleAddExternalStaff}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
                >
                  <BadgePlus className="w-3.5 h-3.5" />
                  <span>เพิ่มเข้าชุด OT</span>
                </button>
              </div>

              {extError && (
                <p className="text-[11px] text-red-600 flex items-center gap-1 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{extError}</span>
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Inline Validation Error inside OT Panel */}
      {otValidationError && (
        <div className="p-2.5 rounded-xl bg-red-50 border border-red-300 text-xs text-red-800 font-semibold flex items-center gap-1.5">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{otValidationError}</span>
        </div>
      )}
    </div>
  );
};
