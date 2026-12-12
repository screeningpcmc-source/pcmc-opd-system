export const SUPABASE_REQUIRED_TABLES = [
  'staff_master',
  'daily_workloads',
  'leave_records',
  'ot_attendance',
  'system_settings',
  'audit_logs',
] as const;

export type SupabaseTableName = (typeof SUPABASE_REQUIRED_TABLES)[number];

export const SUPABASE_TABLE_LABELS: Record<SupabaseTableName, string> = {
  staff_master: 'ทะเบียนบุคลากร (staff_master)',
  daily_workloads: 'ภาระงานประจำวัน (daily_workloads)',
  leave_records: 'วันลา & อบรม (leave_records)',
  ot_attendance: 'เวร OT & ช่วยงาน (ot_attendance)',
  system_settings: 'การตั้งค่าระบบ (system_settings)',
  audit_logs: 'ประวัติการแก้ไข (audit_logs)',
};

export const SUPABASE_SCHEMA_SQL = `-- ============================================================================
-- PCMC OPD Workload & Productivity System — Supabase PostgreSQL Schema
-- วิธีใช้งาน: คัดลอกคำสั่ง SQL ทั้งหมดไปวางใน Supabase -> SQL Editor -> Run
-- สามารถรันซ้ำได้โดยไม่กระทบข้อมูลเดิม (Idempotent DDL)
-- ============================================================================

-- 1. ทะเบียนบุคลากร (Staff_Master)
CREATE TABLE IF NOT EXISTS public.staff_master (
  staff_id TEXT PRIMARY KEY,
  employee_code TEXT,
  name TEXT NOT NULL,
  position TEXT NOT NULL,
  home_clinic TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active',
  start_date TEXT,
  end_date TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_master_name ON public.staff_master (name);
CREATE INDEX IF NOT EXISTS idx_staff_master_clinic ON public.staff_master (home_clinic);

-- 2. บันทึกภาระงานประจำวัน (Daily_Workload)
-- slot_key ป้องกันการบันทึกซ้ำใน (วัน + กะ + แผนก + ประเภทแถว) ระดับฐานข้อมูล
CREATE TABLE IF NOT EXISTS public.daily_workloads (
  id TEXT PRIMARY KEY,
  slot_key TEXT NOT NULL UNIQUE,
  date TEXT NOT NULL,
  shift TEXT NOT NULL,
  clinic TEXT NOT NULL,
  total_pt NUMERIC NOT NULL DEFAULT 0,
  adult_pt NUMERIC NOT NULL DEFAULT 0,
  child_pt NUMERIC NOT NULL DEFAULT 0,
  admit NUMERIC NOT NULL DEFAULT 0,
  hn NUMERIC NOT NULL DEFAULT 0,
  rn NUMERIC NOT NULL DEFAULT 0,
  pn NUMERIC NOT NULL DEFAULT 0,
  na NUMERIC NOT NULL DEFAULT 0,
  clerk NUMERIC NOT NULL DEFAULT 0,
  service_worker NUMERIC NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  reporter TEXT NOT NULL DEFAULT '',
  clinic_group TEXT,
  pool_id TEXT,
  record_type TEXT,
  referral_data JSONB,
  is_off_duty BOOLEAN NOT NULL DEFAULT FALSE,
  off_duty_reason TEXT,
  off_duty_staff JSONB,
  timestamp TEXT,
  last_edited_at TEXT,
  last_edit_reason TEXT,
  last_edited_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_daily_workloads_date ON public.daily_workloads (date DESC);
CREATE INDEX IF NOT EXISTS idx_daily_workloads_clinic ON public.daily_workloads (clinic);

-- 3. ทะเบียนวันลาและอบรม (Leave_Records)
CREATE TABLE IF NOT EXISTS public.leave_records (
  id TEXT PRIMARY KEY,
  dedup_key TEXT NOT NULL UNIQUE,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  position TEXT NOT NULL,
  clinic TEXT NOT NULL,
  leave_type TEXT NOT NULL,
  days NUMERIC NOT NULL DEFAULT 1,
  note TEXT,
  last_edited_at TEXT,
  last_edit_reason TEXT,
  last_edited_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_leave_records_dates ON public.leave_records (start_date DESC, end_date DESC);
CREATE INDEX IF NOT EXISTS idx_leave_records_staff ON public.leave_records (staff_name);

-- 4. บันทึกเวร OT และช่วยปฏิบัติงาน (OT_Attendance)
CREATE TABLE IF NOT EXISTS public.ot_attendance (
  id TEXT PRIMARY KEY,
  dedup_key TEXT NOT NULL UNIQUE,
  date TEXT NOT NULL,
  shift TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  employee_code TEXT,
  position TEXT NOT NULL,
  home_clinic TEXT NOT NULL,
  work_clinic TEXT NOT NULL,
  hours NUMERIC,
  is_external BOOLEAN NOT NULL DEFAULT FALSE,
  affiliation TEXT,
  last_edited_at TEXT,
  last_edit_reason TEXT,
  last_edited_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ot_attendance_date ON public.ot_attendance (date DESC);
CREATE INDEX IF NOT EXISTS idx_ot_attendance_staff ON public.ot_attendance (staff_name);

-- 5. การตั้งค่าระบบและ LINE Automation (System_Settings)
CREATE TABLE IF NOT EXISTS public.system_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. ประวัติการแก้ไขและตรวจสอบข้อมูล (Audit_Logs)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  action TEXT NOT NULL,
  target_name TEXT NOT NULL,
  summary TEXT NOT NULL,
  reason TEXT NOT NULL,
  edited_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON public.audit_logs (timestamp DESC);

-- เปิด Row Level Security (RLS) และอนุญาตการเข้าถึงสำหรับระบบ OPD
ALTER TABLE public.staff_master ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_workloads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ot_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'staff_master' AND policyname = 'pcmc_opd_staff_all') THEN
    CREATE POLICY pcmc_opd_staff_all ON public.staff_master FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'daily_workloads' AND policyname = 'pcmc_opd_workloads_all') THEN
    CREATE POLICY pcmc_opd_workloads_all ON public.daily_workloads FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'leave_records' AND policyname = 'pcmc_opd_leaves_all') THEN
    CREATE POLICY pcmc_opd_leaves_all ON public.leave_records FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ot_attendance' AND policyname = 'pcmc_opd_ot_all') THEN
    CREATE POLICY pcmc_opd_ot_all ON public.ot_attendance FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'system_settings' AND policyname = 'pcmc_opd_settings_all') THEN
    CREATE POLICY pcmc_opd_settings_all ON public.system_settings FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'audit_logs' AND policyname = 'pcmc_opd_audit_all') THEN
    CREATE POLICY pcmc_opd_audit_all ON public.audit_logs FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
  END IF;
END $$;

-- เปิดใช้งาน Realtime sync สำหรับทุกเครื่องที่เปิดเว็บพร้อมกัน
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.staff_master;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.daily_workloads;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.leave_records;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.ot_attendance;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.system_settings;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.audit_logs;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;`;
