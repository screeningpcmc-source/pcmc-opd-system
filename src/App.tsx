/**
 * PCMC OPD Workload & Productivity Management System
 * โรงพยาบาลศูนย์การแพทย์ปัญญานันทภิกขุ ชลประทาน (PCMC)
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { User } from 'firebase/auth';
import confetti from 'canvas-confetti';
import { 
  StaffMember, 
  DailyWorkload, 
  LeaveRecord, 
  OTAttendance, 
  AuditLogEntry,
  SystemSettings, 
  StaffStatus,
  LeaveType,
  LEAVE_TYPES,
  IN_TIME_CLINICS,
  OUT_TIME_CLINICS,
  DEFAULT_PREMIUM_SUB_CLINICS,
  PREMIUM_CLINIC_GROUP,
  getEffectiveTotalPt,
  WorkloadLeavePayload,
  WorkloadCrossCoveragePayload,
  WorkloadTrainingPayload,
  formatLeaveNoteWithPeriod,
  formatOtWorkClinicValue,
  isTrainingLeaveType,
  getStaffEmployeeCode,
  isLegacyGeneratedStaffId,
  isValidEmployeeCodeValue,
  isOtDuplicateConflict,
  parseLeavePeriodFromNote,
  WorkShift,
  DEFAULT_LINE_AUTO_TIME,
  DEFAULT_LINE_GROUP_ID,
  DEFAULT_LINE_TARGET_GROUPS,
  DEFAULT_LINE_SCHEDULES,
  LineAutoReportDayMode,
  LineTargetGroup,
  LineReportSchedule,
  LineSendFormat,
  resolveLineSendFormat,
  normalizeLineTimeString,
  isOffDutyWorkload,
  getWorkloadOffDutyReason,
  getWorkloadOffDutyStaff,
  normalizeWorkloadDateStr,
  normalizeWorkloadShiftStr,
  deduplicateLeaves,
  isLeaveDuplicateConflict,
  normalizeLeaveDateStr,
  normalizeStaffNameKey,
  hasValidLeaveReason,
  DEFAULT_BOOBY_OWNER_NAME,
  isPremiumPoolClinicName,
  isReferralWorkload,
  getReferralTotalCount,
  getReferralAdmitCount,
  normalizeReferralData,
  formatWorkloadNoteForSheet,
  stripAllWorkloadTagsFromNote,
  recalculateWorkloadsForRoster,
  collectAffectedDatesForLeaveRanges,
  filterLineTargetsForSchedule,
  LineReportDayRule,
  ExternalOtStaffPreset,
  normalizeExternalOtStaffPresets,
  getDefaultOtHoursForShift,
  applyOutTimeOtFallbackToWorkloads,
} from './types';
import type { AdjustPatientPatch } from './components/AdjustPatientModal';
import { 
  loadLocalDatabase, 
  saveLocalDatabase, 
  createGoogleSpreadsheet,
  syncAllWithGoogleSheet,
  syncStaffMasterToSheet,
  markStaffMasterDirty,
  markSettingsDirty,
  markWorkloadsDirty,
  markLeavesDirty,
  markOtDirty,
  hasPendingAdminDirtyFlags,
  getWorkloadKey,
  getLeaveKey,
  getOtKey,
  recordDeletedWorkloadTombstone,
  clearWorkloadTombstone,
  recordDeletedLeaveTombstone,
  clearLeaveTombstone,
  recordDeletedOtTombstone,
  clearOtTombstone,
  clearAllTombstones,
  clearStaffMasterDirty,
  clearSettingsDirty,
  clearWorkloadsDirty,
  clearLeavesDirty,
  clearOtDirty,
  enqueuePendingOutboxWorkloads,
  markWorkloadOutboxSynced,
  getPendingOutboxWorkloads,
  enqueuePendingOutboxLeaves,
  markLeaveOutboxSynced,
  getPendingOutboxLeaves,
  enqueuePendingOutboxOt,
  markOtOutboxSynced,
  getPendingOutboxOt,
  enqueuePendingOutboxAuditLogs,
  clearAllPendingOutbox,
  computeChangedSettingsEntries,
  pushAdminTableViaAppsScript,
  pushTargetedAdminRowMutationViaAppsScript,
  pushPublicWorkloadPatientAdjustmentViaAppsScript,
  pushTargetedAdminStaffMutationViaAppsScript,
  pushTargetedSettingsKeysViaAppsScript,
  recalculateWorkloadsViaAppsScript,
  pushAdminTableViaOAuth,
  pushTargetedAdminRowViaOAuth,
  pushTargetedStaffViaOAuth,
  pushTargetedSettingsKeysViaOAuth,
  updateSpecificWorkloadsViaOAuth,
  waitForInFlightWorkloadAppends,
  appendDailyWorkloadToSheet,
  appendDailyWorkloadToSheetDetailed,
  appendLeaveToSheet,
  appendLeaveToSheetDetailed,
  appendOTToSheet,
  appendOTToSheetDetailed,
  appendAuditLogToSheet,
  ensureSheetAnyoneReaderPermission,
  readPublicGoogleSheet,
  appendViaAppsScript,
  appendViaAppsScriptDetailed,
  appendBundleViaAppsScriptDetailed,
  syncPublicViaAppsScript,
  syncAdminViaAppsScript,
  pushStoragePointersViaAppsScript,
  pushStoragePointersViaOAuth,
  readStoragePointerFromSheet,
  appendAuditViaAppsScript,
  testGoogleSheetConnection,
  exportAllToGoogleSheetViaAppsScript,
  SheetConnectionStatus,
  markWorkloadsRecentlySaved,
  removeWorkloadRecentlySaved,
  markLeavesRecentlySaved,
  removeLeaveRecentlySaved,
  markOtRecentlySaved,
  removeOtRecentlySaved,
  clearAllRecentlySaved,
  configureLineAutomationViaAppsScript,
  sendLineDailyCensusNowViaAppsScript,
  fetchLineAutomationStatusViaAppsScript,
  configureLineViaServerProxy,
  sendLineMessageViaServerProxy,
  uploadLineReportJpegViaAppsScript,
  saveUnitCostCenterViaAppsScript,
  saveExternalOtPresetsViaAppsScript,
  fetchServerDatabaseSnapshot,
  pushServerMutation,
  pushServerSync,
  applyServerTombstonesLocally,
  normalizeIncomingServerDb,
  buildMergedAppDatabaseFromReadAll,
  isServerBackendAvailable,
  getWorkloadSlotKey,
  ServerSnapshotResponse,
  LineAutomationStatusInfo,
  AppDatabase
} from './services/sheetsService';
import {
  SupabaseConfig,
  SupabaseConnectionStatus,
  appendSupabaseAuditLogs,
  applySupabaseRealtimePayloadToDb,
  clearAllSupabaseTables,
  deleteSupabaseLeave,
  deleteSupabaseOt,
  deleteSupabaseStaff,
  deleteSupabaseWorkload,
  fetchAllFromSupabase,
  insertSupabaseLeaves,
  insertSupabaseOt,
  insertSupabaseWorkloads,
  isExplicitSheetsOverrideActive,
  isSupabaseConfigured,
  isSupabasePrimaryActive,
  resolveSupabaseConfig,
  saveLocalSupabaseConfig,
  saveSupabaseSettings,
  setExplicitSheetsOverrideFlag,
  setSupabaseQuotaRestrictedHandler,
  subscribeSupabaseRealtime,
  testSupabaseConnection,
  upsertSupabaseLeaveById,
  upsertSupabaseOtById,
  upsertSupabaseStaff,
  upsertSupabaseWorkloadsById,
} from './services/supabaseService';
import {
  buildDailyCensusLineMessage,
  getMissingInTimeClinicsForDate,
  getMissingOutTimeClinicsForDate,
  resolveLineAutoReportDate,
} from './utils/lineReport';
import { renderDailyCensusReportJpegDataUrl } from './utils/censusJpegGenerator';
import { doesDateMatchLineDayRule, getOpdClosureInfo } from './utils/thaiHolidays';
import { formatThaiLeaveRange, formatThaiShortDate, getLocalTodayIso } from './utils/thaiDate';
import { 
  initAuth, 
  logout, 
  getAccessToken 
} from './services/firebaseAuth';
import { AdminRole, verifyAdminPinWithOwner } from './services/adminSecurity';
import { DEFAULT_GAS_URL, DEFAULT_SPREADSHEET_ID } from './data/mockStaff';
import { Navbar } from './components/Navbar';
import { DailyWorkloadTab } from './components/DailyWorkloadTab';
import { LeaveAndOTTab } from './components/LeaveAndOTTab';
import { DailyCensusTab } from './components/DailyCensusTab';
import { ProductivityTab } from './components/ProductivityTab';
import { ExecutiveDashboardTab } from './components/ExecutiveDashboardTab';
import { AdminPanelTab } from './components/AdminPanelTab';
import { CqiReportModal } from './components/CqiReportModal';
import { SupabaseMigrationModal } from './components/SupabaseMigrationModal';
import { FloatingSectionJump } from './components/FloatingSectionJump';
import { 
  ClipboardPen, 
  CalendarClock, 
  FileText, 
  Calculator, 
  LayoutDashboard,
  UsersRound, 
  CheckCircle2, 
  AlertCircle,
  Info,
  X
} from 'lucide-react';

export default function App() {
  // App Database State (pre-loaded from local storage or hospital defaults)
  const [db, setDb] = useState(() => loadLocalDatabase());
  const [activeTab, setActiveTab] = useState<'workload' | 'leave_ot' | 'census' | 'productivity' | 'executive' | 'admin'>('workload');
  const [showCqiModal, setShowCqiModal] = useState<boolean>(false);

  // Auth & Sync state
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [isSettingUpSheet, setIsSettingUpSheet] = useState<boolean>(false);
  const [isSyncingSheet, setIsSyncingSheet] = useState<boolean>(false);
  const [isExportingToSheet, setIsExportingToSheet] = useState<boolean>(false);
  const [isRecalculatingWorkloads, setIsRecalculatingWorkloads] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [sheetConnectionStatus, setSheetConnectionStatus] = useState<SheetConnectionStatus>({
    checked: false,
    ok: false,
  });
  const [supabaseConnectionStatus, setSupabaseConnectionStatus] = useState<SupabaseConnectionStatus>(() => ({
    checked: false,
    ok: false,
    configured: isSupabaseConfigured(db.settings),
    missingTables: [],
    rowCounts: {
      staff_master: 0,
      daily_workloads: 0,
      leave_records: 0,
      ot_attendance: 0,
      system_settings: 0,
      audit_logs: 0,
    },
  }));
  const [isSupabaseMigrationOpen, setIsSupabaseMigrationOpen] = useState<boolean>(false);
  const [supabaseQuotaRestricted, setSupabaseQuotaRestricted] = useState<string | null>(null);

  useEffect(() => {
    setSupabaseQuotaRestrictedHandler((msg) => {
      setSupabaseQuotaRestricted(msg);
      setSupabaseConnectionStatus((prev) => ({
        ...prev,
        checked: true,
        ok: false,
        configured: true,
        quotaRestricted: true,
        error: msg,
      }));
    });
    return () => setSupabaseQuotaRestrictedHandler(null);
  }, []);

  const dbRef = useRef(db);
  dbRef.current = db;
  const isSyncInFlightRef = useRef<boolean>(false);
  const adminWriteInFlightRef = useRef<boolean>(false);
  const sheetOpQueueRef = useRef<Promise<void>>(Promise.resolve());
  const lastSyncEpochRef = useRef<number>(0);
  const lastSyncedKeyRef = useRef<string>('');
  const lastSupabaseSyncKeyRef = useRef<string>('');
  const supabaseRealtimeTimerRef = useRef<number | null>(null);
  const autoReconciledSigRef = useRef<string>('');
  const pendingUrlLinkNoticeRef = useRef<{ sheetId: string; gasUrl: string } | null>(null);
  const mutationSeqRef = useRef<number>(0);
  const tabInstanceIdRef = useRef<string>(`tab-${Math.random().toString(36).slice(2)}-${Date.now()}`);
  const syncChannelRef = useRef<BroadcastChannel | null>(null);
  const suppressNextBroadcastRef = useRef<boolean>(false);
  const serverVersionRef = useRef<number>(0);
  const wsRef = useRef<WebSocket | null>(null);
  const savingWorkloadSlotsRef = useRef<Set<string>>(new Set());
  const savingLeaveSlotsRef = useRef<Set<string>>(new Set());
  const serverMutationQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const lineAutoCheckInFlightRef = useRef<boolean>(false);
  const hasMountedTabRef = useRef<boolean>(false);

  const enqueueSheetOperation = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const run = sheetOpQueueRef.current.catch(() => undefined).then(task);
    sheetOpQueueRef.current = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }, []);

  // Toast State
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Auto-save local database whenever db changes & notify other open tabs in same browser
  useEffect(() => {
    saveLocalDatabase(db);
    if (suppressNextBroadcastRef.current) {
      suppressNextBroadcastRef.current = false;
      return;
    }
    try {
      syncChannelRef.current?.postMessage({
        type: 'DB_UPDATED',
        senderId: tabInstanceIdRef.current,
        ts: Date.now(),
      });
    } catch {
      // ignore BroadcastChannel errors on unsupported browsers
    }
  }, [db]);

  const applyAuthoritativeServerSnapshot = useCallback(
    (
      snapshot: ServerSnapshotResponse | null | undefined,
      source: 'init' | 'ws' | 'self_ws' | 'sync' | 'mutate'
    ): boolean => {
      if (!snapshot || !snapshot.ok) return false;
      applyServerTombstonesLocally(snapshot.tombstones);

      const incomingVer = Number(snapshot.version) || 0;
      if (source === 'self_ws') {
        if (incomingVer > serverVersionRef.current) {
          serverVersionRef.current = incomingVer;
        }
        return true;
      }

      if (source === 'mutate') {
        const prevVer = serverVersionRef.current;
        if (incomingVer > prevVer) {
          serverVersionRef.current = incomingVer;
        }
        const hasConflictOrReject = Boolean(
          (snapshot as any).duplicateRejected ||
            (snapshot as any).duplicateWorkloadsRejected ||
            (snapshot as any).duplicateLeavesRejected ||
            (snapshot as any).duplicateOtRejected ||
            (snapshot as any).missingReasonRejected ||
            (snapshot as any).rejected
        );
        // Hydrate when server skipped ahead due to concurrent remote edits OR rejected conflicting duplicates
        if (!hasConflictOrReject && !(prevVer > 0 && incomingVer > prevVer + 1)) {
          return true;
        }
      } else {
        if (incomingVer <= 0) return false;
        if (source !== 'init' && incomingVer <= serverVersionRef.current) {
          return false;
        }
        if (source === 'init' && incomingVer < serverVersionRef.current) {
          return false;
        }
        serverVersionRef.current = incomingVer;
      }

      const hydrated = normalizeIncomingServerDb(snapshot.db, dbRef.current);

      const boxW = getPendingOutboxWorkloads();
      const wIds = new Set(hydrated.workloads.map((w) => w.id));
      const wKeys = new Set(hydrated.workloads.map(getWorkloadKey));
      const wSlots = new Set(hydrated.workloads.map(getWorkloadSlotKey));
      const syncedW = boxW.filter(
        (w) => wIds.has(w.id) || wKeys.has(getWorkloadKey(w)) || wSlots.has(getWorkloadSlotKey(w))
      );
      if (syncedW.length > 0) markWorkloadOutboxSynced(syncedW);
      const pendingW = boxW.filter(
        (w) => !wIds.has(w.id) && !wKeys.has(getWorkloadKey(w)) && !wSlots.has(getWorkloadSlotKey(w))
      );

      const boxL = getPendingOutboxLeaves();
      const lIds = new Set(hydrated.leaves.map((l) => l.id));
      const lKeys = new Set(hydrated.leaves.map(getLeaveKey));
      const syncedL = boxL.filter(
        (l) =>
          lIds.has(l.id) ||
          lKeys.has(getLeaveKey(l)) ||
          hydrated.leaves.some((hl) => isLeaveDuplicateConflict(hl, l))
      );
      if (syncedL.length > 0) markLeaveOutboxSynced(syncedL);
      const pendingL = boxL.filter(
        (l) =>
          !lIds.has(l.id) &&
          !lKeys.has(getLeaveKey(l)) &&
          !hydrated.leaves.some((hl) => isLeaveDuplicateConflict(hl, l))
      );

      const boxO = getPendingOutboxOt();
      const oIds = new Set(hydrated.ot.map((o) => o.id));
      const oKeys = new Set(hydrated.ot.map(getOtKey));
      const syncedO = boxO.filter((o) => oIds.has(o.id) || oKeys.has(getOtKey(o)));
      if (syncedO.length > 0) markOtOutboxSynced(syncedO);
      const pendingO = boxO.filter((o) => !oIds.has(o.id) && !oKeys.has(getOtKey(o)));

      const mergedDb: AppDatabase = {
        ...hydrated,
        workloads: pendingW.length > 0 ? [...pendingW, ...hydrated.workloads] : hydrated.workloads,
        leaves: deduplicateLeaves(
          pendingL.length > 0 ? [...pendingL, ...hydrated.leaves] : hydrated.leaves
        ),
        ot: pendingO.length > 0 ? [...pendingO, ...hydrated.ot] : hydrated.ot,
      };

      const prevSbActive = isSupabasePrimaryActive(dbRef.current.settings);
      const nextIsSheets = mergedDb.settings.storageProvider === 'sheets';
      if (prevSbActive && nextIsSheets) {
        setExplicitSheetsOverrideFlag(true);
        setSupabaseQuotaRestricted(null);
        lastSupabaseSyncKeyRef.current = '';
        lastSyncedKeyRef.current = '';
      }

      suppressNextBroadcastRef.current = true;
      dbRef.current = mergedDb;
      setDb(mergedDb);
      lastSyncEpochRef.current = Date.now();
      setLastSyncedAt(
        new Date().toLocaleTimeString('th-TH', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
      if (prevSbActive && nextIsSheets) {
        showToast('แอดมินสลับฐานข้อมูลหลักเป็น Google Sheets แล้ว — ระบบสลับให้โดยอัตโนมัติ', 'info');
      }
      return true;
    },
    []
  );

  const propagateServerMutation = useCallback(
    (action: string, payload: any): Promise<ServerSnapshotResponse | null> => {
      if (!isServerBackendAvailable()) {
        return Promise.resolve(null);
      }
      const run = serverMutationQueueRef.current
        .catch(() => undefined)
        .then(async () => {
          if (!isServerBackendAvailable()) return null;
          let res = await pushServerMutation({
            clientId: tabInstanceIdRef.current,
            action,
            payload,
          });
          if (!res && isServerBackendAvailable()) {
            await new Promise((r) => setTimeout(r, 600));
            res = await pushServerMutation({
              clientId: tabInstanceIdRef.current,
              action,
              payload,
            });
          }
          if (res && res.ok) {
            applyAuthoritativeServerSnapshot(res, 'mutate');
          }
          return res;
        });
      serverMutationQueueRef.current = run.then(
        () => undefined,
        () => undefined
      );
      return run;
    },
    [applyAuthoritativeServerSnapshot]
  );

  // Real-time multi-machine WebSocket (/ws) + authoritative /api/db hydration + same-browser cross-tab sync
  useEffect(() => {
    let disposed = false;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let reconnectAttempt = 0;
    let hasConnectedOnce = false;

    const replayOfflineOutbox = async (currentDb: AppDatabase) => {
      const wIds = new Set(currentDb.workloads.map((w) => w.id));
      const wKeys = new Set(currentDb.workloads.map(getWorkloadKey));
      const wSlots = new Set(currentDb.workloads.map(getWorkloadSlotKey));
      const pendingW = getPendingOutboxWorkloads().filter(
        (w) => !wIds.has(w.id) && !wKeys.has(getWorkloadKey(w)) && !wSlots.has(getWorkloadSlotKey(w))
      );

      const lIds = new Set(currentDb.leaves.map((l) => l.id));
      const lKeys = new Set(currentDb.leaves.map(getLeaveKey));
      const pendingL = getPendingOutboxLeaves().filter(
        (l) =>
          !lIds.has(l.id) &&
          !lKeys.has(getLeaveKey(l)) &&
          !currentDb.leaves.some((cl) => isLeaveDuplicateConflict(cl, l))
      );

      const oIds = new Set(currentDb.ot.map((o) => o.id));
      const oKeys = new Set(currentDb.ot.map(getOtKey));
      const pendingO = getPendingOutboxOt().filter(
        (o) => !oIds.has(o.id) && !oKeys.has(getOtKey(o))
      );

      if (pendingW.length > 0 || pendingL.length > 0 || pendingO.length > 0) {
        const res = await propagateServerMutation('addWorkloads', {
          workloads: pendingW,
          leaves: pendingL,
          ot: pendingO,
        });
        if (res && res.ok && !disposed) {
          if (pendingW.length > 0) markWorkloadOutboxSynced(pendingW);
          if (pendingL.length > 0) markLeaveOutboxSynced(pendingL);
          if (pendingO.length > 0) markOtOutboxSynced(pendingO);
        }
      }
    };

    const hydrateFromServer = async () => {
      if (!isServerBackendAvailable()) return;
      const snap = await fetchServerDatabaseSnapshot();
      if (disposed || !snap || !snap.ok) return;
      if (snap.version > 0) {
        applyAuthoritativeServerSnapshot(snap, 'init');
        await replayOfflineOutbox(dbRef.current);
      } else {
        const seedRes = await pushServerSync({
          clientId: tabInstanceIdRef.current,
          baseVersion: 0,
          forceOverwrite: true,
          db: dbRef.current,
        });
        if (!disposed && seedRes && seedRes.ok) {
          serverVersionRef.current = Math.max(serverVersionRef.current, Number(seedRes.version) || 1);
        }
      }
    };

    void hydrateFromServer();

    const connectWebSocket = () => {
      if (
        disposed ||
        typeof window === 'undefined' ||
        typeof WebSocket === 'undefined' ||
        !isServerBackendAvailable()
      ) {
        return;
      }
      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
        wsRef.current = ws;

        ws.onopen = () => {
          if (disposed) {
            ws.close();
            return;
          }
          reconnectAttempt = 0;
          if (pingTimer !== null) window.clearInterval(pingTimer);
          pingTimer = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              try {
                ws.send(JSON.stringify({ type: 'ping' }));
              } catch {
                // ignore
              }
            }
          }, 20_000);

          if (hasConnectedOnce) {
            void fetchServerDatabaseSnapshot().then(async (snap) => {
              if (!disposed && snap && snap.ok && snap.version > 0) {
                applyAuthoritativeServerSnapshot(snap, 'ws');
                await replayOfflineOutbox(dbRef.current);
              }
            });
          } else {
            hasConnectedOnce = true;
            if (serverVersionRef.current === 0) {
              try {
                ws.send(JSON.stringify({ type: 'sync:request' }));
              } catch {
                // ignore
              }
            }
          }
        };

        ws.onmessage = (event) => {
          if (disposed) return;
          try {
            const msg = JSON.parse(String(event.data || ''));
            if (msg?.type === 'db:state') {
              const isSelf = Boolean(msg.senderClientId && msg.senderClientId === tabInstanceIdRef.current);
              applyAuthoritativeServerSnapshot(
                {
                  ok: true,
                  version: Number(msg.version) || 0,
                  updatedAt: msg.updatedAt,
                  db: msg.db,
                  tombstones: msg.tombstones,
                },
                isSelf ? 'self_ws' : 'ws'
              );
            }
          } catch {
            // ignore non-JSON messages
          }
        };

        ws.onclose = () => {
          if (pingTimer !== null) {
            window.clearInterval(pingTimer);
            pingTimer = null;
          }
          if (wsRef.current === ws) wsRef.current = null;
          if (!disposed) {
            const delay = Math.min(10_000, 1000 * Math.pow(2, reconnectAttempt));
            reconnectAttempt = Math.min(reconnectAttempt + 1, 5);
            reconnectTimer = window.setTimeout(connectWebSocket, delay);
          }
        };

        ws.onerror = () => {
          try {
            ws.close();
          } catch {
            // ignore
          }
        };
      } catch {
        if (!disposed) {
          const delay = Math.min(10_000, 1000 * Math.pow(2, reconnectAttempt));
          reconnectAttempt = Math.min(reconnectAttempt + 1, 5);
          reconnectTimer = window.setTimeout(connectWebSocket, delay);
        }
      }
    };

    connectWebSocket();

    const syncFromSiblingTab = () => {
      if (isSyncInFlightRef.current || adminWriteInFlightRef.current) return;
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        try {
          wsRef.current.send(JSON.stringify({ type: 'sync:request' }));
        } catch {
          // ignore
        }
        return;
      }
      const freshLocal = loadLocalDatabase();
      suppressNextBroadcastRef.current = true;
      dbRef.current = freshLocal;
      setDb(freshLocal);
    };

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('pcmc_opd_sync_v1');
        syncChannelRef.current = channel;
        channel.onmessage = (event) => {
          const msg = event?.data;
          if (msg?.type === 'DB_UPDATED' && msg.senderId !== tabInstanceIdRef.current) {
            syncFromSiblingTab();
          }
        };
      }
    } catch {
      // ignore if BroadcastChannel unavailable
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'pcmc_opd_system_db_v1' && e.newValue) {
        syncFromSiblingTab();
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      disposed = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (pingTimer !== null) window.clearInterval(pingTimer);
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
      window.removeEventListener('storage', handleStorage);
      try {
        syncChannelRef.current?.close();
      } catch {
        // ignore
      }
      syncChannelRef.current = null;
    };
  }, [applyAuthoritativeServerSnapshot, propagateServerMutation]);

  // Clear any legacy admin unlock state on load and handle ?sheetId= / ?gasUrl= / ?sbUrl= / ?sbKey= from shared URL
  useEffect(() => {
    try {
      sessionStorage.removeItem('pcmc_admin_pin_unlocked');
      localStorage.removeItem('pcmc_admin_pin_unlocked');
      const params = new URLSearchParams(window.location.search);
      const sharedSheetParam = params.get('sheetId')?.trim();
      const sharedGasParam = params.get('gasUrl')?.trim();
      const sharedSbUrl = params.get('sbUrl')?.trim();
      const sharedSbKey = params.get('sbKey')?.trim();
      const sharedProvider = params.get('provider')?.trim();

      if (sharedSbUrl && sharedSbKey) {
        saveLocalSupabaseConfig({ url: sharedSbUrl, anonKey: sharedSbKey });
        setExplicitSheetsOverrideFlag(false);
      } else if (sharedProvider === 'supabase') {
        setExplicitSheetsOverrideFlag(false);
      }

      if (sharedSheetParam || sharedGasParam || (sharedSbUrl && sharedSbKey) || sharedProvider === 'supabase') {
        setIsAdminUnlocked(false);
        setAdminOwnerName('');
        const idMatch = sharedSheetParam?.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
        const extractedId = sharedSheetParam ? (idMatch ? idMatch[1] : sharedSheetParam) : '';
        const shouldUpdateSheet = Boolean(extractedId && extractedId !== db.settings.spreadsheetId);
        const shouldUpdateGas = Boolean(sharedGasParam && sharedGasParam !== (db.settings.gasUrl || ''));
        const shouldUpdateSb = Boolean(
          (sharedSbUrl && sharedSbKey && (sharedSbUrl !== db.settings.supabaseUrl || sharedSbKey !== db.settings.supabaseAnonKey)) ||
            (sharedProvider === 'supabase' && db.settings.storageProvider !== 'supabase')
        );
        if (shouldUpdateSheet || shouldUpdateGas || shouldUpdateSb) {
          const nextGasUrl = shouldUpdateGas
            ? sharedGasParam || ''
            : shouldUpdateSheet
            ? ''
            : dbRef.current.settings.gasUrl || '';
          const updatedSettings: SystemSettings = {
            ...dbRef.current.settings,
            ...(extractedId ? { spreadsheetId: extractedId, spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${extractedId}/edit`, isUnlinked: false } : {}),
            ...(shouldUpdateSheet || shouldUpdateGas ? { gasUrl: nextGasUrl } : {}),
            ...(sharedSbUrl && sharedSbKey
              ? { supabaseUrl: sharedSbUrl, supabaseAnonKey: sharedSbKey, storageProvider: 'supabase' as const }
              : sharedProvider === 'supabase' && isSupabaseConfigured(dbRef.current.settings)
              ? { storageProvider: 'supabase' as const }
              : {}),
          };
          const nextLinkedDb: AppDatabase = { ...dbRef.current, settings: updatedSettings };
          dbRef.current = nextLinkedDb;
          setDb(nextLinkedDb);
          void propagateServerMutation('saveSettings', { settings: updatedSettings });
          if (sharedSheetParam || sharedGasParam) {
            pendingUrlLinkNoticeRef.current = {
              sheetId: updatedSettings.spreadsheetId || '',
              gasUrl: updatedSettings.gasUrl || '',
            };
          }
        }
      }
    } catch {
      // Safe fallback
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Initialize Firebase Auth listener (persists user across reloads)
  useEffect(() => {
    const unsubscribe = initAuth(
      (currentUser) => {
        setUser(currentUser);
      },
      () => {
        setUser(null);
      }
    );
    return () => unsubscribe();
  }, []);

  // Show toast notification
  const showToast = (text: string, type: 'success' | 'info' | 'error' = 'success') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastMessage({ text, type });
    if (type === 'success') {
      try {
        confetti({
          particleCount: 40,
          spread: 60,
          origin: { y: 0.85 },
          colors: ['#059669', '#0d9488', '#0891b2', '#3b82f6']
        });
      } catch {
        // Safe fallback
      }
    }
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToastMessage(null);
    }, 3500);
  };

  // Google Sign-In Handler (disabled: Google Sheets sync operates without Google Sign-In)
  const handleLogin = async () => {
    setIsLoggingIn(false);
    showToast('ระบบเชื่อมต่อและซิงค์ Google Sheets ทำงานได้ทันทีโดยไม่ต้อง Sign in Google', 'info');
  };

  // Logout Handler (Google Sign-Out also locks Admin mode)
  const handleLogout = async () => {
    try {
      await logout();
      setUser(null);
      setIsAdminUnlocked(false);
      setAdminOwnerName('');
      sessionStorage.removeItem('pcmc_admin_pin_unlocked');
      showToast('ออกจากระบบเรียบร้อยแล้ว', 'info');
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  // Admin PIN Unlock State (Two-Tier: 'system' = 4 System Admins, 'unit' = 17+ Unit Ops Admins)
  // NEVER persisted across page reloads or shared links
  const [isAdminUnlocked, setIsAdminUnlocked] = useState<boolean>(false);
  const [adminRole, setAdminRole] = useState<AdminRole>('none');
  const [adminOwnerName, setAdminOwnerName] = useState<string>('');
  const [adminUnitClinic, setAdminUnitClinic] = useState<string>('');
  const unlockedAdminPinRef = useRef<string>('');
  const isAdminUnlockedRef = useRef<boolean>(false);
  const adminRoleRef = useRef<AdminRole>('none');

  const handleUnlockAdmin = (pin: string) => {
    const match = verifyAdminPinWithOwner(pin, db.settings);
    if (match.valid && (match.role === 'system' || match.role === 'unit')) {
      unlockedAdminPinRef.current = match.role === 'system' ? pin.trim() : '';
      isAdminUnlockedRef.current = true;
      adminRoleRef.current = match.role;
      setIsAdminUnlocked(true);
      setAdminRole(match.role);
      setAdminOwnerName(match.ownerName);
      setAdminUnitClinic(match.clinic || '');

      if (match.role === 'system') {
        showToast(`ปลดล็อกสิทธิ์แอดมินระบบ (${match.ownerName}) สำเร็จ — เข้าถึงได้ทั้งระบบ`, 'success');
        if (isSupabasePrimaryActive(dbRef.current.settings)) {
          void propagateStoragePointersToLegacySheetAndServer(dbRef.current.settings);
        } else if (hasPendingAdminDirtyFlags()) {
          void enqueueSheetOperation(async () => {
            const latestDb = dbRef.current;
            if (isSupabasePrimaryActive(latestDb.settings)) return;
            const targetGasUrl = (latestDb.settings.gasUrl || '').trim();
            if (targetGasUrl && unlockedAdminPinRef.current && adminRoleRef.current === 'system') {
              adminWriteInFlightRef.current = true;
              try {
                const res = await syncAdminViaAppsScript(
                  targetGasUrl,
                  unlockedAdminPinRef.current,
                  latestDb
                );
                if (res.accessible && res.adminSynced) {
                  dbRef.current = res.mergedDb;
                  setDb(res.mergedDb);
                  lastSyncEpochRef.current = Date.now();
                  setLastSyncedAt(formatSyncTime());
                  const srvRes = await pushServerSync({
                    clientId: tabInstanceIdRef.current,
                    baseVersion: serverVersionRef.current,
                    mergeFromRemote: true,
                    db: res.mergedDb,
                  });
                  if (srvRes && srvRes.ok && !srvRes.staleRejected && srvRes.version > serverVersionRef.current) {
                    serverVersionRef.current = srvRes.version;
                  }
                }
              } finally {
                adminWriteInFlightRef.current = false;
              }
            }
          });
        }
      } else {
        showToast(
          `ปลดล็อกสิทธิ์แอดมินหน่วยงาน (${match.ownerName}${match.clinic ? ` • ${match.clinic}` : ''}) สำเร็จ — แก้ไขได้เฉพาะเมนู 1–4`,
          'success'
        );
      }
      return true;
    }
    return false;
  };

  const handleLockAdmin = () => {
    unlockedAdminPinRef.current = '';
    isAdminUnlockedRef.current = false;
    adminRoleRef.current = 'none';
    setIsAdminUnlocked(false);
    setAdminRole('none');
    setAdminOwnerName('');
    setAdminUnitClinic('');
    sessionStorage.removeItem('pcmc_admin_pin_unlocked');
    showToast('ออกจากระบบ Admin (ล็อกสิทธิ์) เรียบร้อยแล้ว', 'info');
  };

  // Two-tier access:
  // - isSystemAdmin (isAdmin): 4 System Admins only — full access including Menu 5 settings/staff/DB
  // - isOpsAdmin: 4 System Admins + 17+ Unit Admins — edit/delete operations in Menus 1-4 only
  const isSystemAdmin = isAdminUnlocked && adminRole === 'system';
  const isOpsAdmin = isAdminUnlocked && (adminRole === 'system' || adminRole === 'unit');
  const isAdmin = isSystemAdmin;

  // Dynamic clinic lists managed by Admin (with fallback defaults)
  const inTimeClinics = db.settings.inTimeClinics && db.settings.inTimeClinics.length > 0
    ? db.settings.inTimeClinics
    : [...IN_TIME_CLINICS];
  const outTimeClinics = db.settings.outTimeClinics && db.settings.outTimeClinics.length > 0
    ? db.settings.outTimeClinics
    : [...OUT_TIME_CLINICS];
  const premiumSubClinics = db.settings.premiumSubClinics && db.settings.premiumSubClinics.length > 0
    ? db.settings.premiumSubClinics
    : [...DEFAULT_PREMIUM_SUB_CLINICS];
  const leaveTypes = db.settings.leaveTypes && db.settings.leaveTypes.length > 0
    ? db.settings.leaveTypes
    : [...LEAVE_TYPES];

  // Passive OAuth token check only (never triggers forced Sign-In popup during sync)
  const getPassiveGoogleToken = async (): Promise<string | null> => {
    return await getAccessToken();
  };

  const formatSyncTime = () =>
    new Date().toLocaleTimeString('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

  const isDaytimeOtShiftValue = (shift?: string): boolean => {
    const norm = normalizeWorkloadShiftStr(shift);
    return norm === 'ในเวลา 08:00-16:00' || norm === 'OT ในเวลาราชการ 08:00-16:00';
  };

  const applyLocalRecalculationToDb = useCallback(
    (candidateDb: AppDatabase, targetDates?: ReadonlyArray<string>) => {
      if (targetDates && targetDates.length === 0) {
        return {
          db: candidateDb,
          updatedWorkloads: [] as DailyWorkload[],
          changedCount: 0,
          affectedDates: [] as string[],
        };
      }
      const pSubs =
        candidateDb.settings.premiumSubClinics && candidateDb.settings.premiumSubClinics.length > 0
          ? candidateDb.settings.premiumSubClinics
          : [...DEFAULT_PREMIUM_SUB_CLINICS];
      const res = recalculateWorkloadsForRoster({
        workloads: candidateDb.workloads,
        staffList: candidateDb.staff,
        leaves: candidateDb.leaves,
        otRecords: candidateDb.ot,
        premiumSubClinics: pSubs,
        staffTransfers: candidateDb.settings.staffTransfers,
        ...(targetDates ? { targetDates } : {}),
      });
      if (res.changedCount === 0) {
        return {
          db: candidateDb,
          updatedWorkloads: [] as DailyWorkload[],
          changedCount: 0,
          affectedDates: [] as string[],
        };
      }
      return {
        db: {
          ...candidateDb,
          workloads: res.workloads,
        },
        updatedWorkloads: res.updatedWorkloads,
        changedCount: res.changedCount,
        affectedDates: res.affectedDates,
      };
    },
    []
  );

  // Count historical workload rows whose in-time staffing differs from current staff/leaves/OT
  const staleWorkloadInfo = useMemo(() => {
    if (db.workloads.length === 0 || db.staff.length === 0) {
      return { changedCount: 0, signature: '' };
    }
    const pSubs =
      db.settings.premiumSubClinics && db.settings.premiumSubClinics.length > 0
        ? db.settings.premiumSubClinics
        : [...DEFAULT_PREMIUM_SUB_CLINICS];
    const res = recalculateWorkloadsForRoster({
      workloads: db.workloads,
      staffList: db.staff,
      leaves: db.leaves,
      otRecords: db.ot,
      premiumSubClinics: pSubs,
      staffTransfers: db.settings.staffTransfers,
    });
    if (res.changedCount === 0) return { changedCount: 0, signature: '' };
    const signature = res.updatedWorkloads
      .map(
        (w) =>
          `${w.id}|${w.date}|${w.clinic}|${w.hn}|${w.rn}|${w.pn}|${w.na ?? w.pca ?? 0}|${w.clerk ?? 0}|${w.serviceWorker ?? 0}`
      )
      .sort()
      .join(';');
    return { changedCount: res.changedCount, signature };
  }, [db.workloads, db.staff, db.leaves, db.ot, db.settings.premiumSubClinics, db.settings.staffTransfers]);
  const staleWorkloadCount = staleWorkloadInfo.changedCount;
  const staleWorkloadSignature = staleWorkloadInfo.signature;

  // Broadcast authoritative Sheet/Supabase-synced snapshot to Node server (/ws) so all users see latest data immediately
  const broadcastSyncedSnapshot = useCallback(
    async (nextDb: AppDatabase, syncSource: 'gas' | 'oauth' | 'public' | 'supabase' = 'gas') => {
      if (!isServerBackendAvailable()) return;
      try {
        await serverMutationQueueRef.current.catch(() => undefined);
        const srvRes = await pushServerSync({
          clientId: tabInstanceIdRef.current,
          baseVersion: serverVersionRef.current,
          mergeFromRemote: true,
          syncSource,
          db: nextDb,
        });
        if (!srvRes || !srvRes.ok) return;
        if (srvRes.staleRejected) {
          applyAuthoritativeServerSnapshot(srvRes, 'sync');
        } else {
          if (!srvRes.unchanged && srvRes.version > serverVersionRef.current) {
            serverVersionRef.current = srvRes.version;
          }
          if (srvRes.db) {
            const reconciled = normalizeIncomingServerDb(srvRes.db, dbRef.current);
            suppressNextBroadcastRef.current = true;
            dbRef.current = reconciled;
            setDb(reconciled);
          }
        }
      } catch {
        // ignore in offline/static mode
      }
    },
    [applyAuthoritativeServerSnapshot]
  );

  // Sync full database snapshot from Supabase (when storageProvider === 'supabase')
  const syncFromSupabaseNow = useCallback(
    async (options?: { silent?: boolean; ignoreSeqGuard?: boolean }): Promise<{ ok: boolean; error?: string }> => {
      const currentDb = dbRef.current;
      if (!isSupabasePrimaryActive(currentDb.settings)) {
        return { ok: false, error: 'ระบบยังไม่ได้เปิดใช้งาน Supabase เป็นฐานข้อมูลหลัก' };
      }
      const cfg = resolveSupabaseConfig(currentDb.settings);
      if (options?.silent && isSyncInFlightRef.current) {
        return { ok: true };
      }
      const startSeq = mutationSeqRef.current;
      isSyncInFlightRef.current = true;
      setIsSyncingSheet(true);
      try {
        const res = await fetchAllFromSupabase(cfg, currentDb.settings);
        if (!res.ok || !res.db) {
          setSupabaseConnectionStatus((prev) => ({
            ...prev,
            checked: true,
            ok: false,
            configured: true,
            error: res.error || 'ไม่สามารถอ่านข้อมูลจาก Supabase ได้',
          }));
          if (!options?.silent) {
            showToast(`ซิงค์ข้อมูลจาก Supabase ไม่สำเร็จ: ${res.error || 'ตรวจสอบการเชื่อมต่อ'}`, 'error');
          }
          return { ok: false, error: res.error };
        }
        if (!options?.ignoreSeqGuard && mutationSeqRef.current !== startSeq) {
          return { ok: true };
        }

        const remoteSaysSheets = res.db.settings.storageProvider === 'sheets';
        if (remoteSaysSheets) {
          setExplicitSheetsOverrideFlag(true);
          setSupabaseQuotaRestricted(null);
          lastSupabaseSyncKeyRef.current = '';
          lastSyncedKeyRef.current = '';
          const switchedDb: AppDatabase = {
            ...res.db,
            settings: {
              ...res.db.settings,
              storageProvider: 'sheets',
              supabaseUrl: cfg.url,
              supabaseAnonKey: cfg.anonKey,
            },
          };
          dbRef.current = switchedDb;
          setDb(switchedDb);
          lastSyncEpochRef.current = Date.now();
          showToast('แอดมินสลับฐานข้อมูลหลักเป็น Google Sheets แล้ว — ระบบสลับให้โดยอัตโนมัติ', 'info');
          return { ok: true };
        }

        const syncedTimeLabel = formatSyncTime();
        const nextDb: AppDatabase = {
          ...res.db,
          settings: {
            ...res.db.settings,
            storageProvider: 'supabase',
            supabaseUrl: cfg.url,
            supabaseAnonKey: cfg.anonKey,
            supabaseLastSyncedAt: syncedTimeLabel,
          },
        };
        dbRef.current = nextDb;
        setDb(nextDb);
        lastSyncEpochRef.current = Date.now();
        lastSupabaseSyncKeyRef.current = `${cfg.url}|${cfg.anonKey}`;
        setLastSyncedAt(syncedTimeLabel);
        setSupabaseQuotaRestricted(null);
        setSupabaseConnectionStatus({
          checked: true,
          ok: true,
          configured: true,
          missingTables: [],
          rowCounts: {
            staff_master: nextDb.staff.length,
            daily_workloads: nextDb.workloads.length,
            leave_records: nextDb.leaves.length,
            ot_attendance: nextDb.ot.length,
            system_settings: 1,
            audit_logs: nextDb.auditLogs.length,
          },
        });
        await broadcastSyncedSnapshot(nextDb, 'supabase');
        if (!options?.silent) {
          showToast(
            `ซิงค์ข้อมูลจาก Supabase สำเร็จ! (บุคลากร ${nextDb.staff.length} คน, ภาระงาน ${nextDb.workloads.length} รายการ)`,
            'success'
          );
        }
        return { ok: true };
      } finally {
        isSyncInFlightRef.current = false;
        setIsSyncingSheet(false);
      }
    },
    [broadcastSyncedSnapshot]
  );

  // Persist recalculated workload adjustments + audit logs when Supabase is active
  const syncSupabaseRecalcAndAudit = useCallback(
    async (params: {
      cfg: SupabaseConfig;
      updatedWorkloads?: DailyWorkload[];
      auditEntries?: AuditLogEntry[];
      premiumSubClinics?: string[];
    }) => {
      if (params.auditEntries && params.auditEntries.length > 0) {
        const audRes = await appendSupabaseAuditLogs(params.cfg, params.auditEntries);
        if (!audRes.ok) {
          console.warn('Supabase audit log append failed:', audRes.error);
        }
      }
      if (params.updatedWorkloads && params.updatedWorkloads.length > 0) {
        const wRes = await upsertSupabaseWorkloadsById(
          params.cfg,
          params.updatedWorkloads,
          params.premiumSubClinics
        );
        if (!wRes.ok) {
          console.warn('Supabase recalculated workloads sync failed:', wRes.error);
        }
      }
    },
    []
  );

  // Hydrate AppDatabase directly from Apps Script LockService-atomic readAll payload
  const applyReadAllResponse = useCallback(
    async (readAllData: any, resolvedGasUrl?: string): Promise<boolean> => {
      if (!readAllData || typeof readAllData !== 'object') return false;
      const currentDb = dbRef.current;
      const effectiveGasUrl = (resolvedGasUrl || currentDb.settings.gasUrl || '').trim();
      const merged = buildMergedAppDatabaseFromReadAll(readAllData, currentDb, {
        gasUrl: effectiveGasUrl,
      });
      const finalSheetId = merged.settings.spreadsheetId || currentDb.settings.spreadsheetId || '';
      const finalDb: AppDatabase = {
        ...merged,
        settings: {
          ...merged.settings,
          spreadsheetId: finalSheetId || undefined,
          spreadsheetUrl:
            merged.settings.spreadsheetUrl ||
            (finalSheetId ? `https://docs.google.com/spreadsheets/d/${finalSheetId}/edit` : undefined),
          gasUrl: effectiveGasUrl || merged.settings.gasUrl || undefined,
        },
      };
      dbRef.current = finalDb;
      setDb(finalDb);
      lastSyncEpochRef.current = Date.now();
      lastSyncedKeyRef.current = `${finalSheetId}|${finalDb.settings.gasUrl || ''}`;
      setLastSyncedAt(formatSyncTime());
      setSheetConnectionStatus((prev) => ({
        ...prev,
        checked: true,
        ok: true,
        via: 'gas',
        sheetOk: true,
        gasOk: true,
        gasStatus: 200,
        discoveredGasUrl: effectiveGasUrl || prev.discoveredGasUrl,
        rowCounts: {
          staff: finalDb.staff.length,
          workloads: finalDb.workloads.length,
          leaves: finalDb.leaves.length,
          ot: finalDb.ot.length,
        },
      }));
      await broadcastSyncedSnapshot(finalDb, 'gas');
      return true;
    },
    [broadcastSyncedSnapshot]
  );

  // Core serialized Google Sheets 2-way sync (safe to call inside an existing sheetOpQueue task or directly)
  // Auto-redirects to Supabase whenever Supabase is active or discovered in Sheet Settings.
  const executeSheetSyncNow = useCallback(
    async (options?: {
      reason?: 'initial' | 'focus' | 'tab' | 'save' | 'manual';
      overrideSheetId?: string;
      ignoreSeqGuard?: boolean;
      allowWhenSupabase?: boolean;
    }): Promise<{
      accessible: boolean;
      via?: 'gas' | 'oauth' | 'public' | 'supabase';
      pushedCount?: number;
      staffCount?: number;
      pulledWorkloads?: number;
      adminSynced?: boolean;
      error?: string;
    }> => {
      const currentDb = dbRef.current;

      if (!options?.allowWhenSupabase && isSupabasePrimaryActive(currentDb.settings)) {
        const sbRes = await syncFromSupabaseNow({
          silent: options?.reason !== 'manual',
          ignoreSeqGuard: options?.ignoreSeqGuard,
        });
        return {
          accessible: sbRes.ok,
          via: 'supabase',
          staffCount: dbRef.current.staff.length,
          error: sbRes.error,
        };
      }

      const targetSheetId = (options?.overrideSheetId || currentDb.settings.spreadsheetId || '').trim();
      let targetGasUrl = (currentDb.settings.gasUrl || '').trim();

      if (!targetSheetId && !targetGasUrl) {
        return { accessible: false };
      }

      const syncKey = `${targetSheetId}|${targetGasUrl}`;
      const startSeq = mutationSeqRef.current;

      isSyncInFlightRef.current = true;
      setIsSyncingSheet(true);
      try {
        const applySyncedDb = async (
          nextDb: AppDatabase,
          resolvedKey?: string,
          syncSource: 'gas' | 'oauth' | 'public' | 'supabase' = 'gas'
        ) => {
          if (!options?.ignoreSeqGuard && mutationSeqRef.current !== startSeq) {
            return false;
          }
          dbRef.current = nextDb;
          setDb(nextDb);
          lastSyncEpochRef.current = Date.now();
          lastSyncedKeyRef.current = resolvedKey || syncKey;
          setLastSyncedAt(formatSyncTime());
          await broadcastSyncedSnapshot(nextDb, syncSource);
          return true;
        };

        let publicFallbackRes: { accessible: boolean; mergedDb: AppDatabase; httpStatus?: number; error?: string } | null = null;
        let lastGasError = '';
        let lastGasStatus: number | undefined;

        const notifyPendingUrlLinkIfNeeded = (ok: boolean, detailErr?: string) => {
          const pending = pendingUrlLinkNoticeRef.current;
          if (!pending) return;
          pendingUrlLinkNoticeRef.current = null;
          const shortId = pending.sheetId ? ` (${pending.sheetId.slice(0, 12)}...)` : '';
          if (ok) {
            showToast(`เชื่อมโยงฐานข้อมูล OPD อัตโนมัติเรียบร้อยแล้ว${shortId}`, 'success');
          } else {
            showToast(
              `ไม่สามารถเชื่อมต่อ Google Sheet จากลิงก์ได้${shortId}: ${detailErr || 'ไม่พบชีท (HTTP 404) หรือยังไม่เปิดสิทธิ์'}`,
              'error'
            );
          }
        };

        const adoptDiscoveredSupabaseAndSync = async (discoveredSettings: SystemSettings) => {
          const sbCfg = resolveSupabaseConfig(discoveredSettings);
          saveLocalSupabaseConfig(sbCfg);
          setExplicitSheetsOverrideFlag(false);
          const switchedSettings: SystemSettings = {
            ...dbRef.current.settings,
            ...(discoveredSettings.gasUrl ? { gasUrl: discoveredSettings.gasUrl } : {}),
            ...(discoveredSettings.spreadsheetId ? { spreadsheetId: discoveredSettings.spreadsheetId } : {}),
            ...(discoveredSettings.spreadsheetUrl ? { spreadsheetUrl: discoveredSettings.spreadsheetUrl } : {}),
            storageProvider: 'supabase',
            supabaseUrl: sbCfg.url,
            supabaseAnonKey: sbCfg.anonKey,
          };
          const switchedLocalDb: AppDatabase = { ...dbRef.current, settings: switchedSettings };
          dbRef.current = switchedLocalDb;
          setDb(switchedLocalDb);

          const premSubs =
            switchedSettings.premiumSubClinics && switchedSettings.premiumSubClinics.length > 0
              ? switchedSettings.premiumSubClinics
              : [...DEFAULT_PREMIUM_SUB_CLINICS];

          // Replay any genuine unsent local PendingOutbox entries straight into Supabase (never Google Sheets)
          const pendingW = getPendingOutboxWorkloads();
          const pendingL = getPendingOutboxLeaves();
          const pendingO = getPendingOutboxOt();
          if (pendingW.length > 0 || pendingL.length > 0 || pendingO.length > 0) {
            const preSnap = await fetchAllFromSupabase(sbCfg, switchedSettings);
            if (preSnap.ok && preSnap.db) {
              const sbWSlots = new Set(preSnap.db.workloads.map(getWorkloadSlotKey));
              const sbLKeys = new Set(preSnap.db.leaves.map(getLeaveKey));
              const sbOKeys = new Set(preSnap.db.ot.map(getOtKey));

              const newW = pendingW.filter((w) => !sbWSlots.has(getWorkloadSlotKey(w)));
              const newL = pendingL.filter(
                (l) => !sbLKeys.has(getLeaveKey(l)) && !preSnap.db!.leaves.some((rl) => isLeaveDuplicateConflict(rl, l))
              );
              const newO = pendingO.filter(
                (o) => !sbOKeys.has(getOtKey(o)) && !preSnap.db!.ot.some((ro) => isOtDuplicateConflict(ro, o))
              );

              if (newW.length > 0) {
                for (const w of newW) {
                  await insertSupabaseWorkloads(sbCfg, [w], premSubs);
                }
              }
              if (newL.length > 0) {
                for (const l of newL) {
                  await insertSupabaseLeaves(sbCfg, [l]);
                }
              }
              if (newO.length > 0) {
                for (const o of newO) {
                  await insertSupabaseOt(sbCfg, [o]);
                }
              }
              if (pendingW.length > 0) markWorkloadOutboxSynced(pendingW);
              if (pendingL.length > 0) markLeaveOutboxSynced(pendingL);
              if (pendingO.length > 0) markOtOutboxSynced(pendingO);
            }
          }

          const liveSbRes = await fetchAllFromSupabase(sbCfg, switchedSettings);
          if (liveSbRes.ok && liveSbRes.db) {
            const syncedTimeLabel = formatSyncTime();
            const liveFinalDb: AppDatabase = {
              ...liveSbRes.db,
              settings: {
                ...liveSbRes.db.settings,
                storageProvider: 'supabase',
                supabaseUrl: sbCfg.url,
                supabaseAnonKey: sbCfg.anonKey,
                supabaseLastSyncedAt: syncedTimeLabel,
              },
            };
            dbRef.current = liveFinalDb;
            setDb(liveFinalDb);
            lastSyncEpochRef.current = Date.now();
            lastSupabaseSyncKeyRef.current = `${sbCfg.url}|${sbCfg.anonKey}`;
            setLastSyncedAt(syncedTimeLabel);
            setSupabaseConnectionStatus({
              checked: true,
              ok: true,
              configured: true,
              missingTables: [],
              rowCounts: {
                staff_master: liveFinalDb.staff.length,
                daily_workloads: liveFinalDb.workloads.length,
                leave_records: liveFinalDb.leaves.length,
                ot_attendance: liveFinalDb.ot.length,
                system_settings: 1,
                audit_logs: liveFinalDb.auditLogs.length,
              },
            });
            if (isServerBackendAvailable()) {
              void propagateServerMutation('saveSettings', { settings: liveFinalDb.settings });
            }
            await broadcastSyncedSnapshot(liveFinalDb, 'supabase');
            notifyPendingUrlLinkIfNeeded(true);
            return {
              accessible: true,
              via: 'supabase' as const,
              staffCount: liveFinalDb.staff.length,
            };
          }

          return {
            accessible: false,
            via: 'supabase' as const,
            error: liveSbRes.error || 'พบการเปลี่ยนฐานข้อมูลหลักเป็น Supabase แต่เชื่อมต่อไม่สำเร็จ',
          };
        };

        if (!targetGasUrl && targetSheetId) {
          publicFallbackRes = await readPublicGoogleSheet(targetSheetId, currentDb);
          if (
            publicFallbackRes.accessible &&
            !options?.allowWhenSupabase &&
            !isExplicitSheetsOverrideActive() &&
            publicFallbackRes.mergedDb.settings.storageProvider === 'supabase' &&
            isSupabaseConfigured(publicFallbackRes.mergedDb.settings)
          ) {
            return await adoptDiscoveredSupabaseAndSync(publicFallbackRes.mergedDb.settings);
          }
          if (publicFallbackRes.accessible && publicFallbackRes.mergedDb.settings.gasUrl) {
            targetGasUrl = publicFallbackRes.mergedDb.settings.gasUrl.trim();
          }
        }

        if (targetGasUrl) {
          const workingDb = publicFallbackRes?.accessible ? publicFallbackRes.mergedDb : dbRef.current;
          const useAdminSync = isAdminUnlockedRef.current && Boolean(unlockedAdminPinRef.current);
          const gasRes = useAdminSync
            ? await syncAdminViaAppsScript(targetGasUrl, unlockedAdminPinRef.current, workingDb)
            : await syncPublicViaAppsScript(targetGasUrl, workingDb);

          if (gasRes.accessible) {
            if (
              !options?.allowWhenSupabase &&
              !isExplicitSheetsOverrideActive() &&
              (gasRes.switchedToSupabase ||
                (gasRes.mergedDb.settings.storageProvider === 'supabase' &&
                  isSupabaseConfigured(gasRes.mergedDb.settings)))
            ) {
              return await adoptDiscoveredSupabaseAndSync(gasRes.mergedDb.settings);
            }

            const finalSheetId = targetSheetId || gasRes.mergedDb.settings.spreadsheetId || '';
            await applySyncedDb(
              {
                ...gasRes.mergedDb,
                settings: {
                  ...gasRes.mergedDb.settings,
                  spreadsheetId: finalSheetId || undefined,
                  spreadsheetUrl:
                    gasRes.mergedDb.settings.spreadsheetUrl ||
                    (finalSheetId ? `https://docs.google.com/spreadsheets/d/${finalSheetId}/edit` : undefined),
                  gasUrl: targetGasUrl,
                },
              },
              `${finalSheetId}|${targetGasUrl}`,
              'gas'
            );
            setSheetConnectionStatus({
              checked: true,
              ok: true,
              via: 'gas',
              sheetOk: true,
              gasOk: true,
              gasStatus: gasRes.httpStatus || 200,
              discoveredGasUrl: targetGasUrl,
              rowCounts: {
                staff: gasRes.mergedDb.staff.length,
                workloads: gasRes.mergedDb.workloads.length,
                leaves: gasRes.mergedDb.leaves.length,
                ot: gasRes.mergedDb.ot.length,
              },
            });
            notifyPendingUrlLinkIfNeeded(true);
            return {
              accessible: true,
              via: 'gas',
              pushedCount: gasRes.pushedCount,
              staffCount: gasRes.mergedDb.staff.length,
              adminSynced: 'adminSynced' in gasRes ? Boolean(gasRes.adminSynced) : true,
              error: 'error' in gasRes ? String(gasRes.error || '') : undefined,
            };
          } else {
            lastGasError = gasRes.error || 'เชื่อมต่อ Web App URL ไม่สำเร็จ';
            lastGasStatus = gasRes.httpStatus;
          }
        }

        if (targetSheetId) {
          const token = await getPassiveGoogleToken();
          if (!options?.ignoreSeqGuard && mutationSeqRef.current !== startSeq) {
            return { accessible: false };
          }
          if (token) {
            const result = await syncAllWithGoogleSheet(token, targetSheetId, dbRef.current);
            if (
              !options?.allowWhenSupabase &&
              !isExplicitSheetsOverrideActive() &&
              (result.switchedToSupabase ||
                (result.mergedDb.settings.storageProvider === 'supabase' &&
                  isSupabaseConfigured(result.mergedDb.settings)))
            ) {
              return await adoptDiscoveredSupabaseAndSync(result.mergedDb.settings);
            }
            await applySyncedDb(
              {
                ...result.mergedDb,
                settings: {
                  ...result.mergedDb.settings,
                  spreadsheetId: targetSheetId,
                  spreadsheetUrl:
                    result.mergedDb.settings.spreadsheetUrl ||
                    `https://docs.google.com/spreadsheets/d/${targetSheetId}/edit`,
                  gasUrl: result.mergedDb.settings.gasUrl || targetGasUrl || undefined,
                },
              },
              `${targetSheetId}|${result.mergedDb.settings.gasUrl || targetGasUrl || ''}`,
              'oauth'
            );
            setSheetConnectionStatus({
              checked: true,
              ok: true,
              via: 'oauth',
              sheetOk: true,
              gasOk: Boolean(result.mergedDb.settings.gasUrl || targetGasUrl) && !lastGasError,
              gasError: lastGasError || undefined,
            });
            notifyPendingUrlLinkIfNeeded(true);
            return {
              accessible: true,
              via: 'oauth',
              pushedCount: result.pushedWorkloads,
              staffCount: result.staffCount,
              pulledWorkloads: result.pulledWorkloads,
            };
          }

          const pubRes = publicFallbackRes || (await readPublicGoogleSheet(targetSheetId, dbRef.current));
          if (pubRes.accessible) {
            if (
              !options?.allowWhenSupabase &&
              !isExplicitSheetsOverrideActive() &&
              pubRes.mergedDb.settings.storageProvider === 'supabase' &&
              isSupabaseConfigured(pubRes.mergedDb.settings)
            ) {
              return await adoptDiscoveredSupabaseAndSync(pubRes.mergedDb.settings);
            }

            const discoveredGas = (pubRes.mergedDb.settings.gasUrl || '').trim();
            if (discoveredGas && discoveredGas !== targetGasUrl) {
              const gasRes =
                isAdminUnlockedRef.current && unlockedAdminPinRef.current
                  ? await syncAdminViaAppsScript(discoveredGas, unlockedAdminPinRef.current, pubRes.mergedDb)
                  : await syncPublicViaAppsScript(discoveredGas, pubRes.mergedDb);
              if (
                gasRes.accessible &&
                !options?.allowWhenSupabase &&
                !isExplicitSheetsOverrideActive() &&
                (gasRes.switchedToSupabase ||
                  (gasRes.mergedDb.settings.storageProvider === 'supabase' &&
                    isSupabaseConfigured(gasRes.mergedDb.settings)))
              ) {
                return await adoptDiscoveredSupabaseAndSync(gasRes.mergedDb.settings);
              }
              const finalDb = gasRes.accessible ? gasRes.mergedDb : pubRes.mergedDb;
              await applySyncedDb(
                {
                  ...finalDb,
                  settings: {
                    ...finalDb.settings,
                    spreadsheetId: targetSheetId,
                    spreadsheetUrl:
                      finalDb.settings.spreadsheetUrl ||
                      `https://docs.google.com/spreadsheets/d/${targetSheetId}/edit`,
                    gasUrl: gasRes.accessible ? discoveredGas : targetGasUrl || discoveredGas,
                  },
                },
                `${targetSheetId}|${gasRes.accessible ? discoveredGas : targetGasUrl}`,
                gasRes.accessible ? 'gas' : 'public'
              );
              setSheetConnectionStatus({
                checked: true,
                ok: true,
                via: gasRes.accessible ? 'gas' : 'public',
                sheetOk: true,
                gasOk: gasRes.accessible,
                gasStatus: gasRes.httpStatus,
                gasError: gasRes.accessible ? undefined : gasRes.error || lastGasError || undefined,
                discoveredGasUrl: discoveredGas,
                error: gasRes.accessible ? undefined : gasRes.error || lastGasError || undefined,
                rowCounts: {
                  staff: finalDb.staff.length,
                  workloads: finalDb.workloads.length,
                  leaves: finalDb.leaves.length,
                  ot: finalDb.ot.length,
                },
              });
              notifyPendingUrlLinkIfNeeded(true);
              return {
                accessible: true,
                via: gasRes.accessible ? 'gas' : 'public',
                pushedCount: gasRes.accessible ? gasRes.pushedCount : 0,
                staffCount: finalDb.staff.length,
              };
            }
            await applySyncedDb(
              {
                ...pubRes.mergedDb,
                settings: {
                  ...pubRes.mergedDb.settings,
                  spreadsheetId: targetSheetId,
                  spreadsheetUrl:
                    pubRes.mergedDb.settings.spreadsheetUrl ||
                    `https://docs.google.com/spreadsheets/d/${targetSheetId}/edit`,
                },
              },
              `${targetSheetId}|${targetGasUrl}`,
              'public'
            );
            setSheetConnectionStatus({
              checked: true,
              ok: true,
              via: 'public',
              sheetOk: true,
              gasOk: false,
              gasStatus: lastGasStatus,
              gasError: lastGasError || 'ยังไม่ได้เชื่อม Apps Script Web App URL (/exec)',
              error: lastGasError ? `อ่านชีทได้ แต่ส่งออก via Web App ไม่สำเร็จ: ${lastGasError}` : undefined,
              rowCounts: {
                staff: pubRes.mergedDb.staff.length,
                workloads: pubRes.mergedDb.workloads.length,
                leaves: pubRes.mergedDb.leaves.length,
                ot: pubRes.mergedDb.ot.length,
              },
            });
            notifyPendingUrlLinkIfNeeded(true);
            return {
              accessible: true,
              via: 'public',
              staffCount: pubRes.mergedDb.staff.length,
              error: lastGasError || undefined,
            };
          } else {
            lastSyncedKeyRef.current = syncKey;
            const combinedError = [lastGasError, pubRes.error].filter(Boolean).join(' • ') || 'ไม่สามารถเชื่อมต่อ Google Sheets ได้';
            setSheetConnectionStatus({
              checked: true,
              ok: false,
              sheetOk: false,
              sheetStatus: pubRes.httpStatus,
              sheetError: pubRes.error,
              gasOk: false,
              gasStatus: lastGasStatus,
              gasError: lastGasError || undefined,
              error: combinedError,
            });
            notifyPendingUrlLinkIfNeeded(false, combinedError);
            return { accessible: false, error: combinedError };
          }
        }

        lastSyncedKeyRef.current = syncKey;
        const gasOnlyErr = lastGasError || 'ไม่สามารถเชื่อมต่อ Google Apps Script Web App ได้';
        setSheetConnectionStatus({
          checked: true,
          ok: false,
          gasOk: false,
          gasStatus: lastGasStatus,
          gasError: gasOnlyErr,
          error: gasOnlyErr,
        });
        notifyPendingUrlLinkIfNeeded(false, gasOnlyErr);
        return { accessible: false, error: gasOnlyErr };
      } finally {
        isSyncInFlightRef.current = false;
        setIsSyncingSheet(false);
      }
    },
    [broadcastSyncedSnapshot, syncFromSupabaseNow]
  );

  // Serialized background sync (Supabase when active, otherwise legacy Google Sheets)
  const performBackgroundSync = useCallback(
    async (reason: 'initial' | 'focus' | 'tab' | 'edit') => {
      const currentDb = dbRef.current;
      if (isSupabasePrimaryActive(currentDb.settings)) {
        if (reason !== 'edit' && currentDb.settings.autoSync === false) return;
        await enqueueSheetOperation(async () => {
          await syncFromSupabaseNow({ silent: true, ignoreSeqGuard: reason === 'edit' });
        });
        return;
      }
      const targetSheetId = (currentDb.settings.spreadsheetId || '').trim();
      const targetGasUrl = (currentDb.settings.gasUrl || '').trim();
      if (!targetSheetId && !targetGasUrl) return;
      if (reason !== 'edit' && currentDb.settings.autoSync === false) return;

      await enqueueSheetOperation(async () => {
        const latestDb = dbRef.current;
        if (reason !== 'edit' && latestDb.settings.autoSync === false) return;
        await executeSheetSyncNow({
          reason: reason === 'edit' ? 'save' : reason,
          ignoreSeqGuard: reason === 'edit',
        });
      });
    },
    [enqueueSheetOperation, executeSheetSyncNow, syncFromSupabaseNow]
  );

  // Auto-Sync: initial load / when user, storageProvider, or connection settings change
  useEffect(() => {
    if (isSupabasePrimaryActive(db.settings)) {
      const sbCfg = resolveSupabaseConfig(db.settings);
      const sbKey = `${sbCfg.url}|${sbCfg.anonKey}`;
      if (lastSupabaseSyncKeyRef.current !== sbKey) {
        const timer = setTimeout(() => {
          void performBackgroundSync('initial');
        }, 250);
        return () => clearTimeout(timer);
      }
      return;
    }

    const sheetId = (db.settings.spreadsheetId || '').trim();
    const gasUrl = (db.settings.gasUrl || '').trim();
    const syncKey = `${sheetId}|${gasUrl}`;
    if ((!sheetId && !gasUrl) || db.settings.autoSync === false) return;
    if (lastSyncedKeyRef.current !== syncKey || user) {
      const timer = setTimeout(() => {
        void performBackgroundSync('initial');
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [
    user,
    db.settings.storageProvider,
    db.settings.supabaseUrl,
    db.settings.supabaseAnonKey,
    db.settings.spreadsheetId,
    db.settings.gasUrl,
    db.settings.autoSync,
    performBackgroundSync,
  ]);

  // Supabase Realtime multi-device listener (applies row payloads directly in memory — zero REST egress!)
  useEffect(() => {
    if (!isSupabasePrimaryActive(db.settings)) return;
    const cfg = resolveSupabaseConfig(db.settings);
    const unsubscribe = subscribeSupabaseRealtime(cfg, (event) => {
      if (adminWriteInFlightRef.current) return;
      const patch = applySupabaseRealtimePayloadToDb(dbRef.current, event);
      if (patch.changed) {
        const hasOpenModal =
          typeof document !== 'undefined' &&
          Boolean(document.querySelector('[data-modal-dialog="true"]'));
        dbRef.current = patch.nextDb;
        if (!hasOpenModal) {
          setDb(patch.nextDb);
        }
        lastSyncEpochRef.current = Date.now();
        return;
      }
      if (!patch.needsRefetch) return;
      if (Date.now() - lastSyncEpochRef.current < 60_000) return;
      if (supabaseRealtimeTimerRef.current !== null) {
        window.clearTimeout(supabaseRealtimeTimerRef.current);
      }
      supabaseRealtimeTimerRef.current = window.setTimeout(() => {
        supabaseRealtimeTimerRef.current = null;
        const hasOpenModal =
          typeof document !== 'undefined' &&
          Boolean(document.querySelector('[data-modal-dialog="true"]'));
        if (hasOpenModal) return;
        if (!isSyncInFlightRef.current && !adminWriteInFlightRef.current) {
          void performBackgroundSync('focus');
        }
      }, 1500);
    });
    return () => {
      if (supabaseRealtimeTimerRef.current !== null) {
        window.clearTimeout(supabaseRealtimeTimerRef.current);
        supabaseRealtimeTimerRef.current = null;
      }
      unsubscribe();
    };
  }, [
    db.settings.storageProvider,
    db.settings.supabaseUrl,
    db.settings.supabaseAnonKey,
    performBackgroundSync,
  ]);

  // Lightweight (<1 KB, 0 bytes Supabase egress) check so every device follows Admin when switching Supabase <-> Google Sheets
  const lastPointerCheckEpochRef = useRef<number>(0);
  const pointerCheckInFlightRef = useRef<boolean>(false);
  const checkRemoteStorageProviderSwitch = useCallback(async (force = false): Promise<boolean> => {
    if (pointerCheckInFlightRef.current) return false;
    if (!force && Date.now() - lastPointerCheckEpochRef.current < 30_000) return false;
    if (adminWriteInFlightRef.current) return false;

    const curDb = dbRef.current;
    if (!isSupabasePrimaryActive(curDb.settings)) return false;

    pointerCheckInFlightRef.current = true;
    lastPointerCheckEpochRef.current = Date.now();
    try {
      let remoteProvider: 'sheets' | 'supabase' | undefined;
      let serverGasUrl = '';
      let serverSheetId = '';

      // 1. Check Node server lightweight pointer endpoint (0 bytes Supabase egress)
      if (isServerBackendAvailable()) {
        try {
          const resp = await fetch('/api/storage-provider', { cache: 'no-store' });
          if (resp.ok) {
            const data = await resp.json();
            if (data?.ok) {
              if (data.storageProvider === 'sheets' || data.storageProvider === 'supabase') {
                remoteProvider = data.storageProvider;
              }
              serverGasUrl = String(data.gasUrl || '').trim();
              serverSheetId = String(data.spreadsheetId || '').trim();
            }
          }
        } catch {
          // fall through to Google Sheet pointer check
        }
      }

      // 2. If server didn't report 'sheets', check the linked Google Sheet Settings!A:B pointer
      //    (works across separate deployments, Chrome-installed PWAs, and different browsers!)
      const sheetIdToCheck = (
        curDb.settings.spreadsheetId ||
        serverSheetId ||
        (!curDb.settings.isUnlinked ? DEFAULT_SPREADSHEET_ID : '') ||
        ''
      ).trim();
      if (remoteProvider !== 'sheets' && sheetIdToCheck) {
        const sheetPtr = await readStoragePointerFromSheet(sheetIdToCheck);
        if (sheetPtr.ok && sheetPtr.storageProvider === 'sheets') {
          remoteProvider = 'sheets';
        }
      }

      if (remoteProvider !== 'sheets') return false;

      // Admin switched the system to Google Sheets -> follow immediately on this device!
      setExplicitSheetsOverrideFlag(true);
      setSupabaseQuotaRestricted(null);
      lastSupabaseSyncKeyRef.current = '';
      lastSyncedKeyRef.current = '';
      const switchedSettings: SystemSettings = {
        ...dbRef.current.settings,
        storageProvider: 'sheets',
        ...(serverGasUrl && !dbRef.current.settings.gasUrl ? { gasUrl: serverGasUrl } : {}),
        ...(serverSheetId && !dbRef.current.settings.spreadsheetId ? { spreadsheetId: serverSheetId } : {}),
      };
      const switchedDb: AppDatabase = { ...dbRef.current, settings: switchedSettings };
      suppressNextBroadcastRef.current = true;
      dbRef.current = switchedDb;
      setDb(switchedDb);
      showToast('แอดมินสลับฐานข้อมูลหลักเป็น Google Sheets แล้ว — ระบบสลับให้โดยอัตโนมัติ', 'info');

      // Pull fresh state from Node server / Google Sheets immediately
      if (isServerBackendAvailable()) {
        void fetchServerDatabaseSnapshot().then((snap) => {
          if (snap && snap.ok && snap.version > 0) {
            applyAuthoritativeServerSnapshot(snap, 'init');
          }
        });
      }
      return true;
    } finally {
      pointerCheckInFlightRef.current = false;
    }
  }, [applyAuthoritativeServerSnapshot]);

  // Run pointer check shortly after boot (even while Supabase is restricted!)
  useEffect(() => {
    const t = window.setTimeout(() => {
      void checkRemoteStorageProviderSwitch(true);
    }, 1200);
    return () => window.clearTimeout(t);
  }, [checkRemoteStorageProviderSwitch]);

  // Event-driven focus/visibility catch-up + gentle safety-net sync (prevents Supabase egress spikes)
  useEffect(() => {
    const SUPABASE_FOCUS_COOLDOWN_MS = 5 * 60_000;
    const SUPABASE_SAFETY_POLL_MS = 15 * 60_000;
    const SHEETS_FOCUS_COOLDOWN_MS = 10_000;
    const SHEETS_POLL_COOLDOWN_MS = 45_000;

    const runCatchUp = (triggerRemote: boolean) => {
      if (typeof document !== 'undefined' && document.hidden) return;
      // Do not disturb the user while an edit modal/dialog is actively open
      const hasOpenModal =
        typeof document !== 'undefined' &&
        Boolean(document.querySelector('[data-modal-dialog="true"]'));
      if (hasOpenModal) return;
      const sbActive = isSupabasePrimaryActive(dbRef.current.settings);
      if (sbActive) {
        // Always run tiny <1 KB pointer check so other devices instantly switch when Admin flips to Google Sheets
        void checkRemoteStorageProviderSwitch(false);
      } else if (isServerBackendAvailable()) {
        void fetchServerDatabaseSnapshot().then((snap) => {
          const modalStillOpen =
            typeof document !== 'undefined' &&
            Boolean(document.querySelector('[data-modal-dialog="true"]'));
          if (modalStillOpen) return;
          if (snap && snap.ok && snap.version > serverVersionRef.current) {
            applyAuthoritativeServerSnapshot(snap, 'ws');
          }
        });
      }
      if (triggerRemote && !isSyncInFlightRef.current && !adminWriteInFlightRef.current) {
        const cooldown = sbActive ? SUPABASE_FOCUS_COOLDOWN_MS : SHEETS_FOCUS_COOLDOWN_MS;
        if (Date.now() - lastSyncEpochRef.current > cooldown) {
          void performBackgroundSync('focus');
        }
      }
    };
    const handleWakeSync = () => runCatchUp(true);
    window.addEventListener('focus', handleWakeSync);
    document.addEventListener('visibilitychange', handleWakeSync);

    const periodicId = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const sbActive = isSupabasePrimaryActive(dbRef.current.settings);
      if (sbActive) {
        // Tiny pointer check every 60s (0 bytes Supabase egress!)
        void checkRemoteStorageProviderSwitch(false);
        // Realtime WebSocket keeps data live with zero REST egress; run only a 15-min safety-net check
        const shouldSafetySync =
          Date.now() - lastSyncEpochRef.current > SUPABASE_SAFETY_POLL_MS &&
          dbRef.current.settings.autoSync !== false;
        if (shouldSafetySync && !isSyncInFlightRef.current && !adminWriteInFlightRef.current) {
          runCatchUp(true);
        }
        return;
      }
      const shouldPollSheet =
        Date.now() - lastSyncEpochRef.current > SHEETS_POLL_COOLDOWN_MS &&
        Boolean((dbRef.current.settings.gasUrl || '').trim()) &&
        dbRef.current.settings.autoSync !== false;
      runCatchUp(shouldPollSheet);
    }, 30_000);

    return () => {
      window.clearInterval(periodicId);
      window.removeEventListener('focus', handleWakeSync);
      document.removeEventListener('visibilitychange', handleWakeSync);
    };
  }, [performBackgroundSync, applyAuthoritativeServerSnapshot, checkRemoteStorageProviderSwitch]);

  // Refresh latest data cleanly when general users switch tabs (5-min cooldown for Supabase, 10s for Sheets)
  useEffect(() => {
    if (!hasMountedTabRef.current) {
      hasMountedTabRef.current = true;
      return;
    }
    const sbActive = isSupabasePrimaryActive(dbRef.current.settings);
    const cooldown = sbActive ? 5 * 60_000 : 10_000;
    if (Date.now() - lastSyncEpochRef.current > cooldown) {
      void performBackgroundSync('tab');
    }
  }, [activeTab, performBackgroundSync]);

  // Manual Sync with primary active database (Supabase or Google Sheets) — serialized through sheetOpQueue
  const handleSyncSpreadsheet = async (overrideSheetId?: string, forceSheetsOnly = false) => {
    const currentDb = dbRef.current;

    if (!forceSheetsOnly && isSupabasePrimaryActive(currentDb.settings)) {
      await enqueueSheetOperation(() => syncFromSupabaseNow({ silent: false }));
      return;
    }

    const targetSheetId = (overrideSheetId || currentDb.settings.spreadsheetId || '').trim();
    const targetGasUrl = (currentDb.settings.gasUrl || '').trim();

    if (!targetSheetId && !targetGasUrl) {
      showToast('ยังไม่มีลิงก์ Google Sheets หรือ Web App URL กรุณากด "ตั้งค่าลิงก์ชีท" ก่อน', 'info');
      return;
    }

    try {
      const res = await enqueueSheetOperation(() =>
        executeSheetSyncNow({ reason: 'manual', overrideSheetId })
      );
      if (!res.accessible) {
        showToast(
          res.error
            ? `เชื่อมต่อ Google Sheets ไม่สำเร็จ: ${res.error}`
            : 'ไม่สามารถซิงค์แบบไม่ต้อง Sign in ได้ กรุณาวาง Web App URL (/exec) จาก Code.gs ใน "ตั้งค่าลิงก์ชีท" หรือเปิดสิทธิ์ชีทเป็น "ทุกคนที่มีลิงก์อ่านได้"',
          'error'
        );
        return;
      }
      if (res.via === 'supabase') {
        showToast(
          `ตรวจพบการเปิดใช้ Supabase เป็นฐานข้อมูลหลักแล้ว — สลับและซิงค์ข้อมูลล่าสุดจาก Supabase สำเร็จ! (${res.staffCount || 0} คน)`,
          'success'
        );
      } else if (res.via === 'gas') {
        if (res.adminSynced === false) {
          showToast(
            `ดึงข้อมูลสำเร็จ แต่เขียนทับ Google Sheet ในสิทธิ์ Admin ไม่สำเร็จ: ${res.error || 'กรุณาตรวจสอบ Code.gs'}`,
            'error'
          );
          return;
        }
        const syncDetail =
          (res.pushedCount || 0) > 0
            ? ` (บุคลากร ${res.staffCount || 0} คน, ส่งขึ้น ${res.pushedCount} รายการ)`
            : ` (บุคลากร ${res.staffCount || 0} คน)`;
        showToast(`ซิงค์ข้อมูลกับ Google Sheet สำเร็จ!${syncDetail}`, 'success');
      } else if (res.via === 'oauth') {
        showToast(
          `ซิงค์ Google Sheet สำเร็จ! (บุคลากร ${res.staffCount || 0} คน, ส่งขึ้น ${res.pushedCount || 0} / ดึงเข้า ${res.pulledWorkloads || 0} รายการ)`,
          'success'
        );
      } else {
        showToast(
          res.error
            ? `ดึงข้อมูลจากชีทได้แล้ว (${res.staffCount || 0} คน) แต่ส่งออกข้อมูลยังไม่ได้: ${res.error}`
            : `ดึงข้อมูลล่าสุดจาก Google Sheet สำเร็จ! (${res.staffCount || 0} คน — หากต้องการส่งข้อมูลกลับอัตโนมัติให้วาง Web App URL ใน "ตั้งค่าลิงก์ชีท")`,
          res.error ? 'info' : 'success'
        );
      }
    } catch (err: any) {
      console.error('Sync spreadsheet error:', err);
      showToast(`ซิงค์ข้อมูลไม่สำเร็จ: ${err?.message || err}`, 'error');
    }
  };

  // Automatic background upgrade of historical / linked workloads whenever stale rows are detected after sync
  useEffect(() => {
    if (staleWorkloadCount <= 0 || !staleWorkloadSignature || db.staff.length === 0) return;
    if (isSyncingSheet || isExportingToSheet || isRecalculatingWorkloads) return;
    const sbActive = isSupabasePrimaryActive(db.settings);
    const sheetId = (db.settings.spreadsheetId || '').trim();
    const gasUrl = (db.settings.gasUrl || '').trim();
    const syncKey = sbActive ? `sb|${db.settings.supabaseUrl || ''}` : `${sheetId}|${gasUrl}`;
    if (!sbActive && (sheetId || gasUrl) && lastSyncedKeyRef.current !== syncKey) return;
    if (sbActive && !lastSupabaseSyncKeyRef.current) return;
    const attemptKey = `${syncKey}::${staleWorkloadSignature}`;
    if (autoReconciledSigRef.current === attemptKey) return;
    autoReconciledSigRef.current = attemptKey;

    const timer = window.setTimeout(() => {
      void enqueueSheetOperation(async () => {
        const latestDb = dbRef.current;
        const recalc = applyLocalRecalculationToDb(latestDb);
        if (recalc.changedCount === 0) return;

        if (isSupabasePrimaryActive(latestDb.settings)) {
          const sbCfg = resolveSupabaseConfig(latestDb.settings);
          const pSubs =
            latestDb.settings.premiumSubClinics && latestDb.settings.premiumSubClinics.length > 0
              ? latestDb.settings.premiumSubClinics
              : [...DEFAULT_PREMIUM_SUB_CLINICS];
          const upRes = await upsertSupabaseWorkloadsById(sbCfg, recalc.updatedWorkloads, pSubs);
          if (upRes.ok) {
            dbRef.current = recalc.db;
            setDb(recalc.db);
            lastSyncEpochRef.current = Date.now();
            setLastSyncedAt(formatSyncTime());
            await broadcastSyncedSnapshot(recalc.db, 'supabase');
            if (isServerBackendAvailable()) {
              void propagateServerMutation('recalculateWorkloads', {});
            }
          }
          return;
        }

        const curGasUrl = (latestDb.settings.gasUrl || '').trim();
        const curSheetId = (latestDb.settings.spreadsheetId || '').trim();
        const pin = unlockedAdminPinRef.current;

        if (curGasUrl) {
          const gasRes = await recalculateWorkloadsViaAppsScript({
            gasUrl: curGasUrl,
            dates: recalc.affectedDates,
            db: recalc.db,
          });
          if (gasRes.ok && gasRes.syncedDb) {
            const finalized = applyLocalRecalculationToDb(gasRes.syncedDb);
            if (finalized.changedCount > 0) {
              if (isAdmin && pin) {
                const dirtyVer = markWorkloadsDirty();
                const tableRes = await pushAdminTableViaAppsScript({
                  gasUrl: curGasUrl,
                  adminPin: pin,
                  table: 'workloads',
                  db: finalized.db,
                  expectedDirtyVersion: dirtyVer,
                });
                if (!tableRes.ok) clearWorkloadsDirty(dirtyVer);
              } else if (curSheetId) {
                const token = await getPassiveGoogleToken();
                if (token) {
                  await updateSpecificWorkloadsViaOAuth({
                    accessToken: token,
                    spreadsheetId: curSheetId,
                    workloads: finalized.updatedWorkloads,
                  });
                }
              }
            }
            dbRef.current = finalized.db;
            setDb(finalized.db);
            lastSyncEpochRef.current = Date.now();
            setLastSyncedAt(formatSyncTime());
            await broadcastSyncedSnapshot(finalized.db, 'gas');
            if (isServerBackendAvailable()) {
              void propagateServerMutation('recalculateWorkloads', {});
            }
            return;
          }

          if (isAdmin && pin && (gasRes.unsupportedAction || recalc.changedCount > 0)) {
            const dirtyVer = markWorkloadsDirty();
            const tableRes = await pushAdminTableViaAppsScript({
              gasUrl: curGasUrl,
              adminPin: pin,
              table: 'workloads',
              db: recalc.db,
              expectedDirtyVersion: dirtyVer,
            });
            if (tableRes.ok) {
              dbRef.current = recalc.db;
              setDb(recalc.db);
              lastSyncEpochRef.current = Date.now();
              setLastSyncedAt(formatSyncTime());
              await broadcastSyncedSnapshot(recalc.db, 'gas');
              if (isServerBackendAvailable()) {
                void propagateServerMutation('recalculateWorkloads', {});
              }
              return;
            }
            clearWorkloadsDirty(dirtyVer);
          }
        }

        if (curSheetId) {
          const token = await getPassiveGoogleToken();
          if (token) {
            const oauthRes = await updateSpecificWorkloadsViaOAuth({
              accessToken: token,
              spreadsheetId: curSheetId,
              workloads: recalc.updatedWorkloads,
            });
            if (oauthRes.ok) {
              dbRef.current = recalc.db;
              setDb(recalc.db);
              await broadcastSyncedSnapshot(recalc.db, 'oauth');
              if (isServerBackendAvailable()) {
                void propagateServerMutation('recalculateWorkloads', {});
              }
              return;
            }
          }
        }

        dbRef.current = recalc.db;
        setDb(recalc.db);
        if (isServerBackendAvailable()) {
          void propagateServerMutation('recalculateWorkloads', {});
        }
      });
    }, 800);

    return () => window.clearTimeout(timer);
  }, [
    staleWorkloadCount,
    staleWorkloadSignature,
    db.staff.length,
    db.settings.storageProvider,
    db.settings.supabaseUrl,
    db.settings.spreadsheetId,
    db.settings.gasUrl,
    isAdmin,
    isSyncingSheet,
    isExportingToSheet,
    isRecalculatingWorkloads,
    enqueueSheetOperation,
    applyLocalRecalculationToDb,
    broadcastSyncedSnapshot,
    propagateServerMutation,
  ]);

  // Recalculate and upgrade workload staffing counts (all dates or targeted dates from Menu 4 verification)
  const handleRecalculateWorkloadsForDates = async (targetDates?: string[]) => {
    setIsRecalculatingWorkloads(true);
    try {
      await enqueueSheetOperation(async () => {
        const currentDb = dbRef.current;
        const targetGasUrl = (currentDb.settings.gasUrl || '').trim();
        const targetSheetId = (currentDb.settings.spreadsheetId || '').trim();
        const pin = unlockedAdminPinRef.current;
        const cleanDates =
          Array.isArray(targetDates) && targetDates.length > 0
            ? Array.from(new Set(targetDates.map((d) => normalizeWorkloadDateStr(d)).filter(Boolean)))
            : undefined;

        const recalc = applyLocalRecalculationToDb(currentDb, cleanDates);

        if (isSupabasePrimaryActive(currentDb.settings)) {
          const sbCfg = resolveSupabaseConfig(currentDb.settings);
          const pSubs =
            currentDb.settings.premiumSubClinics && currentDb.settings.premiumSubClinics.length > 0
              ? currentDb.settings.premiumSubClinics
              : [...DEFAULT_PREMIUM_SUB_CLINICS];
          if (recalc.changedCount > 0) {
            const upRes = await upsertSupabaseWorkloadsById(sbCfg, recalc.updatedWorkloads, pSubs);
            if (!upRes.ok) {
              showToast(`ปรับปรุงยอดใน Supabase ไม่สำเร็จ: ${upRes.error || ''}`, 'error');
              return;
            }
            dbRef.current = recalc.db;
            setDb(recalc.db);
            lastSyncEpochRef.current = Date.now();
            setLastSyncedAt(formatSyncTime());
            await broadcastSyncedSnapshot(recalc.db, 'supabase');
            if (isServerBackendAvailable()) {
              void propagateServerMutation('recalculateWorkloads', {
                ...(cleanDates ? { dates: cleanDates } : {}),
              });
            }
            showToast(
              `ปรับปรุงยอดเจ้าหน้าที่ในฐานข้อมูล Supabase เรียบร้อย ${recalc.changedCount} รายการ`,
              'success'
            );
          } else {
            showToast('ยอดเจ้าหน้าที่ในภาระงานทั้งหมดตรงกับข้อมูลการลา/อบรม/OT และทะเบียนบุคลากรล่าสุดแล้ว', 'success');
          }
          return;
        }

        if (targetGasUrl) {
          const gasRes = await recalculateWorkloadsViaAppsScript({
            gasUrl: targetGasUrl,
            dates: cleanDates,
            db: recalc.db,
          });
          if (gasRes.ok && gasRes.syncedDb) {
            const finalized = applyLocalRecalculationToDb(gasRes.syncedDb, cleanDates);
            let syncedToSheet = finalized.changedCount === 0;
            if (!syncedToSheet) {
              if (isAdmin && pin) {
                const dirtyVer = markWorkloadsDirty();
                const tableRes = await pushAdminTableViaAppsScript({
                  gasUrl: targetGasUrl,
                  adminPin: pin,
                  table: 'workloads',
                  db: finalized.db,
                  expectedDirtyVersion: dirtyVer,
                });
                if (tableRes.ok) {
                  syncedToSheet = true;
                } else {
                  clearWorkloadsDirty(dirtyVer);
                }
              } else if (targetSheetId) {
                const token = await getPassiveGoogleToken();
                if (token) {
                  const oauthRes = await updateSpecificWorkloadsViaOAuth({
                    accessToken: token,
                    spreadsheetId: targetSheetId,
                    workloads: finalized.updatedWorkloads,
                  });
                  if (oauthRes.ok) syncedToSheet = true;
                }
              }
            }
            dbRef.current = finalized.db;
            setDb(finalized.db);
            lastSyncEpochRef.current = Date.now();
            setLastSyncedAt(formatSyncTime());
            await broadcastSyncedSnapshot(finalized.db, 'gas');
            if (isServerBackendAvailable()) {
              void propagateServerMutation('recalculateWorkloads', {
                ...(cleanDates ? { dates: cleanDates } : {}),
              });
            }
            const count = Math.max(gasRes.recalculatedCount, recalc.changedCount);
            if (!syncedToSheet) {
              showToast(
                `ปรับปรุงยอดในหน้าเว็บเรียบร้อย ${count} รายการ (หมายเหตุ: กรุณาอัปเดต Code.gs เวอร์ชันล่าสุดและกด Deploy New version เพื่อให้ Google Sheets คำนวณ 0.5 ตรงกัน)`,
                'info'
              );
            } else {
              showToast(
                count > 0
                  ? `ปรับปรุงยอดเจ้าหน้าที่ในภาระงานเรียบร้อย ${count} รายการ (${gasRes.recalculatedDates.length || recalc.affectedDates.length} วัน)`
                  : 'ยอดเจ้าหน้าที่ในภาระงานทั้งหมดตรงกับข้อมูลการลา/อบรม/OT และทะเบียนบุคลากรล่าสุดแล้ว',
                'success'
              );
            }
            return;
          }

          if (gasRes.unsupportedAction && isAdmin && pin && recalc.changedCount > 0) {
            const dirtyVer = markWorkloadsDirty();
            const tableRes = await pushAdminTableViaAppsScript({
              gasUrl: targetGasUrl,
              adminPin: pin,
              table: 'workloads',
              db: recalc.db,
              expectedDirtyVersion: dirtyVer,
            });
            if (tableRes.ok) {
              dbRef.current = recalc.db;
              setDb(recalc.db);
              lastSyncEpochRef.current = Date.now();
              setLastSyncedAt(formatSyncTime());
              await broadcastSyncedSnapshot(recalc.db, 'gas');
              if (isServerBackendAvailable()) {
                void propagateServerMutation('recalculateWorkloads', {
                  ...(cleanDates ? { dates: cleanDates } : {}),
                });
              }
              showToast(
                `ปรับปรุงและอัปเดตยอดเจ้าหน้าที่ใน Google Sheets เรียบร้อย ${recalc.changedCount} รายการ`,
                'success'
              );
              return;
            }
            clearWorkloadsDirty(dirtyVer);
          }

          if (targetSheetId) {
            const token = await getAccessToken();
            if (token && recalc.changedCount > 0) {
              const oauthRes = await updateSpecificWorkloadsViaOAuth({
                accessToken: token,
                spreadsheetId: targetSheetId,
                workloads: recalc.updatedWorkloads,
              });
              if (oauthRes.ok) {
                dbRef.current = recalc.db;
                setDb(recalc.db);
                lastSyncEpochRef.current = Date.now();
                setLastSyncedAt(formatSyncTime());
                await broadcastSyncedSnapshot(recalc.db, 'oauth');
                if (isServerBackendAvailable()) {
                  void propagateServerMutation('recalculateWorkloads', {
                    ...(cleanDates ? { dates: cleanDates } : {}),
                  });
                }
                showToast(
                  `ปรับปรุงยอดเจ้าหน้าที่ใน Google Sheets (ผ่าน OAuth) เรียบร้อย ${Math.max(oauthRes.updatedCount, recalc.changedCount)} รายการ`,
                  'success'
                );
                return;
              }
            }
          }

          if (recalc.changedCount > 0) {
            dbRef.current = recalc.db;
            setDb(recalc.db);
            if (isServerBackendAvailable()) {
              void propagateServerMutation('recalculateWorkloads', {
                ...(cleanDates ? { dates: cleanDates } : {}),
              });
            }
          }
          showToast(
            gasRes.error ||
              'ปรับปรุงยอดเจ้าหน้าที่บน Google Sheets ไม่สำเร็จ (กรุณาอัปเดต Code.gs เวอร์ชันล่าสุดแล้ว Deploy New version)',
            'error'
          );
          return;
        }

        if (targetSheetId) {
          const token = await getAccessToken();
          if (!token) {
            showToast(
              'กรุณาตั้งค่า Web App URL (/exec) หรือเข้าสู่ระบบ Google เพื่อปรับปรุงข้อมูลบนชีท',
              'error'
            );
            return;
          }
          if (recalc.changedCount > 0) {
            const oauthRes = await updateSpecificWorkloadsViaOAuth({
              accessToken: token,
              spreadsheetId: targetSheetId,
              workloads: recalc.updatedWorkloads,
            });
            if (!oauthRes.ok) {
              showToast(
                `ปรับปรุงยอดเจ้าหน้าที่ใน Google Sheets ไม่สำเร็จ: ${oauthRes.error || 'OAuth error'}`,
                'error'
              );
              return;
            }
          }
          dbRef.current = recalc.db;
          setDb(recalc.db);
          await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
          if (isServerBackendAvailable()) {
            void propagateServerMutation('recalculateWorkloads', {
              ...(cleanDates ? { dates: cleanDates } : {}),
            });
          }
          showToast(
            recalc.changedCount > 0
              ? `ปรับปรุงยอดเจ้าหน้าที่ในภาระงานเรียบร้อย ${recalc.changedCount} รายการ`
              : 'ยอดเจ้าหน้าที่ในภาระงานทั้งหมดตรงกับข้อมูลล่าสุดแล้ว',
            'success'
          );
          return;
        }

        if (recalc.changedCount > 0) {
          dbRef.current = recalc.db;
          setDb(recalc.db);
        }
        if (isServerBackendAvailable()) {
          void propagateServerMutation('recalculateWorkloads', {
            ...(cleanDates ? { dates: cleanDates } : {}),
          });
        }
        showToast(
          recalc.changedCount > 0
            ? `ปรับปรุงยอดเจ้าหน้าที่ในภาระงานเรียบร้อย ${recalc.changedCount} รายการ`
            : 'ยอดเจ้าหน้าที่ในภาระงานทั้งหมดตรงกับข้อมูลล่าสุดแล้ว',
          'success'
        );
      });
    } finally {
      setIsRecalculatingWorkloads(false);
    }
  };

  // Manual Admin / Maintenance action: Recalculate and upgrade all historical workload staffing counts
  const handleRecalculateAllWorkloads = async () => {
    await handleRecalculateWorkloadsForDates(undefined);
  };

  // Test live Google Sheet & Apps Script Web App reachability
  const handleTestSheetConnection = async (overrideSheetUrlOrId?: string, overrideGasUrl?: string): Promise<SheetConnectionStatus> => {
    const rawSheet = (overrideSheetUrlOrId !== undefined ? overrideSheetUrlOrId : dbRef.current.settings.spreadsheetId || '').trim();
    const idMatch = rawSheet.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    const spreadsheetId = idMatch ? idMatch[1] : rawSheet;
    const gasUrl = (overrideGasUrl !== undefined ? overrideGasUrl : dbRef.current.settings.gasUrl || '').trim();

    const status = await enqueueSheetOperation(() => testGoogleSheetConnection({ spreadsheetId, gasUrl }));
    setSheetConnectionStatus(status);

    if (status.discoveredGasUrl && status.discoveredGasUrl !== (dbRef.current.settings.gasUrl || '').trim() && status.gasOk) {
      const nextSettings: SystemSettings = {
        ...dbRef.current.settings,
        spreadsheetId: spreadsheetId || dbRef.current.settings.spreadsheetId,
        gasUrl: status.discoveredGasUrl,
        isUnlinked: false,
      };
      const nextDb = { ...dbRef.current, settings: nextSettings };
      dbRef.current = nextDb;
      setDb(nextDb);
      void propagateServerMutation('saveSettings', { settings: nextSettings });
    }

    if (status.ok && status.gasOk) {
      showToast(
        `เชื่อมต่อ Google Sheet & Web App สำเร็จ! (ชีทมีบุคลากร ${status.rowCounts?.staff ?? 0} คน, ภาระงาน ${status.rowCounts?.workloads ?? 0} แถว)`,
        'success'
      );
    } else if (status.ok) {
      showToast(
        status.gasError
          ? `อ่านชีทได้ แต่ Web App URL (/exec) ยังเขียนข้อมูลไม่ได้: ${status.gasError}`
          : 'อ่านข้อมูลจาก Google Sheet ได้แล้ว (กรุณาวาง Web App URL /exec เพื่อส่งออกข้อมูล)',
        'info'
      );
    } else {
      showToast(`เชื่อมต่อ Google Sheet ไม่สำเร็จ: ${status.error || 'กรุณาตรวจสอบลิงก์ชีทและ Web App URL'}`, 'error');
    }
    return status;
  };

  // Full export of ALL local records (workloads, leaves, OT, staff, settings) to Google Sheet
  // When Supabase is primary, strictly runs as a 1-way Backup Export from live Supabase data without pulling stale Sheet rows back.
  const handleExportAllToGoogleSheet = async (overrideGasUrl?: string, overrideSheetId?: string) => {
    const currentDb = dbRef.current;
    const sbPrimary = isSupabasePrimaryActive(currentDb.settings);
    const targetSheetId = (overrideSheetId || currentDb.settings.spreadsheetId || '').trim();
    let targetGasUrl = (overrideGasUrl !== undefined ? overrideGasUrl : currentDb.settings.gasUrl || '').trim();

    setIsExportingToSheet(true);
    try {
      await enqueueSheetOperation(async () => {
        // Discover Web App URL from linked Google Sheet Settings if needed
        if (!targetGasUrl && targetSheetId) {
          const probe = await testGoogleSheetConnection({ spreadsheetId: targetSheetId, gasUrl: '' });
          if (probe.discoveredGasUrl) {
            targetGasUrl = probe.discoveredGasUrl;
          }
        }

        let authoritativeBaseDb = dbRef.current;
        if (sbPrimary) {
          const sbCfg = resolveSupabaseConfig(authoritativeBaseDb.settings);
          const freshSb = await fetchAllFromSupabase(sbCfg, authoritativeBaseDb.settings);
          if (freshSb.ok && freshSb.db) {
            authoritativeBaseDb = {
              ...freshSb.db,
              settings: {
                ...freshSb.db.settings,
                storageProvider: 'supabase',
                supabaseUrl: sbCfg.url,
                supabaseAnonKey: sbCfg.anonKey,
                spreadsheetId: authoritativeBaseDb.settings.spreadsheetId || freshSb.db.settings.spreadsheetId,
                spreadsheetUrl: authoritativeBaseDb.settings.spreadsheetUrl || freshSb.db.settings.spreadsheetUrl,
                gasUrl: authoritativeBaseDb.settings.gasUrl || freshSb.db.settings.gasUrl,
              },
            };
          }
        }

        const preExportRecalc = applyLocalRecalculationToDb(authoritativeBaseDb);
        const exportSourceDb = preExportRecalc.db;

        if (targetGasUrl) {
          const res = await exportAllToGoogleSheetViaAppsScript({
            gasUrl: targetGasUrl,
            adminPin: isAdminUnlockedRef.current ? unlockedAdminPinRef.current : undefined,
            db: exportSourceDb,
            backupFromPrimaryOnly: sbPrimary,
          });
          if (res.ok) {
            const preserveSupabaseMeta =
              sbPrimary || exportSourceDb.settings.storageProvider === 'supabase'
                ? {
                    storageProvider: 'supabase' as const,
                    supabaseUrl: exportSourceDb.settings.supabaseUrl,
                    supabaseAnonKey: exportSourceDb.settings.supabaseAnonKey,
                    supabaseLastSyncedAt: exportSourceDb.settings.supabaseLastSyncedAt,
                  }
                : {};
            const baseResultDb = sbPrimary ? exportSourceDb : res.mergedDb;
            const finalMergedDb: AppDatabase = {
              ...baseResultDb,
              settings: {
                ...baseResultDb.settings,
                spreadsheetId: baseResultDb.settings.spreadsheetId || targetSheetId || undefined,
                gasUrl: targetGasUrl,
                ...preserveSupabaseMeta,
              },
            };
            dbRef.current = finalMergedDb;
            setDb(finalMergedDb);
            lastSyncEpochRef.current = Date.now();
            if (!sbPrimary) {
              lastSyncedKeyRef.current = `${finalMergedDb.settings.spreadsheetId || targetSheetId}|${targetGasUrl}`;
            }
            setLastSyncedAt(formatSyncTime());
            setSheetConnectionStatus({
              checked: true,
              ok: true,
              via: 'gas',
              sheetOk: true,
              gasOk: true,
              gasStatus: 200,
              discoveredGasUrl: targetGasUrl,
              rowCounts: {
                staff: finalMergedDb.staff.length,
                workloads: finalMergedDb.workloads.length,
                leaves: finalMergedDb.leaves.length,
                ot: finalMergedDb.ot.length,
              },
            });
            await broadcastSyncedSnapshot(finalMergedDb, sbPrimary ? 'supabase' : 'gas');
            const exportedTotal = res.exportedWorkloads + res.exportedLeaves + res.exportedOt;
            showToast(
              sbPrimary
                ? `สำรองข้อมูลจาก Supabase ลง Google Sheet (Backup Only) สำเร็จ! (บุคลากร ${res.staffCount} คน, ภาระงาน ${finalMergedDb.workloads.length} รายการ)`
                : exportedTotal > 0
                ? `ส่งออกสำรองข้อมูลขึ้น Google Sheet สำเร็จ! (ภาระงาน +${res.exportedWorkloads}, วันลา +${res.exportedLeaves}, OT +${res.exportedOt}, บุคลากร ${res.staffCount} คน)`
                : `ซิงค์และส่งออกสำรองข้อมูลทั้งหมดไปยัง Google Sheet เรียบร้อยแล้ว! (บุคลากร ${res.staffCount} คน)`,
              'success'
            );
            return;
          }

          // Fallback to OAuth if logged in
          const token = await getPassiveGoogleToken();
          if (token && targetSheetId) {
            const oauthRes = await syncAllWithGoogleSheet(token, targetSheetId, exportSourceDb, {
              backupFromPrimaryOnly: sbPrimary,
            });
            const preserveSupabaseMeta =
              sbPrimary || exportSourceDb.settings.storageProvider === 'supabase'
                ? {
                    storageProvider: 'supabase' as const,
                    supabaseUrl: exportSourceDb.settings.supabaseUrl,
                    supabaseAnonKey: exportSourceDb.settings.supabaseAnonKey,
                    supabaseLastSyncedAt: exportSourceDb.settings.supabaseLastSyncedAt,
                  }
                : {};
            const baseOAuthDb = sbPrimary ? exportSourceDb : oauthRes.mergedDb;
            const finalOAuthDb: AppDatabase = {
              ...baseOAuthDb,
              settings: {
                ...baseOAuthDb.settings,
                ...preserveSupabaseMeta,
              },
            };
            dbRef.current = finalOAuthDb;
            setDb(finalOAuthDb);
            lastSyncEpochRef.current = Date.now();
            setLastSyncedAt(formatSyncTime());
            await broadcastSyncedSnapshot(finalOAuthDb, sbPrimary ? 'supabase' : 'oauth');
            setSheetConnectionStatus({
              checked: true,
              ok: true,
              via: 'oauth',
              sheetOk: true,
              gasOk: false,
              gasError: res.error,
            });
            showToast(
              `ส่งออกสำรองข้อมูลขึ้น Google Sheet ผ่านบัญชี Google สำเร็จ! (ส่งขึ้น ${oauthRes.pushedWorkloads} รายการ)`,
              'success'
            );
            return;
          }

          setSheetConnectionStatus({
            checked: true,
            ok: false,
            gasOk: false,
            gasStatus: res.httpStatus,
            gasError: res.error,
            error: res.error,
          });
          showToast(`ส่งออกข้อมูลไปยัง Google Sheet ไม่สำเร็จ: ${res.error || 'กรุณาตรวจสอบ Web App URL (/exec)'}`, 'error');
          return;
        }

        if (targetSheetId) {
          const token = await getPassiveGoogleToken();
          if (token) {
            const oauthRes = await syncAllWithGoogleSheet(token, targetSheetId, exportSourceDb, {
              backupFromPrimaryOnly: sbPrimary,
            });
            const preserveSupabaseMeta =
              sbPrimary || exportSourceDb.settings.storageProvider === 'supabase'
                ? {
                    storageProvider: 'supabase' as const,
                    supabaseUrl: exportSourceDb.settings.supabaseUrl,
                    supabaseAnonKey: exportSourceDb.settings.supabaseAnonKey,
                    supabaseLastSyncedAt: exportSourceDb.settings.supabaseLastSyncedAt,
                  }
                : {};
            const baseOAuthDb = sbPrimary ? exportSourceDb : oauthRes.mergedDb;
            const finalOAuthDb: AppDatabase = {
              ...baseOAuthDb,
              settings: {
                ...baseOAuthDb.settings,
                ...preserveSupabaseMeta,
              },
            };
            dbRef.current = finalOAuthDb;
            setDb(finalOAuthDb);
            lastSyncEpochRef.current = Date.now();
            setLastSyncedAt(formatSyncTime());
            await broadcastSyncedSnapshot(finalOAuthDb, sbPrimary ? 'supabase' : 'oauth');
            setSheetConnectionStatus({ checked: true, ok: true, via: 'oauth', sheetOk: true });
            showToast(
              `ส่งออกข้อมูลขึ้น Google Sheet สำเร็จ! (ส่งขึ้น ${oauthRes.pushedWorkloads} รายการ)`,
              'success'
            );
            return;
          }
          const pubProbe = await testGoogleSheetConnection({ spreadsheetId: targetSheetId, gasUrl: '' });
          setSheetConnectionStatus(pubProbe);
          showToast(
            pubProbe.ok
              ? 'ยังไม่ได้วาง Apps Script Web App URL (/exec) จึงอ่านได้เฉพาะข้อมูล — กรุณาคัดลอก Code.gs ไป Deploy เป็น Web App แล้วนำลิงก์ /exec มาวางเพื่อส่งออกข้อมูล'
              : `ไม่พบ Google Sheet หรือยังไม่ได้เปิดสิทธิ์: ${pubProbe.error || ''}`,
            'error'
          );
          return;
        }

        showToast('กรุณาวางลิงก์ Google Sheets และ Apps Script Web App URL (/exec) ก่อนส่งออกข้อมูล', 'error');
      });
    } finally {
      setIsExportingToSheet(false);
    }
  };

  // Save Sheet URL/ID + GAS Web App URL and immediately verify & export/sync
  const handleSaveSheetLinkConfig = async (rawSheetInput: string, rawGasInput: string) => {
    if (!isAdmin) {
      showToast('สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin PIN) เท่านั้น', 'error');
      return;
    }
    const raw = rawSheetInput.trim();
    const trimmedGas = rawGasInput.trim();
    const baseDb = dbRef.current;

    if (!raw && !trimmedGas) {
      const unlinkedSettings: SystemSettings = {
        ...baseDb.settings,
        spreadsheetId: undefined,
        spreadsheetUrl: undefined,
        gasUrl: undefined,
        isUnlinked: true,
      };
      const dirtyVer = markSettingsDirty();
      mutationSeqRef.current += 1;
      const nextDb = { ...baseDb, settings: unlinkedSettings };
      dbRef.current = nextDb;
      setDb(nextDb);
      setSheetConnectionStatus({ checked: false, ok: false });
      void propagateServerMutation('saveSettings', { settings: unlinkedSettings });
      clearSettingsDirty(dirtyVer);
      showToast('ยกเลิกการเชื่อมโยง Google Sheet แล้ว', 'info');
      return;
    }

    const idMatch = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    const extractedId = raw ? (idMatch ? idMatch[1] : raw) : undefined;
    const normalizedUrl = raw
      ? raw.startsWith('http')
        ? raw
        : `https://docs.google.com/spreadsheets/d/${extractedId}/edit`
      : undefined;

    const updatedSettings: SystemSettings = {
      ...baseDb.settings,
      spreadsheetId: extractedId,
      spreadsheetUrl: normalizedUrl,
      gasUrl: trimmedGas || '',
      isUnlinked: false,
    };

    const dirtyVer = markSettingsDirty();
    mutationSeqRef.current += 1;
    const nextDb = { ...baseDb, settings: updatedSettings };
    dbRef.current = nextDb;
    setDb(nextDb);
    void propagateServerMutation('saveSettings', { settings: updatedSettings });

    if (trimmedGas) {
      await handleExportAllToGoogleSheet(trimmedGas, extractedId);
      clearSettingsDirty(dirtyVer);
    } else if (extractedId) {
      const status = await handleTestSheetConnection(extractedId, '');
      if (status.ok) {
        await handleSyncSpreadsheet(extractedId);
      }
      clearSettingsDirty(dirtyVer);
    }
  };

  // Setup Google Spreadsheet (never forces Google Sign-In popup)
  const handleSetupSpreadsheet = async () => {
    if (db.settings.spreadsheetId || db.settings.gasUrl) {
      await handleSyncSpreadsheet(db.settings.spreadsheetId);
      return;
    }

    const token = await getPassiveGoogleToken();
    if (!token) {
      showToast('กรุณากด "ตั้งค่าลิงก์ชีท" เพื่อวางลิงก์ Google Sheets และ Web App URL (/exec) จาก Code.gs (ไม่ต้อง Sign in Google)', 'info');
      return;
    }

    setIsSettingUpSheet(true);
    try {
      const { spreadsheetId, spreadsheetUrl } = await createGoogleSpreadsheet(
        token,
        db.staff,
        db.settings
      );

      const updatedSettings: SystemSettings = {
        ...dbRef.current.settings,
        spreadsheetId,
        spreadsheetUrl,
      };
      const nextLinkedDb = { ...dbRef.current, settings: updatedSettings };
      dbRef.current = nextLinkedDb;
      setDb(nextLinkedDb);
      void propagateServerMutation('saveSettings', { settings: updatedSettings });

      showToast('สร้างฐานข้อมูล Google Sheets เรียบร้อยแล้ว!', 'success');
    } catch (err: any) {
      console.error('Setup spreadsheet error:', err);
      showToast(`เกิดข้อผิดพลาดในการสร้างชีท: ${err.message || err}`, 'error');
    } finally {
      setIsSettingUpSheet(false);
    }
  };

  // Copy shareable OPD link (auto-grants read access if signed in + includes ?sbUrl=&sbKey= or ?sheetId=&gasUrl=)
  const handleCopyShareLink = async () => {
    const targetSheetId = (db.settings.spreadsheetId || '').trim();
    const targetGasUrl = (db.settings.gasUrl || '').trim();
    const sbActive = isSupabasePrimaryActive(db.settings);
    const sbCfg = resolveSupabaseConfig(db.settings);

    if (!sbActive && targetSheetId) {
      const token = await getAccessToken();
      if (token) {
        await ensureSheetAnyoneReaderPermission(token, targetSheetId);
      }
    }

    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    const qp = new URLSearchParams();
    if (sbCfg.url && sbCfg.anonKey) {
      qp.set('sbUrl', sbCfg.url);
      qp.set('sbKey', sbCfg.anonKey);
      if (sbActive) qp.set('provider', 'supabase');
    }
    if (targetSheetId) qp.set('sheetId', targetSheetId);
    if (targetGasUrl) qp.set('gasUrl', targetGasUrl);
    const qs = qp.toString();
    const shareUrl = qs ? `${baseUrl}?${qs}` : baseUrl;

    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(
        sbActive
          ? 'คัดลอกลิงก์พร้อมเชื่อม Supabase สำหรับส่งให้บุคลากร OPD แล้ว!'
          : targetSheetId
          ? 'คัดลอกลิงก์พร้อมเชื่อม Google Sheet สำหรับส่งให้บุคลากร OPD แล้ว!'
          : 'คัดลอกลิงก์หน้าเว็บสำหรับแชร์ให้บุคลากร OPD แล้ว!',
        'success'
      );
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = shareUrl;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      showToast('คัดลอกลิงก์สำหรับแชร์ให้บุคลากร OPD เรียบร้อยแล้ว!', 'success');
    }
  };

  // Test Supabase connection & inspect all 6 tables
  const handleTestSupabaseConnection = async (
    overrideUrl?: string,
    overrideAnonKey?: string
  ): Promise<SupabaseConnectionStatus> => {
    const currentSettings = dbRef.current.settings;
    const cfg = resolveSupabaseConfig(
      currentSettings,
      overrideUrl !== undefined || overrideAnonKey !== undefined
        ? {
            url: overrideUrl ?? currentSettings.supabaseUrl ?? '',
            anonKey: overrideAnonKey ?? currentSettings.supabaseAnonKey ?? '',
          }
        : undefined
    );
    const status = await testSupabaseConnection(cfg, currentSettings);
    setSupabaseConnectionStatus(status);
    if (status.ok) {
      showToast(
        `เชื่อมต่อ Supabase สำเร็จ! (บุคลากร ${status.rowCounts.staff_master} คน, ภาระงาน ${status.rowCounts.daily_workloads} รายการ)`,
        'success'
      );
    } else if (status.configured) {
      showToast(status.error || 'เชื่อมต่อ Supabase ไม่สำเร็จ', 'error');
    }
    return status;
  };

  // Propagate storageProvider & public Supabase pointers to legacy Google Sheet Settings + server
  // so other PCs & Chrome-installed apps automatically migrate over on next boot/sync.
  const propagateStoragePointersToLegacySheetAndServer = async (
    nextSettings: SystemSettings
  ): Promise<{ sheetSynced: boolean; sheetError?: string }> => {
    if (isServerBackendAvailable()) {
      void propagateServerMutation('saveSettings', { settings: nextSettings });
    }
    const gasUrl = (
      nextSettings.gasUrl ||
      (!nextSettings.isUnlinked ? DEFAULT_GAS_URL : '') ||
      ''
    ).trim();
    const sheetId = (
      nextSettings.spreadsheetId ||
      (!nextSettings.isUnlinked ? DEFAULT_SPREADSHEET_ID : '') ||
      ''
    ).trim();
    const pin = unlockedAdminPinRef.current;
    let lastErr: string | undefined;
    if (gasUrl && pin) {
      const res = await pushStoragePointersViaAppsScript({
        gasUrl,
        adminPin: pin,
        settings: nextSettings,
      });
      if (res.ok) return { sheetSynced: true };
      lastErr = res.error;
    }
    if (sheetId) {
      const token = await getPassiveGoogleToken();
      if (token) {
        const oauthRes = await pushStoragePointersViaOAuth({
          accessToken: token,
          spreadsheetId: sheetId,
          settings: nextSettings,
        });
        if (oauthRes.ok) return { sheetSynced: true };
        lastErr = oauthRes.error || lastErr;
      }
    }
    return { sheetSynced: false, sheetError: lastErr };
  };

  // Save Supabase URL / Anon Key (and automatically activate + propagate across devices when tables are ready)
  const handleSaveSupabaseConfig = async (
    url: string,
    anonKey: string,
    activatePrimary?: boolean
  ): Promise<SupabaseConnectionStatus> => {
    if (!isAdmin) {
      showToast('สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin PIN) เท่านั้น', 'error');
      return supabaseConnectionStatus;
    }
    const cleanUrl = url.trim().replace(/\/+$/, '');
    const cleanKey = anonKey.trim();
    saveLocalSupabaseConfig({ url: cleanUrl, anonKey: cleanKey });

    const baseDb = dbRef.current;
    const status = await testSupabaseConnection({ url: cleanUrl, anonKey: cleanKey }, baseDb.settings);
    setSupabaseConnectionStatus(status);

    let nextProvider: 'sheets' | 'supabase' | undefined;
    if (activatePrimary === false) {
      nextProvider = 'sheets';
      setExplicitSheetsOverrideFlag(true);
    } else if (status.ok && (activatePrimary === true || !isExplicitSheetsOverrideActive())) {
      nextProvider = 'supabase';
      setExplicitSheetsOverrideFlag(false);
    } else if (baseDb.settings.storageProvider === 'supabase' && status.ok) {
      nextProvider = 'supabase';
      setExplicitSheetsOverrideFlag(false);
    } else if (baseDb.settings.storageProvider) {
      nextProvider = baseDb.settings.storageProvider;
    }

    const syncedTimeLabel = nextProvider === 'supabase' ? formatSyncTime() : baseDb.settings.supabaseLastSyncedAt;
    const nextSettings: SystemSettings = {
      ...baseDb.settings,
      supabaseUrl: cleanUrl || undefined,
      supabaseAnonKey: cleanKey || undefined,
      ...(nextProvider ? { storageProvider: nextProvider } : {}),
      ...(syncedTimeLabel ? { supabaseLastSyncedAt: syncedTimeLabel } : {}),
    };
    let finalSettings = nextSettings;
    let nextDb: AppDatabase = { ...baseDb, settings: nextSettings };

    if (status.ok && nextProvider === 'supabase') {
      await saveSupabaseSettings({ url: cleanUrl, anonKey: cleanKey }, nextSettings);
      const synced = await fetchAllFromSupabase({ url: cleanUrl, anonKey: cleanKey }, nextSettings);
      if (synced.ok && synced.db) {
        finalSettings = {
          ...synced.db.settings,
          ...nextSettings,
          storageProvider: 'supabase',
          supabaseUrl: cleanUrl,
          supabaseAnonKey: cleanKey,
          supabaseLastSyncedAt: syncedTimeLabel || formatSyncTime(),
        };
        nextDb = {
          ...synced.db,
          settings: finalSettings,
        };
        lastSyncEpochRef.current = Date.now();
        lastSupabaseSyncKeyRef.current = `${cleanUrl}|${cleanKey}`;
        setLastSyncedAt(finalSettings.supabaseLastSyncedAt || formatSyncTime());
      }
    }

    dbRef.current = nextDb;
    setDb(nextDb);

    const pointerRes = await propagateStoragePointersToLegacySheetAndServer(finalSettings);

    if (status.ok) {
      if (nextProvider === 'supabase') {
        showToast(
          pointerRes.sheetSynced
            ? 'บันทึกและเปิดใช้ Supabase ทุกเครื่องเรียบร้อยแล้ว — เครื่องอื่นและแอปที่ติดตั้งผ่าน Chrome จะสลับใช้ Supabase อัตโนมัติ'
            : pointerRes.sheetError
            ? `เปิดใช้ Supabase แล้ว แต่ส่งต่อตัวชี้ลง Google Sheet ไม่สำเร็จ (${pointerRes.sheetError})`
            : 'บันทึกและเปิดใช้ Supabase เป็นฐานข้อมูลหลักแล้ว',
          'success'
        );
      } else {
        showToast('บันทึกการตั้งค่า Supabase สำเร็จและเชื่อมต่อได้ปกติ', 'success');
      }
    } else {
      showToast(
        `บันทึกค่าการเชื่อมต่อแล้ว แต่ตรวจสอบตารางยังไม่ผ่าน: ${status.error || 'กรุณาตรวจสอบ URL/Key และ SQL'}`,
        'info'
      );
    }
    return status;
  };

  // Switch active storage provider between Supabase (PostgreSQL) and Google Sheets
  const handleSwitchStorageProvider = async (provider: 'sheets' | 'supabase') => {
    if (!isAdmin) {
      showToast('สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin PIN) เท่านั้น', 'error');
      return;
    }
    const baseDb = dbRef.current;
    if (provider === 'supabase') {
      const cfg = resolveSupabaseConfig(baseDb.settings);
      if (!isSupabaseConfigured(baseDb.settings, cfg)) {
        showToast('กรุณากรอก Supabase Project URL และ Anon Key ก่อนสลับโหมด', 'error');
        return;
      }
      const status = await testSupabaseConnection(cfg, baseDb.settings);
      setSupabaseConnectionStatus(status);
      if (!status.ok) {
        showToast(status.error || 'กรุณาสร้างตารางใน Supabase ให้ครบ 6 ตารางก่อนสลับโหมด', 'error');
        return;
      }
      setExplicitSheetsOverrideFlag(false);
      saveLocalSupabaseConfig(cfg);
      const nextSettings: SystemSettings = {
        ...baseDb.settings,
        storageProvider: 'supabase',
        supabaseUrl: cfg.url,
        supabaseAnonKey: cfg.anonKey,
        supabaseLastSyncedAt: formatSyncTime(),
      };
      await saveSupabaseSettings(cfg, nextSettings);
      const synced = await fetchAllFromSupabase(cfg, nextSettings);
      if (synced.ok && synced.db) {
        const finalDb: AppDatabase = {
          ...synced.db,
          settings: {
            ...synced.db.settings,
            ...nextSettings,
          },
        };
        dbRef.current = finalDb;
        setDb(finalDb);
        lastSyncEpochRef.current = Date.now();
        lastSupabaseSyncKeyRef.current = `${cfg.url}|${cfg.anonKey}`;
        setLastSyncedAt(formatSyncTime());
        await broadcastSyncedSnapshot(finalDb, 'supabase');
        await propagateStoragePointersToLegacySheetAndServer(finalDb.settings);
      } else {
        const nextDb = { ...baseDb, settings: nextSettings };
        dbRef.current = nextDb;
        setDb(nextDb);
        await propagateStoragePointersToLegacySheetAndServer(nextSettings);
      }
      showToast('สลับฐานข้อมูลหลักเป็น Supabase (PostgreSQL) และอัปเดตตัวชี้ให้เครื่องอื่นเรียบร้อยแล้ว', 'success');
      return;
    }

    setExplicitSheetsOverrideFlag(true);
    const nextSettings: SystemSettings = {
      ...baseDb.settings,
      storageProvider: 'sheets',
    };
    const nextDb = { ...baseDb, settings: nextSettings };
    dbRef.current = nextDb;
    setDb(nextDb);
    setSupabaseQuotaRestricted(null);
    lastSupabaseSyncKeyRef.current = '';
    lastSyncedKeyRef.current = '';
    // Best-effort: also mark storageProvider='sheets' in Supabase if still reachable so online clients switch via Realtime
    const sbCfgForSwitch = resolveSupabaseConfig(baseDb.settings);
    if (sbCfgForSwitch.url && sbCfgForSwitch.anonKey) {
      void saveSupabaseSettings(sbCfgForSwitch, nextSettings).catch(() => undefined);
    }
    // Preserve the latest loaded browser dataset directly on the app server so no recent records are lost during failover
    if (isServerBackendAvailable()) {
      try {
        const srvRes = await pushServerSync({
          clientId: tabInstanceIdRef.current,
          baseVersion: serverVersionRef.current,
          forceOverwrite: true,
          syncSource: 'supabase',
          db: nextDb,
        });
        if (srvRes && srvRes.ok && srvRes.version > serverVersionRef.current) {
          serverVersionRef.current = srvRes.version;
        }
      } catch {
        // continue with local/Sheets propagation
      }
    }
    const ptrRes = await propagateStoragePointersToLegacySheetAndServer(nextSettings);
    if (ptrRes.sheetSynced) {
      showToast(
        'สลับเป็น Google Sheets และแจ้งตัวชี้ไปยังเครื่องอื่นเรียบร้อยแล้ว (เครื่องอื่นจะสลับตามอัตโนมัติ)',
        'success'
      );
    } else {
      showToast(
        `สลับเป็น Google Sheets ในเครื่องนี้และเซิร์ฟเวอร์แล้ว แต่เขียนตัวชี้ลงชีทไม่สำเร็จ (${ptrRes.sheetError || 'ตรวจสอบ Web App URL / PIN'}) — เครื่องที่เชื่อมคนละเซิร์ฟเวอร์อาจต้องรีเฟรชหรือสลับด้วยตนเอง`,
        'info'
      );
    }
  };

  // Pull live source snapshot from Google Sheets (or fall back to loaded DB) for the Migration Wizard
  const handleFetchSourceDataForMigration = async (): Promise<{
    db: AppDatabase;
    sourceLabel: string;
    fromSheets: boolean;
    warning?: string;
  }> => {
    const currentDb = dbRef.current;
    const targetGasUrl = (currentDb.settings.gasUrl || '').trim();
    const targetSheetId = (currentDb.settings.spreadsheetId || '').trim();

    if (targetGasUrl) {
      try {
        const res =
          isAdmin && unlockedAdminPinRef.current
            ? await syncAdminViaAppsScript(targetGasUrl, unlockedAdminPinRef.current, currentDb)
            : await syncPublicViaAppsScript(targetGasUrl, currentDb);
        if (res.accessible && res.mergedDb) {
          return {
            db: res.mergedDb,
            sourceLabel: 'Google Sheets (Apps Script Web App)',
            fromSheets: true,
          };
        }
      } catch {
        // continue to fallback
      }
    }

    if (targetSheetId) {
      try {
        const token = await getPassiveGoogleToken();
        if (token) {
          const oauthRes = await syncAllWithGoogleSheet(token, targetSheetId, currentDb);
          return {
            db: oauthRes.mergedDb,
            sourceLabel: 'Google Sheets (OAuth)',
            fromSheets: true,
          };
        }
      } catch {
        // continue to public read fallback
      }
      try {
        const pubRes = await readPublicGoogleSheet(targetSheetId, currentDb);
        if (pubRes.accessible && pubRes.mergedDb) {
          return {
            db: pubRes.mergedDb,
            sourceLabel: 'Google Sheets (Public Sheet)',
            fromSheets: true,
          };
        }
      } catch {
        // fall through to local snapshot
      }
    }

    return {
      db: currentDb,
      sourceLabel: 'ข้อมูลปัจจุบันบนหน้าเว็บ (Local Snapshot)',
      fromSheets: false,
      warning:
        targetGasUrl || targetSheetId
          ? 'ไม่สามารถดึงข้อมูลล่าสุดจาก Google Sheets ได้ จึงใช้ข้อมูลปัจจุบันในระบบแทน'
          : 'ยังไม่ได้เชื่อม Google Sheets — ระบบจะย้ายข้อมูลที่มีอยู่ในหน้าเว็บปัจจุบันขึ้น Supabase',
    };
  };

  // Activate Supabase primary immediately after completing the Migration Wizard
  const handleActivateSupabaseAfterMigration = async (
    cfg: SupabaseConfig,
    migratedDb: AppDatabase
  ): Promise<void> => {
    saveLocalSupabaseConfig(cfg);
    setExplicitSheetsOverrideFlag(false);
    const nextSettings: SystemSettings = {
      ...migratedDb.settings,
      storageProvider: 'supabase',
      supabaseUrl: cfg.url,
      supabaseAnonKey: cfg.anonKey,
      supabaseLastSyncedAt: formatSyncTime(),
    };
    await saveSupabaseSettings(cfg, nextSettings);
    const fetched = await fetchAllFromSupabase(cfg, nextSettings);
    const finalDb: AppDatabase =
      fetched.ok && fetched.db
        ? {
            ...fetched.db,
            settings: {
              ...fetched.db.settings,
              ...nextSettings,
            },
          }
        : { ...migratedDb, settings: nextSettings };

    dbRef.current = finalDb;
    setDb(finalDb);
    lastSyncEpochRef.current = Date.now();
    lastSupabaseSyncKeyRef.current = `${cfg.url}|${cfg.anonKey}`;
    setLastSyncedAt(formatSyncTime());
    setSupabaseConnectionStatus({
      checked: true,
      ok: true,
      configured: true,
      missingTables: [],
      rowCounts: {
        staff_master: finalDb.staff.length,
        daily_workloads: finalDb.workloads.length,
        leave_records: finalDb.leaves.length,
        ot_attendance: finalDb.ot.length,
        system_settings: 1,
        audit_logs: finalDb.auditLogs.length,
      },
    });
    await broadcastSyncedSnapshot(finalDb, 'supabase');
    await propagateStoragePointersToLegacySheetAndServer(finalDb.settings);
    showToast('ย้ายข้อมูลครบถ้วน และเปิดใช้งาน Supabase เป็นฐานข้อมูลหลักทุกเครื่องแล้ว!', 'success');
  };

  // Handler: Save Daily Workload
  const handleSaveWorkload = async (
    entry: DailyWorkload,
    leaveData?: WorkloadLeavePayload[] | null,
    crossCoverageData?: WorkloadCrossCoveragePayload | WorkloadCrossCoveragePayload[] | null,
    trainingData?: WorkloadTrainingPayload[] | null
  ): Promise<boolean> => {
    const entrySlotKey = getWorkloadSlotKey(entry);
    const isDuplicateWorkloadSlot =
      savingWorkloadSlotsRef.current.has(entrySlotKey) ||
      dbRef.current.workloads.some((w) => getWorkloadSlotKey(w) === entrySlotKey);
    if (isDuplicateWorkloadSlot) {
      showToast(
        `ไม่สามารถบันทึกซ้ำได้: แผนก ${entry.clinic} วันที่ ${formatThaiShortDate(entry.date)} กะเวลา "${entry.shift}" มีข้อมูลในระบบแล้ว`,
        'error'
      );
      return false;
    }

    savingWorkloadSlotsRef.current.add(entrySlotKey);
    try {
      const currentStaff = dbRef.current.staff;
      const newLeaveEntries: LeaveRecord[] = [];
      const newOtEntries: OTAttendance[] = [];
      const warningParts: string[] = [];

      if (leaveData) {
        const existingLeaves = dbRef.current.leaves;
        const missingReasonNames: string[] = [];
        const skippedLeaveNames: string[] = [];
        const entryDateNorm = normalizeLeaveDateStr(entry.date) || entry.date;
        leaveData.forEach((ld, idx) => {
          const cleanName = normalizeStaffNameKey(ld.staffName);
          if (!cleanName) return;
          const staff = currentStaff.find(s => normalizeStaffNameKey(s.name) === cleanName);
          const numericDays = Number(ld.days) === 0.5 ? 0.5 : 1;
          const formattedNote = formatLeaveNoteWithPeriod(ld.note || '', numericDays, ld.periodLabel);
          if (!hasValidLeaveReason(ld.leaveType, formattedNote)) {
            missingReasonNames.push(`${cleanName} (${ld.leaveType})`);
            return;
          }
          const candidate: LeaveRecord = {
            id: `LV-AUTO-${Date.now()}-${idx}-${cleanName}`,
            startDate: entryDateNorm,
            endDate: entryDateNorm,
            staffName: cleanName,
            position: staff ? staff.position : 'RN',
            clinic: staff ? staff.homeClinic : entry.clinic,
            leaveType: ld.leaveType,
            days: numericDays,
            note: formattedNote,
          };
          const isDuplicateInDb =
            existingLeaves.some(l => isLeaveDuplicateConflict(l, candidate)) ||
            newLeaveEntries.some(l => isLeaveDuplicateConflict(l, candidate));
          if (isDuplicateInDb) {
            skippedLeaveNames.push(cleanName);
            return;
          }
          newLeaveEntries.push(candidate);
        });
        if (missingReasonNames.length > 0) {
          warningParts.push(`ข้ามวันลายังไม่ระบุเหตุผล: ${missingReasonNames.join(', ')}`);
        }
        if (skippedLeaveNames.length > 0) {
          warningParts.push(`ข้ามวันลาซ้ำ: ${skippedLeaveNames.join(', ')}`);
        }
      }

      if (trainingData) {
        const existingLeaves = dbRef.current.leaves;
        const skippedTrainingNames: string[] = [];
        const entryDateNorm = normalizeLeaveDateStr(entry.date) || entry.date;
        trainingData.forEach((td, idx) => {
          const cleanName = normalizeStaffNameKey(td.staffName);
          if (!cleanName) return;
          const staff = currentStaff.find(s => normalizeStaffNameKey(s.name) === cleanName);
          const numericDays = Number(td.days) === 0.5 ? 0.5 : 1;
          const rawNote =
            [td.topic, td.note].filter(Boolean).join(' — ') ||
            `ไปอบรม/ประชุม (บันทึกจาก ${entry.clinic})`;
          const candidate: LeaveRecord = {
            id: `TRN-AUTO-${Date.now()}-${idx}-${cleanName}`,
            startDate: entryDateNorm,
            endDate: entryDateNorm,
            staffName: cleanName,
            position: staff ? staff.position : 'RN',
            clinic: staff ? staff.homeClinic : entry.clinic,
            leaveType: 'ไปอบรม/ประชุม',
            days: numericDays,
            note: formatLeaveNoteWithPeriod(rawNote, numericDays, td.periodLabel),
          };
          const isDuplicateInDb =
            existingLeaves.some(l => isLeaveDuplicateConflict(l, candidate)) ||
            newLeaveEntries.some(l => isLeaveDuplicateConflict(l, candidate));
          if (isDuplicateInDb) {
            skippedTrainingNames.push(cleanName);
            return;
          }
          newLeaveEntries.push(candidate);
        });
        if (skippedTrainingNames.length > 0) {
          warningParts.push(`ข้ามอบรมซ้ำ: ${skippedTrainingNames.join(', ')}`);
        }
      }

      const crossList: WorkloadCrossCoveragePayload[] = Array.isArray(crossCoverageData)
        ? crossCoverageData
        : crossCoverageData
          ? [crossCoverageData]
          : [];
      const skippedOtNames: string[] = [];

      crossList.forEach((cc, idx) => {
        if (!cc.staffName || !cc.targetClinic) return;
        const cleanCrossName = normalizeStaffNameKey(cc.staffName);
        const staff = currentStaff.find(s => normalizeStaffNameKey(s.name) === cleanCrossName);
        const amount = cc.amount === 0.5 ? 0.5 : 1;
        const workClinicVal = formatOtWorkClinicValue(cc.targetClinic, amount, cc.periodLabel);
        const resolvedHome =
          cc.homeClinic ||
          (cc.isExternal ? (cc.affiliation || 'ภายนอก OPD') : (staff ? staff.homeClinic : entry.clinic));
        const resolvedShift =
          cc.shift || (cc.isExternal ? 'OT ในเวลาราชการ 08:00-16:00' : entry.shift);
        const fullShiftHrs = getDefaultOtHoursForShift(resolvedShift, dbRef.current.settings?.stdHr);
        const computedHours =
          amount === 0.5 ? Math.round(fullShiftHrs * 0.5 * 100) / 100 : fullShiftHrs;
        const candidateOt: OTAttendance = {
          id: `OT-CROSS-${Date.now()}-${idx}`,
          date: entry.date,
          shift: resolvedShift,
          staffName: cc.staffName,
          position: cc.position || (staff ? staff.position : 'RN'),
          homeClinic: resolvedHome,
          workClinic: workClinicVal,
          hours: computedHours,
          ...(cc.isExternal
            ? { isExternal: true, affiliation: cc.affiliation || resolvedHome }
            : {}),
        };
        const dupInDbOrBatch =
          dbRef.current.ot.some(o => isOtDuplicateConflict(o, candidateOt)) ||
          newOtEntries.some(o => isOtDuplicateConflict(o, candidateOt));
        if (dupInDbOrBatch) {
          skippedOtNames.push(cc.staffName);
        } else {
          newOtEntries.push(candidateOt);
        }
      });
      if (skippedOtNames.length > 0) {
        warningParts.push(`ข้ามช่วยปฏิบัติงานซ้ำ: ${skippedOtNames.join(', ')}`);
      }

      const offStaffSavedCount = getWorkloadOffDutyStaff(entry).length;
      const baseSuccessMsg = isOffDutyWorkload(entry)
        ? `บันทึกสถานะ Off เวรห้องตรวจ ${entry.clinic} สำเร็จ!`
        : offStaffSavedCount > 0
        ? `บันทึกภาระงานห้องตรวจ ${entry.clinic} (Off เวรรายวัน ${offStaffSavedCount} คน) สำเร็จ!`
        : `บันทึกภาระงานห้องตรวจ ${entry.clinic} สำเร็จ!`;

      const commitWorkloadLocally = (
        confirmedW: DailyWorkload[],
        confirmedL: LeaveRecord[],
        confirmedO: OTAttendance[]
      ) => {
        confirmedW.forEach((w) => clearWorkloadTombstone(w));
        if (confirmedW.length > 0) markWorkloadsRecentlySaved(confirmedW);
        confirmedL.forEach((l) => clearLeaveTombstone(l));
        if (confirmedL.length > 0) markLeavesRecentlySaved(confirmedL);
        confirmedO.forEach((o) => clearOtTombstone(o));
        if (confirmedO.length > 0) markOtRecentlySaved(confirmedO);
        mutationSeqRef.current += 1;
        const baseDb = dbRef.current;
        const candidateDb: AppDatabase = {
          ...baseDb,
          workloads: [...confirmedW, ...baseDb.workloads],
          leaves: deduplicateLeaves([...confirmedL, ...baseDb.leaves]),
          ot: [...confirmedO, ...baseDb.ot],
        };
        const targetDates = Array.from(
          new Set(
            confirmedW
              .map((w) => normalizeWorkloadDateStr(w.date))
              .filter(Boolean)
          )
        );
        const recalc = applyLocalRecalculationToDb(candidateDb, targetDates);
        dbRef.current = recalc.db;
        setDb(recalc.db);
        return recalc;
      };

      const initialGasUrl = (dbRef.current.settings.gasUrl || '').trim();
      const initialSheetId = (dbRef.current.settings.spreadsheetId || '').trim();
      const isSupabaseMode = isSupabasePrimaryActive(dbRef.current.settings);

      // Pure offline/unlinked mode (no Supabase & no Sheet & no GAS configured)
      if (!isSupabaseMode && !initialGasUrl && !initialSheetId) {
        commitWorkloadLocally([entry], newLeaveEntries, newOtEntries);
        if (warningParts.length > 0) {
          showToast(`${baseSuccessMsg} (${warningParts.join(' • ')})`, 'info');
        } else {
          showToast(baseSuccessMsg, 'success');
        }
        return true;
      }

      if (isSupabaseMode) {
        return await enqueueSheetOperation(async () => {
          const latestDb = dbRef.current;
          const sbCfg = resolveSupabaseConfig(latestDb.settings);
          const premSubs =
            latestDb.settings.premiumSubClinics && latestDb.settings.premiumSubClinics.length > 0
              ? latestDb.settings.premiumSubClinics
              : [...DEFAULT_PREMIUM_SUB_CLINICS];

          const wRes = await insertSupabaseWorkloads(sbCfg, [entry], premSubs);
          if (!wRes.ok) {
            if (wRes.duplicateConflict) {
              await syncFromSupabaseNow({ silent: true, ignoreSeqGuard: true });
              showToast(
                wRes.error ||
                  `ไม่สามารถบันทึกซ้ำได้: แผนก ${entry.clinic} วันที่ ${formatThaiShortDate(entry.date)} กะเวลา "${entry.shift}" มีข้อมูลใน Supabase แล้ว`,
                'error'
              );
            } else {
              showToast(
                `บันทึกลง Supabase ไม่สำเร็จ: ${wRes.error || 'ตรวจสอบการเชื่อมต่อ'} (ข้อมูลยังอยู่ในแบบฟอร์ม กรุณากดบันทึกใหม่)`,
                'error'
              );
            }
            return false;
          }

          const sbWarnings = [...warningParts];
          const confirmedLeaves: LeaveRecord[] = [];
          if (newLeaveEntries.length > 0) {
            const lRes = await insertSupabaseLeaves(sbCfg, newLeaveEntries);
            if (lRes.ok) {
              confirmedLeaves.push(...newLeaveEntries);
            } else if (lRes.duplicateConflict) {
              for (const lv of newLeaveEntries) {
                const oneRes = await insertSupabaseLeaves(sbCfg, [lv]);
                if (oneRes.ok) {
                  confirmedLeaves.push(lv);
                } else if (oneRes.duplicateConflict) {
                  sbWarnings.push(`ข้ามวันลาซ้ำ: ${lv.staffName}`);
                } else {
                  sbWarnings.push(`บันทึกวันลาไม่สำเร็จ (${lv.staffName})`);
                }
              }
            } else {
              sbWarnings.push(`บันทึกวันลาแนบไม่สำเร็จ: ${lRes.error || ''}`.trim());
            }
          }

          const confirmedOt: OTAttendance[] = [];
          if (newOtEntries.length > 0) {
            const oRes = await insertSupabaseOt(sbCfg, newOtEntries);
            if (oRes.ok) {
              confirmedOt.push(...newOtEntries);
            } else if (oRes.duplicateConflict) {
              for (const otItem of newOtEntries) {
                const oneRes = await insertSupabaseOt(sbCfg, [otItem]);
                if (oneRes.ok) {
                  confirmedOt.push(otItem);
                } else if (oneRes.duplicateConflict) {
                  sbWarnings.push(`ข้ามช่วยงานซ้ำ: ${otItem.staffName}`);
                } else {
                  sbWarnings.push(`บันทึกรายการช่วยงานไม่สำเร็จ (${otItem.staffName})`);
                }
              }
            } else {
              sbWarnings.push(`บันทึกรายการช่วยงานแนบไม่สำเร็จ: ${oRes.error || ''}`.trim());
            }
          }

          const localRecalc = commitWorkloadLocally([entry], confirmedLeaves, confirmedOt);
          if (localRecalc.updatedWorkloads.length > 0) {
            await syncSupabaseRecalcAndAudit({
              cfg: sbCfg,
              updatedWorkloads: localRecalc.updatedWorkloads,
              premiumSubClinics: premSubs,
            });
          }

          lastSyncEpochRef.current = Date.now();
          setLastSyncedAt(formatSyncTime());
          if (isServerBackendAvailable()) {
            void propagateServerMutation('addWorkloads', {
              workloads: [entry],
              leaves: confirmedLeaves,
              ot: confirmedOt,
            });
          }

          if (sbWarnings.length > 0) {
            showToast(`${baseSuccessMsg} (${sbWarnings.join(' • ')})`, 'info');
          } else {
            showToast(`${baseSuccessMsg} (ยืนยันบันทึกลง Supabase แล้ว)`, 'success');
          }
          return true;
        });
      }

      // Linked to Google Sheets: WAIT for Google Sheets confirmation before showing success or resetting the form
      return await enqueueSheetOperation(async () => {
        const targetGasUrl = (dbRef.current.settings.gasUrl || '').trim();
        const targetSheetId = (dbRef.current.settings.spreadsheetId || '').trim();

        if (targetGasUrl) {
          const bundleRes = await appendBundleViaAppsScriptDetailed(targetGasUrl, {
            workloads: [entry],
            leaves: newLeaveEntries,
            ot: newOtEntries,
            includeReadAll: true,
          });

          if (!bundleRes.ok) {
            if (bundleRes.workloadsDuplicateConflict) {
              if (bundleRes.readAll) {
                await applyReadAllResponse(bundleRes.readAll, targetGasUrl);
              } else {
                await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
              }
              showToast(
                bundleRes.error ||
                  `ไม่สามารถบันทึกซ้ำได้: แผนก ${entry.clinic} วันที่ ${formatThaiShortDate(entry.date)} กะเวลา "${entry.shift}" มีข้อมูลใน Google Sheets แล้ว`,
                'error'
              );
            } else {
              showToast(
                `บันทึกลง Google Sheets ไม่สำเร็จ: ${bundleRes.error || 'ตรวจสอบการเชื่อมต่ออินเทอร์เน็ตหรือ Web App URL'} (ข้อมูลยังอยู่ในแบบฟอร์ม กรุณากดบันทึกใหม่อีกครั้ง)`,
                'error'
              );
            }
            return false;
          }

          const dupLeaveSet = new Set(
            (bundleRes.duplicateLeaveNames || []).map((n) => normalizeStaffNameKey(n))
          );
          const dupOtSet = new Set(
            (bundleRes.duplicateOtNames || []).map((n) => normalizeStaffNameKey(n))
          );
          const confirmedLeaves = bundleRes.leavesOk
            ? newLeaveEntries.filter((l) => !dupLeaveSet.has(normalizeStaffNameKey(l.staffName)))
            : [];
          const confirmedOt = bundleRes.otOk
            ? newOtEntries.filter((o) => !dupOtSet.has(normalizeStaffNameKey(o.staffName)))
            : [];

          clearWorkloadTombstone(entry);
          markWorkloadsRecentlySaved([entry]);
          confirmedLeaves.forEach(clearLeaveTombstone);
          if (confirmedLeaves.length > 0) markLeavesRecentlySaved(confirmedLeaves);
          confirmedOt.forEach(clearOtTombstone);
          if (confirmedOt.length > 0) markOtRecentlySaved(confirmedOt);
          mutationSeqRef.current += 1;

          if (bundleRes.readAll) {
            await applyReadAllResponse(bundleRes.readAll, targetGasUrl);
          } else {
            commitWorkloadLocally([entry], confirmedLeaves, confirmedOt);
            await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
          }

          if (isServerBackendAvailable()) {
            void propagateServerMutation('addWorkloads', {
              workloads: [entry],
              leaves: confirmedLeaves,
              ot: confirmedOt,
            });
          }

          const remoteWarnings = [...warningParts];
          if ((bundleRes.duplicateLeaveNames || []).length > 0) {
            remoteWarnings.push(`ข้ามวันลาซ้ำในชีท: ${bundleRes.duplicateLeaveNames!.join(', ')}`);
          } else if (!bundleRes.leavesOk && newLeaveEntries.length > 0) {
            remoteWarnings.push('บันทึกวันลาแนบไม่สำเร็จ');
          }
          if ((bundleRes.duplicateOtNames || []).length > 0) {
            remoteWarnings.push(`ข้ามช่วยงานซ้ำในชีท: ${bundleRes.duplicateOtNames!.join(', ')}`);
          } else if (!bundleRes.otOk && newOtEntries.length > 0) {
            remoteWarnings.push('บันทึกรายการช่วยงานแนบไม่สำเร็จ');
          }

          if (remoteWarnings.length > 0) {
            showToast(`${baseSuccessMsg} (${remoteWarnings.join(' • ')})`, 'info');
          } else {
            showToast(`${baseSuccessMsg} (ยืนยันบันทึกลง Google Sheets แล้ว)`, 'success');
          }
          return true;
        }

        if (targetSheetId) {
          const token = await getAccessToken();
          if (!token) {
            showToast(
              'ไม่สามารถบันทึกลง Google Sheets ได้: ยังไม่ได้ตั้งค่า Web App URL (/exec) หรือยังไม่ได้เข้าสู่ระบบ Google',
              'error'
            );
            return false;
          }

          const wRes = await appendDailyWorkloadToSheetDetailed(token, targetSheetId, entry);
          if (!wRes.ok) {
            if (wRes.duplicateConflict) {
              await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
              showToast(
                wRes.error ||
                  `ไม่สามารถบันทึกซ้ำได้: แผนก ${entry.clinic} วันที่ ${formatThaiShortDate(entry.date)} กะเวลา "${entry.shift}" มีข้อมูลใน Google Sheets แล้ว`,
                'error'
              );
            } else {
              showToast(
                `บันทึกลง Google Sheets ผ่าน OAuth ไม่สำเร็จ: ${wRes.error || 'ตรวจสอบสิทธิ์การแก้ไขชีท'} (ข้อมูลยังอยู่ในแบบฟอร์ม กรุณากดบันทึกใหม่)`,
                'error'
              );
            }
            return false;
          }

          const confirmedLeaves: LeaveRecord[] = [];
          const oauthWarnings = [...warningParts];
          for (const lv of newLeaveEntries) {
            const lr = await appendLeaveToSheetDetailed(token, targetSheetId, lv);
            if (lr.ok) {
              confirmedLeaves.push(lv);
            } else if (lr.duplicateConflict) {
              oauthWarnings.push(`ข้ามวันลาซ้ำ: ${lv.staffName}`);
            } else {
              oauthWarnings.push(`บันทึกวันลาไม่สำเร็จ (${lv.staffName})`);
            }
          }

          const confirmedOt: OTAttendance[] = [];
          for (const otItem of newOtEntries) {
            const or = await appendOTToSheetDetailed(token, targetSheetId, otItem);
            if (or.ok) {
              confirmedOt.push(otItem);
            } else if (or.duplicateConflict) {
              oauthWarnings.push(`ข้ามช่วยงานซ้ำ: ${otItem.staffName}`);
            } else {
              oauthWarnings.push(`บันทึกรายการช่วยงานไม่สำเร็จ (${otItem.staffName})`);
            }
          }

          const localRecalc = commitWorkloadLocally([entry], confirmedLeaves, confirmedOt);
          if (localRecalc.updatedWorkloads.length > 0) {
            await updateSpecificWorkloadsViaOAuth({
              accessToken: token,
              spreadsheetId: targetSheetId,
              workloads: localRecalc.updatedWorkloads,
            });
          }
          await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });

          if (isServerBackendAvailable()) {
            void propagateServerMutation('addWorkloads', {
              workloads: [entry],
              leaves: confirmedLeaves,
              ot: confirmedOt,
            });
          }

          if (oauthWarnings.length > 0) {
            showToast(`${baseSuccessMsg} (${oauthWarnings.join(' • ')})`, 'info');
          } else {
            showToast(`${baseSuccessMsg} (ยืนยันบันทึกลง Google Sheets แล้ว)`, 'success');
          }
          return true;
        }

        return false;
      });
    } finally {
      savingWorkloadSlotsRef.current.delete(entrySlotKey);
    }
  };

  // Handler: Save Batch Daily Workloads (used by คลินิกพิเศษ PREMIUM Pooled Staffing Model)
  const handleSaveBatchWorkloads = async (
    entries: DailyWorkload[],
    leaveData?: WorkloadLeavePayload[] | null,
    crossCoverageData?: WorkloadCrossCoveragePayload | WorkloadCrossCoveragePayload[] | null,
    trainingData?: WorkloadTrainingPayload[] | null
  ): Promise<boolean> => {
    if (!entries || entries.length === 0) return false;
    const existingSlots = new Set(dbRef.current.workloads.map(getWorkloadSlotKey));
    const dupBatchEntry = entries.find((incoming) => {
      const slot = getWorkloadSlotKey(incoming);
      return savingWorkloadSlotsRef.current.has(slot) || existingSlots.has(slot);
    });
    if (dupBatchEntry) {
      showToast(
        `ไม่สามารถบันทึกซ้ำได้: แผนก ${dupBatchEntry.clinic} วันที่ ${formatThaiShortDate(dupBatchEntry.date)} กะเวลา "${dupBatchEntry.shift}" มีข้อมูลในระบบแล้ว`,
        'error'
      );
      return false;
    }

    const batchSlots = entries.map(getWorkloadSlotKey);
    batchSlots.forEach((s) => savingWorkloadSlotsRef.current.add(s));
    try {
      const currentStaff = dbRef.current.staff;
      const primaryEntry = entries[0];
      const newLeaveEntries: LeaveRecord[] = [];
      const newOtEntries: OTAttendance[] = [];
      const warningParts: string[] = [];

      if (leaveData) {
        const existingLeaves = dbRef.current.leaves;
        const missingReasonNames: string[] = [];
        const skippedLeaveNames: string[] = [];
        const primaryDateNorm = normalizeLeaveDateStr(primaryEntry.date) || primaryEntry.date;
        leaveData.forEach((ld, idx) => {
          const cleanName = normalizeStaffNameKey(ld.staffName);
          if (!cleanName) return;
          const staff = currentStaff.find(s => normalizeStaffNameKey(s.name) === cleanName);
          const numericDays = Number(ld.days) === 0.5 ? 0.5 : 1;
          const formattedNote = formatLeaveNoteWithPeriod(ld.note || '', numericDays, ld.periodLabel);
          if (!hasValidLeaveReason(ld.leaveType, formattedNote)) {
            missingReasonNames.push(`${cleanName} (${ld.leaveType})`);
            return;
          }
          const candidate: LeaveRecord = {
            id: `LV-AUTO-${Date.now()}-${idx}-${cleanName}`,
            startDate: primaryDateNorm,
            endDate: primaryDateNorm,
            staffName: cleanName,
            position: staff ? staff.position : 'RN',
            clinic: staff ? staff.homeClinic : PREMIUM_CLINIC_GROUP,
            leaveType: ld.leaveType,
            days: numericDays,
            note: formattedNote,
          };
          const isDuplicateInDb =
            existingLeaves.some(l => isLeaveDuplicateConflict(l, candidate)) ||
            newLeaveEntries.some(l => isLeaveDuplicateConflict(l, candidate));
          if (isDuplicateInDb) {
            skippedLeaveNames.push(cleanName);
            return;
          }
          newLeaveEntries.push(candidate);
        });
        if (missingReasonNames.length > 0) {
          warningParts.push(`ข้ามวันลายังไม่ระบุเหตุผล: ${missingReasonNames.join(', ')}`);
        }
        if (skippedLeaveNames.length > 0) {
          warningParts.push(`ข้ามวันลาซ้ำ: ${skippedLeaveNames.join(', ')}`);
        }
      }

      if (trainingData) {
        const existingLeaves = dbRef.current.leaves;
        const skippedTrainingNames: string[] = [];
        const primaryDateNorm = normalizeLeaveDateStr(primaryEntry.date) || primaryEntry.date;
        trainingData.forEach((td, idx) => {
          const cleanName = normalizeStaffNameKey(td.staffName);
          if (!cleanName) return;
          const staff = currentStaff.find(s => normalizeStaffNameKey(s.name) === cleanName);
          const numericDays = Number(td.days) === 0.5 ? 0.5 : 1;
          const rawNote =
            [td.topic, td.note].filter(Boolean).join(' — ') ||
            `ไปอบรม/ประชุม (บันทึกจาก ${PREMIUM_CLINIC_GROUP})`;
          const candidate: LeaveRecord = {
            id: `TRN-AUTO-${Date.now()}-${idx}-${cleanName}`,
            startDate: primaryDateNorm,
            endDate: primaryDateNorm,
            staffName: cleanName,
            position: staff ? staff.position : 'RN',
            clinic: staff ? staff.homeClinic : PREMIUM_CLINIC_GROUP,
            leaveType: 'ไปอบรม/ประชุม',
            days: numericDays,
            note: formatLeaveNoteWithPeriod(rawNote, numericDays, td.periodLabel),
          };
          const isDuplicateInDb =
            existingLeaves.some(l => isLeaveDuplicateConflict(l, candidate)) ||
            newLeaveEntries.some(l => isLeaveDuplicateConflict(l, candidate));
          if (isDuplicateInDb) {
            skippedTrainingNames.push(cleanName);
            return;
          }
          newLeaveEntries.push(candidate);
        });
        if (skippedTrainingNames.length > 0) {
          warningParts.push(`ข้ามอบรมซ้ำ: ${skippedTrainingNames.join(', ')}`);
        }
      }

      const crossList: WorkloadCrossCoveragePayload[] = Array.isArray(crossCoverageData)
        ? crossCoverageData
        : crossCoverageData
          ? [crossCoverageData]
          : [];
      const skippedOtNames: string[] = [];

      crossList.forEach((cc, idx) => {
        if (!cc.staffName || !cc.targetClinic) return;
        const cleanCrossName = normalizeStaffNameKey(cc.staffName);
        const staff = currentStaff.find(s => normalizeStaffNameKey(s.name) === cleanCrossName);
        const amount = cc.amount === 0.5 ? 0.5 : 1;
        const workClinicVal = formatOtWorkClinicValue(cc.targetClinic, amount, cc.periodLabel);
        const resolvedHome =
          cc.homeClinic ||
          (cc.isExternal ? (cc.affiliation || 'ภายนอก OPD') : (staff ? staff.homeClinic : PREMIUM_CLINIC_GROUP));
        const resolvedShift =
          cc.shift || (cc.isExternal ? 'OT ในเวลาราชการ 08:00-16:00' : primaryEntry.shift);
        const fullShiftHrs = getDefaultOtHoursForShift(resolvedShift, dbRef.current.settings?.stdHr);
        const computedHours =
          amount === 0.5 ? Math.round(fullShiftHrs * 0.5 * 100) / 100 : fullShiftHrs;
        const candidateOt: OTAttendance = {
          id: `OT-CROSS-${Date.now()}-${idx}`,
          date: primaryEntry.date,
          shift: resolvedShift,
          staffName: cc.staffName,
          position: cc.position || (staff ? staff.position : 'RN'),
          homeClinic: resolvedHome,
          workClinic: workClinicVal,
          hours: computedHours,
          ...(cc.isExternal
            ? { isExternal: true, affiliation: cc.affiliation || resolvedHome }
            : {}),
        };
        const dupInDbOrBatch =
          dbRef.current.ot.some(o => isOtDuplicateConflict(o, candidateOt)) ||
          newOtEntries.some(o => isOtDuplicateConflict(o, candidateOt));
        if (dupInDbOrBatch) {
          skippedOtNames.push(cc.staffName);
        } else {
          newOtEntries.push(candidateOt);
        }
      });
      if (skippedOtNames.length > 0) {
        warningParts.push(`ข้ามช่วยปฏิบัติงานซ้ำ: ${skippedOtNames.join(', ')}`);
      }

      const subCount = entries.filter(e => e.recordType === 'PREMIUM_SUB').length;
      const batchOffStaffCount = entries.reduce((sum, e) => sum + getWorkloadOffDutyStaff(e).length, 0);
      const offSuffix = batchOffStaffCount > 0 ? ` (Off เวรรายวัน ${batchOffStaffCount} คน)` : '';
      const baseSuccessMsg = isOffDutyWorkload(primaryEntry)
        ? `บันทึกสถานะ Off เวร ${PREMIUM_CLINIC_GROUP} สำเร็จ!`
        : subCount > 0
        ? `บันทึกข้อมูล ${PREMIUM_CLINIC_GROUP} (${subCount} แผนกย่อย)${offSuffix} สำเร็จ!`
        : `บันทึกข้อมูล ${PREMIUM_CLINIC_GROUP}${offSuffix} สำเร็จ!`;

      const commitBatchLocally = (
        confirmedW: DailyWorkload[],
        confirmedL: LeaveRecord[],
        confirmedO: OTAttendance[]
      ) => {
        confirmedW.forEach((w) => clearWorkloadTombstone(w));
        if (confirmedW.length > 0) markWorkloadsRecentlySaved(confirmedW);
        confirmedL.forEach((l) => clearLeaveTombstone(l));
        if (confirmedL.length > 0) markLeavesRecentlySaved(confirmedL);
        confirmedO.forEach((o) => clearOtTombstone(o));
        if (confirmedO.length > 0) markOtRecentlySaved(confirmedO);
        mutationSeqRef.current += 1;
        const baseDb = dbRef.current;
        const candidateDb: AppDatabase = {
          ...baseDb,
          workloads: [...confirmedW, ...baseDb.workloads],
          leaves: deduplicateLeaves([...confirmedL, ...baseDb.leaves]),
          ot: [...confirmedO, ...baseDb.ot],
        };
        const targetDates = Array.from(
          new Set(
            confirmedW
              .map((w) => normalizeWorkloadDateStr(w.date))
              .filter(Boolean)
          )
        );
        const recalc = applyLocalRecalculationToDb(candidateDb, targetDates);
        dbRef.current = recalc.db;
        setDb(recalc.db);
        return recalc;
      };

      const initialGasUrl = (dbRef.current.settings.gasUrl || '').trim();
      const initialSheetId = (dbRef.current.settings.spreadsheetId || '').trim();
      const isSupabaseMode = isSupabasePrimaryActive(dbRef.current.settings);

      if (!isSupabaseMode && !initialGasUrl && !initialSheetId) {
        commitBatchLocally(entries, newLeaveEntries, newOtEntries);
        if (warningParts.length > 0) {
          showToast(`${baseSuccessMsg} (${warningParts.join(' • ')})`, 'info');
        } else {
          showToast(baseSuccessMsg, 'success');
        }
        return true;
      }

      if (isSupabaseMode) {
        return await enqueueSheetOperation(async () => {
          const latestDb = dbRef.current;
          const sbCfg = resolveSupabaseConfig(latestDb.settings);
          const premSubs =
            latestDb.settings.premiumSubClinics && latestDb.settings.premiumSubClinics.length > 0
              ? latestDb.settings.premiumSubClinics
              : [...DEFAULT_PREMIUM_SUB_CLINICS];

          const wRes = await insertSupabaseWorkloads(sbCfg, entries, premSubs);
          if (!wRes.ok) {
            if (wRes.duplicateConflict) {
              await syncFromSupabaseNow({ silent: true, ignoreSeqGuard: true });
              showToast(
                wRes.error ||
                  `ไม่สามารถบันทึกซ้ำได้: ข้อมูล ${PREMIUM_CLINIC_GROUP} วันที่ ${formatThaiShortDate(primaryEntry.date)} กะเวลา "${primaryEntry.shift}" มีใน Supabase แล้ว`,
                'error'
              );
            } else {
              showToast(
                `บันทึกลง Supabase ไม่สำเร็จ: ${wRes.error || 'ตรวจสอบการเชื่อมต่อ'} (ข้อมูลยังอยู่ในแบบฟอร์ม กรุณากดบันทึกใหม่)`,
                'error'
              );
            }
            return false;
          }

          const sbWarnings = [...warningParts];
          const confirmedLeaves: LeaveRecord[] = [];
          if (newLeaveEntries.length > 0) {
            const lRes = await insertSupabaseLeaves(sbCfg, newLeaveEntries);
            if (lRes.ok) {
              confirmedLeaves.push(...newLeaveEntries);
            } else if (lRes.duplicateConflict) {
              for (const lv of newLeaveEntries) {
                const oneRes = await insertSupabaseLeaves(sbCfg, [lv]);
                if (oneRes.ok) {
                  confirmedLeaves.push(lv);
                } else if (oneRes.duplicateConflict) {
                  sbWarnings.push(`ข้ามวันลาซ้ำ: ${lv.staffName}`);
                } else {
                  sbWarnings.push(`บันทึกวันลาไม่สำเร็จ (${lv.staffName})`);
                }
              }
            } else {
              sbWarnings.push(`บันทึกวันลาแนบไม่สำเร็จ: ${lRes.error || ''}`.trim());
            }
          }

          const confirmedOt: OTAttendance[] = [];
          if (newOtEntries.length > 0) {
            const oRes = await insertSupabaseOt(sbCfg, newOtEntries);
            if (oRes.ok) {
              confirmedOt.push(...newOtEntries);
            } else if (oRes.duplicateConflict) {
              for (const otItem of newOtEntries) {
                const oneRes = await insertSupabaseOt(sbCfg, [otItem]);
                if (oneRes.ok) {
                  confirmedOt.push(otItem);
                } else if (oneRes.duplicateConflict) {
                  sbWarnings.push(`ข้ามช่วยงานซ้ำ: ${otItem.staffName}`);
                } else {
                  sbWarnings.push(`บันทึกรายการช่วยงานไม่สำเร็จ (${otItem.staffName})`);
                }
              }
            } else {
              sbWarnings.push(`บันทึกรายการช่วยงานแนบไม่สำเร็จ: ${oRes.error || ''}`.trim());
            }
          }

          const localRecalc = commitBatchLocally(entries, confirmedLeaves, confirmedOt);
          if (localRecalc.updatedWorkloads.length > 0) {
            await syncSupabaseRecalcAndAudit({
              cfg: sbCfg,
              updatedWorkloads: localRecalc.updatedWorkloads,
              premiumSubClinics: premSubs,
            });
          }

          lastSyncEpochRef.current = Date.now();
          setLastSyncedAt(formatSyncTime());
          if (isServerBackendAvailable()) {
            void propagateServerMutation('addWorkloads', {
              workloads: entries,
              leaves: confirmedLeaves,
              ot: confirmedOt,
            });
          }

          if (sbWarnings.length > 0) {
            showToast(`${baseSuccessMsg} (${sbWarnings.join(' • ')})`, 'info');
          } else {
            showToast(`${baseSuccessMsg} (ยืนยันบันทึกลง Supabase แล้ว)`, 'success');
          }
          return true;
        });
      }

      return await enqueueSheetOperation(async () => {
        const targetGasUrl = (dbRef.current.settings.gasUrl || '').trim();
        const targetSheetId = (dbRef.current.settings.spreadsheetId || '').trim();

        if (targetGasUrl) {
          const bundleRes = await appendBundleViaAppsScriptDetailed(targetGasUrl, {
            workloads: entries,
            leaves: newLeaveEntries,
            ot: newOtEntries,
            includeReadAll: true,
          });

          if (!bundleRes.ok) {
            if (bundleRes.workloadsDuplicateConflict) {
              if (bundleRes.readAll) {
                await applyReadAllResponse(bundleRes.readAll, targetGasUrl);
              } else {
                await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
              }
              showToast(
                bundleRes.error ||
                  `ไม่สามารถบันทึกซ้ำได้: ข้อมูล ${PREMIUM_CLINIC_GROUP} วันที่ ${formatThaiShortDate(primaryEntry.date)} กะเวลา "${primaryEntry.shift}" มีใน Google Sheets แล้ว`,
                'error'
              );
            } else {
              showToast(
                `บันทึกลง Google Sheets ไม่สำเร็จ: ${bundleRes.error || 'ตรวจสอบการเชื่อมต่ออินเทอร์เน็ตหรือ Web App URL'} (ข้อมูลยังอยู่ในแบบฟอร์ม กรุณากดบันทึกใหม่อีกครั้ง)`,
                'error'
              );
            }
            return false;
          }

          const dupLeaveSet = new Set(
            (bundleRes.duplicateLeaveNames || []).map((n) => normalizeStaffNameKey(n))
          );
          const dupOtSet = new Set(
            (bundleRes.duplicateOtNames || []).map((n) => normalizeStaffNameKey(n))
          );
          const confirmedLeaves = bundleRes.leavesOk
            ? newLeaveEntries.filter((l) => !dupLeaveSet.has(normalizeStaffNameKey(l.staffName)))
            : [];
          const confirmedOt = bundleRes.otOk
            ? newOtEntries.filter((o) => !dupOtSet.has(normalizeStaffNameKey(o.staffName)))
            : [];

          entries.forEach(clearWorkloadTombstone);
          markWorkloadsRecentlySaved(entries);
          confirmedLeaves.forEach(clearLeaveTombstone);
          if (confirmedLeaves.length > 0) markLeavesRecentlySaved(confirmedLeaves);
          confirmedOt.forEach(clearOtTombstone);
          if (confirmedOt.length > 0) markOtRecentlySaved(confirmedOt);
          mutationSeqRef.current += 1;

          if (bundleRes.readAll) {
            await applyReadAllResponse(bundleRes.readAll, targetGasUrl);
          } else {
            commitBatchLocally(entries, confirmedLeaves, confirmedOt);
            await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
          }

          if (isServerBackendAvailable()) {
            void propagateServerMutation('addWorkloads', {
              workloads: entries,
              leaves: confirmedLeaves,
              ot: confirmedOt,
            });
          }

          const remoteWarnings = [...warningParts];
          if ((bundleRes.duplicateLeaveNames || []).length > 0) {
            remoteWarnings.push(`ข้ามวันลาซ้ำในชีท: ${bundleRes.duplicateLeaveNames!.join(', ')}`);
          } else if (!bundleRes.leavesOk && newLeaveEntries.length > 0) {
            remoteWarnings.push('บันทึกวันลาแนบไม่สำเร็จ');
          }
          if ((bundleRes.duplicateOtNames || []).length > 0) {
            remoteWarnings.push(`ข้ามช่วยงานซ้ำในชีท: ${bundleRes.duplicateOtNames!.join(', ')}`);
          } else if (!bundleRes.otOk && newOtEntries.length > 0) {
            remoteWarnings.push('บันทึกรายการช่วยงานแนบไม่สำเร็จ');
          }

          if (remoteWarnings.length > 0) {
            showToast(`${baseSuccessMsg} (${remoteWarnings.join(' • ')})`, 'info');
          } else {
            showToast(`${baseSuccessMsg} (ยืนยันบันทึกลง Google Sheets แล้ว)`, 'success');
          }
          return true;
        }

        if (targetSheetId) {
          const token = await getAccessToken();
          if (!token) {
            showToast(
              'ไม่สามารถบันทึกลง Google Sheets ได้: ยังไม่ได้ตั้งค่า Web App URL (/exec) หรือยังไม่ได้เข้าสู่ระบบ Google',
              'error'
            );
            return false;
          }

          const wRes = await appendDailyWorkloadToSheetDetailed(token, targetSheetId, entries);
          if (!wRes.ok) {
            if (wRes.duplicateConflict) {
              await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
              showToast(
                wRes.error ||
                  `ไม่สามารถบันทึกซ้ำได้: ข้อมูล ${PREMIUM_CLINIC_GROUP} วันที่ ${formatThaiShortDate(primaryEntry.date)} กะเวลา "${primaryEntry.shift}" มีใน Google Sheets แล้ว`,
                'error'
              );
            } else {
              showToast(
                `บันทึกลง Google Sheets ผ่าน OAuth ไม่สำเร็จ: ${wRes.error || 'ตรวจสอบสิทธิ์การแก้ไขชีท'} (ข้อมูลยังอยู่ในแบบฟอร์ม กรุณากดบันทึกใหม่)`,
                'error'
              );
            }
            return false;
          }

          const confirmedLeaves: LeaveRecord[] = [];
          const oauthWarnings = [...warningParts];
          for (const lv of newLeaveEntries) {
            const lr = await appendLeaveToSheetDetailed(token, targetSheetId, lv);
            if (lr.ok) {
              confirmedLeaves.push(lv);
            } else if (lr.duplicateConflict) {
              oauthWarnings.push(`ข้ามวันลาซ้ำ: ${lv.staffName}`);
            } else {
              oauthWarnings.push(`บันทึกวันลาไม่สำเร็จ (${lv.staffName})`);
            }
          }

          const confirmedOt: OTAttendance[] = [];
          for (const otItem of newOtEntries) {
            const or = await appendOTToSheetDetailed(token, targetSheetId, otItem);
            if (or.ok) {
              confirmedOt.push(otItem);
            } else if (or.duplicateConflict) {
              oauthWarnings.push(`ข้ามช่วยงานซ้ำ: ${otItem.staffName}`);
            } else {
              oauthWarnings.push(`บันทึกรายการช่วยงานไม่สำเร็จ (${otItem.staffName})`);
            }
          }

          const localRecalc = commitBatchLocally(entries, confirmedLeaves, confirmedOt);
          if (localRecalc.updatedWorkloads.length > 0) {
            await updateSpecificWorkloadsViaOAuth({
              accessToken: token,
              spreadsheetId: targetSheetId,
              workloads: localRecalc.updatedWorkloads,
            });
          }
          await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });

          if (isServerBackendAvailable()) {
            void propagateServerMutation('addWorkloads', {
              workloads: entries,
              leaves: confirmedLeaves,
              ot: confirmedOt,
            });
          }

          if (oauthWarnings.length > 0) {
            showToast(`${baseSuccessMsg} (${oauthWarnings.join(' • ')})`, 'info');
          } else {
            showToast(`${baseSuccessMsg} (ยืนยันบันทึกลง Google Sheets แล้ว)`, 'success');
          }
          return true;
        }

        return false;
      });
    } finally {
      batchSlots.forEach((s) => savingWorkloadSlotsRef.current.delete(s));
    }
  };

  const recordAuditToSheet = async (auditEntry: AuditLogEntry) => {
    const gasUrl = (dbRef.current.settings.gasUrl || '').trim();
    if (gasUrl && unlockedAdminPinRef.current) {
      const ok = await appendAuditViaAppsScript(gasUrl, unlockedAdminPinRef.current, auditEntry);
      if (ok) return;
    }
    const token = await getAccessToken();
    if (token && dbRef.current.settings.spreadsheetId) {
      await appendAuditLogToSheet(token, dbRef.current.settings.spreadsheetId, auditEntry);
    }
  };

  type TargetedAdminRowSpec = {
    action: 'updateWorkload' | 'deleteWorkload' | 'updateLeave' | 'deleteLeave' | 'updateOT' | 'deleteOT';
    target: DailyWorkload | LeaveRecord | OTAttendance;
    updated?: DailyWorkload | LeaveRecord | OTAttendance;
    insertIfMissing?: boolean;
    opSeq: number;
  };

  type TargetedAdminStaffSpec = {
    action: 'addStaff' | 'updateStaff' | 'deleteStaff';
    target?: StaffMember;
    updated?: StaffMember;
    previousStaffId?: string;
    propagateOt?: boolean;
    insertIfMissing?: boolean;
    otDirtyVer?: number | null;
    opSeq: number;
  };

  type TargetedAdminSettingsSpec = {
    changedEntries: Array<[string, string]>;
    opSeq: number;
  };

  type TargetedAdminMutationPayload =
    | TargetedAdminRowSpec
    | { staff: TargetedAdminStaffSpec }
    | { settings: TargetedAdminSettingsSpec };

  // Sequential direct Admin sync queue inside unified sheetOpQueue (writes to Sheet -> refreshes Web App & WebSocket viewers)
  const enqueueAdminSync = (
    table: 'workloads' | 'leaves' | 'ot' | 'staff' | 'settings',
    expectedDirtyVersion: number,
    auditEntry?: AuditLogEntry,
    targeted?: TargetedAdminMutationPayload,
    recalcOptions?: { affectedDates?: string[]; updatedWorkloads?: DailyWorkload[] }
  ) => {
    const targetedRow =
      targeted && 'action' in targeted && 'target' in targeted && !('staff' in targeted)
        ? (targeted as TargetedAdminRowSpec)
        : undefined;
    const targetedStaff =
      targeted && 'staff' in targeted ? targeted.staff : undefined;
    const targetedSettings =
      targeted && 'settings' in targeted ? targeted.settings : undefined;

    const pushOAuthRecalcIfNeeded = async (token: string, spreadsheetId: string) => {
      const updatedList = recalcOptions?.updatedWorkloads || [];
      if (updatedList.length > 0) {
        await updateSpecificWorkloadsViaOAuth({
          accessToken: token,
          spreadsheetId,
          workloads: updatedList,
        });
      }
    };

    const ensureGasRecalcSynced = async (
      syncedDb: AppDatabase | undefined,
      targetGasUrl: string,
      opSeq?: number
    ): Promise<AppDatabase | undefined> => {
      if (!syncedDb) return undefined;
      const dates = recalcOptions?.affectedDates;
      if (!dates || dates.length === 0) return syncedDb;
      const postCheck = applyLocalRecalculationToDb(syncedDb, dates);
      if (postCheck.changedCount === 0) return syncedDb;
      const fixRes = await recalculateWorkloadsViaAppsScript({
        gasUrl: targetGasUrl,
        dates,
        db: postCheck.db,
      });
      if (fixRes.ok && fixRes.syncedDb && (opSeq === undefined || mutationSeqRef.current === opSeq)) {
        return applyLocalRecalculationToDb(fixRes.syncedDb, dates).db;
      }
      return postCheck.db;
    };

    void enqueueSheetOperation(async () => {
      adminWriteInFlightRef.current = true;
      try {
        const latestDb = dbRef.current;
        const targetGasUrl = (latestDb.settings.gasUrl || '').trim();
        const targetSheetId = (latestDb.settings.spreadsheetId || '').trim();
        const pin = unlockedAdminPinRef.current;

        if (targetedSettings && targetedSettings.changedEntries.length === 0) {
          clearSettingsDirty(expectedDirtyVersion);
          await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
          return;
        }

        if (targetGasUrl && pin) {
          // 1. Targeted single-row Workload / Leave / OT
          if (
            targetedRow &&
            auditEntry &&
            (table === 'workloads' || table === 'leaves' || table === 'ot')
          ) {
            const targetRes = await pushTargetedAdminRowMutationViaAppsScript({
              gasUrl: targetGasUrl,
              adminPin: pin,
              action: targetedRow.action,
              table,
              target: targetedRow.target,
              updated: targetedRow.updated,
              insertIfMissing: targetedRow.insertIfMissing,
              db: latestDb,
              auditEntry,
              expectedDirtyVersion,
            });

            const isDeleteAction = targetedRow.action.startsWith('delete');
            if (
              targetRes.syncedDb &&
              mutationSeqRef.current === targetedRow.opSeq &&
              (targetRes.ok || isDeleteAction)
            ) {
              const finalSyncedDb =
                (await ensureGasRecalcSynced(targetRes.syncedDb, targetGasUrl, targetedRow.opSeq)) ||
                targetRes.syncedDb;
              dbRef.current = finalSyncedDb;
              setDb(finalSyncedDb);
              lastSyncEpochRef.current = Date.now();
              setLastSyncedAt(formatSyncTime());
              await broadcastSyncedSnapshot(finalSyncedDb);
            }

            if (targetRes.ok) {
              lastSyncEpochRef.current = Date.now();
              setLastSyncedAt(formatSyncTime());
              return;
            }

            if (targetRes.notFound && isDeleteAction) {
              showToast(
                targetRes.error ||
                  'รายการนี้ถูกแก้ไขหรือลบจากเครื่องอื่นไปแล้ว ระบบซิงค์ข้อมูลล่าสุดให้แล้ว',
                'info'
              );
              return;
            }

            const token = await getAccessToken();
            if (token && targetSheetId) {
              const oauthRes = await pushTargetedAdminRowViaOAuth({
                accessToken: token,
                spreadsheetId: targetSheetId,
                action: targetedRow.action,
                table,
                target: targetedRow.target,
                updated: targetedRow.updated,
                insertIfMissing: targetedRow.insertIfMissing,
                auditEntry,
                expectedDirtyVersion,
              });
              if (oauthRes.ok) {
                await pushOAuthRecalcIfNeeded(token, targetSheetId);
                await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
                return;
              }
            }

            if (auditEntry) {
              await recordAuditToSheet(auditEntry);
            }
            showToast(
              `บันทึกในหน้าเว็บแล้ว แต่เขียนทับ Google Sheet ไม่สำเร็จ: ${targetRes.error || 'กรุณาตรวจสอบ Web App URL / Code.gs'}`,
              'error'
            );
            return;
          }

          // 2. Targeted single-row Staff_Master
          if (table === 'staff' && targetedStaff) {
            const staffRes = await pushTargetedAdminStaffMutationViaAppsScript({
              gasUrl: targetGasUrl,
              adminPin: pin,
              action: targetedStaff.action,
              target: targetedStaff.target,
              updated: targetedStaff.updated,
              previousStaffId: targetedStaff.previousStaffId,
              propagateOt: targetedStaff.propagateOt,
              insertIfMissing: targetedStaff.insertIfMissing,
              db: latestDb,
              auditEntry,
              expectedDirtyVersion,
              expectedOtDirtyVersion: targetedStaff.otDirtyVer,
            });

            if (staffRes.syncedDb && mutationSeqRef.current === targetedStaff.opSeq) {
              const finalSyncedDb =
                (await ensureGasRecalcSynced(staffRes.syncedDb, targetGasUrl, targetedStaff.opSeq)) ||
                staffRes.syncedDb;
              dbRef.current = finalSyncedDb;
              setDb(finalSyncedDb);
              lastSyncEpochRef.current = Date.now();
              setLastSyncedAt(formatSyncTime());
              await broadcastSyncedSnapshot(finalSyncedDb);
            }

            if (staffRes.ok) {
              lastSyncEpochRef.current = Date.now();
              setLastSyncedAt(formatSyncTime());
              return;
            }

            if (staffRes.notFound) {
              showToast(
                staffRes.error || 'ไม่พบรายชื่อบุคลากรเดิมใน Google Sheets ระบบซิงค์ข้อมูลล่าสุดให้แล้ว',
                'info'
              );
              return;
            }

            const token = await getAccessToken();
            if (token && targetSheetId) {
              const oauthRes = await pushTargetedStaffViaOAuth({
                accessToken: token,
                spreadsheetId: targetSheetId,
                action: targetedStaff.action,
                target: targetedStaff.target,
                updated: targetedStaff.updated,
                previousStaffId: targetedStaff.previousStaffId,
                propagateOt: targetedStaff.propagateOt,
                insertIfMissing: targetedStaff.insertIfMissing,
                auditEntry,
                expectedDirtyVersion,
                expectedOtDirtyVersion: targetedStaff.otDirtyVer,
              });
              if (oauthRes.ok) {
                await pushOAuthRecalcIfNeeded(token, targetSheetId);
                await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
                return;
              }
            }

            showToast(
              `บันทึกในหน้าเว็บแล้ว แต่เขียนทับ Google Sheet ไม่สำเร็จ: ${staffRes.error || 'กรุณาตรวจสอบ Web App URL / Code.gs'}`,
              'error'
            );
            return;
          }

          // 3. Targeted Settings key-only updates
          if (table === 'settings' && targetedSettings) {
            const settingsRes = await pushTargetedSettingsKeysViaAppsScript({
              gasUrl: targetGasUrl,
              adminPin: pin,
              changedEntries: targetedSettings.changedEntries,
              db: latestDb,
              auditEntry,
              expectedDirtyVersion,
            });

            if (settingsRes.syncedDb && mutationSeqRef.current === targetedSettings.opSeq) {
              const finalSyncedDb =
                (await ensureGasRecalcSynced(
                  settingsRes.syncedDb,
                  targetGasUrl,
                  targetedSettings.opSeq
                )) || settingsRes.syncedDb;
              dbRef.current = finalSyncedDb;
              setDb(finalSyncedDb);
              lastSyncEpochRef.current = Date.now();
              setLastSyncedAt(formatSyncTime());
              await broadcastSyncedSnapshot(finalSyncedDb);
            }

            if (settingsRes.ok) {
              lastSyncEpochRef.current = Date.now();
              setLastSyncedAt(formatSyncTime());
              return;
            }

            const token = await getAccessToken();
            if (token && targetSheetId) {
              const oauthRes = await pushTargetedSettingsKeysViaOAuth({
                accessToken: token,
                spreadsheetId: targetSheetId,
                changedEntries: targetedSettings.changedEntries,
                auditEntry,
                expectedDirtyVersion,
              });
              if (oauthRes.ok) {
                await pushOAuthRecalcIfNeeded(token, targetSheetId);
                await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
                return;
              }
            }

            showToast(
              `บันทึกการตั้งค่าแล้ว แต่เขียนทับ Google Sheet ไม่สำเร็จ: ${settingsRes.error || 'กรุณาตรวจสอบ Web App URL / Code.gs'}`,
              'error'
            );
            return;
          }

          // Fallback generic table push if called without targeted descriptor
          const gasRes = await pushAdminTableViaAppsScript({
            gasUrl: targetGasUrl,
            adminPin: pin,
            table,
            db: latestDb,
            auditEntry,
            expectedDirtyVersion,
          });
          if (gasRes.ok) {
            await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
            return;
          }

          const token = await getAccessToken();
          if (token && targetSheetId) {
            const oauthRes = await pushAdminTableViaOAuth({
              accessToken: token,
              spreadsheetId: targetSheetId,
              table,
              db: latestDb,
              auditEntry,
              expectedDirtyVersion,
            });
            if (oauthRes.ok) {
              await pushOAuthRecalcIfNeeded(token, targetSheetId);
              await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
              return;
            }
          }

          if (auditEntry) {
            await recordAuditToSheet(auditEntry);
          }
          showToast(
            `บันทึกในหน้าเว็บแล้ว แต่เขียนทับ Google Sheet ไม่สำเร็จ: ${gasRes.error || 'กรุณาตรวจสอบ Web App URL / Code.gs'}`,
            'error'
          );
          return;
        }

        if (targetSheetId) {
          const token = await getAccessToken();
          if (token) {
            let oauthRes: { ok: boolean; error?: string };
            if (targetedRow && (table === 'workloads' || table === 'leaves' || table === 'ot')) {
              oauthRes = await pushTargetedAdminRowViaOAuth({
                accessToken: token,
                spreadsheetId: targetSheetId,
                action: targetedRow.action,
                table,
                target: targetedRow.target,
                updated: targetedRow.updated,
                insertIfMissing: targetedRow.insertIfMissing,
                auditEntry,
                expectedDirtyVersion,
              });
            } else if (table === 'staff' && targetedStaff) {
              oauthRes = await pushTargetedStaffViaOAuth({
                accessToken: token,
                spreadsheetId: targetSheetId,
                action: targetedStaff.action,
                target: targetedStaff.target,
                updated: targetedStaff.updated,
                previousStaffId: targetedStaff.previousStaffId,
                propagateOt: targetedStaff.propagateOt,
                insertIfMissing: targetedStaff.insertIfMissing,
                auditEntry,
                expectedDirtyVersion,
                expectedOtDirtyVersion: targetedStaff.otDirtyVer,
              });
            } else if (table === 'settings' && targetedSettings) {
              oauthRes = await pushTargetedSettingsKeysViaOAuth({
                accessToken: token,
                spreadsheetId: targetSheetId,
                changedEntries: targetedSettings.changedEntries,
                auditEntry,
                expectedDirtyVersion,
              });
            } else {
              oauthRes = await pushAdminTableViaOAuth({
                accessToken: token,
                spreadsheetId: targetSheetId,
                table,
                db: latestDb,
                auditEntry,
                expectedDirtyVersion,
              });
            }
            if (oauthRes.ok) {
              await pushOAuthRecalcIfNeeded(token, targetSheetId);
              await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
              return;
            }
            showToast(`บันทึกทับ Google Sheet ไม่สำเร็จ: ${oauthRes.error || 'OAuth error'}`, 'error');
            return;
          }
        }

        if (auditEntry) {
          await recordAuditToSheet(auditEntry);
        }
      } finally {
        adminWriteInFlightRef.current = false;
      }
    });
  };

  // Handler: Update Daily Workload (Ops Admin: Unit or System, mandatory reason + timestamp)
  const handleUpdateWorkload = async (updated: DailyWorkload, reason: string) => {
    if (!isOpsAdmin) {
      showToast('การแก้ไขข้อมูลสงวนสิทธิ์เฉพาะแอดมินหน่วยงานหรือแอดมินระบบเท่านั้น', 'error');
      return;
    }
    const cleanReason = reason.trim();
    if (!cleanReason) return;
    const baseDb = dbRef.current;
    const nowIso = new Date().toISOString();
    const editedBy = adminOwnerName || 'ผู้ดูแลระบบ';
    const prevItem = baseDb.workloads.find(w => w.id === updated.id);

    const stamped: DailyWorkload = {
      ...updated,
      lastEditedAt: nowIso,
      lastEditReason: cleanReason,
      lastEditedBy: editedBy,
    };

    const stampedOffCount = getWorkloadOffDutyStaff(stamped).length;
    const stampedLabel = isOffDutyWorkload(stamped)
      ? `Off เวร (${getWorkloadOffDutyReason(stamped) || 'งดออกตรวจ'})`
      : `ผู้ป่วย ${getEffectiveTotalPt(stamped)} คน${
          stampedOffCount > 0 ? ` • Off เวรรายวัน ${stampedOffCount} คน` : ''
        }`;
    const summary = prevItem
      ? `${prevItem.clinic} (${formatThaiShortDate(prevItem.date)} • ${prevItem.shift}) ${
          isOffDutyWorkload(prevItem) ? 'Off เวร' : `ผู้ป่วย ${getEffectiveTotalPt(prevItem)}`
        } → ${stampedLabel}`
      : `${stamped.clinic} (${formatThaiShortDate(stamped.date)})`;

    const auditEntry: AuditLogEntry = {
      id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: nowIso,
      action: 'แก้ไขภาระงาน',
      targetName: stamped.clinic,
      summary,
      reason: cleanReason,
      editedBy,
    };

    const nextWorkloads = baseDb.workloads.map(w => w.id === stamped.id ? stamped : w);
    const affectedDates = Array.from(
      new Set(
        [prevItem?.date, stamped.date]
          .map((d) => normalizeWorkloadDateStr(d || ''))
          .filter(Boolean)
      )
    );
    const recalc = applyLocalRecalculationToDb(
      {
        ...baseDb,
        workloads: nextWorkloads,
        auditLogs: [auditEntry, ...(baseDb.auditLogs || [])],
      },
      affectedDates
    );
    const recalculatedStamped =
      recalc.db.workloads.find((w) => w.id === stamped.id) || stamped;

    const finalizeLocalUpdate = () => {
      const prevWasInOutbox = prevItem
        ? getPendingOutboxWorkloads().some(
            (w) => w.id === prevItem.id || getWorkloadKey(w) === getWorkloadKey(prevItem)
          )
        : false;
      if (prevItem) {
        removeWorkloadRecentlySaved(prevItem);
        if (prevWasInOutbox) {
          markWorkloadOutboxSynced([prevItem]);
        }
        const oldKey = getWorkloadKey(prevItem);
        const newKey = getWorkloadKey(stamped);
        if (oldKey !== newKey && !nextWorkloads.some(w => getWorkloadKey(w) === oldKey)) {
          recordDeletedWorkloadTombstone(prevItem);
        }
      }
      clearWorkloadTombstone(stamped);
      markWorkloadsRecentlySaved([stamped]);
      mutationSeqRef.current += 1;
      const opSeq = mutationSeqRef.current;
      dbRef.current = recalc.db;
      setDb(recalc.db);
      return opSeq;
    };

    if (isSupabasePrimaryActive(baseDb.settings)) {
      await enqueueSheetOperation(async () => {
        adminWriteInFlightRef.current = true;
        try {
          const latestDb = dbRef.current;
          const sbCfg = resolveSupabaseConfig(latestDb.settings);
          const premSubs =
            latestDb.settings.premiumSubClinics && latestDb.settings.premiumSubClinics.length > 0
              ? latestDb.settings.premiumSubClinics
              : [...DEFAULT_PREMIUM_SUB_CLINICS];
          const toUpsert = recalc.updatedWorkloads.some((w) => w.id === recalculatedStamped.id)
            ? recalc.updatedWorkloads
            : [recalculatedStamped, ...recalc.updatedWorkloads];

          const upRes = await upsertSupabaseWorkloadsById(sbCfg, toUpsert, premSubs);
          if (!upRes.ok) {
            if (upRes.duplicateConflict) {
              await syncFromSupabaseNow({ silent: true, ignoreSeqGuard: true });
            }
            showToast(
              `แก้ไขข้อมูลใน Supabase ไม่สำเร็จ: ${upRes.error || 'ตรวจสอบการเชื่อมต่อ'}`,
              'error'
            );
            return;
          }

          await appendSupabaseAuditLogs(sbCfg, [auditEntry]);
          finalizeLocalUpdate();
          lastSyncEpochRef.current = Date.now();
          setLastSyncedAt(formatSyncTime());
          if (isServerBackendAvailable()) {
            void propagateServerMutation('updateWorkload', {
              target: prevItem,
              updated: recalculatedStamped,
              auditEntry,
            });
          }
          showToast(
            `อัปเดตข้อมูลภาระงานห้องตรวจ ${updated.clinic} ใน Supabase พร้อมบันทึกเหตุผลแล้ว`,
            'success'
          );
        } finally {
          adminWriteInFlightRef.current = false;
        }
      });
      return;
    }

    enqueuePendingOutboxAuditLogs([auditEntry]);
    const opSeq = finalizeLocalUpdate();
    const dirtyVer = markWorkloadsDirty();
    void propagateServerMutation('updateWorkload', {
      target: prevItem,
      updated: recalculatedStamped,
      auditEntry,
    });
    showToast(`อัปเดตข้อมูลภาระงานห้องตรวจ ${updated.clinic} พร้อมบันทึกเหตุผลแล้ว`, 'success');
    enqueueAdminSync(
      'workloads',
      dirtyVer,
      auditEntry,
      prevItem
        ? {
            action: 'updateWorkload',
            target: prevItem,
            updated: recalculatedStamped,
            insertIfMissing: true,
            opSeq,
          }
        : undefined,
      {
        affectedDates: recalc.affectedDates.length > 0 ? recalc.affectedDates : affectedDates,
        updatedWorkloads: recalc.updatedWorkloads,
      }
    );
  };

  // Handler: Adjust Saved Patient Counts (Accessible by General Users & Admins — staffing/metadata locked, updates single row in-place)
  const handleAdjustWorkloadPatients = async (
    target: DailyWorkload,
    patch: AdjustPatientPatch,
    adjusterName: string,
    reason: string
  ): Promise<boolean> => {
    const cleanAdjuster = adjusterName.trim();
    const cleanReason = reason.trim();
    if (!cleanAdjuster) {
      showToast('กรุณาระบุชื่อผู้ปรับยอดผู้ป่วย', 'error');
      return false;
    }
    if (!cleanReason) {
      showToast('กรุณาระบุเหตุผลการปรับยอดผู้ป่วย', 'error');
      return false;
    }

    const baseDb = dbRef.current;
    const prevItem =
      baseDb.workloads.find(
        (w) =>
          w.id === target.id ||
          getWorkloadKey(w) === getWorkloadKey(target) ||
          getWorkloadSlotKey(w) === getWorkloadSlotKey(target)
      ) || target;

    if (
      isOffDutyWorkload(prevItem) ||
      prevItem.recordType === 'PREMIUM_POOL' ||
      isPremiumPoolClinicName(prevItem.clinic)
    ) {
      showToast('รายการ Off เวร หรือแถวกำลังคนรวม ไม่อนุญาตให้ปรับยอดผู้ป่วยทั่วไป', 'error');
      return false;
    }

    const isRef = isReferralWorkload(prevItem);
    const nextRefData =
      isRef && patch.referralData ? normalizeReferralData(patch.referralData) : prevItem.referralData;
    const nextAdult = isRef && nextRefData
      ? getReferralTotalCount(nextRefData)
      : Math.max(0, Math.round(Number(patch.adultPt || 0)));
    const nextChild = isRef
      ? 0
      : Math.max(0, Math.round(Number(patch.childPt || 0)));
    const nextTotal = isRef && nextRefData
      ? getReferralTotalCount(nextRefData)
      : Math.max(Math.round(Number(patch.totalPt || 0)), nextAdult + nextChild);
    const nextAdmit = isRef && nextRefData
      ? getReferralAdmitCount(nextRefData)
      : Math.max(0, Math.round(Number(patch.admit || 0)));

    const existingOffStaff = getWorkloadOffDutyStaff(prevItem);
    const nextNote =
      isRef && nextRefData
        ? formatWorkloadNoteForSheet(
            stripAllWorkloadTagsFromNote(prevItem.note),
            nextRefData,
            existingOffStaff.length > 0 ? { offDutyStaff: existingOffStaff } : undefined
          )
        : prevItem.note;

    const nowIso = new Date().toISOString();
    const stamped: DailyWorkload = {
      ...prevItem,
      adultPt: nextAdult,
      childPt: nextChild,
      totalPt: nextTotal,
      admit: nextAdmit,
      ...(isRef && nextRefData ? { referralData: nextRefData, note: nextNote } : {}),
      lastEditedAt: nowIso,
      lastEditReason: cleanReason,
      lastEditedBy: cleanAdjuster,
    };

    const oldTotal = getEffectiveTotalPt(prevItem);
    const oldAdmit = Number(prevItem.admit || 0);
    const deltaPt = nextTotal - oldTotal;
    const deltaLabel = deltaPt > 0 ? `+${deltaPt}` : deltaPt < 0 ? `${deltaPt}` : '±0';
    const summary = `${prevItem.clinic} (${formatThaiShortDate(prevItem.date)} • ${prevItem.shift}) ผู้ป่วย ${oldTotal} → ${nextTotal} คน (${deltaLabel})${
      oldAdmit !== nextAdmit ? `, Admit ${oldAdmit} → ${nextAdmit}` : ''
    }`;

    const auditEntry: AuditLogEntry = {
      id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: nowIso,
      action: 'ปรับยอดผู้ป่วย',
      targetName: stamped.clinic,
      summary,
      reason: cleanReason,
      editedBy: cleanAdjuster,
    };

    const applyCommittedAdjustment = (syncedOverride?: AppDatabase) => {
      const current = dbRef.current;
      const nextWorkloads = current.workloads.some((w) => w.id === prevItem.id)
        ? current.workloads.map((w) => (w.id === prevItem.id ? stamped : w))
        : [stamped, ...current.workloads];
      const prevWasInOutbox = getPendingOutboxWorkloads().some(
        (w) => w.id === prevItem.id || getWorkloadKey(w) === getWorkloadKey(prevItem)
      );
      removeWorkloadRecentlySaved(prevItem);
      if (prevWasInOutbox) {
        markWorkloadOutboxSynced([prevItem]);
        enqueuePendingOutboxWorkloads([stamped]);
      }
      const oldKey = getWorkloadKey(prevItem);
      const newKey = getWorkloadKey(stamped);
      if (oldKey !== newKey && !nextWorkloads.some((w) => getWorkloadKey(w) === oldKey)) {
        recordDeletedWorkloadTombstone(prevItem);
      }
      clearWorkloadTombstone(stamped);
      markWorkloadsRecentlySaved([stamped]);
      mutationSeqRef.current += 1;

      const finalDb: AppDatabase = syncedOverride || {
        ...current,
        workloads: nextWorkloads,
        auditLogs: [auditEntry, ...(current.auditLogs || [])],
      };
      dbRef.current = finalDb;
      setDb(finalDb);
      if (syncedOverride) {
        lastSyncEpochRef.current = Date.now();
        setLastSyncedAt(formatSyncTime());
      }
    };

    const initialGasUrl = (baseDb.settings.gasUrl || '').trim();
    const initialSheetId = (baseDb.settings.spreadsheetId || '').trim();
    const isSupabaseMode = isSupabasePrimaryActive(baseDb.settings);

    if (!isSupabaseMode && !initialGasUrl && !initialSheetId) {
      enqueuePendingOutboxAuditLogs([auditEntry]);
      applyCommittedAdjustment();
      if (isServerBackendAvailable()) {
        void propagateServerMutation('adjustWorkloadPatients', {
          target: prevItem,
          updated: stamped,
          auditEntry,
        });
      }
      showToast(`ปรับยอดผู้ป่วย ${stamped.clinic} เป็น ${nextTotal} คน (${deltaLabel}) เรียบร้อยแล้ว`, 'success');
      return true;
    }

    if (isSupabaseMode) {
      return await enqueueSheetOperation(async () => {
        const latestDb = dbRef.current;
        const sbCfg = resolveSupabaseConfig(latestDb.settings);
        const premSubs =
          latestDb.settings.premiumSubClinics && latestDb.settings.premiumSubClinics.length > 0
            ? latestDb.settings.premiumSubClinics
            : [...DEFAULT_PREMIUM_SUB_CLINICS];
        const upRes = await upsertSupabaseWorkloadsById(sbCfg, [stamped], premSubs);
        if (!upRes.ok) {
          showToast(
            `ปรับยอดผู้ป่วยใน Supabase ไม่สำเร็จ: ${upRes.error || 'ตรวจสอบการเชื่อมต่อ'}`,
            'error'
          );
          return false;
        }
        await appendSupabaseAuditLogs(sbCfg, [auditEntry]);
        applyCommittedAdjustment();
        lastSyncEpochRef.current = Date.now();
        setLastSyncedAt(formatSyncTime());
        if (isServerBackendAvailable()) {
          void propagateServerMutation('adjustWorkloadPatients', {
            target: prevItem,
            updated: stamped,
            auditEntry,
          });
        }
        showToast(
          `ปรับยอดผู้ป่วย ${stamped.clinic} เป็น ${nextTotal} คน (${deltaLabel}) ใน Supabase แล้ว`,
          'success'
        );
        return true;
      });
    }

    return await enqueueSheetOperation(async () => {
      await waitForInFlightWorkloadAppends();
      const latestDb = dbRef.current;
      const targetGasUrl = (latestDb.settings.gasUrl || '').trim();
      const targetSheetId = (latestDb.settings.spreadsheetId || '').trim();
      const pin = unlockedAdminPinRef.current;

      const candidateWorkloads = latestDb.workloads.some((w) => w.id === prevItem.id)
        ? latestDb.workloads.map((w) => (w.id === prevItem.id ? stamped : w))
        : [stamped, ...latestDb.workloads];
      const candidateDb: AppDatabase = {
        ...latestDb,
        workloads: candidateWorkloads,
        auditLogs: [auditEntry, ...(latestDb.auditLogs || [])],
      };

      let lastErrMsg = '';

      if (targetGasUrl) {
        const adjRes = await pushPublicWorkloadPatientAdjustmentViaAppsScript({
          gasUrl: targetGasUrl,
          target: prevItem,
          updated: stamped,
          db: candidateDb,
          auditEntry,
        });

        if (adjRes.ok) {
          applyCommittedAdjustment(adjRes.syncedDb);
          if (adjRes.syncedDb) {
            await broadcastSyncedSnapshot(adjRes.syncedDb, 'gas');
          }
          if (isServerBackendAvailable()) {
            void propagateServerMutation('adjustWorkloadPatients', {
              target: prevItem,
              updated: stamped,
              auditEntry,
            });
          }
          showToast(
            `ปรับยอดผู้ป่วย ${stamped.clinic} เป็น ${nextTotal} คน (${deltaLabel}) ลง Google Sheets สำเร็จ`,
            'success'
          );
          return true;
        }

        if (adjRes.notFound) {
          if (adjRes.syncedDb) {
            dbRef.current = adjRes.syncedDb;
            setDb(adjRes.syncedDb);
            lastSyncEpochRef.current = Date.now();
            setLastSyncedAt(formatSyncTime());
            await broadcastSyncedSnapshot(adjRes.syncedDb, 'gas');
          }
          showToast(
            adjRes.error || 'ไม่พบรายการเดิมใน Google Sheets ระบบซิงค์ข้อมูลล่าสุดให้แล้ว',
            'error'
          );
          return false;
        }

        if (adjRes.unsupportedAction && isAdmin && pin) {
          const adminFallbackRes = await pushTargetedAdminRowMutationViaAppsScript({
            gasUrl: targetGasUrl,
            adminPin: pin,
            action: 'updateWorkload',
            table: 'workloads',
            target: prevItem,
            updated: stamped,
            db: candidateDb,
            auditEntry,
            insertIfMissing: false,
          });
          if (adminFallbackRes.ok) {
            applyCommittedAdjustment(adminFallbackRes.syncedDb);
            if (adminFallbackRes.syncedDb) {
              await broadcastSyncedSnapshot(adminFallbackRes.syncedDb, 'gas');
            }
            if (isServerBackendAvailable()) {
              void propagateServerMutation('adjustWorkloadPatients', {
                target: prevItem,
                updated: stamped,
                auditEntry,
              });
            }
            showToast(
              `ปรับยอดผู้ป่วย ${stamped.clinic} เป็น ${nextTotal} คน (${deltaLabel}) ลง Google Sheets สำเร็จ`,
              'success'
            );
            return true;
          }
          if (adminFallbackRes.error) lastErrMsg = adminFallbackRes.error;
        }

        if (adjRes.error) lastErrMsg = adjRes.error;
      }

      if (targetSheetId) {
        const token = await getAccessToken();
        if (token) {
          const oauthRes = await pushTargetedAdminRowViaOAuth({
            accessToken: token,
            spreadsheetId: targetSheetId,
            action: 'updateWorkload',
            table: 'workloads',
            target: prevItem,
            updated: stamped,
            insertIfMissing: false,
            auditEntry,
          });
          if (oauthRes.ok) {
            applyCommittedAdjustment();
            await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
            if (isServerBackendAvailable()) {
              void propagateServerMutation('adjustWorkloadPatients', {
                target: prevItem,
                updated: stamped,
                auditEntry,
              });
            }
            showToast(
              `ปรับยอดผู้ป่วย ${stamped.clinic} เป็น ${nextTotal} คน (${deltaLabel}) ลง Google Sheets สำเร็จ`,
              'success'
            );
            return true;
          }
          if (oauthRes.error) lastErrMsg = oauthRes.error;
        } else if (!targetGasUrl) {
          lastErrMsg = 'ยังไม่ได้ตั้งค่า Web App URL (/exec) หรือเข้าสู่ระบบ Google (OAuth)';
        }
      }

      showToast(
        `ปรับยอดผู้ป่วยลง Google Sheets ไม่สำเร็จ: ${lastErrMsg || 'กรุณาตรวจสอบการเชื่อมต่อ / Web App URL (/exec)'} (ข้อมูลเดิมยังไม่เปลี่ยนแปลง กรุณากดบันทึกใหม่)`,
        'error'
      );
      return false;
    });
  };

  // Handler: Delete Daily Workload (Ops Admin: Unit or System, mandatory reason + timestamp)
  const handleDeleteWorkload = async (id: string, reason: string) => {
    if (!isOpsAdmin) {
      showToast('การลบข้อมูลสงวนสิทธิ์เฉพาะแอดมินหน่วยงานหรือแอดมินระบบเท่านั้น', 'error');
      return;
    }
    const cleanReason = reason.trim();
    if (!cleanReason) return;
    const baseDb = dbRef.current;
    const target = baseDb.workloads.find(w => w.id === id);
    const nowIso = new Date().toISOString();
    const editedBy = adminOwnerName || 'ผู้ดูแลระบบ';

    const auditEntry: AuditLogEntry = {
      id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: nowIso,
      action: 'ลบภาระงาน',
      targetName: target?.clinic || 'ไม่ระบุห้องตรวจ',
      summary: target
        ? `${target.clinic} (${formatThaiShortDate(target.date)} • ${target.shift}) ผู้ป่วย ${getEffectiveTotalPt(target)} คน`
        : `รหัสรายการ ${id}`,
      reason: cleanReason,
      editedBy,
    };

    const nextWorkloads = baseDb.workloads.filter(w => w.id !== id);
    const finalizeLocalDelete = () => {
      if (target) {
        removeWorkloadRecentlySaved(target);
        markWorkloadOutboxSynced([target]);
        const targetKey = getWorkloadKey(target);
        if (!nextWorkloads.some(w => getWorkloadKey(w) === targetKey)) {
          recordDeletedWorkloadTombstone(target);
        }
      }
      mutationSeqRef.current += 1;
      const opSeq = mutationSeqRef.current;
      const nextDb = {
        ...baseDb,
        workloads: nextWorkloads,
        auditLogs: [auditEntry, ...(baseDb.auditLogs || [])],
      };
      dbRef.current = nextDb;
      setDb(nextDb);
      return opSeq;
    };

    if (isSupabasePrimaryActive(baseDb.settings)) {
      await enqueueSheetOperation(async () => {
        adminWriteInFlightRef.current = true;
        try {
          const sbCfg = resolveSupabaseConfig(dbRef.current.settings);
          const delRes = await deleteSupabaseWorkload(sbCfg, id);
          if (!delRes.ok) {
            showToast(
              `ลบข้อมูลใน Supabase ไม่สำเร็จ: ${delRes.error || 'ตรวจสอบการเชื่อมต่อ'}`,
              'error'
            );
            return;
          }
          await appendSupabaseAuditLogs(sbCfg, [auditEntry]);
          finalizeLocalDelete();
          lastSyncEpochRef.current = Date.now();
          setLastSyncedAt(formatSyncTime());
          if (isServerBackendAvailable()) {
            void propagateServerMutation('deleteWorkload', {
              id,
              target,
              auditEntry,
            });
          }
          showToast('ลบรายการภาระงานใน Supabase พร้อมบันทึกเหตุผลเรียบร้อยแล้ว', 'info');
        } finally {
          adminWriteInFlightRef.current = false;
        }
      });
      return;
    }

    enqueuePendingOutboxAuditLogs([auditEntry]);
    const opSeq = finalizeLocalDelete();
    const dirtyVer = markWorkloadsDirty();
    void propagateServerMutation('deleteWorkload', {
      id,
      target,
      auditEntry,
    });
    showToast('ลบรายการภาระงานพร้อมบันทึกเหตุผลเรียบร้อยแล้ว', 'info');
    enqueueAdminSync(
      'workloads',
      dirtyVer,
      auditEntry,
      target ? { action: 'deleteWorkload', target, opSeq } : undefined
    );
  };

  // Handler: Save Leave (Data Entry: allowed via GAS or OAuth)
  const handleSaveLeave = async (leave: LeaveRecord): Promise<boolean> => {
    const cleanName = normalizeStaffNameKey(leave.staffName);
    const lStart = normalizeLeaveDateStr(leave.startDate);
    const lEnd = normalizeLeaveDateStr(leave.endDate || leave.startDate) || lStart;
    const normalizedLeave: LeaveRecord = {
      ...leave,
      staffName: cleanName,
      startDate: lStart <= lEnd ? lStart : lEnd,
      endDate: lStart <= lEnd ? lEnd : lStart,
    };
    const slotKey = getLeaveKey(normalizedLeave);

    if (savingLeaveSlotsRef.current.has(slotKey)) {
      showToast(`กำลังบันทึกข้อมูลวันลาของ ${cleanName} อยู่ กรุณารอสักครู่ (ป้องกันการบันทึกซ้ำ)`, 'info');
      return false;
    }

    if (!hasValidLeaveReason(normalizedLeave.leaveType, normalizedLeave.note)) {
      showToast(
        `กรุณาระบุเหตุผลการลา สำหรับ "${normalizedLeave.leaveType}" ก่อนบันทึก (บังคับใส่เหตุผลทุกครั้ง ยกเว้นลาพักผ่อน)`,
        'error'
      );
      return false;
    }

    const conflict = dbRef.current.leaves.find(existing =>
      isLeaveDuplicateConflict(existing, normalizedLeave)
    );
    if (conflict) {
      showToast(
        `ไม่สามารถบันทึกซ้ำได้: ${cleanName} มีรายการ "${conflict.leaveType}" ในวันที่ซ้ำซ้อน (${formatThaiLeaveRange(conflict.startDate, conflict.endDate)}) อยู่ในฐานข้อมูลแล้ว`,
        'error'
      );
      return false;
    }

    savingLeaveSlotsRef.current.add(slotKey);
    try {
      const commitLeaveLocally = (lv: LeaveRecord) => {
        clearLeaveTombstone(lv);
        markLeavesRecentlySaved([lv]);
        mutationSeqRef.current += 1;
        const baseDb = dbRef.current;
        const candidateDb: AppDatabase = {
          ...baseDb,
          leaves: deduplicateLeaves([lv, ...baseDb.leaves]),
        };
        const affectedDates = collectAffectedDatesForLeaveRanges(candidateDb.workloads, [lv]);
        const recalc = applyLocalRecalculationToDb(candidateDb, affectedDates);
        dbRef.current = recalc.db;
        setDb(recalc.db);
        return recalc;
      };

      const initialGasUrl = (dbRef.current.settings.gasUrl || '').trim();
      const initialSheetId = (dbRef.current.settings.spreadsheetId || '').trim();
      const isSupabaseMode = isSupabasePrimaryActive(dbRef.current.settings);

      if (!isSupabaseMode && !initialGasUrl && !initialSheetId) {
        commitLeaveLocally(normalizedLeave);
        if (isServerBackendAvailable()) {
          void propagateServerMutation('addLeave', { leave: normalizedLeave });
        }
        showToast(`บันทึกวันลา ${normalizedLeave.staffName} สำเร็จ!`, 'success');
        return true;
      }

      if (isSupabaseMode) {
        return await enqueueSheetOperation(async () => {
          const latestDb = dbRef.current;
          const sbCfg = resolveSupabaseConfig(latestDb.settings);
          const premSubs =
            latestDb.settings.premiumSubClinics && latestDb.settings.premiumSubClinics.length > 0
              ? latestDb.settings.premiumSubClinics
              : [...DEFAULT_PREMIUM_SUB_CLINICS];

          const lRes = await insertSupabaseLeaves(sbCfg, [normalizedLeave]);
          if (!lRes.ok) {
            if (lRes.duplicateConflict) {
              await syncFromSupabaseNow({ silent: true, ignoreSeqGuard: true });
              showToast(
                lRes.error ||
                  `ไม่สามารถบันทึกซ้ำได้: ${cleanName} มีประวัติการลาในวันที่ซ้ำซ้อนอยู่ใน Supabase แล้ว`,
                'error'
              );
            } else {
              showToast(
                `บันทึกวันลาลง Supabase ไม่สำเร็จ: ${lRes.error || 'ตรวจสอบการเชื่อมต่อ'} (ข้อมูลยังอยู่ในแบบฟอร์ม กรุณากดบันทึกใหม่)`,
                'error'
              );
            }
            return false;
          }

          const localRecalc = commitLeaveLocally(normalizedLeave);
          if (localRecalc.updatedWorkloads.length > 0) {
            await syncSupabaseRecalcAndAudit({
              cfg: sbCfg,
              updatedWorkloads: localRecalc.updatedWorkloads,
              premiumSubClinics: premSubs,
            });
          }

          lastSyncEpochRef.current = Date.now();
          setLastSyncedAt(formatSyncTime());
          if (isServerBackendAvailable()) {
            void propagateServerMutation('addLeave', { leave: normalizedLeave });
          }
          showToast(`บันทึกวันลา ${normalizedLeave.staffName} ลง Supabase สำเร็จ!`, 'success');
          return true;
        });
      }

      return await enqueueSheetOperation(async () => {
        const targetGasUrl = (dbRef.current.settings.gasUrl || '').trim();
        const targetSheetId = (dbRef.current.settings.spreadsheetId || '').trim();

        if (targetGasUrl) {
          const appendRes = await appendViaAppsScriptDetailed(
            targetGasUrl,
            'appendLeave',
            normalizedLeave,
            { includeReadAll: true }
          );
          if (!appendRes.ok) {
            if (appendRes.duplicateConflict) {
              if (appendRes.readAll) {
                await applyReadAllResponse(appendRes.readAll, targetGasUrl);
              } else {
                await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
              }
              showToast(
                appendRes.error ||
                  `ไม่สามารถบันทึกซ้ำได้: ${cleanName} มีประวัติการลาในวันที่ซ้ำซ้อนอยู่ใน Google Sheets แล้ว`,
                'error'
              );
            } else {
              showToast(
                `บันทึกวันลาลง Google Sheets ไม่สำเร็จ: ${appendRes.error || 'ตรวจสอบการเชื่อมต่อ'} (ข้อมูลยังอยู่ในแบบฟอร์ม กรุณากดบันทึกใหม่)`,
                'error'
              );
            }
            return false;
          }

          clearLeaveTombstone(normalizedLeave);
          markLeavesRecentlySaved([normalizedLeave]);
          mutationSeqRef.current += 1;

          if (appendRes.readAll) {
            await applyReadAllResponse(appendRes.readAll, targetGasUrl);
          } else {
            const localRecalc = commitLeaveLocally(normalizedLeave);
            if (localRecalc.affectedDates.length > 0) {
              await recalculateWorkloadsViaAppsScript({
                gasUrl: targetGasUrl,
                dates: localRecalc.affectedDates,
                db: localRecalc.db,
              });
            }
            await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
          }
          if (isServerBackendAvailable()) {
            void propagateServerMutation('addLeave', { leave: normalizedLeave });
          }
          showToast(
            `บันทึกวันลา ${normalizedLeave.staffName} ลง Google Sheets สำเร็จ!`,
            'success'
          );
          return true;
        }

        if (targetSheetId) {
          const token = await getAccessToken();
          if (!token) {
            showToast(
              'ไม่สามารถบันทึกวันลาลง Google Sheets ได้: ยังไม่ได้ตั้งค่า Web App URL (/exec) หรือยังไม่ได้เข้าสู่ระบบ Google',
              'error'
            );
            return false;
          }
          const oauthRes = await appendLeaveToSheetDetailed(token, targetSheetId, normalizedLeave);
          if (!oauthRes.ok) {
            if (oauthRes.duplicateConflict) {
              await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
              showToast(
                oauthRes.error ||
                  `ไม่สามารถบันทึกซ้ำได้: ${cleanName} มีประวัติการลาในวันที่ซ้ำซ้อนอยู่ใน Google Sheets แล้ว`,
                'error'
              );
            } else {
              showToast(
                `บันทึกวันลาลง Google Sheets ผ่าน OAuth ไม่สำเร็จ: ${oauthRes.error || 'OAuth error'} (ข้อมูลยังอยู่ในแบบฟอร์ม กรุณากดบันทึกใหม่)`,
                'error'
              );
            }
            return false;
          }
          const localRecalc = commitLeaveLocally(normalizedLeave);
          if (localRecalc.updatedWorkloads.length > 0) {
            await updateSpecificWorkloadsViaOAuth({
              accessToken: token,
              spreadsheetId: targetSheetId,
              workloads: localRecalc.updatedWorkloads,
            });
          }
          await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
          if (isServerBackendAvailable()) {
            void propagateServerMutation('addLeave', { leave: normalizedLeave });
          }
          showToast(
            `บันทึกวันลา ${normalizedLeave.staffName} ลง Google Sheets สำเร็จ!`,
            'success'
          );
          return true;
        }

        return false;
      });
    } finally {
      savingLeaveSlotsRef.current.delete(slotKey);
    }
  };

  // Handler: Update Leave (Ops Admin: Unit or System, mandatory reason + timestamp)
  const handleUpdateLeave = async (updated: LeaveRecord, reason: string) => {
    if (!isOpsAdmin) {
      showToast('การแก้ไขวันลาสงวนสิทธิ์เฉพาะแอดมินหน่วยงานหรือแอดมินระบบเท่านั้น', 'error');
      return;
    }
    const cleanReason = reason.trim();
    if (!cleanReason) return;
    const baseDb = dbRef.current;
    const nowIso = new Date().toISOString();
    const editedBy = adminOwnerName || 'ผู้ดูแลระบบ';
    const prevItem = baseDb.leaves.find(l => l.id === updated.id);

    const normStart = normalizeLeaveDateStr(updated.startDate);
    const normEnd = normalizeLeaveDateStr(updated.endDate || updated.startDate) || normStart;
    const stamped: LeaveRecord = {
      ...updated,
      staffName: normalizeStaffNameKey(updated.staffName),
      startDate: normStart <= normEnd ? normStart : normEnd,
      endDate: normStart <= normEnd ? normEnd : normStart,
      lastEditedAt: nowIso,
      lastEditReason: cleanReason,
      lastEditedBy: editedBy,
    };

    if (!hasValidLeaveReason(stamped.leaveType, stamped.note)) {
      showToast(
        `กรุณาระบุเหตุผลการลา สำหรับ "${stamped.leaveType}" ก่อนบันทึกแก้ไข (บังคับใส่เหตุผลทุกครั้ง ยกเว้นลาพักผ่อน)`,
        'error'
      );
      return;
    }

    const updateConflict = baseDb.leaves.find((l) =>
      isLeaveDuplicateConflict(l, stamped, stamped.id)
    );
    if (updateConflict) {
      showToast(
        `ไม่สามารถบันทึกแก้ไขได้: ${stamped.staffName} มีประวัติ "${updateConflict.leaveType}" ในวันที่ซ้ำซ้อน (${formatThaiLeaveRange(updateConflict.startDate, updateConflict.endDate)}) อยู่ในระบบแล้ว`,
        'error'
      );
      return;
    }

    const prevDesc = prevItem
      ? `${prevItem.leaveType} ${prevItem.days} วัน (${formatThaiLeaveRange(prevItem.startDate, prevItem.endDate)})`
      : '';
    const nextDesc = `${stamped.leaveType} ${stamped.days} วัน (${formatThaiLeaveRange(stamped.startDate, stamped.endDate)})`;

    const auditEntry: AuditLogEntry = {
      id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: nowIso,
      action: 'แก้ไขวันลา',
      targetName: stamped.staffName,
      summary: prevDesc ? `${prevDesc} → ${nextDesc}` : nextDesc,
      reason: cleanReason,
      editedBy,
    };

    const nextLeaves = baseDb.leaves.map(l => l.id === stamped.id ? stamped : l);
    const candidateDb: AppDatabase = {
      ...baseDb,
      leaves: deduplicateLeaves(nextLeaves),
      auditLogs: [auditEntry, ...(baseDb.auditLogs || [])],
    };
    const affectedDates = collectAffectedDatesForLeaveRanges(candidateDb.workloads, [
      ...(prevItem ? [prevItem] : []),
      stamped,
    ]);
    const recalc = applyLocalRecalculationToDb(candidateDb, affectedDates);

    const finalizeLocalUpdate = () => {
      const prevWasInOutbox = prevItem
        ? getPendingOutboxLeaves().some(
            (l) => l.id === prevItem.id || getLeaveKey(l) === getLeaveKey(prevItem)
          )
        : false;
      if (prevItem) {
        removeLeaveRecentlySaved(prevItem);
        if (prevWasInOutbox) {
          markLeaveOutboxSynced([prevItem]);
        }
        const oldKey = getLeaveKey(prevItem);
        const newKey = getLeaveKey(stamped);
        if (oldKey !== newKey && !nextLeaves.some(l => getLeaveKey(l) === oldKey)) {
          recordDeletedLeaveTombstone(prevItem);
        }
      }
      clearLeaveTombstone(stamped);
      markLeavesRecentlySaved([stamped]);
      mutationSeqRef.current += 1;
      const opSeq = mutationSeqRef.current;
      dbRef.current = recalc.db;
      setDb(recalc.db);
      return opSeq;
    };

    if (isSupabasePrimaryActive(baseDb.settings)) {
      await enqueueSheetOperation(async () => {
        adminWriteInFlightRef.current = true;
        try {
          const latestDb = dbRef.current;
          const sbCfg = resolveSupabaseConfig(latestDb.settings);
          const premSubs =
            latestDb.settings.premiumSubClinics && latestDb.settings.premiumSubClinics.length > 0
              ? latestDb.settings.premiumSubClinics
              : [...DEFAULT_PREMIUM_SUB_CLINICS];
          const upRes = await upsertSupabaseLeaveById(sbCfg, stamped);
          if (!upRes.ok) {
            if (upRes.duplicateConflict) {
              await syncFromSupabaseNow({ silent: true, ignoreSeqGuard: true });
            }
            showToast(
              `แก้ไขวันลาใน Supabase ไม่สำเร็จ: ${upRes.error || 'ตรวจสอบการเชื่อมต่อ'}`,
              'error'
            );
            return;
          }
          await syncSupabaseRecalcAndAudit({
            cfg: sbCfg,
            updatedWorkloads: recalc.updatedWorkloads,
            auditEntries: [auditEntry],
            premiumSubClinics: premSubs,
          });
          finalizeLocalUpdate();
          lastSyncEpochRef.current = Date.now();
          setLastSyncedAt(formatSyncTime());
          if (isServerBackendAvailable()) {
            void propagateServerMutation('updateLeave', {
              target: prevItem,
              updated: stamped,
              auditEntry,
            });
          }
          showToast(`อัปเดตประวัติการลา ${stamped.staffName} ใน Supabase พร้อมบันทึกเหตุผลแล้ว`, 'success');
        } finally {
          adminWriteInFlightRef.current = false;
        }
      });
      return;
    }

    enqueuePendingOutboxAuditLogs([auditEntry]);
    const opSeq = finalizeLocalUpdate();
    const dirtyVer = markLeavesDirty();
    void propagateServerMutation('updateLeave', {
      target: prevItem,
      updated: stamped,
      auditEntry,
    });
    showToast(`อัปเดตประวัติการลา ${stamped.staffName} พร้อมบันทึกเหตุผลแล้ว`, 'success');
    enqueueAdminSync(
      'leaves',
      dirtyVer,
      auditEntry,
      prevItem
        ? {
            action: 'updateLeave',
            target: prevItem,
            updated: stamped,
            insertIfMissing: true,
            opSeq,
          }
        : undefined,
      { affectedDates, updatedWorkloads: recalc.updatedWorkloads }
    );
  };

  // Handler: Delete Leave (Ops Admin: Unit or System, mandatory reason + timestamp)
  const handleDeleteLeave = async (id: string, reason: string) => {
    if (!isOpsAdmin) {
      showToast('การลบวันลาสงวนสิทธิ์เฉพาะแอดมินหน่วยงานหรือแอดมินระบบเท่านั้น', 'error');
      return;
    }
    const cleanReason = reason.trim();
    if (!cleanReason) return;
    const baseDb = dbRef.current;
    const target = baseDb.leaves.find(l => l.id === id);
    const nowIso = new Date().toISOString();
    const editedBy = adminOwnerName || 'ผู้ดูแลระบบ';

    const auditEntry: AuditLogEntry = {
      id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: nowIso,
      action: 'ลบวันลา',
      targetName: target?.staffName || 'ไม่ระบุชื่อ',
      summary: target
        ? `${target.leaveType} ${target.days} วัน (${formatThaiLeaveRange(target.startDate, target.endDate)})`
        : `รหัสรายการ ${id}`,
      reason: cleanReason,
      editedBy,
    };

    const nextLeaves = baseDb.leaves.filter(l => l.id !== id);
    const candidateDb: AppDatabase = {
      ...baseDb,
      leaves: nextLeaves,
      auditLogs: [auditEntry, ...(baseDb.auditLogs || [])],
    };
    const affectedDates = target
      ? collectAffectedDatesForLeaveRanges(candidateDb.workloads, [target])
      : [];
    const recalc = applyLocalRecalculationToDb(candidateDb, affectedDates);

    const finalizeLocalDelete = () => {
      if (target) {
        removeLeaveRecentlySaved(target);
        markLeaveOutboxSynced([target]);
        const targetKey = getLeaveKey(target);
        if (!nextLeaves.some(l => getLeaveKey(l) === targetKey)) {
          recordDeletedLeaveTombstone(target);
        }
      }
      mutationSeqRef.current += 1;
      const opSeq = mutationSeqRef.current;
      dbRef.current = recalc.db;
      setDb(recalc.db);
      return opSeq;
    };

    if (isSupabasePrimaryActive(baseDb.settings)) {
      await enqueueSheetOperation(async () => {
        adminWriteInFlightRef.current = true;
        try {
          const latestDb = dbRef.current;
          const sbCfg = resolveSupabaseConfig(latestDb.settings);
          const premSubs =
            latestDb.settings.premiumSubClinics && latestDb.settings.premiumSubClinics.length > 0
              ? latestDb.settings.premiumSubClinics
              : [...DEFAULT_PREMIUM_SUB_CLINICS];
          const delRes = await deleteSupabaseLeave(sbCfg, id);
          if (!delRes.ok) {
            showToast(
              `ลบวันลาใน Supabase ไม่สำเร็จ: ${delRes.error || 'ตรวจสอบการเชื่อมต่อ'}`,
              'error'
            );
            return;
          }
          await syncSupabaseRecalcAndAudit({
            cfg: sbCfg,
            updatedWorkloads: recalc.updatedWorkloads,
            auditEntries: [auditEntry],
            premiumSubClinics: premSubs,
          });
          finalizeLocalDelete();
          lastSyncEpochRef.current = Date.now();
          setLastSyncedAt(formatSyncTime());
          if (isServerBackendAvailable()) {
            void propagateServerMutation('deleteLeave', {
              id,
              target,
              auditEntry,
            });
          }
          showToast('ลบประวัติการลาใน Supabase พร้อมบันทึกเหตุผลเรียบร้อยแล้ว', 'info');
        } finally {
          adminWriteInFlightRef.current = false;
        }
      });
      return;
    }

    enqueuePendingOutboxAuditLogs([auditEntry]);
    const opSeq = finalizeLocalDelete();
    const dirtyVer = markLeavesDirty();
    void propagateServerMutation('deleteLeave', {
      id,
      target,
      auditEntry,
    });
    showToast('ลบประวัติการลาพร้อมบันทึกเหตุผลเรียบร้อยแล้ว', 'info');
    enqueueAdminSync(
      'leaves',
      dirtyVer,
      auditEntry,
      target ? { action: 'deleteLeave', target, opSeq } : undefined,
      { affectedDates, updatedWorkloads: recalc.updatedWorkloads }
    );
  };

  // Handler: Save Batch OT (Data Entry: allowed via GAS or OAuth)
  const handleSaveBatchOT = async (records: OTAttendance[]): Promise<boolean> => {
    if (!records || records.length === 0) return false;
    const validRecords: OTAttendance[] = [];
    const duplicateNames: string[] = [];
    records.forEach(rec => {
      const dup =
        dbRef.current.ot.some(existing => isOtDuplicateConflict(existing, rec)) ||
        validRecords.some(existing => isOtDuplicateConflict(existing, rec));
      if (dup) {
        duplicateNames.push(rec.staffName);
      } else {
        validRecords.push(rec);
      }
    });
    if (validRecords.length === 0) {
      showToast(
        `ไม่สามารถบันทึก OT ซ้ำในวันและกะเวลาเดียวกันได้ (${duplicateNames.join(', ')})`,
        'error'
      );
      return false;
    }

    const commitOtLocally = (recs: OTAttendance[]) => {
      recs.forEach(clearOtTombstone);
      markOtRecentlySaved(recs);
      mutationSeqRef.current += 1;
      const baseDb = dbRef.current;
      const candidateDb: AppDatabase = {
        ...baseDb,
        ot: [...recs, ...baseDb.ot],
      };
      const affectedDates = Array.from(
        new Set(
          recs
            .filter((o) => isDaytimeOtShiftValue(o.shift))
            .map((o) => normalizeWorkloadDateStr(o.date))
            .filter(Boolean)
        )
      );
      const recalc = applyLocalRecalculationToDb(candidateDb, affectedDates);
      dbRef.current = recalc.db;
      setDb(recalc.db);
      return recalc;
    };

    const initialGasUrl = (dbRef.current.settings.gasUrl || '').trim();
    const initialSheetId = (dbRef.current.settings.spreadsheetId || '').trim();
    const isSupabaseMode = isSupabasePrimaryActive(dbRef.current.settings);

    if (!isSupabaseMode && !initialGasUrl && !initialSheetId) {
      commitOtLocally(validRecords);
      if (isServerBackendAvailable()) {
        void propagateServerMutation('addOt', { records: validRecords });
      }
      if (duplicateNames.length > 0) {
        showToast(
          `บันทึกเวรนอกเวลาจำนวน ${validRecords.length} คนสำเร็จ (ข้ามรายการซ้ำ: ${duplicateNames.join(', ')})`,
          'info'
        );
      } else {
        showToast(`บันทึกเวรนอกเวลาจำนวน ${validRecords.length} คน เรียบร้อยแล้ว!`, 'success');
      }
      return true;
    }

    if (isSupabaseMode) {
      return await enqueueSheetOperation(async () => {
        const latestDb = dbRef.current;
        const sbCfg = resolveSupabaseConfig(latestDb.settings);
        const premSubs =
          latestDb.settings.premiumSubClinics && latestDb.settings.premiumSubClinics.length > 0
            ? latestDb.settings.premiumSubClinics
            : [...DEFAULT_PREMIUM_SUB_CLINICS];

        const savedRecords: OTAttendance[] = [];
        const dupRemoteNames: string[] = [];
        let lastErr = '';

        const batchRes = await insertSupabaseOt(sbCfg, validRecords);
        if (batchRes.ok) {
          savedRecords.push(...validRecords);
        } else if (batchRes.duplicateConflict) {
          for (const rec of validRecords) {
            const oneRes = await insertSupabaseOt(sbCfg, [rec]);
            if (oneRes.ok) {
              savedRecords.push(rec);
            } else if (oneRes.duplicateConflict) {
              dupRemoteNames.push(rec.staffName);
            } else if (oneRes.error) {
              lastErr = oneRes.error;
            }
          }
        } else {
          lastErr = batchRes.error || 'ตรวจสอบการเชื่อมต่อ';
        }

        if (savedRecords.length === 0) {
          if (dupRemoteNames.length > 0 || batchRes.duplicateConflict) {
            await syncFromSupabaseNow({ silent: true, ignoreSeqGuard: true });
            showToast(
              `ไม่สามารถบันทึก OT ซ้ำในวันและกะเวลาเดียวกันได้ (${(dupRemoteNames.length > 0 ? dupRemoteNames : validRecords.map((r) => r.staffName)).join(', ')})`,
              'error'
            );
          } else {
            showToast(
              `บันทึกเวร OT ลง Supabase ไม่สำเร็จ: ${lastErr || 'ตรวจสอบการเชื่อมต่อ'} (ข้อมูลยังอยู่ในแบบฟอร์ม กรุณากดบันทึกใหม่)`,
              'error'
            );
          }
          return false;
        }

        const localRecalc = commitOtLocally(savedRecords);
        if (localRecalc.updatedWorkloads.length > 0) {
          await syncSupabaseRecalcAndAudit({
            cfg: sbCfg,
            updatedWorkloads: localRecalc.updatedWorkloads,
            premiumSubClinics: premSubs,
          });
        }

        lastSyncEpochRef.current = Date.now();
        setLastSyncedAt(formatSyncTime());
        if (isServerBackendAvailable()) {
          void propagateServerMutation('addOt', { records: savedRecords });
        }

        const allSkipped = [...duplicateNames, ...dupRemoteNames];
        if (allSkipped.length > 0) {
          showToast(
            `บันทึกเวรนอกเวลาจำนวน ${savedRecords.length} คน ลง Supabase สำเร็จ (ข้ามรายชื่อซ้ำ: ${allSkipped.join(', ')})`,
            'info'
          );
        } else {
          showToast(
            `บันทึกเวรนอกเวลาจำนวน ${savedRecords.length} คน ลง Supabase เรียบร้อยแล้ว!`,
            'success'
          );
        }
        return true;
      });
    }

    return await enqueueSheetOperation(async () => {
      const targetGasUrl = (dbRef.current.settings.gasUrl || '').trim();
      const targetSheetId = (dbRef.current.settings.spreadsheetId || '').trim();

      if (targetGasUrl) {
        const appendRes = await appendViaAppsScriptDetailed(
          targetGasUrl,
          'appendOT',
          validRecords,
          { includeReadAll: true }
        );
        if (!appendRes.ok) {
          if (appendRes.duplicateConflict) {
            if (appendRes.readAll) {
              await applyReadAllResponse(appendRes.readAll, targetGasUrl);
            } else {
              await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
            }
            showToast(
              appendRes.error ||
                `ไม่สามารถบันทึก OT ซ้ำในวันและกะเวลาเดียวกันได้ (${validRecords.map((r) => r.staffName).join(', ')})`,
              'error'
            );
          } else {
            showToast(
              `บันทึกเวร OT ลง Google Sheets ไม่สำเร็จ: ${appendRes.error || 'ตรวจสอบการเชื่อมต่อ'} (ข้อมูลยังอยู่ในแบบฟอร์ม กรุณากดบันทึกใหม่)`,
              'error'
            );
          }
          return false;
        }

        const dupRemoteSet = new Set(
          (appendRes.duplicateNames || []).map((n) => normalizeStaffNameKey(n))
        );
        const savedRecords = validRecords.filter(
          (r) => !dupRemoteSet.has(normalizeStaffNameKey(r.staffName))
        );
        const targetToCommit = savedRecords.length > 0 ? savedRecords : validRecords;

        targetToCommit.forEach(clearOtTombstone);
        markOtRecentlySaved(targetToCommit);
        mutationSeqRef.current += 1;

        if (appendRes.readAll) {
          await applyReadAllResponse(appendRes.readAll, targetGasUrl);
        } else {
          const localRecalc = commitOtLocally(targetToCommit);
          if (localRecalc.affectedDates.length > 0) {
            await recalculateWorkloadsViaAppsScript({
              gasUrl: targetGasUrl,
              dates: localRecalc.affectedDates,
              db: localRecalc.db,
            });
          }
          await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
        }
        if (isServerBackendAvailable()) {
          void propagateServerMutation('addOt', { records: targetToCommit });
        }

        const allSkipped = [...duplicateNames, ...(appendRes.duplicateNames || [])];
        if (allSkipped.length > 0) {
          showToast(
            `บันทึกเวรนอกเวลาจำนวน ${targetToCommit.length} คน ลง Google Sheets สำเร็จ (ข้ามรายชื่อซ้ำ: ${allSkipped.join(', ')})`,
            'info'
          );
        } else {
          showToast(
            `บันทึกเวรนอกเวลาจำนวน ${targetToCommit.length} คน ลง Google Sheets เรียบร้อยแล้ว!`,
            'success'
          );
        }
        return true;
      }

      if (targetSheetId) {
        const token = await getAccessToken();
        if (!token) {
          showToast(
            'ไม่สามารถบันทึกเวร OT ลง Google Sheets ได้: ยังไม่ได้ตั้งค่า Web App URL (/exec) หรือยังไม่ได้เข้าสู่ระบบ Google',
            'error'
          );
          return false;
        }

        const savedRecords: OTAttendance[] = [];
        const dupRemoteNames: string[] = [];
        const failedNames: string[] = [];
        let lastErr = '';
        let anyDup = false;

        for (const rec of validRecords) {
          const or = await appendOTToSheetDetailed(token, targetSheetId, rec);
          if (or.ok) {
            savedRecords.push(rec);
          } else if (or.duplicateConflict) {
            anyDup = true;
            dupRemoteNames.push(rec.staffName);
          } else {
            failedNames.push(rec.staffName);
            if (or.error) lastErr = or.error;
          }
        }

        if (savedRecords.length === 0) {
          if (anyDup) {
            await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
            showToast(
              `ไม่สามารถบันทึก OT ซ้ำในวันและกะเวลาเดียวกันได้ (${dupRemoteNames.join(', ')})`,
              'error'
            );
          } else {
            showToast(
              `บันทึกเวร OT ลง Google Sheets ผ่าน OAuth ไม่สำเร็จ: ${lastErr || 'OAuth error'} (ข้อมูลยังอยู่ในแบบฟอร์ม กรุณากดบันทึกใหม่)`,
              'error'
            );
          }
          return false;
        }

        const localRecalc = commitOtLocally(savedRecords);
        if (localRecalc.updatedWorkloads.length > 0) {
          await updateSpecificWorkloadsViaOAuth({
            accessToken: token,
            spreadsheetId: targetSheetId,
            workloads: localRecalc.updatedWorkloads,
          });
        }
        await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
        if (isServerBackendAvailable()) {
          void propagateServerMutation('addOt', { records: savedRecords });
        }

        const allWarnings: string[] = [];
        if ([...duplicateNames, ...dupRemoteNames].length > 0) {
          allWarnings.push(`ข้ามซ้ำ: ${[...duplicateNames, ...dupRemoteNames].join(', ')}`);
        }
        if (failedNames.length > 0) {
          allWarnings.push(`ส่งไม่สำเร็จ: ${failedNames.join(', ')}`);
        }

        if (allWarnings.length > 0) {
          showToast(
            `บันทึกเวรนอกเวลา ${savedRecords.length} คน ลง Google Sheets แล้ว (${allWarnings.join(' • ')})`,
            'info'
          );
        } else {
          showToast(
            `บันทึกเวรนอกเวลาจำนวน ${savedRecords.length} คน ลง Google Sheets เรียบร้อยแล้ว!`,
            'success'
          );
        }
        return true;
      }

      return false;
    });
  };

  // Handler: Update OT (Ops Admin: Unit or System, mandatory reason + timestamp)
  const handleUpdateOT = async (updated: OTAttendance, reason: string) => {
    if (!isOpsAdmin) {
      showToast('การแก้ไขเวร OT สงวนสิทธิ์เฉพาะแอดมินหน่วยงานหรือแอดมินระบบเท่านั้น', 'error');
      return;
    }
    const cleanReason = reason.trim();
    if (!cleanReason) return;
    const baseDb = dbRef.current;
    const nowIso = new Date().toISOString();
    const editedBy = adminOwnerName || 'ผู้ดูแลระบบ';
    const prevItem = baseDb.ot.find(o => o.id === updated.id);

    const stamped: OTAttendance = {
      ...updated,
      lastEditedAt: nowIso,
      lastEditReason: cleanReason,
      lastEditedBy: editedBy,
    };

    const summary = prevItem
      ? `${prevItem.workClinic} (${formatThaiShortDate(prevItem.date)}) → ${stamped.workClinic} (${formatThaiShortDate(stamped.date)} • ${stamped.shift})`
      : `${stamped.workClinic} (${formatThaiShortDate(stamped.date)} • ${stamped.shift})`;

    const auditEntry: AuditLogEntry = {
      id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: nowIso,
      action: 'แก้ไขเวร OT',
      targetName: stamped.staffName,
      summary,
      reason: cleanReason,
      editedBy,
    };

    const nextOt = baseDb.ot.map(o => o.id === stamped.id ? stamped : o);
    const stampedEmpCode = (stamped.employeeCode || '').trim();
    let nextStaffList = baseDb.staff;
    let promotedStaff: StaffMember | undefined;
    let promotedPrevTarget: StaffMember | undefined;
    if (!stamped.isExternal && isValidEmployeeCodeValue(stampedEmpCode)) {
      const targetName = stamped.staffName.trim();
      const matchedIdx = baseDb.staff.findIndex((s) => s.name.trim() === targetName);
      if (matchedIdx >= 0) {
        const matched = baseDb.staff[matchedIdx];
        const existingCode = getStaffEmployeeCode(matched);
        const codeTakenByOther = baseDb.staff.some(
          (s, i) =>
            i !== matchedIdx &&
            (s.staffId === stampedEmpCode || getStaffEmployeeCode(s) === stampedEmpCode)
        );
        if (!existingCode && isLegacyGeneratedStaffId(matched.staffId) && !codeTakenByOther) {
          promotedPrevTarget = matched;
          promotedStaff = { ...matched, staffId: stampedEmpCode, employeeCode: stampedEmpCode };
          nextStaffList = baseDb.staff.map((s, i) => (i === matchedIdx ? promotedStaff! : s));
        }
      }
    }

    const candidateDb: AppDatabase = {
      ...baseDb,
      staff: nextStaffList,
      ot: nextOt,
      auditLogs: [auditEntry, ...(baseDb.auditLogs || [])],
    };
    const affectedDates = Array.from(
      new Set(
        [
          ...(prevItem && isDaytimeOtShiftValue(prevItem.shift) ? [prevItem.date] : []),
          ...(isDaytimeOtShiftValue(stamped.shift) ? [stamped.date] : []),
        ]
          .map((d) => normalizeWorkloadDateStr(d || ''))
          .filter(Boolean)
      )
    );
    const recalc = applyLocalRecalculationToDb(candidateDb, affectedDates);

    const finalizeLocalUpdate = () => {
      const prevWasInOutbox = prevItem
        ? getPendingOutboxOt().some(
            (o) => o.id === prevItem.id || getOtKey(o) === getOtKey(prevItem)
          )
        : false;
      if (prevItem) {
        removeOtRecentlySaved(prevItem);
        if (prevWasInOutbox) {
          markOtOutboxSynced([prevItem]);
        }
        const oldKey = getOtKey(prevItem);
        const newKey = getOtKey(stamped);
        if (oldKey !== newKey && !nextOt.some(o => getOtKey(o) === oldKey)) {
          recordDeletedOtTombstone(prevItem);
        }
      }
      clearOtTombstone(stamped);
      markOtRecentlySaved([stamped]);
      mutationSeqRef.current += 1;
      const opSeq = mutationSeqRef.current;
      dbRef.current = recalc.db;
      setDb(recalc.db);
      return opSeq;
    };

    if (isSupabasePrimaryActive(baseDb.settings)) {
      await enqueueSheetOperation(async () => {
        adminWriteInFlightRef.current = true;
        try {
          const latestDb = dbRef.current;
          const sbCfg = resolveSupabaseConfig(latestDb.settings);
          const premSubs =
            latestDb.settings.premiumSubClinics && latestDb.settings.premiumSubClinics.length > 0
              ? latestDb.settings.premiumSubClinics
              : [...DEFAULT_PREMIUM_SUB_CLINICS];
          const upRes = await upsertSupabaseOtById(sbCfg, stamped);
          if (!upRes.ok) {
            if (upRes.duplicateConflict) {
              await syncFromSupabaseNow({ silent: true, ignoreSeqGuard: true });
            }
            showToast(
              `แก้ไขเวร OT ใน Supabase ไม่สำเร็จ: ${upRes.error || 'ตรวจสอบการเชื่อมต่อ'}`,
              'error'
            );
            return;
          }
          if (promotedStaff && promotedPrevTarget) {
            if (promotedPrevTarget.staffId !== promotedStaff.staffId) {
              await deleteSupabaseStaff(sbCfg, promotedPrevTarget.staffId);
            }
            await upsertSupabaseStaff(sbCfg, [promotedStaff]);
          }
          await syncSupabaseRecalcAndAudit({
            cfg: sbCfg,
            updatedWorkloads: recalc.updatedWorkloads,
            auditEntries: [auditEntry],
            premiumSubClinics: premSubs,
          });
          finalizeLocalUpdate();
          lastSyncEpochRef.current = Date.now();
          setLastSyncedAt(formatSyncTime());
          if (isServerBackendAvailable()) {
            void propagateServerMutation('updateOt', {
              target: prevItem,
              updated: stamped,
              ...(promotedStaff ? { staffList: nextStaffList } : {}),
              auditEntry,
            });
          }
          showToast(`อัปเดตเวรนอกเวลา ${stamped.staffName} ใน Supabase พร้อมบันทึกเหตุผลแล้ว`, 'success');
        } finally {
          adminWriteInFlightRef.current = false;
        }
      });
      return;
    }

    enqueuePendingOutboxAuditLogs([auditEntry]);
    const opSeq = finalizeLocalUpdate();
    const dirtyVer = markOtDirty();
    const promotedStaffDirtyVer = promotedStaff ? markStaffMasterDirty() : null;
    void propagateServerMutation('updateOt', {
      target: prevItem,
      updated: stamped,
      ...(promotedStaffDirtyVer !== null ? { staffList: nextStaffList } : {}),
      auditEntry,
    });
    showToast(`อัปเดตเวรนอกเวลา ${stamped.staffName} พร้อมบันทึกเหตุผลแล้ว`, 'success');

    enqueueAdminSync(
      'ot',
      dirtyVer,
      auditEntry,
      prevItem
        ? {
            action: 'updateOT',
            target: prevItem,
            updated: stamped,
            insertIfMissing: true,
            opSeq,
          }
        : undefined,
      { affectedDates, updatedWorkloads: recalc.updatedWorkloads }
    );
    if (promotedStaffDirtyVer !== null && promotedPrevTarget && promotedStaff) {
      enqueueAdminSync('staff', promotedStaffDirtyVer, undefined, {
        staff: {
          action: 'updateStaff',
          target: promotedPrevTarget,
          updated: promotedStaff,
          previousStaffId: promotedPrevTarget.staffId,
          insertIfMissing: true,
          opSeq,
        },
      });
    }
  };

  // Handler: Delete OT (Ops Admin: Unit or System, mandatory reason + timestamp)
  const handleDeleteOT = async (id: string, reason: string) => {
    if (!isOpsAdmin) {
      showToast('การลบเวร OT สงวนสิทธิ์เฉพาะแอดมินหน่วยงานหรือแอดมินระบบเท่านั้น', 'error');
      return;
    }
    const cleanReason = reason.trim();
    if (!cleanReason) return;
    const baseDb = dbRef.current;
    const target = baseDb.ot.find(o => o.id === id);
    const nowIso = new Date().toISOString();
    const editedBy = adminOwnerName || 'ผู้ดูแลระบบ';

    const auditEntry: AuditLogEntry = {
      id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: nowIso,
      action: 'ลบเวร OT',
      targetName: target?.staffName || 'ไม่ระบุชื่อ',
      summary: target
        ? `${target.workClinic} (${formatThaiShortDate(target.date)} • ${target.shift})`
        : `รหัสรายการ ${id}`,
      reason: cleanReason,
      editedBy,
    };

    const nextOt = baseDb.ot.filter(o => o.id !== id);
    const candidateDb: AppDatabase = {
      ...baseDb,
      ot: nextOt,
      auditLogs: [auditEntry, ...(baseDb.auditLogs || [])],
    };
    const affectedDates =
      target && isDaytimeOtShiftValue(target.shift)
        ? [normalizeWorkloadDateStr(target.date)].filter(Boolean)
        : [];
    const recalc = applyLocalRecalculationToDb(candidateDb, affectedDates);

    const finalizeLocalDelete = () => {
      if (target) {
        removeOtRecentlySaved(target);
        markOtOutboxSynced([target]);
        const targetKey = getOtKey(target);
        if (!nextOt.some(o => getOtKey(o) === targetKey)) {
          recordDeletedOtTombstone(target);
        }
      }
      mutationSeqRef.current += 1;
      const opSeq = mutationSeqRef.current;
      dbRef.current = recalc.db;
      setDb(recalc.db);
      return opSeq;
    };

    if (isSupabasePrimaryActive(baseDb.settings)) {
      await enqueueSheetOperation(async () => {
        adminWriteInFlightRef.current = true;
        try {
          const latestDb = dbRef.current;
          const sbCfg = resolveSupabaseConfig(latestDb.settings);
          const premSubs =
            latestDb.settings.premiumSubClinics && latestDb.settings.premiumSubClinics.length > 0
              ? latestDb.settings.premiumSubClinics
              : [...DEFAULT_PREMIUM_SUB_CLINICS];
          const delRes = await deleteSupabaseOt(sbCfg, id);
          if (!delRes.ok) {
            showToast(
              `ลบเวร OT ใน Supabase ไม่สำเร็จ: ${delRes.error || 'ตรวจสอบการเชื่อมต่อ'}`,
              'error'
            );
            return;
          }
          await syncSupabaseRecalcAndAudit({
            cfg: sbCfg,
            updatedWorkloads: recalc.updatedWorkloads,
            auditEntries: [auditEntry],
            premiumSubClinics: premSubs,
          });
          finalizeLocalDelete();
          lastSyncEpochRef.current = Date.now();
          setLastSyncedAt(formatSyncTime());
          if (isServerBackendAvailable()) {
            void propagateServerMutation('deleteOt', {
              id,
              target,
              auditEntry,
            });
          }
          showToast('ลบรายการเวรนอกเวลาใน Supabase พร้อมบันทึกเหตุผลแล้ว', 'info');
        } finally {
          adminWriteInFlightRef.current = false;
        }
      });
      return;
    }

    enqueuePendingOutboxAuditLogs([auditEntry]);
    const opSeq = finalizeLocalDelete();
    const dirtyVer = markOtDirty();
    void propagateServerMutation('deleteOt', {
      id,
      target,
      auditEntry,
    });
    showToast('ลบรายการเวรนอกเวลาพร้อมบันทึกเหตุผลแล้ว', 'info');
    enqueueAdminSync(
      'ot',
      dirtyVer,
      auditEntry,
      target ? { action: 'deleteOT', target, opSeq } : undefined,
      { affectedDates, updatedWorkloads: recalc.updatedWorkloads }
    );
  };

  // Handler: Add Staff Member
  const handleAddStaff = async (staff: StaffMember) => {
    if (!isAdmin) {
      showToast('สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin PIN) เท่านั้น', 'error');
      return;
    }
    const baseDb = dbRef.current;
    const resolvedCode = getStaffEmployeeCode(staff);
    const normalizedStaff: StaffMember = {
      ...staff,
      staffId: resolvedCode || staff.staffId,
      employeeCode: resolvedCode || undefined,
    };
    const nextStaff = [...baseDb.staff, normalizedStaff];
    const changedOtItems: OTAttendance[] = [];
    const nextOt = resolvedCode
      ? baseDb.ot.map((o) => {
          if (
            !o.isExternal &&
            o.staffName.trim() === normalizedStaff.name.trim() &&
            (o.employeeCode || '').trim() !== resolvedCode
          ) {
            const nextItem = { ...o, employeeCode: resolvedCode };
            changedOtItems.push(nextItem);
            return nextItem;
          }
          return o;
        })
      : baseDb.ot;
    const otChanged = changedOtItems.length > 0;

    const recalc = applyLocalRecalculationToDb({
      ...baseDb,
      staff: nextStaff,
      ot: nextOt,
    });

    if (isSupabasePrimaryActive(baseDb.settings)) {
      await enqueueSheetOperation(async () => {
        adminWriteInFlightRef.current = true;
        try {
          const sbCfg = resolveSupabaseConfig(dbRef.current.settings);
          const premSubs =
            dbRef.current.settings.premiumSubClinics && dbRef.current.settings.premiumSubClinics.length > 0
              ? dbRef.current.settings.premiumSubClinics
              : [...DEFAULT_PREMIUM_SUB_CLINICS];
          const stRes = await upsertSupabaseStaff(sbCfg, [normalizedStaff]);
          if (!stRes.ok) {
            showToast(
              `เพิ่มเจ้าหน้าที่ลง Supabase ไม่สำเร็จ: ${stRes.error || 'ตรวจสอบการเชื่อมต่อ'}`,
              'error'
            );
            return;
          }
          for (const otItem of changedOtItems) {
            await upsertSupabaseOtById(sbCfg, otItem);
          }
          await syncSupabaseRecalcAndAudit({
            cfg: sbCfg,
            updatedWorkloads: recalc.updatedWorkloads,
            premiumSubClinics: premSubs,
          });
          mutationSeqRef.current += 1;
          dbRef.current = recalc.db;
          setDb(recalc.db);
          lastSyncEpochRef.current = Date.now();
          setLastSyncedAt(formatSyncTime());
          if (isServerBackendAvailable()) {
            void propagateServerMutation('syncStaff', {
              staff: nextStaff,
              ...(otChanged ? { ot: nextOt } : {}),
            });
          }
          showToast(`เพิ่มเจ้าหน้าที่ ${normalizedStaff.name} เข้าสู่ Supabase แล้ว`, 'success');
        } finally {
          adminWriteInFlightRef.current = false;
        }
      });
      return;
    }

    mutationSeqRef.current += 1;
    const opSeq = mutationSeqRef.current;
    const dirtyVer = markStaffMasterDirty();
    const otDirtyVer = otChanged ? markOtDirty() : null;
    dbRef.current = recalc.db;
    setDb(recalc.db);
    void propagateServerMutation('syncStaff', {
      staff: nextStaff,
      ...(otChanged ? { ot: nextOt } : {}),
    });
    showToast(`เพิ่มเจ้าหน้าที่ ${normalizedStaff.name} เข้าสู่ระบบแล้ว`, 'success');
    enqueueAdminSync(
      'staff',
      dirtyVer,
      undefined,
      {
        staff: {
          action: 'addStaff',
          updated: normalizedStaff,
          propagateOt: otDirtyVer !== null,
          otDirtyVer,
          opSeq,
        },
      },
      { affectedDates: recalc.affectedDates, updatedWorkloads: recalc.updatedWorkloads }
    );
  };

  // Handler: Delete Staff Member
  const handleDeleteStaff = async (staffId: string) => {
    if (!isAdmin) {
      showToast('สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin PIN) เท่านั้น', 'error');
      return;
    }
    const baseDb = dbRef.current;
    const target = baseDb.staff.find(s => s.staffId === staffId);
    const nextStaff = baseDb.staff.filter(s => s.staffId !== staffId);
    const recalc = applyLocalRecalculationToDb({
      ...baseDb,
      staff: nextStaff,
    });

    if (isSupabasePrimaryActive(baseDb.settings)) {
      await enqueueSheetOperation(async () => {
        adminWriteInFlightRef.current = true;
        try {
          const sbCfg = resolveSupabaseConfig(dbRef.current.settings);
          const premSubs =
            dbRef.current.settings.premiumSubClinics && dbRef.current.settings.premiumSubClinics.length > 0
              ? dbRef.current.settings.premiumSubClinics
              : [...DEFAULT_PREMIUM_SUB_CLINICS];
          const delRes = await deleteSupabaseStaff(sbCfg, staffId);
          if (!delRes.ok) {
            showToast(
              `ลบบุคลากรใน Supabase ไม่สำเร็จ: ${delRes.error || 'ตรวจสอบการเชื่อมต่อ'}`,
              'error'
            );
            return;
          }
          await syncSupabaseRecalcAndAudit({
            cfg: sbCfg,
            updatedWorkloads: recalc.updatedWorkloads,
            premiumSubClinics: premSubs,
          });
          mutationSeqRef.current += 1;
          dbRef.current = recalc.db;
          setDb(recalc.db);
          lastSyncEpochRef.current = Date.now();
          setLastSyncedAt(formatSyncTime());
          if (isServerBackendAvailable()) {
            void propagateServerMutation('syncStaff', { staff: nextStaff });
          }
          showToast(`ลบบุคลากร ${target?.name || ''} ออกจาก Supabase แล้ว`, 'info');
        } finally {
          adminWriteInFlightRef.current = false;
        }
      });
      return;
    }

    mutationSeqRef.current += 1;
    const opSeq = mutationSeqRef.current;
    const dirtyVer = markStaffMasterDirty();
    dbRef.current = recalc.db;
    setDb(recalc.db);
    void propagateServerMutation('syncStaff', { staff: nextStaff });
    showToast(`ลบบุคลากร ${target?.name || ''} ออกจากระบบแล้ว`, 'info');
    enqueueAdminSync(
      'staff',
      dirtyVer,
      undefined,
      target
        ? {
            staff: {
              action: 'deleteStaff',
              target,
              previousStaffId: staffId,
              opSeq,
            },
          }
        : undefined,
      { affectedDates: recalc.affectedDates, updatedWorkloads: recalc.updatedWorkloads }
    );
  };

  // Handler: Update Staff Member (Admin)
  const handleUpdateStaff = async (updatedStaff: StaffMember, previousStaffId?: string) => {
    if (!isAdmin) {
      showToast('สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin PIN) เท่านั้น', 'error');
      return;
    }
    const baseDb = dbRef.current;
    const matchId = previousStaffId || updatedStaff.staffId;
    const targetIdx = baseDb.staff.findIndex(
      (s) => s.staffId === matchId || s.staffId === updatedStaff.staffId
    );
    if (targetIdx < 0) return;

    const prevStaff = baseDb.staff[targetIdx];
    const resolvedCode = getStaffEmployeeCode(updatedStaff);
    const normalizedStaff: StaffMember = {
      ...updatedStaff,
      staffId: resolvedCode || prevStaff.staffId,
      employeeCode: resolvedCode || undefined,
    };
    const nextStaff = baseDb.staff.map((s, idx) =>
      idx === targetIdx ? normalizedStaff : s
    );

    const prevNameTrimmed = prevStaff.name.trim();
    const nextNameTrimmed = normalizedStaff.name.trim();
    const changedOtItems: OTAttendance[] = [];
    const nextOt = resolvedCode
      ? baseDb.ot.map((o) => {
          if (o.isExternal) return o;
          const oName = o.staffName.trim();
          if (oName !== prevNameTrimmed && oName !== nextNameTrimmed) return o;
          if ((o.employeeCode || '').trim() === resolvedCode && oName === nextNameTrimmed) {
            return o;
          }
          const nextItem = {
            ...o,
            staffName: nextNameTrimmed,
            employeeCode: resolvedCode,
          };
          changedOtItems.push(nextItem);
          return nextItem;
        })
      : baseDb.ot;
    const otChanged = changedOtItems.length > 0;

    const recalc = applyLocalRecalculationToDb({
      ...baseDb,
      staff: nextStaff,
      ot: nextOt,
    });

    if (isSupabasePrimaryActive(baseDb.settings)) {
      await enqueueSheetOperation(async () => {
        adminWriteInFlightRef.current = true;
        try {
          const sbCfg = resolveSupabaseConfig(dbRef.current.settings);
          const premSubs =
            dbRef.current.settings.premiumSubClinics && dbRef.current.settings.premiumSubClinics.length > 0
              ? dbRef.current.settings.premiumSubClinics
              : [...DEFAULT_PREMIUM_SUB_CLINICS];
          if (prevStaff.staffId !== normalizedStaff.staffId) {
            const delOldRes = await deleteSupabaseStaff(sbCfg, prevStaff.staffId);
            if (!delOldRes.ok) {
              showToast(
                `อัปเดตรหัสบุคลากรใน Supabase ไม่สำเร็จ: ${delOldRes.error || 'ตรวจสอบการเชื่อมต่อ'}`,
                'error'
              );
              return;
            }
          }
          const stRes = await upsertSupabaseStaff(sbCfg, [normalizedStaff]);
          if (!stRes.ok) {
            showToast(
              `อัปเดตข้อมูลบุคลากรใน Supabase ไม่สำเร็จ: ${stRes.error || 'ตรวจสอบการเชื่อมต่อ'}`,
              'error'
            );
            return;
          }
          for (const otItem of changedOtItems) {
            await upsertSupabaseOtById(sbCfg, otItem);
          }
          await syncSupabaseRecalcAndAudit({
            cfg: sbCfg,
            updatedWorkloads: recalc.updatedWorkloads,
            premiumSubClinics: premSubs,
          });
          mutationSeqRef.current += 1;
          dbRef.current = recalc.db;
          setDb(recalc.db);
          lastSyncEpochRef.current = Date.now();
          setLastSyncedAt(formatSyncTime());
          if (isServerBackendAvailable()) {
            void propagateServerMutation('syncStaff', {
              staff: nextStaff,
              ...(otChanged ? { ot: nextOt } : {}),
            });
          }
          showToast(`อัปเดตข้อมูลบุคลากร ${normalizedStaff.name} ใน Supabase เรียบร้อยแล้ว`, 'success');
        } finally {
          adminWriteInFlightRef.current = false;
        }
      });
      return;
    }

    mutationSeqRef.current += 1;
    const opSeq = mutationSeqRef.current;
    const dirtyVer = markStaffMasterDirty();
    const otDirtyVer = otChanged ? markOtDirty() : null;
    dbRef.current = recalc.db;
    setDb(recalc.db);
    void propagateServerMutation('syncStaff', {
      staff: nextStaff,
      ...(otChanged ? { ot: nextOt } : {}),
    });
    showToast(`อัปเดตข้อมูลบุคลากร ${normalizedStaff.name} เรียบร้อยแล้ว`, 'success');
    enqueueAdminSync(
      'staff',
      dirtyVer,
      undefined,
      {
        staff: {
          action: 'updateStaff',
          target: prevStaff,
          updated: normalizedStaff,
          previousStaffId: prevStaff.staffId,
          propagateOt: otDirtyVer !== null,
          otDirtyVer,
          insertIfMissing: true,
          opSeq,
        },
      },
      { affectedDates: recalc.affectedDates, updatedWorkloads: recalc.updatedWorkloads }
    );
  };

  // Handler: Update Staff Status (Active / Resigned / Retired)
  const handleUpdateStaffStatus = async (staffId: string, status: StaffStatus) => {
    if (!isAdmin) {
      showToast('สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin PIN) เท่านั้น', 'error');
      return;
    }
    const baseDb = dbRef.current;
    const todayStr = getLocalTodayIso();
    const prevTarget = baseDb.staff.find(s => s.staffId === staffId);
    let updatedTarget: StaffMember | undefined;
    const nextStaff = baseDb.staff.map(s => {
      if (s.staffId !== staffId) return s;
      const next =
        status === 'Resigned' || status === 'Retired'
          ? { ...s, status, endDate: s.endDate || todayStr }
          : { ...s, status, endDate: undefined };
      updatedTarget = next;
      return next;
    });
    const recalc = applyLocalRecalculationToDb({
      ...baseDb,
      staff: nextStaff,
    });

    if (isSupabasePrimaryActive(baseDb.settings)) {
      await enqueueSheetOperation(async () => {
        adminWriteInFlightRef.current = true;
        try {
          const sbCfg = resolveSupabaseConfig(dbRef.current.settings);
          const premSubs =
            dbRef.current.settings.premiumSubClinics && dbRef.current.settings.premiumSubClinics.length > 0
              ? dbRef.current.settings.premiumSubClinics
              : [...DEFAULT_PREMIUM_SUB_CLINICS];
          if (updatedTarget) {
            const stRes = await upsertSupabaseStaff(sbCfg, [updatedTarget]);
            if (!stRes.ok) {
              showToast(
                `อัปเดตสถานะใน Supabase ไม่สำเร็จ: ${stRes.error || 'ตรวจสอบการเชื่อมต่อ'}`,
                'error'
              );
              return;
            }
          }
          await syncSupabaseRecalcAndAudit({
            cfg: sbCfg,
            updatedWorkloads: recalc.updatedWorkloads,
            premiumSubClinics: premSubs,
          });
          mutationSeqRef.current += 1;
          dbRef.current = recalc.db;
          setDb(recalc.db);
          lastSyncEpochRef.current = Date.now();
          setLastSyncedAt(formatSyncTime());
          if (isServerBackendAvailable()) {
            void propagateServerMutation('syncStaff', { staff: nextStaff });
          }
          showToast(`อัปเดตสถานะเป็น ${status} ใน Supabase สำเร็จ`, 'info');
        } finally {
          adminWriteInFlightRef.current = false;
        }
      });
      return;
    }

    mutationSeqRef.current += 1;
    const opSeq = mutationSeqRef.current;
    const dirtyVer = markStaffMasterDirty();
    dbRef.current = recalc.db;
    setDb(recalc.db);
    void propagateServerMutation('syncStaff', { staff: nextStaff });
    showToast(`อัปเดตสถานะเป็น ${status} สำเร็จ`, 'info');
    enqueueAdminSync(
      'staff',
      dirtyVer,
      undefined,
      prevTarget && updatedTarget
        ? {
            staff: {
              action: 'updateStaff',
              target: prevTarget,
              updated: updatedTarget,
              previousStaffId: staffId,
              insertIfMissing: true,
              opSeq,
            },
          }
        : undefined,
      { affectedDates: recalc.affectedDates, updatedWorkloads: recalc.updatedWorkloads }
    );
  };

  // Handler: Save Settings
  const handleSaveSettings = async (settings: SystemSettings) => {
    if (!isAdmin) {
      showToast('สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin PIN) เท่านั้น', 'error');
      return;
    }
    const baseDb = dbRef.current;
    const recalc = applyLocalRecalculationToDb({
      ...baseDb,
      settings,
    });

    if (isSupabasePrimaryActive(settings) || isSupabasePrimaryActive(baseDb.settings)) {
      await enqueueSheetOperation(async () => {
        adminWriteInFlightRef.current = true;
        try {
          const sbCfg = resolveSupabaseConfig(settings);
          const premSubs =
            settings.premiumSubClinics && settings.premiumSubClinics.length > 0
              ? settings.premiumSubClinics
              : [...DEFAULT_PREMIUM_SUB_CLINICS];
          const setRes = await saveSupabaseSettings(sbCfg, settings);
          if (!setRes.ok) {
            showToast(
              `บันทึกการตั้งค่าลง Supabase ไม่สำเร็จ: ${setRes.error || 'ตรวจสอบการเชื่อมต่อ'}`,
              'error'
            );
            return;
          }
          await syncSupabaseRecalcAndAudit({
            cfg: sbCfg,
            updatedWorkloads: recalc.updatedWorkloads,
            premiumSubClinics: premSubs,
          });
          mutationSeqRef.current += 1;
          dbRef.current = recalc.db;
          setDb(recalc.db);
          lastSyncEpochRef.current = Date.now();
          setLastSyncedAt(formatSyncTime());
          if (isServerBackendAvailable()) {
            void propagateServerMutation('saveSettings', { settings });
          }
          showToast('บันทึกการตั้งค่าลง Supabase เรียบร้อยแล้ว', 'success');
        } finally {
          adminWriteInFlightRef.current = false;
        }
      });
      return;
    }

    const changedEntries = computeChangedSettingsEntries(baseDb.settings, settings);
    mutationSeqRef.current += 1;
    const opSeq = mutationSeqRef.current;
    const dirtyVer = markSettingsDirty();
    dbRef.current = recalc.db;
    setDb(recalc.db);
    void propagateServerMutation('saveSettings', { settings });
    showToast('บันทึกการตั้งค่าเรียบร้อยแล้ว', 'success');
    enqueueAdminSync(
      'settings',
      dirtyVer,
      undefined,
      {
        settings: { changedEntries, opSeq },
      },
      { affectedDates: recalc.affectedDates, updatedWorkloads: recalc.updatedWorkloads }
    );
  };

  // Handler: Toggle Auto Sync
  const handleToggleAutoSync = async (enabled: boolean) => {
    if (!isAdmin) return;
    const baseDb = dbRef.current;
    const nextSettings: SystemSettings = {
      ...baseDb.settings,
      autoSync: enabled,
    };
    const nextDb = {
      ...baseDb,
      settings: nextSettings,
    };

    if (isSupabasePrimaryActive(baseDb.settings)) {
      const sbCfg = resolveSupabaseConfig(baseDb.settings);
      const res = await saveSupabaseSettings(sbCfg, nextSettings);
      if (!res.ok) {
        showToast(`บันทึกการตั้งค่าซิงค์อัตโนมัติใน Supabase ไม่สำเร็จ: ${res.error || ''}`, 'error');
        return;
      }
      mutationSeqRef.current += 1;
      dbRef.current = nextDb;
      setDb(nextDb);
      if (isServerBackendAvailable()) {
        void propagateServerMutation('saveSettings', { settings: nextSettings });
      }
      showToast(
        enabled
          ? 'เปิดซิงค์อัตโนมัติกับ Supabase แล้ว'
          : 'ปิดการซิงค์อัตโนมัติเมื่อสลับหน้าต่างแล้ว (ทุกการกดบันทึกยังซิงค์ลง Supabase ทันที)',
        'info'
      );
      return;
    }

    mutationSeqRef.current += 1;
    const opSeq = mutationSeqRef.current;
    const dirtyVer = markSettingsDirty();
    dbRef.current = nextDb;
    setDb(nextDb);
    void propagateServerMutation('saveSettings', { settings: nextSettings });
    enqueueAdminSync('settings', dirtyVer, undefined, {
      settings: { changedEntries: [], opSeq },
    });
    showToast(
      enabled
        ? 'เปิดซิงค์อัตโนมัติเมื่อเปิดหน้าต่าง/สลับเมนูแล้ว (ทุกการกดบันทึกจะซิงค์ทันทีเสมอ)'
        : 'ปิดการซิงค์อัตโนมัติเมื่อสลับหน้าต่างแล้ว (ทุกการกดบันทึกยังซิงค์ขึ้นชีททันที)',
      'info'
    );
  };

  // Handler: Save Unit Cost Center (allowed for general OPD staff from Menu 2 & persists locally + GAS + refreshes latest Sheet state)
  const handleSaveUnitCostCenter = async (
    clinic: string,
    costCenter: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanClinic = (clinic || '').trim();
    const cleanCostCenter = (costCenter || '').trim();
    if (!cleanClinic) {
      return { ok: false, error: 'กรุณาเลือกหน่วยงานหรือห้องตรวจ' };
    }

    const baseDb = dbRef.current;
    const prevSettings = baseDb.settings;
    let nextSettings: SystemSettings;

    if (cleanClinic === 'ALL') {
      const resolvedDefault = cleanCostCenter || prevSettings.defaultCostCenter || '2012000000';
      nextSettings = {
        ...prevSettings,
        defaultCostCenter: resolvedDefault,
      };
    } else {
      const nextMap = { ...(prevSettings.clinicCostCenters || {}) };
      if (cleanCostCenter) {
        nextMap[cleanClinic] = cleanCostCenter;
      } else {
        delete nextMap[cleanClinic];
      }
      nextSettings = {
        ...prevSettings,
        clinicCostCenters: nextMap,
      };
    }

    try {
      const rawLocal = localStorage.getItem('pcmc_unit_cost_centers');
      const localMap: Record<string, string> = rawLocal ? JSON.parse(rawLocal) : {};
      if (cleanCostCenter) localMap[cleanClinic] = cleanCostCenter;
      else delete localMap[cleanClinic];
      localStorage.setItem('pcmc_unit_cost_centers', JSON.stringify(localMap));
    } catch {
      // ignore localStorage failure
    }

    mutationSeqRef.current += 1;
    const nextDb: AppDatabase = { ...baseDb, settings: nextSettings };
    dbRef.current = nextDb;
    setDb(nextDb);

    return enqueueSheetOperation(async () => {
      await propagateServerMutation('saveUnitCostCenter', {
        clinic: cleanClinic,
        costCenter: cleanCostCenter,
      });

      if (isSupabasePrimaryActive(dbRef.current.settings)) {
        const sbCfg = resolveSupabaseConfig(dbRef.current.settings);
        const sbRes = await saveSupabaseSettings(sbCfg, nextSettings);
        if (sbRes.ok) {
          showToast(
            cleanCostCenter
              ? `บันทึก Cost Center "${cleanCostCenter}" สำหรับ ${cleanClinic === 'ALL' ? 'ทุกห้องตรวจ OPD' : cleanClinic} ลง Supabase แล้ว`
              : `ล้างค่า Cost Center เฉพาะของ ${cleanClinic} ใน Supabase แล้ว`,
            'success'
          );
          return { ok: true };
        }
        showToast(
          `จำค่า Cost Center บนเครื่องแล้ว แต่บันทึกลง Supabase ไม่สำเร็จ (${sbRes.error || ''})`,
          'info'
        );
        return { ok: true };
      }

      const gasUrl = (dbRef.current.settings.gasUrl || '').trim();
      if (gasUrl) {
        const res = await saveUnitCostCenterViaAppsScript({
          gasUrl,
          clinic: cleanClinic,
          costCenter: cleanCostCenter,
        });
        if (res.ok) {
          await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
          showToast(
            cleanCostCenter
              ? `บันทึก Cost Center "${cleanCostCenter}" สำหรับ ${cleanClinic === 'ALL' ? 'ทุกห้องตรวจ OPD' : cleanClinic} แล้ว`
              : `ล้างค่า Cost Center เฉพาะของ ${cleanClinic} แล้ว`,
            'success'
          );
          return { ok: true };
        }
        showToast(
          `จำค่า Cost Center บนเครื่องแล้ว แต่ซิงค์ไปยัง Google Sheets ไม่สำเร็จ (${res.error || 'ตรวจสอบ Code.gs ล่าสุด'})`,
          'info'
        );
        return { ok: true };
      }

      showToast(
        cleanCostCenter
          ? `จำค่า Cost Center "${cleanCostCenter}" สำหรับ ${cleanClinic === 'ALL' ? 'ทุกห้องตรวจ OPD' : cleanClinic} เรียบร้อยแล้ว`
          : `ล้างค่า Cost Center เฉพาะของ ${cleanClinic} แล้ว`,
        'success'
      );
      return { ok: true };
    });
  };

  // Handler: Save Remembered External / Guest OT Staff Presets (Synced across machines via Supabase + Google Sheets backup)
  const handleSaveExternalOtPresets = async (
    presets: ExternalOtStaffPreset[]
  ): Promise<{ ok: boolean; error?: string }> => {
    const normalized = normalizeExternalOtStaffPresets(presets);
    const baseDb = dbRef.current;
    const prevSettings = baseDb.settings;
    const nextSettings: SystemSettings = {
      ...prevSettings,
      externalOtStaffPresets: normalized,
    };

    try {
      localStorage.setItem('pcmc_external_ot_presets', JSON.stringify(normalized));
    } catch {
      // ignore localStorage failure
    }

    mutationSeqRef.current += 1;
    const nextDb: AppDatabase = { ...baseDb, settings: nextSettings };
    dbRef.current = nextDb;
    setDb(nextDb);

    return enqueueSheetOperation(async () => {
      await propagateServerMutation('saveExternalOtPresets', {
        presets: normalized,
      });

      if (isSupabasePrimaryActive(dbRef.current.settings)) {
        const sbCfg = resolveSupabaseConfig(dbRef.current.settings);
        const sbRes = await saveSupabaseSettings(sbCfg, nextSettings);
        if (sbRes.ok) {
          return { ok: true };
        }
        showToast(
          `จำรายชื่อเจ้าหน้าที่เฉพาะกิจไว้ในเครื่องแล้ว แต่ซิงค์ลง Supabase ไม่สำเร็จ (${sbRes.error || ''})`,
          'info'
        );
        return { ok: true, error: sbRes.error };
      }

      const gasUrl = (dbRef.current.settings.gasUrl || '').trim();
      if (gasUrl) {
        const res = await saveExternalOtPresetsViaAppsScript({
          gasUrl,
          presets: normalized,
        });
        if (res.ok) {
          await executeSheetSyncNow({ reason: 'save', ignoreSeqGuard: true });
          return { ok: true };
        }
        showToast(
          `จำรายชื่อเจ้าหน้าที่เฉพาะกิจไว้ในเครื่องแล้ว แต่ซิงค์ไปยัง Google Sheets ไม่สำเร็จ (${res.error || 'ตรวจสอบ Code.gs ล่าสุด'})`,
          'info'
        );
        return { ok: true, error: res.error };
      }

      return { ok: true };
    });
  };

  // Handler: Configure LINE Group Daily Report Automation (Multi-Group + Multi-Schedule + .JPEG)
  const handleConfigureLineAutomation = async (config: {
    enabled: boolean;
    time: string;
    reportDayMode: LineAutoReportDayMode;
    shift: 'ALL' | WorkShift;
    targetId: string;
    targetGroups?: LineTargetGroup[];
    schedules?: LineReportSchedule[];
    sendAsImage?: boolean;
    sendFormat?: LineSendFormat;
    boobyOwnerName?: string;
    boobyOwnerUserId?: string;
    boobyGroupMentionOnly?: boolean;
    clearQuotaPause?: boolean;
  }): Promise<{
    ok: boolean;
    error?: string;
    lineAutomation?: LineAutomationStatusInfo;
    gasSynced?: boolean;
    gasError?: string;
  }> => {
    if (!isAdmin) {
      showToast('สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin PIN) เท่านั้น', 'error');
      return { ok: false, error: 'สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin PIN) เท่านั้น' };
    }
    const baseDb = dbRef.current;
    const gasUrl = (baseDb.settings.gasUrl || '').trim();
    const adminPin = unlockedAdminPinRef.current;

    const cleanTargetGroups: LineTargetGroup[] =
      Array.isArray(config.targetGroups) && config.targetGroups.length > 0
        ? config.targetGroups
        : baseDb.settings.lineTargetGroups && baseDb.settings.lineTargetGroups.length > 0
        ? baseDb.settings.lineTargetGroups
        : DEFAULT_LINE_TARGET_GROUPS.map((g) => ({ ...g }));

    const resolvedTargetId = (
      config.targetId ||
      cleanTargetGroups.find((g) => g.enabled)?.id ||
      baseDb.settings.lineTargetId ||
      DEFAULT_LINE_GROUP_ID
    ).trim();

    const cleanSchedules: LineReportSchedule[] =
      Array.isArray(config.schedules) && config.schedules.length > 0
        ? config.schedules.map((s) => ({
            ...s,
            time: normalizeLineTimeString(s.time, DEFAULT_LINE_AUTO_TIME),
          }))
        : baseDb.settings.lineSchedules && baseDb.settings.lineSchedules.length > 0
        ? baseDb.settings.lineSchedules
        : DEFAULT_LINE_SCHEDULES.map((s) => ({ ...s }));

    const resolvedPrimaryTime = normalizeLineTimeString(
      config.time || cleanSchedules[0]?.time || DEFAULT_LINE_AUTO_TIME,
      DEFAULT_LINE_AUTO_TIME
    );
    const resolvedSendFormat: LineSendFormat = config.sendFormat
      ? resolveLineSendFormat(config.sendFormat, config.sendAsImage)
      : typeof config.sendAsImage === 'boolean'
      ? resolveLineSendFormat(undefined, config.sendAsImage)
      : resolveLineSendFormat(baseDb.settings.lineSendFormat, baseDb.settings.lineSendAsImage);
    const resolvedSendAsImage = resolvedSendFormat !== 'TEXT_ONLY';

    const resolvedBoobyOwnerName =
      (config.boobyOwnerName !== undefined
        ? config.boobyOwnerName
        : baseDb.settings.boobyOwnerName || DEFAULT_BOOBY_OWNER_NAME
      ).trim() || DEFAULT_BOOBY_OWNER_NAME;
    const resolvedBoobyOwnerUserId = (
      config.boobyOwnerUserId !== undefined
        ? config.boobyOwnerUserId
        : baseDb.settings.boobyOwnerUserId || ''
    ).trim();
    const resolvedBoobyGroupMentionOnly =
      typeof config.boobyGroupMentionOnly === 'boolean'
        ? config.boobyGroupMentionOnly
        : baseDb.settings.boobyGroupMentionOnly !== false;

    const dirtyVer = markSettingsDirty();
    const optimisticSettings: SystemSettings = {
      ...baseDb.settings,
      lineAutoEnabled: config.enabled,
      lineAutoTime: resolvedPrimaryTime,
      lineAutoReportDayMode: config.reportDayMode,
      lineAutoShift: config.shift,
      lineTargetId: resolvedTargetId,
      lineTargetGroups: cleanTargetGroups,
      lineSchedules: cleanSchedules,
      lineSendAsImage: resolvedSendAsImage,
      lineSendFormat: resolvedSendFormat,
      boobyOwnerName: resolvedBoobyOwnerName,
      boobyOwnerUserId: resolvedBoobyOwnerUserId,
      boobyGroupMentionOnly: resolvedBoobyGroupMentionOnly,
    };
    const optimisticDb: AppDatabase = { ...baseDb, settings: optimisticSettings };
    dbRef.current = optimisticDb;
    setDb(optimisticDb);

    // 1. Prefer server-side proxy (/api/line/configure), which securely passes .env token to GAS server-to-server
    const proxyRes = await configureLineViaServerProxy({
      enabled: config.enabled,
      time: resolvedPrimaryTime,
      reportDayMode: config.reportDayMode,
      shift: config.shift,
      targetId: resolvedTargetId,
      targetGroups: cleanTargetGroups,
      schedules: cleanSchedules,
      sendAsImage: resolvedSendAsImage,
      sendFormat: resolvedSendFormat,
      boobyOwnerName: resolvedBoobyOwnerName,
      boobyOwnerUserId: resolvedBoobyOwnerUserId,
      boobyGroupMentionOnly: resolvedBoobyGroupMentionOnly,
      ...(config.clearQuotaPause ? { clearQuotaPause: true } : {}),
      ...(gasUrl ? { gasUrl } : {}),
      ...(adminPin ? { adminPin } : {}),
    });

    if (proxyRes.available && proxyRes.ok) {
      let lineAutomation: LineAutomationStatusInfo | undefined;
      if (proxyRes.gasSynced && proxyRes.gasData) {
        clearSettingsDirty(dirtyVer);
        const gasRawAuto = proxyRes.gasData.lineAutomation as Partial<LineAutomationStatusInfo> | undefined;
        lineAutomation = {
          enabled: config.enabled,
          time: normalizeLineTimeString(gasRawAuto?.time || resolvedPrimaryTime, resolvedPrimaryTime),
          triggerInstalled: Boolean(gasRawAuto?.triggerInstalled),
          triggerCount: Number(gasRawAuto?.triggerCount) || 0,
          nextRunAt: String(gasRawAuto?.nextRunAt || proxyRes.serverNextRunAt || ''),
          hasToken: Boolean(gasRawAuto?.hasToken ?? proxyRes.hasServerToken),
          targetId: resolvedTargetId,
          detectedGroupName: proxyRes.groupName || undefined,
        };
      } else {
        lineAutomation = {
          enabled: config.enabled,
          time: resolvedPrimaryTime,
          triggerInstalled: false,
          triggerCount: 0,
          nextRunAt: String(proxyRes.serverNextRunAt || ''),
          hasToken: Boolean(proxyRes.hasServerToken),
          targetId: resolvedTargetId,
          detectedGroupName: proxyRes.groupName || undefined,
        };
      }

      const finalSettings: SystemSettings = {
        ...dbRef.current.settings,
        lineAutoEnabled: config.enabled,
        lineAutoTime: resolvedPrimaryTime,
        lineAutoReportDayMode: config.reportDayMode,
        lineAutoShift: config.shift,
        lineTargetId: resolvedTargetId,
        lineTargetGroups: cleanTargetGroups,
        lineSchedules: cleanSchedules,
        lineSendAsImage: resolvedSendAsImage,
        lineSendFormat: resolvedSendFormat,
        boobyOwnerName: resolvedBoobyOwnerName,
        boobyOwnerUserId: resolvedBoobyOwnerUserId,
        boobyGroupMentionOnly: resolvedBoobyGroupMentionOnly,
        lineChannelTokenSet: Boolean(lineAutomation.hasToken || proxyRes.hasServerToken),
        ...(proxyRes.groupName ? { lineDetectedGroupName: proxyRes.groupName } : {}),
      };
      const nextDb: AppDatabase = { ...dbRef.current, settings: finalSettings };
      dbRef.current = nextDb;
      setDb(nextDb);
      if (isSupabasePrimaryActive(finalSettings)) {
        const sbCfg = resolveSupabaseConfig(finalSettings);
        await saveSupabaseSettings(sbCfg, finalSettings);
      }
      void propagateServerMutation('saveSettings', { settings: finalSettings });

      showToast(
        config.enabled
          ? proxyRes.gasSynced || isSupabasePrimaryActive(finalSettings)
            ? `บันทึกและตั้งเวลาส่งรายงานเข้า LINE (${cleanSchedules.filter((s) => s.enabled).length} รอบ) สำเร็จ`
            : `บันทึกบนเซิร์ฟเวอร์แล้ว แต่ซิงค์ไปยัง Google Apps Script ไม่สำเร็จ${
                proxyRes.gasError ? ` (${proxyRes.gasError})` : ''
              }`
          : 'บันทึกการปิดส่งรายงาน LINE อัตโนมัติแล้ว',
        config.enabled && gasUrl && !proxyRes.gasSynced && !isSupabasePrimaryActive(finalSettings) ? 'info' : 'success'
      );
      return {
        ok: true,
        lineAutomation,
        gasSynced: Boolean(proxyRes.gasSynced),
        gasError: proxyRes.gasError,
      };
    }

    // 2. Static build fallback when Supabase is active (persists LINE settings directly to Supabase)
    if (isSupabasePrimaryActive(optimisticSettings)) {
      const sbCfg = resolveSupabaseConfig(optimisticSettings);
      const sbRes = await saveSupabaseSettings(sbCfg, optimisticSettings);
      if (!sbRes.ok) {
        showToast(`บันทึกการตั้งค่า LINE ลง Supabase ไม่สำเร็จ: ${sbRes.error || ''}`, 'error');
        return { ok: false, error: sbRes.error };
      }
      clearSettingsDirty(dirtyVer);
      showToast(
        config.enabled
          ? `บันทึกตั้งเวลาส่งรายงานเข้า LINE (${cleanSchedules.filter((s) => s.enabled).length} รอบ) ลง Supabase สำเร็จ`
          : 'บันทึกการปิดส่งรายงาน LINE อัตโนมัติลง Supabase แล้ว',
        'success'
      );
      return {
        ok: true,
        lineAutomation: {
          enabled: config.enabled,
          time: resolvedPrimaryTime,
          triggerInstalled: false,
          triggerCount: 0,
          nextRunAt: '',
          hasToken: Boolean(optimisticSettings.lineChannelTokenSet),
          targetId: resolvedTargetId,
        },
      };
    }

    // 3. Static build fallback (direct GAS without Node backend)
    if (!gasUrl || !adminPin) {
      showToast('กรุณาเชื่อมต่อ Google Apps Script Web App URL และปลดล็อก Admin PIN ก่อน', 'error');
      return { ok: false, error: 'ไม่มี Web App URL หรือรหัส Admin PIN' };
    }

    const res = await configureLineAutomationViaAppsScript({
      gasUrl,
      adminPin,
      config: {
        ...config,
        time: resolvedPrimaryTime,
        targetId: resolvedTargetId,
        targetGroups: cleanTargetGroups,
        schedules: cleanSchedules,
        sendAsImage: resolvedSendAsImage,
        sendFormat: resolvedSendFormat,
        boobyOwnerName: resolvedBoobyOwnerName,
        boobyOwnerUserId: resolvedBoobyOwnerUserId,
        boobyGroupMentionOnly: resolvedBoobyGroupMentionOnly,
        ...(config.clearQuotaPause ? { clearQuotaPause: true } : {}),
      },
      db: optimisticDb,
      expectedDirtyVersion: dirtyVer,
    });

    if (!res.ok) {
      showToast(res.error || 'ตั้งค่า LINE อัตโนมัติบน Apps Script ไม่สำเร็จ', 'error');
      return { ok: false, error: res.error };
    }

    if (res.syncedDb) {
      const mergedSettings: SystemSettings = {
        ...res.syncedDb.settings,
        lineAutoEnabled: config.enabled,
        lineAutoTime: resolvedPrimaryTime,
        lineAutoReportDayMode: config.reportDayMode,
        lineAutoShift: config.shift,
        lineTargetId: resolvedTargetId,
        lineTargetGroups: cleanTargetGroups,
        lineSchedules: cleanSchedules,
        lineSendAsImage: resolvedSendAsImage,
        lineSendFormat: resolvedSendFormat,
        boobyOwnerName: resolvedBoobyOwnerName,
        boobyOwnerUserId: resolvedBoobyOwnerUserId,
        boobyGroupMentionOnly: resolvedBoobyGroupMentionOnly,
        lineChannelTokenSet:
          res.lineAutomation?.hasToken ?? Boolean(res.syncedDb.settings.lineChannelTokenSet),
      };
      const syncedFinal: AppDatabase = { ...res.syncedDb, settings: mergedSettings };
      dbRef.current = syncedFinal;
      setDb(syncedFinal);
      void propagateServerMutation('saveSettings', { settings: mergedSettings });
    }

    showToast(
      config.enabled
        ? `ตั้งเวลาส่งรายงานเข้า LINE (${cleanSchedules.filter((s) => s.enabled).length} รอบ) สำเร็จ`
        : 'บันทึกการปิดส่งรายงาน LINE อัตโนมัติแล้ว',
      'success'
    );
    return { ok: true, lineAutomation: res.lineAutomation };
  };

  // Helper: Always fetch latest Supabase / Google Sheets state before automated/manual LINE push so .jpeg matches live data 100%
  const fetchLatestDbForLineSend = useCallback(async (seedDb: AppDatabase): Promise<AppDatabase> => {
    const gasUrl = (seedDb.settings.gasUrl || '').trim();
    const sheetId = (seedDb.settings.spreadsheetId || '').trim();
    const startSeq = mutationSeqRef.current;
    let latestDb = seedDb;
    try {
      if (isSupabasePrimaryActive(seedDb.settings)) {
        // Reuse recent Realtime-synced client snapshot if updated within the last 60 seconds
        if (lastSyncEpochRef.current > 0 && Date.now() - lastSyncEpochRef.current < 60_000) {
          return seedDb;
        }
        const sbCfg = resolveSupabaseConfig(seedDb.settings);
        const sbRes = await fetchAllFromSupabase(sbCfg, seedDb.settings);
        if (sbRes.ok && sbRes.db) {
          latestDb = {
            ...sbRes.db,
            settings: {
              ...sbRes.db.settings,
              storageProvider: 'supabase',
              supabaseUrl: sbCfg.url,
              supabaseAnonKey: sbCfg.anonKey,
            },
          };
          lastSyncEpochRef.current = Date.now();
        }
      } else if (gasUrl) {
        const useAdmin = isAdminUnlockedRef.current && Boolean(unlockedAdminPinRef.current);
        const gasRes = useAdmin
          ? await syncAdminViaAppsScript(gasUrl, unlockedAdminPinRef.current, seedDb)
          : await syncPublicViaAppsScript(gasUrl, seedDb);
        if (gasRes.accessible && gasRes.mergedDb) {
          latestDb = {
            ...gasRes.mergedDb,
            settings: {
              ...gasRes.mergedDb.settings,
              gasUrl,
              spreadsheetId: sheetId || gasRes.mergedDb.settings.spreadsheetId,
            },
          };
        }
      } else if (sheetId) {
        const pubRes = await readPublicGoogleSheet(sheetId, seedDb);
        if (pubRes.accessible && pubRes.mergedDb) {
          latestDb = pubRes.mergedDb;
        }
      }
      if (latestDb !== seedDb && mutationSeqRef.current === startSeq) {
        dbRef.current = latestDb;
        setDb(latestDb);
        lastSyncEpochRef.current = Date.now();
        setLastSyncedAt(formatSyncTime());
      }
    } catch {
      // Fallback safely to current in-memory DB if network temporarily fails
    }
    return latestDb;
  }, []);

  // Handler: Immediate push to LINE Group(s) with optional .JPEG table snapshot
  const handleSendLineReportNow = async (params: {
    targetId?: string;
    targetIds?: string[];
    date?: string;
    shift?: string;
    dayRule?: LineReportDayRule;
    reportDayMode?: LineAutoReportDayMode;
    message?: string;
    imageDataUrl?: string;
    sendAsImage?: boolean;
    sendFormat?: LineSendFormat;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!isAdmin) {
      const err = 'สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin PIN) เท่านั้น';
      showToast(err, 'error');
      return { ok: false, error: err };
    }
    const baseDb = !params.imageDataUrl
      ? await fetchLatestDbForLineSend(dbRef.current)
      : dbRef.current;
    const resolvedDate =
      params.date ||
      resolveLineAutoReportDate(
        baseDb.workloads,
        params.reportDayMode || baseDb.settings.lineAutoReportDayMode || 'TODAY'
      );
    const resolvedShift = params.shift || baseDb.settings.lineAutoShift || 'ในเวลา 08:00-16:00';
    const premSubs = baseDb.settings.premiumSubClinics || [...DEFAULT_PREMIUM_SUB_CLINICS];
    const configuredAllGroups = baseDb.settings.lineTargetGroups || [];
    const scopedFromGroups =
      configuredAllGroups.length > 0
        ? filterLineTargetsForSchedule(configuredAllGroups, baseDb.settings.lineTargetId, {
            shift: resolvedShift,
            dayRule: params.dayRule,
          })
        : [];
    const resolvedTargetIds = Array.from(
      new Set(
        (params.targetIds && params.targetIds.length > 0
          ? params.targetIds
          : configuredAllGroups.length > 0
          ? scopedFromGroups
          : [params.targetId || baseDb.settings.lineTargetId || DEFAULT_LINE_GROUP_ID]
        )
          .map((id) => (id || '').trim())
          .filter(Boolean)
      )
    );
    if (resolvedTargetIds.length === 0) {
      const err = 'ไม่มีกลุ่ม LINE ที่เปิดรับรายงานในรอบเวลานี้';
      showToast(err, 'info');
      return { ok: false, error: err };
    }
    const resolvedTargetId = resolvedTargetIds[0] || DEFAULT_LINE_GROUP_ID;

    const resolvedSendFormat: LineSendFormat = params.sendFormat
      ? resolveLineSendFormat(params.sendFormat, params.sendAsImage)
      : typeof params.sendAsImage === 'boolean'
      ? resolveLineSendFormat(undefined, params.sendAsImage)
      : resolveLineSendFormat(baseDb.settings.lineSendFormat, baseDb.settings.lineSendAsImage);
    const normResolvedShift = normalizeWorkloadShiftStr(resolvedShift);
    const isInTimeReport = normResolvedShift === 'ในเวลา 08:00-16:00';
    const isOutTimeReport =
      normResolvedShift === 'นอกเวลาเย็น 16:00-20:00' ||
      normResolvedShift === 'นอกเวลาวันหยุด 08:00-12:00';
    const closureNow = getOpdClosureInfo(
      resolvedDate,
      baseDb.settings.opdClosureSettings,
      baseDb.settings.customHolidays || []
    );
    const missingInfoNow = isInTimeReport
      ? getMissingInTimeClinicsForDate({
          workloads: baseDb.workloads,
          date: resolvedDate,
          inTimeClinics: baseDb.settings.inTimeClinics,
          premiumSubClinics: premSubs,
          opdClosureSettings: baseDb.settings.opdClosureSettings,
          customHolidays: baseDb.settings.customHolidays,
        })
      : isOutTimeReport
      ? getMissingOutTimeClinicsForDate({
          workloads: baseDb.workloads,
          date: resolvedDate,
          shift: normResolvedShift,
          outTimeClinics: baseDb.settings.outTimeClinics,
          outTimeWeeklySchedule: baseDb.settings.outTimeWeeklySchedule,
          premiumSubClinics: premSubs,
          opdClosureSettings: baseDb.settings.opdClosureSettings,
          customHolidays: baseDb.settings.customHolidays,
        })
      : null;
    const missingOutWeekdayNow =
      isOutTimeReport && missingInfoNow && 'weekdayLabel' in missingInfoNow
        ? missingInfoNow.weekdayLabel
        : '';
    const missingNoticeText = '';
    const enrichedBaseWorkloads = applyOutTimeOtFallbackToWorkloads(
      baseDb.workloads,
      baseDb.ot,
      premSubs
    );
    const messageToSend =
      resolvedSendFormat === 'IMAGE_ONLY'
        ? ''
        : (params.imageDataUrl && (params.message || '').trim()) ||
          buildDailyCensusLineMessage({
            workloads: enrichedBaseWorkloads,
            date: resolvedDate,
            shiftFilter: resolvedShift,
            inTimeClinics: baseDb.settings.inTimeClinics,
            outTimeClinics: baseDb.settings.outTimeClinics,
            outTimeWeeklySchedule: baseDb.settings.outTimeWeeklySchedule,
            premiumSubClinics: premSubs,
            includeClinicBreakdown: true,
            opdClosureSettings: baseDb.settings.opdClosureSettings,
            customHolidays: baseDb.settings.customHolidays,
          });
    const wantImage = resolvedSendFormat !== 'TEXT_ONLY';
    const gasUrl = (baseDb.settings.gasUrl || '').trim();
    let uploadedImageUrl = '';
    let uploadedPreviewUrl = '';
    let imageUploadNote = '';

    if (wantImage) {
      try {
        let base64Jpeg = '';
        if (params.imageDataUrl) {
          base64Jpeg = params.imageDataUrl.replace(/^data:image\/\w+;base64,/, '');
        } else {
          const generated = renderDailyCensusReportJpegDataUrl({
            workloads: enrichedBaseWorkloads,
            date: resolvedDate,
            shiftFilter: resolvedShift,
            premiumSubClinics: premSubs,
            ...(closureNow.isClosed
              ? { opdClosureReason: closureNow.reason || 'ปิดให้บริการทั้ง OPD' }
              : {}),
            ...(missingInfoNow && missingInfoNow.missingClinics.length > 0
              ? {
                  missingInTimeClinics: missingInfoNow.missingClinics,
                  reportedInTimeCount: missingInfoNow.reportedClinics.length,
                  expectedInTimeCount: missingInfoNow.expectedClinics.length,
                  ...(isOutTimeReport
                    ? {
                        missingSectionTitle: `⏳ แจ้งเตือนแผนกนอกเวลาที่ยังไม่รายงาน (${missingInfoNow.missingClinics.length} แผนก • รายงานแล้ว ${missingInfoNow.reportedClinics.length}/${missingInfoNow.expectedClinics.length} แผนกที่เปิด${missingOutWeekdayNow}):`,
                      }
                    : {}),
                }
              : {}),
          });
          base64Jpeg = generated.base64;
        }
        if (base64Jpeg && gasUrl) {
          const upRes = await uploadLineReportJpegViaAppsScript({
            gasUrl,
            base64Jpeg,
            filename: `OPD_Census_${resolvedDate}.jpeg`,
          });
          if (upRes.ok && upRes.imageUrl) {
            uploadedImageUrl = upRes.imageUrl;
            uploadedPreviewUrl = upRes.previewImageUrl || upRes.imageUrl;
          } else {
            imageUploadNote = upRes.error || 'ยังไม่อัปเดต Code.gs สำหรับฝากไฟล์ภาพ .jpeg บน Google Drive';
          }
        } else if (!gasUrl) {
          imageUploadNote = 'ยังไม่ได้เชื่อม Google Apps Script URL จึงไม่สามารถฝากไฟล์ภาพ .jpeg บน Google Drive ได้';
        }
      } catch (imgErr) {
        imageUploadNote = String(imgErr instanceof Error ? imgErr.message : imgErr);
      }
    }

    if (resolvedSendFormat === 'IMAGE_ONLY' && !uploadedImageUrl) {
      const err =
        imageUploadNote ||
        'เลือกส่งเฉพาะรูปภาพ (.jpeg) แต่ไม่สามารถสร้าง/อัปโหลดภาพขึ้น Google Drive ได้ กรุณาเชื่อมต่อ Google Apps Script ล่าสุด';
      showToast(err, 'error');
      return { ok: false, error: err };
    }

    const LINE_QUOTA_PAUSED_MONTH_KEY = 'pcmc_line_quota_paused_month_v1';
    const bkkNowMonth = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: '2-digit',
    })
      .format(new Date())
      .slice(0, 7);

    // 1. Try server-side LINE Messaging API proxy first (uses .env token securely)
    const proxyRes = await sendLineMessageViaServerProxy({
      targetId: resolvedTargetId,
      targetIds: resolvedTargetIds,
      message: messageToSend,
      ...(missingNoticeText ? { missingNoticeText } : {}),
      sendFormat: resolvedSendFormat,
      ...(uploadedImageUrl ? { imageUrl: uploadedImageUrl, previewImageUrl: uploadedPreviewUrl } : {}),
    });

    if (proxyRes.available) {
      const latestDb = dbRef.current;
      const updatedDb: AppDatabase = {
        ...latestDb,
        settings: {
          ...latestDb.settings,
          lineTargetId: resolvedTargetId,
          lineChannelTokenSet: proxyRes.ok || latestDb.settings.lineChannelTokenSet,
          lineLastSentAt: proxyRes.sentAt || latestDb.settings.lineLastSentAt,
          lineLastSentReportDate: resolvedDate,
          lineLastStatus: proxyRes.statusText || latestDb.settings.lineLastStatus,
          ...(proxyRes.groupName ? { lineDetectedGroupName: proxyRes.groupName } : {}),
        },
      };
      dbRef.current = updatedDb;
      setDb(updatedDb);
      void propagateServerMutation('saveSettings', { settings: updatedDb.settings });

      if (proxyRes.ok) {
        try {
          localStorage.removeItem(LINE_QUOTA_PAUSED_MONTH_KEY);
        } catch {
          // ignore
        }
        const formatSuffix =
          resolvedSendFormat === 'IMAGE_ONLY'
            ? ' (เฉพาะภาพตาราง .JPEG)'
            : resolvedSendFormat === 'TEXT_ONLY'
            ? ' (เฉพาะข้อความ)'
            : uploadedImageUrl
            ? ' (ภาพตาราง .JPEG + ข้อความ)'
            : imageUploadNote
            ? ` (ส่งข้อความสำเร็จ — หมายเหตุรูปภาพ: ${imageUploadNote})`
            : '';
        showToast(
          `ส่งรายงานเข้ากลุ่ม LINE ${resolvedTargetIds.length} กลุ่ม${formatSuffix} เรียบร้อยแล้ว!`,
          'success'
        );
        return { ok: true };
      }
      if (proxyRes.quotaExceeded) {
        try {
          localStorage.setItem(LINE_QUOTA_PAUSED_MONTH_KEY, bkkNowMonth);
        } catch {
          // ignore
        }
      }
      const errMsg = proxyRes.error || 'ส่งรายงานเข้า LINE ไม่สำเร็จ';
      showToast(errMsg, 'error');
      return { ok: false, error: errMsg };
    }

    // 2. Fallback to Apps Script if running in static build mode without Node backend
    const adminPin = unlockedAdminPinRef.current;
    if (!gasUrl || !adminPin) {
      const err = 'กรุณาเชื่อมต่อ Google Apps Script Web App URL และปลดล็อก Admin PIN ก่อน';
      showToast(err, 'error');
      return { ok: false, error: err };
    }

    const res = await sendLineDailyCensusNowViaAppsScript({
      gasUrl,
      adminPin,
      targetId: resolvedTargetId,
      targetIds: resolvedTargetIds,
      date: resolvedDate,
      shift: resolvedShift,
      ...(params.dayRule ? { dayRule: params.dayRule } : {}),
      reportDayMode: params.reportDayMode,
      message: messageToSend,
      ...(missingNoticeText ? { missingNoticeText } : {}),
      sendFormat: resolvedSendFormat,
      manualTest: true,
      ...(uploadedImageUrl ? { imageUrl: uploadedImageUrl, previewImageUrl: uploadedPreviewUrl } : {}),
      db: baseDb,
    });

    if (res.syncedDb) {
      dbRef.current = res.syncedDb;
      setDb(res.syncedDb);
    }

    if (res.ok) {
      try {
        localStorage.removeItem(LINE_QUOTA_PAUSED_MONTH_KEY);
      } catch {
        // ignore
      }
      const gasSuffix =
        resolvedSendFormat === 'IMAGE_ONLY'
          ? ' (เฉพาะภาพตาราง .JPEG)'
          : resolvedSendFormat === 'TEXT_ONLY'
          ? ' (เฉพาะข้อความ)'
          : uploadedImageUrl
          ? ' (ภาพ .JPEG + ข้อความ)'
          : '';
      showToast(
        res.statusText ||
          `ส่งรายงานเข้ากลุ่ม LINE ${resolvedTargetIds.length} กลุ่ม${gasSuffix} เรียบร้อยแล้ว!`,
        'success'
      );
      return { ok: true };
    }
    if (res.quotaExceeded) {
      try {
        localStorage.setItem(LINE_QUOTA_PAUSED_MONTH_KEY, bkkNowMonth);
      } catch {
        // ignore
      }
    }
    const gasErr = res.error || 'ส่งรายงานเข้า LINE ไม่สำเร็จ';
    showToast(gasErr, 'error');
    return { ok: false, error: gasErr };
  };

  // Client-side multi-schedule Bangkok-time auto-scheduler (always syncs live Sheets data first + coordinated .jpeg upload & delivery)
  const checkLineSchedules = useCallback(async () => {
    if (lineAutoCheckInFlightRef.current) return;
    const curDb = dbRef.current;
    const st = curDb.settings;
    if (!st.lineAutoEnabled) return;

    lineAutoCheckInFlightRef.current = true;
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
      const parts = Object.fromEntries(fmt.formatToParts(new Date()).map((p) => [p.type, p.value]));
      const bkkHour = parts.hour === '24' ? '00' : parts.hour;
      const bkkYmd = `${parts.year}-${parts.month}-${parts.day}`;
      const bkkMonth = `${parts.year}-${parts.month}`;
      const nowMins = Number(bkkHour) * 60 + Number(parts.minute);

      const LINE_QUOTA_PAUSED_MONTH_KEY = 'pcmc_line_quota_paused_month_v1';
      try {
        if (localStorage.getItem(LINE_QUOTA_PAUSED_MONTH_KEY) === bkkMonth) {
          return;
        }
      } catch {
        // ignore
      }

      const schedules =
        st.lineSchedules && st.lineSchedules.length > 0
          ? st.lineSchedules
          : DEFAULT_LINE_SCHEDULES;
      const customHolidays = st.customHolidays || [];

      let dedupeMap: Record<string, string> = {};
      try {
        dedupeMap = JSON.parse(localStorage.getItem('pcmc_line_client_auto_dedupe_v1') || '{}');
      } catch {
        dedupeMap = {};
      }

      const toMins = (hmStr: string) => {
        const [h, m] = hmStr.split(':').map(Number);
        return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
      };

      const dueSchedules = schedules.filter((sch) => {
        if (!sch.enabled) return false;
        const schTime = normalizeLineTimeString(sch.time, DEFAULT_LINE_AUTO_TIME);
        const diff = nowMins - toMins(schTime);
        // Full 75-minute catch-up window (matching Code.gs & surviving 15-min grace wait!)
        if (diff < 0 || diff > 75) return false;
        if (!doesDateMatchLineDayRule(bkkYmd, sch.dayRule, customHolidays)) return false;
        return !dedupeMap[`${sch.id}|${bkkYmd}`];
      });
      if (dueSchedules.length === 0) return;

      // Always fetch fresh workloads from Google Sheets BEFORE rendering .jpeg & counting rows!
      const freshDb = await fetchLatestDbForLineSend(curDb);
      const freshSt = freshDb.settings;
      if (!freshSt.lineAutoEnabled) return;
      const premSubs = freshSt.premiumSubClinics || [...DEFAULT_PREMIUM_SUB_CLINICS];
      const globalSendFormat = resolveLineSendFormat(freshSt.lineSendFormat, freshSt.lineSendAsImage);

      for (const sch of dueSchedules) {
        const dedupeKey = `${sch.id}|${bkkYmd}`;
        if (dedupeMap[dedupeKey]) continue;

        const schTime = normalizeLineTimeString(sch.time, DEFAULT_LINE_AUTO_TIME);
        const diff = nowMins - toMins(schTime);

        const targetDate = resolveLineAutoReportDate(
          freshDb.workloads,
          sch.reportDayMode || 'TODAY',
          bkkYmd
        );
        const targetDateNorm = normalizeWorkloadDateStr(targetDate);
        const schShiftNorm = normalizeWorkloadShiftStr(sch.shift);
        const matchingRows = freshDb.workloads.filter((w) => {
          const matchDate = normalizeWorkloadDateStr(w.date) === targetDateNorm;
          const matchShift =
            schShiftNorm === 'ALL' || normalizeWorkloadShiftStr(w.shift) === schShiftNorm;
          return matchDate && matchShift;
        });

        // Skip auto-sending when 0 matching rows exist (prevents sending unwanted "⚠️ ยังไม่พบข้อมูล..." text)
        if (matchingRows.length === 0) {
          continue;
        }

        const schedSendFormat: LineSendFormat =
          sch.sendAsImage === false ? 'TEXT_ONLY' : globalSendFormat;
        const wantImage = schedSendFormat !== 'TEXT_ONLY';

        // Coordinate across open tabs/machines via server claim lock so multiple browsers never double-send
        let claimToken = '';
        let serverClaimAvailable = false;
        try {
          const claimRes = await fetch('/api/line/auto-claim', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              clientId: tabInstanceIdRef.current,
              scheduleId: sch.id,
              time: schTime,
              shift: sch.shift,
              ymd: bkkYmd,
              wantImage,
            }),
          });
          if (claimRes.ok) {
            serverClaimAvailable = true;
            const claimJson = await claimRes.json();
            if (!claimJson?.claimed) {
              if (claimJson?.quotaPaused) {
                try {
                  localStorage.setItem(LINE_QUOTA_PAUSED_MONTH_KEY, bkkMonth);
                } catch {
                  // ignore
                }
                break;
              }
              if (claimJson?.alreadyCompleted) {
                dedupeMap[dedupeKey] = new Date().toISOString();
                try {
                  localStorage.setItem('pcmc_line_client_auto_dedupe_v1', JSON.stringify(dedupeMap));
                } catch {
                  // ignore
                }
              }
              continue;
            }
            claimToken = String(claimJson.claimToken || '');
          }
        } catch {
          // Proceed standalone if backend unavailable
        }

        const normSchShift = normalizeWorkloadShiftStr(sch.shift);
        const isInTimeSch = normSchShift === 'ในเวลา 08:00-16:00';
        const isOutTimeSch =
          normSchShift === 'นอกเวลาเย็น 16:00-20:00' ||
          normSchShift === 'นอกเวลาวันหยุด 08:00-12:00';
        const targetIds = filterLineTargetsForSchedule(
          freshSt.lineTargetGroups,
          freshSt.lineTargetId,
          sch
        );
        if (targetIds.length === 0) {
          continue;
        }
        const closureSch = getOpdClosureInfo(
          targetDate,
          freshSt.opdClosureSettings,
          freshSt.customHolidays || []
        );
        const missingInfoSch = isInTimeSch
          ? getMissingInTimeClinicsForDate({
              workloads: freshDb.workloads,
              date: targetDate,
              inTimeClinics: freshSt.inTimeClinics,
              premiumSubClinics: premSubs,
              opdClosureSettings: freshSt.opdClosureSettings,
              customHolidays: freshSt.customHolidays,
            })
          : isOutTimeSch
          ? getMissingOutTimeClinicsForDate({
              workloads: freshDb.workloads,
              date: targetDate,
              shift: normSchShift,
              outTimeClinics: freshSt.outTimeClinics,
              outTimeWeeklySchedule: freshSt.outTimeWeeklySchedule,
              premiumSubClinics: premSubs,
              opdClosureSettings: freshSt.opdClosureSettings,
              customHolidays: freshSt.customHolidays,
            })
          : null;
        const missingOutWeekdaySch =
          isOutTimeSch && missingInfoSch && 'weekdayLabel' in missingInfoSch
            ? missingInfoSch.weekdayLabel
            : '';
        const missingNoticeText = '';
        const enrichedFreshWorkloads = applyOutTimeOtFallbackToWorkloads(
          freshDb.workloads,
          freshDb.ot,
          premSubs
        );
        const msg =
          schedSendFormat === 'IMAGE_ONLY'
            ? ''
            : buildDailyCensusLineMessage({
                workloads: enrichedFreshWorkloads,
                date: targetDate,
                shiftFilter: sch.shift,
                inTimeClinics: freshSt.inTimeClinics,
                outTimeClinics: freshSt.outTimeClinics,
                outTimeWeeklySchedule: freshSt.outTimeWeeklySchedule,
                premiumSubClinics: premSubs,
                includeClinicBreakdown: true,
                opdClosureSettings: freshSt.opdClosureSettings,
                customHolidays: freshSt.customHolidays,
              });

        const gasUrl = (freshSt.gasUrl || '').trim();
        let imageUrl = '';
        let previewImageUrl = '';
        let renderedBase64 = '';

        if (wantImage) {
          try {
            const rendered = renderDailyCensusReportJpegDataUrl({
              workloads: enrichedFreshWorkloads,
              date: targetDate,
              shiftFilter: sch.shift,
              premiumSubClinics: premSubs,
              ...(closureSch.isClosed
                ? { opdClosureReason: closureSch.reason || 'ปิดให้บริการทั้ง OPD' }
                : {}),
              ...(missingInfoSch && missingInfoSch.missingClinics.length > 0
                ? {
                    missingInTimeClinics: missingInfoSch.missingClinics,
                    reportedInTimeCount: missingInfoSch.reportedClinics.length,
                    expectedInTimeCount: missingInfoSch.expectedClinics.length,
                    ...(isOutTimeSch
                      ? {
                          missingSectionTitle: `⏳ แจ้งเตือนแผนกนอกเวลาที่ยังไม่รายงาน (${missingInfoSch.missingClinics.length} แผนก • รายงานแล้ว ${missingInfoSch.reportedClinics.length}/${missingInfoSch.expectedClinics.length} แผนกที่เปิด${missingOutWeekdaySch}):`,
                        }
                      : {}),
                  }
                : {}),
            });
            renderedBase64 = rendered.base64;
            if (gasUrl) {
              const up = await uploadLineReportJpegViaAppsScript({
                gasUrl,
                base64Jpeg: rendered.base64,
                filename: `OPD_Census_${targetDate}_${sch.id}.jpeg`,
              });
              if (up.ok && up.imageUrl) {
                imageUrl = up.imageUrl;
                previewImageUrl = up.previewImageUrl || up.imageUrl;
              }
            }
          } catch {
            // proceed with fallback below
          }
        }

        let sentViaGas = false;
        let alreadySentWithImageOnGas = false;
        let sentOk = false;
        let quotaExceeded = false;

        if (gasUrl) {
          try {
            const gasRes = await fetch(gasUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({
                action: 'sendAutoScheduledLineReport',
                payload: {
                  scheduleId: sch.id,
                  scheduleTime: schTime,
                  scheduleLabel: sch.label,
                  dayRule: sch.dayRule,
                  targetIds,
                  targetId: targetIds[0] || DEFAULT_LINE_GROUP_ID,
                  date: targetDate,
                  shift: sch.shift,
                  reportDayMode: sch.reportDayMode,
                  message: msg,
                  ...(missingNoticeText ? { missingNoticeText } : {}),
                  clientClinicCount: matchingRows.length,
                  sendFormat: schedSendFormat,
                  ...(imageUrl ? { imageUrl, previewImageUrl } : {}),
                  ...(!imageUrl && renderedBase64 ? { imageBase64: renderedBase64 } : {}),
                },
              }),
            });
            if (gasRes.ok) {
              const gasJson = await gasRes.json();
              const gasErr = String(gasJson?.error || '');
              if (gasJson?.quotaExceeded || /429|monthly limit|โควต้าส่งข้อความ Push รายเดือน/i.test(gasErr)) {
                quotaExceeded = true;
              } else if (gasJson?.alreadySentWithImage) {
                alreadySentWithImageOnGas = true;
              } else if (gasJson?.success && !gasJson?.skipped) {
                sentViaGas = true;
                sentOk = true;
                if (gasJson?.imageUrl) {
                  imageUrl = String(gasJson.imageUrl);
                }
              }
            }
          } catch {
            // fallback to server proxy below
          }
        }

        if (
          !sentViaGas &&
          !alreadySentWithImageOnGas &&
          !quotaExceeded &&
          !(schedSendFormat === 'IMAGE_ONLY' && !imageUrl)
        ) {
          const proxyRes = await sendLineMessageViaServerProxy({
            targetId: targetIds[0] || DEFAULT_LINE_GROUP_ID,
            targetIds,
            message: msg,
            ...(missingNoticeText ? { missingNoticeText } : {}),
            sendFormat: schedSendFormat,
            ...(imageUrl ? { imageUrl, previewImageUrl } : {}),
          });
          if (proxyRes.ok) {
            sentOk = true;
          } else if (proxyRes.quotaExceeded) {
            quotaExceeded = true;
          }
        }

        if (quotaExceeded) {
          try {
            localStorage.setItem(LINE_QUOTA_PAUSED_MONTH_KEY, bkkMonth);
          } catch {
            // ignore
          }
        }

        if (serverClaimAvailable) {
          try {
            await fetch('/api/line/auto-complete', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                scheduleId: sch.id,
                time: schTime,
                shift: sch.shift,
                ymd: bkkYmd,
                claimToken,
                ok: sentOk || alreadySentWithImageOnGas,
                quotaExceeded,
                sentWithImage: Boolean((sentOk && (imageUrl || renderedBase64)) || alreadySentWithImageOnGas),
                statusText: sentOk
                  ? `ส่งรายงานอัตโนมัติ (${sch.label || schTime}) สำเร็จ`
                  : quotaExceeded
                  ? 'โควต้าส่งข้อความ Push รายเดือน LINE OA เต็มแล้ว (HTTP 429) — พักการส่งอัตโนมัติในเดือนนี้'
                  : undefined,
              }),
            });
          } catch {
            // ignore
          }
        }

        // Lock local dedupe key after confirmed delivery OR monthly quota pause so it never loops every 30s
        if (sentOk || alreadySentWithImageOnGas || quotaExceeded) {
          dedupeMap[dedupeKey] = new Date().toISOString();
          try {
            localStorage.setItem('pcmc_line_client_auto_dedupe_v1', JSON.stringify(dedupeMap));
          } catch {
            // ignore
          }
        }
        if (quotaExceeded) break;
      }
    } finally {
      lineAutoCheckInFlightRef.current = false;
    }
  }, [fetchLatestDbForLineSend]);

  useEffect(() => {
    void checkLineSchedules();
    const timerId = window.setInterval(() => {
      void checkLineSchedules();
    }, 30_000);
    return () => window.clearInterval(timerId);
  }, [
    checkLineSchedules,
    db.settings.lineAutoEnabled,
    db.settings.lineSchedules,
    db.settings.lineSendFormat,
    db.settings.lineSendAsImage,
    db.workloads.length,
  ]);

  const handleFetchLineStatus = useCallback(async (): Promise<LineAutomationStatusInfo | null> => {
    const baseDb = dbRef.current;
    const gasUrl = (baseDb.settings.gasUrl || '').trim();
    const adminPin = unlockedAdminPinRef.current;
    if (!gasUrl || !adminPin) return null;
    const res = await fetchLineAutomationStatusViaAppsScript({ gasUrl, adminPin });
    if (!res.ok || !res.status) return null;
    const latest = dbRef.current;
    const updatedSettings: SystemSettings = {
      ...latest.settings,
      lineAutoEnabled: res.status.enabled,
      lineAutoTime: normalizeLineTimeString(
        res.status.time || latest.settings.lineAutoTime,
        DEFAULT_LINE_AUTO_TIME
      ),
      lineChannelTokenSet: res.status.hasToken,
      lineTargetId: res.status.targetId || latest.settings.lineTargetId,
      lineDetectedGroupId: res.status.detectedGroupId || latest.settings.lineDetectedGroupId,
      lineDetectedGroupName: res.status.detectedGroupName || latest.settings.lineDetectedGroupName,
      lineLastSentAt: res.status.lastSentAt || latest.settings.lineLastSentAt,
      lineLastSentReportDate:
        res.status.lastSentReportDate || latest.settings.lineLastSentReportDate,
      lineLastStatus: res.status.lastStatus || latest.settings.lineLastStatus,
    };
    const nextDb = { ...latest, settings: updatedSettings };
    dbRef.current = nextDb;
    setDb(nextDb);
    void propagateServerMutation('saveSettings', { settings: updatedSettings });
    return res.status;
  }, [propagateServerMutation]);

  // Handler: Reset to clean empty production data
  const handleResetData = async () => {
    if (!isAdmin) {
      showToast('สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin PIN) เท่านั้น', 'error');
      return;
    }
    const prevSettings = dbRef.current.settings;
    const wasSupabasePrimary = isSupabasePrimaryActive(prevSettings);
    const sbCfg = resolveSupabaseConfig(prevSettings);

    mutationSeqRef.current += 1;
    localStorage.removeItem('pcmc_opd_system_db_v1');
    clearAllTombstones();
    clearAllPendingOutbox();
    clearAllRecentlySaved();
    clearWorkloadsDirty();
    clearLeavesDirty();
    clearOtDirty();
    clearSettingsDirty();
    clearStaffMasterDirty();
    markStaffMasterDirty();
    const cleanBase = loadLocalDatabase();
    const clean: AppDatabase = wasSupabasePrimary
      ? {
          ...cleanBase,
          settings: {
            ...cleanBase.settings,
            storageProvider: 'supabase',
            supabaseUrl: sbCfg.url,
            supabaseAnonKey: sbCfg.anonKey,
          },
        }
      : cleanBase;

    if (wasSupabasePrimary) {
      await enqueueSheetOperation(async () => {
        adminWriteInFlightRef.current = true;
        try {
          const clr = await clearAllSupabaseTables(sbCfg);
          if (!clr.ok) {
            showToast(`ล้างข้อมูลใน Supabase ไม่สำเร็จ: ${clr.error || ''}`, 'error');
            return;
          }
          await saveSupabaseSettings(sbCfg, clean.settings);
          await upsertSupabaseStaff(sbCfg, clean.staff);
          dbRef.current = clean;
          setDb(clean);
          lastSyncEpochRef.current = Date.now();
          setLastSyncedAt(formatSyncTime());
          if (isServerBackendAvailable()) {
            void propagateServerMutation('resetAll', { db: clean });
          }
          showToast('ล้างข้อมูลทั้งหมดใน Supabase เรียบร้อยแล้ว พร้อมเริ่มต้นใช้งานจริง', 'info');
        } finally {
          adminWriteInFlightRef.current = false;
        }
      });
      return;
    }

    dbRef.current = clean;
    setDb(clean);
    void propagateServerMutation('resetAll', { db: clean });
    showToast('ล้างข้อมูลทั้งหมดเรียบร้อยแล้ว พร้อมเริ่มต้นใช้งานจริง', 'info');
  };

  const activeTabTitle =
    activeTab === 'workload'
      ? '1. บันทึกภาระงานประจำวัน'
      : activeTab === 'leave_ot'
      ? '2. บันทึกเวรนอกเวลา & วันลา'
      : activeTab === 'census'
      ? '3. รายงานผู้ป่วยประจำวัน'
      : activeTab === 'productivity'
      ? '4. สรุป Productivity & FTC'
      : activeTab === 'executive'
      ? '5. แดชบอร์ดผู้บริหาร'
      : '6. จัดการบุคลากร & ตั้งค่า';

  const macOsDockApps = [
    {
      id: 'workload' as const,
      label: 'บันทึกภาระงานประจำวัน',
      shortLabel: 'ภาระงาน',
      icon: ClipboardPen,
      iconGradient: 'from-emerald-500 to-teal-600',
      activeRing: 'ring-emerald-400/70 shadow-emerald-600/25',
      segmentedActive: 'bg-white/95 text-emerald-800 shadow-xs ring-1 ring-emerald-500/25',
    },
    {
      id: 'leave_ot' as const,
      label: 'บันทึกเวรนอกเวลา & วันลา',
      shortLabel: 'เวร & ลา',
      icon: CalendarClock,
      iconGradient: 'from-teal-500 to-cyan-600',
      activeRing: 'ring-teal-400/70 shadow-teal-600/25',
      segmentedActive: 'bg-white/95 text-teal-800 shadow-xs ring-1 ring-teal-500/25',
    },
    {
      id: 'census' as const,
      label: 'รายงานผู้ป่วยประจำวัน',
      shortLabel: 'รายงานผู้ป่วย',
      icon: FileText,
      iconGradient: 'from-sky-500 to-blue-600',
      activeRing: 'ring-sky-400/70 shadow-sky-600/25',
      segmentedActive: 'bg-white/95 text-blue-800 shadow-xs ring-1 ring-blue-500/25',
    },
    {
      id: 'productivity' as const,
      label: 'สรุป Productivity & FTC',
      shortLabel: 'Productivity',
      icon: Calculator,
      iconGradient: 'from-amber-500 to-orange-600',
      activeRing: 'ring-amber-400/70 shadow-amber-600/25',
      segmentedActive: 'bg-white/95 text-amber-800 shadow-xs ring-1 ring-amber-500/25',
    },
    {
      id: 'executive' as const,
      label: 'แดชบอร์ดผู้บริหาร',
      shortLabel: 'ผู้บริหาร',
      icon: LayoutDashboard,
      iconGradient: 'from-indigo-500 to-violet-600',
      activeRing: 'ring-indigo-400/70 shadow-indigo-600/25',
      segmentedActive: 'bg-white/95 text-indigo-800 shadow-xs ring-1 ring-indigo-500/25',
    },
    {
      id: 'admin' as const,
      label: 'จัดการบุคลากร & ตั้งค่า',
      shortLabel: 'ตั้งค่า & บุคลากร',
      icon: UsersRound,
      iconGradient: 'from-rose-500 to-red-600',
      activeRing: 'ring-rose-400/70 shadow-rose-600/25',
      segmentedActive: 'bg-white/95 text-red-800 shadow-xs ring-1 ring-red-500/25',
    },
  ];

  return (
    <div className="ios-liquid-canvas min-h-screen bg-slate-100/70 text-slate-800 flex flex-col font-sans print:bg-white">
      {/* Top Bar: Mobile/Tablet (iOS/iPadOS 27 Glass Bar) | PC (macOS 27 Golden Gate Menu Bar) */}
      <Navbar
        isAdmin={isOpsAdmin}
        adminRole={adminRole}
        adminOwnerName={adminOwnerName}
        activeTabLabel={activeTabTitle}
        isSyncingSheet={isSyncingSheet}
        lastSyncedAt={lastSyncedAt}
        storageProvider={isSupabasePrimaryActive(db.settings) ? 'supabase' : 'sheets'}
        sheetConnected={
          isSupabasePrimaryActive(db.settings) ||
          Boolean((db.settings.gasUrl || '').trim() || (db.settings.spreadsheetId || '').trim())
        }
        onManualSync={() => void handleSyncSpreadsheet()}
        onLockAdmin={handleLockAdmin}
        onOpenCqi={() => setShowCqiModal(true)}
      />

      <CqiReportModal
        isOpen={showCqiModal}
        onClose={() => setShowCqiModal(false)}
      />

      <SupabaseMigrationModal
        isOpen={isSupabaseMigrationOpen}
        onClose={() => setIsSupabaseMigrationOpen(false)}
        settings={db.settings}
        currentDb={db}
        onFetchSourceData={handleFetchSourceDataForMigration}
        onActivated={handleActivateSupabaseAfterMigration}
      />

      {/* Floating Toast Message (Mobile/Tablet: above dock; PC: top-right macOS Banner) */}
      {toastMessage && (
        <div className="fixed ui-toast-anchor z-50 sm:max-w-md no-print">
          <div className={`ios-glass-toast px-4 py-3 rounded-[20px] border flex items-center gap-2.5 text-xs font-semibold transition-all duration-200 ${
            toastMessage.type === 'success' 
              ? 'bg-emerald-900/90 text-white border-emerald-400/40' 
              : toastMessage.type === 'error'
              ? 'bg-red-900/92 text-white border-red-400/40'
              : 'bg-slate-900/88 text-white border-cyan-400/40'
          }`}>
            {toastMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            ) : toastMessage.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-red-300 shrink-0" />
            ) : (
              <Info className="w-4 h-4 text-cyan-300 shrink-0" />
            )}
            <span className="flex-1 leading-snug">{toastMessage.text}</span>
            <button 
              type="button"
              onClick={() => setToastMessage(null)}
              className="ml-1 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-full hover:bg-white/15 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Workspace Container */}
      <main className="max-w-[1380px] mx-auto px-3 sm:px-5 md:px-6 pt-3.5 pb-28 sm:pt-5 flex-1 w-full print:max-w-none print:px-0 print:py-0">
        {/* Supabase Egress Quota Restricted Recovery Banner */}
        {supabaseQuotaRestricted && isSupabasePrimaryActive(db.settings) && (
          <div className="no-print mb-4 rounded-2xl border border-rose-300 bg-rose-50/95 px-4 py-3.5 shadow-sm text-rose-950">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm leading-relaxed">
                  <div className="font-bold text-rose-900">
                    Supabase ถูกจำกัดการใช้งานชั่วคราว (เกินโควต้า Egress: exceed_egress_quota)
                  </div>
                  <p className="text-rose-800 mt-0.5">
                    ขณะนี้ไม่สามารถเพิ่ม แก้ไข หรือลบบน Supabase ได้จนกว่าจะอัปเกรดแพ็กเกจหรือปลด Spend Cap บนหน้า Supabase (หรือรอตัดรอบบิลวันที่ 12 ม.ค. 2027) — คุณสามารถสลับไปใช้ระบบสำรอง (เว็บแอป + Google Sheets) เพื่อทำงานต่อได้ทันทีโดยเก็บข้อมูลล่าสุดบนหน้าจอนี้ไว้ครบถ้วน
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSupabaseQuotaRestricted(null)}
                className="self-end sm:self-start min-w-[28px] min-h-[28px] flex items-center justify-center rounded-full text-rose-700 hover:bg-rose-200/60 cursor-pointer shrink-0"
                title="ปิดแถบแจ้งเตือนชั่วคราว"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => void handleSwitchStorageProvider('sheets')}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
                >
                  สลับไปใช้เว็บแอป + Google Sheets ชั่วคราว (ใช้งานต่อได้ทันที)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTab('admin')}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
                >
                  ไปปลดล็อกสิทธิ์ Admin เพื่อสลับระบบสำรอง
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSupabaseQuotaRestricted(null);
                  void handleSyncSpreadsheet();
                }}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-rose-100 text-rose-800 border border-rose-300 text-xs font-semibold cursor-pointer transition-colors"
              >
                ลองเชื่อมต่อ Supabase อีกครั้ง
              </button>
            </div>
          </div>
        )}

        {/* Mobile & Tablet (Portrait + Landscape): iOS / iPadOS 27 Section Title + Top Command Strip */}
        <div className="no-print ui-mobile-tablet mb-4 space-y-2.5">
          <div className="px-1">
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 truncate">
              {activeTabTitle}
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="คำสั่งหลักแท็บเล็ตและมือถือ"
            className="ios-glass-bar rounded-[18px] p-1.5 flex flex-nowrap md:grid md:grid-cols-6 items-center gap-1 overflow-x-auto no-scrollbar"
          >
            {macOsDockApps.map((tab, idx) => {
              const TabIcon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[42px] px-3 md:px-2 py-2 rounded-[13px] text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 md:shrink md:min-w-0 ${
                    isActive
                      ? tab.segmentedActive
                      : 'text-slate-700 hover:text-slate-950 hover:bg-white/55'
                  }`}
                >
                  <TabIcon className="w-3.5 h-3.5 shrink-0" />
                  <span className="md:truncate">{idx + 1}. {tab.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* PC / MacBook Desktop Window Frame (transparent pass-through on mobile/tablet & print) */}
        <div className="macos-gg-window print:overflow-visible">
          {/* macOS 27 Golden Gate Unified Window Titlebar & Segmented Toolbar */}
          <div className="no-print ui-pc-desktop macos-gg-window-toolbar rounded-t-[25px] px-5 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              {/* macOS Window Traffic Lights (Static Architectural Chrome) */}
              <div className="flex items-center gap-2 shrink-0" aria-hidden="true">
                <span className="w-3 h-3 rounded-full bg-[#ff5f57] ring-1 ring-black/15 shadow-inner" />
                <span className="w-3 h-3 rounded-full bg-[#febc2e] ring-1 ring-black/15 shadow-inner" />
                <span className="w-3 h-3 rounded-full bg-[#28c840] ring-1 ring-black/15 shadow-inner" />
              </div>

              <div className="min-w-0">
                <h2 className="text-[15px] font-bold tracking-tight text-slate-900 truncate leading-tight">
                  {activeTabTitle}
                </h2>
                <p className="text-[11.5px] text-slate-600 truncate leading-tight">
                  กลุ่มงานการพยาบาลผู้ป่วยนอก · ระบบบริหารจัดการภาระงานและ Productivity
                </p>
              </div>
            </div>

            {/* macOS 27 Liquid Glass Segmented Tab Switcher */}
            <div
              role="tablist"
              aria-label="เมนูหลัก"
              className="macos-gg-segmented p-1 rounded-[14px] flex items-center gap-1 shrink-0"
            >
              {macOsDockApps.map((tab) => {
                const TabIcon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-1.5 rounded-[10px] text-[12px] font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? tab.segmentedActive
                        : 'text-slate-700 hover:text-slate-950 hover:bg-white/55'
                    }`}
                  >
                    <TabIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Workspace Content */}
          <div className="macos-gg-window-body space-y-4">
            <div key={activeTab} className="animate-tab-enter print:animate-none space-y-4">
            {/* Tab 1: Daily Workload Entry */}
            {activeTab === 'workload' && (
              <DailyWorkloadTab
                workloads={db.workloads}
                staffList={db.staff}
                leaves={db.leaves}
                otRecords={db.ot}
                inTimeClinics={inTimeClinics}
                outTimeClinics={outTimeClinics}
                premiumSubClinics={premiumSubClinics}
                customHolidays={db.settings.customHolidays || []}
                settings={db.settings}
                leaveTypes={leaveTypes}
                onSaveWorkload={handleSaveWorkload}
                onSaveBatchWorkloads={handleSaveBatchWorkloads}
                onSaveBatchOT={handleSaveBatchOT}
                onDeleteOT={handleDeleteOT}
                onSaveExternalOtPresets={handleSaveExternalOtPresets}
                onUpdateWorkload={handleUpdateWorkload}
                onAdjustWorkloadPatients={handleAdjustWorkloadPatients}
                onDeleteWorkload={handleDeleteWorkload}
                defaultReporter=""
                isAdmin={isOpsAdmin}
                onPromptAdminUnlock={() => setActiveTab('admin')}
              />
            )}

            {/* Tab 2: Leave & OT Tracker */}
            {activeTab === 'leave_ot' && (
              <LeaveAndOTTab
                staffList={db.staff}
                leaves={db.leaves}
                otRecords={db.ot}
                auditLogs={db.auditLogs || []}
                workloads={db.workloads}
                inTimeClinics={inTimeClinics}
                outTimeClinics={outTimeClinics}
                leaveTypes={leaveTypes}
                customHolidays={db.settings.customHolidays || []}
                settings={db.settings}
                isAdmin={isOpsAdmin}
                onSaveLeave={handleSaveLeave}
                onSaveBatchOT={handleSaveBatchOT}
                onUpdateLeave={handleUpdateLeave}
                onDeleteLeave={handleDeleteLeave}
                onUpdateOT={handleUpdateOT}
                onDeleteOT={handleDeleteOT}
                onSaveUnitCostCenter={handleSaveUnitCostCenter}
                onSaveExternalOtPresets={handleSaveExternalOtPresets}
              />
            )}

            {/* Tab 3: Daily OPD Census Report */}
            {activeTab === 'census' && (
              <DailyCensusTab
                workloads={db.workloads}
                otRecords={db.ot}
                staffList={db.staff}
                premiumSubClinics={premiumSubClinics}
                settings={db.settings}
                isAdmin={isOpsAdmin}
                onUpdateWorkload={handleUpdateWorkload}
                onAdjustWorkloadPatients={handleAdjustWorkloadPatients}
                onDeleteWorkload={handleDeleteWorkload}
                onSendLineReportNow={handleSendLineReportNow}
              />
            )}

            {/* Tab 4: Monthly Productivity & Skill Mix */}
            {activeTab === 'productivity' && (
              <ProductivityTab
                workloads={db.workloads}
                staffList={db.staff}
                leaves={db.leaves}
                otRecords={db.ot}
                settings={db.settings}
                inTimeClinics={inTimeClinics}
                outTimeClinics={outTimeClinics}
                premiumSubClinics={premiumSubClinics}
                leaveTypes={leaveTypes}
                isAdmin={isOpsAdmin}
                onPromptAdminUnlock={() => setActiveTab('admin')}
                onUpdateOT={handleUpdateOT}
                onDeleteOT={handleDeleteOT}
                onSaveLeave={handleSaveLeave}
                onRecalculateWorkloadsForDates={handleRecalculateWorkloadsForDates}
                isRecalculatingWorkloads={isRecalculatingWorkloads}
              />
            )}

            {/* Tab 5: Executive Dashboard (Read-only) */}
            {activeTab === 'executive' && (
              <ExecutiveDashboardTab
                workloads={db.workloads}
                staffList={db.staff}
                leaves={db.leaves}
                otRecords={db.ot}
                settings={db.settings}
                inTimeClinics={inTimeClinics}
                outTimeClinics={outTimeClinics}
                premiumSubClinics={premiumSubClinics}
                onNavigateTab={(tab) => setActiveTab(tab)}
              />
            )}

            {/* Tab 6: Admin Panel & Staff Master */}
            {activeTab === 'admin' && (
              <AdminPanelTab
                staffList={db.staff}
                workloads={db.workloads}
                settings={db.settings}
                inTimeClinics={inTimeClinics}
                outTimeClinics={outTimeClinics}
                premiumSubClinics={premiumSubClinics}
                leaveTypes={leaveTypes}
                isAdmin={isSystemAdmin}
                isAdminUnlocked={isAdminUnlocked}
                adminRole={adminRole}
                adminUnitClinic={adminUnitClinic}
                adminOwnerName={adminOwnerName}
                onNavigateTab={(tab) => setActiveTab(tab)}
                user={user}
                onLogin={handleLogin}
                onLogout={handleLogout}
                isLoggingIn={isLoggingIn}
                onAddStaff={handleAddStaff}
                onUpdateStaff={handleUpdateStaff}
                onDeleteStaff={handleDeleteStaff}
                onUpdateStaffStatus={handleUpdateStaffStatus}
                onSaveSettings={handleSaveSettings}
                onResetData={handleResetData}
                onSetupSpreadsheet={handleSetupSpreadsheet}
                onSyncSpreadsheet={() => handleSyncSpreadsheet()}
                onExportAllToGoogleSheet={() => handleExportAllToGoogleSheet()}
                onRecalculateAllWorkloads={handleRecalculateAllWorkloads}
                isRecalculatingWorkloads={isRecalculatingWorkloads}
                staleWorkloadCount={staleWorkloadCount}
                onTestSheetConnection={handleTestSheetConnection}
                onSaveSheetLinkConfig={handleSaveSheetLinkConfig}
                sheetConnectionStatus={sheetConnectionStatus}
                isExportingToSheet={isExportingToSheet}
                isSettingUpSheet={isSettingUpSheet}
                isSyncingSheet={isSyncingSheet}
                onCopyShareLink={handleCopyShareLink}
                onUnlockAdmin={handleUnlockAdmin}
                onLockAdmin={handleLockAdmin}
                lastSyncedAt={lastSyncedAt}
                onToggleAutoSync={handleToggleAutoSync}
                onConfigureLineAutomation={handleConfigureLineAutomation}
                onSendLineReportNow={handleSendLineReportNow}
                onFetchLineStatus={handleFetchLineStatus}
                supabaseConnectionStatus={supabaseConnectionStatus}
                onTestSupabaseConnection={handleTestSupabaseConnection}
                onSaveSupabaseConfig={handleSaveSupabaseConfig}
                onSwitchStorageProvider={handleSwitchStorageProvider}
                onOpenSupabaseMigration={() => setIsSupabaseMigrationOpen(true)}
              />
            )}
            </div>
          </div>
        </div>
      </main>

      {/* Mobile & Tablet (Portrait + Landscape): iOS / iPadOS 27 Floating Liquid Glass Bottom Dock */}
      <nav
        aria-label="เมนูหลักมือถือและแท็บเล็ต"
        className="no-print ui-mobile-tablet fixed bottom-2.5 left-3 right-3 sm:left-6 sm:right-6 z-40"
      >
        <div className="ios-glass-dock rounded-[26px] p-1.5 grid grid-cols-6 items-center gap-0.5 sm:gap-1 max-w-2xl mx-auto">
          {(
            [
              {
                id: 'workload',
                label: 'ภาระงาน',
                icon: ClipboardPen,
                activeClass:
                  'bg-gradient-to-b from-emerald-500/20 to-emerald-600/15 text-emerald-800 ring-1 ring-emerald-500/35 shadow-xs',
              },
              {
                id: 'leave_ot',
                label: 'เวร & ลา',
                icon: CalendarClock,
                activeClass:
                  'bg-gradient-to-b from-teal-500/20 to-teal-600/15 text-teal-800 ring-1 ring-teal-500/35 shadow-xs',
              },
              {
                id: 'census',
                label: 'รายงาน',
                icon: FileText,
                activeClass:
                  'bg-gradient-to-b from-sky-500/20 to-blue-600/15 text-blue-800 ring-1 ring-blue-500/35 shadow-xs',
              },
              {
                id: 'productivity',
                label: 'สรุปผล',
                icon: Calculator,
                activeClass:
                  'bg-gradient-to-b from-amber-500/22 to-amber-600/15 text-amber-800 ring-1 ring-amber-500/35 shadow-xs',
              },
              {
                id: 'executive',
                label: 'ผู้บริหาร',
                icon: LayoutDashboard,
                activeClass:
                  'bg-gradient-to-b from-indigo-500/20 to-violet-600/15 text-indigo-800 ring-1 ring-indigo-500/35 shadow-xs',
              },
              {
                id: 'admin',
                label: 'ตั้งค่า',
                icon: UsersRound,
                activeClass:
                  'bg-gradient-to-b from-rose-500/20 to-red-600/15 text-red-800 ring-1 ring-red-500/35 shadow-xs',
              },
            ] as const
          ).map((item) => {
            const IconComp = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`min-h-[48px] py-1.5 px-0.5 sm:px-1 rounded-[20px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all ${
                  isActive
                    ? `${item.activeClass} backdrop-blur-md`
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/40'
                }`}
              >
                <IconComp className={`w-[18px] h-[18px] sm:w-[19px] sm:h-[19px] shrink-0 ${isActive ? 'stroke-[2.3]' : 'stroke-[1.9]'}`} />
                <span className="text-[10px] sm:text-[11px] font-bold tracking-tight whitespace-nowrap truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* PC / MacBook Desktop: macOS 27 Golden Gate Floating Liquid Glass Dock */}
      <nav
        aria-label="macOS Dock"
        className="no-print ui-pc-desktop fixed bottom-3 left-1/2 -translate-x-1/2 z-40"
      >
        <div className="macos-gg-dock rounded-[22px] px-3 pt-2 pb-1.5 flex items-end gap-2.5">
          {macOsDockApps.map((item) => {
            const IconComp = item.icon;
            const isActive = activeTab === item.id;
            return (
              <div key={item.id} className="relative group flex flex-col items-center gap-1">
                <span className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 -translate-y-1 group-hover:-translate-y-2 transition-all duration-150 absolute -top-9 px-2.5 py-1 rounded-lg bg-slate-900/88 text-white text-[11px] font-semibold whitespace-nowrap shadow-md backdrop-blur-md">
                  {item.label}
                </span>
                <button
                  type="button"
                  aria-label={item.label}
                  onClick={() => {
                    setActiveTab(item.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`w-11 h-11 rounded-[13px] bg-gradient-to-br ${item.iconGradient} text-white flex items-center justify-center shadow-md ring-1 ring-white/75 cursor-pointer transition-transform duration-150 hover:-translate-y-1.5 hover:scale-110 active:scale-95 ${
                    isActive ? `ring-2 ${item.activeRing}` : 'opacity-90 hover:opacity-100'
                  }`}
                >
                  <IconComp className="w-5 h-5 drop-shadow-xs" />
                </button>
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full transition-opacity duration-150 ${
                    isActive ? 'bg-slate-800/80 opacity-100' : 'opacity-0'
                  }`}
                />
              </div>
            );
          })}

          <div className="w-px h-9 bg-slate-400/35 self-center mx-0.5 mb-1.5" aria-hidden="true" />

          {/* Quick-launch CQI Report App in Dock */}
          <div className="relative group flex flex-col items-center gap-1">
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 -translate-y-1 group-hover:-translate-y-2 transition-all duration-150 absolute -top-9 px-2.5 py-1 rounded-lg bg-slate-900/88 text-white text-[11px] font-semibold whitespace-nowrap shadow-md backdrop-blur-md">
              รายงานพัฒนาคุณภาพ (CQI)
            </span>
            <button
              type="button"
              aria-label="รายงานพัฒนาคุณภาพ (CQI)"
              onClick={() => setShowCqiModal(true)}
              className="w-11 h-11 rounded-[13px] bg-gradient-to-br from-amber-400 to-amber-600 text-white flex items-center justify-center shadow-md ring-1 ring-white/75 cursor-pointer transition-transform duration-150 hover:-translate-y-1.5 hover:scale-110 active:scale-95 opacity-95 hover:opacity-100"
            >
              <FileText className="w-5 h-5 drop-shadow-xs" />
            </button>
            <span className="w-1.5 h-1.5 rounded-full opacity-0" aria-hidden="true" />
          </div>
        </div>
      </nav>

      {/* Footer */}
      <footer className="no-print bg-white/65 backdrop-blur-md border-t border-white/80 mt-6 pt-5 pb-24 text-center text-xs text-slate-500">
        <div className="max-w-[1380px] mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>
            © 2026 โรงพยาบาลศูนย์การแพทย์ปัญญานันทภิกขุ ชลประทาน (PCMC) • กลุ่มงานการพยาบาลผู้ป่วยนอก
          </div>
          <div className="text-[11px] text-slate-400">
            ระบบบริหารจัดการภาระงานและ Productivity OPD •{' '}
            {isSupabasePrimaryActive(db.settings)
              ? 'เชื่อมต่อ Supabase (PostgreSQL)'
              : 'เชื่อมต่อ Google Sheets'}
          </div>
        </div>
      </footer>

      {/* Floating Right-Edge Quick-Jump Shortcut (Samsung Edge Panel style) */}
      <FloatingSectionJump activeTab={activeTab} activeTabLabel={activeTabTitle} />
    </div>
  );
}
