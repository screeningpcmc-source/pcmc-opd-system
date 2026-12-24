import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  OTAttendance,
  LeaveRecord,
  StaffMember,
  WorkShift,
  HalfDayPeriod,
  LEAVE_TYPES,
  PREMIUM_CLINIC_GROUP,
  LEGACY_PREMIUM_CLINIC_GROUP,
  formatOtWorkClinicValue,
  parseOtWorkClinic,
  formatLeaveNoteWithPeriod,
  isTrainingLeaveType,
  hasValidLeaveReason,
  isLeaveReasonRequired,
  isLeaveDuplicateConflict,
  normalizeStaffNameKey,
  normalizeWorkloadDateStr,
  formatPositionLabel,
} from '../types';
import { formatThaiShortDate } from '../utils/thaiDate';
import {
  X,
  ArrowRightLeft,
  GraduationCap,
  CalendarOff,
  Trash2,
  Save,
  AlertCircle,
  Lock,
  Loader2,
  KeyRound,
} from 'lucide-react';

type EditMode = 'edit_ot' | 'convert_training' | 'convert_leave' | 'delete_ot';

export interface EditCrossCoverageModalProps {
  otRecord: OTAttendance | null;
  staffList: StaffMember[];
  existingLeaves: LeaveRecord[];
  allClinics: string[];
  leaveTypes?: string[];
  isAdmin?: boolean;
  onPromptAdminUnlock?: () => void;
  onClose: () => void;
  onUpdateOT?: (updated: OTAttendance, reason: string) => Promise<void> | void;
  onDeleteOT?: (id: string, reason: string) => Promise<void> | void;
  onSaveLeave?: (leave: LeaveRecord) => Promise<boolean> | boolean | void;
}

export const EditCrossCoverageModal: React.FC<EditCrossCoverageModalProps> = ({
  otRecord,
  staffList,
  existingLeaves,
  allClinics,
  leaveTypes = LEAVE_TYPES,
  isAdmin = false,
  onPromptAdminUnlock,
  onClose,
  onUpdateOT,
  onDeleteOT,
  onSaveLeave,
}) => {
  const [mode, setMode] = useState<EditMode>('edit_ot');
  const [homeClinic, setHomeClinic] = useState('');
  const [workClinic, setWorkClinic] = useState('');
  const [shift, setShift] = useState<WorkShift>('ในเวลา 08:00-16:00');
  const [amount, setAmount] = useState<1 | 0.5>(1);
  const [periodLabel, setPeriodLabel] = useState<HalfDayPeriod>('ครึ่งวันเช้า');
  const [hours, setHours] = useState<string>('');
  const [targetLeaveClinic, setTargetLeaveClinic] = useState('');
  const [trainingTopic, setTrainingTopic] = useState('');
  const [selectedLeaveType, setSelectedLeaveType] = useState('ลาป่วย');
  const [leaveNote, setLeaveNote] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const clinicOptions = useMemo(() => {
    const clean = Array.from(
      new Set([...allClinics, PREMIUM_CLINIC_GROUP])
    ).filter((c) => c && c !== LEGACY_PREMIUM_CLINIC_GROUP);
    if (homeClinic && !clean.includes(homeClinic)) clean.push(homeClinic);
    if (workClinic && !clean.includes(workClinic)) clean.push(workClinic);
    if (targetLeaveClinic && !clean.includes(targetLeaveClinic)) clean.push(targetLeaveClinic);
    return clean;
  }, [allClinics, homeClinic, workClinic, targetLeaveClinic]);

  const trainingLeaveTypeValue = useMemo(() => {
    return leaveTypes.find((lt) => isTrainingLeaveType(lt)) || 'ไปอบรม/ประชุม';
  }, [leaveTypes]);

  const regularLeaveTypes = useMemo(() => {
    const filtered = leaveTypes.filter((lt) => !isTrainingLeaveType(lt));
    return filtered.length > 0 ? filtered : ['ลาป่วย', 'ลากิจ', 'ลาพักผ่อน'];
  }, [leaveTypes]);

  const matchedStaff = useMemo(() => {
    if (!otRecord) return null;
    const key = normalizeStaffNameKey(otRecord.staffName);
    return staffList.find((s) => normalizeStaffNameKey(s.name) === key) || null;
  }, [otRecord, staffList]);

  const initializedForIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!otRecord) {
      initializedForIdRef.current = null;
      return;
    }
    if (initializedForIdRef.current === otRecord.id) return;
    initializedForIdRef.current = otRecord.id;

    const parsed = parseOtWorkClinic(otRecord.workClinic);
    const key = normalizeStaffNameKey(otRecord.staffName);
    const staff = staffList.find((s) => normalizeStaffNameKey(s.name) === key) || null;
    const resolvedHome = otRecord.homeClinic || staff?.homeClinic || '';

    setMode('edit_ot');
    setHomeClinic(resolvedHome);
    setWorkClinic(parsed.clinic || otRecord.workClinic || '');
    setShift(otRecord.shift || 'ในเวลา 08:00-16:00');
    const effAmt: 1 | 0.5 = parsed.amount === 0.5 ? 0.5 : 1;
    setAmount(effAmt);
    setPeriodLabel(parsed.periodLabel || 'ครึ่งวันเช้า');
    setHours(otRecord.hours ? String(otRecord.hours) : '');
    setTargetLeaveClinic(staff?.homeClinic || resolvedHome || parsed.clinic || '');
    setTrainingTopic('');
    setSelectedLeaveType(regularLeaveTypes[0] || 'ลาป่วย');
    setLeaveNote('');
    setReason('');
    setError('');
    setIsSaving(false);
  }, [otRecord, staffList, regularLeaveTypes]);

  useEffect(() => {
    if (!otRecord || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [otRecord, isSaving, onClose]);

  if (!otRecord) return null;

  const otDateNorm = normalizeWorkloadDateStr(otRecord.date) || otRecord.date;
  const parsedOrig = parseOtWorkClinic(otRecord.workClinic);
  const effectiveHoursNum = hours.trim() ? Number(hours) : undefined;

  const handleConfirm = async () => {
    setError('');
    if (!isAdmin) {
      setError('การแก้ไขรายการนี้สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin PIN)');
      return;
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      setError('กรุณาระบุเหตุผลการแก้ไข/เปลี่ยนประเภทเพื่อบันทึกประวัติการตรวจสอบ');
      return;
    }

    if (mode === 'edit_ot') {
      if (!workClinic.trim()) {
        setError('กรุณาเลือกแผนกที่ไปปฏิบัติงาน');
        return;
      }
      if (!onUpdateOT) {
        setError('ไม่พบฟังก์ชันบันทึกการแก้ไข OT');
        return;
      }
      const updatedWorkClinic = formatOtWorkClinicValue(
        workClinic.trim(),
        amount,
        amount === 0.5 ? periodLabel : ''
      );
      const updated: OTAttendance = {
        ...otRecord,
        homeClinic: homeClinic.trim() || otRecord.homeClinic,
        workClinic: updatedWorkClinic,
        shift,
        ...(effectiveHoursNum && Number.isFinite(effectiveHoursNum) && effectiveHoursNum > 0
          ? { hours: Math.min(24, effectiveHoursNum) }
          : otRecord.hours !== undefined
          ? { hours: undefined }
          : {}),
      };
      setIsSaving(true);
      try {
        await Promise.resolve(onUpdateOT(updated, cleanReason));
        onClose();
      } finally {
        setIsSaving(false);
      }
      return;
    }

    if (mode === 'delete_ot') {
      if (!onDeleteOT) {
        setError('ไม่พบฟังก์ชันลบรายการ OT');
        return;
      }
      setIsSaving(true);
      try {
        await Promise.resolve(onDeleteOT(otRecord.id, cleanReason));
        onClose();
      } finally {
        setIsSaving(false);
      }
      return;
    }

    // Mode: convert_training OR convert_leave
    if (!onSaveLeave || !onDeleteOT) {
      setError('ไม่พบฟังก์ชันเปลี่ยนประเภทรายการ');
      return;
    }
    const leaveTypeToSave =
      mode === 'convert_training' ? trainingLeaveTypeValue : selectedLeaveType;
    const rawNote =
      mode === 'convert_training'
        ? (trainingTopic.trim() || 'ไปอบรม/ประชุม')
        : leaveNote.trim();
    const finalNote = formatLeaveNoteWithPeriod(
      rawNote,
      amount,
      amount === 0.5 ? periodLabel : ''
    );

    if (mode === 'convert_leave' && !hasValidLeaveReason(leaveTypeToSave, finalNote)) {
      setError(`กรุณาระบุเหตุผลสำหรับ "${leaveTypeToSave}" ก่อนบันทึก (ยกเว้นลาพักผ่อน)`);
      return;
    }

    const candidateLeave: LeaveRecord = {
      id: `LV-CONV-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      startDate: otDateNorm,
      endDate: otDateNorm,
      staffName: normalizeStaffNameKey(otRecord.staffName),
      position: matchedStaff?.position || otRecord.position,
      clinic: targetLeaveClinic || matchedStaff?.homeClinic || otRecord.homeClinic || parsedOrig.clinic,
      leaveType: leaveTypeToSave,
      days: amount,
      note: finalNote,
    };

    const dupLeave = existingLeaves.find((l) => isLeaveDuplicateConflict(l, candidateLeave));
    if (dupLeave) {
      setError(
        `ไม่สามารถเปลี่ยนเป็น "${leaveTypeToSave}" ได้: ${otRecord.staffName} มีรายการ "${dupLeave.leaveType}" ในวันที่ ${formatThaiShortDate(otDateNorm)} ซ้ำซ้อนอยู่แล้ว`
      );
      return;
    }

    setIsSaving(true);
    try {
      const savedOk = await Promise.resolve(onSaveLeave(candidateLeave));
      if (savedOk === false) {
        return;
      }
      const deleteAuditReason =
        mode === 'convert_training'
          ? `เปลี่ยนเป็นไปอบรม/ประชุม: ${cleanReason}`
          : `เปลี่ยนเป็น${leaveTypeToSave}: ${cleanReason}`;
      await Promise.resolve(onDeleteOT(otRecord.id, deleteAuditReason));
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const modalContent = (
    <div
      data-modal-dialog="true"
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-3 sm:p-4 overflow-y-auto"
      onClick={() => !isSaving && onClose()}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-white shadow-2xl border border-gray-200 overflow-hidden my-auto max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-slate-50 via-emerald-50/60 to-cyan-50/60 border-b border-gray-200 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>แก้ไขรายการไปช่วย / รับคนมาช่วย</span>
            </h3>
            <p className="text-xs text-gray-600 mt-0.5">
              <strong>{otRecord.staffName}</strong> ({formatPositionLabel(matchedStaff?.position || otRecord.position)})
              {' • '}วันที่ <strong>{formatThaiShortDate(otDateNorm)}</strong>
            </p>
            <p className="text-[11px] text-gray-500 mt-0.5">
              เดิม: จาก <strong>{otRecord.homeClinic || '-'}</strong> → <strong>{parsedOrig.clinic || otRecord.workClinic}</strong>
              {' '}({parsedOrig.amount} แรง{parsedOrig.periodLabel ? ` • ${parsedOrig.periodLabel}` : ''}) • กะ {otRecord.shift}
            </p>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {!isAdmin ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3 text-center">
              <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-amber-950">
                  ต้องปลดล็อกสิทธิ์ผู้ดูแลระบบ (Admin PIN) ก่อนแก้ไข
                </p>
                <p className="text-[11px] text-amber-800">
                  เพื่อป้องกันการแก้ไขข้อมูลย้อนหลังโดยไม่ตั้งใจ ระบบจะบันทึกชื่อผู้แก้ไขและเหตุผลไว้ในประวัติการตรวจสอบ
                </p>
              </div>
              {onPromptAdminUnlock && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onPromptAdminUnlock();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>ไปหน้าปลดล็อก Admin PIN</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mode Switcher Tabs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => { setMode('edit_ot'); setError(''); }}
                  className={`py-2 px-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 whitespace-nowrap transition-all cursor-pointer ${
                    mode === 'edit_ot'
                      ? 'bg-white text-emerald-800 shadow-xs'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                  <span>แก้ไขช่วยงาน</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setMode('convert_training'); setError(''); }}
                  className={`py-2 px-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 whitespace-nowrap transition-all cursor-pointer ${
                    mode === 'convert_training'
                      ? 'bg-white text-cyan-800 shadow-xs'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                  <span>อบรม/ประชุม</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setMode('convert_leave'); setError(''); }}
                  className={`py-2 px-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 whitespace-nowrap transition-all cursor-pointer ${
                    mode === 'convert_leave'
                      ? 'bg-white text-amber-800 shadow-xs'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <CalendarOff className="w-3.5 h-3.5 shrink-0" />
                  <span>เป็นวันลา</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setMode('delete_ot'); setError(''); }}
                  className={`py-2 px-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 whitespace-nowrap transition-all cursor-pointer ${
                    mode === 'delete_ot'
                      ? 'bg-white text-red-700 shadow-xs'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>ลบรายการ</span>
                </button>
              </div>

              {/* Mode: Edit Cross-Coverage OT */}
              {mode === 'edit_ot' && (
                <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 mb-1">
                        ต้นสังกัด / มาจากแผนก
                      </label>
                      <select
                        value={homeClinic}
                        onChange={(e) => setHomeClinic(e.target.value)}
                        className="w-full text-xs rounded-lg border border-gray-300 bg-white py-2 px-2.5"
                      >
                        {clinicOptions.map((c) => (
                          <option key={`h-${c}`} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 mb-1">
                        แผนกที่ไปช่วย / รับมาช่วย
                      </label>
                      <select
                        value={workClinic}
                        onChange={(e) => setWorkClinic(e.target.value)}
                        className="w-full text-xs rounded-lg border border-gray-300 bg-white py-2 px-2.5 font-semibold text-emerald-950"
                      >
                        {clinicOptions.map((c) => (
                          <option key={`w-${c}`} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 mb-1">กะเวลา</label>
                      <select
                        value={shift}
                        onChange={(e) => setShift(e.target.value as WorkShift)}
                        className="w-full text-xs rounded-lg border border-gray-300 bg-white py-2 px-2"
                      >
                        <option value="ในเวลา 08:00-16:00">ในเวลา 08:00-16:00</option>
                        <option value="OT ในเวลาราชการ 08:00-16:00">OT ในเวลาราชการ 08:00-16:00</option>
                        <option value="นอกเวลาเย็น 16:00-20:00">นอกเวลาเย็น 16:00-20:00</option>
                        <option value="นอกเวลาวันหยุด 08:00-12:00">นอกเวลาวันหยุด 08:00-12:00</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 mb-1">จำนวนแรง</label>
                      <select
                        value={amount}
                        onChange={(e) => {
                          const nextAmt: 1 | 0.5 = Number(e.target.value) === 0.5 ? 0.5 : 1;
                          setAmount(nextAmt);
                          const fullDefault =
                            shift === 'ในเวลา 08:00-16:00' || shift === 'OT ในเวลาราชการ 08:00-16:00'
                              ? 7
                              : 4;
                          const nextDefault =
                            nextAmt === 0.5 ? Math.round(fullDefault * 0.5 * 100) / 100 : fullDefault;
                          setHours(String(nextDefault));
                        }}
                        className="w-full text-xs rounded-lg border border-gray-300 bg-white py-2 px-2 font-bold"
                      >
                        <option value={1}>1 แรง (เต็มกะ)</option>
                        <option value={0.5}>0.5 แรง (ครึ่งกะ)</option>
                      </select>
                    </div>
                    {amount === 0.5 ? (
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          ช่วงเวลา (
                          {shift === 'ในเวลา 08:00-16:00' || shift === 'OT ในเวลาราชการ 08:00-16:00'
                            ? '3.5'
                            : '2'}{' '}
                          ชม.)
                        </label>
                        <select
                          value={periodLabel}
                          onChange={(e) => setPeriodLabel(e.target.value as HalfDayPeriod)}
                          className="w-full text-xs rounded-lg border border-gray-300 bg-white py-2 px-2"
                        >
                          <option value="ครึ่งวันเช้า">ครึ่งวันเช้า</option>
                          <option value="ครึ่งวันบ่าย">ครึ่งวันบ่าย</option>
                        </select>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          ชม. (ถ้ามี)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0.5"
                          max="24"
                          value={hours}
                          onChange={(e) => setHours(e.target.value)}
                          placeholder="อัตโนมัติ"
                          className="w-full text-xs rounded-lg border border-gray-300 bg-white py-2 px-2"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Mode: Convert to Training/Meeting */}
              {mode === 'convert_training' && (
                <div className="space-y-3 rounded-xl border border-cyan-200 bg-cyan-50/60 p-3.5">
                  <p className="text-[11px] text-cyan-950 leading-relaxed">
                    ระบบจะบันทึก <strong>{otRecord.staffName}</strong> เป็น <strong>"{trainingLeaveTypeValue}"</strong>{' '}
                    แทนรายการไปช่วย/รับคนมาช่วย และลบรายการช่วยงานเดิมออกพร้อมคำนวณยอดกำลังคนของวันที่{' '}
                    <strong>{formatThaiShortDate(otDateNorm)}</strong> ใหม่ให้อัตโนมัติ
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 mb-1">
                        หน่วยงานต้นสังกัด (หักกำลังคนหน่วยนี้)
                      </label>
                      <select
                        value={targetLeaveClinic}
                        onChange={(e) => setTargetLeaveClinic(e.target.value)}
                        className="w-full text-xs rounded-lg border border-cyan-300 bg-white py-2 px-2.5"
                      >
                        {clinicOptions.map((c) => (
                          <option key={`tr-${c}`} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">จำนวนวัน</label>
                        <select
                          value={amount}
                          onChange={(e) => setAmount(Number(e.target.value) === 0.5 ? 0.5 : 1)}
                          className="w-full text-xs rounded-lg border border-cyan-300 bg-white py-2 px-2 font-bold"
                        >
                          <option value={1}>1 วัน</option>
                          <option value={0.5}>0.5 วัน</option>
                        </select>
                      </div>
                      {amount === 0.5 && (
                        <div>
                          <label className="block text-[11px] font-bold text-gray-700 mb-1">ช่วง</label>
                          <select
                            value={periodLabel}
                            onChange={(e) => setPeriodLabel(e.target.value as HalfDayPeriod)}
                            className="w-full text-xs rounded-lg border border-cyan-300 bg-white py-2 px-2"
                          >
                            <option value="ครึ่งวันเช้า">เช้า</option>
                            <option value="ครึ่งวันบ่าย">บ่าย</option>
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      หัวข้ออบรม / ประชุม (ไม่บังคับ)
                    </label>
                    <input
                      type="text"
                      value={trainingTopic}
                      onChange={(e) => setTrainingTopic(e.target.value)}
                      placeholder="เช่น ประชุมวิชาการ, อบรม CPR"
                      className="w-full text-xs rounded-lg border border-cyan-300 bg-white py-2 px-2.5"
                    />
                  </div>
                </div>
              )}

              {/* Mode: Convert to Leave */}
              {mode === 'convert_leave' && (
                <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
                  <p className="text-[11px] text-amber-950 leading-relaxed">
                    ระบบจะบันทึก <strong>{otRecord.staffName}</strong> เป็นรายการ <strong>วันลา</strong>{' '}
                    แทนรายการไปช่วย/รับคนมาช่วย และลบรายการช่วยงานเดิมออกพร้อมคำนวณยอดกำลังคนใหม่ให้อัตโนมัติ
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 mb-1">ประเภทการลา</label>
                      <select
                        value={selectedLeaveType}
                        onChange={(e) => setSelectedLeaveType(e.target.value)}
                        className="w-full text-xs rounded-lg border border-amber-300 bg-white py-2 px-2.5 font-semibold"
                      >
                        {regularLeaveTypes.map((lt) => (
                          <option key={lt} value={lt}>{lt}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 mb-1">
                        หน่วยงานต้นสังกัด
                      </label>
                      <select
                        value={targetLeaveClinic}
                        onChange={(e) => setTargetLeaveClinic(e.target.value)}
                        className="w-full text-xs rounded-lg border border-amber-300 bg-white py-2 px-2.5"
                      >
                        {clinicOptions.map((c) => (
                          <option key={`lv-${c}`} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 mb-1">จำนวนวัน</label>
                      <select
                        value={amount}
                        onChange={(e) => setAmount(Number(e.target.value) === 0.5 ? 0.5 : 1)}
                        className="w-full text-xs rounded-lg border border-amber-300 bg-white py-2 px-2 font-bold"
                      >
                        <option value={1}>1 วัน</option>
                        <option value={0.5}>0.5 วัน</option>
                      </select>
                    </div>
                    {amount === 0.5 && (
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">ช่วง</label>
                        <select
                          value={periodLabel}
                          onChange={(e) => setPeriodLabel(e.target.value as HalfDayPeriod)}
                          className="w-full text-xs rounded-lg border border-amber-300 bg-white py-2 px-2"
                        >
                          <option value="ครึ่งวันเช้า">ครึ่งวันเช้า</option>
                          <option value="ครึ่งวันบ่าย">ครึ่งวันบ่าย</option>
                        </select>
                      </div>
                    )}
                    <div className={amount === 0.5 ? 'sm:col-span-1' : 'sm:col-span-2'}>
                      <label className="block text-[11px] font-bold text-gray-700 mb-1">
                        เหตุผลการลา {isLeaveReasonRequired(selectedLeaveType) && <span className="text-red-500">*</span>}
                      </label>
                      <input
                        type="text"
                        value={leaveNote}
                        onChange={(e) => setLeaveNote(e.target.value)}
                        placeholder={
                          isLeaveReasonRequired(selectedLeaveType)
                            ? 'บังคับระบุเหตุผล'
                            : 'ไม่บังคับ'
                        }
                        className="w-full text-xs rounded-lg border border-amber-300 bg-white py-2 px-2.5"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Mode: Delete Cross-Coverage */}
              {mode === 'delete_ot' && (
                <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5 text-xs text-red-950 space-y-1">
                  <div className="font-bold flex items-center gap-1.5 text-red-800">
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span>ยืนยันการลบรายการไปช่วย / รับคนมาช่วยนี้</span>
                  </div>
                  <p className="text-[11px] text-red-800/90">
                    รายการของ <strong>{otRecord.staffName}</strong> (จาก {otRecord.homeClinic || '-'} → {parsedOrig.clinic || otRecord.workClinic}) จะถูกลบออก และระบบจะคำนวณยอดกำลังคนของวันที่ {formatThaiShortDate(otDateNorm)} ใหม่โดยอัตโนมัติ
                  </p>
                </div>
              )}

              {/* Mandatory Audit Reason */}
              <div>
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  เหตุผลในการแก้ไข / เปลี่ยนแปลง <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder={
                    mode === 'convert_training'
                      ? 'เช่น บันทึกผิด จริง ๆ แล้วเจ้าหน้าที่ไปอบรม/ประชุม'
                      : mode === 'convert_leave'
                      ? 'เช่น เปลี่ยนเป็นวันลาแทนการมาช่วยงาน'
                      : mode === 'delete_ot'
                      ? 'เช่น ยกเลิกการมาช่วยงาน / ลงข้อมูลผิดคน'
                      : 'เช่น แก้ไขแผนกหรือจำนวนแรงให้ถูกต้อง'
                  }
                  className="w-full text-xs rounded-lg border border-gray-300 py-2 px-3 bg-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none"
                />
              </div>

              {error && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-300 text-xs text-red-800 font-medium flex items-start gap-1.5">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-200/70 rounded-xl cursor-pointer disabled:opacity-50"
          >
            ยกเลิก
          </button>
          {isAdmin && (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleConfirm()}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white rounded-xl shadow-xs cursor-pointer disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors ${
                mode === 'delete_ot'
                  ? 'bg-red-600 hover:bg-red-700'
                  : mode === 'convert_training'
                  ? 'bg-cyan-700 hover:bg-cyan-800'
                  : mode === 'convert_leave'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>กำลังบันทึก...</span>
                </>
              ) : mode === 'delete_ot' ? (
                <>
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>ยืนยันลบรายการ</span>
                </>
              ) : mode === 'convert_training' ? (
                <>
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>เปลี่ยนเป็นไปอบรม/ประชุม</span>
                </>
              ) : mode === 'convert_leave' ? (
                <>
                  <CalendarOff className="w-3.5 h-3.5" />
                  <span>เปลี่ยนเป็นวันลา</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>บันทึกการแก้ไข</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};
