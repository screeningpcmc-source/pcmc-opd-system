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

export const SUPABASE_TABLE_COLUMNS: Record<SupabaseTableName, string> = {
  staff_master:
    'staff_id,employee_code,name,position,home_clinic,status,start_date,end_date,updated_at',
  daily_workloads:
    'id,slot_key,date,shift,clinic,total_pt,adult_pt,child_pt,admit,hn,rn,pn,na,clerk,service_worker,note,reporter,clinic_group,pool_id,record_type,referral_data,is_off_duty,off_duty_reason,off_duty_staff,timestamp,last_edited_at,last_edit_reason,last_edited_by,updated_at',
  leave_records:
    'id,dedup_key,start_date,end_date,staff_name,position,clinic,leave_type,days,note,last_edited_at,last_edit_reason,last_edited_by,updated_at',
  ot_attendance:
    'id,dedup_key,date,shift,staff_name,employee_code,position,home_clinic,work_clinic,hours,is_external,affiliation,last_edited_at,last_edit_reason,last_edited_by,updated_at',
  system_settings: 'key,value,updated_at',
  audit_logs: 'id,timestamp,action,target_name,summary,reason,edited_by,created_at',
};

export const SUPABASE_SCHEMA_SQL = `-- ============================================================================
-- PCMC OPD Workload & Productivity System — Supabase PostgreSQL Schema
-- วิธีใช้งาน: คัดลอกคำสั่ง SQL ทั้งหมดไปวางใน Supabase -> SQL Editor -> Run
-- สามารถรันซ้ำได้โดยไม่กระทบข้อมูลเดิม (Idempotent DDL + Auto Column Upgrade)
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

ALTER TABLE public.staff_master ADD COLUMN IF NOT EXISTS staff_id TEXT;
ALTER TABLE public.staff_master ADD COLUMN IF NOT EXISTS employee_code TEXT;
ALTER TABLE public.staff_master ADD COLUMN IF NOT EXISTS name TEXT NOT NULL DEFAULT '';
ALTER TABLE public.staff_master ADD COLUMN IF NOT EXISTS position TEXT NOT NULL DEFAULT 'RN';
ALTER TABLE public.staff_master ADD COLUMN IF NOT EXISTS home_clinic TEXT NOT NULL DEFAULT '';
ALTER TABLE public.staff_master ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'Active';
ALTER TABLE public.staff_master ADD COLUMN IF NOT EXISTS start_date TEXT;
ALTER TABLE public.staff_master ADD COLUMN IF NOT EXISTS end_date TEXT;
ALTER TABLE public.staff_master ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS uidx_staff_master_staff_id ON public.staff_master (staff_id);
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

ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS id TEXT;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS slot_key TEXT;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS date TEXT NOT NULL DEFAULT '';
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS shift TEXT NOT NULL DEFAULT '';
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS clinic TEXT NOT NULL DEFAULT '';
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS total_pt NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS adult_pt NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS child_pt NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS admit NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS hn NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS rn NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS pn NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS na NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS clerk NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS service_worker NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS note TEXT NOT NULL DEFAULT '';
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS reporter TEXT NOT NULL DEFAULT '';
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS clinic_group TEXT;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS pool_id TEXT;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS record_type TEXT;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS referral_data JSONB;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS is_off_duty BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS off_duty_reason TEXT;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS off_duty_staff JSONB;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS timestamp TEXT;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS last_edited_at TEXT;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS last_edit_reason TEXT;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS last_edited_by TEXT;
ALTER TABLE public.daily_workloads ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS uidx_daily_workloads_id ON public.daily_workloads (id);
CREATE UNIQUE INDEX IF NOT EXISTS uidx_daily_workloads_slot_key ON public.daily_workloads (slot_key);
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

ALTER TABLE public.leave_records ADD COLUMN IF NOT EXISTS id TEXT;
ALTER TABLE public.leave_records ADD COLUMN IF NOT EXISTS dedup_key TEXT;
ALTER TABLE public.leave_records ADD COLUMN IF NOT EXISTS start_date TEXT NOT NULL DEFAULT '';
ALTER TABLE public.leave_records ADD COLUMN IF NOT EXISTS end_date TEXT NOT NULL DEFAULT '';
ALTER TABLE public.leave_records ADD COLUMN IF NOT EXISTS staff_name TEXT NOT NULL DEFAULT '';
ALTER TABLE public.leave_records ADD COLUMN IF NOT EXISTS position TEXT NOT NULL DEFAULT 'RN';
ALTER TABLE public.leave_records ADD COLUMN IF NOT EXISTS clinic TEXT NOT NULL DEFAULT '';
ALTER TABLE public.leave_records ADD COLUMN IF NOT EXISTS leave_type TEXT NOT NULL DEFAULT 'ลากิจ';
ALTER TABLE public.leave_records ADD COLUMN IF NOT EXISTS days NUMERIC NOT NULL DEFAULT 1;
ALTER TABLE public.leave_records ADD COLUMN IF NOT EXISTS note TEXT;
ALTER TABLE public.leave_records ADD COLUMN IF NOT EXISTS last_edited_at TEXT;
ALTER TABLE public.leave_records ADD COLUMN IF NOT EXISTS last_edit_reason TEXT;
ALTER TABLE public.leave_records ADD COLUMN IF NOT EXISTS last_edited_by TEXT;
ALTER TABLE public.leave_records ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS uidx_leave_records_id ON public.leave_records (id);
CREATE UNIQUE INDEX IF NOT EXISTS uidx_leave_records_dedup_key ON public.leave_records (dedup_key);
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

ALTER TABLE public.ot_attendance ADD COLUMN IF NOT EXISTS id TEXT;
ALTER TABLE public.ot_attendance ADD COLUMN IF NOT EXISTS dedup_key TEXT;
ALTER TABLE public.ot_attendance ADD COLUMN IF NOT EXISTS date TEXT NOT NULL DEFAULT '';
ALTER TABLE public.ot_attendance ADD COLUMN IF NOT EXISTS shift TEXT NOT NULL DEFAULT '';
ALTER TABLE public.ot_attendance ADD COLUMN IF NOT EXISTS staff_name TEXT NOT NULL DEFAULT '';
ALTER TABLE public.ot_attendance ADD COLUMN IF NOT EXISTS employee_code TEXT;
ALTER TABLE public.ot_attendance ADD COLUMN IF NOT EXISTS position TEXT NOT NULL DEFAULT 'RN';
ALTER TABLE public.ot_attendance ADD COLUMN IF NOT EXISTS home_clinic TEXT NOT NULL DEFAULT '';
ALTER TABLE public.ot_attendance ADD COLUMN IF NOT EXISTS work_clinic TEXT NOT NULL DEFAULT '';
ALTER TABLE public.ot_attendance ADD COLUMN IF NOT EXISTS hours NUMERIC;
ALTER TABLE public.ot_attendance ADD COLUMN IF NOT EXISTS is_external BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.ot_attendance ADD COLUMN IF NOT EXISTS affiliation TEXT;
ALTER TABLE public.ot_attendance ADD COLUMN IF NOT EXISTS last_edited_at TEXT;
ALTER TABLE public.ot_attendance ADD COLUMN IF NOT EXISTS last_edit_reason TEXT;
ALTER TABLE public.ot_attendance ADD COLUMN IF NOT EXISTS last_edited_by TEXT;
ALTER TABLE public.ot_attendance ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS uidx_ot_attendance_id ON public.ot_attendance (id);
CREATE UNIQUE INDEX IF NOT EXISTS uidx_ot_attendance_dedup_key ON public.ot_attendance (dedup_key);
CREATE INDEX IF NOT EXISTS idx_ot_attendance_date ON public.ot_attendance (date DESC);
CREATE INDEX IF NOT EXISTS idx_ot_attendance_staff ON public.ot_attendance (staff_name);

-- 5. การตั้งค่าระบบและ LINE Automation (System_Settings)
CREATE TABLE IF NOT EXISTS public.system_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.system_settings ADD COLUMN IF NOT EXISTS key TEXT;
ALTER TABLE public.system_settings ADD COLUMN IF NOT EXISTS value JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.system_settings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS uidx_system_settings_key ON public.system_settings (key);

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

ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS id TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS timestamp TEXT NOT NULL DEFAULT '';
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS action TEXT NOT NULL DEFAULT '';
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS target_name TEXT NOT NULL DEFAULT '';
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS summary TEXT NOT NULL DEFAULT '';
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS reason TEXT NOT NULL DEFAULT '';
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS edited_by TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS uidx_audit_logs_id ON public.audit_logs (id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON public.audit_logs (timestamp DESC);

-- กำหนดสิทธิ์การเข้าถึงตารางใน schema public สำหรับ anon และ authenticated
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON TABLE
  public.staff_master,
  public.daily_workloads,
  public.leave_records,
  public.ot_attendance,
  public.system_settings,
  public.audit_logs
TO anon, authenticated;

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
END $$;

-- บังคับให้ Supabase PostgREST โหลด Schema Cache ใหม่ทันทีหลังรัน SQL
NOTIFY pgrst, 'reload schema';`;
