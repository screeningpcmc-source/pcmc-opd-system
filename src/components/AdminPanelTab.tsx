import React, { useState, useMemo, useEffect, useRef } from 'react';
import { User } from 'firebase/auth';
import { 
  StaffMember, 
  StaffPosition, 
  StaffStatus, 
  SystemSettings, 
  ALL_POSITIONS, 
  IN_TIME_CLINICS,
  OUT_TIME_CLINICS,
  DEFAULT_PREMIUM_SUB_CLINICS,
  LEAVE_TYPES,
  POSITION_LABELS,
  formatPositionLabel,
  CustomHoliday,
  OpdClosureStatus,
  OpdClosureEntry,
  OpdClosureSettings,
  DEFAULT_OPD_CLOSURE_REASON_PRESETS,
  normalizeOpdClosureSettings,
  getThaiWeekdayNameFromDate,
  AdminPinEntry,
  compareStaffByPositionAndStartDate,
  REFERRAL_CLINIC_NAME,
  isDailyWagePosition,
  DEFAULT_OT_COST_CENTER,
  DEFAULT_OT_CONTROLLER_NAME,
  DEFAULT_OT_HOURLY_RATES,
  getOtHourlyRate,
  getStaffEmployeeCode,
  isLegacyGeneratedStaffId,
  isValidEmployeeCodeValue,
  DailyWorkload,
  WorkShift,
  WORKLOAD_SHIFTS,
  DEFAULT_LINE_AUTO_TIME,
  DEFAULT_LINE_GROUP_ID,
  DEFAULT_LINE_TARGET_GROUPS,
  DEFAULT_LINE_SCHEDULES,
  LineAutoReportDayMode,
  LineTargetGroup,
  LineReportSchedule,
  LineReportDayRule,
  LineSendFormat,
  LineGroupReportScope,
  resolveLineSendFormat,
  normalizeLineTimeString,
  normalizeLineGroupReportScope,
  filterLineTargetsForSchedule,
  DEFAULT_BOOBY_OWNER_NAME,
  getClinicNhppd,
  normalizeClinicNhppdMap,
  PREMIUM_CLINIC_GROUP,
  SCREENING_CLINIC_NAME,
  IsoWeekday,
  ALL_ISO_WEEKDAYS,
  WEEKDAY_OPTIONS,
  normalizeOutTimeWeeklySchedule,
  getOutTimeClinicOperatingDays,
  formatOutTimeOperatingDaysShort,
  StaffTransferType,
  StaffTransferRecord,
  getThaiFiscalYearFromIso,
  normalizeStaffTransfers
} from '../types';
import {
  markReferralClinicRemovedByAdmin,
  fetchServerLineStatus,
  LineAutomationStatusInfo,
  LineServerStatusInfo,
  SheetConnectionStatus,
} from '../services/sheetsService';
import {
  getEnvSupabaseConfig,
  isSupabaseConfigured,
  resolveSupabaseConfig,
  SupabaseConnectionStatus,
} from '../services/supabaseService';
import {
  SUPABASE_REQUIRED_TABLES,
  SUPABASE_SCHEMA_SQL,
  SUPABASE_TABLE_LABELS,
} from '../services/supabaseSchemaSql';
import { formatThaiShortDate, getLocalTodayIso } from '../utils/thaiDate';
import {
  buildDailyCensusLineMessage,
  estimateMonthlyLineQuotaUsage,
  resolveLineAutoReportDate,
} from '../utils/lineReport';
import {
  getHolidaysForYear,
  getEffectiveOpdClosuresForYear,
  enumerateIsoDatesInclusive,
} from '../utils/thaiHolidays';
import {
  AdminRole,
  verifyAdminPinWithOwner,
  DEFAULT_PRIMARY_ADMIN_OWNER,
  DEFAULT_ADDITIONAL_ADMIN_SLOTS,
  buildDefaultAdditionalAdminPins,
  buildDefaultUnitAdminPins,
  findDuplicateAdminPinConflict,
} from '../services/adminSecurity';
import { ThaiDateInput } from './ThaiDateInput';
import { 
  ShieldCheck, 
  Users, 
  UserPlus, 
  Search, 
  Settings2, 
  FileSpreadsheet, 
  Save, 
  RotateCcw, 
  Check, 
  Sparkles, 
  AlertCircle,
  ExternalLink,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  RefreshCw,
  CheckCircle2,
  Building2,
  Plus,
  Trash2,
  Link2,
  Share2,
  Copy,
  Unlink,
  CalendarOff,
  Pencil,
  Calendar,
  X,
  Send,
  BellRing,
  Clock,
  Loader2,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  ImageDown,
  Upload,
  Code2,
  AlertTriangle,
  Wifi,
  Calculator,
  Database,
  ArrowRightLeft,
  LogOut
} from 'lucide-react';

interface AdminPanelTabProps {
  staffList: StaffMember[];
  workloads?: DailyWorkload[];
  settings: SystemSettings;
  inTimeClinics: string[];
  outTimeClinics: string[];
  premiumSubClinics?: string[];
  leaveTypes: string[];
  isAdmin: boolean;
  isAdminUnlocked?: boolean;
  adminRole?: AdminRole;
  adminUnitClinic?: string;
  adminOwnerName?: string;
  onNavigateTab?: (tab: 'workload' | 'leave_ot' | 'census' | 'productivity' | 'executive' | 'admin') => void;
  user: User | null;
  onLogin: () => void;
  onLogout: () => void;
  isLoggingIn: boolean;
  onAddStaff: (staff: StaffMember) => void;
  onUpdateStaff?: (staff: StaffMember, previousStaffId?: string) => void;
  onDeleteStaff: (staffId: string) => void;
  onUpdateStaffStatus: (staffId: string, status: StaffStatus) => void;
  onSaveSettings: (settings: SystemSettings) => void;
  onResetData: () => void;
  onSetupSpreadsheet: () => void;
  onSyncSpreadsheet: () => void;
  isSettingUpSheet: boolean;
  isSyncingSheet: boolean;
  onCopyShareLink: () => void;
  onUnlockAdmin?: (pin: string) => boolean;
  onLockAdmin?: () => void;
  lastSyncedAt?: string | null;
  onToggleAutoSync?: (enabled: boolean) => void;
  onConfigureLineAutomation?: (config: {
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
  }) => Promise<{
    ok: boolean;
    error?: string;
    lineAutomation?: LineAutomationStatusInfo;
    gasSynced?: boolean;
    gasError?: string;
  }>;
  onSendLineReportNow?: (params: {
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
  }) => Promise<{ ok: boolean; error?: string }>;
  onFetchLineStatus?: () => Promise<LineAutomationStatusInfo | null>;
  onExportAllToGoogleSheet?: () => void;
  onRecalculateAllWorkloads?: () => Promise<void> | void;
  isRecalculatingWorkloads?: boolean;
  staleWorkloadCount?: number;
  onTestSheetConnection?: (sheetUrlOrId?: string, gasUrl?: string) => Promise<SheetConnectionStatus>;
  onSaveSheetLinkConfig?: (sheetUrlOrId: string, gasUrl: string) => Promise<void> | void;
  sheetConnectionStatus?: SheetConnectionStatus;
  isExportingToSheet?: boolean;
  supabaseConnectionStatus?: SupabaseConnectionStatus;
  onTestSupabaseConnection?: (overrideUrl?: string, overrideAnonKey?: string) => Promise<SupabaseConnectionStatus>;
  onSaveSupabaseConfig?: (url: string, anonKey: string, activatePrimary?: boolean) => Promise<SupabaseConnectionStatus>;
  onSwitchStorageProvider?: (provider: 'sheets' | 'supabase') => Promise<void>;
  onOpenSupabaseMigration?: () => void;
}

export const AdminPanelTab: React.FC<AdminPanelTabProps> = ({
  staffList,
  workloads = [],
  settings,
  inTimeClinics,
  outTimeClinics,
  premiumSubClinics = [...DEFAULT_PREMIUM_SUB_CLINICS],
  leaveTypes,
  isAdmin,
  isAdminUnlocked = false,
  adminRole = 'none',
  adminUnitClinic = '',
  adminOwnerName = '',
  onNavigateTab,
  user: _user,
  onLogin: _onLogin,
  onLogout: _onLogout,
  isLoggingIn: _isLoggingIn,
  onAddStaff,
  onUpdateStaff,
  onDeleteStaff,
  onUpdateStaffStatus,
  onSaveSettings,
  onResetData,
  onSetupSpreadsheet,
  onSyncSpreadsheet,
  onExportAllToGoogleSheet,
  onRecalculateAllWorkloads,
  isRecalculatingWorkloads = false,
  staleWorkloadCount = 0,
  onTestSheetConnection,
  onSaveSheetLinkConfig,
  sheetConnectionStatus,
  isExportingToSheet = false,
  isSettingUpSheet,
  isSyncingSheet,
  onCopyShareLink,
  onUnlockAdmin,
  onLockAdmin,
  lastSyncedAt = null,
  onToggleAutoSync,
  onConfigureLineAutomation,
  onSendLineReportNow,
  onFetchLineStatus,
  supabaseConnectionStatus,
  onTestSupabaseConnection,
  onSaveSupabaseConfig,
  onSwitchStorageProvider,
  onOpenSupabaseMigration,
}) => {
  // Staff search & filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [positionFilter, setPositionFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [clinicFilter, setClinicFilter] = useState<string>('ALL');

  // Add new staff form state (No visible internal Staff ID, with Employee Code)
  const todayStr = getLocalTodayIso();
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [newEmployeeCode, setNewEmployeeCode] = useState<string>('');
  const [newName, setNewName] = useState<string>('');
  const [newPosition, setNewPosition] = useState<StaffPosition>('RN');
  const [newClinic, setNewClinic] = useState<string>(inTimeClinics[0] || IN_TIME_CLINICS[0]);
  const [newStatus, setNewStatus] = useState<StaffStatus>('Active');
  const [newStartDate, setNewStartDate] = useState<string>(todayStr);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [editingOriginalStaffId, setEditingOriginalStaffId] = useState<string | null>(null);
  const [editModalError, setEditModalError] = useState<string>('');
  const [confirmDeleteStaffId, setConfirmDeleteStaffId] = useState<string | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState<boolean>(false);
  const [copiedShareLink, setCopiedShareLink] = useState<boolean>(false);
  const [inlineError, setInlineError] = useState<string>('');

  const openEditStaffModal = (staff: StaffMember) => {
    const resolvedCode = getStaffEmployeeCode(staff);
    setEditingOriginalStaffId(staff.staffId);
    setEditModalError('');
    setEditingStaff({
      ...staff,
      employeeCode: resolvedCode || undefined,
    });
  };

  // Staff Department Transfer state (Internal OPD vs External IPD/ER)
  const EXTERNAL_TRANSFER_PRESETS = [
    'ER (ห้องฉุกเฉิน)',
    'IPD อายุรกรรม',
    'IPD ศัลยกรรม',
    'IPD กุมารเวชกรรม',
    'IPD สูติ-นรีเวชกรรม',
    'ICU',
    'OR (ห้องผ่าตัด)',
    'LR (ห้องคลอด)',
  ];
  const [transferringStaff, setTransferringStaff] = useState<StaffMember | null>(null);
  const [transferType, setTransferType] = useState<StaffTransferType>('INTERNAL_OPD');
  const [transferToClinic, setTransferToClinic] = useState<string>('');
  const [transferExternalUnit, setTransferExternalUnit] = useState<string>('');
  const [transferEffectiveDate, setTransferEffectiveDate] = useState<string>(todayStr);
  const [transferNote, setTransferNote] = useState<string>('');
  const [transferModalError, setTransferModalError] = useState<string>('');
  const [isSavingTransfer, setIsSavingTransfer] = useState<boolean>(false);
  const [showTransferHistory, setShowTransferHistory] = useState<boolean>(true);
  const [transferHistoryFyFilter, setTransferHistoryFyFilter] = useState<string>('ALL');
  const [transferHistoryTypeFilter, setTransferHistoryTypeFilter] = useState<'ALL' | StaffTransferType>('ALL');
  const [confirmDeleteTransferId, setConfirmDeleteTransferId] = useState<string | null>(null);

  const staffTransfers = useMemo(
    () => normalizeStaffTransfers(settings.staffTransfers),
    [settings.staffTransfers]
  );

  const latestTransferByStaffKey = useMemo(() => {
    const map = new Map<string, StaffTransferRecord>();
    staffTransfers.forEach((tr) => {
      if (tr.staffId && !map.has(tr.staffId)) map.set(tr.staffId, tr);
      const nameKey = `name:${(tr.staffName || '').trim()}`;
      if (tr.staffName && !map.has(nameKey)) map.set(nameKey, tr);
    });
    return map;
  }, [staffTransfers]);

  const transferFiscalYears = useMemo(() => {
    const years = new Set<number>();
    staffTransfers.forEach((tr) => years.add(tr.fiscalYear));
    return Array.from(years).sort((a, b) => b - a);
  }, [staffTransfers]);

  const filteredStaffTransfers = useMemo(() => {
    return staffTransfers.filter((tr) => {
      if (transferHistoryFyFilter !== 'ALL' && String(tr.fiscalYear) !== transferHistoryFyFilter) {
        return false;
      }
      if (transferHistoryTypeFilter !== 'ALL' && tr.transferType !== transferHistoryTypeFilter) {
        return false;
      }
      return true;
    });
  }, [staffTransfers, transferHistoryFyFilter, transferHistoryTypeFilter]);

  const openTransferStaffModal = (staff: StaffMember) => {
    setTransferringStaff(staff);
    setTransferType('INTERNAL_OPD');
    const firstOtherClinic =
      allClinicsForFilter.find((c) => c !== staff.homeClinic) || '';
    setTransferToClinic(firstOtherClinic);
    setTransferExternalUnit('');
    setTransferEffectiveDate(todayStr);
    setTransferNote('');
    setTransferModalError('');
    setIsSavingTransfer(false);
  };

  const handleConfirmTransferStaff = async () => {
    if (!transferringStaff || !onUpdateStaff || isSavingTransfer) return;
    setTransferModalError('');

    if (!transferEffectiveDate) {
      setTransferModalError('กรุณาระบุวันที่มีผลการย้ายหน่วยงาน');
      return;
    }

    const fromClinic = transferringStaff.homeClinic;
    let destination = '';
    if (transferType === 'INTERNAL_OPD') {
      destination = transferToClinic.trim();
      if (!destination) {
        setTransferModalError('กรุณาเลือกแผนกตรวจ OPD ปลายทาง');
        return;
      }
      if (destination === fromClinic) {
        setTransferModalError('แผนกปลายทางต้องไม่ซ้ำกับแผนกเดิม');
        return;
      }
    } else {
      destination = transferExternalUnit.trim();
      if (!destination) {
        setTransferModalError('กรุณาเลือกหรือระบุหน่วยงานปลายทาง (เช่น IPD หรือ ER)');
        return;
      }
    }

    const fiscalYear = getThaiFiscalYearFromIso(transferEffectiveDate);
    const empCode = getStaffEmployeeCode(transferringStaff);
    const newRecord: StaffTransferRecord = {
      id: `TR-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      staffId: transferringStaff.staffId,
      ...(empCode ? { employeeCode: empCode } : {}),
      staffName: transferringStaff.name,
      position: transferringStaff.position,
      transferType,
      fromClinic,
      toClinic: destination,
      effectiveDate: transferEffectiveDate,
      fiscalYear,
      ...(transferNote.trim() ? { note: transferNote.trim() } : {}),
      createdAt: new Date().toISOString(),
      ...(adminOwnerName ? { createdBy: adminOwnerName } : {}),
    };

    const updatedMember: StaffMember =
      transferType === 'INTERNAL_OPD'
        ? {
            ...transferringStaff,
            homeClinic: destination,
            status: 'Active',
          }
        : {
            ...transferringStaff,
            status: 'Resigned',
            endDate: transferEffectiveDate,
          };

    setIsSavingTransfer(true);
    try {
      await Promise.resolve(
        onSaveSettings({
          ...settings,
          staffTransfers: [newRecord, ...staffTransfers],
        })
      );
      await Promise.resolve(onUpdateStaff(updatedMember, transferringStaff.staffId));
      setShowTransferHistory(true);
      setTransferringStaff(null);
      setTransferModalError('');
    } finally {
      setIsSavingTransfer(false);
    }
  };

  const handleDeleteTransferRecord = (transferId: string) => {
    const nextList = staffTransfers.filter((tr) => tr.id !== transferId);
    onSaveSettings({
      ...settings,
      staffTransfers: nextList,
    });
    setConfirmDeleteTransferId(null);
  };

  // Clinic, Leave Type & Custom Holiday Management state
  const [newInClinicName, setNewInClinicName] = useState<string>('');
  const [newOutClinicName, setNewOutClinicName] = useState<string>('');
  const [newPremiumClinicName, setNewPremiumClinicName] = useState<string>('');
  const [newLeaveTypeName, setNewLeaveTypeName] = useState<string>('');
  const [newHolidayDate, setNewHolidayDate] = useState<string>(todayStr);
  const [newHolidayName, setNewHolidayName] = useState<string>('');
  const [showBuiltInHolidays, setShowBuiltInHolidays] = useState<boolean>(false);
  const [holidayPreviewYear, setHolidayPreviewYear] = useState<number>(new Date().getFullYear());
  const [closurePreviewYear, setClosurePreviewYear] = useState<number>(new Date().getFullYear());
  const [closureFormStatus, setClosureFormStatus] = useState<OpdClosureStatus>('CLOSED');
  const [closureStartDate, setClosureStartDate] = useState<string>(todayStr);
  const [closureEndDate, setClosureEndDate] = useState<string>(todayStr);
  const [closureReason, setClosureReason] = useState<string>('');
  const [closureFeedback, setClosureFeedback] = useState<string>('');
  const [closureError, setClosureError] = useState<string>('');
  const [editingClosureDate, setEditingClosureDate] = useState<string | null>(null);
  const [editingClosureReason, setEditingClosureReason] = useState<string>('');
  const [editingClosureStatus, setEditingClosureStatus] = useState<OpdClosureStatus>('CLOSED');
  const [showSheetLinkConfig, setShowSheetLinkConfig] = useState<boolean>(false);
  const [isTestingSheet, setIsTestingSheet] = useState<boolean>(false);
  const [copiedCodeGs, setCopiedCodeGs] = useState<boolean>(false);
  const [copyCodeGsError, setCopyCodeGsError] = useState<string>('');

  // Supabase PostgreSQL Configuration State
  const initialSbConfig = useMemo(() => resolveSupabaseConfig(settings), [settings]);
  const envSbConfig = useMemo(() => getEnvSupabaseConfig(), []);
  const [supabaseUrlInput, setSupabaseUrlInput] = useState<string>(initialSbConfig.url);
  const [supabaseAnonKeyInput, setSupabaseAnonKeyInput] = useState<string>(initialSbConfig.anonKey);
  const [showSupabaseKey, setShowSupabaseKey] = useState<boolean>(false);
  const [showSupabaseSql, setShowSupabaseSql] = useState<boolean>(false);
  const [copiedSupabaseSql, setCopiedSupabaseSql] = useState<boolean>(false);
  const [copiedEnvVars, setCopiedEnvVars] = useState<boolean>(false);
  const [isSavingSupabase, setIsSavingSupabase] = useState<boolean>(false);
  const [isTestingSupabase, setIsTestingSupabase] = useState<boolean>(false);
  const [isSwitchingProvider, setIsSwitchingProvider] = useState<boolean>(false);
  const [showSupabaseConfig, setShowSupabaseConfig] = useState<boolean>(
    () => !isSupabaseConfigured(settings)
  );

  useEffect(() => {
    if (isAdminUnlocked && isSupabaseConfigured(settings)) {
      setShowSupabaseConfig(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdminUnlocked]);

  const prevResolvedSbRef = useRef<{ url: string; anonKey: string }>({
    url: initialSbConfig.url,
    anonKey: initialSbConfig.anonKey,
  });
  useEffect(() => {
    const prev = prevResolvedSbRef.current;
    if (initialSbConfig.url && initialSbConfig.url !== prev.url) {
      setSupabaseUrlInput(initialSbConfig.url);
    }
    if (initialSbConfig.anonKey && initialSbConfig.anonKey !== prev.anonKey) {
      setSupabaseAnonKeyInput(initialSbConfig.anonKey);
    }
    prevResolvedSbRef.current = {
      url: initialSbConfig.url,
      anonKey: initialSbConfig.anonKey,
    };
  }, [initialSbConfig.url, initialSbConfig.anonKey]);

  // PIN Security Gate State
  const [pinInput, setPinInput] = useState<string>('');
  const [pinError, setPinError] = useState<string>('');
  const [showPinInputMask, setShowPinInputMask] = useState<boolean>(false);
  const [adminPinSetting, setAdminPinSetting] = useState<string>(settings.adminPin || '');
  const [primaryAdminOwner, setPrimaryAdminOwner] = useState<string>(
    settings.primaryAdminOwner || DEFAULT_PRIMARY_ADMIN_OWNER
  );
  const [additionalAdminPins, setAdditionalAdminPins] = useState<AdminPinEntry[]>(() =>
    settings.additionalAdminPins && settings.additionalAdminPins.length > 0
      ? settings.additionalAdminPins
      : buildDefaultAdditionalAdminPins()
  );
  const [unitAdminPins, setUnitAdminPins] = useState<AdminPinEntry[]>(() =>
    settings.unitAdminPins && settings.unitAdminPins.length > 0
      ? settings.unitAdminPins
      : buildDefaultUnitAdminPins()
  );
  const [showAdminPinSetting, setShowAdminPinSetting] = useState<boolean>(false);
  const [showSystemAdminSection, setShowSystemAdminSection] = useState<boolean>(false);
  const [showUnitAdminSection, setShowUnitAdminSection] = useState<boolean>(false);
  const [showUnitAdminPins, setShowUnitAdminPins] = useState<boolean>(false);
  const [unitAdminSearch, setUnitAdminSearch] = useState<string>('');
  const [adminPinSaveError, setAdminPinSaveError] = useState<string>('');

  // Settings form state (kept in sync with persisted settings)
  const [nhppd, setNhppd] = useState<number>(settings.nhppd);
  const [screeningNhppd, setScreeningNhppd] = useState<number>(settings.screeningNhppd ?? 0.1);
  const [stdHr, setStdHr] = useState<number>(settings.stdHr);
  const [annualHr, setAnnualHr] = useState<number>(settings.annualHr);
  const [workDays, setWorkDays] = useState<number>(settings.workDays);
  const [adminEmailsStr, setAdminEmailsStr] = useState<string>(settings.adminEmails.join(', '));
  const [customSheetUrl, setCustomSheetUrl] = useState<string>(settings.spreadsheetUrl || '');
  const [customGasUrl, setCustomGasUrl] = useState<string>(settings.gasUrl || '');
  const [defaultCostCenter, setDefaultCostCenter] = useState<string>(
    settings.defaultCostCenter || DEFAULT_OT_COST_CENTER
  );
  const [otControllerName, setOtControllerName] = useState<string>(
    settings.otControllerName || DEFAULT_OT_CONTROLLER_NAME
  );
  const [clinicCostCenters, setClinicCostCenters] = useState<Record<string, string>>(
    settings.clinicCostCenters || {}
  );
  const [clinicNhppdMap, setClinicNhppdMap] = useState<Record<string, number>>(() =>
    normalizeClinicNhppdMap(settings.clinicNhppdMap)
  );
  const [nhppdUnitMode, setNhppdUnitMode] = useState<'existing' | 'custom'>('existing');
  const [selectedNhppdClinic, setSelectedNhppdClinic] = useState<string>(
    inTimeClinics[0] || IN_TIME_CLINICS[0]
  );
  const [customNhppdClinicName, setCustomNhppdClinicName] = useState<string>('');
  const [clinicNhppdDraft, setClinicNhppdDraft] = useState<string>(() =>
    String(
      getClinicNhppd(inTimeClinics[0] || IN_TIME_CLINICS[0], settings)
    )
  );
  const [clinicNhppdSavedMsg, setClinicNhppdSavedMsg] = useState<string>('');
  const [selectedCostCenterClinic, setSelectedCostCenterClinic] = useState<string>(
    inTimeClinics[0] || IN_TIME_CLINICS[0]
  );
  const [clinicCostCenterDraft, setClinicCostCenterDraft] = useState<string>(
    (settings.clinicCostCenters || {})[inTimeClinics[0] || IN_TIME_CLINICS[0]] || ''
  );
  const [clinicCostCenterSavedMsg, setClinicCostCenterSavedMsg] = useState<string>('');
  const [otRateNurse, setOtRateNurse] = useState<number>(() =>
    getOtHourlyRate('RN', settings.otHourlyRates)
  );
  const [otRatePn, setOtRatePn] = useState<number>(() =>
    getOtHourlyRate('PN', settings.otHourlyRates)
  );
  const [otRateNa, setOtRateNa] = useState<number>(() =>
    getOtHourlyRate('NA', settings.otHourlyRates)
  );
  const [otRateClerk, setOtRateClerk] = useState<number>(() =>
    getOtHourlyRate('Clerk', settings.otHourlyRates)
  );
  const [otRateServiceWorker, setOtRateServiceWorker] = useState<number>(() =>
    getOtHourlyRate('Service Worker', settings.otHourlyRates)
  );
  const [settingsSaved, setSettingsSaved] = useState<boolean>(false);

  // LINE Messaging API Automation state (Multi-Group + Multi-Schedule + .JPEG)
  const [lineAutoEnabled, setLineAutoEnabled] = useState<boolean>(Boolean(settings.lineAutoEnabled));
  const [lineAutoTime, setLineAutoTime] = useState<string>(() =>
    normalizeLineTimeString(settings.lineAutoTime, DEFAULT_LINE_AUTO_TIME)
  );
  const [lineAutoReportDayMode, setLineAutoReportDayMode] = useState<LineAutoReportDayMode>(
    settings.lineAutoReportDayMode || 'TODAY'
  );
  const [lineAutoShift, setLineAutoShift] = useState<'ALL' | WorkShift>(
    settings.lineAutoShift || 'ในเวลา 08:00-16:00'
  );
  const [lineTargetId, setLineTargetId] = useState<string>(
    settings.lineTargetId || DEFAULT_LINE_GROUP_ID
  );
  const [lineTargetGroups, setLineTargetGroups] = useState<LineTargetGroup[]>(() =>
    (settings.lineTargetGroups && settings.lineTargetGroups.length > 0
      ? settings.lineTargetGroups
      : settings.lineTargetId && settings.lineTargetId.trim() !== DEFAULT_LINE_GROUP_ID
      ? [{ id: settings.lineTargetId.trim(), name: 'กลุ่ม LINE หลัก', enabled: true, reportScope: 'ALL_SHIFTS' as LineGroupReportScope }]
      : DEFAULT_LINE_TARGET_GROUPS
    ).map((g) => ({
      ...g,
      reportScope: normalizeLineGroupReportScope(g.reportScope, g.name),
    }))
  );
  const [newLineGroupId, setNewLineGroupId] = useState<string>('');
  const [newLineGroupName, setNewLineGroupName] = useState<string>('');
  const [newLineGroupScope, setNewLineGroupScope] = useState<LineGroupReportScope>('ALL_SHIFTS');
  const [lineSchedules, setLineSchedules] = useState<LineReportSchedule[]>(() =>
    settings.lineSchedules && settings.lineSchedules.length > 0
      ? settings.lineSchedules.map((s) => ({
          ...s,
          time: normalizeLineTimeString(s.time, DEFAULT_LINE_AUTO_TIME),
        }))
      : DEFAULT_LINE_SCHEDULES.map((s) => ({ ...s }))
  );
  const [lineSendFormat, setLineSendFormat] = useState<LineSendFormat>(() =>
    resolveLineSendFormat(settings.lineSendFormat, settings.lineSendAsImage)
  );
  const lineSendAsImage = lineSendFormat !== 'TEXT_ONLY';
  const [boobyOwnerName, setBoobyOwnerName] = useState<string>(
    settings.boobyOwnerName || DEFAULT_BOOBY_OWNER_NAME
  );
  const [boobyOwnerUserId, setBoobyOwnerUserId] = useState<string>(
    settings.boobyOwnerUserId || ''
  );
  const [boobyGroupMentionOnly, setBoobyGroupMentionOnly] = useState<boolean>(
    settings.boobyGroupMentionOnly !== false
  );
  const [isSavingLineAuto, setIsSavingLineAuto] = useState<boolean>(false);
  const [isTestingLineSend, setIsTestingLineSend] = useState<boolean>(false);
  const [isCheckingLineStatus, setIsCheckingLineStatus] = useState<boolean>(false);
  const [lineStatusInfo, setLineStatusInfo] = useState<LineAutomationStatusInfo | null>(null);
  const [serverLineStatus, setServerLineStatus] = useState<LineServerStatusInfo | null>(null);
  const [lineActionFeedback, setLineActionFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [showLinePreview, setShowLinePreview] = useState<boolean>(false);
  const [showLineSetupGuide, setShowLineSetupGuide] = useState<boolean>(false);

  useEffect(() => {
    setNhppd(settings.nhppd);
    setScreeningNhppd(settings.screeningNhppd ?? 0.1);
    setStdHr(settings.stdHr);
    setAnnualHr(settings.annualHr);
    setWorkDays(settings.workDays);
    setAdminEmailsStr(settings.adminEmails.join(', '));
    setAdminPinSetting(settings.adminPin || '');
    setPrimaryAdminOwner(settings.primaryAdminOwner || DEFAULT_PRIMARY_ADMIN_OWNER);
    setAdditionalAdminPins(
      settings.additionalAdminPins && settings.additionalAdminPins.length > 0
        ? settings.additionalAdminPins
        : buildDefaultAdditionalAdminPins()
    );
    setUnitAdminPins(
      settings.unitAdminPins && settings.unitAdminPins.length > 0
        ? settings.unitAdminPins
        : buildDefaultUnitAdminPins()
    );
    setCustomSheetUrl(settings.spreadsheetUrl || '');
    setCustomGasUrl(settings.gasUrl || '');
    setDefaultCostCenter(settings.defaultCostCenter || DEFAULT_OT_COST_CENTER);
    setOtControllerName(settings.otControllerName || DEFAULT_OT_CONTROLLER_NAME);
    setClinicCostCenters(settings.clinicCostCenters || {});
    setClinicNhppdMap(normalizeClinicNhppdMap(settings.clinicNhppdMap));
    setOtRateNurse(getOtHourlyRate('RN', settings.otHourlyRates));
    setOtRatePn(getOtHourlyRate('PN', settings.otHourlyRates));
    setOtRateNa(getOtHourlyRate('NA', settings.otHourlyRates));
    setOtRateClerk(getOtHourlyRate('Clerk', settings.otHourlyRates));
    setOtRateServiceWorker(getOtHourlyRate('Service Worker', settings.otHourlyRates));
    setLineAutoEnabled(Boolean(settings.lineAutoEnabled));
    setLineAutoTime(normalizeLineTimeString(settings.lineAutoTime, DEFAULT_LINE_AUTO_TIME));
    setLineAutoReportDayMode(settings.lineAutoReportDayMode || 'TODAY');
    setLineAutoShift(settings.lineAutoShift || 'ในเวลา 08:00-16:00');
    setLineTargetId(settings.lineTargetId || DEFAULT_LINE_GROUP_ID);
    if (settings.lineTargetGroups && settings.lineTargetGroups.length > 0) {
      setLineTargetGroups(
        settings.lineTargetGroups.map((g) => ({
          ...g,
          reportScope: normalizeLineGroupReportScope(g.reportScope, g.name),
        }))
      );
    } else if (settings.lineTargetId && settings.lineTargetId.trim() !== DEFAULT_LINE_GROUP_ID) {
      setLineTargetGroups([
        { id: settings.lineTargetId.trim(), name: 'กลุ่ม LINE หลัก', enabled: true, reportScope: 'ALL_SHIFTS' },
      ]);
    } else {
      setLineTargetGroups(DEFAULT_LINE_TARGET_GROUPS.map((g) => ({ ...g })));
    }
    if (settings.lineSchedules && settings.lineSchedules.length > 0) {
      setLineSchedules(
        settings.lineSchedules.map((s) => ({
          ...s,
          time: normalizeLineTimeString(s.time, DEFAULT_LINE_AUTO_TIME),
        }))
      );
    } else {
      setLineSchedules(DEFAULT_LINE_SCHEDULES.map((s) => ({ ...s })));
    }
    setLineSendFormat(resolveLineSendFormat(settings.lineSendFormat, settings.lineSendAsImage));
    setBoobyOwnerName(settings.boobyOwnerName || DEFAULT_BOOBY_OWNER_NAME);
    setBoobyOwnerUserId(settings.boobyOwnerUserId || '');
    setBoobyGroupMentionOnly(settings.boobyGroupMentionOnly !== false);
    const resolvedSb = resolveSupabaseConfig(settings);
    setSupabaseUrlInput(resolvedSb.url);
    setSupabaseAnonKeyInput(resolvedSb.anonKey);
  }, [settings]);

  useEffect(() => {
    setClinicCostCenterDraft(clinicCostCenters[selectedCostCenterClinic] || '');
  }, [selectedCostCenterClinic, clinicCostCenters]);

  useEffect(() => {
    let cancelled = false;
    fetchServerLineStatus(settings.lineTargetId || DEFAULT_LINE_GROUP_ID).then((srv) => {
      if (!cancelled && srv) {
        setServerLineStatus(srv);
      }
    });
    if (isAdminUnlocked && onFetchLineStatus && settings.gasUrl) {
      onFetchLineStatus().then((status) => {
        if (!cancelled && status) {
          setLineStatusInfo(status);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [isAdminUnlocked, settings.gasUrl, settings.lineTargetId, onFetchLineStatus]);

  const resolvedLinePreviewDate = useMemo(
    () => resolveLineAutoReportDate(workloads, lineAutoReportDayMode),
    [workloads, lineAutoReportDayMode]
  );

  const linePreviewMessage = useMemo(
    () =>
      buildDailyCensusLineMessage({
        workloads,
        date: resolvedLinePreviewDate,
        shiftFilter: lineAutoShift,
        inTimeClinics,
        premiumSubClinics,
        includeClinicBreakdown: true,
      }),
    [workloads, resolvedLinePreviewDate, lineAutoShift, inTimeClinics, premiumSubClinics]
  );

  const activeLineTargetIds = useMemo(() => {
    const enabledFromGroups = lineTargetGroups
      .filter((g) => g.enabled && (g.id || '').trim())
      .map((g) => g.id.trim());
    if (enabledFromGroups.length > 0) return Array.from(new Set(enabledFromGroups));
    const single = (lineTargetId || DEFAULT_LINE_GROUP_ID).trim();
    return single ? [single] : [DEFAULT_LINE_GROUP_ID];
  }, [lineTargetGroups, lineTargetId]);

  const monthlyQuotaEstimate = useMemo(
    () =>
      estimateMonthlyLineQuotaUsage({
        schedules: lineSchedules,
        groups: lineTargetGroups,
        sendFormat: lineSendFormat,
        customHolidays: settings.customHolidays || [],
      }),
    [lineSchedules, lineTargetGroups, lineSendFormat, settings.customHolidays]
  );

  const handleApplyFreeTierQuotaPreset = () => {
    setLineAutoEnabled(true);
    setLineSchedules(DEFAULT_LINE_SCHEDULES.map((s) => ({ ...s, sendAsImage: true })));
    setLineAutoTime('15:55');
    setLineAutoReportDayMode('TODAY');
    setLineAutoShift('ในเวลา 08:00-16:00');
    setLineSendFormat('IMAGE_ONLY');
    setLineTargetGroups((prev) =>
      prev.map((g) => ({
        ...g,
        reportScope: (g.name || '').includes('เวรตรวจการ')
          ? 'AFTER_HOURS_AND_HOLIDAYS'
          : normalizeLineGroupReportScope(g.reportScope, g.name),
      }))
    );
    setLineActionFeedback({
      type: 'success',
      text: 'ปรับค่าแนะนำโหมดประหยัดโควต้า (ส่งเฉพาะภาพ .JPEG 1 ข้อความ/รอบ) เรียบร้อยแล้ว — กด "บันทึกและตั้งเวลาอัตโนมัติ" เพื่อใช้งานจริง',
    });
  };

  const handleSaveLineAutomation = async () => {
    setLineActionFeedback(null);
    const cleanedGroups: LineTargetGroup[] = (
      lineTargetGroups.length > 0
        ? lineTargetGroups
        : DEFAULT_LINE_TARGET_GROUPS.map((g) => ({ ...g }))
    )
      .map((g) => ({
        id: (g.id || '').trim(),
        name: (g.name || '').trim() || undefined,
        enabled: Boolean(g.enabled),
        reportScope: normalizeLineGroupReportScope(g.reportScope, g.name),
      }))
      .filter((g) => g.id);

    const enabledIds = cleanedGroups.filter((g) => g.enabled).map((g) => g.id);
    const cleanTargetId = (
      enabledIds[0] ||
      cleanedGroups[0]?.id ||
      lineTargetId ||
      DEFAULT_LINE_GROUP_ID
    ).trim();

    const cleanedSchedules: LineReportSchedule[] = (
      lineSchedules.length > 0
        ? lineSchedules
        : DEFAULT_LINE_SCHEDULES.map((s) => ({ ...s }))
    ).map((s, idx) => ({
      ...s,
      id: s.id || `sch-${idx + 1}`,
      label: (s.label || '').trim() || `รอบที่ ${idx + 1}`,
      time: normalizeLineTimeString(s.time, DEFAULT_LINE_AUTO_TIME),
      sendAsImage: lineSendAsImage,
    }));

    const firstEnabledSched = cleanedSchedules.find((s) => s.enabled) || cleanedSchedules[0];
    const cleanTime = normalizeLineTimeString(
      firstEnabledSched?.time || lineAutoTime,
      DEFAULT_LINE_AUTO_TIME
    );

    if (lineAutoEnabled && enabledIds.length === 0 && !cleanTargetId) {
      setLineActionFeedback({
        type: 'error',
        text: 'กรุณาเปิดใช้งานอย่างน้อย 1 LINE Group ID (ขึ้นต้นด้วย C...) ก่อนบันทึก',
      });
      return;
    }

    let latestSrv = serverLineStatus;
    if (!latestSrv) {
      latestSrv = await fetchServerLineStatus(cleanTargetId, true);
      if (latestSrv) setServerLineStatus(latestSrv);
    }

    const tokenAvailable = Boolean(
      latestSrv?.hasServerToken || lineStatusInfo?.hasToken || settings.lineChannelTokenSet
    );
    if (lineAutoEnabled && !tokenAvailable) {
      setLineActionFeedback({
        type: 'error',
        text: 'ไม่พบ LINE Channel Token บนเซิร์ฟเวอร์นี้ — หากเปิดใช้งานจาก GitHub Pages กรุณาตั้งค่าใน Google Sheets เมนู "🏥 ระบบ OPD รพ.ชลประทาน → ⏰ ตั้งเวลาส่งรายงานเข้า LINE อัตโนมัติ (หลายรอบ)"',
      });
      return;
    }

    if (!onConfigureLineAutomation) return;
    setIsSavingLineAuto(true);
    try {
      const res = await onConfigureLineAutomation({
        enabled: lineAutoEnabled,
        time: cleanTime,
        reportDayMode: firstEnabledSched?.reportDayMode || lineAutoReportDayMode,
        shift: firstEnabledSched?.shift || lineAutoShift,
        targetId: cleanTargetId,
        targetGroups: cleanedGroups,
        schedules: cleanedSchedules,
        sendAsImage: lineSendAsImage,
        sendFormat: lineSendFormat,
        boobyOwnerName: boobyOwnerName.trim() || DEFAULT_BOOBY_OWNER_NAME,
        boobyOwnerUserId: boobyOwnerUserId.trim(),
        boobyGroupMentionOnly,
      });
      if (res.ok) {
        setLineAutoTime(cleanTime);
        setLineTargetId(cleanTargetId);
        setLineTargetGroups(cleanedGroups);
        setLineSchedules(cleanedSchedules);
        if (res.lineAutomation) setLineStatusInfo(res.lineAutomation);
        const srv = await fetchServerLineStatus(cleanTargetId, true);
        if (srv) setServerLineStatus(srv);
        const activeSchedSummary = cleanedSchedules
          .filter((s) => s.enabled)
          .map((s) => `${s.time} น.`)
          .join(', ');
        const formatLabel =
          lineSendFormat === 'IMAGE_ONLY'
            ? 'เฉพาะภาพ .jpeg'
            : lineSendFormat === 'TEXT_ONLY'
            ? 'เฉพาะข้อความ'
            : 'ภาพ .jpeg + ข้อความ';
        if (lineAutoEnabled && res.gasSynced === false) {
          setLineActionFeedback({
            type: 'info',
            text: `บันทึกตั้งค่า (${activeSchedSummary || cleanTime + ' น.'} • ${enabledIds.length} กลุ่ม • ${formatLabel}) แล้ว แต่ซิงค์ไปยัง Google Apps Script ไม่สำเร็จ${
              res.gasError ? `: ${res.gasError}` : ''
            } — กรุณาอัปเดตและ Deploy Code.gs ล่าสุดใน Google Sheets`,
          });
        } else {
          setLineActionFeedback({
            type: 'success',
            text: lineAutoEnabled
              ? `บันทึกและตั้งเวลาส่งอัตโนมัติ ${cleanedSchedules.filter((s) => s.enabled).length} รอบ (${
                  activeSchedSummary || `${cleanTime} น.`
                }) เข้า ${enabledIds.length} กลุ่ม LINE (${formatLabel}) สำเร็จ${
                  res.lineAutomation?.nextRunAt ? ` • รอบถัดไป: ${res.lineAutomation.nextRunAt}` : ''
                }`
              : 'บันทึกการตั้งค่าและปิดการส่งอัตโนมัติเรียบร้อยแล้ว',
          });
        }
      } else {
        setLineActionFeedback({
          type: 'error',
          text: res.error || 'ตั้งค่า LINE อัตโนมัติไม่สำเร็จ',
        });
      }
    } finally {
      setIsSavingLineAuto(false);
    }
  };

  const handleTestSendLineNow = async (overrideSched?: LineReportSchedule) => {
    setLineActionFeedback(null);
    const targetDayMode = overrideSched?.reportDayMode || lineAutoReportDayMode;
    const targetShift = overrideSched?.shift || lineAutoShift;
    const targetIds = overrideSched
      ? filterLineTargetsForSchedule(lineTargetGroups, lineTargetId, overrideSched)
      : filterLineTargetsForSchedule(lineTargetGroups, lineTargetId, { shift: targetShift });
    const cleanTargetId = targetIds[0] || DEFAULT_LINE_GROUP_ID;
    if (targetIds.length === 0) {
      setLineActionFeedback({
        type: 'info',
        text: overrideSched
          ? `รอบ "${overrideSched.label}" ไม่มีกลุ่ม LINE ที่เปิดรับรายงานในช่วงเวลานี้ (ระบบจึงข้ามการส่งอัตโนมัติเพื่อประหยัดโควต้า)`
          : 'กรุณาระบุและเปิดใช้งาน LINE Group ID อย่างน้อย 1 กลุ่มก่อนทดสอบส่ง',
      });
      return;
    }

    let latestSrv = serverLineStatus;
    if (!latestSrv) {
      latestSrv = await fetchServerLineStatus(cleanTargetId, true);
      if (latestSrv) setServerLineStatus(latestSrv);
    }

    if (!latestSrv?.hasServerToken && !lineStatusInfo?.hasToken && !settings.lineChannelTokenSet) {
      setLineActionFeedback({
        type: 'error',
        text: 'ไม่พบ LINE Channel Token บนเซิร์ฟเวอร์นี้ — หากเปิดใช้งานจาก GitHub Pages กรุณาตั้งค่าใน Google Sheets เมนู "🏥 ระบบ OPD รพ.ชลประทาน → ⏰ ตั้งเวลาส่งรายงานเข้า LINE อัตโนมัติ"',
      });
      return;
    }
    if (latestSrv?.hasServerToken && latestSrv.tokenVerified === false && !lineStatusInfo?.hasToken) {
      setLineActionFeedback({
        type: 'error',
        text: latestSrv.tokenError || 'LINE Channel Access Token บนเซิร์ฟเวอร์ไม่ผ่านการยืนยัน (HTTP 401) — กรุณาอัปเดต Token ใหม่ล่าสุดจาก LINE Developers Console',
      });
      return;
    }
    if (!onSendLineReportNow) return;
    const targetDate = resolveLineAutoReportDate(workloads, targetDayMode);
    const msgText =
      lineSendFormat === 'IMAGE_ONLY'
        ? ''
        : overrideSched
        ? buildDailyCensusLineMessage({
            workloads,
            date: targetDate,
            shiftFilter: targetShift,
            inTimeClinics,
            premiumSubClinics,
            includeClinicBreakdown: true,
          })
        : linePreviewMessage;

    setIsTestingLineSend(true);
    try {
      const sendRes = await onSendLineReportNow({
        targetId: cleanTargetId,
        targetIds,
        date: targetDate,
        shift: targetShift,
        ...(overrideSched?.dayRule ? { dayRule: overrideSched.dayRule } : {}),
        reportDayMode: targetDayMode,
        message: msgText,
        sendAsImage: lineSendAsImage,
        sendFormat: lineSendFormat,
      });
      if (sendRes.ok) {
        const formatSuffix =
          lineSendFormat === 'IMAGE_ONLY'
            ? ' (เฉพาะภาพ .jpeg)'
            : lineSendFormat === 'TEXT_ONLY'
            ? ' (เฉพาะข้อความ)'
            : ' (ภาพ .jpeg + ข้อความ)';
        setLineActionFeedback({
          type: 'success',
          text: `ส่งรายงาน${formatSuffix} วันที่ ${formatThaiShortDate(
            targetDate
          )} เข้า ${targetIds.length} กลุ่ม LINE สำเร็จ!`,
        });
        const srv = await fetchServerLineStatus(cleanTargetId, true);
        if (srv) setServerLineStatus(srv);
        if (onFetchLineStatus) {
          const fresh = await onFetchLineStatus();
          if (fresh) setLineStatusInfo(fresh);
        }
      } else {
        const rawErr = sendRes.error || '';
        const is401 = rawErr.includes('401') || rawErr.toLowerCase().includes('authentication failed');
        setLineActionFeedback({
          type: 'error',
          text: is401 && !latestSrv
            ? 'LINE API HTTP 401 (ส่งผ่าน Google Apps Script): Token ที่บันทึกอยู่ใน Google Apps Script (ScriptProperties) ยังเป็นตัวเก่าหรือหมดอายุแล้ว — กรุณาอัปเดต Code.gs ล่าสุด แล้วไปที่ Google Sheets เมนู "🏥 ระบบ OPD รพ.ชลประทาน → 🔑 อัปเดต LINE Token ใหม่ (แก้ Error 401)" เพื่อใส่ Token ตัวใหม่'
            : rawErr ||
              'ส่งรายงานเข้ากลุ่ม LINE ไม่สำเร็จ กรุณาตรวจสอบว่าบอทอยู่ในกลุ่ม LINE และ Group ID ถูกต้อง',
        });
      }
    } finally {
      setIsTestingLineSend(false);
    }
  };

  const handleRefreshLineStatus = async () => {
    setIsCheckingLineStatus(true);
    setLineActionFeedback(null);
    try {
      const cleanTargetId = (activeLineTargetIds[0] || lineTargetId || DEFAULT_LINE_GROUP_ID).trim();
      const srv = await fetchServerLineStatus(cleanTargetId, true);
      if (srv) setServerLineStatus(srv);
      const fresh = onFetchLineStatus ? await onFetchLineStatus() : null;
      if (fresh) setLineStatusInfo(fresh);

      if (srv?.hasServerToken) {
        if (srv.tokenVerified === false) {
          setLineActionFeedback({
            type: 'error',
            text: srv.tokenError || 'LINE Channel Access Token ไม่ถูกต้องหรือหมดอายุ (HTTP 401)',
          });
        } else {
          const groupDesc = srv.groupVerified
            ? `กลุ่ม "${srv.groupName || cleanTargetId}" พร้อมส่งทันที`
            : srv.groupError || `ยังไม่ได้ยืนยันกลุ่ม ${cleanTargetId}`;
          setLineActionFeedback({
            type: srv.groupVerified ? 'success' : 'info',
            text: `Server Proxy พร้อมใช้งาน${srv.botName ? ` (Bot: ${srv.botName})` : ''} • ${groupDesc}${
              fresh?.triggerInstalled ? ` • GAS Trigger ${fresh.time} น. ติดตั้งแล้ว` : ''
            }`,
          });
        }
      } else if (fresh) {
        if (fresh.hasToken && fresh.tokenVerified === false) {
          setLineActionFeedback({
            type: 'error',
            text: `Token ใน Google Apps Script ไม่ผ่านการยืนยัน: ${
              fresh.tokenError || 'HTTP 401'
            } — กรุณาอัปเดตผ่านเมนู Google Sheets "🔑 อัปเดต LINE Token ใหม่ (แก้ Error 401)"`,
          });
        } else {
          setLineActionFeedback({
            type: fresh.tokenVerified ? 'success' : 'info',
            text: `${
              fresh.tokenVerified
                ? `Apps Script Token พร้อมส่ง${fresh.botName ? ` (Bot: ${fresh.botName})` : ''}${
                    fresh.groupName ? ` • กลุ่ม "${fresh.groupName}"` : ''
                  }`
                : 'เชื่อมต่อ Google Apps Script ปกติ'
            } • ${
              fresh.triggerInstalled
                ? `ติดตั้งทริกเกอร์แล้ว ${fresh.triggerCount} ตัว (รอบถัดไป: ${fresh.nextRunAt || '-'})`
                : 'ยังไม่ได้ติดตั้งทริกเกอร์ส่งอัตโนมัติ'
            }`,
          });
        }
      } else {
        setLineActionFeedback({
          type: 'error',
          text: 'ไม่สามารถตรวจสอบสถานะ Server Proxy หรือ Google Apps Script ได้',
        });
      }
    } finally {
      setIsCheckingLineStatus(false);
    }
  };

  useEffect(() => {
    if (inTimeClinics.length > 0 && !inTimeClinics.includes(newClinic)) {
      setNewClinic(inTimeClinics[0]);
    }
  }, [inTimeClinics, newClinic]);

  const handlePinSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const match = verifyAdminPinWithOwner(pinInput, settings);
    if (match.valid) {
      setPinError('');
      if (onUnlockAdmin) {
        onUnlockAdmin(pinInput.trim());
      }
      setPinInput('');
    } else {
      setPinError('รหัสผ่านไม่ถูกต้อง กรุณาระบุรหัสผ่านความปลอดภัยที่ถูกต้อง');
    }
  };

  const handleKeypadPress = (val: string) => {
    setPinError('');
    if (val === 'CLEAR') {
      setPinInput('');
    } else if (val === 'BACK') {
      setPinInput(prev => prev.slice(0, -1));
    } else {
      if (pinInput.length < 10) {
        const next = pinInput + val;
        setPinInput(next);
        if (next.length === 4 && verifyAdminPinWithOwner(next, settings).valid) {
          setTimeout(() => {
            if (onUnlockAdmin) onUnlockAdmin(next);
            setPinInput('');
            setPinError('');
          }, 150);
        }
      }
    }
  };

  // Combined clinic list for filter dropdown
  const allClinicsForFilter = useMemo(() => {
    return Array.from(new Set([...inTimeClinics, ...outTimeClinics]));
  }, [inTimeClinics, outTimeClinics]);

  const allClinicsForNhppd = useMemo(() => {
    return Array.from(
      new Set([
        ...inTimeClinics,
        ...outTimeClinics,
        PREMIUM_CLINIC_GROUP,
        ...Object.keys(clinicNhppdMap),
      ])
    );
  }, [inTimeClinics, outTimeClinics, clinicNhppdMap]);

  useEffect(() => {
    if (nhppdUnitMode === 'existing' && selectedNhppdClinic) {
      const resolved = getClinicNhppd(selectedNhppdClinic, {
        ...settings,
        nhppd: Number(nhppd) > 0 ? Number(nhppd) : settings.nhppd,
        screeningNhppd: Number(screeningNhppd) > 0 ? Number(screeningNhppd) : settings.screeningNhppd,
        clinicNhppdMap,
      });
      setClinicNhppdDraft(String(resolved));
    }
  }, [nhppdUnitMode, selectedNhppdClinic, clinicNhppdMap, nhppd, screeningNhppd, settings]);

  // Filtered staff list (sorted strictly by Position 1→6 then Start Date ascending)
  const filteredStaff = useMemo(() => {
    return staffList
      .filter(s => {
        const q = searchQuery.toLowerCase().trim();
        const posLabel = formatPositionLabel(s.position).toLowerCase();
        const resolvedCode = getStaffEmployeeCode(s).toLowerCase();
        const matchSearch = !q ||
          s.name.toLowerCase().includes(q) ||
          resolvedCode.includes(q) ||
          s.staffId.toLowerCase().includes(q) ||
          s.position.toLowerCase().includes(q) ||
          posLabel.includes(q) ||
          s.homeClinic.toLowerCase().includes(q);
        const matchPos = positionFilter === 'ALL' || s.position === positionFilter;
        const matchStat = statusFilter === 'ALL' || s.status === statusFilter;
        const matchClinic = clinicFilter === 'ALL' || s.homeClinic === clinicFilter;

        return matchSearch && matchPos && matchStat && matchClinic;
      })
      .sort(compareStaffByPositionAndStartDate);
  }, [staffList, searchQuery, positionFilter, statusFilter, clinicFilter]);

  // Statistics
  const activeCount = staffList.filter(s => s.status === 'Active').length;
  const resignedCount = staffList.filter(s => s.status === 'Resigned').length;
  const retiredCount = staffList.filter(s => s.status === 'Retired').length;

  const inlineErrorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (inlineError) {
      setTimeout(() => {
        inlineErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 30);
    }
  }, [inlineError]);

  // Handle Add Staff (use employee code as canonical Staff_ID)
  const handleAddStaffSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = newEmployeeCode.trim();
    const cleanName = newName.trim();
    if (!cleanCode) {
      setInlineError('กรุณาระบุรหัสบุคลากร (ใช้เป็น Staff_ID เช่น 20708302)');
      return;
    }
    if (!isValidEmployeeCodeValue(cleanCode)) {
      setInlineError('รหัสบุคลากรไม่ถูกต้อง (กรุณาระบุเลขรหัสบุคลากรจริง เช่น 20708302)');
      return;
    }
    const dupCodeStaff = staffList.find(
      (s) => s.staffId === cleanCode || getStaffEmployeeCode(s) === cleanCode
    );
    if (dupCodeStaff) {
      setInlineError(`รหัสบุคลากร "${cleanCode}" มีอยู่ในระบบแล้ว (${dupCodeStaff.name})`);
      return;
    }
    if (!cleanName) {
      setInlineError('กรุณาระบุชื่อ-นามสกุลเจ้าหน้าที่');
      return;
    }
    setInlineError('');

    const staff: StaffMember = {
      staffId: cleanCode,
      employeeCode: cleanCode,
      name: cleanName,
      position: newPosition,
      homeClinic: newClinic,
      status: newStatus,
      startDate: newStartDate || todayStr,
    };

    onAddStaff(staff);
    setNewEmployeeCode('');
    setNewName('');
    setNewStatus('Active');
    setNewStartDate(getLocalTodayIso());
    setShowAddForm(false);
  };

  // Clinic Management Handlers (immediately saved & persisted)
  const handleAddInTimeClinic = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newInClinicName.trim();
    if (!trimmed) return;
    if (inTimeClinics.includes(trimmed)) {
      setInlineError(`แผนก "${trimmed}" มีอยู่ในรายการในเวลาแล้ว`);
      return;
    }
    setInlineError('');
    if (trimmed === REFERRAL_CLINIC_NAME) {
      markReferralClinicRemovedByAdmin(false);
    }
    onSaveSettings({
      ...settings,
      inTimeClinics: [...inTimeClinics, trimmed],
      outTimeClinics,
    });
    setNewInClinicName('');
  };

  const handleRemoveInTimeClinic = (clinicName: string) => {
    if (inTimeClinics.length <= 1) {
      setInlineError('ต้องมีแผนกตรวจในเวลาอย่างน้อย 1 แผนก');
      return;
    }
    setInlineError('');
    if (clinicName === REFERRAL_CLINIC_NAME) {
      markReferralClinicRemovedByAdmin(true);
    }
    onSaveSettings({
      ...settings,
      inTimeClinics: inTimeClinics.filter(c => c !== clinicName),
      outTimeClinics,
    });
  };

  const handleAddOutTimeClinic = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newOutClinicName.trim();
    if (!trimmed) return;
    if (outTimeClinics.includes(trimmed)) {
      setInlineError(`แผนก "${trimmed}" มีอยู่ในรายการนอกเวลาแล้ว`);
      return;
    }
    setInlineError('');
    onSaveSettings({
      ...settings,
      inTimeClinics,
      outTimeClinics: [...outTimeClinics, trimmed],
    });
    setNewOutClinicName('');
  };

  const outTimeWeeklySchedule = useMemo(
    () => normalizeOutTimeWeeklySchedule(settings.outTimeWeeklySchedule),
    [settings.outTimeWeeklySchedule]
  );

  const isPremiumInOutTime = outTimeClinics.includes(PREMIUM_CLINIC_GROUP);

  const handleToggleOutTimeClinicWeekday = (clinicName: string, day: IsoWeekday) => {
    setInlineError('');
    const currentDays = getOutTimeClinicOperatingDays(clinicName, outTimeWeeklySchedule);
    const exists = currentDays.includes(day);
    const nextDays = exists
      ? currentDays.filter((d) => d !== day)
      : [...currentDays, day].sort((a, b) => a - b);
    const nextOutClinics =
      clinicName === PREMIUM_CLINIC_GROUP && !outTimeClinics.includes(PREMIUM_CLINIC_GROUP)
        ? [...outTimeClinics, PREMIUM_CLINIC_GROUP]
        : outTimeClinics;
    onSaveSettings({
      ...settings,
      inTimeClinics,
      outTimeClinics: nextOutClinics,
      outTimeWeeklySchedule: {
        ...outTimeWeeklySchedule,
        [clinicName]: nextDays,
      },
    });
  };

  const handleSetOutTimeClinicWeekdaysPreset = (clinicName: string, presetDays: IsoWeekday[]) => {
    setInlineError('');
    const nextOutClinics =
      clinicName === PREMIUM_CLINIC_GROUP && !outTimeClinics.includes(PREMIUM_CLINIC_GROUP)
        ? [...outTimeClinics, PREMIUM_CLINIC_GROUP]
        : outTimeClinics;
    onSaveSettings({
      ...settings,
      inTimeClinics,
      outTimeClinics: nextOutClinics,
      outTimeWeeklySchedule: {
        ...outTimeWeeklySchedule,
        [clinicName]: [...presetDays].sort((a, b) => a - b),
      },
    });
  };

  const handleQuickAddPremiumToOutTime = () => {
    setInlineError('');
    if (outTimeClinics.includes(PREMIUM_CLINIC_GROUP)) return;
    onSaveSettings({
      ...settings,
      inTimeClinics,
      outTimeClinics: [...outTimeClinics, PREMIUM_CLINIC_GROUP],
    });
  };

  const handleRemoveOutTimeClinic = (clinicName: string) => {
    if (outTimeClinics.length <= 1) {
      setInlineError('ต้องมีแผนกตรวจนอกเวลาอย่างน้อย 1 แผนก');
      return;
    }
    setInlineError('');
    onSaveSettings({
      ...settings,
      inTimeClinics,
      outTimeClinics: outTimeClinics.filter(c => c !== clinicName),
    });
  };

  const handleRestoreDefaultClinics = () => {
    setInlineError('');
    markReferralClinicRemovedByAdmin(false);
    onSaveSettings({
      ...settings,
      inTimeClinics: [...IN_TIME_CLINICS],
      outTimeClinics: [...OUT_TIME_CLINICS],
    });
  };

  const handleAddPremiumSubClinic = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPremiumClinicName.trim();
    if (!trimmed) return;
    if (premiumSubClinics.includes(trimmed)) {
      setInlineError(`แผนก "${trimmed}" มีอยู่ในศูนย์ปัญญาภิรมย์แล้ว`);
      return;
    }
    setInlineError('');
    onSaveSettings({
      ...settings,
      inTimeClinics,
      outTimeClinics,
      premiumSubClinics: [...premiumSubClinics, trimmed],
    });
    setNewPremiumClinicName('');
  };

  const handleRemovePremiumSubClinic = (clinicName: string) => {
    if (premiumSubClinics.length <= 1) {
      setInlineError('ต้องมีแผนกย่อยในศูนย์ปัญญาภิรมย์อย่างน้อย 1 แผนก');
      return;
    }
    setInlineError('');
    onSaveSettings({
      ...settings,
      inTimeClinics,
      outTimeClinics,
      premiumSubClinics: premiumSubClinics.filter(c => c !== clinicName),
    });
  };

  const handleRestoreDefaultPremiumSubClinics = () => {
    setInlineError('');
    onSaveSettings({
      ...settings,
      inTimeClinics,
      outTimeClinics,
      premiumSubClinics: [...DEFAULT_PREMIUM_SUB_CLINICS],
    });
  };

  // Save custom spreadsheet link/ID (+ Apps Script Web App URL) and verify/export immediately
  const handleSaveSheetLink = () => {
    const raw = customSheetUrl.trim();
    const trimmedGas = customGasUrl.trim();
    if (onSaveSheetLinkConfig) {
      void onSaveSheetLinkConfig(raw, trimmedGas);
      return;
    }
    if (!raw && !trimmedGas) {
      onSaveSettings({
        ...settings,
        spreadsheetId: undefined,
        spreadsheetUrl: undefined,
        gasUrl: undefined,
        isUnlinked: true,
      });
      return;
    }
    const idMatch = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    const extractedId = raw ? (idMatch ? idMatch[1] : raw) : settings.spreadsheetId;
    const normalizedUrl = raw
      ? raw.startsWith('http')
        ? raw
        : `https://docs.google.com/spreadsheets/d/${extractedId}/edit`
      : settings.spreadsheetUrl;

    onSaveSettings({
      ...settings,
      spreadsheetId: extractedId,
      spreadsheetUrl: normalizedUrl,
      gasUrl: trimmedGas || undefined,
      isUnlinked: false,
    });
  };

  const handleUnlinkSheet = () => {
    setCustomSheetUrl('');
    setCustomGasUrl('');
    if (onSaveSheetLinkConfig) {
      void onSaveSheetLinkConfig('', '');
      return;
    }
    onSaveSettings({
      ...settings,
      spreadsheetId: undefined,
      spreadsheetUrl: undefined,
      gasUrl: undefined,
      isUnlinked: true,
    });
  };

  const handleTestSheetConnectionClick = async () => {
    if (!onTestSheetConnection) return;
    setIsTestingSheet(true);
    try {
      await onTestSheetConnection(
        customSheetUrl.trim() || settings.spreadsheetId || '',
        customGasUrl.trim() || settings.gasUrl || ''
      );
    } finally {
      setIsTestingSheet(false);
    }
  };

  const handleCopyCodeGs = async () => {
    setCopyCodeGsError('');
    try {
      const candidates = ['/api/sheets/code-gs', './Code.gs'];
      let codeText = '';
      let lastErr = '';
      for (const url of candidates) {
        try {
          const res = await fetch(url, { cache: 'no-store' });
          if (!res.ok) {
            lastErr = `HTTP ${res.status}`;
            continue;
          }
          const raw = await res.text();
          const normalized = raw.replace(/\r\n/g, '\n').trim() + '\n';
          if (
            normalized.includes('function doGet') &&
            normalized.includes('SHEET_NAMES') &&
            !/^\s*<!doctype\s+html/i.test(normalized) &&
            !/^\s*<html/i.test(normalized)
          ) {
            codeText = normalized;
            break;
          }
          lastErr = 'ข้อมูลที่ได้รับไม่ใช่ไฟล์ Code.gs';
        } catch (fetchErr: any) {
          lastErr = String(fetchErr?.message || 'เชื่อมต่อไม่สำเร็จ');
        }
      }
      if (!codeText) {
        throw new Error(lastErr || 'ไม่พบไฟล์ Code.gs');
      }
      try {
        await navigator.clipboard.writeText(codeText);
      } catch {
        const textarea = document.createElement('textarea');
        textarea.value = codeText;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedCodeGs(true);
      setTimeout(() => setCopiedCodeGs(false), 3000);
    } catch (err: any) {
      setCopyCodeGsError(`ไม่สามารถโหลด Code.gs ได้ (${err?.message || 'กรุณาเปิดไฟล์ Code.gs ในโปรเจกต์'})`);
    }
  };

  const handleCopyLinkClick = () => {
    onCopyShareLink();
    setCopiedShareLink(true);
    setTimeout(() => setCopiedShareLink(false), 2500);
  };

  const shareableOpdUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const base = `${window.location.origin}${window.location.pathname}`;
    const qp = new URLSearchParams();
    const resolvedSb = resolveSupabaseConfig(settings);
    if (resolvedSb.url && resolvedSb.anonKey) {
      qp.set('sbUrl', resolvedSb.url);
      qp.set('sbKey', resolvedSb.anonKey);
      if (settings.storageProvider === 'supabase') qp.set('provider', 'supabase');
    }
    if (settings.spreadsheetId) qp.set('sheetId', settings.spreadsheetId);
    if (settings.gasUrl?.trim()) qp.set('gasUrl', settings.gasUrl.trim());
    const qs = qp.toString();
    return qs ? `${base}?${qs}` : base;
  }, [settings]);

  const handleTestSupabaseClick = async () => {
    if (!onTestSupabaseConnection) return;
    setIsTestingSupabase(true);
    try {
      await onTestSupabaseConnection(supabaseUrlInput.trim(), supabaseAnonKeyInput.trim());
    } finally {
      setIsTestingSupabase(false);
    }
  };

  const handleSaveSupabaseClick = async (activatePrimary?: boolean) => {
    if (!onSaveSupabaseConfig) return;
    setIsSavingSupabase(true);
    try {
      await onSaveSupabaseConfig(
        supabaseUrlInput.trim(),
        supabaseAnonKeyInput.trim(),
        activatePrimary
      );
    } finally {
      setIsSavingSupabase(false);
    }
  };

  const handleSwitchProviderClick = async (provider: 'sheets' | 'supabase') => {
    if (!onSwitchStorageProvider) return;
    setIsSwitchingProvider(true);
    try {
      await onSwitchStorageProvider(provider);
    } finally {
      setIsSwitchingProvider(false);
    }
  };

  const handleCopySupabaseSql = async () => {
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
    setCopiedSupabaseSql(true);
    setTimeout(() => setCopiedSupabaseSql(false), 3000);
  };

  const handleCopyEnvVars = async () => {
    const cleanUrl = (supabaseUrlInput.trim() || envSbConfig.url || '').replace(/\/+$/, '');
    const cleanKey = supabaseAnonKeyInput.trim() || envSbConfig.anonKey || '';
    if (!cleanUrl || !cleanKey) return;
    const payload = `VITE_SUPABASE_URL=${cleanUrl}\nVITE_SUPABASE_ANON_KEY=${cleanKey}`;
    try {
      await navigator.clipboard.writeText(payload);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = payload;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedEnvVars(true);
    setTimeout(() => setCopiedEnvVars(false), 3000);
  };

  // Leave Type Management Handlers (Admin Add / Remove)
  const handleAddLeaveType = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newLeaveTypeName.trim();
    if (!trimmed) return;
    if (leaveTypes.includes(trimmed)) {
      setInlineError(`ประเภทการลา "${trimmed}" มีอยู่ในรายการแล้ว`);
      return;
    }
    setInlineError('');
    onSaveSettings({
      ...settings,
      leaveTypes: [...leaveTypes, trimmed],
    });
    setNewLeaveTypeName('');
  };

  const handleRemoveLeaveType = (typeName: string) => {
    if (leaveTypes.length <= 1) {
      setInlineError('ต้องมีประเภทการลาอย่างน้อย 1 รายการ');
      return;
    }
    setInlineError('');
    onSaveSettings({
      ...settings,
      leaveTypes: leaveTypes.filter((lt) => lt !== typeName),
    });
  };

  const handleRestoreDefaultLeaveTypes = () => {
    setInlineError('');
    onSaveSettings({
      ...settings,
      leaveTypes: [...LEAVE_TYPES],
    });
  };

  // Custom Hospital Holiday Handlers
  const customHolidays: CustomHoliday[] = useMemo(() => {
    return [...(settings.customHolidays || [])].sort((a, b) => a.date.localeCompare(b.date));
  }, [settings.customHolidays]);

  const builtInHolidaysForPreview = useMemo(() => {
    const map = getHolidaysForYear(holidayPreviewYear, []);
    return Array.from(map.entries())
      .map(([date, info]) => ({ date, name: info.name }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [holidayPreviewYear]);

  const handleAddCustomHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    const dateVal = newHolidayDate.trim();
    const nameVal = newHolidayName.trim();
    if (!dateVal) {
      setInlineError('กรุณาเลือกวันที่วันหยุดพิเศษ');
      return;
    }
    if (!nameVal) {
      setInlineError('กรุณาระบุชื่อวันหยุดพิเศษ');
      return;
    }
    setInlineError('');
    const nextList = [
      ...customHolidays.filter((h) => h.date !== dateVal),
      { date: dateVal, name: nameVal },
    ].sort((a, b) => a.date.localeCompare(b.date));

    onSaveSettings({
      ...settings,
      customHolidays: nextList,
    });
    setNewHolidayName('');
  };

  const handleRemoveCustomHoliday = (dateVal: string) => {
    setInlineError('');
    onSaveSettings({
      ...settings,
      customHolidays: customHolidays.filter((h) => h.date !== dateVal),
    });
  };

  // Full OPD Closure Management (New Year, Songkran auto rules + custom open/close overrides with reason)
  const opdClosureSettings: OpdClosureSettings = useMemo(
    () => normalizeOpdClosureSettings(settings.opdClosureSettings),
    [settings.opdClosureSettings]
  );

  const effectiveOpdClosuresForYear = useMemo(
    () => getEffectiveOpdClosuresForYear(closurePreviewYear, opdClosureSettings, customHolidays),
    [closurePreviewYear, opdClosureSettings, customHolidays]
  );

  const showClosureToast = (msg: string) => {
    setClosureFeedback(msg);
    window.setTimeout(() => {
      setClosureFeedback((prev) => (prev === msg ? '' : prev));
    }, 3500);
  };

  const handleToggleAutoFestival = (key: 'autoNewYearClosed' | 'autoSongkranClosed') => {
    const nextVal = !opdClosureSettings[key];
    const nextSettings: OpdClosureSettings = {
      ...opdClosureSettings,
      [key]: nextVal,
    };
    onSaveSettings({
      ...settings,
      opdClosureSettings: nextSettings,
    });
    const label = key === 'autoNewYearClosed' ? 'เทศกาลปีใหม่' : 'เทศกาลสงกรานต์';
    showClosureToast(
      nextVal
        ? `เปิดใช้การปิดให้บริการอัตโนมัติช่วง${label}แล้ว`
        : `ปิดการตั้งค่าอัตโนมัติช่วง${label}แล้ว (ยังกำหนดรายวันได้)`
    );
  };

  const handleSaveOpdClosureRange = (e: React.FormEvent) => {
    e.preventDefault();
    const startVal = closureStartDate.trim();
    const endVal = (closureEndDate || closureStartDate).trim();
    const reasonVal = closureReason.trim();
    if (!startVal) {
      setClosureError('กรุณาเลือกวันที่เริ่มต้น');
      return;
    }
    if (!reasonVal) {
      setClosureError('กรุณาระบุเหตุผลการปิดหรือเปิดให้บริการ OPD');
      return;
    }
    const dates = enumerateIsoDatesInclusive(startVal, endVal, 60);
    if (dates.length === 0) {
      setClosureError('ช่วงวันที่ไม่ถูกต้อง');
      return;
    }
    setClosureError('');
    const nowIso = new Date().toISOString();
    const actorName = (adminOwnerName || '').trim() || 'ผู้ดูแลระบบ';
    const nextMap = new Map<string, OpdClosureEntry>();
    opdClosureSettings.entries.forEach((item) => nextMap.set(item.date, item));

    dates.forEach((d) => {
      const existing = nextMap.get(d);
      nextMap.set(d, {
        date: d,
        status: closureFormStatus,
        reason: reasonVal,
        category: existing?.category || 'CUSTOM',
        updatedAt: nowIso,
        updatedBy: actorName,
      });
    });

    const nextEntries = Array.from(nextMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    onSaveSettings({
      ...settings,
      opdClosureSettings: {
        ...opdClosureSettings,
        entries: nextEntries,
      },
    });
    const firstYear = Number(dates[0].slice(0, 4));
    if (Number.isFinite(firstYear)) setClosurePreviewYear(firstYear);
    setClosureReason('');
    showClosureToast(
      `บันทึกสถานะ "${closureFormStatus === 'CLOSED' ? 'ปิดให้บริการทั้ง OPD' : 'เปิดให้บริการกรณีพิเศษ'}" จำนวน ${dates.length} วันเรียบร้อยแล้ว`
    );
  };

  const handleQuickToggleOpdClosureDate = (
    dateVal: string,
    targetStatus: OpdClosureStatus,
    fallbackReason: string,
    category: OpdClosureEntry['category'] = 'CUSTOM'
  ) => {
    const nowIso = new Date().toISOString();
    const actorName = (adminOwnerName || '').trim() || 'ผู้ดูแลระบบ';
    const nextMap = new Map<string, OpdClosureEntry>();
    opdClosureSettings.entries.forEach((item) => nextMap.set(item.date, item));
    const reasonText =
      targetStatus === 'OPEN'
        ? fallbackReason || 'เปิดให้บริการกรณีพิเศษ'
        : fallbackReason || 'ปิดให้บริการทั้ง OPD';
    nextMap.set(dateVal, {
      date: dateVal,
      status: targetStatus,
      reason: reasonText,
      category,
      updatedAt: nowIso,
      updatedBy: actorName,
    });
    onSaveSettings({
      ...settings,
      opdClosureSettings: {
        ...opdClosureSettings,
        entries: Array.from(nextMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      },
    });
    showClosureToast(
      `อัปเดตวันที่ ${formatThaiShortDate(dateVal)} เป็น "${targetStatus === 'CLOSED' ? 'ปิดทั้ง OPD' : 'เปิดให้บริการ'}" แล้ว`
    );
  };

  const handleStartEditOpdClosure = (row: {
    date: string;
    isClosed: boolean;
    reason: string;
  }) => {
    setEditingClosureDate(row.date);
    setEditingClosureStatus(row.isClosed ? 'CLOSED' : 'OPEN');
    setEditingClosureReason(row.reason);
    setClosureError('');
  };

  const handleConfirmEditOpdClosure = (dateVal: string, category: OpdClosureEntry['category']) => {
    const trimmed = editingClosureReason.trim();
    if (!trimmed) {
      setClosureError('กรุณาระบุเหตุผลการปิดหรือเปิดให้บริการ');
      return;
    }
    setClosureError('');
    handleQuickToggleOpdClosureDate(dateVal, editingClosureStatus, trimmed, category);
    setEditingClosureDate(null);
    setEditingClosureReason('');
  };

  const handleResetOpdClosureOverride = (dateVal: string) => {
    const nextEntries = opdClosureSettings.entries.filter((item) => item.date !== dateVal);
    onSaveSettings({
      ...settings,
      opdClosureSettings: {
        ...opdClosureSettings,
        entries: nextEntries,
      },
    });
    if (editingClosureDate === dateVal) {
      setEditingClosureDate(null);
    }
    showClosureToast(`ลบรายการกำหนดเองวันที่ ${formatThaiShortDate(dateVal)} และคืนค่าปฏิทินอัตโนมัติแล้ว`);
  };

  // Handle Save Settings
  const handleSaveSettingsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const emails = adminEmailsStr
      .split(',')
      .map(e => e.trim().toLowerCase())
      .filter(e => e.length > 0);

    const normalizedExtraPins: AdminPinEntry[] = DEFAULT_ADDITIONAL_ADMIN_SLOTS.map((slot, idx) => {
      const current = additionalAdminPins.find(item => item.id === slot.id) || additionalAdminPins[idx];
      return {
        id: slot.id,
        ownerName: current?.ownerName?.trim() || slot.defaultOwnerName,
        pin: current?.pin?.trim() || '',
        role: 'system',
      };
    });

    const normalizedUnitPins: AdminPinEntry[] = unitAdminPins.map((u, idx) => {
      const clinic = (u.clinic || '').trim();
      return {
        id: (u.id || '').trim() || `unit-custom-${idx + 1}`,
        ownerName: (u.ownerName || '').trim() || (clinic ? `แอดมิน ${clinic}` : `แอดมินหน่วยงาน ${idx + 1}`),
        clinic,
        pin: (u.pin || '').trim(),
        role: 'unit',
      };
    });

    const duplicatePinError = findDuplicateAdminPinConflict({
      primaryPin: adminPinSetting.trim(),
      primaryOwner: primaryAdminOwner.trim() || DEFAULT_PRIMARY_ADMIN_OWNER,
      additionalPins: normalizedExtraPins,
      unitPins: normalizedUnitPins,
    });
    if (duplicatePinError) {
      setAdminPinSaveError(duplicatePinError);
      setShowSystemAdminSection(true);
      setShowUnitAdminSection(true);
      return;
    }
    setAdminPinSaveError('');

    const nurseRate = Number(otRateNurse) > 0 ? Number(otRateNurse) : DEFAULT_OT_HOURLY_RATES.RN;
    const pnRate = Number(otRatePn) > 0 ? Number(otRatePn) : DEFAULT_OT_HOURLY_RATES.PN;
    const naRate = Number(otRateNa) > 0 ? Number(otRateNa) : DEFAULT_OT_HOURLY_RATES.NA;
    const clerkRate = Number(otRateClerk) > 0 ? Number(otRateClerk) : DEFAULT_OT_HOURLY_RATES.Clerk;
    const swRate =
      Number(otRateServiceWorker) > 0
        ? Number(otRateServiceWorker)
        : DEFAULT_OT_HOURLY_RATES['Service Worker'];

    const updated: SystemSettings = {
      ...settings,
      nhppd: Number(nhppd) > 0 ? Number(nhppd) : 0.4,
      screeningNhppd: Number(screeningNhppd) > 0 ? Number(screeningNhppd) : 0.1,
      clinicNhppdMap: normalizeClinicNhppdMap(clinicNhppdMap),
      stdHr: Number(stdHr) || 7,
      annualHr: Number(annualHr) || 2080,
      workDays: Number(workDays) || 245,
      adminEmails: emails.length > 0 ? emails : settings.adminEmails,
      adminPin: adminPinSetting.trim(),
      primaryAdminOwner: primaryAdminOwner.trim() || DEFAULT_PRIMARY_ADMIN_OWNER,
      additionalAdminPins: normalizedExtraPins,
      unitAdminPins: normalizedUnitPins,
      inTimeClinics,
      outTimeClinics,
      premiumSubClinics,
      leaveTypes,
      gasUrl: settings.isUnlinked ? undefined : customGasUrl.trim() || settings.gasUrl || undefined,
      isUnlinked: settings.isUnlinked,
      defaultCostCenter: defaultCostCenter.trim() || DEFAULT_OT_COST_CENTER,
      clinicCostCenters,
      otControllerName: otControllerName.trim() || DEFAULT_OT_CONTROLLER_NAME,
      otHourlyRates: {
        HN: nurseRate,
        RN: nurseRate,
        'RN (Daily Wage)': nurseRate,
        PN: pnRate,
        'PN (Daily Wage)': pnRate,
        NA: naRate,
        PCA: naRate,
        'NA (Daily Wage)': naRate,
        Clerk: clerkRate,
        'Clerk (Referral)': clerkRate,
        'Clerk (Daily Wage)': clerkRate,
        'Service Worker': swRate,
        'Service Worker (Daily Wage)': swRate,
      },
      boobyOwnerName: boobyOwnerName.trim() || DEFAULT_BOOBY_OWNER_NAME,
      boobyOwnerUserId: boobyOwnerUserId.trim(),
      boobyGroupMentionOnly,
    };

    onSaveSettings(updated);
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 2500);
  };

  // If locked, render PIN Security Gate
  if (!isAdminUnlocked) {
    return (
      <div className="max-w-md mx-auto my-8 bg-white rounded-3xl shadow-xl border border-gray-200/90 overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-br from-red-800 via-rose-900 to-slate-900 text-white p-6 text-center">
          <div className="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur border border-white/20 mx-auto flex items-center justify-center mb-3 shadow-inner">
            <Lock className="w-8 h-8 text-rose-300" />
          </div>
          <h2 className="text-lg font-bold">ระบบความปลอดภัย Admin (2 ระดับ)</h2>
          <p className="text-xs text-rose-200 mt-1">
            แอดมินระบบ (4 ท่าน) เข้าถึงได้ทั้งระบบ • แอดมินหน่วยงาน (17 หน่วยงาน+) แก้ไขเมนู 1–4
          </p>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          <div className="text-center space-y-1">
            <span className="text-xs font-semibold text-gray-700">กรุณาระบุรหัสผ่านความปลอดภัย (Admin PIN)</span>
            <p className="text-[11px] text-gray-400">
              กรอกรหัสแอดมินหน่วยงานเพื่อแก้ไขภาระงาน/เวร&ลา/รายงาน/Productivity หรือรหัสแอดมินระบบเพื่อตั้งค่าทั้งระบบ
            </p>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-4">
            <div className="relative">
              <input
                type={showPinInputMask ? 'text' : 'password'}
                maxLength={10}
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setPinError('');
                }}
                placeholder="••••"
                autoFocus
                className="w-full text-center text-2xl font-mono tracking-widest py-3 px-4 rounded-xl border border-gray-300 focus:border-red-600 focus:ring-2 focus:ring-red-100 outline-none transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPinInputMask(!showPinInputMask)}
                className="absolute right-3 top-3.5 text-gray-400 hover:text-gray-600 cursor-pointer"
                title={showPinInputMask ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
              >
                {showPinInputMask ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>

            {pinError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs text-center font-medium flex items-center justify-center gap-1.5 animate-bounce">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{pinError}</span>
              </div>
            )}

            {/* Virtual Numeric Keypad */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLEAR', '0', 'BACK'].map((btn) => (
                <button
                  key={btn}
                  type="button"
                  onClick={() => handleKeypadPress(btn)}
                  className={`py-3 rounded-xl font-bold text-sm transition-all cursor-pointer select-none active:scale-95 ${
                    btn === 'CLEAR'
                      ? 'bg-slate-100 text-slate-600 hover:bg-slate-200 text-xs'
                      : btn === 'BACK'
                      ? 'bg-slate-100 text-slate-600 hover:bg-slate-200 text-xs flex items-center justify-center'
                      : 'bg-slate-50 border border-gray-200 hover:bg-red-50 hover:border-red-300 text-gray-800 text-base'
                  }`}
                >
                  {btn === 'CLEAR' ? 'ล้าง (C)' : btn === 'BACK' ? '⌫ ลบ' : btn}
                </button>
              ))}
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-red-700 hover:bg-red-600 active:bg-red-800 text-white font-bold text-sm rounded-xl shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer mt-2"
            >
              <KeyRound className="w-4 h-4" />
              <span>ยืนยันรหัสผ่านเพื่อปลดล็อก</span>
            </button>
          </form>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center text-[11px] text-amber-800">
            🔒 ระบบกำหนดให้ต้องกรอก Admin PIN ใหม่ทุกครั้งที่เปิดหรือรีเฟรชหน้าเว็บ (บัญชี Google ใช้สำหรับเชื่อมต่อ Google Sheets เท่านั้น)
          </div>
        </div>
      </div>
    );
  }

  // Unit Admin (Tier 2): restricted out of Menu 5 settings, staff master, DB, and PIN management
  if (isAdminUnlocked && (!isAdmin || adminRole === 'unit')) {
    return (
      <div className="max-w-xl mx-auto my-8 bg-white rounded-3xl shadow-xl border border-sky-200 overflow-hidden">
        <div className="bg-gradient-to-br from-sky-700 via-blue-800 to-slate-900 text-white p-6 text-center">
          <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur border border-white/25 mx-auto flex items-center justify-center mb-3">
            <ShieldCheck className="w-8 h-8 text-sky-200" />
          </div>
          <h2 className="text-lg font-bold">ปลดล็อกสิทธิ์แอดมินหน่วยงานแล้ว</h2>
          <p className="text-sm text-sky-100 mt-1 font-semibold">
            {adminOwnerName || 'แอดมินหน่วยงาน'}
            {adminUnitClinic ? ` • ${adminUnitClinic}` : ''}
          </p>
        </div>

        <div className="p-6 space-y-5">
          <div className="rounded-2xl bg-sky-50 border border-sky-200 p-4 text-xs text-sky-950 space-y-1.5">
            <p className="font-bold">ขอบเขตสิทธิ์การใช้งานของคุณ</p>
            <p className="text-sky-900/90 leading-relaxed">
              คุณสามารถตรวจสอบ แก้ไข และลบรายการหน้างานในเมนูที่ 1–4 ได้แก่ <strong>ภาระงานประจำวัน</strong>, <strong>เวร &amp; ลา</strong>, <strong>รายงานผู้ป่วยประจำวัน</strong> และ <strong>Productivity</strong> โดยระบบจะบันทึกชื่อของคุณกำกับทุกครั้งที่มีการแก้ไข
            </p>
          </div>

          {onNavigateTab && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigateTab('workload')}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                ไปที่เมนู 1: ลงข้อมูลภาระงาน
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('leave_ot')}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                ไปที่เมนู 2: เวร &amp; ลา / OT
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('census')}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                ไปที่เมนู 3: รายงานผู้ป่วย
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('productivity')}
                className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                ไปที่เมนู 4: Productivity
              </button>
            </div>
          )}

          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-[11.5px] text-amber-900 flex items-start gap-2">
            <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              <strong>เมนูที่ 5 (การตั้งค่าระบบ / จัดการบุคลากร / ฐานข้อมูล / รหัสแอดมิน)</strong> สงวนสิทธิ์เฉพาะ<strong>แอดมินระบบ 4 ท่าน</strong>เท่านั้น หากต้องการเปลี่ยนเป็นบัญชีแอดมินระบบ กรุณากดล็อกสิทธิ์แล้วกรอกรหัสแอดมินระบบ
            </span>
          </div>

          {onLockAdmin && (
            <button
              type="button"
              onClick={onLockAdmin}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>ล็อกสิทธิ์ / สลับไปใช้รหัสแอดมินระบบ</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner Notice */}
      <div className="bg-gradient-to-r from-red-50 via-rose-50 to-orange-50 border border-red-200/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-red-950">
              เมนูที่ 5: ตั้งค่าและจัดการบุคลากร (Admin Panel & Master Settings)
            </h2>
            <p className="text-xs text-red-800">
              จัดการรายชื่อบุคลากร, เพิ่ม/ลดแผนกตรวจ, ตั้งค่าสูตรคำนวณ และเชื่อมต่อ Google Workspace (บันทึกค่าอัตโนมัติ)
            </p>
          </div>
        </div>

        {/* Admin Badge & Lock Button */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold text-emerald-800 bg-emerald-100/90 border border-emerald-300 rounded-full">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>ปลดล็อกสิทธิ์ Admin แล้ว{adminOwnerName ? ` (${adminOwnerName})` : ''}</span>
          </span>

          {onLockAdmin && (
            <button
              type="button"
              onClick={onLockAdmin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-red-700 hover:text-white bg-white hover:bg-red-600 border border-red-300 rounded-full shadow-2xs transition-colors cursor-pointer"
              title="ออกจากระบบ Admin และกลับสู่หน้าใส่ PIN"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>ออกจากระบบ Admin (ล็อกสิทธิ์)</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Section Jump Bar */}
      <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap shrink-0 mr-1">
          ข้ามไปหัวข้อ:
        </span>
        {[
          { id: 'admin-sec-db', label: '1. ฐานข้อมูลหลัก' },
          { id: 'admin-sec-sheets', label: '2. Google Sheets & Backup' },
          { id: 'admin-sec-staff', label: '3. บุคลากร OPD' },
          { id: 'admin-sec-clinics', label: '4. ห้องตรวจ & วันหยุด' },
          { id: 'admin-sec-settings', label: '5. สูตร NHPPD & OT' },
          { id: 'admin-sec-line', label: '6. LINE บอทอัตโนมัติ' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="px-2.5 py-1 text-xs font-semibold text-slate-700 hover:text-slate-950 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* SECTION 0: Database Engine & Supabase (PostgreSQL) — Collapsed by default when configured */}
      <div id="admin-sec-db" data-jump-label="ฐานข้อมูลหลัก" className="scroll-mt-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="text-sm font-bold text-slate-900">
                  ฐานข้อมูลหลักของระบบ (Supabase PostgreSQL / Google Sheets)
                </h3>
                <span className="text-xs font-semibold text-emerald-700">
                  ·{' '}
                  {settings.storageProvider === 'supabase'
                    ? 'ใช้งาน Supabase (PostgreSQL) เป็นหลัก'
                    : 'ใช้งาน Google Sheets เป็นหลัก'}
                  {supabaseConnectionStatus?.ok ? ' · เชื่อมต่อครบ 6 ตาราง' : ''}
                </span>
              </div>
              <p className="text-xs text-slate-600">
                {showSupabaseConfig
                  ? settings.storageProvider === 'supabase'
                    ? 'การบันทึก แก้ไข ลบ และซิงค์ข้อมูลทุกเครื่องเชื่อมตรงกับ Supabase PostgreSQL (และยัง Export สำรองลง Google Sheets ได้ตลอด)'
                    : 'เชื่อมต่อ Supabase PostgreSQL เพื่อป้องกันข้อมูลซ้ำระดับฐานข้อมูล ซิงค์แบบ Realtime และกดย้ายข้อมูลจาก Google Sheets ได้ทันที'
                  : 'ซ่อน URL, Public Key และปุ่มสลับฐานข้อมูลไว้เพื่อป้องกันการแก้ไขหรือสลับค่าโดยไม่ตั้งใจ (กดปุ่มด้านขวาเมื่อต้องการตั้งค่า)'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowSupabaseConfig((prev) => !prev)}
              aria-expanded={showSupabaseConfig}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                showSupabaseConfig
                  ? 'bg-slate-900 hover:bg-slate-800 text-white border-slate-900'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-300'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>
                {showSupabaseConfig ? 'ซ่อนรหัสเชื่อมต่อ & ตั้งค่า' : 'ตั้งค่า / ดูรหัสเชื่อมต่อ'}
              </span>
              {showSupabaseConfig ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {showSupabaseConfig && (
          <div className="space-y-4 pt-3 border-t border-slate-200 animate-panel-reveal">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-600">
                การดำเนินการขั้นสูงกับฐานข้อมูลหลัก (เฉพาะผู้ดูแลระบบที่เข้าใจผลกระทบต่อการซิงค์ข้อมูล)
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {onOpenSupabaseMigration && (
                  <button
                    type="button"
                    onClick={onOpenSupabaseMigration}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>ย้ายข้อมูลจาก Google Sheets เข้า Supabase ทันที</span>
                  </button>
                )}

                {onSwitchStorageProvider && (
                  <button
                    type="button"
                    disabled={isSwitchingProvider}
                    onClick={() =>
                      void handleSwitchProviderClick(
                        settings.storageProvider === 'supabase' ? 'sheets' : 'supabase'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-xl transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {isSwitchingProvider ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5 text-slate-600" />
                    )}
                    <span>
                      {settings.storageProvider === 'supabase'
                        ? 'สลับกลับไปใช้ Google Sheets เป็นหลัก'
                        : 'สลับไปใช้ Supabase เป็นหลัก'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Supabase Credentials & Multi-PC / Chrome-App Deployment Readiness */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              {envSbConfig.url && envSbConfig.anonKey ? (
                <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-start sm:items-center justify-between gap-2">
                  <div className="flex items-start sm:items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
                    <span>
                      ฝังค่าเริ่มต้นใน Build (`VITE_SUPABASE_URL`) แล้ว — ทุกเครื่องรวมถึงแอปที่ Install ผ่าน Google Chrome จะเชื่อมต่อ Supabase อัตโนมัติโดยไม่กลับไปเขียน Google Sheet
                    </span>
                  </div>
                </div>
              ) : settings.storageProvider === 'supabase' && isSupabaseConfigured(settings) ? (
                <div className="text-[11px] text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      บันทึกและเปิดใช้งานตัวชี้ Supabase ข้ามเครื่องแล้ว — เครื่องอื่นและแอปที่ Install ผ่าน Chrome จะดึงค่า URL/Key และสลับมาใช้ Supabase อัตโนมัติเมื่อเปิดใช้งานโดยไม่ต้องกรอกใหม่
                    </span>
                  </div>
                  {supabaseUrlInput.trim() && supabaseAnonKeyInput.trim() && (
                    <button
                      type="button"
                      onClick={() => void handleCopyEnvVars()}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg border shrink-0 cursor-pointer transition-colors whitespace-nowrap ${
                        copiedEnvVars
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white hover:bg-emerald-100 text-emerald-900 border-emerald-300'
                      }`}
                    >
                      {copiedEnvVars ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedEnvVars ? 'คัดลอกค่า ENV แล้ว!' : 'คัดลอก VITE_SUPABASE_*'}</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      กรอกค่า Supabase ด้านล่างแล้วกด “บันทึกและเปิดใช้ Supabase ทุกเครื่อง” เพียงครั้งเดียว ระบบจะส่งต่อตัวชี้ไปยังเครื่องอื่นและแอปที่ Install ผ่าน Chrome ให้อัตโนมัติ
                    </span>
                  </div>
                  {supabaseUrlInput.trim() && supabaseAnonKeyInput.trim() && (
                    <button
                      type="button"
                      onClick={() => void handleCopyEnvVars()}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg border shrink-0 cursor-pointer transition-colors whitespace-nowrap ${
                        copiedEnvVars
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white hover:bg-amber-100 text-amber-950 border-amber-300'
                      }`}
                    >
                      {copiedEnvVars ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedEnvVars ? 'คัดลอกค่า ENV แล้ว!' : 'คัดลอก VITE_SUPABASE_*'}</span>
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Supabase Project URL
                  </label>
                  <input
                    type="url"
                    value={supabaseUrlInput}
                    onChange={(e) => setSupabaseUrlInput(e.target.value)}
                    placeholder="https://xxxxxxxxxxxx.supabase.co"
                    className="w-full text-xs bg-white text-slate-900 rounded-lg px-3 py-2 border border-slate-300 focus:border-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Supabase Anon Public Key
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showSupabaseKey ? 'text' : 'password'}
                      value={supabaseAnonKeyInput}
                      onChange={(e) => setSupabaseAnonKeyInput(e.target.value)}
                      placeholder="eyJhbGciOiJIUzI1NiIs..."
                      className="w-full text-xs bg-white text-slate-900 rounded-lg pl-3 pr-9 py-2 border border-slate-300 focus:border-emerald-500 outline-none font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSupabaseKey((prev) => !prev)}
                      className="absolute right-2 text-slate-400 hover:text-slate-700 cursor-pointer p-1"
                      title={showSupabaseKey ? 'ซ่อน Key' : 'แสดง Key'}
                    >
                      {showSupabaseKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onSaveSupabaseConfig && (
                  <button
                    type="button"
                    disabled={isSavingSupabase || isTestingSupabase}
                    onClick={() => void handleSaveSupabaseClick()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {isSavingSupabase ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {settings.storageProvider === 'supabase'
                        ? 'บันทึกและทดสอบ Supabase'
                        : 'บันทึกและเปิดใช้ Supabase ทุกเครื่อง'}
                    </span>
                  </button>
                )}

                {onTestSupabaseConnection && (
                  <button
                    type="button"
                    disabled={isTestingSupabase || isSavingSupabase}
                    onClick={() => void handleTestSupabaseClick()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-xl transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {isTestingSupabase ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                    )}
                    <span>ทดสอบการเชื่อมต่อ</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowSupabaseSql((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Code2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{showSupabaseSql ? 'ซ่อน SQL สร้างตาราง' : 'SQL สร้างตาราง (6 ตาราง)'}</span>
                </button>

                {supabaseConnectionStatus?.checked && (
                  <span
                    className={`ml-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                      supabaseConnectionStatus.ok
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-red-50 text-red-800 border-red-200'
                    }`}
                  >
                    {supabaseConnectionStatus.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 text-red-600" />
                    )}
                    <span>
                      {supabaseConnectionStatus.ok
                        ? 'เชื่อมต่อ Supabase ครบทั้ง 6 ตารางแล้ว'
                        : supabaseConnectionStatus.error || 'ยังไม่พร้อมเชื่อมต่อ'}
                    </span>
                  </span>
                )}
              </div>

              {supabaseConnectionStatus?.checked && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-1">
                  {SUPABASE_REQUIRED_TABLES.map((tbl) => {
                    const isMissing = supabaseConnectionStatus.missingTables.includes(tbl);
                    const count = supabaseConnectionStatus.rowCounts[tbl] || 0;
                    return (
                      <div
                        key={tbl}
                        title={SUPABASE_TABLE_LABELS[tbl]}
                        className={`rounded-xl border px-3 py-2 text-xs ${
                          isMissing
                            ? 'bg-red-50 border-red-200 text-red-900'
                            : 'bg-white border-slate-200 text-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px] font-semibold truncate">
                          <span className="truncate">{tbl}</span>
                          {isMissing ? (
                            <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          )}
                        </div>
                        <div className="mt-1 text-sm font-bold tabular-nums">
                          {isMissing ? 'ไม่มีตาราง' : `${count.toLocaleString()} แถว`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {showSupabaseSql && (
                <div className="rounded-xl border border-slate-300 bg-slate-900 text-slate-100 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-300">
                      นำคำสั่ง SQL นี้ไปวางใน Supabase → SQL Editor → Run (สร้างทั้ง 6 ตาราง + UNIQUE Keys + RLS + Realtime)
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySupabaseSql}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap shrink-0 ${
                        copiedSupabaseSql
                          ? 'bg-emerald-500 text-emerald-950'
                          : 'bg-white/15 hover:bg-white/25 text-white'
                      }`}
                    >
                      {copiedSupabaseSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedSupabaseSql ? 'คัดลอก SQL แล้ว!' : 'คัดลอก SQL สร้างตาราง (6 ตาราง)'}</span>
                    </button>
                  </div>
                  <pre className="text-[11px] leading-relaxed max-h-48 overflow-auto bg-black/40 rounded-lg p-2.5 text-emerald-200 font-mono">
                    {SUPABASE_SCHEMA_SQL}
                  </pre>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* SECTION 1: Google Sheets & Share Link (Zero Google Sign-In) */}
      <div id="admin-sec-sheets" data-jump-label="Google Sheets & Backup" className="scroll-mt-4 bg-gradient-to-r from-emerald-900 via-teal-900 to-cyan-900 text-white rounded-2xl p-5 shadow-md space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold flex items-center gap-2 text-emerald-200">
              <FileSpreadsheet className="w-5 h-5 text-emerald-300" />
              <span>
                {settings.storageProvider === 'supabase'
                  ? 'สำรองข้อมูลจาก Supabase ลง Google Sheets (Backup Only) และแชร์ลิงก์'
                  : 'การเชื่อมต่อ Google Sheets, ส่งออกข้อมูล และแชร์ลิงก์ให้บุคลากร OPD'}
              </span>
            </h3>
            <p className="text-xs text-emerald-100/85">
              {settings.storageProvider === 'supabase'
                ? 'ระบบทุกเครื่องบันทึกและอัปเดตผ่าน Supabase โดยตรงแล้ว — Google Sheets ใช้สำหรับกด "สำรองข้อมูลขึ้น Google Sheet" ทางเดียวเท่านั้น (ไม่ดึงข้อมูลเก่ามาทับระบบ)'
                : !(settings.spreadsheetId || settings.gasUrl)
                ? 'เชื่อมต่อฐานข้อมูล Google Sheets ผ่านลิงก์ชีท และ Apps Script Web App URL (/exec) โดยไม่ต้อง Sign in Google'
                : sheetConnectionStatus?.checked && !sheetConnectionStatus.ok
                ? 'ตั้งค่าลิงก์ชีทไว้แล้ว แต่ยังไม่สามารถเชื่อมต่อ Google Sheets / Web App URL ปลายทางได้ — กรุณาตรวจสอบด้านล่าง'
                : sheetConnectionStatus?.checked && sheetConnectionStatus.ok && !sheetConnectionStatus.gasOk
                ? 'อ่านข้อมูลจาก Google Sheet ได้แล้ว — กรุณาวาง Web App URL (/exec) ที่เปิดสิทธิ์ Anyone เพื่อส่งออกข้อมูลกลับ'
                : sheetConnectionStatus?.checked && sheetConnectionStatus.ok && sheetConnectionStatus.gasOk
                ? 'เชื่อมต่อ Google Sheets และ Web App URL (/exec) พร้อมส่งออกและซิงค์ข้อมูลอัตโนมัติแล้ว'
                : 'บันทึกลิงก์ Google Sheets แล้ว — สามารถกด "ส่งออกข้อมูลขึ้น Google Sheet" หรือ "ทดสอบเชื่อมต่อ" เพื่อยืนยันสถานะ'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 1. When Sheet Link/ID or GAS URL exists -> Open Sheet + Export + Sync + Test (Zero Sign-In!) */}
            {settings.spreadsheetId || settings.spreadsheetUrl || settings.gasUrl ? (
              <div className="flex flex-wrap items-center gap-2">
                {(settings.spreadsheetUrl || settings.spreadsheetId) && (
                  <a
                    href={settings.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${settings.spreadsheetId}/edit`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-500/25 hover:bg-emerald-500/35 text-emerald-100 border border-emerald-400/50 rounded-xl transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-emerald-300" />
                    <span>เปิดชีท</span>
                  </a>
                )}
                {onExportAllToGoogleSheet && (
                  <button
                    type="button"
                    onClick={onExportAllToGoogleSheet}
                    disabled={isExportingToSheet || isSyncingSheet}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-emerald-950 rounded-xl shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                    title={
                      settings.storageProvider === 'supabase'
                        ? 'สำรองข้อมูลล่าสุดทั้งหมดจาก Supabase ทับลง Google Sheet (Backup 1-Way เท่านั้น)'
                        : 'ส่งออกข้อมูลทั้งหมดในระบบ (ภาระงาน วันลา OT บุคลากร และตั้งค่า) ขึ้น Google Sheet ทันที'
                    }
                  >
                    {isExportingToSheet ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isExportingToSheet
                        ? settings.storageProvider === 'supabase'
                          ? 'กำลังสำรองข้อมูล...'
                          : 'กำลังส่งออก...'
                        : settings.storageProvider === 'supabase'
                        ? 'สำรองข้อมูลขึ้น Google Sheet'
                        : 'ส่งออกข้อมูลขึ้น Google Sheet'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSyncSpreadsheet}
                  disabled={isSyncingSheet || isExportingToSheet}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white border border-teal-400/40 rounded-xl shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                  title={
                    settings.storageProvider === 'supabase'
                      ? 'ดึงข้อมูลล่าสุดจากฐานข้อมูลหลัก Supabase'
                      : 'ซิงค์ข้อมูลไป-กลับระหว่างหน้าเว็บกับ Google Sheet ปัจจุบันโดยไม่ต้อง Sign in Google'
                  }
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                  <span>
                    {isSyncingSheet
                      ? 'กำลังซิงค์...'
                      : settings.storageProvider === 'supabase'
                      ? 'ซิงค์ข้อมูล Supabase'
                      : 'ซิงค์ข้อมูล'}
                  </span>
                </button>
                {onTestSheetConnection && (
                  <button
                    type="button"
                    onClick={handleTestSheetConnectionClick}
                    disabled={isTestingSheet}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-100 border border-cyan-300/40 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                    title="ตรวจสอบสถานะการเชื่อมต่อของ Google Sheet และ Apps Script Web App (/exec)"
                  >
                    {isTestingSheet ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wifi className="w-3.5 h-3.5 text-cyan-300" />
                    )}
                    <span>{isTestingSheet ? 'กำลังทดสอบ...' : 'ทดสอบเชื่อมต่อ'}</span>
                  </button>
                )}
                {onToggleAutoSync && (
                  <button
                    type="button"
                    onClick={() => onToggleAutoSync(!(settings.autoSync !== false))}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                      settings.autoSync !== false
                        ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400/50 hover:bg-emerald-500/35'
                        : 'bg-black/25 text-slate-300 border-white/15 hover:bg-black/35'
                    }`}
                    title="เปิด/ปิด การซิงค์อัตโนมัติเมื่อเปิดหน้าต่างหรือสลับเมนู (การกดบันทึกจะซิงค์ข้อมูลล่าสุดให้ทันทีเสมอ)"
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isSyncingSheet || isExportingToSheet
                          ? 'bg-amber-300 animate-ping'
                          : settings.autoSync !== false
                          ? 'bg-emerald-400'
                          : 'bg-slate-400'
                      }`}
                    />
                    <span>{settings.autoSync !== false ? 'ซิงค์อัตโนมัติ: เปิด' : 'ซิงค์อัตโนมัติ: ปิด'}</span>
                    {lastSyncedAt && (
                      <span className="text-[10px] text-emerald-200/80">({lastSyncedAt})</span>
                    )}
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowSheetLinkConfig(true)}
                disabled={isSettingUpSheet}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white border border-teal-400/40 rounded-xl shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4 text-yellow-300" />
                <span>เชื่อมต่อ Google Sheets (ไม่ต้อง Sign in)</span>
              </button>
            )}

            {onRecalculateAllWorkloads && (
              <button
                type="button"
                onClick={() => void onRecalculateAllWorkloads()}
                disabled={isRecalculatingWorkloads || isSyncingSheet || isExportingToSheet}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border shadow-sm transition-colors cursor-pointer disabled:opacity-50 ${
                  staleWorkloadCount > 0
                    ? 'bg-amber-400 hover:bg-amber-300 text-amber-950 border-amber-200 font-bold'
                    : 'bg-indigo-500/25 hover:bg-indigo-500/35 text-indigo-100 border-indigo-300/40'
                }`}
                title="คำนวณยอดเจ้าหน้าที่ในตารางภาระงานเดิมทั้งหมดใหม่ให้ตรงกับข้อมูลการลา/อบรม/OT และทะเบียนบุคลากรล่าสุด"
              >
                {isRecalculatingWorkloads ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Calculator className="w-3.5 h-3.5" />
                )}
                <span>
                  {isRecalculatingWorkloads ? 'กำลังคำนวณยอดเดิม...' : 'ปรับปรุงยอดเจ้าหน้าที่เดิม'}
                </span>
                {staleWorkloadCount > 0 && !isRecalculatingWorkloads && (
                  <span className="ml-0.5 px-1.5 py-0.5 text-[10px] font-bold bg-amber-950/15 text-amber-950 rounded-md">
                    {staleWorkloadCount}
                  </span>
                )}
              </button>
            )}

            {/* 2. Copy Share Link for OPD Staff */}
            <button
              type="button"
              onClick={handleCopyLinkClick}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                copiedShareLink
                  ? 'bg-emerald-500 text-emerald-950 border-emerald-300 shadow-sm'
                  : 'bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-100 border-cyan-300/40'
              }`}
              title="คัดลอกลิงก์หน้าเว็บ (พร้อมผูกชีทให้อัตโนมัติ) ส่งให้บุคลากร OPD ใช้งาน"
            >
              {copiedShareLink ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5 text-cyan-300" />}
              <span>{copiedShareLink ? 'คัดลอกลิงก์แล้ว!' : 'คัดลอกลิงก์แชร์'}</span>
            </button>

            {/* Discrete toggle for Sheet ID & Web App URL config */}
            <button
              type="button"
              onClick={() => setShowSheetLinkConfig((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold border rounded-xl transition-colors cursor-pointer ${
                sheetConnectionStatus?.checked && !sheetConnectionStatus.ok
                  ? 'bg-amber-400 text-amber-950 border-amber-300 font-bold'
                  : 'bg-black/20 hover:bg-black/35 text-emerald-100/90 border-white/15'
              }`}
              title="แสดง/ซ่อนช่องตั้งค่าลิงก์ Google Sheets และ Web App URL"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{showSheetLinkConfig ? 'ซ่อนตั้งค่าลิงก์' : 'ตั้งค่าลิงก์ชีท'}</span>
            </button>

            {/* Live Connection Status Badge */}
            {sheetConnectionStatus?.checked ? (
              sheetConnectionStatus.ok && sheetConnectionStatus.gasOk ? (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 rounded-xl">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                  <span>
                    {settings.storageProvider === 'supabase'
                      ? 'พร้อมสำรองข้อมูล (Backup Only)'
                      : 'พร้อมส่งออก (2-Way)'}
                  </span>
                </div>
              ) : sheetConnectionStatus.ok ? (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold bg-amber-500/20 text-amber-200 border border-amber-400/40 rounded-xl">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-300" />
                  <span>อ่านได้อย่างเดียว (ต้องใส่ /exec)</span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold bg-red-500/25 text-red-100 border border-red-400/50 rounded-xl">
                  <AlertCircle className="w-3.5 h-3.5 text-red-300" />
                  <span>เชื่อมต่อไม่ได้</span>
                </div>
              )
            ) : (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold bg-black/25 text-emerald-200 border border-emerald-400/30 rounded-xl">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {settings.storageProvider === 'supabase'
                    ? 'โหมดสำรองข้อมูล 1-Way'
                    : 'ซิงค์ไม่ต้อง Sign in'}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Connection Diagnostics Alert Banner when disconnected or Web App URL needs setup */}
        {sheetConnectionStatus?.checked && (!sheetConnectionStatus.ok || !sheetConnectionStatus.gasOk) && (
          <div
            className={`rounded-xl p-3 border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
              !sheetConnectionStatus.ok
                ? 'bg-red-950/60 border-red-400/40 text-red-100'
                : 'bg-amber-950/50 border-amber-400/40 text-amber-100'
            }`}
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
              <div className="space-y-0.5">
                <div className="font-bold">
                  {!sheetConnectionStatus.ok
                    ? 'ไม่สามารถเชื่อมต่อ Google Sheets / Web App URL ปัจจุบันได้'
                    : 'ยังส่งออกข้อมูลไปยัง Google Sheet ไม่ได้ (อ่านชีทได้เท่านั้น)'}
                </div>
                <div className="text-[11px] opacity-90">
                  {sheetConnectionStatus.error || sheetConnectionStatus.gasError || sheetConnectionStatus.sheetError}
                </div>
              </div>
            </div>
            {!showSheetLinkConfig && (
              <button
                type="button"
                onClick={() => setShowSheetLinkConfig(true)}
                className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold text-[11px] shrink-0 cursor-pointer self-start sm:self-center"
              >
                แก้ไขลิงก์ชีท & /exec
              </button>
            )}
          </div>
        )}

        {/* Hidden by default: Existing Spreadsheet URL/ID, Web App URL, Code.gs helper & Share Link */}
        {showSheetLinkConfig && (
          <div className="bg-black/25 rounded-xl p-3.5 border border-white/15 space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs text-emerald-200 font-semibold shrink-0">
                <Link2 className="w-4 h-4" />
                <span>ลิงก์ / ID Google Sheets:</span>
              </div>
              <input
                type="text"
                value={customSheetUrl}
                onChange={(e) => setCustomSheetUrl(e.target.value)}
                placeholder="วาง URL เช่น https://docs.google.com/spreadsheets/d/.../edit หรือ Spreadsheet ID"
                className="flex-1 text-xs bg-white/95 text-gray-900 rounded-lg px-3 py-1.5 border border-white/20 outline-none"
              />
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs text-cyan-200 font-semibold shrink-0">
                <span>Web App URL (/exec สำหรับส่งออกข้อมูล):</span>
              </div>
              <input
                type="url"
                value={customGasUrl}
                onChange={(e) => setCustomGasUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec (จำเป็นสำหรับการส่งออกข้อมูลขึ้น Google Sheet)"
                className="flex-1 text-xs bg-white/95 text-gray-900 rounded-lg px-3 py-1.5 border border-white/20 outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={handleSaveSheetLink}
                disabled={isExportingToSheet || isSyncingSheet}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-emerald-950 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {isExportingToSheet ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>บันทึก &amp; ส่งออกข้อมูลขึ้นชีท</span>
              </button>

              {onTestSheetConnection && (
                <button
                  type="button"
                  onClick={handleTestSheetConnectionClick}
                  disabled={isTestingSheet}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-cyan-500/25 hover:bg-cyan-500/35 text-cyan-100 border border-cyan-300/40 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isTestingSheet ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
                  <span>ทดสอบการเชื่อมต่อ</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyCodeGs}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  copiedCodeGs
                    ? 'bg-emerald-400 text-emerald-950 border-emerald-300'
                    : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
                }`}
                title="คัดลอกโค้ด Google Apps Script (Code.gs) เวอร์ชันล่าสุดไปวางใน Google Sheet ของคุณ"
              >
                {copiedCodeGs ? <Check className="w-3.5 h-3.5" /> : <Code2 className="w-3.5 h-3.5 text-cyan-300" />}
                <span>{copiedCodeGs ? 'คัดลอกโค้ด Code.gs แล้ว!' : 'คัดลอกโค้ด Code.gs ล่าสุด'}</span>
              </button>

              {(settings.spreadsheetId || settings.spreadsheetUrl || settings.gasUrl) && (
                <button
                  type="button"
                  onClick={handleUnlinkSheet}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white/10 hover:bg-red-500/30 text-red-100 border border-white/15 rounded-lg transition-colors cursor-pointer ml-auto"
                  title="ล้างลิงก์ที่จำไว้ออก"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  <span>ยกเลิกเชื่อมโยง</span>
                </button>
              )}
            </div>

            {copyCodeGsError && (
              <div className="text-[11px] text-amber-200 bg-amber-950/50 border border-amber-400/30 rounded-lg px-2.5 py-1.5">
                {copyCodeGsError}
              </div>
            )}

            <div className="bg-black/25 border border-white/10 rounded-lg p-2.5 text-[11px] text-emerald-100/85 space-y-1">
              <div className="font-bold text-cyan-200">วิธีตั้งค่า Google Sheet ให้ส่งออกข้อมูลได้ 100% (ไม่ต้อง Sign in):</div>
              <div>1. เปิดไฟล์ Google Sheets ของหน่วยงาน → เมนู <b>ส่วนขยาย (Extensions) → Apps Script</b></div>
              <div>2. กดปุ่ม <b>&quot;คัดลอกโค้ด Code.gs ล่าสุด&quot;</b> ด้านบน แล้วในหน้า Apps Script (<code>รหัส.gs</code>) กด <b>Ctrl+A</b> (หรือ Cmd+A) เลือกโค้ดเดิมทั้งหมดแล้วกด <b>Delete</b> ลบออกก่อนวาง (<b>Ctrl+V</b>) เพื่อป้องกันโค้ดเก่าค้างท้ายไฟล์ จากนั้นกด <b>บันทึก (Ctrl+S)</b></div>
              <div>3. กด <b>Deploy → New deployment → Web app</b> ตั้งค่า <b>Execute as: Me</b> และ <b>Who has access: Anyone (ทุกคน)</b> แล้วกด Deploy</div>
              <div>4. คัดลอก <b>Web App URL (ที่ลงท้ายด้วย /exec)</b> และลิงก์ชีทมาวางด้านบน แล้วกด <b>&quot;บันทึก &amp; ส่งออกข้อมูลขึ้นชีท&quot;</b></div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px] text-emerald-100/85">
              <div className="truncate">
                <span className="font-semibold text-cyan-200">ลิงก์สำหรับแชร์บุคลากร OPD: </span>
                <span className="font-mono text-white/90 select-all">{shareableOpdUrl}</span>
              </div>
              <button
                type="button"
                onClick={handleCopyLinkClick}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white/10 hover:bg-white/20 text-white rounded-md font-semibold transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
              >
                <Copy className="w-3 h-3" />
                <span>{copiedShareLink ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {inlineError && (
        <div
          ref={inlineErrorRef}
          className="bg-red-50 border border-red-200 text-red-800 px-4 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2 shadow-xs"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{inlineError}</span>
          </div>
          <button
            type="button"
            onClick={() => setInlineError('')}
            className="text-red-500 hover:text-red-800 font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Staff Master Statistics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl p-4 border border-gray-200 shadow-2xs">
          <span className="text-xs font-semibold text-gray-500 block">บุคลากรทั้งหมดในระบบ</span>
          <div className="text-2xl font-black text-gray-900 mt-1">
            {staffList.length} <span className="text-xs font-normal text-gray-500">คน</span>
          </div>
          <span className="text-[11px] text-gray-400">ฐานข้อมูล Staff_Master</span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-emerald-200 shadow-2xs">
          <span className="text-xs font-semibold text-emerald-700 block">กำลังปฏิบัติงาน (Active)</span>
          <div className="text-2xl font-black text-emerald-700 mt-1">
            {activeCount} <span className="text-xs font-normal text-gray-500">คน</span>
          </div>
          <span className="text-[11px] text-emerald-600">พร้อมขึ้นเวรและปฏิบัติงาน</span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-amber-200 shadow-2xs">
          <span className="text-xs font-semibold text-amber-700 block">ลาออก / ย้าย (Resigned)</span>
          <div className="text-2xl font-black text-amber-700 mt-1">
            {resignedCount} <span className="text-xs font-normal text-gray-500">คน</span>
          </div>
          <span className="text-[11px] text-amber-600">คงประวัติภาระงานย้อนหลัง</span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-slate-700 block">เกษียณอายุ (Retired)</span>
          <div className="text-2xl font-black text-slate-700 mt-1">
            {retiredCount} <span className="text-xs font-normal text-gray-500">คน</span>
          </div>
          <span className="text-[11px] text-slate-500">ปลดประจำการ</span>
        </div>
      </div>

      {/* SECTION 2: Staff Management Section (No Staff ID) */}
      <div id="admin-sec-staff" data-jump-label="บุคลากร OPD" className="scroll-mt-4 bg-white rounded-2xl shadow-xs border border-gray-200/90 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-red-600" />
            <h3 className="text-sm font-bold text-gray-900">
              บัญชีรายชื่อบุคลากร OPD รพ.ชลประทาน (Staff_Master)
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-red-700 hover:bg-red-600 text-white rounded-lg shadow-2xs transition-colors cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{showAddForm ? 'ปิดฟอร์มเพิ่ม' : 'เพิ่มบุคลากรใหม่'}</span>
            </button>
          </div>
        </div>

        {/* Add Staff Form (Collapsible — No Staff ID input) */}
        {showAddForm && (
          <form onSubmit={handleAddStaffSubmit} noValidate className="bg-red-50/50 border border-red-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-bold text-red-950 flex items-center gap-1.5">
              <UserPlus className="w-4 h-4 text-red-600" />
              กรอกข้อมูลบุคลากรใหม่
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  รหัสบุคลากร (Staff_ID) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="เช่น 20708302"
                  value={newEmployeeCode}
                  onChange={(e) => setNewEmployeeCode(e.target.value)}
                  required
                  className="w-full text-xs rounded-lg border-gray-300 py-1.5 px-2.5 border font-mono font-semibold bg-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  ชื่อ - นามสกุล (พร้อมคำนำหน้า) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="เช่น พว.สมหญิง วรรณรัตน์"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                  className="w-full text-xs rounded-lg border-gray-300 py-1.5 px-2.5 border font-medium bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">ตำแหน่ง</label>
                <select
                  value={newPosition}
                  onChange={(e) => setNewPosition(e.target.value as StaffPosition)}
                  className="w-full text-xs rounded-lg border-gray-300 py-1.5 px-2.5 border bg-white"
                >
                  {ALL_POSITIONS.map(p => (
                    <option key={p} value={p}>{POSITION_LABELS[p]}</option>
                  ))}
                </select>
                {newPosition === 'Clerk (Referral)' && (
                  <p className="text-[10px] text-emerald-700 font-medium mt-1">
                    ตำแหน่งพิเศษของศูนย์รับ-ส่งต่อผู้ป่วย: ระบบนับภาระงานและกำลังคนประจำวันเทียบเท่า NA
                  </p>
                )}
                {isDailyWagePosition(newPosition) && (
                  <p className="text-[10px] text-sky-700 font-medium mt-1">
                    ตำแหน่งจ้างรายวัน: นับรวมในภาระงานประจำวันตามกลุ่มตำแหน่งหลัก โดยยังคงชื่อตำแหน่งจ้างรายวันไว้สำหรับทะเบียน วันลา และ OT/Unit Cost
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">คลินิกสังกัด</label>
                <select
                  value={newClinic}
                  onChange={(e) => setNewClinic(e.target.value)}
                  className="w-full text-xs rounded-lg border-gray-300 py-1.5 px-2.5 border bg-white"
                >
                  {inTimeClinics.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  วันเริ่มงาน (วันแรก • พ.ศ.)
                </label>
                <ThaiDateInput
                  value={newStartDate}
                  onChange={setNewStartDate}
                  selectClassName="w-full text-xs rounded-lg border border-gray-300 py-1.5 pl-2.5 pr-8 bg-white font-medium text-gray-900 outline-none focus:border-red-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <span className="text-[11px] text-gray-500">
                * ระบบจะตั้งวันเริ่มงานเป็นวันที่เพิ่มรายชื่อโดยอัตโนมัติ (สามารถแก้ไขภายหลังได้)
              </span>
              <button
                type="submit"
                className="px-4 py-1.5 bg-red-700 hover:bg-red-600 text-white font-semibold text-xs rounded-lg shadow-2xs transition-colors cursor-pointer"
              >
                บันทึกเข้าสู่ Staff_Master
              </button>
            </div>
          </form>
        )}

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder="ค้นหารหัส, ชื่อ, ตำแหน่ง, คลินิก..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full text-xs rounded-lg border-gray-200 pl-8 pr-3 py-1.5 border"
            />
          </div>

          <div>
            <select
              value={positionFilter}
              onChange={(e) => setPositionFilter(e.target.value)}
              className="w-full text-xs rounded-lg border-gray-200 py-1.5 px-2.5 border bg-white"
            >
              <option value="ALL">-- ทุกตำแหน่งวิชาชีพ --</option>
              {ALL_POSITIONS.map(p => (
                <option key={p} value={p}>{POSITION_LABELS[p]}</option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={clinicFilter}
              onChange={(e) => setClinicFilter(e.target.value)}
              className="w-full text-xs rounded-lg border-gray-200 py-1.5 px-2.5 border bg-white"
            >
              <option value="ALL">-- ทุกห้องตรวจ / แผนก --</option>
              {allClinicsForFilter.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full text-xs rounded-lg border-gray-200 py-1.5 px-2.5 border bg-white"
            >
              <option value="ALL">-- ทุกสถานะ --</option>
              <option value="Active">Active (กำลังปฏิบัติงาน)</option>
              <option value="Resigned">Resigned (ลาออก/ย้าย)</option>
              <option value="Retired">Retired (เกษียณอายุ)</option>
            </select>
          </div>
        </div>

        {/* Staff Table */}
        <div className="overflow-x-auto max-h-[500px]">
          <table className="w-full text-left text-xs border border-gray-100 rounded-lg">
            <thead className="bg-slate-50 text-slate-700 font-semibold border-b sticky top-0 z-10">
              <tr>
                <th className="py-2.5 px-2.5 whitespace-nowrap">รหัสบุคลากร (Staff_ID)</th>
                <th className="py-2.5 px-3">ชื่อ - นามสกุล</th>
                <th className="py-2.5 px-2">ตำแหน่งวิชาชีพ</th>
                <th className="py-2.5 px-3">ห้องตรวจสังกัด</th>
                <th className="py-2.5 px-2 whitespace-nowrap">วันเริ่มงาน / ลาออก</th>
                <th className="py-2.5 px-2 text-center">สถานะ</th>
                <th className="py-2.5 px-3 text-center">เปลี่ยนสถานะ / แก้ไข / ลบ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredStaff.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-gray-400">
                    ไม่พบบุคลากรตามเงื่อนไขที่ค้นหา
                  </td>
                </tr>
              ) : (
                filteredStaff.map((staff) => {
                  const displayCode = getStaffEmployeeCode(staff);
                  return (
                  <tr key={staff.staffId} className="hover:bg-slate-50/80">
                    <td className="py-2 px-2.5 font-mono text-[11px] font-semibold text-gray-700 whitespace-nowrap">
                      {displayCode ? (
                        <span>{displayCode}</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openEditStaffModal(staff)}
                          className="text-[10px] text-gray-400 hover:text-blue-600 hover:underline cursor-pointer font-sans"
                        >
                          + ระบุรหัส
                        </button>
                      )}
                    </td>
                    <td className="py-2 px-3 font-bold text-gray-900">{staff.name}</td>
                    <td className="py-2 px-2">
                      <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                        staff.position === 'HN' ? 'bg-purple-100 text-purple-800' :
                        staff.position === 'RN' ? 'bg-blue-100 text-blue-800' :
                        staff.position === 'PN' ? 'bg-teal-100 text-teal-800' :
                        (staff.position === 'NA' || staff.position === 'PCA') ? 'bg-emerald-100 text-emerald-800' :
                        staff.position === 'Clerk (Referral)' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' :
                        staff.position === 'Clerk' ? 'bg-amber-100 text-amber-800' :
                        isDailyWagePosition(staff.position) ? 'bg-sky-100 text-sky-800' :
                        'bg-gray-100 text-gray-800'
                      }`}>
                        {formatPositionLabel(staff.position)}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-gray-700">
                      <div className="space-y-0.5">
                        <div>{staff.homeClinic}</div>
                        {(() => {
                          const latestTr =
                            latestTransferByStaffKey.get(staff.staffId) ||
                            latestTransferByStaffKey.get(`name:${(staff.name || '').trim()}`);
                          if (!latestTr) return null;
                          return latestTr.transferType === 'INTERNAL_OPD' ? (
                            <div
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200"
                              title={`ย้ายข้ามแผนกใน OPD มีผล ${formatThaiShortDate(latestTr.effectiveDate)} (ปีงบประมาณ ${latestTr.fiscalYear})${latestTr.note ? ` • ${latestTr.note}` : ''}`}
                            >
                              <ArrowRightLeft className="w-2.5 h-2.5 shrink-0" />
                              <span>
                                ย้ายจาก {latestTr.fromClinic} • {formatThaiShortDate(latestTr.effectiveDate)} (ปีงบ {latestTr.fiscalYear})
                              </span>
                            </div>
                          ) : (
                            <div
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-semibold bg-amber-50 text-amber-800 border border-amber-200"
                              title={`ย้ายออกนอก OPD ไป ${latestTr.toClinic} มีผล ${formatThaiShortDate(latestTr.effectiveDate)} (ปีงบประมาณ ${latestTr.fiscalYear})${latestTr.note ? ` • ${latestTr.note}` : ''}`}
                            >
                              <LogOut className="w-2.5 h-2.5 shrink-0" />
                              <span>
                                ย้ายไป {latestTr.toClinic} • {formatThaiShortDate(latestTr.effectiveDate)} (ปีงบ {latestTr.fiscalYear})
                              </span>
                            </div>
                          );
                        })()}
                      </div>
                    </td>
                    <td className="py-2 px-2 text-[11px] text-gray-600 whitespace-nowrap">
                      <div className="space-y-0.5">
                        <div>
                          <span className="text-gray-400">เริ่ม: </span>
                          {staff.startDate ? (
                            <span className="font-semibold text-emerald-800">{formatThaiShortDate(staff.startDate)}</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openEditStaffModal(staff)}
                              className="text-blue-600 hover:underline font-medium cursor-pointer"
                            >
                              + เติมวันเริ่มงาน
                            </button>
                          )}
                        </div>
                        {(staff.endDate || staff.status !== 'Active') && (
                          <div>
                            <span className="text-gray-400">สิ้นสุด: </span>
                            {staff.endDate ? (
                              <span className="font-semibold text-amber-800">{formatThaiShortDate(staff.endDate)}</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openEditStaffModal(staff)}
                                className="text-amber-700 hover:underline font-medium cursor-pointer"
                              >
                                + ระบุวันที่
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-2 text-center">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        staff.status === 'Active' ? 'bg-emerald-50 text-emerald-800 border border-emerald-300' :
                        staff.status === 'Resigned' ? 'bg-amber-50 text-amber-800 border border-amber-300' :
                        'bg-gray-100 text-gray-600 border border-gray-300'
                      }`}>
                        {staff.status}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-center">
                      <div className="inline-flex items-center justify-center gap-2 flex-wrap">
                        <div className="inline-flex rounded-md shadow-2xs" role="group">
                          <button
                            type="button"
                            onClick={() => onUpdateStaffStatus(staff.staffId, 'Active')}
                            className={`px-2 py-1 text-[10px] font-semibold rounded-l-md border cursor-pointer ${
                              staff.status === 'Active' 
                                ? 'bg-emerald-600 text-white border-emerald-600' 
                                : 'bg-white text-gray-600 hover:bg-gray-50 border-gray-300'
                            }`}
                          >
                            Active
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateStaffStatus(staff.staffId, 'Resigned')}
                            className={`px-2 py-1 text-[10px] font-semibold border-t border-b cursor-pointer ${
                              staff.status === 'Resigned' 
                                ? 'bg-amber-600 text-white border-amber-600' 
                                : 'bg-white text-gray-600 hover:bg-gray-50 border-gray-300'
                            }`}
                          >
                            Resigned
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateStaffStatus(staff.staffId, 'Retired')}
                            className={`px-2 py-1 text-[10px] font-semibold rounded-r-md border cursor-pointer ${
                              staff.status === 'Retired' 
                                ? 'bg-gray-700 text-white border-gray-700' 
                                : 'bg-white text-gray-600 hover:bg-gray-50 border-gray-300'
                            }`}
                          >
                            Retired
                          </button>
                        </div>

                        {onUpdateStaff && (
                          <button
                            type="button"
                            onClick={() => openTransferStaffModal(staff)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-indigo-700 hover:text-white bg-indigo-50 hover:bg-indigo-600 border border-indigo-200 hover:border-indigo-600 rounded-md transition-colors cursor-pointer"
                            title={`ย้ายหน่วยงาน ${staff.name} (ใน OPD / ไป IPD หรือ ER)`}
                          >
                            <ArrowRightLeft className="w-3 h-3" />
                            <span>ย้ายหน่วยงาน</span>
                          </button>
                        )}

                        {onUpdateStaff && (
                          <button
                            type="button"
                            onClick={() => openEditStaffModal(staff)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-blue-700 hover:text-white bg-blue-50 hover:bg-blue-600 border border-blue-200 hover:border-blue-600 rounded-md transition-colors cursor-pointer"
                            title={`แก้ไขข้อมูล / วันเริ่มงาน ${staff.name}`}
                          >
                            <Pencil className="w-3 h-3" />
                            <span>แก้ไข</span>
                          </button>
                        )}

                        {confirmDeleteStaffId === staff.staffId ? (
                          <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded-md px-1.5 py-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteStaff(staff.staffId);
                                setConfirmDeleteStaffId(null);
                              }}
                              className="px-2 py-0.5 text-[10px] font-bold bg-red-600 hover:bg-red-700 text-white rounded cursor-pointer"
                            >
                              ยืนยันลบ
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStaffId(null)}
                              className="px-1.5 py-0.5 text-[10px] font-semibold text-gray-600 hover:text-gray-900 cursor-pointer"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteStaffId(staff.staffId)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-red-600 hover:text-white bg-red-50 hover:bg-red-600 border border-red-200 hover:border-red-600 rounded-md transition-colors cursor-pointer"
                            title={`ลบบุคลากร ${staff.name}`}
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>ลบ</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Staff Transfer History Panel (Unit Cost & Fiscal Year Tracking) */}
        <div className="pt-3 border-t border-gray-200 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowTransferHistory((prev) => !prev)}
              className="flex items-center gap-2 text-left cursor-pointer group"
            >
              <ArrowRightLeft className="w-4 h-4 text-indigo-700 shrink-0" />
              <span className="text-xs font-bold text-gray-900 group-hover:text-indigo-700 transition-colors">
                ประวัติการย้ายหน่วยงาน (สำหรับ Unit Cost &amp; ปีงบประมาณ)
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                {staffTransfers.length} รายการ
              </span>
              {showTransferHistory ? (
                <ChevronUp className="w-4 h-4 text-gray-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-gray-400" />
              )}
            </button>

            {showTransferHistory && staffTransfers.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={transferHistoryFyFilter}
                  onChange={(e) => setTransferHistoryFyFilter(e.target.value)}
                  className="px-2.5 py-1 text-[11px] rounded-lg border border-gray-300 bg-white font-semibold"
                >
                  <option value="ALL">ทุกปีงบประมาณ</option>
                  {transferFiscalYears.map((fy) => (
                    <option key={fy} value={String(fy)}>
                      ปีงบประมาณ {fy}
                    </option>
                  ))}
                </select>
                <select
                  value={transferHistoryTypeFilter}
                  onChange={(e) => setTransferHistoryTypeFilter(e.target.value as 'ALL' | StaffTransferType)}
                  className="px-2.5 py-1 text-[11px] rounded-lg border border-gray-300 bg-white font-semibold"
                >
                  <option value="ALL">ทุกประเภทการย้าย</option>
                  <option value="INTERNAL_OPD">ย้ายข้ามแผนกใน OPD</option>
                  <option value="EXTERNAL_UNIT">ย้ายออกนอก OPD (IPD / ER)</option>
                </select>
              </div>
            )}
          </div>

          {showTransferHistory && (
            staffTransfers.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
                ยังไม่มีประวัติการย้ายหน่วยงาน — กดปุ่ม <strong>&ldquo;ย้ายหน่วยงาน&rdquo;</strong> ท้ายรายชื่อเจ้าหน้าที่เพื่อบันทึกการย้ายข้ามแผนกใน OPD (มีผลต่อ Unit Cost ปีงบประมาณเดียวกัน) หรือการย้ายออกนอก OPD ไป IPD / ER
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-indigo-100">
                <table className="w-full text-[11px] text-left border-collapse">
                  <thead className="bg-indigo-50/70 text-indigo-950 font-bold border-b border-indigo-100">
                    <tr>
                      <th className="py-2 px-3 whitespace-nowrap">วันที่มีผล</th>
                      <th className="py-2 px-2 text-center whitespace-nowrap">ปีงบประมาณ</th>
                      <th className="py-2 px-3">เจ้าหน้าที่</th>
                      <th className="py-2 px-2 whitespace-nowrap">ประเภท</th>
                      <th className="py-2 px-3">แผนกเดิม → ปลายทาง</th>
                      <th className="py-2 px-3">หมายเหตุ / ผู้บันทึก</th>
                      <th className="py-2 px-2 text-center">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {filteredStaffTransfers.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-4 text-center text-gray-500">
                          ไม่พบประวัติการย้ายตามเงื่อนไขที่เลือก
                        </td>
                      </tr>
                    ) : (
                      filteredStaffTransfers.map((tr) => (
                        <tr key={tr.id} className="hover:bg-slate-50/80">
                          <td className="py-2 px-3 font-semibold text-gray-800 whitespace-nowrap">
                            {formatThaiShortDate(tr.effectiveDate)}
                          </td>
                          <td className="py-2 px-2 text-center whitespace-nowrap">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-bold text-slate-800">
                              {tr.fiscalYear}
                            </span>
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-bold text-gray-900">{tr.staffName}</div>
                            <div className="text-[10px] text-gray-500">
                              {formatPositionLabel(tr.position)}
                              {tr.employeeCode ? ` • ${tr.employeeCode}` : ''}
                            </div>
                          </td>
                          <td className="py-2 px-2 whitespace-nowrap">
                            {tr.transferType === 'INTERNAL_OPD' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                                <ArrowRightLeft className="w-2.5 h-2.5" />
                                <span>ข้ามแผนก OPD (Unit Cost)</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                <LogOut className="w-2.5 h-2.5" />
                                <span>ย้ายออกนอก OPD</span>
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3">
                            <span className="text-gray-600">{tr.fromClinic}</span>
                            <span className="mx-1.5 text-gray-400 font-bold">→</span>
                            <span className="font-bold text-gray-900">{tr.toClinic}</span>
                          </td>
                          <td className="py-2 px-3 text-gray-600">
                            <div>{tr.note || '-'}</div>
                            {tr.createdBy && (
                              <div className="text-[9px] text-gray-400">บันทึกโดย: {tr.createdBy}</div>
                            )}
                          </td>
                          <td className="py-2 px-2 text-center whitespace-nowrap">
                            {confirmDeleteTransferId === tr.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTransferRecord(tr.id)}
                                  className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  ยืนยัน
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteTransferId(null)}
                                  className="px-1.5 py-0.5 text-[10px] text-gray-600 cursor-pointer"
                                >
                                  ยกเลิก
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTransferId(tr.id)}
                                className="p-1 text-gray-400 hover:text-red-600 cursor-pointer"
                                title="ลบประวัติการย้ายนี้"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )
          )}
        </div>
      </div>

      {/* SECTION 3: Clinic / Department Management (Admin Add / Remove Clinics) */}
      <div id="admin-sec-clinics" data-jump-label="ห้องตรวจ & วันหยุด" className="scroll-mt-4 bg-white rounded-2xl shadow-xs border border-gray-200/90 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-teal-700" />
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                จัดการรายชื่อห้องตรวจ / แผนก OPD (เพิ่ม / ลดแผนกตรวจ)
              </h3>
              <p className="text-[11px] text-gray-500">
                รายการที่เพิ่มหรือลดจะถูกจำค่าและอัปเดตไปยังเมนูบันทึกภาระงาน, เวรนอกเวลา และรายงานอัตโนมัติ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRestoreDefaultClinics}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-600 hover:text-gray-800 hover:bg-slate-100 rounded-lg border border-gray-200 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>คืนค่ารายชื่อแผนกมาตรฐาน</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* In-Time Clinics */}
          <div className="bg-emerald-50/40 border border-emerald-200/80 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-emerald-950">
                แผนกตรวจในเวลาราชการ 08:00-16:00 ({inTimeClinics.length} แผนก)
              </h4>
            </div>

            <form onSubmit={handleAddInTimeClinic} className="flex gap-2">
              <input
                type="text"
                value={newInClinicName}
                onChange={(e) => setNewInClinicName(e.target.value)}
                placeholder="พิมพ์ชื่อแผนกในเวลาที่ต้องการเพิ่ม..."
                className="flex-1 text-xs rounded-lg border border-emerald-300 bg-white px-3 py-1.5 outline-none focus:ring-2 focus:ring-emerald-200"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>เพิ่มแผนก</span>
              </button>
            </form>

            <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pt-1">
              {inTimeClinics.map((c) => (
                <div
                  key={c}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-emerald-200 rounded-lg text-xs font-medium text-emerald-950 shadow-2xs"
                >
                  <span>{c}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveInTimeClinic(c)}
                    className="text-gray-400 hover:text-red-600 transition-colors cursor-pointer"
                    title={`ลบแผนก ${c}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Out-Time Clinics + Weekly Mon–Sun Operating Schedule */}
          <div className="bg-teal-50/40 border border-teal-200/80 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-teal-950">
                  แผนกตรวจนอกเวลา / OT ({outTimeClinics.length} แผนก)
                </h4>
                <p className="text-[10.5px] text-teal-800/80 mt-0.5">
                  ติ๊กวันเปิดตรวจประจำสัปดาห์ (จ.–อา.) เพื่อให้ระบบแจ้งเฉพาะแผนกที่เปิดในวันนั้นแต่ยังไม่ส่งภาระงาน
                </p>
              </div>
              {!isPremiumInOutTime && (
                <button
                  type="button"
                  onClick={handleQuickAddPremiumToOutTime}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-semibold rounded-lg transition-colors cursor-pointer shrink-0 shadow-2xs"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>+ เพิ่มศูนย์ปัญญาภิรมย์</span>
                </button>
              )}
            </div>

            <form onSubmit={handleAddOutTimeClinic} className="flex gap-2">
              <input
                type="text"
                value={newOutClinicName}
                onChange={(e) => setNewOutClinicName(e.target.value)}
                placeholder="พิมพ์ชื่อแผนกนอกเวลาที่ต้องการเพิ่ม..."
                className="flex-1 text-xs rounded-lg border border-teal-300 bg-white px-3 py-1.5 outline-none focus:ring-2 focus:ring-teal-200"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>เพิ่มแผนก</span>
              </button>
            </form>

            <div className="space-y-2 max-h-96 overflow-y-auto pt-1 pr-0.5">
              {outTimeClinics.map((c) => {
                const isPremUnit = c === PREMIUM_CLINIC_GROUP;
                const openDays = getOutTimeClinicOperatingDays(c, outTimeWeeklySchedule);
                const shortLabel = formatOutTimeOperatingDaysShort(openDays);
                return (
                  <div
                    key={c}
                    className={`rounded-xl border px-3 py-2 shadow-2xs space-y-2 ${
                      isPremUnit
                        ? 'bg-orange-50/70 border-orange-200'
                        : 'bg-white border-teal-200/90'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isPremUnit && <Sparkles className="w-3.5 h-3.5 text-orange-600 shrink-0" />}
                        <span
                          className={`text-xs font-bold truncate ${
                            isPremUnit ? 'text-orange-950' : 'text-teal-950'
                          }`}
                        >
                          {c}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${
                            openDays.length === 0
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : isPremUnit
                              ? 'bg-orange-100/80 text-orange-900 border-orange-200'
                              : 'bg-teal-50 text-teal-800 border-teal-200'
                          }`}
                        >
                          {shortLabel} ({openDays.length}/7)
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSetOutTimeClinicWeekdaysPreset(c, [...ALL_ISO_WEEKDAYS])}
                          className="px-1.5 py-0.5 text-[10px] font-semibold rounded border border-gray-200 bg-slate-50 hover:bg-teal-100 hover:text-teal-900 text-gray-600 cursor-pointer transition-colors"
                          title="เลือกครบ 7 วัน (จันทร์-อาทิตย์)"
                        >
                          ทุกวัน
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetOutTimeClinicWeekdaysPreset(c, [1, 2, 3, 4, 5])}
                          className="px-1.5 py-0.5 text-[10px] font-semibold rounded border border-gray-200 bg-slate-50 hover:bg-teal-100 hover:text-teal-900 text-gray-600 cursor-pointer transition-colors"
                          title="เลือกจันทร์-ศุกร์"
                        >
                          จ-ศ
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetOutTimeClinicWeekdaysPreset(c, [6, 7])}
                          className="px-1.5 py-0.5 text-[10px] font-semibold rounded border border-gray-200 bg-slate-50 hover:bg-teal-100 hover:text-teal-900 text-gray-600 cursor-pointer transition-colors"
                          title="เลือกเสาร์-อาทิตย์"
                        >
                          ส-อา
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveOutTimeClinic(c)}
                          className="ml-1 text-gray-400 hover:text-red-600 transition-colors cursor-pointer p-0.5"
                          title={`ลบแผนก ${c}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-7 gap-1">
                      {WEEKDAY_OPTIONS.map((wd) => {
                        const checked = openDays.includes(wd.day);
                        const isWeekend = wd.day >= 6;
                        return (
                          <label
                            key={wd.day}
                            className={`flex flex-col sm:flex-row items-center justify-center gap-1 py-1 px-1 rounded-lg border text-[10.5px] font-bold cursor-pointer select-none transition-colors ${
                              checked
                                ? isPremUnit
                                  ? 'bg-orange-600 border-orange-600 text-white'
                                  : isWeekend
                                  ? 'bg-sky-700 border-sky-700 text-white'
                                  : 'bg-teal-700 border-teal-700 text-white'
                                : 'bg-white border-gray-200 text-gray-400 hover:border-teal-300 hover:text-gray-700'
                            }`}
                            title={`${c} — วัน${wd.label} (${checked ? 'เปิดตรวจนอกเวลา' : 'ปิด'})`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleOutTimeClinicWeekday(c, wd.day)}
                              className="sr-only"
                            />
                            <Check className={`w-2.5 h-2.5 hidden sm:inline shrink-0 ${checked ? 'opacity-100' : 'opacity-20'}`} />
                            <span>{wd.short}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ศูนย์ปัญญาภิรมย์ Sub-Departments (Orange Theme) */}
        <div className="bg-orange-50/60 border border-orange-200/90 rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold text-orange-950 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-orange-600" />
                <span>ศูนย์ปัญญาภิรมย์ — รายชื่อแผนกย่อย ({premiumSubClinics.length} แผนก)</span>
              </h4>
              <p className="text-[11px] text-orange-800/80 mt-0.5">
                ใช้โครงสร้างกำลังคนรวม 1 ชุดต่อกะ (Pooled Staffing) ร่วมกับยอดผู้ป่วยแยกตามแผนกแพทย์ที่เปิดตรวจจริง และบันทึกลงชีท Settings
              </p>
            </div>
            <button
              type="button"
              onClick={handleRestoreDefaultPremiumSubClinics}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-orange-800 hover:bg-orange-100 bg-white rounded-lg border border-orange-200 transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>คืนค่า 12 แผนกเริ่มต้น</span>
            </button>
          </div>

          {/* ศูนย์ปัญญาภิรมย์ Out-Time Weekly Schedule Bar */}
          <div className="bg-white/90 border border-orange-200 rounded-xl p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold text-orange-950 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-orange-600" />
                  <span>วันเปิดตรวจนอกเวลาของศูนย์ปัญญาภิรมย์ (จ.–อา.)</span>
                </span>
                {isPremiumInOutTime ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                    เปิดติดตามรายงานนอกเวลาแล้ว ({formatOutTimeOperatingDaysShort(getOutTimeClinicOperatingDays(PREMIUM_CLINIC_GROUP, outTimeWeeklySchedule))})
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleQuickAddPremiumToOutTime}
                    className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white cursor-pointer transition-colors"
                  >
                    + เปิดเป็นแผนกตรวจนอกเวลา
                  </button>
                )}
              </div>
              {isPremiumInOutTime && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleSetOutTimeClinicWeekdaysPreset(PREMIUM_CLINIC_GROUP, [...ALL_ISO_WEEKDAYS])}
                    className="px-1.5 py-0.5 text-[10px] font-semibold rounded border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-900 cursor-pointer"
                  >
                    ทุกวัน
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetOutTimeClinicWeekdaysPreset(PREMIUM_CLINIC_GROUP, [1, 2, 3, 4, 5])}
                    className="px-1.5 py-0.5 text-[10px] font-semibold rounded border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-900 cursor-pointer"
                  >
                    จ-ศ
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetOutTimeClinicWeekdaysPreset(PREMIUM_CLINIC_GROUP, [6, 7])}
                    className="px-1.5 py-0.5 text-[10px] font-semibold rounded border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-900 cursor-pointer"
                  >
                    ส-อา
                  </button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAY_OPTIONS.map((wd) => {
                const openDays = getOutTimeClinicOperatingDays(PREMIUM_CLINIC_GROUP, outTimeWeeklySchedule);
                const checked = isPremiumInOutTime && openDays.includes(wd.day);
                return (
                  <label
                    key={wd.day}
                    className={`flex items-center justify-center gap-1 py-1 px-1.5 rounded-lg border text-[11px] font-bold cursor-pointer select-none transition-colors ${
                      checked
                        ? 'bg-orange-600 border-orange-600 text-white'
                        : 'bg-orange-50/40 border-orange-200 text-orange-900/50 hover:border-orange-400 hover:text-orange-900'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleOutTimeClinicWeekday(PREMIUM_CLINIC_GROUP, wd.day)}
                      className="sr-only"
                    />
                    <Check className={`w-3 h-3 shrink-0 ${checked ? 'opacity-100' : 'opacity-20'}`} />
                    <span>{wd.short}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleAddPremiumSubClinic} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newPremiumClinicName}
              onChange={(e) => setNewPremiumClinicName(e.target.value)}
              placeholder="พิมพ์ชื่อแผนกย่อยศูนย์ปัญญาภิรมย์ (เช่น อายุรกรรม-Premium หรือ แผนกตรวจนอกเวลา)..."
              className="flex-1 text-xs rounded-lg border border-orange-300 bg-white px-3 py-1.5 outline-none focus:ring-2 focus:ring-orange-200"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 px-3.5 py-1.5 bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>เพิ่มแผนกย่อย</span>
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pt-1">
            {premiumSubClinics.map((c) => {
              const isOutTimeTagged = /นอกเวลา/.test(c);
              return (
                <div
                  key={c}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium shadow-2xs border ${
                    isOutTimeTagged
                      ? 'bg-amber-100/80 border-amber-300 text-amber-950'
                      : 'bg-white border-orange-200 text-orange-950'
                  }`}
                >
                  <span>{c}</span>
                  <button
                    type="button"
                    onClick={() => handleRemovePremiumSubClinic(c)}
                    className="text-gray-400 hover:text-red-600 transition-colors cursor-pointer"
                    title={`ลบแผนก ${c}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* SECTION 3.5: Leave Type Management (Admin Add / Remove Leave Types - Image 5) */}
      <div className="bg-white rounded-2xl shadow-xs border border-gray-200/90 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
          <div className="flex items-center gap-2">
            <CalendarOff className="w-5 h-5 text-amber-600" />
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                จัดการประเภทการลา / สิทธิ์การลา (เพิ่ม / ลดประเภทการลา)
              </h3>
              <p className="text-[11px] text-gray-500">
                ประเภทการลาที่เพิ่มจะไปแสดงในเมนูบันทึกวันลา, เมนูบันทึกภาระงาน และรายงานสรุปวันลาอัตโนมัติ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRestoreDefaultLeaveTypes}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-600 hover:text-gray-800 hover:bg-slate-100 rounded-lg border border-gray-200 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>คืนค่าประเภทการลามาตรฐาน</span>
          </button>
        </div>

        <div className="bg-amber-50/40 border border-amber-200/80 rounded-xl p-4 space-y-3">
          <form onSubmit={handleAddLeaveType} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newLeaveTypeName}
              onChange={(e) => setNewLeaveTypeName(e.target.value)}
              placeholder="พิมพ์ชื่อประเภทการลาที่ต้องการเพิ่ม (เช่น ลาดูแลบุตร, ลาช่วยภริยาคลอด)..."
              className="flex-1 text-xs rounded-lg border border-amber-300 bg-white px-3 py-2 outline-none focus:ring-2 focus:ring-amber-200"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>เพิ่มประเภทการลา</span>
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {leaveTypes.map((lt) => (
              <div
                key={lt}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-amber-200 rounded-lg text-xs font-medium text-amber-950 shadow-2xs"
              >
                <span>{lt}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveLeaveType(lt)}
                  className="text-gray-400 hover:text-red-600 transition-colors cursor-pointer"
                  title={`ลบประเภทการลา ${lt}`}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* SECTION 3.6: Custom Hospital Holidays Management */}
      <div className="bg-white rounded-2xl shadow-xs border border-gray-200/90 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-rose-600" />
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                จัดการวันหยุดพิเศษที่โรงพยาบาลกำหนดเอง (สำหรับคำนวณวันลาราชการ)
              </h3>
              <p className="text-[11px] text-gray-500">
                ระบบนับวันลาเฉพาะวันราชการ (ตัดเสาร์-อาทิตย์ และวันหยุดนักขัตฤกษ์ไทยรวมวันหยุดชดเชยอัตโนมัติ) พร้อมหักวันหยุดพิเศษที่กำหนดที่นี่
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowBuiltInHolidays((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 rounded-lg border border-rose-200 transition-colors cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>{showBuiltInHolidays ? 'ซ่อนปฏิทินวันหยุดไทยในระบบ' : 'ดูปฏิทินวันหยุดนักขัตฤกษ์ไทย'}</span>
          </button>
        </div>

        <div className="bg-rose-50/40 border border-rose-200/80 rounded-xl p-4 space-y-3">
          <form onSubmit={handleAddCustomHoliday} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                วันที่หยุดพิเศษ (พ.ศ.) <span className="text-red-500">*</span>
              </label>
              <ThaiDateInput
                value={newHolidayDate}
                onChange={setNewHolidayDate}
                selectClassName="w-full text-xs rounded-lg border border-rose-300 py-1.5 pl-2.5 pr-8 bg-white font-medium text-gray-900 outline-none focus:ring-2 focus:ring-rose-200"
              />
            </div>
            <div className="sm:col-span-7">
              <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                ชื่อวันหยุดพิเศษที่โรงพยาบาลกำหนด <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={newHolidayName}
                onChange={(e) => setNewHolidayName(e.target.value)}
                placeholder="เช่น วันหยุดราชการพิเศษตามมติ ครม., วันหยุดสถาปนาโรงพยาบาล"
                className="w-full text-xs rounded-lg border border-rose-300 bg-white px-3 py-1.5 outline-none focus:ring-2 focus:ring-rose-200"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>เพิ่มวันหยุด</span>
              </button>
            </div>
          </form>

          {customHolidays.length === 0 ? (
            <div className="text-xs text-gray-500 bg-white/80 border border-dashed border-rose-200 rounded-lg p-3 text-center">
              ยังไม่มีวันหยุดพิเศษที่โรงพยาบาลกำหนดเพิ่มเติม (ระบบยังตัดเสาร์-อาทิตย์ และวันหยุดนักขัตฤกษ์ไทยให้อัตโนมัติ)
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
              {customHolidays.map((h) => (
                <div
                  key={h.date}
                  className="flex items-center justify-between gap-2 px-3 py-2 bg-white border border-rose-200 rounded-lg text-xs shadow-2xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-rose-900">{formatThaiShortDate(h.date)}</div>
                    <div className="text-[11px] text-gray-700 truncate" title={h.name}>
                      {h.name}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveCustomHoliday(h.date)}
                    className="text-gray-400 hover:text-red-600 p-1 rounded transition-colors cursor-pointer shrink-0"
                    title={`ลบวันหยุด ${h.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {showBuiltInHolidays && (
            <div className="mt-3 pt-3 border-t border-rose-200/70 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-rose-950">
                  วันหยุดนักขัตฤกษ์และวันหยุดชดเชยตามปฏิทินไทยในระบบ
                </span>
                <select
                  value={holidayPreviewYear}
                  onChange={(e) => setHolidayPreviewYear(Number(e.target.value))}
                  className="text-xs rounded-lg border border-rose-200 bg-white px-2.5 py-1 font-semibold text-rose-900"
                >
                  {[2024, 2025, 2026, 2027, 2028].map((y) => (
                    <option key={y} value={y}>
                      ปี พ.ศ. {y + 543}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-56 overflow-y-auto pr-1">
                {builtInHolidaysForPreview.map((item) => (
                  <div
                    key={item.date}
                    className="px-2.5 py-1.5 bg-white/90 border border-slate-200 rounded-lg text-[11px] flex items-center justify-between gap-2"
                  >
                    <span className="font-semibold text-slate-800 shrink-0">
                      {formatThaiShortDate(item.date)}
                    </span>
                    <span className="text-gray-600 truncate" title={item.name}>
                      {item.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Full OPD Closure Management (Festival auto-rules + Special open/close overrides) */}
        <div className="pt-4 border-t border-gray-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-violet-100 text-violet-700 flex items-center justify-center">
                <CalendarOff className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900">
                  เปิด–ปิดให้บริการทั้ง OPD (เทศกาลปีใหม่ / สงกรานต์ และวันพิเศษ)
                </h4>
                <p className="text-[11px] text-gray-500">
                  อ้างอิงวันหยุดตามปฏิทินไทยประจำปีอัตโนมัติ พร้อมเปิด/ปิดเฉพาะวันและบันทึกเหตุผลไว้ตรวจสอบย้อนหลังได้ (ซิงค์อัตโนมัติทุกเมนูและไม่แจ้งเตือนค้างรายงาน)
                </p>
              </div>
            </div>
            {closureFeedback && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                <Check className="w-3.5 h-3.5" />
                {closureFeedback}
              </span>
            )}
          </div>

          {/* Auto Festival Switches */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleToggleAutoFestival('autoNewYearClosed')}
              className={`text-left p-3.5 rounded-xl border transition-all flex items-start justify-between gap-3 cursor-pointer ${
                opdClosureSettings.autoNewYearClosed
                  ? 'bg-violet-50/80 border-violet-300 shadow-2xs'
                  : 'bg-gray-50 border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                  <span>ปิดให้บริการอัตโนมัติช่วงเทศกาลปีใหม่</span>
                </div>
                <p className="text-[11px] text-gray-600 mt-0.5 leading-relaxed">
                  ปิดทั้ง OPD ตั้งแต่วันที่ 31 ธ.ค. ถึง 2 ม.ค. (และรวม 3 ม.ค. อัตโนมัติหากตรงเสาร์–อาทิตย์หรือวันหยุดชดเชยตามปฏิทิน)
                </p>
              </div>
              <span
                className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  opdClosureSettings.autoNewYearClosed
                    ? 'bg-violet-600 text-white'
                    : 'bg-gray-200 text-gray-600'
                }`}
              >
                {opdClosureSettings.autoNewYearClosed ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleToggleAutoFestival('autoSongkranClosed')}
              className={`text-left p-3.5 rounded-xl border transition-all flex items-start justify-between gap-3 cursor-pointer ${
                opdClosureSettings.autoSongkranClosed
                  ? 'bg-sky-50/80 border-sky-300 shadow-2xs'
                  : 'bg-gray-50 border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                  <span>ปิดให้บริการอัตโนมัติช่วงเทศกาลสงกรานต์</span>
                </div>
                <p className="text-[11px] text-gray-600 mt-0.5 leading-relaxed">
                  ปิดทั้ง OPD ช่วงวันที่ 13–15 เม.ย. พร้อมรวมวันหยุดชดเชยและเสาร์–อาทิตย์ต่อเนื่องตามปฏิทินประจำปี
                </p>
              </div>
              <span
                className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  opdClosureSettings.autoSongkranClosed
                    ? 'bg-sky-600 text-white'
                    : 'bg-gray-200 text-gray-600'
                }`}
              >
                {opdClosureSettings.autoSongkranClosed ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
              </span>
            </button>
          </div>

          {/* Add Special Date Range Closure / Override Form */}
          <form
            onSubmit={handleSaveOpdClosureRange}
            className="bg-violet-50/40 border border-violet-200/80 rounded-xl p-4 space-y-3"
          >
            <div className="text-xs font-bold text-violet-950">
              กำหนดวันปิดหรือเปิดให้บริการ OPD เพิ่มเติม / แก้ไขเฉพาะวัน
            </div>

            {closureError && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 font-medium flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{closureError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  สถานะการให้บริการ
                </label>
                <div className="grid grid-cols-2 gap-1 bg-white p-1 rounded-lg border border-violet-200">
                  <button
                    type="button"
                    onClick={() => setClosureFormStatus('CLOSED')}
                    className={`py-1 px-2 text-[11px] font-bold rounded-md transition-colors cursor-pointer ${
                      closureFormStatus === 'CLOSED'
                        ? 'bg-rose-600 text-white shadow-2xs'
                        : 'text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    ปิดทั้ง OPD
                  </button>
                  <button
                    type="button"
                    onClick={() => setClosureFormStatus('OPEN')}
                    className={`py-1 px-2 text-[11px] font-bold rounded-md transition-colors cursor-pointer ${
                      closureFormStatus === 'OPEN'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    เปิดให้บริการ
                  </button>
                </div>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  ตั้งแต่วันที่ (พ.ศ.) <span className="text-red-500">*</span>
                </label>
                <ThaiDateInput
                  value={closureStartDate}
                  onChange={(val) => {
                    setClosureStartDate(val);
                    if (!closureEndDate || closureEndDate < val) {
                      setClosureEndDate(val);
                    }
                  }}
                  selectClassName="w-full text-xs rounded-lg border border-violet-300 py-1.5 pl-2.5 pr-8 bg-white font-medium text-gray-900 outline-none focus:ring-2 focus:ring-violet-200"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  ถึงวันที่ (พ.ศ.)
                </label>
                <ThaiDateInput
                  value={closureEndDate}
                  onChange={setClosureEndDate}
                  selectClassName="w-full text-xs rounded-lg border border-violet-300 py-1.5 pl-2.5 pr-8 bg-white font-medium text-gray-900 outline-none focus:ring-2 focus:ring-violet-200"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    closureFormStatus === 'CLOSED'
                      ? 'bg-rose-600 hover:bg-rose-500'
                      : 'bg-emerald-600 hover:bg-emerald-500'
                  }`}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{closureFormStatus === 'CLOSED' ? 'บันทึกวันปิด OPD' : 'บันทึกเปิดให้บริการ'}</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-gray-700">
                เหตุผลการ{closureFormStatus === 'CLOSED' ? 'ปิดให้บริการ' : 'เปิดให้บริการกรณีพิเศษ'}{' '}
                <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={closureReason}
                onChange={(e) => {
                  setClosureReason(e.target.value);
                  if (closureError) setClosureError('');
                }}
                placeholder="เช่น ปิดให้บริการช่วงเทศกาลปีใหม่, ปิดปรับปรุงระบบไฟฟ้าอาคาร OPD, เปิดตรวจกรณีพิเศษ"
                className="w-full text-xs rounded-lg border border-violet-300 bg-white px-3 py-2 outline-none focus:ring-2 focus:ring-violet-200"
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {DEFAULT_OPD_CLOSURE_REASON_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setClosureReason(preset);
                      if (closureError) setClosureError('');
                    }}
                    className="text-[11px] px-2 py-0.5 rounded-full bg-white border border-violet-200 text-violet-800 hover:bg-violet-100 transition-colors cursor-pointer"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
            </div>
          </form>

          {/* Effective Annual Schedule & Custom Overrides Table */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-gray-900">
                รายการวันปิด–เปิดทั้ง OPD ประจำปี (ยึดตามปฏิทินไทย + รายการที่บันทึกเพิ่มเติม)
              </div>
              <select
                value={closurePreviewYear}
                onChange={(e) => setClosurePreviewYear(Number(e.target.value))}
                className="text-xs rounded-lg border border-violet-200 bg-white px-2.5 py-1 font-semibold text-violet-900"
              >
                {[2025, 2026, 2027, 2028, 2029, 2030].map((y) => (
                  <option key={y} value={y}>
                    ปี พ.ศ. {y + 543} ({y})
                  </option>
                ))}
              </select>
            </div>

            {effectiveOpdClosuresForYear.length === 0 ? (
              <div className="text-xs text-gray-500 bg-gray-50 border border-dashed border-gray-300 rounded-xl p-4 text-center">
                ยังไม่มีวันปิดให้บริการทั้ง OPD ในปี พ.ศ. {closurePreviewYear + 543}
              </div>
            ) : (
              <div className="overflow-x-auto border border-gray-200 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-700 border-b border-gray-200">
                    <tr>
                      <th className="py-2 px-3 font-bold">วันที่ (พ.ศ.)</th>
                      <th className="py-2 px-3 font-bold">ประเภท</th>
                      <th className="py-2 px-3 font-bold">สถานะ</th>
                      <th className="py-2 px-3 font-bold">เหตุผล / รายละเอียด</th>
                      <th className="py-2 px-3 font-bold text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {effectiveOpdClosuresForYear.map((row) => {
                      const isEditing = editingClosureDate === row.date;
                      const wdLabel = getThaiWeekdayNameFromDate(row.date);
                      const catBadge =
                        row.category === 'NEW_YEAR'
                          ? { text: 'เทศกาลปีใหม่', cls: 'bg-violet-100 text-violet-800' }
                          : row.category === 'SONGKRAN'
                          ? { text: 'เทศกาลสงกรานต์', cls: 'bg-sky-100 text-sky-800' }
                          : { text: 'วันพิเศษ', cls: 'bg-amber-100 text-amber-800' };
                      return (
                        <tr
                          key={row.date}
                          className={row.isClosed ? 'bg-rose-50/30' : 'bg-emerald-50/30'}
                        >
                          <td className="py-2 px-3 whitespace-nowrap font-semibold text-gray-900">
                            <div>{formatThaiShortDate(row.date)}</div>
                            <div className="text-[10.5px] font-normal text-gray-500">{wdLabel}</div>
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${catBadge.cls}`}>
                              {catBadge.text}
                            </span>
                            {row.isAutoFestival && !row.hasOverride && (
                              <span className="ml-1 text-[10px] text-gray-400">อัตโนมัติ</span>
                            )}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            {isEditing ? (
                              <select
                                value={editingClosureStatus}
                                onChange={(e) =>
                                  setEditingClosureStatus(e.target.value as OpdClosureStatus)
                                }
                                className="text-[11px] rounded border border-gray-300 bg-white px-2 py-1 font-semibold"
                              >
                                <option value="CLOSED">ปิดทั้ง OPD</option>
                                <option value="OPEN">เปิดให้บริการ</option>
                              </select>
                            ) : row.isClosed ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-rose-100 text-rose-800">
                                ปิดทั้ง OPD
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-100 text-emerald-800">
                                เปิดกรณีพิเศษ
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 min-w-[220px]">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editingClosureReason}
                                onChange={(e) => setEditingClosureReason(e.target.value)}
                                className="w-full text-xs rounded border border-violet-300 px-2 py-1 bg-white outline-none focus:ring-2 focus:ring-violet-200"
                                placeholder="ระบุเหตุผล..."
                              />
                            ) : (
                              <div>
                                <div className="text-gray-800 font-medium">{row.reason}</div>
                                {row.hasOverride && (row.updatedBy || row.updatedAt) && (
                                  <div className="text-[10px] text-gray-500 mt-0.5">
                                    บันทึกโดย: {row.updatedBy || 'ผู้ดูแลระบบ'}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap text-right">
                            {isEditing ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleConfirmEditOpdClosure(row.date, row.category)}
                                  className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  บันทึก
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingClosureDate(null)}
                                  className="px-2 py-1 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 text-[11px] font-semibold cursor-pointer"
                                >
                                  ยกเลิก
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleQuickToggleOpdClosureDate(
                                      row.date,
                                      row.isClosed ? 'OPEN' : 'CLOSED',
                                      row.isClosed
                                        ? `เปิดให้บริการกรณีพิเศษ (${row.reason})`
                                        : row.reason || 'ปิดให้บริการทั้ง OPD',
                                      row.category
                                    )
                                  }
                                  className={`px-2 py-1 rounded text-[11px] font-bold transition-colors cursor-pointer ${
                                    row.isClosed
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                      : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                                  }`}
                                >
                                  {row.isClosed ? 'เปิดให้บริการ' : 'ปิดทั้ง OPD'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleStartEditOpdClosure(row)}
                                  className="p-1 text-gray-500 hover:text-blue-600 rounded hover:bg-blue-50 cursor-pointer"
                                  title="แก้ไขสถานะหรือเหตุผล"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                {row.hasOverride && (
                                  <button
                                    type="button"
                                    onClick={() => handleResetOpdClosureOverride(row.date)}
                                    className="p-1 text-gray-400 hover:text-red-600 rounded hover:bg-red-50 cursor-pointer"
                                    title={row.isAutoFestival ? 'คืนค่าตามปฏิทินอัตโนมัติ' : 'ลบรายการนี้'}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 4: Settings & Formula Constants Section */}
      <div id="admin-sec-settings" data-jump-label="สูตร NHPPD & OT" className="scroll-mt-4 bg-white rounded-2xl shadow-xs border border-gray-200/90 p-5 space-y-4">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <Settings2 className="w-5 h-5 text-gray-700" />
            <h3 className="text-sm font-bold text-gray-900">
              ค่าคงที่สูตรคำนวณ Productivity และสิทธิ์ผู้ดูแลระบบ (จำค่าถาวร)
            </h3>
          </div>
          {settingsSaved && (
            <span className="text-xs text-emerald-600 font-bold flex items-center gap-1">
              <Check className="w-4 h-4" /> บันทึกการตั้งค่าเรียบร้อยแล้ว
            </span>
          )}
        </div>

        <form onSubmit={handleSaveSettingsSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                NHPPD หน่วยตรวจทั่วไป (ชม./คน)
              </label>
              <input
                type="number"
                step="0.05"
                min="0.05"
                value={nhppd}
                onChange={(e) => setNhppd(Number(e.target.value))}
                className="w-full text-xs rounded-lg border-gray-300 py-2 px-3 border font-bold text-gray-900"
              />
              <span className="text-[10px] text-gray-500">มาตรฐานทุกหน่วยตรวจ = 0.4 (ยกเว้นหน่วยคัดกรอง)</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-cyan-800 mb-1">
                NHPPD หน่วยคัดกรอง (ชม./คน)
              </label>
              <input
                type="number"
                step="0.05"
                min="0.05"
                value={screeningNhppd}
                onChange={(e) => setScreeningNhppd(Number(e.target.value))}
                className="w-full text-xs rounded-lg border-cyan-300 bg-cyan-50/40 py-2 px-3 border font-bold text-cyan-950"
              />
              <span className="text-[10px] text-cyan-700 font-medium">เฉพาะหน่วยคัดกรองหน่วยเดียว = 0.1</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Std_Hr (ชม.ทำงานมาตรฐาน/วัน)
              </label>
              <input
                type="number"
                step="0.5"
                min="1"
                value={stdHr}
                onChange={(e) => setStdHr(Number(e.target.value))}
                className="w-full text-xs rounded-lg border-gray-300 py-2 px-3 border font-bold text-gray-900"
              />
              <span className="text-[10px] text-gray-500">มาตรฐาน = 7 ชั่วโมง</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Annual_Hr (ชม.ทำงาน/คน/ปี)
              </label>
              <input
                type="number"
                step="10"
                min="500"
                value={annualHr}
                onChange={(e) => setAnnualHr(Number(e.target.value))}
                className="w-full text-xs rounded-lg border-gray-300 py-2 px-3 border font-bold text-gray-900"
              />
              <span className="text-[10px] text-gray-500">มาตรฐาน = 2080 ชั่วโมง</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Work_Days (วันทำงาน/ปี)
              </label>
              <input
                type="number"
                step="1"
                min="100"
                value={workDays}
                onChange={(e) => setWorkDays(Number(e.target.value))}
                className="w-full text-xs rounded-lg border-gray-300 py-2 px-3 border font-bold text-gray-900"
              />
              <span className="text-[10px] text-gray-500">มาตรฐาน = 245 วัน</span>
            </div>
          </div>

          {/* Per-Unit & Future Special-Unit NHPPD Override Manager */}
          <div className="bg-cyan-50/50 border border-cyan-200/80 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-cyan-950">
                  กำหนดค่า NHPPD เฉพาะรายหน่วยตรวจ / หน่วยพิเศษในอนาคต (ชม./คน)
                </h4>
                <p className="text-[11px] text-cyan-800/85 mt-0.5">
                  ปรับค่า NHPPD รายหน่วยเดิม หรือเพิ่มชื่อหน่วยพิเศษใหม่ล่วงหน้าได้ทันที (หน่วยที่ไม่ได้กำหนดแยกจะใช้ค่ามาตรฐานทั่วไป {nhppd} หรือหน่วยคัดกรอง {screeningNhppd})
                </p>
              </div>
              <div className="flex items-center gap-2">
                {clinicNhppdSavedMsg && (
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
                    {clinicNhppdSavedMsg}
                  </span>
                )}
                <div className="inline-flex items-center p-0.5 bg-white border border-cyan-200 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setNhppdUnitMode('existing')}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      nhppdUnitMode === 'existing'
                        ? 'bg-cyan-700 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    เลือกหน่วยที่มีอยู่
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNhppdUnitMode('custom');
                      setClinicNhppdDraft(String(Number(nhppd) > 0 ? Number(nhppd) : 0.4));
                    }}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      nhppdUnitMode === 'custom'
                        ? 'bg-cyan-700 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    + เพิ่มหน่วยพิเศษใหม่
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  {nhppdUnitMode === 'existing'
                    ? 'เลือกหน่วยตรวจ / แผนกที่มีอยู่'
                    : 'ระบุชื่อหน่วยพิเศษ / หน่วยใหม่ในอนาคต'}
                </label>
                {nhppdUnitMode === 'existing' ? (
                  <select
                    value={selectedNhppdClinic}
                    onChange={(e) => setSelectedNhppdClinic(e.target.value)}
                    className="w-full text-xs rounded-lg border border-cyan-300 py-2 px-3 bg-white font-medium text-slate-900"
                  >
                    {allClinicsForNhppd.map((c) => {
                      const hasOverride = clinicNhppdMap[c] !== undefined;
                      const currentVal = hasOverride
                        ? clinicNhppdMap[c]
                        : c === SCREENING_CLINIC_NAME
                        ? screeningNhppd
                        : nhppd;
                      return (
                        <option key={c} value={c}>
                          {c} (NHPPD: {currentVal}{hasOverride ? ' ★กำหนดเอง' : ' มาตรฐาน'})
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={customNhppdClinicName}
                    onChange={(e) => setCustomNhppdClinicName(e.target.value)}
                    placeholder="เช่น คลินิกพิเศษเฉพาะทาง / หน่วยคัดกรองเสริม"
                    className="w-full text-xs rounded-lg border border-cyan-300 py-2 px-3 bg-white font-medium text-slate-900"
                  />
                )}
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  NHPPD เฉพาะหน่วยนี้ (ชม./คน)
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0.05"
                  value={clinicNhppdDraft}
                  onChange={(e) => setClinicNhppdDraft(e.target.value)}
                  className="w-full text-xs rounded-lg border border-cyan-300 py-2 px-3 bg-white font-bold tabular-nums text-cyan-950"
                />
              </div>

              <div className="sm:col-span-3">
                <button
                  type="button"
                  onClick={() => {
                    const targetUnit = (
                      nhppdUnitMode === 'existing' ? selectedNhppdClinic : customNhppdClinicName
                    ).trim();
                    const parsedVal = Number(clinicNhppdDraft);
                    if (!targetUnit) {
                      setClinicNhppdSavedMsg('กรุณาระบุชื่อหน่วยตรวจก่อนบันทึก');
                      setTimeout(() => setClinicNhppdSavedMsg(''), 3000);
                      return;
                    }
                    if (!Number.isFinite(parsedVal) || parsedVal <= 0) {
                      setClinicNhppdSavedMsg('กรุณาระบุค่า NHPPD มากกว่า 0');
                      setTimeout(() => setClinicNhppdSavedMsg(''), 3000);
                      return;
                    }
                    const roundedVal = Number(parsedVal.toFixed(4));
                    const nextMap = normalizeClinicNhppdMap({
                      ...clinicNhppdMap,
                      [targetUnit]: roundedVal,
                    });
                    setClinicNhppdMap(nextMap);
                    if (nhppdUnitMode === 'custom') {
                      setSelectedNhppdClinic(targetUnit);
                      setCustomNhppdClinicName('');
                      setNhppdUnitMode('existing');
                    }
                    onSaveSettings({
                      ...settings,
                      nhppd: Number(nhppd) > 0 ? Number(nhppd) : 0.4,
                      screeningNhppd: Number(screeningNhppd) > 0 ? Number(screeningNhppd) : 0.1,
                      clinicNhppdMap: nextMap,
                    });
                    setClinicNhppdSavedMsg(`บันทึก NHPPD "${targetUnit} = ${roundedVal}" แล้ว ✓`);
                    setTimeout(() => setClinicNhppdSavedMsg(''), 3500);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-cyan-700 hover:bg-cyan-600 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>บันทึกค่า NHPPD หน่วยนี้</span>
                </button>
              </div>
            </div>

            {Object.keys(clinicNhppdMap).length > 0 ? (
              <div className="bg-white rounded-lg border border-cyan-200/80 divide-y divide-slate-100">
                {Object.entries(clinicNhppdMap)
                  .sort(([a], [b]) => a.localeCompare(b, 'th'))
                  .map(([unitName, val]) => (
                    <div
                      key={unitName}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-cyan-50/40 transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold text-slate-900 truncate">{unitName}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono font-bold tabular-nums text-cyan-800 shrink-0">
                          {val} ชม./คน
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setNhppdUnitMode('existing');
                            setSelectedNhppdClinic(unitName);
                            setClinicNhppdDraft(String(val));
                          }}
                          className="px-2 py-1 text-[11px] font-semibold text-cyan-800 hover:bg-cyan-100 rounded-md cursor-pointer whitespace-nowrap"
                        >
                          แก้ไข
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextMap = { ...clinicNhppdMap };
                            delete nextMap[unitName];
                            const normalizedNext = normalizeClinicNhppdMap(nextMap);
                            setClinicNhppdMap(normalizedNext);
                            onSaveSettings({
                              ...settings,
                              nhppd: Number(nhppd) > 0 ? Number(nhppd) : 0.4,
                              screeningNhppd:
                                Number(screeningNhppd) > 0 ? Number(screeningNhppd) : 0.1,
                              clinicNhppdMap: normalizedNext,
                            });
                            setClinicNhppdSavedMsg(`คืนค่ามาตรฐานให้ "${unitName}" แล้ว ✓`);
                            setTimeout(() => setClinicNhppdSavedMsg(''), 3000);
                          }}
                          className="px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 rounded-md cursor-pointer whitespace-nowrap"
                          title="ลบค่าเฉพาะและกลับไปใช้ค่ามาตรฐาน"
                        >
                          ลบค่าเฉพาะ
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            ) : (
              <div className="text-[11px] text-slate-500 bg-white/80 border border-dashed border-cyan-200 rounded-lg px-3 py-2">
                ยังไม่มีหน่วยตรวจที่กำหนด NHPPD แยกเฉพาะ (ระบบใช้ค่ามาตรฐาน {nhppd} ชม./คน และหน่วยคัดกรอง {screeningNhppd} ชม./คน)
              </div>
            )}
          </div>

          {/* OT Compensation & Cost Center Settings */}
          <div className="bg-violet-50/50 border border-violet-200/80 rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-violet-950">
                  ตั้งค่าค่าตอบแทน OT & Cost Center (สำหรับออกหลักฐานการจ่ายเงินค่าตอบแทน OT)
                </h4>
                <p className="text-[11px] text-violet-800/80 mt-0.5">
                  ใช้อ้างอิงอัตราค่าตอบแทนรายชั่วโมง ภาษี 5% และรหัส Cost Center ในแบบฟอร์มเบิกจ่ายเมนูที่ 2
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Cost Center หลัก (มุมขวาบนแบบฟอร์ม)
                </label>
                <input
                  type="text"
                  value={defaultCostCenter}
                  onChange={(e) => setDefaultCostCenter(e.target.value)}
                  placeholder="เช่น 2012000000"
                  className="w-full text-xs rounded-lg border border-violet-200 py-1.5 px-2.5 font-mono font-bold text-gray-900 bg-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  ชื่อผู้ควบคุม (หัวหน้าหน่วยการพยาบาลผู้ป่วยนอก บนแบบฟอร์มจ่าย OT)
                </label>
                <input
                  type="text"
                  value={otControllerName}
                  onChange={(e) => setOtControllerName(e.target.value)}
                  placeholder={DEFAULT_OT_CONTROLLER_NAME}
                  className="w-full text-xs rounded-lg border border-violet-200 py-1.5 px-2.5 font-semibold text-gray-900 bg-white"
                />
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-bold text-violet-950 mb-2">
                อัตราค่าตอบแทน OT ต่อชั่วโมง (บาท/ชั่วโมง • ครอบคลุมทั้งประจำและจ้างรายวัน)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">พยาบาล (HN/RN)</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={otRateNurse}
                    onChange={(e) => setOtRateNurse(Number(e.target.value))}
                    className="w-full text-xs rounded-lg border border-gray-300 py-1.5 px-2.5 font-bold text-blue-900 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">ผู้ช่วยพยาบาล (PN)</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={otRatePn}
                    onChange={(e) => setOtRatePn(Number(e.target.value))}
                    className="w-full text-xs rounded-lg border border-gray-300 py-1.5 px-2.5 font-bold text-teal-900 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">ผู้ช่วยคนไข้ (NA)</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={otRateNa}
                    onChange={(e) => setOtRateNa(Number(e.target.value))}
                    className="w-full text-xs rounded-lg border border-gray-300 py-1.5 px-2.5 font-bold text-emerald-900 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">ผู้ปฏิบัติงานทั่วไป</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={otRateClerk}
                    onChange={(e) => setOtRateClerk(Number(e.target.value))}
                    className="w-full text-xs rounded-lg border border-gray-300 py-1.5 px-2.5 font-bold text-amber-900 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">พนักงานบริการ</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={otRateServiceWorker}
                    onChange={(e) => setOtRateServiceWorker(Number(e.target.value))}
                    className="w-full text-xs rounded-lg border border-gray-300 py-1.5 px-2.5 font-bold text-gray-900 bg-white"
                  />
                </div>
              </div>
            </div>

            <div className="bg-white/90 rounded-lg border border-violet-200/80 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-bold text-gray-800">
                  กำหนด Cost Center เฉพาะห้องตรวจ (บันทึกจำค่าแยกแต่ละแผนกทันที)
                </div>
                {clinicCostCenterSavedMsg && (
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                    {clinicCostCenterSavedMsg}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <div className="sm:col-span-5">
                  <select
                    value={selectedCostCenterClinic}
                    onChange={(e) => {
                      const c = e.target.value;
                      setSelectedCostCenterClinic(c);
                      setClinicCostCenterDraft(clinicCostCenters[c] || '');
                    }}
                    className="w-full text-xs rounded-lg border border-gray-300 py-1.5 px-2.5 bg-white font-medium"
                  >
                    {allClinicsForFilter.map((c) => (
                      <option key={c} value={c}>
                        {c}{clinicCostCenters[c] ? ` (${clinicCostCenters[c]})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-5">
                  <input
                    type="text"
                    value={clinicCostCenterDraft}
                    onChange={(e) => setClinicCostCenterDraft(e.target.value)}
                    placeholder={`ระบุ Cost Center ของ ${selectedCostCenterClinic}`}
                    className="w-full text-xs rounded-lg border border-gray-300 py-1.5 px-2.5 font-mono bg-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedCostCenterClinic) return;
                      const trimmed = clinicCostCenterDraft.trim();
                      const nextClinicCostCenters = { ...clinicCostCenters };
                      if (trimmed) nextClinicCostCenters[selectedCostCenterClinic] = trimmed;
                      else delete nextClinicCostCenters[selectedCostCenterClinic];
                      setClinicCostCenters(nextClinicCostCenters);
                      try {
                        const raw = localStorage.getItem('pcmc_unit_cost_centers');
                        const localMap: Record<string, string> = raw ? JSON.parse(raw) : {};
                        if (trimmed) localMap[selectedCostCenterClinic] = trimmed;
                        else delete localMap[selectedCostCenterClinic];
                        localStorage.setItem('pcmc_unit_cost_centers', JSON.stringify(localMap));
                      } catch {
                        // ignore
                      }
                      onSaveSettings({
                        ...settings,
                        defaultCostCenter: defaultCostCenter.trim() || DEFAULT_OT_COST_CENTER,
                        clinicCostCenters: nextClinicCostCenters,
                        otControllerName: otControllerName.trim() || DEFAULT_OT_CONTROLLER_NAME,
                      });
                      setClinicCostCenterSavedMsg(
                        trimmed
                          ? `จำค่า "${selectedCostCenterClinic}: ${trimmed}" แล้ว ✓`
                          : `ล้างค่าของ "${selectedCostCenterClinic}" แล้ว ✓`
                      );
                      setTimeout(() => setClinicCostCenterSavedMsg(''), 3000);
                    }}
                    className="w-full py-1.5 px-2.5 bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    กำหนด/อัปเดต
                  </button>
                </div>
              </div>
              {Object.keys(clinicCostCenters).length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {Object.entries(clinicCostCenters).map(([cl, cc]) => (
                    <span
                      key={cl}
                      onClick={() => {
                        setSelectedCostCenterClinic(cl);
                        setClinicCostCenterDraft(cc);
                      }}
                      title="คลิกเพื่อเลือกแก้ไข Cost Center ของแผนกนี้"
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-violet-100 text-violet-900 text-[11px] font-medium cursor-pointer hover:bg-violet-200/80"
                    >
                      <span>{cl}: <strong className="font-mono">{cc}</strong></span>
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          const nextClinicCostCenters = { ...clinicCostCenters };
                          delete nextClinicCostCenters[cl];
                          setClinicCostCenters(nextClinicCostCenters);
                          if (selectedCostCenterClinic === cl) {
                            setClinicCostCenterDraft('');
                          }
                          try {
                            const raw = localStorage.getItem('pcmc_unit_cost_centers');
                            const localMap: Record<string, string> = raw ? JSON.parse(raw) : {};
                            delete localMap[cl];
                            localStorage.setItem('pcmc_unit_cost_centers', JSON.stringify(localMap));
                          } catch {
                            // ignore
                          }
                          onSaveSettings({
                            ...settings,
                            defaultCostCenter: defaultCostCenter.trim() || DEFAULT_OT_COST_CENTER,
                            clinicCostCenters: nextClinicCostCenters,
                            otControllerName: otControllerName.trim() || DEFAULT_OT_CONTROLLER_NAME,
                          });
                          setClinicCostCenterSavedMsg(`ลบ Cost Center ของ "${cl}" แล้ว ✓`);
                          setTimeout(() => setClinicCostCenterSavedMsg(''), 3000);
                        }}
                        className="text-violet-600 hover:text-red-600 cursor-pointer"
                        title="ลบ Cost Center เฉพาะห้องนี้"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Admin_Emails (อีเมลผู้มีสิทธิ์ดูแลระบบ คั่นด้วยเครื่องหมายจุลภาค ,)
            </label>
            <input
              type="text"
              value={adminEmailsStr}
              onChange={(e) => setAdminEmailsStr(e.target.value)}
              placeholder="screening.pcmc@gmail.com, admin@pcmc.ac.th"
              className="w-full text-xs rounded-lg border-gray-300 py-2 px-3 border font-mono"
            />
          </div>

          {/* Tier 1: System Admins (4 accounts — full system access) — Collapsible & masked by default */}
          <div className="bg-red-50/50 border border-red-200/80 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowSystemAdminSection((prev) => !prev)}
              className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-red-100/40 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-red-950 flex items-center gap-1.5 flex-wrap">
                  <KeyRound className="w-4 h-4 text-red-600 shrink-0" />
                  <span>แอดมินระบบ (4 ท่าน — เข้าถึงและตั้งค่าได้ทั้งระบบ)</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-800">
                    ซ่อนเพื่อความปลอดภัย
                  </span>
                </div>
                <p className="text-[11px] text-red-800/80 mt-0.5">
                  กดเพื่อเปิดแก้ไขชื่อและรหัส PIN ของแอดมินระบบทั้ง 4 บัญชี (รหัสหลัก + เพิ่มเติม 3 รหัส)
                </p>
              </div>
              {showSystemAdminSection ? (
                <ChevronUp className="w-4 h-4 text-red-700 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-red-700 shrink-0" />
              )}
            </button>

            {showSystemAdminSection && (
              <div className="px-4 pb-4 pt-2 border-t border-red-200/60 space-y-3.5">
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => setShowAdminPinSetting(!showAdminPinSetting)}
                    className="text-xs text-red-700 hover:text-red-900 flex items-center gap-1 font-semibold cursor-pointer shrink-0"
                  >
                    {showAdminPinSetting ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" /> <span>ซ่อนรหัส</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" /> <span>แสดงรหัส</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Primary Admin PIN (Default 4217 = หัวหน้าพยาบาล) */}
                <div className="bg-white rounded-xl border border-red-200 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-red-900">
                      รหัสแอดมินระบบหลัก (1/4)
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-100 text-red-800 font-bold">
                      Primary System Admin
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                        ชื่อเจ้าของรหัสหลัก *
                      </label>
                      <input
                        type="text"
                        value={primaryAdminOwner}
                        onChange={(e) => setPrimaryAdminOwner(e.target.value)}
                        placeholder="หัวหน้าพยาบาล"
                        className="w-full text-xs rounded-lg border border-red-200 py-1.5 px-2.5 font-semibold text-gray-900 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                        รหัส PIN หลัก (ปล่อยว่างเพื่อใช้รหัสเดิม)
                      </label>
                      <input
                        type={showAdminPinSetting ? 'text' : 'password'}
                        value={adminPinSetting}
                        onChange={(e) => {
                          setAdminPinSetting(e.target.value);
                          setAdminPinSaveError('');
                        }}
                        maxLength={10}
                        placeholder="ตั้งรหัส PIN ใหม่..."
                        className="w-full text-xs rounded-lg border border-red-200 py-1.5 px-2.5 font-mono tracking-wider bg-white font-bold text-red-950"
                      />
                    </div>
                  </div>
                </div>

                {/* 3 Additional System Admin PIN Slots */}
                <div className="space-y-2">
                  <div className="text-[11px] font-bold text-red-950">
                    รหัสแอดมินระบบเพิ่มเติม 3 รหัส (2/4 – 4/4)
                  </div>
                  <div className="grid grid-cols-1 gap-2.5">
                    {DEFAULT_ADDITIONAL_ADMIN_SLOTS.map((slot, idx) => {
                      const entry =
                        additionalAdminPins.find((p) => p.id === slot.id) ||
                        additionalAdminPins[idx] || {
                          id: slot.id,
                          ownerName: slot.defaultOwnerName,
                          pin: '',
                        };

                      const updateSlot = (patch: Partial<AdminPinEntry>) => {
                        setAdminPinSaveError('');
                        setAdditionalAdminPins((prev) => {
                          const base =
                            prev.length === DEFAULT_ADDITIONAL_ADMIN_SLOTS.length
                              ? prev
                              : buildDefaultAdditionalAdminPins();
                          return base.map((item, i) =>
                            item.id === slot.id || i === idx ? { ...item, ...patch } : item
                          );
                        });
                      };

                      return (
                        <div
                          key={slot.id}
                          className="bg-white rounded-xl border border-red-200/80 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                        >
                          <div className="sm:col-span-2">
                            <span className="inline-block px-2 py-1 rounded-lg bg-rose-100 text-rose-900 font-bold text-[11px]">
                              ระบบ {idx + 2}/4
                            </span>
                          </div>
                          <div className="sm:col-span-6">
                            <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                              ชื่อ / ตำแหน่งเจ้าของรหัส *
                            </label>
                            <input
                              type="text"
                              value={entry.ownerName}
                              onChange={(e) => updateSlot({ ownerName: e.target.value })}
                              placeholder={slot.defaultOwnerName}
                              className="w-full text-xs rounded-lg border border-gray-300 py-1.5 px-2.5 font-semibold text-gray-900 bg-white"
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                              รหัส PIN (ปล่อยว่าง = ใช้รหัสเดิม)
                            </label>
                            <input
                              type={showAdminPinSetting ? 'text' : 'password'}
                              value={entry.pin}
                              onChange={(e) => updateSlot({ pin: e.target.value })}
                              maxLength={10}
                              placeholder="ตั้งรหัส PIN ใหม่..."
                              className="w-full text-xs rounded-lg border border-gray-300 py-1.5 px-2.5 font-mono tracking-wider bg-white font-bold text-red-950"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Tier 2: Unit / Operations Admins (17 default units, extensible for future departments) */}
          <div className="bg-sky-50/55 border border-sky-200/85 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowUnitAdminSection((prev) => !prev)}
              className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-sky-100/45 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-sky-950 flex items-center gap-1.5 flex-wrap">
                  <Users className="w-4 h-4 text-sky-700 shrink-0" />
                  <span>
                    แอดมินหน่วยงาน ({unitAdminPins.length} บัญชี — แก้ไขเฉพาะเมนู 1–4)
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
                    ตั้งรหัสแล้ว {unitAdminPins.filter((u) => (u.pin || '').trim().length > 0).length}/{unitAdminPins.length}
                  </span>
                </div>
                <p className="text-[11px] text-sky-900/80 mt-0.5">
                  ดูแล/แก้ไขภาระงาน เวร&amp;ลา รายงานผู้ป่วย และ Productivity เท่านั้น (เข้าเมนูตั้งค่านี้ไม่ได้) • เพิ่มบัญชีใหม่ได้เมื่อมีแผนกเพิ่ม
                </p>
              </div>
              {showUnitAdminSection ? (
                <ChevronUp className="w-4 h-4 text-sky-700 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-sky-700 shrink-0" />
              )}
            </button>

            {showUnitAdminSection && (
              <div className="px-4 pb-4 pt-3 border-t border-sky-200/60 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      value={unitAdminSearch}
                      onChange={(e) => setUnitAdminSearch(e.target.value)}
                      placeholder="ค้นหาชื่อหน่วยงาน หรือชื่อผู้ดูแล..."
                      className="w-full text-xs rounded-lg border border-sky-200 bg-white pl-8 pr-2.5 py-1.5"
                    />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowUnitAdminPins((prev) => !prev)}
                      className="text-xs text-sky-800 hover:text-sky-950 inline-flex items-center gap-1 font-semibold px-2.5 py-1.5 rounded-lg bg-white border border-sky-200 cursor-pointer"
                    >
                      {showUnitAdminPins ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" /> <span>ซ่อนรหัส</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" /> <span>แสดงรหัส</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAdminPinSaveError('');
                        setUnitAdminPins((prev) => [
                          ...prev,
                          {
                            id: `unit-custom-${Date.now()}`,
                            ownerName: `แอดมินหน่วยงาน ${prev.length + 1}`,
                            clinic: '',
                            pin: '',
                            role: 'unit',
                          },
                        ]);
                      }}
                      className="text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg shadow-xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>เพิ่มแอดมินหน่วยงาน</span>
                    </button>
                  </div>
                </div>

                <datalist id="unit-admin-clinic-options">
                  {Array.from(
                    new Set([
                      ...inTimeClinics,
                      ...outTimeClinics,
                      PREMIUM_CLINIC_GROUP,
                      REFERRAL_CLINIC_NAME,
                    ])
                  )
                    .filter((c) => c && c !== 'หัวหน้าหน่วย OPD')
                    .map((c) => (
                      <option key={c} value={c} />
                    ))}
                </datalist>

                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {unitAdminPins
                    .map((entry, idx) => ({ entry, idx }))
                    .filter(({ entry }) => {
                      const q = unitAdminSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        (entry.ownerName || '').toLowerCase().includes(q) ||
                        (entry.clinic || '').toLowerCase().includes(q)
                      );
                    })
                    .map(({ entry, idx }) => {
                      const isConfigured = Boolean((entry.pin || '').trim());
                      const updateUnitSlot = (patch: Partial<AdminPinEntry>) => {
                        setAdminPinSaveError('');
                        setUnitAdminPins((prev) =>
                          prev.map((item, i) =>
                            item.id === entry.id && i === idx ? { ...item, ...patch } : item
                          )
                        );
                      };
                      const removeUnitSlot = () => {
                        setAdminPinSaveError('');
                        setUnitAdminPins((prev) => prev.filter((_, i) => i !== idx));
                      };

                      return (
                        <div
                          key={`${entry.id}-${idx}`}
                          className={`bg-white rounded-xl border p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end ${
                            isConfigured ? 'border-sky-300' : 'border-gray-200'
                          }`}
                        >
                          <div className="sm:col-span-1 flex sm:flex-col items-center sm:items-start justify-between gap-1">
                            <span className="inline-block px-2 py-0.5 rounded-md bg-sky-100 text-sky-900 font-bold text-[11px]">
                              #{idx + 1}
                            </span>
                            <span
                              className={`text-[10px] font-semibold ${
                                isConfigured ? 'text-emerald-700' : 'text-gray-400'
                              }`}
                            >
                              {isConfigured ? 'ใช้งานได้' : 'ยังไม่ตั้ง'}
                            </span>
                          </div>
                          <div className="sm:col-span-4">
                            <label className="block text-[10.5px] font-semibold text-gray-600 mb-0.5">
                              ชื่อผู้ดูแล / ตำแหน่ง
                            </label>
                            <input
                              type="text"
                              value={entry.ownerName}
                              onChange={(e) => updateUnitSlot({ ownerName: e.target.value })}
                              placeholder="เช่น พยาบาลประจำห้องตรวจ..."
                              className="w-full text-xs rounded-lg border border-gray-300 py-1.5 px-2.5 font-semibold text-gray-900 bg-white"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[10.5px] font-semibold text-gray-600 mb-0.5">
                              หน่วยงานที่รับผิดชอบ
                            </label>
                            <input
                              type="text"
                              list="unit-admin-clinic-options"
                              value={entry.clinic || ''}
                              onChange={(e) => updateUnitSlot({ clinic: e.target.value })}
                              placeholder="เลือกหรือพิมพ์ชื่อแผนก"
                              className="w-full text-xs rounded-lg border border-gray-300 py-1.5 px-2.5 text-gray-900 bg-white"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[10.5px] font-semibold text-gray-600 mb-0.5">
                              รหัส PIN (เว้นว่าง = ปิดใช้งาน)
                            </label>
                            <input
                              type={showUnitAdminPins ? 'text' : 'password'}
                              value={entry.pin}
                              onChange={(e) => updateUnitSlot({ pin: e.target.value })}
                              maxLength={10}
                              placeholder="กำหนดรหัส PIN..."
                              className="w-full text-xs rounded-lg border border-gray-300 py-1.5 px-2.5 font-mono tracking-wider font-bold text-sky-950 bg-white"
                            />
                          </div>
                          <div className="sm:col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={removeUnitSlot}
                              disabled={unitAdminPins.length <= 1}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-30 cursor-pointer"
                              title="ลบบัญชีแอดมินหน่วยงานนี้"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>

                <div className="text-[11px] text-sky-900/80 bg-white/80 rounded-lg border border-sky-200/70 px-3 py-2">
                  💡 ระบบเริ่มต้นสร้างไว้ครบทั้ง 17 หน่วยงานตามลำดับรายงานผล (ไม่รวมหัวหน้าหน่วย OPD) — สามารถตั้งรหัส PIN ไม่ให้ซ้ำกับบัญชีอื่น แล้วกดปุ่ม <strong>“บันทึกการตั้งค่าสูตรและสิทธิ์”</strong> ด้านล่างเพื่อซิงค์ไปยังทุกเครื่อง
                </div>
              </div>
            )}
          </div>

          {adminPinSaveError && (
            <div className="rounded-xl bg-red-50 border border-red-300 px-3.5 py-2.5 text-xs font-semibold text-red-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{adminPinSaveError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
            {confirmResetAll ? (
              <div className="inline-flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5">
                <span className="text-xs font-semibold text-red-800">ยืนยันล้างข้อมูลทั้งหมด?</span>
                <button
                  type="button"
                  onClick={() => {
                    onResetData();
                    setConfirmResetAll(false);
                  }}
                  className="px-2.5 py-1 text-xs font-bold bg-red-600 hover:bg-red-700 text-white rounded-md cursor-pointer"
                >
                  ยืนยันล้างข้อมูล
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetAll(false)}
                  className="px-2 py-1 text-xs font-semibold text-gray-600 hover:text-gray-900 cursor-pointer"
                >
                  ยกเลิก
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmResetAll(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ล้างข้อมูลทั้งหมดเพื่อเริ่มต้นใช้งานจริง (Reset Data)</span>
              </button>
            )}

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-gray-900 hover:bg-gray-800 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>บันทึกการตั้งค่าสูตรและสิทธิ์</span>
            </button>
          </div>
        </form>
      </div>

      {/* SECTION 5: LINE Group Daily Patient Report Automation (Multi-Schedule + Multi-Group + .JPEG) */}
      <div id="admin-sec-line" data-jump-label="LINE บอทอัตโนมัติ" className="scroll-mt-4 bg-white rounded-2xl shadow-xs border border-emerald-200/90 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                ระบบออโตเมชั่นส่งรายงานผู้ป่วยประจำวันเข้า LINE กลุ่ม (Multi-Round &amp; Auto .JPEG)
              </h3>
              <p className="text-[11px] text-gray-500">
                ตั้งส่งอัตโนมัติได้หลายรอบเวลา (15:55 / 20:00 / 12:30 น.) พร้อมรองรับหลายกลุ่ม LINE และส่งภาพรายงาน (.jpeg) อัตโนมัติ
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lineStatusInfo?.triggerInstalled ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>
                  ทริกเกอร์อัตโนมัติ ({normalizeLineTimeString(lineStatusInfo.time, DEFAULT_LINE_AUTO_TIME)} น.)
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-semibold">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>{lineAutoEnabled ? 'พร้อมทำงานอัตโนมัติตามรอบที่กำหนด' : 'ยังไม่เปิดใช้งานอัตโนมัติ'}</span>
              </span>
            )}
            <button
              type="button"
              onClick={handleRefreshLineStatus}
              disabled={isCheckingLineStatus}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${isCheckingLineStatus ? 'animate-spin' : ''}`} />
              <span>เช็คสถานะ LINE &amp; Trigger</span>
            </button>
          </div>
        </div>

        {/* Live Telemetry Summary Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
            <div className="text-[10px] font-semibold text-slate-500 uppercase">การเชื่อมต่อ Messaging API</div>
            <div className="mt-1 font-bold flex flex-col gap-0.5">
              {serverLineStatus?.hasServerToken && serverLineStatus.tokenVerified !== false ? (
                <span className="text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    พร้อมส่งผ่าน Server (.env)
                    {serverLineStatus.botName ? ` • ${serverLineStatus.botName}` : ''}
                  </span>
                </span>
              ) : serverLineStatus?.hasServerToken && serverLineStatus.tokenVerified === false ? (
                <span className="text-red-700 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Token บนเซิร์ฟเวอร์ไม่ถูกต้อง/หมดอายุ (HTTP 401)</span>
                </span>
              ) : lineStatusInfo?.hasToken && lineStatusInfo.tokenVerified === false ? (
                <span className="text-red-700 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Token บน Apps Script ไม่ถูกต้อง/หมดอายุ (HTTP 401)</span>
                </span>
              ) : lineStatusInfo?.hasToken || settings.lineChannelTokenSet ? (
                <span className="text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {lineStatusInfo?.tokenVerified
                      ? `พร้อมส่งผ่าน Apps Script${lineStatusInfo.botName ? ` • ${lineStatusInfo.botName}` : ''}`
                      : 'บันทึก Token บน Apps Script แล้ว'}
                  </span>
                </span>
              ) : (
                <span className="text-amber-700 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>รอตั้งค่า LINE_CHANNEL_ACCESS_TOKEN</span>
                </span>
              )}
              {(serverLineStatus?.groupVerified || lineStatusInfo?.groupVerified) && (
                <span className="text-[10px] text-emerald-700/90 font-medium">
                  กลุ่มหลัก: {serverLineStatus?.groupName || lineStatusInfo?.groupName || activeLineTargetIds[0]}
                  {activeLineTargetIds.length > 1 ? ` (+อีก ${activeLineTargetIds.length - 1} กลุ่ม)` : ''}
                </span>
              )}
              {(() => {
                const qLimit = serverLineStatus?.quotaLimit ?? lineStatusInfo?.quotaLimit ?? null;
                const qUsed = serverLineStatus?.quotaUsed ?? lineStatusInfo?.quotaUsed ?? null;
                const qRemaining =
                  serverLineStatus?.quotaRemaining ??
                  lineStatusInfo?.quotaRemaining ??
                  (qLimit !== null && qUsed !== null ? Math.max(0, qLimit - qUsed) : null);
                if (qLimit === null || qUsed === null) return null;
                const exhausted = qRemaining === 0;
                return (
                  <span
                    className={`text-[10px] font-semibold ${
                      exhausted
                        ? 'text-red-700'
                        : qRemaining !== null && qRemaining <= 20
                        ? 'text-amber-700'
                        : 'text-slate-600'
                    }`}
                  >
                    โควต้า Push เดือนนี้: ใช้แล้ว {qUsed.toLocaleString()} / {qLimit.toLocaleString()} ข้อความ (เหลือ{' '}
                    {(qRemaining ?? 0).toLocaleString()})
                  </span>
                );
              })()}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
            <div className="text-[10px] font-semibold text-slate-500 uppercase">รอบส่งอัตโนมัติที่เปิดอยู่</div>
            <div className="mt-1 font-bold text-gray-800 font-mono text-[11px]">
              {!lineAutoEnabled ? (
                '- (ปิดอยู่)'
              ) : lineSchedules.some((s) => s.enabled) ? (
                <div className="space-y-0.5">
                  {lineSchedules
                    .filter((s) => s.enabled)
                    .map((s) => (
                      <div key={s.id} className="truncate">
                        • {normalizeLineTimeString(s.time, DEFAULT_LINE_AUTO_TIME)} น. ({s.label})
                      </div>
                    ))}
                </div>
              ) : lineStatusInfo?.nextRunAt ? (
                `${lineStatusInfo.nextRunAt} น.`
              ) : (
                `ทุกวันเวลา ${normalizeLineTimeString(lineAutoTime, DEFAULT_LINE_AUTO_TIME)} น.`
              )}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
            <div className="text-[10px] font-semibold text-slate-500 uppercase">ผลส่งครั้งล่าสุด</div>
            <div className="mt-1 font-semibold text-gray-800 text-[11px] truncate" title={serverLineStatus?.lastStatus || settings.lineLastStatus || lineStatusInfo?.lastStatus || ''}>
              {(serverLineStatus?.lastStatus || lineStatusInfo?.lastStatus || settings.lineLastStatus)
                ? `${serverLineStatus?.lastStatus || lineStatusInfo?.lastStatus || settings.lineLastStatus}`
                : 'ยังไม่เคยส่งรายงานผ่าน LINE'}
            </div>
            {(serverLineStatus?.lastSentAt || lineStatusInfo?.lastSentAt || settings.lineLastSentAt) && (
              <div className="text-[10px] text-slate-500 mt-0.5 font-mono">
                เมื่อ {serverLineStatus?.lastSentAt || lineStatusInfo?.lastSentAt || settings.lineLastSentAt}
              </div>
            )}
          </div>
        </div>

        {/* Monthly Push Quota Exhausted Warning (HTTP 429) */}
        {(() => {
          const qLimit = serverLineStatus?.quotaLimit ?? lineStatusInfo?.quotaLimit ?? null;
          const qUsed = serverLineStatus?.quotaUsed ?? lineStatusInfo?.quotaUsed ?? null;
          const qRemaining =
            serverLineStatus?.quotaRemaining ??
            lineStatusInfo?.quotaRemaining ??
            (qLimit !== null && qUsed !== null ? Math.max(0, qLimit - qUsed) : null);
          const qPaused = serverLineStatus?.quotaPausedMonth || lineStatusInfo?.quotaPausedMonth || '';
          const lastSt = serverLineStatus?.lastStatus || lineStatusInfo?.lastStatus || settings.lineLastStatus || '';
          const isQuotaFull =
            qRemaining === 0 ||
            Boolean(qPaused) ||
            /429|monthly limit|โควต้าส่งข้อความ Push รายเดือน/i.test(lastSt);
          if (!isQuotaFull) return null;
          return (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex flex-col gap-2 text-xs text-red-900">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-1 flex-1">
                  <div className="font-bold">
                    โควต้าส่งข้อความ Push รายเดือนของ LINE OA เต็มแล้ว (HTTP 429)
                    {qLimit !== null && qUsed !== null ? ` — ใช้ครบ ${qUsed}/${qLimit} ข้อความ` : ''}
                  </div>
                  <p className="text-[11px] text-red-800/90 leading-relaxed">
                    LINE OA แพ็กเกจฟรีจำกัด Push ได้สูงสุด {qLimit !== null ? qLimit.toLocaleString() : '200'} ข้อความ/เดือน (สาเหตุหลักที่เต็มเร็วเกิดจากการส่ง &quot;รูป + ข้อความ&quot; = 2 ข้อความ/รอบ และส่งทุกรอบเข้าทุกกลุ่ม)
                    ระบบได้พักการส่งอัตโนมัติในเดือนนี้และจะ<strong>เริ่มส่งใหม่อัตโนมัติวันที่ 1 เดือนถัดไป</strong> • <strong>การพิมพ์ถาม-ตอบกับ @บูบี้ ในกลุ่มยังใช้งานได้ฟรีไม่จำกัด</strong>
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-6">
                <button
                  type="button"
                  onClick={handleApplyFreeTierQuotaPreset}
                  className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
                >
                  ปรับเป็นโหมดประหยัดโควต้า (~{monthlyQuotaEstimate.totalMessages <= 100 ? monthlyQuotaEstimate.totalMessages : 85} ข้อความ/เดือน — ไม่เกินลิมิตฟรี)
                </button>
              </div>
            </div>
          );
        })()}

        {/* Auto-Detected Group ID Banner from Webhook */}
        {(lineStatusInfo?.detectedGroupId || settings.lineDetectedGroupId) &&
          !lineTargetGroups.some(
            (g) => g.id.trim() === (lineStatusInfo?.detectedGroupId || settings.lineDetectedGroupId || '').trim()
          ) && (
            <div className="p-3 rounded-xl bg-cyan-50 border border-cyan-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-cyan-950">
                <MessageSquare className="w-4 h-4 text-cyan-700 shrink-0" />
                <span>
                  ตรวจพบ Group ID ใหม่จาก LINE Webhook:{' '}
                  <strong className="font-mono">
                    {lineStatusInfo?.detectedGroupId || settings.lineDetectedGroupId}
                  </strong>
                  {(lineStatusInfo?.detectedGroupName || settings.lineDetectedGroupName) && (
                    <span className="ml-1 text-cyan-800">
                      ({lineStatusInfo?.detectedGroupName || settings.lineDetectedGroupName})
                    </span>
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const detectedId = (
                    lineStatusInfo?.detectedGroupId ||
                    settings.lineDetectedGroupId ||
                    ''
                  ).trim();
                  const detectedName = (
                    lineStatusInfo?.detectedGroupName ||
                    settings.lineDetectedGroupName ||
                    'กลุ่ม LINE ใหม่'
                  ).trim();
                  if (!detectedId) return;
                  const inferredScope = normalizeLineGroupReportScope(undefined, detectedName);
                  setLineTargetId(detectedId);
                  setLineTargetGroups((prev) => [
                    ...prev,
                    { id: detectedId, name: detectedName, enabled: true, reportScope: inferredScope },
                  ]);
                }}
                className="px-3 py-1 rounded-lg bg-cyan-700 hover:bg-cyan-800 text-white text-[11px] font-bold cursor-pointer"
              >
                + เพิ่มกลุ่มนี้เข้ารายการ
              </button>
            </div>
          )}

        {lineActionFeedback && (
          <div
            className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
              lineActionFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : lineActionFeedback.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}
          >
            {lineActionFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{lineActionFeedback.text}</span>
          </div>
        )}

        {/* Configuration Fields */}
        <div className="space-y-4 bg-emerald-50/35 border border-emerald-200/70 rounded-xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-emerald-100">
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={lineAutoEnabled}
                onChange={(e) => setLineAutoEnabled(e.target.checked)}
                className="w-4 h-4 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
              />
              <span className="text-xs font-bold text-emerald-950">
                เปิดใช้งานส่งรายงานผู้ป่วยประจำวันเข้า LINE กลุ่มอัตโนมัติ
              </span>
            </label>
            <button
              type="button"
              onClick={handleApplyFreeTierQuotaPreset}
              className="px-3 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-50 text-[11px] font-bold cursor-pointer"
            >
              ตั้งค่าประหยัดโควต้าฟรี 3 รอบ (15:55 / 20:00 / 12:30 น.)
            </button>
          </div>

          {/* Multi-Schedule Rounds Editor */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-emerald-700" />
                  <span>รอบเวลาในการส่งรายงานอัตโนมัติ (เวลาไทย Asia/Bangkok)</span>
                </div>
                <p className="text-[10.5px] text-gray-600">
                  กำหนดได้หลายรอบ เช่น ในเวลา จ.–ศ. 15:55 น. • นอกเวลา จ.–ศ. 20:00 น. • นอกเวลา ส.–อา./นักขัตฤกษ์ 12:30 น.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setLineSchedules((prev) => [
                    ...prev,
                    {
                      id: `sch-${Date.now()}`,
                      label: `รอบเพิ่มเติม ${prev.length + 1}`,
                      enabled: true,
                      time: '16:00',
                      dayRule: 'ALL_DAYS',
                      reportDayMode: 'TODAY',
                      shift: 'ในเวลา 08:00-16:00',
                      sendAsImage: lineSendAsImage,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>เพิ่มรอบเวลา</span>
              </button>
            </div>

            <div className="space-y-2">
              {lineSchedules.map((sched, sIdx) => (
                <div
                  key={sched.id}
                  className={`bg-white rounded-xl border p-2.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-center ${
                    sched.enabled ? 'border-emerald-200' : 'border-gray-200 opacity-70'
                  }`}
                >
                  <div className="md:col-span-3 flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={sched.enabled}
                      onChange={(e) =>
                        setLineSchedules((prev) =>
                          prev.map((item, i) =>
                            i === sIdx ? { ...item, enabled: e.target.checked } : item
                          )
                        )
                      }
                      className="w-4 h-4 rounded border-emerald-400 text-emerald-600 cursor-pointer shrink-0"
                    />
                    <input
                      type="text"
                      value={sched.label}
                      onChange={(e) =>
                        setLineSchedules((prev) =>
                          prev.map((item, i) =>
                            i === sIdx ? { ...item, label: e.target.value } : item
                          )
                        )
                      }
                      placeholder="ชื่อรอบเวลา"
                      className="w-full text-xs rounded-lg border border-gray-300 py-1.5 px-2 font-semibold text-gray-900 bg-white"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <input
                      type="time"
                      value={normalizeLineTimeString(sched.time, DEFAULT_LINE_AUTO_TIME)}
                      onChange={(e) => {
                        const val = normalizeLineTimeString(e.target.value, DEFAULT_LINE_AUTO_TIME);
                        setLineSchedules((prev) =>
                          prev.map((item, i) => (i === sIdx ? { ...item, time: val } : item))
                        );
                        if (sIdx === 0) setLineAutoTime(val);
                      }}
                      className="w-full text-xs rounded-lg border border-gray-300 py-1.5 px-2 font-mono font-bold text-emerald-950 bg-white"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <select
                      value={sched.dayRule}
                      onChange={(e) =>
                        setLineSchedules((prev) =>
                          prev.map((item, i) =>
                            i === sIdx
                              ? { ...item, dayRule: e.target.value as LineReportDayRule }
                              : item
                          )
                        )
                      }
                      className="w-full text-[11px] rounded-lg border border-gray-300 py-1.5 px-2 font-semibold text-gray-800 bg-white"
                    >
                      <option value="WORKDAYS_MON_FRI">วันราชการ (จันทร์–ศุกร์)</option>
                      <option value="WEEKENDS_AND_HOLIDAYS">เสาร์–อาทิตย์ / นักขัตฤกษ์</option>
                      <option value="ALL_DAYS">ทุกวัน (ไม่เว้นวันหยุด)</option>
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <select
                      value={sched.shift}
                      onChange={(e) => {
                        const sh = e.target.value as 'ALL' | WorkShift;
                        setLineSchedules((prev) =>
                          prev.map((item, i) => (i === sIdx ? { ...item, shift: sh } : item))
                        );
                        if (sIdx === 0) setLineAutoShift(sh);
                      }}
                      className="w-full text-[11px] rounded-lg border border-gray-300 py-1.5 px-2 font-semibold text-gray-800 bg-white"
                    >
                      {WORKLOAD_SHIFTS.map((sh) => (
                        <option key={sh} value={sh}>
                          {sh}
                        </option>
                      ))}
                      <option value="ALL">ทุกกะรวมกัน</option>
                    </select>
                  </div>

                  <div className="md:col-span-2 flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleTestSendLineNow(sched)}
                      disabled={isTestingLineSend}
                      title={`ส่งทดสอบรอบ "${sched.label}" (${sched.time} น.) ทันที`}
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-[10.5px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3 h-3" />
                      <span>ทดสอบ</span>
                    </button>
                    {lineSchedules.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setLineSchedules((prev) => prev.filter((_, i) => i !== sIdx))
                        }
                        title="ลบรอบเวลานี้"
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Multi-Group Target Manager */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 pt-2 border-t border-emerald-100">
            <div className="md:col-span-7 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-[11px] font-bold text-gray-800">
                  กลุ่ม LINE ปลายทาง &amp; ช่วงเวลาที่ให้ส่งเข้าแต่ละกลุ่ม *
                </label>
                {!lineTargetGroups.some((g) => (g.name || '').includes('เวรตรวจการ')) && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewLineGroupName('พยาบาลเวรตรวจการ');
                      setNewLineGroupScope('AFTER_HOURS_AND_HOLIDAYS');
                    }}
                    className="px-2 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-[10.5px] font-bold cursor-pointer"
                  >
                    + เตรียมเพิ่มกลุ่ม &quot;พยาบาลเวรตรวจการ&quot; (เฉพาะนอกเวลา/วันหยุด)
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                {lineTargetGroups.map((grp, gIdx) => {
                  const scopeVal = normalizeLineGroupReportScope(grp.reportScope, grp.name);
                  return (
                    <div
                      key={`${grp.id}-${gIdx}`}
                      className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 bg-white rounded-lg border border-emerald-200/80 px-2.5 py-1.5"
                    >
                      <input
                        type="checkbox"
                        checked={grp.enabled}
                        onChange={(e) =>
                          setLineTargetGroups((prev) =>
                            prev.map((item, i) =>
                              i === gIdx ? { ...item, enabled: e.target.checked } : item
                            )
                          )
                        }
                        className="w-4 h-4 rounded border-emerald-400 text-emerald-600 cursor-pointer shrink-0"
                      />
                      <input
                        type="text"
                        value={grp.name || ''}
                        onChange={(e) => {
                          const nextName = e.target.value;
                          setLineTargetGroups((prev) =>
                            prev.map((item, i) =>
                              i === gIdx
                                ? {
                                    ...item,
                                    name: nextName,
                                    ...(nextName.includes('เวรตรวจการ') && !item.reportScope
                                      ? { reportScope: 'AFTER_HOURS_AND_HOLIDAYS' }
                                      : {}),
                                  }
                                : item
                            )
                          );
                        }}
                        placeholder="ชื่อเรียกกลุ่ม"
                        className="w-36 sm:w-40 text-[11px] rounded border border-gray-200 px-2 py-1 font-semibold text-gray-900 bg-slate-50/70"
                      />
                      <select
                        value={scopeVal}
                        onChange={(e) => {
                          const nextScope = e.target.value as LineGroupReportScope;
                          setLineTargetGroups((prev) =>
                            prev.map((item, i) =>
                              i === gIdx ? { ...item, reportScope: nextScope } : item
                            )
                          );
                        }}
                        title="เลือกช่วงเวลาที่ให้รายงานอัตโนมัติส่งเข้ากลุ่มนี้"
                        className={`text-[10.5px] rounded border px-1.5 py-1 font-bold shrink-0 ${
                          scopeVal === 'AFTER_HOURS_AND_HOLIDAYS'
                            ? 'border-amber-300 bg-amber-50 text-amber-900'
                            : scopeVal === 'IN_TIME_ONLY'
                            ? 'border-sky-300 bg-sky-50 text-sky-900'
                            : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                        }`}
                      >
                        <option value="ALL_SHIFTS">ทุกรอบเวลา (ในเวลา + นอกเวลา/วันหยุด)</option>
                        <option value="AFTER_HOURS_AND_HOLIDAYS">เฉพาะนอกเวลา (16:00-20:00) &amp; วันหยุด</option>
                        <option value="IN_TIME_ONLY">เฉพาะในเวลา จ.–ศ. (08:00-16:00)</option>
                      </select>
                      <input
                        type="text"
                        value={grp.id}
                        onChange={(e) => {
                          const val = e.target.value;
                          setLineTargetGroups((prev) =>
                            prev.map((item, i) => (i === gIdx ? { ...item, id: val } : item))
                          );
                          if (gIdx === 0) setLineTargetId(val);
                        }}
                        placeholder="Group ID (C...)"
                        className="flex-1 min-w-[120px] text-[11px] rounded border border-gray-200 px-2 py-1 font-mono text-gray-800 bg-white"
                      />
                      {lineTargetGroups.length > 1 && grp.id !== DEFAULT_LINE_GROUP_ID && (
                        <button
                          type="button"
                          onClick={() =>
                            setLineTargetGroups((prev) => prev.filter((_, i) => i !== gIdx))
                          }
                          title="นำกลุ่มนี้ออก"
                          className="text-red-500 hover:text-red-700 p-1 cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <input
                  type="text"
                  value={newLineGroupName}
                  onChange={(e) => {
                    const nm = e.target.value;
                    setNewLineGroupName(nm);
                    if (nm.includes('เวรตรวจการ')) {
                      setNewLineGroupScope('AFTER_HOURS_AND_HOLIDAYS');
                    }
                  }}
                  placeholder="ชื่อกลุ่มใหม่ (เช่น พยาบาลเวรตรวจการ)"
                  className="w-40 sm:w-44 text-xs rounded-lg border border-gray-300 py-1.5 px-2.5 bg-white"
                />
                <select
                  value={newLineGroupScope}
                  onChange={(e) => setNewLineGroupScope(e.target.value as LineGroupReportScope)}
                  className="text-[11px] rounded-lg border border-gray-300 py-1.5 px-2 bg-white font-semibold text-gray-800"
                >
                  <option value="ALL_SHIFTS">ส่งทุกรอบเวลา</option>
                  <option value="AFTER_HOURS_AND_HOLIDAYS">เฉพาะนอกเวลา &amp; วันหยุด</option>
                  <option value="IN_TIME_ONLY">เฉพาะในเวลา จ.–ศ.</option>
                </select>
                <input
                  type="text"
                  value={newLineGroupId}
                  onChange={(e) => setNewLineGroupId(e.target.value)}
                  placeholder="ใส่ Group ID (ขึ้นต้น C...)"
                  className="flex-1 min-w-[150px] text-xs rounded-lg border border-gray-300 py-1.5 px-2.5 font-mono bg-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    const gid = newLineGroupId.trim();
                    if (!gid) return;
                    if (lineTargetGroups.some((g) => g.id.trim() === gid)) {
                      setLineActionFeedback({
                        type: 'info',
                        text: `Group ID "${gid}" มีอยู่ในรายการแล้ว`,
                      });
                      return;
                    }
                    const nm = newLineGroupName.trim() || `กลุ่มที่ ${lineTargetGroups.length + 1}`;
                    setLineTargetGroups((prev) => [
                      ...prev,
                      {
                        id: gid,
                        name: nm,
                        enabled: true,
                        reportScope: normalizeLineGroupReportScope(newLineGroupScope, nm),
                      },
                    ]);
                    setNewLineGroupId('');
                    setNewLineGroupName('');
                    setNewLineGroupScope('ALL_SHIFTS');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>เพิ่มกลุ่ม</span>
                </button>
              </div>
              <span className="block text-[10px] text-gray-500">
                กลุ่มหลัก: <code className="bg-slate-100 px-1 rounded font-mono">{DEFAULT_LINE_GROUP_ID}</code> (หัวหน้าห้องตรวจ OPD • แนะนำเชิญบอท &quot;บูบี้&quot; เข้ากลุ่มใหม่ แล้วพิมพ์คำสั่ง <code className="bg-slate-100 px-1 rounded font-mono">@บูบี้ /id</code> เพื่อให้ Webhook แจ้ง Group ID ขึ้นมาให้อัตโนมัติ)
              </span>

              {/* Monthly LINE Push Quota Estimator */}
              <div
                className={`mt-2 rounded-xl border p-3 text-xs space-y-1.5 ${
                  monthlyQuotaEstimate.totalMessages <= 160
                    ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                    : monthlyQuotaEstimate.totalMessages <= 200
                    ? 'bg-amber-50/80 border-amber-200 text-amber-950'
                    : 'bg-red-50/80 border-red-200 text-red-950'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">
                    ประมาณการโควต้า Push ต่อเดือน ({monthlyQuotaEstimate.totalDaysInMonth} วัน: ราชการ {monthlyQuotaEstimate.workdaysCount} วัน / วันหยุด {monthlyQuotaEstimate.weekendHolidayCount} วัน)
                  </span>
                  <span className="font-mono font-bold text-sm">
                    ~{monthlyQuotaEstimate.totalMessages} / 200 ข้อความ/เดือน
                  </span>
                </div>
                <div className="text-[10.5px] opacity-90 space-y-0.5">
                  {monthlyQuotaEstimate.breakdown.map((b) => (
                    <div key={b.scheduleId} className="flex items-center justify-between gap-2">
                      <span className="truncate">
                        • {b.label}: {b.runsPerMonth} วัน × {b.matchedGroupCount} กลุ่ม × {b.bubblesPerSend} ข้อความ
                      </span>
                      <span className="font-mono font-semibold shrink-0">{b.messagesPerMonth} ข้อความ</span>
                    </div>
                  ))}
                </div>
                <div className="text-[10.5px] font-semibold pt-1 border-t border-black/10">
                  {monthlyQuotaEstimate.totalMessages <= 200
                    ? `✓ อยู่ในลิมิตแพ็กเกจฟรี 200 ข้อความ/เดือน (เหลือสำรองอีกประมาณ ${Math.max(0, 200 - monthlyQuotaEstimate.totalMessages)} ข้อความสำหรับทดสอบส่ง) • การแชตถาม @บูบี้ ในกลุ่มไม่เสียโควต้า`
                    : `⚠️ เกินลิมิตแพ็กเกจฟรี 200 ข้อความ/เดือน — แนะนำเลือก "ส่งเฉพาะรูปภาพ (.JPEG)" (1 ข้อความ/รอบ) และตั้งกลุ่มเวรตรวจการเป็น "เฉพาะนอกเวลา & วันหยุด"`}
                </div>
              </div>
            </div>

            <div className="md:col-span-5 space-y-2.5">
              <div>
                <label className="block text-[11px] font-bold text-gray-800 mb-1.5">
                  เลือกรูปแบบการส่งรายงานเข้า LINE *
                </label>
                <div className="space-y-1.5">
                  {[
                    {
                      value: 'IMAGE_ONLY' as LineSendFormat,
                      title: 'ส่งเฉพาะรูปภาพ .JPEG (แนะนำ — ประหยัดโควต้า 50%)',
                      desc: 'ใช้ 1 ข้อความ/รอบ (รวมตารางสรุปและแจ้งเตือนแผนกที่ยังไม่รายงานไว้ในภาพเดียว) ส่งได้ทั้งเดือนไม่เกินลิมิตฟรี 200 ข้อความ',
                    },
                    {
                      value: 'TEXT_ONLY' as LineSendFormat,
                      title: 'ส่งเฉพาะข้อความ (Text เท่านั้น — 1 ข้อความ/รอบ)',
                      desc: 'ใช้ 1 ข้อความ/รอบ ส่งเฉพาะข้อความสรุปยอดผู้ป่วยและกำลังคน (ไม่สร้างและไม่ส่งรูปภาพ)',
                    },
                    {
                      value: 'BOTH' as LineSendFormat,
                      title: 'ส่งทั้งรูปภาพ .JPEG + ข้อความ (ใช้โควต้า 2 เท่า)',
                      desc: 'ใช้ 2 ข้อความ/รอบ — หากส่งเข้า 2 กลุ่มตลอดทั้งเดือนจะกินโควต้าเกือบ 180-250+ ข้อความและอาจเต็มก่อนสิ้นเดือน',
                    },
                  ].map((opt) => {
                    const active = lineSendFormat === opt.value;
                    return (
                      <label
                        key={opt.value}
                        className={`flex items-start gap-2.5 rounded-lg border px-2.5 py-2 cursor-pointer select-none transition-colors ${
                          active
                            ? 'border-emerald-500 bg-emerald-50/70'
                            : 'border-gray-200 bg-white hover:border-emerald-200'
                        }`}
                      >
                        <input
                          type="radio"
                          name="adminLineSendFormat"
                          value={opt.value}
                          checked={active}
                          onChange={() => setLineSendFormat(opt.value)}
                          className="w-4 h-4 mt-0.5 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                        />
                        <div className="text-xs leading-snug">
                          <div className={`font-bold flex items-center gap-1 ${active ? 'text-emerald-950' : 'text-gray-800'}`}>
                            {opt.value !== 'TEXT_ONLY' ? (
                              <ImageDown className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            ) : (
                              <MessageSquare className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                            )}
                            <span>{opt.title}</span>
                          </div>
                          <p className="text-[10.5px] text-gray-600 mt-0.5">{opt.desc}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">
                  LINE Messaging API Token Security
                </label>
                <div className="rounded-lg border border-emerald-200 bg-white px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold text-emerald-900 truncate">
                      {serverLineStatus?.hasServerToken && serverLineStatus.tokenVerified !== false
                        ? 'จัดการ Token ปลอดภัยผ่านเซิร์ฟเวอร์ (.env) แล้ว'
                        : serverLineStatus?.hasServerToken && serverLineStatus.tokenVerified === false
                        ? 'Token บนเซิร์ฟเวอร์ถูกปฏิเสธ (401) — กรุณาอัปเดตใหม่'
                        : lineStatusInfo?.hasToken || settings.lineChannelTokenSet
                        ? 'จัดเก็บ Token บน Apps ScriptProperties แล้ว'
                        : 'ตั้งค่า LINE_CHANNEL_ACCESS_TOKEN ในไฟล์ .env'}
                    </span>
                  </div>
                  {lineStatusInfo?.hasToken && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                      GAS Synced
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Booby Executive Secretary Persona & Group-Mention Settings */}
          <div className="pt-3 border-t border-emerald-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
                <span>ตั้งค่าบุคลิกและกฎห้องแชต &quot;บูบี้ ผู้ช่วย AI&quot; (Executive Secretary Mode)</span>
              </div>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-800">
                1-on-1 ตอบทันที • กลุ่มรักษาความลับ
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start bg-white rounded-xl border border-emerald-200/80 p-3">
              <div className="md:col-span-4">
                <label className="block text-[11px] font-bold text-gray-700 mb-1">
                  ชื่อเรียกเจ้านาย / เจ้าของระบบ *
                </label>
                <input
                  type="text"
                  value={boobyOwnerName}
                  onChange={(e) => setBoobyOwnerName(e.target.value)}
                  placeholder="เช่น คุณทรงยศ"
                  className="w-full text-xs rounded-lg border border-gray-300 py-1.5 px-2.5 font-semibold text-gray-900 bg-white"
                />
                <span className="block text-[10px] text-gray-500 mt-0.5">
                  บูบี้จะใช้เรียกแทนเจ้านายอย่างสุภาพ (เช่น &quot;คุณทรงยศ&quot;)
                </span>
              </div>

              <div className="md:col-span-4">
                <label className="block text-[11px] font-bold text-gray-700 mb-1">
                  LINE User ID เจ้านาย (ไม่บังคับ)
                </label>
                <input
                  type="text"
                  value={boobyOwnerUserId}
                  onChange={(e) => setBoobyOwnerUserId(e.target.value)}
                  placeholder="ขึ้นต้นด้วย U... (พิมพ์ /id ในแชตส่วนตัวเพื่อดู)"
                  className="w-full text-xs rounded-lg border border-gray-300 py-1.5 px-2.5 font-mono text-gray-800 bg-white"
                />
                <span className="block text-[10px] text-gray-500 mt-0.5">
                  ใช้ยืนยันสิทธิ์เข้าถึงบันทึกส่วนตัว 1-on-1 และเรียกชื่อถูกต้อง
                </span>
              </div>

              <div className="md:col-span-4 flex flex-col justify-center pt-1">
                <label className="inline-flex items-start gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={boobyGroupMentionOnly}
                    onChange={(e) => setBoobyGroupMentionOnly(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                  />
                  <span className="text-[11px] font-bold text-gray-800 leading-snug">
                    ใน LINE กลุ่ม ตอบเฉพาะเมื่อมีการเรียกใช้ (&quot;@บูบี้&quot; หรือ &quot;บูบี้&quot;) เท่านั้น
                  </span>
                </label>
                <span className="block text-[10px] text-gray-500 pl-6 mt-0.5">
                  ป้องกันบอทแทรกระหว่างการสนทนาหรือการกด Reply ของทีม และไม่นำข้อมูลส่วนตัวมาแสดงในกลุ่ม
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Collapsible Preview & Setup Guide */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowLinePreview((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              {showLinePreview ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>ดูตัวอย่างข้อความรายงาน ({formatThaiShortDate(resolvedLinePreviewDate)})</span>
            </button>
            <button
              type="button"
              onClick={() => setShowLineSetupGuide((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
            >
              {showLineSetupGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>คู่มือเชื่อมต่อ LINE + Apps Script (3 ขั้นตอน)</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleTestSendLineNow()}
              disabled={isTestingLineSend}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              {isTestingLineSend ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>
                {isTestingLineSend
                  ? 'กำลังส่ง...'
                  : lineSendFormat === 'IMAGE_ONLY'
                  ? 'ทดสอบส่งเข้า LINE ทันที (เฉพาะภาพ .JPEG)'
                  : lineSendFormat === 'TEXT_ONLY'
                  ? 'ทดสอบส่งเข้า LINE ทันที (เฉพาะข้อความ)'
                  : 'ทดสอบส่งเข้า LINE ทันที (ภาพ .JPEG + ข้อความ)'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleSaveLineAutomation}
              disabled={isSavingLineAuto}
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              {isSavingLineAuto ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>
                {isSavingLineAuto
                  ? 'กำลังบันทึกและตั้ง Trigger...'
                  : `บันทึกและตั้งเวลาอัตโนมัติ (${
                      lineSchedules
                        .filter((s) => s.enabled)
                        .map((s) => `${normalizeLineTimeString(s.time, DEFAULT_LINE_AUTO_TIME)}`)
                        .join(', ') || normalizeLineTimeString(lineAutoTime, DEFAULT_LINE_AUTO_TIME)
                    } น.)`}
              </span>
            </button>
          </div>
        </div>

        {showLinePreview && (
          <div className="bg-slate-900 text-slate-100 rounded-xl p-4 text-xs font-mono whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto border border-slate-700">
            {linePreviewMessage}
          </div>
        )}

        {showLineSetupGuide && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-700 space-y-3">
            <div className="font-bold text-slate-900">
              วิธีเชื่อมต่อ LINE Multi-Round + Auto .JPEG + บอท &quot;บูบี้&quot; ตอบคำถามลา/OT อัตโนมัติ
            </div>
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 text-[11px] leading-relaxed space-y-1">
              <div className="font-bold">
                1) การส่งรายงานประจำวันเข้ากลุ่ม (Push API): ไม่ต้องใช้ Webhook URL
              </div>
              <div>
                ระบบส่งรายงานอัตโนมัติ (15:55 / 20:00 / 12:30 น.) ใช้ <span className="font-semibold">Push API (ส่งออกทางเดียว)</span>{' '}
                ส่งเข้ากลุ่ม <code className="bg-white border px-1 rounded font-mono">{DEFAULT_LINE_GROUP_ID}</code> และกลุ่มอื่นได้ทันทีแม้ปิดสวิตช์ Use webhook
              </div>
            </div>

            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-[11px] leading-relaxed space-y-2">
              <div className="font-bold">
                2) ถ้าต้องการให้บอท &quot;บูบี้ ผู้ช่วย AI&quot; ตอบคำถามในกลุ่ม (&quot;ใครลาวันนี้&quot;, &quot;พรุ่งนี้ใครลา&quot;, &quot;ใครอยู่ OT&quot;) และกด Verify ผ่าน 200 OK:
              </div>
              <p className="text-amber-900">
                สาเหตุที่กด Verify แล้วขึ้น <b>404 Not Found</b> (Shared App URL ยังไม่ได้ Deploy), <b>302 Found</b> (Apps Script หรือ Dev URL ติดหน้า Redirect/Login), หรือ <b>405</b> (GitHub Pages เป็นเว็บสถิต): LINE กำหนดว่า Webhook URL ต้องตอบ <b>HTTP 200 OK โดยตรงทันที</b> วิธีที่เสถียรและฟรีตลอดชีพคือสร้าง <b>Cloudflare Worker (ฟรี)</b> วางขั้นกลางเพื่อตอบ 200 OK แล้วส่งต่อเข้า Google Apps Script (<code>Code.gs</code>)
              </p>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-950">โค้ด Cloudflare Worker (สร้าง 1 ครั้ง ฟรี 0 บาท):</span>
                  <button
                    type="button"
                    onClick={() => {
                      const gasEndpoint = (customGasUrl || settings.gasUrl || 'วาง_WEB_APP_URL_ของคุณที่นี่').trim();
                      const workerCode = `export default {\n  async fetch(request, env, ctx) {\n    if (request.method === 'GET') return new Response('OK', { status: 200 });\n    const bodyText = await request.text();\n    const GAS_URL = ${JSON.stringify(gasEndpoint)};\n    if (GAS_URL.startsWith('https://')) {\n      ctx.waitUntil(fetch(GAS_URL, {\n        method: 'POST',\n        headers: { 'Content-Type': 'text/plain;charset=utf-8' },\n        body: bodyText,\n      }).catch(() => {}));\n    }\n    return new Response(JSON.stringify({ status: 'ok' }), {\n      status: 200,\n      headers: { 'Content-Type': 'application/json' },\n    });\n  },\n};`;
                      navigator.clipboard.writeText(workerCode);
                      setLineActionFeedback({ type: 'success', text: 'คัดลอกโค้ด Cloudflare Worker แล้ว! นำไปวางใน Cloudflare Workers แล้วเอา URL .workers.dev ไป Verify ใน LINE' });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-700 hover:bg-amber-800 text-white text-[10.5px] font-bold cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>คัดลอกโค้ด Cloudflare Worker</span>
                  </button>
                </div>
                <pre className="bg-slate-900 text-emerald-300 rounded-lg p-2.5 text-[10px] font-mono overflow-x-auto leading-normal">{`export default {
  async fetch(request, env, ctx) {
    if (request.method === 'GET') return new Response('OK', { status: 200 });
    const bodyText = await request.text();
    const GAS_URL = ${JSON.stringify((customGasUrl || settings.gasUrl || 'วาง_WEB_APP_URL_ของคุณที่นี่').trim())};
    if (GAS_URL.startsWith('https://')) {
      ctx.waitUntil(fetch(GAS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: bodyText,
      }).catch(() => {}));
    }
    return new Response(JSON.stringify({ status: 'ok' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  },
};`}</pre>
              </div>
              <ol className="list-decimal list-inside space-y-1 text-[10.5px] text-amber-950">
                <li>อัปเดตโค้ด <code className="bg-white border px-1 rounded font-mono">Code.gs</code> ล่าสุดใน Google Sheets → กด <b>Deploy → New version</b> (ตั้งค่า <i>Who has access: Anyone</i>)</li>
                <li>สมัครฟรีที่ <span className="font-mono">workers.cloudflare.com</span> → กด Create Worker → วางโค้ดด้านบนแล้วกด <b>Deploy</b></li>
                <li>นำ URL ที่ได้ (เช่น <code className="bg-white border px-1 rounded font-mono">https://opd-line-bot.xxx.workers.dev</code>) ไปวางช่อง <b>Webhook URL</b> ใน LINE Developers Console แล้วกด <b>Verify</b> (จะผ่าน 200 OK ทันที!) และเปิด <b>Use webhook</b></li>
              </ol>
            </div>
          </div>
        )}
      </div>

      {/* Edit Staff Modal (Name, Position, Clinic, Status, Start Date & End Date) */}
      {editingStaff && onUpdateStaff && (
        <div data-modal-dialog="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-gray-200 p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-gray-900">
                  แก้ไขข้อมูลบุคลากร &amp; วันที่เริ่ม/สิ้นสุดปฏิบัติงาน
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingStaff(null);
                  setEditingOriginalStaffId(null);
                  setEditModalError('');
                }}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editModalError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{editModalError}</span>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    รหัสบุคลากร (Staff_ID)
                  </label>
                  <input
                    type="text"
                    placeholder="เช่น 20708302"
                    value={
                      editingStaff.employeeCode ??
                      (!isLegacyGeneratedStaffId(editingStaff.staffId) ? editingStaff.staffId : '')
                    }
                    onChange={(e) => {
                      setEditModalError('');
                      setEditingStaff({ ...editingStaff, employeeCode: e.target.value });
                    }}
                    className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs font-mono font-semibold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-gray-700 mb-1">ชื่อ - นามสกุล</label>
                  <input
                    type="text"
                    value={editingStaff.name}
                    onChange={(e) => setEditingStaff({ ...editingStaff, name: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">สถานะ</label>
                  <select
                    value={editingStaff.status}
                    onChange={(e) => {
                      const nextStatus = e.target.value as StaffStatus;
                      setEditingStaff({
                        ...editingStaff,
                        status: nextStatus,
                        endDate:
                          nextStatus === 'Active'
                            ? undefined
                            : editingStaff.endDate || todayStr,
                      });
                    }}
                    className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white font-semibold"
                  >
                    <option value="Active">Active (กำลังปฏิบัติงาน)</option>
                    <option value="Resigned">Resigned (ลาออก/ย้าย)</option>
                    <option value="Retired">Retired (เกษียณอายุ)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">ตำแหน่งวิชาชีพ</label>
                  <select
                    value={editingStaff.position}
                    onChange={(e) => setEditingStaff({ ...editingStaff, position: e.target.value as StaffPosition })}
                    className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                  >
                    {ALL_POSITIONS.map(p => (
                      <option key={p} value={p}>{POSITION_LABELS[p]}</option>
                    ))}
                  </select>
                  {isDailyWagePosition(editingStaff.position) && (
                    <p className="text-[10px] text-sky-700 font-medium mt-1">
                      ตำแหน่งจ้างรายวัน: นับรวมในภาระงานประจำวันตามกลุ่มตำแหน่งหลัก โดยยังคงชื่อตำแหน่งจ้างรายวันไว้สำหรับทะเบียน วันลา และ OT/Unit Cost
                    </p>
                  )}
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">ห้องตรวจสังกัด</label>
                  <select
                    value={editingStaff.homeClinic}
                    onChange={(e) => setEditingStaff({ ...editingStaff, homeClinic: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                  >
                    {allClinicsForFilter.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <p className="text-[10px] text-indigo-700 font-medium mt-1">
                    หากเป็นการย้ายหน่วยงาน แนะนำใช้ปุ่ม <strong>&ldquo;ย้ายหน่วยงาน&rdquo;</strong> ในตารางเพื่อบันทึกประวัติ Unit Cost และปีงบประมาณ
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/40">
                  <label className="block font-semibold text-emerald-800 mb-1.5">
                    วันเริ่มปฏิบัติงาน (วันแรก • พ.ศ.)
                  </label>
                  <ThaiDateInput
                    allowClear
                    value={editingStaff.startDate || ''}
                    onChange={(val) =>
                      setEditingStaff({
                        ...editingStaff,
                        startDate: val || undefined,
                      })
                    }
                  />
                </div>

                <div className="p-2.5 rounded-xl border border-amber-200 bg-amber-50/40">
                  <label className="block font-semibold text-amber-800 mb-1.5">
                    วันลาออก / เกษียณ (พ.ศ.)
                  </label>
                  <ThaiDateInput
                    allowClear
                    value={editingStaff.endDate || ''}
                    onChange={(val) =>
                      setEditingStaff({
                        ...editingStaff,
                        endDate: val || undefined,
                      })
                    }
                  />
                </div>
              </div>

              <p className="text-[11px] text-gray-500 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                ระบบ <strong>สรุป 12 เดือนปีงบประมาณ</strong> จะคำนวณวันทำงานตามช่วงระหว่างวันเริ่มปฏิบัติงานถึงวันลาออก/เกษียณ (หากยังไม่ระบุวันเริ่มงาน จะนับตั้งแต่วันแรกของปีงบประมาณ)
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t pt-3">
              <button
                type="button"
                onClick={() => {
                  setEditingStaff(null);
                  setEditingOriginalStaffId(null);
                  setEditModalError('');
                }}
                className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={() => {
                  const cleanName = editingStaff.name.trim();
                  if (!cleanName) {
                    setEditModalError('กรุณาระบุชื่อ - นามสกุล');
                    return;
                  }
                  const rawCode = (editingStaff.employeeCode ?? '').trim();
                  if (rawCode && !isValidEmployeeCodeValue(rawCode)) {
                    setEditModalError('รหัสบุคลากรไม่ถูกต้อง (กรุณาระบุเลขรหัสบุคลากรจริง เช่น 20708302)');
                    return;
                  }
                  const originalId = editingOriginalStaffId || editingStaff.staffId;
                  if (rawCode) {
                    const dup = staffList.find(
                      (s) =>
                        s.staffId !== originalId &&
                        (s.staffId === rawCode || getStaffEmployeeCode(s) === rawCode)
                    );
                    if (dup) {
                      setEditModalError(`รหัสบุคลากร "${rawCode}" ซ้ำกับ ${dup.name} ในระบบ`);
                      return;
                    }
                  }
                  onUpdateStaff(
                    {
                      ...editingStaff,
                      staffId: rawCode || editingStaff.staffId,
                      employeeCode: rawCode || undefined,
                      name: cleanName,
                    },
                    originalId
                  );
                  setEditingStaff(null);
                  setEditingOriginalStaffId(null);
                  setEditModalError('');
                }}
                className="px-5 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>บันทึกข้อมูลบุคลากร</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transfer Staff Modal (Two Groups: Internal OPD vs External IPD/ER) */}
      {transferringStaff && onUpdateStaff && (
        <div
          data-modal-dialog="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
        >
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-indigo-200 overflow-hidden">
            <div className="px-5 py-4 bg-indigo-900 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <ArrowRightLeft className="w-5 h-5 text-indigo-300 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">
                    บันทึกการย้ายหน่วยงานเจ้าหน้าที่
                  </h3>
                  <p className="text-[11px] text-indigo-200 truncate">
                    {transferringStaff.name} ({formatPositionLabel(transferringStaff.position)}) • สังกัดปัจจุบัน: {transferringStaff.homeClinic}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSavingTransfer}
                onClick={() => {
                  setTransferringStaff(null);
                  setTransferModalError('');
                }}
                className="text-indigo-200 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {transferModalError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{transferModalError}</span>
                </div>
              )}

              {/* Two Transfer Group Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setTransferType('INTERNAL_OPD');
                    setTransferModalError('');
                  }}
                  className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                    transferType === 'INTERNAL_OPD'
                      ? 'border-indigo-600 bg-indigo-50/80 shadow-xs'
                      : 'border-gray-200 bg-white hover:border-indigo-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-indigo-950">
                    <ArrowRightLeft className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>1. ย้ายข้ามแผนกใน OPD</span>
                  </div>
                  <p className="text-[10px] text-gray-600 mt-1 leading-relaxed">
                    เช่น {transferringStaff.homeClinic} → {PREMIUM_CLINIC_GROUP} (มีผลโดยตรงกับ Unit Cost ปีงบประมาณเดียวกัน)
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTransferType('EXTERNAL_UNIT');
                    setTransferModalError('');
                  }}
                  className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                    transferType === 'EXTERNAL_UNIT'
                      ? 'border-amber-500 bg-amber-50/80 shadow-xs'
                      : 'border-gray-200 bg-white hover:border-amber-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-amber-950">
                    <LogOut className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>2. ย้ายออกนอก OPD (IPD / ER)</span>
                  </div>
                  <p className="text-[10px] text-gray-600 mt-1 leading-relaxed">
                    ย้ายจากหน่วย OPD ไปอยู่ IPD หน่วยอื่น ๆ หรือ ER (เปลี่ยนสถานะเป็นย้ายออกและบันทึกวันสิ้นสุดใน OPD)
                  </p>
                </button>
              </div>

              {/* Destination Input */}
              {transferType === 'INTERNAL_OPD' ? (
                <div className="space-y-1.5">
                  <label className="block font-bold text-gray-800">
                    แผนกตรวจ OPD ปลายทาง <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={transferToClinic}
                    onChange={(e) => {
                      setTransferToClinic(e.target.value);
                      setTransferModalError('');
                    }}
                    className="w-full px-3 py-2 border border-indigo-300 rounded-xl bg-white text-xs font-semibold text-gray-900"
                  >
                    <option value="">— เลือกแผนกปลายทาง —</option>
                    {allClinicsForFilter
                      .filter((c) => c !== transferringStaff.homeClinic)
                      .map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block font-bold text-gray-800">
                    หน่วยงานปลายทาง (IPD อื่น ๆ / ER) <span className="text-red-500">*</span>
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {EXTERNAL_TRANSFER_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setTransferExternalUnit(preset);
                          setTransferModalError('');
                        }}
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer transition-colors ${
                          transferExternalUnit === preset
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-white text-gray-700 border-gray-300 hover:border-amber-400'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    placeholder="หรือพิมพ์ชื่อหน่วยงานปลายทาง เช่น IPD พิเศษ 9, ศูนย์หัวใจ ฯลฯ"
                    value={transferExternalUnit}
                    onChange={(e) => {
                      setTransferExternalUnit(e.target.value);
                      setTransferModalError('');
                    }}
                    className="w-full px-3 py-2 border border-amber-300 rounded-xl bg-white text-xs font-semibold text-gray-900"
                  />
                </div>
              )}

              {/* Effective Date + Fiscal Year Indicator */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-800 mb-1">
                    วันที่มีผลการย้าย (พ.ศ.) <span className="text-red-500">*</span>
                  </label>
                  <ThaiDateInput
                    value={transferEffectiveDate}
                    onChange={(val) => setTransferEffectiveDate(val)}
                  />
                </div>
                <div className="flex flex-col justify-end">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px]">
                    <span className="text-slate-500 block">ปีงบประมาณที่มีผล</span>
                    <span className="font-extrabold text-slate-900">
                      ปีงบประมาณ พ.ศ. {getThaiFiscalYearFromIso(transferEffectiveDate)}
                    </span>
                    <span className="text-[10px] text-slate-500 block">
                      (ต.ค. {getThaiFiscalYearFromIso(transferEffectiveDate) - 1} – ก.ย.{' '}
                      {getThaiFiscalYearFromIso(transferEffectiveDate)})
                    </span>
                  </div>
                </div>
              </div>

              {/* Optional Reason / Note */}
              <div>
                <label className="block font-bold text-gray-800 mb-1">
                  หมายเหตุ / เลขที่คำสั่งย้าย (ถ้ามี)
                </label>
                <input
                  type="text"
                  placeholder="เช่น คำสั่งหมุนเวียนอัตรากำลัง / แจ้งย้ายจากหัวหน้างาน"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl bg-white text-xs"
                />
              </div>

              {/* Unit Cost Impact Notice */}
              {transferType === 'INTERNAL_OPD' ? (
                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-[11px] text-indigo-950 leading-relaxed flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>ผลกระทบต่อ Unit Cost:</strong> การย้ายจาก{' '}
                    <strong>{transferringStaff.homeClinic}</strong> ไป{' '}
                    <strong>{transferToClinic || 'แผนกปลายทาง'}</strong> มีผลโดยตรงกับการบันทึกและสรุป{' '}
                    <strong>Unit Cost ในปีงบประมาณ {getThaiFiscalYearFromIso(transferEffectiveDate)}</strong>{' '}
                    ระบบจะคงสถานะ <strong>Active</strong> อัปเดตสังกัดหลักใหม่ และเก็บประวัติสังกัดเดิมไว้เพื่ออ้างอิงย้อนหลัง
                  </span>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 leading-relaxed flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>ผลกระทบต่อทะเบียน OPD และ Unit Cost:</strong> ระบบจะเปลี่ยนสถานะเป็น{' '}
                    <strong>Resigned (ลาออก/ย้าย)</strong> โดยระบุวันสิ้นสุดใน OPD เป็นวันที่{' '}
                    <strong>{formatThaiShortDate(transferEffectiveDate)}</strong> และบันทึกปลายทาง{' '}
                    <strong>{transferExternalUnit || 'หน่วยงานภายนอก'}</strong> ไว้ในประวัติปีงบประมาณ{' '}
                    <strong>{getThaiFiscalYearFromIso(transferEffectiveDate)}</strong>
                  </span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 border-t pt-3">
                <button
                  type="button"
                  disabled={isSavingTransfer}
                  onClick={() => {
                    setTransferringStaff(null);
                    setTransferModalError('');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={isSavingTransfer}
                  onClick={handleConfirmTransferStaff}
                  className={`px-5 py-2 text-xs font-bold text-white rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                    transferType === 'INTERNAL_OPD'
                      ? 'bg-indigo-700 hover:bg-indigo-800'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {isSavingTransfer
                      ? 'กำลังบันทึก...'
                      : transferType === 'INTERNAL_OPD'
                      ? 'ยืนยันย้ายข้ามแผนก OPD'
                      : 'ยืนยันย้ายออกนอก OPD'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
