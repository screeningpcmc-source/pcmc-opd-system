import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { SystemSettings } from '../types';
import type { AppDatabase } from '../services/sheetsService';
import {
  prepareDatabaseForMigration,
  migrateAppDatabaseToSupabase,
  resolveSupabaseConfig,
  saveLocalSupabaseConfig,
  testSupabaseConnection,
  type SupabaseConfig,
  type SupabaseConnectionStatus,
  type SupabaseMigrationProgress,
  type SupabaseMigrationReport,
} from '../services/supabaseService';
import {
  SUPABASE_REQUIRED_TABLES,
  SUPABASE_SCHEMA_SQL,
  SUPABASE_TABLE_LABELS,
} from '../services/supabaseSchemaSql';

interface SupabaseMigrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: SystemSettings;
  currentDb: AppDatabase;
  onFetchSourceData: () => Promise<{
    db: AppDatabase;
    sourceLabel: string;
    fromSheets: boolean;
    warning?: string;
  }>;
  onActivated: (config: SupabaseConfig, migratedDb: AppDatabase) => Promise<void>;
}

type WizardStep = 1 | 2 | 3;

export const SupabaseMigrationModal: React.FC<SupabaseMigrationModalProps> = ({
  isOpen,
  onClose,
  settings,
  currentDb,
  onFetchSourceData,
  onActivated,
}) => {
  const initialCfg = useMemo(() => resolveSupabaseConfig(settings), [settings]);

  const [step, setStep] = useState<WizardStep>(1);
  const [supabaseUrl, setSupabaseUrl] = useState<string>(initialCfg.url);
  const [supabaseAnonKey, setSupabaseAnonKey] = useState<string>(initialCfg.anonKey);
  const [showKey, setShowKey] = useState<boolean>(false);
  const [showSql, setShowSql] = useState<boolean>(false);
  const [copiedSql, setCopiedSql] = useState<boolean>(false);

  const [isInspecting, setIsInspecting] = useState<boolean>(false);
  const [sourceSnapshot, setSourceSnapshot] = useState<{
    db: AppDatabase;
    sourceLabel: string;
    fromSheets: boolean;
    warning?: string;
  } | null>(null);
  const [connStatus, setConnStatus] = useState<SupabaseConnectionStatus | null>(null);
  const [inspectError, setInspectError] = useState<string>('');

  const [isMigrating, setIsMigrating] = useState<boolean>(false);
  const [migrationProgress, setMigrationProgress] = useState<SupabaseMigrationProgress | null>(null);
  const [migrationReport, setMigrationReport] = useState<SupabaseMigrationReport | null>(null);
  const [migrationError, setMigrationError] = useState<string>('');

  const [isActivating, setIsActivating] = useState<boolean>(false);
  const [activateError, setActivateError] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    const cfg = resolveSupabaseConfig(settings);
    setSupabaseUrl(cfg.url);
    setSupabaseAnonKey(cfg.anonKey);
    setStep(1);
    setInspectError('');
    setMigrationError('');
    setActivateError('');
    setMigrationReport(null);
    setMigrationProgress(null);
    setSourceSnapshot(null);
    setConnStatus(null);
  }, [isOpen, settings]);

  const preparedSummary = useMemo(() => {
    const targetDb = sourceSnapshot?.db || currentDb;
    return prepareDatabaseForMigration(targetDb);
  }, [sourceSnapshot, currentDb]);

  const cleanCfg: SupabaseConfig = useMemo(
    () => ({
      url: supabaseUrl.trim().replace(/\/+$/, ''),
      anonKey: supabaseAnonKey.trim(),
    }),
    [supabaseUrl, supabaseAnonKey]
  );

  const hasValidInputs = /^https?:\/\/.+/i.test(cleanCfg.url) && cleanCfg.anonKey.length > 20;

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SCHEMA_SQL);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = SUPABASE_SCHEMA_SQL;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 3000);
  };

  const handleInspectSourceAndTarget = async () => {
    setInspectError('');
    setIsInspecting(true);
    try {
      if (hasValidInputs) {
        saveLocalSupabaseConfig(cleanCfg);
      }
      const [sourceRes, targetStatus] = await Promise.all([
        onFetchSourceData(),
        hasValidInputs
          ? testSupabaseConnection(cleanCfg, settings)
          : Promise.resolve<SupabaseConnectionStatus>({
              checked: true,
              ok: false,
              configured: false,
              missingTables: [...SUPABASE_REQUIRED_TABLES],
              rowCounts: {
                staff_master: 0,
                daily_workloads: 0,
                leave_records: 0,
                ot_attendance: 0,
                system_settings: 0,
                audit_logs: 0,
              },
              error: 'กรุณากรอก Supabase Project URL และ Anon Public Key ให้ครบถ้วน',
            }),
      ]);
      setSourceSnapshot(sourceRes);
      setConnStatus(targetStatus);
    } catch (err: any) {
      setInspectError(String(err?.message || 'เกิดข้อผิดพลาดระหว่างตรวจสอบข้อมูล'));
    } finally {
      setIsInspecting(false);
    }
  };

  const handleRetestTargetOnly = async () => {
    if (!hasValidInputs) {
      setInspectError('กรุณากรอก Supabase Project URL และ Anon Public Key ให้ครบถ้วน');
      return;
    }
    setInspectError('');
    setIsInspecting(true);
    try {
      saveLocalSupabaseConfig(cleanCfg);
      const status = await testSupabaseConnection(cleanCfg, settings);
      setConnStatus(status);
      if (!sourceSnapshot) {
        const src = await onFetchSourceData();
        setSourceSnapshot(src);
      }
    } catch (err: any) {
      setInspectError(String(err?.message || 'ตรวจสอบตารางใน Supabase ไม่สำเร็จ'));
    } finally {
      setIsInspecting(false);
    }
  };

  const handleStartMigration = async () => {
    if (!hasValidInputs) {
      setInspectError('กรุณากรอก Supabase Project URL และ Anon Public Key ให้ถูกต้อง');
      return;
    }
    setInspectError('');
    setMigrationError('');
    saveLocalSupabaseConfig(cleanCfg);

    let activeSource = sourceSnapshot;
    if (!activeSource) {
      setIsInspecting(true);
      try {
        activeSource = await onFetchSourceData();
        setSourceSnapshot(activeSource);
      } catch (err: any) {
        setInspectError(String(err?.message || 'ดึงข้อมูลต้นทางไม่สำเร็จ'));
        setIsInspecting(false);
        return;
      }
      setIsInspecting(false);
    }

    const preCheck = await testSupabaseConnection(cleanCfg, settings);
    setConnStatus(preCheck);
    if (!preCheck.ok) {
      setShowSql(true);
      setStep(1);
      setInspectError(preCheck.error || 'Supabase ยังไม่พร้อมรับข้อมูล');
      return;
    }

    setStep(2);
    setIsMigrating(true);
    setMigrationProgress({
      stepIndex: 1,
      totalSteps: 7,
      table: 'staff_master',
      label: SUPABASE_TABLE_LABELS.staff_master,
      processed: 0,
      total: activeSource.db.staff.length,
      percent: 5,
    });

    try {
      const report = await migrateAppDatabaseToSupabase(cleanCfg, activeSource.db, (p) => {
        setMigrationProgress(p);
      });
      setMigrationReport(report);
      if (!report.ok) {
        setMigrationError(report.error || 'ย้ายข้อมูลเข้า Supabase ไม่สำเร็จ');
      } else {
        setStep(3);
      }
    } catch (err: any) {
      setMigrationError(String(err?.message || 'เกิดข้อผิดพลาดระหว่างย้ายข้อมูล'));
    } finally {
      setIsMigrating(false);
    }
  };

  const handleActivate = async () => {
    if (!sourceSnapshot?.db && !currentDb) return;
    setActivateError('');
    setIsActivating(true);
    try {
      await onActivated(cleanCfg, sourceSnapshot?.db || currentDb);
      onClose();
    } catch (err: any) {
      setActivateError(String(err?.message || 'เปิดใช้งาน Supabase ไม่สำเร็จ'));
    } finally {
      setIsActivating(false);
    }
  };

  if (!isOpen) return null;

  const totalRemovedDuplicates =
    preparedSummary.duplicatesRemoved.staff +
    preparedSummary.duplicatesRemoved.workloads +
    preparedSummary.duplicatesRemoved.leaves +
    preparedSummary.duplicatesRemoved.ot;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="supabase-migration-modal-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="supabase-migration-modal-title"
                className="text-base font-bold text-slate-900 truncate"
              >
                ย้ายข้อมูลจาก Google Sheets เข้าสู่ Supabase (PostgreSQL)
              </h2>
              <p className="text-xs text-slate-600 truncate">
                คัดกรองข้อมูลซ้ำอัตโนมัติ อัปโหลดแบบ idempotent และคง Google Sheets ไว้สำหรับ Export สำรองได้ตลอด
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isMigrating || isActivating}
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stepper */}
        <div className="px-5 py-2.5 border-b border-slate-100 bg-white grid grid-cols-3 gap-2 text-xs">
          {[
            { num: 1 as const, label: '1. เตรียมและตรวจสอบ' },
            { num: 2 as const, label: '2. ย้ายข้อมูล' },
            { num: 3 as const, label: '3. ตรวจสอบและเปิดใช้งาน' },
          ].map((item) => {
            const isCurrent = step === item.num;
            const isDone = step > item.num;
            return (
              <div
                key={item.num}
                className={`px-3 py-1.5 rounded-xl font-semibold text-center border transition-colors ${
                  isCurrent
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                    : isDone
                    ? 'bg-slate-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-50 text-slate-400 border-slate-200/70'
                }`}
              >
                {item.label}
              </div>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {step === 1 && (
            <>
              {/* Supabase Connection Inputs */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>ข้อมูลเชื่อมต่อโปรเจกต์ Supabase ปลายทาง</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSql((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Code2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{showSql ? 'ซ่อน SQL สร้างตาราง' : 'ดู SQL สร้าง 6 ตาราง'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Supabase Project URL
                    </label>
                    <input
                      type="url"
                      value={supabaseUrl}
                      onChange={(e) => setSupabaseUrl(e.target.value)}
                      placeholder="https://xxxxxxxxxxxx.supabase.co"
                      className="w-full text-xs bg-white text-slate-900 rounded-lg px-3 py-2 border border-slate-300 focus:border-emerald-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Anon Public Key
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type={showKey ? 'text' : 'password'}
                        value={supabaseAnonKey}
                        onChange={(e) => setSupabaseAnonKey(e.target.value)}
                        placeholder="eyJhbGciOiJIUzI1NiIs..."
                        className="w-full text-xs bg-white text-slate-900 rounded-lg pl-3 pr-9 py-2 border border-slate-300 focus:border-emerald-500 outline-none font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowKey((prev) => !prev)}
                        className="absolute right-2 text-slate-400 hover:text-slate-700 cursor-pointer p-1"
                        title={showKey ? 'ซ่อน Key' : 'แสดง Key'}
                      >
                        {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                {showSql && (
                  <div className="rounded-xl border border-slate-300 bg-slate-900 text-slate-100 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-300">
                        วางคำสั่งนี้ใน Supabase → SQL Editor → Run (สร้างครบทั้ง 6 ตาราง + UNIQUE Constraints + RLS + Realtime)
                      </span>
                      <button
                        type="button"
                        onClick={handleCopySql}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap shrink-0 ${
                          copiedSql
                            ? 'bg-emerald-500 text-emerald-950'
                            : 'bg-white/15 hover:bg-white/25 text-white'
                        }`}
                      >
                        {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedSql ? 'คัดลอก SQL แล้ว' : 'คัดลอก SQL สร้าง 6 ตาราง'}</span>
                      </button>
                    </div>
                    <pre className="text-[11px] leading-relaxed max-h-44 overflow-auto bg-black/40 rounded-lg p-2.5 text-emerald-200 font-mono">
                      {SUPABASE_SCHEMA_SQL}
                    </pre>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isInspecting}
                    onClick={handleInspectSourceAndTarget}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {isInspecting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isInspecting ? 'กำลังดึงและตรวจสอบข้อมูล...' : 'ดึงและตรวจสอบข้อมูลจาก Google Sheets'}
                    </span>
                  </button>

                  {connStatus && !connStatus.ok && (
                    <button
                      type="button"
                      disabled={isInspecting || !hasValidInputs}
                      onClick={handleRetestTargetOnly}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-xl transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-emerald-600" />
                      <span>ทดสอบตารางอีกครั้ง</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Source & Target Status */}
              {sourceSnapshot && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                    sourceSnapshot.fromSheets
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                  <div className="space-y-0.5">
                    <div className="font-bold">แหล่งข้อมูลต้นทาง: {sourceSnapshot.sourceLabel}</div>
                    {sourceSnapshot.warning && <div className="text-[11px] opacity-90">{sourceSnapshot.warning}</div>}
                  </div>
                </div>
              )}

              {connStatus && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start justify-between gap-2 ${
                    connStatus.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {connStatus.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                    )}
                    <div className="space-y-1">
                      <div className="font-bold">
                        {connStatus.ok
                          ? 'Supabase พร้อมรับข้อมูลครบทั้ง 6 ตารางแล้ว'
                          : connStatus.error || 'Supabase ยังไม่พร้อม'}
                      </div>
                      {connStatus.missingTables.length > 0 && (
                        <div className="text-[11px]">
                          ตารางที่ยังไม่พบ: {connStatus.missingTables.join(', ')}
                        </div>
                      )}
                    </div>
                  </div>
                  {!connStatus.ok && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowSql(true);
                        void handleCopySql();
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copiedSql ? 'คัดลอก SQL แล้ว!' : 'คัดลอก SQL สร้าง/อัปเดต 6 ตาราง'}
                    </button>
                  )}
                </div>
              )}

              {inspectError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{inspectError}</span>
                </div>
              )}

              {/* Pre-migration Table Preview */}
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    สรุปจำนวนข้อมูลที่จะย้ายเข้า Supabase (หลังคัดกรองรายการซ้ำ)
                  </span>
                  {totalRemovedDuplicates > 0 && (
                    <span className="text-[11px] font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md tabular-nums">
                      ตัดข้อมูลซ้ำออกอัตโนมัติ {totalRemovedDuplicates.toLocaleString()} รายการ
                    </span>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50/70 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2 font-semibold">ตารางข้อมูล</th>
                        <th className="px-4 py-2 font-semibold text-right">ต้นทาง</th>
                        <th className="px-4 py-2 font-semibold text-right">ที่จะย้ายจริง</th>
                        <th className="px-4 py-2 font-semibold text-right">ใน Supabase ปัจจุบัน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-800">
                      {SUPABASE_REQUIRED_TABLES.map((tbl) => {
                        const srcCount = preparedSummary.sourceCounts[tbl] || 0;
                        const cleanCount = preparedSummary.deduplicatedCounts[tbl] || 0;
                        const targetCount = connStatus?.checked ? connStatus.rowCounts[tbl] : null;
                        const isMissing = connStatus?.missingTables.includes(tbl);
                        return (
                          <tr key={tbl}>
                            <td className="px-4 py-2 font-medium">{SUPABASE_TABLE_LABELS[tbl]}</td>
                            <td className="px-4 py-2 text-right tabular-nums text-slate-500">
                              {srcCount.toLocaleString()}
                            </td>
                            <td className="px-4 py-2 text-right tabular-nums font-bold text-emerald-700">
                              {cleanCount.toLocaleString()}
                            </td>
                            <td className="px-4 py-2 text-right tabular-nums">
                              {isMissing ? (
                                <span className="text-red-600 font-semibold">ยังไม่สร้างตาราง</span>
                              ) : targetCount !== null ? (
                                <span className="text-slate-700">{targetCount.toLocaleString()}</span>
                              ) : (
                                <span className="text-slate-400">รอตรวจสอบ</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {step === 2 && (
            <div className="py-6 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    {isMigrating ? (
                      <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                    ) : migrationError ? (
                      <AlertCircle className="w-4 h-4 text-red-600" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    )}
                    <span>
                      {migrationProgress
                        ? `ขั้นตอน ${migrationProgress.stepIndex}/${migrationProgress.totalSteps}: ${migrationProgress.label}`
                        : 'กำลังเตรียมย้ายข้อมูลเข้า Supabase...'}
                    </span>
                  </div>
                  <span className="text-sm font-bold text-emerald-700 tabular-nums">
                    {migrationProgress?.percent ?? 0}%
                  </span>
                </div>

                <div className="w-full h-3 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      migrationError ? 'bg-red-500' : 'bg-emerald-600'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(4, migrationProgress?.percent ?? 4))}%` }}
                  />
                </div>

                {migrationProgress && migrationProgress.total > 0 && (
                  <div className="text-xs text-slate-600 tabular-nums">
                    อัปโหลดแล้ว {migrationProgress.processed.toLocaleString()} /{' '}
                    {migrationProgress.total.toLocaleString()} รายการ
                  </div>
                )}
              </div>

              {migrationError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900 space-y-3">
                  <div className="font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>เกิดข้อผิดพลาดระหว่างย้ายข้อมูล</span>
                  </div>
                  <p>{migrationError}</p>
                  <div className="text-[11px] text-red-800 bg-white/80 border border-red-200 rounded-lg px-3 py-2 leading-relaxed">
                    <strong>วิธีแก้ไข:</strong> กดปุ่ม <strong>"คัดลอก SQL สร้าง/อัปเดต 6 ตาราง"</strong> ด้านล่าง → เปิดโปรเจกต์ใน <strong>Supabase → SQL Editor</strong> → วางคำสั่งแล้วกด <strong>Run</strong> (รันซ้ำได้ปลอดภัย ข้อมูลไม่หาย) จากนั้นกลับมากด <strong>"ลองย้ายข้อมูลอีกครั้ง"</strong>
                  </div>

                  {showSql && (
                    <div className="rounded-xl border border-slate-300 bg-slate-900 text-slate-100 p-3 space-y-2">
                      <pre className="text-[11px] leading-relaxed max-h-44 overflow-auto bg-black/40 rounded-lg p-2.5 text-emerald-200 font-mono">
                        {SUPABASE_SCHEMA_SQL}
                      </pre>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowSql(true);
                        void handleCopySql();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer whitespace-nowrap"
                    >
                      {copiedSql ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedSql ? 'คัดลอก SQL แล้ว!' : 'คัดลอก SQL สร้าง/อัปเดต 6 ตาราง'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleStartMigration()}
                      className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer whitespace-nowrap"
                    >
                      ลองย้ายข้อมูลอีกครั้ง
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-semibold cursor-pointer whitespace-nowrap"
                    >
                      ย้อนกลับไปแก้ไข
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 3 && migrationReport && (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs text-emerald-950">
                  <div className="text-sm font-bold">ย้ายข้อมูลเข้า Supabase สำเร็จและตรวจสอบครบถ้วนแล้ว</div>
                  <p className="text-emerald-800">
                    กดปุ่ม "เปิดใช้งาน Supabase เป็นฐานข้อมูลหลักทันที" ด้านล่างเพื่อเริ่มบันทึกและซิงค์ทุกเครื่องผ่าน Supabase โดยอัตโนมัติ (ยังคงกด Export ลง Google Sheets สำรองได้ตลอด)
                  </p>
                </div>
              </div>

              {migrationReport.warnings.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
                  {migrationReport.warnings.map((w, idx) => (
                    <div key={idx}>• {w}</div>
                  ))}
                </div>
              )}

              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2 font-semibold">ตารางใน Supabase</th>
                      <th className="px-4 py-2 font-semibold text-right">ที่ย้ายรอบนี้</th>
                      <th className="px-4 py-2 font-semibold text-right">ยอดจริงใน Supabase</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-800">
                    {SUPABASE_REQUIRED_TABLES.map((tbl) => (
                      <tr key={tbl}>
                        <td className="px-4 py-2 font-medium">{SUPABASE_TABLE_LABELS[tbl]}</td>
                        <td className="px-4 py-2 text-right tabular-nums text-slate-600">
                          {(migrationReport.deduplicatedCounts[tbl] || 0).toLocaleString()}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums font-bold text-emerald-700">
                          {(migrationReport.verifiedDbCounts[tbl] || 0).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {activateError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{activateError}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={isMigrating || isActivating}
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200/70 rounded-xl transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            ปิดหน้าต่าง
          </button>

          {step === 1 && (
            <button
              type="button"
              disabled={!hasValidInputs || isInspecting || (connStatus !== null && !connStatus.ok)}
              onClick={() => void handleStartMigration()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>เริ่มย้ายข้อมูลเข้า Supabase ทันที</span>
            </button>
          )}

          {step === 3 && (
            <button
              type="button"
              disabled={isActivating}
              onClick={() => void handleActivate()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isActivating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>
                {isActivating ? 'กำลังเปิดใช้งาน...' : 'เปิดใช้งาน Supabase เป็นฐานข้อมูลหลักทันที'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
