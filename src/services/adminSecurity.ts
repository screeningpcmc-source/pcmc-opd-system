import { AdminPinEntry, CANONICAL_REPORT_CLINIC_ORDER, SystemSettings } from '../types';

/**
 * Admin PIN Verification Utility (Two-Tier Access Control)
 * ตรวจสอบรหัสผ่านผู้ดูแลระบบแบบ 2 ระดับ โดยไม่ฝังรหัสผ่านจริงไว้ในซอร์สโค้ด
 *
 * ระดับ 1: แอดมินระบบ (System Admin — คงไว้ 4 คน)
 *   - เข้าถึงและตั้งค่าได้ทั้งระบบ รวมถึงเมนู 5 (การตั้งค่า / จัดการบัญชี / ฐานข้อมูล)
 *   - ลำดับตรวจ: รหัสหลัก (หัวหน้าพยาบาล) + รหัสแอดมินระบบเพิ่มเติม 3 รหัส
 *
 * ระดับ 2: แอดมินหน่วยงาน (Unit Admin — เริ่มต้น 17 หน่วยงาน และเพิ่มใหม่ได้ในอนาคต)
 *   - แก้ไข/ดูแลเฉพาะข้อมูลหน้างานในเมนู 1-4 (ภาระงาน, เวร&ลา, รายงานผู้ป่วย, Productivity)
 *   - ไม่สามารถเข้าถึงการตั้งค่าระบบหรือจัดการบัญชีแอดมินในเมนู 5 ได้
 */

export type AdminRole = 'none' | 'unit' | 'system';

export const DEFAULT_PRIMARY_ADMIN_OWNER = 'หัวหน้าพยาบาล';

const DEFAULT_PIN_SHA256 = '7ec7bbd3677bee60f1e0c58b2967299b9985afad73acfde38966d76f30cc4f88';

export const DEFAULT_ADDITIONAL_ADMIN_SLOTS: {
  id: string;
  defaultOwnerName: string;
  defaultSha256: string;
}[] = [
  {
    id: 'admin-2',
    defaultOwnerName: 'รองหัวหน้าหน่วย OPD (แอดมิน 2)',
    defaultSha256: '89c1baf80810ed35b8cc4ab4bb30da6136d5ad7d4c0442988ed519e0dd68fc5e',
  },
  {
    id: 'admin-3',
    defaultOwnerName: 'พยาบาลผู้ดูแลระบบข้อมูล OPD (แอดมิน 3)',
    defaultSha256: '6a0a323dee59cd417b5071ea2a375702d16a9c40afe1f72ac8bf5d605b7c2c9d',
  },
  {
    id: 'admin-4',
    defaultOwnerName: 'พยาบาลผู้ดูแลระบบข้อมูล OPD (แอดมิน 4)',
    defaultSha256: 'd81c15506dffe8152eec8216c52eb7b524fa7dc78010196d3e71c489f75001d',
  },
];

export const DEFAULT_UNIT_ADMIN_SLOTS: {
  id: string;
  clinic: string;
  defaultOwnerName: string;
}[] = CANONICAL_REPORT_CLINIC_ORDER.map((clinic, idx) => ({
  id: `unit-${idx + 1}`,
  clinic,
  defaultOwnerName: `แอดมิน ${clinic}`,
}));

export function buildDefaultAdditionalAdminPins(): AdminPinEntry[] {
  return DEFAULT_ADDITIONAL_ADMIN_SLOTS.map((s) => ({
    id: s.id,
    ownerName: s.defaultOwnerName,
    pin: '',
    role: 'system',
  }));
}

export function buildDefaultUnitAdminPins(): AdminPinEntry[] {
  return DEFAULT_UNIT_ADMIN_SLOTS.map((s) => ({
    id: s.id,
    ownerName: s.defaultOwnerName,
    clinic: s.clinic,
    pin: '',
    role: 'unit',
  }));
}

function rightRotate(value: number, amount: number): number {
  return (value >>> amount) | (value << (32 - amount));
}

function sha256Hex(ascii: string): string {
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';

  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;

  const isComposite: Record<number, boolean> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = true;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  ascii += '\x80';
  while ((ascii.length % 64) - 56) ascii += '\x00';
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    if (j >> 8) return '';
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];

      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);

      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

export interface AdminVerifyResult {
  valid: boolean;
  ownerName: string;
  isPrimary: boolean;
  role: AdminRole;
  clinic?: string;
}

export type AdminPinCheckSettings = Pick<
  SystemSettings,
  'adminPin' | 'primaryAdminOwner' | 'additionalAdminPins' | 'unitAdminPins'
>;

export function verifyAdminPinWithOwner(
  enteredPin: string,
  settings?: AdminPinCheckSettings
): AdminVerifyResult {
  const normalized = enteredPin.trim();
  if (!normalized) {
    return { valid: false, ownerName: '', isPrimary: false, role: 'none' };
  }

  const primaryOwner = (settings?.primaryAdminOwner || '').trim() || DEFAULT_PRIMARY_ADMIN_OWNER;
  const customPin = (settings?.adminPin || '').trim();
  const envPin = String(import.meta.env.VITE_ADMIN_PIN || '').trim();
  const enteredDigest = sha256Hex(normalized);

  // 1. Check Primary System Admin PIN
  if (customPin) {
    if (normalized === customPin) {
      return { valid: true, ownerName: primaryOwner, isPrimary: true, role: 'system' };
    }
  } else if (envPin) {
    if (normalized === envPin) {
      return { valid: true, ownerName: primaryOwner, isPrimary: true, role: 'system' };
    }
  } else if (enteredDigest === DEFAULT_PIN_SHA256) {
    return { valid: true, ownerName: primaryOwner, isPrimary: true, role: 'system' };
  }

  // 2. Check 3 Additional System Admin PIN slots (custom configured or default slot digest)
  const configuredSlots = settings?.additionalAdminPins || [];
  for (let i = 0; i < DEFAULT_ADDITIONAL_ADMIN_SLOTS.length; i++) {
    const defSlot = DEFAULT_ADDITIONAL_ADMIN_SLOTS[i];
    const userSlot = configuredSlots.find((s) => s.id === defSlot.id) || configuredSlots[i];
    const ownerName = (userSlot?.ownerName || '').trim() || defSlot.defaultOwnerName;
    const customSlotPin = (userSlot?.pin || '').trim();

    if (customSlotPin) {
      if (normalized === customSlotPin) {
        return { valid: true, ownerName, isPrimary: false, role: 'system' };
      }
    } else if (enteredDigest === defSlot.defaultSha256) {
      return { valid: true, ownerName, isPrimary: false, role: 'system' };
    }
  }

  // 3. Check 17+ Unit / Operations Admin PIN slots (strictly configured custom PINs; empty = disabled)
  const unitSlots = settings?.unitAdminPins || [];
  for (let i = 0; i < unitSlots.length; i++) {
    const uSlot = unitSlots[i];
    const uPin = (uSlot?.pin || '').trim();
    if (!uPin) continue;
    if (normalized === uPin) {
      const clinic = (uSlot.clinic || '').trim();
      const ownerName = (uSlot.ownerName || '').trim() || (clinic ? `แอดมิน ${clinic}` : 'แอดมินหน่วยงาน');
      return { valid: true, ownerName, isPrimary: false, role: 'unit', clinic: clinic || undefined };
    }
  }

  return { valid: false, ownerName: '', isPrimary: false, role: 'none' };
}

export function verifyAdminPin(
  enteredPin: string,
  customStoredPin?: string,
  settings?: AdminPinCheckSettings
): boolean {
  return verifyAdminPinWithOwner(enteredPin, settings ?? { adminPin: customStoredPin }).valid;
}

/**
 * Checks whether any active PIN is duplicated across System Admins (4) and Unit Admins (17+).
 * Returns a human-readable Thai error message on conflict, or null when all PINs are unique.
 */
export function findDuplicateAdminPinConflict(params: {
  primaryPin: string;
  primaryOwner: string;
  additionalPins: AdminPinEntry[];
  unitPins: AdminPinEntry[];
}): string | null {
  const seenPinOwner = new Map<string, string>();
  const register = (rawPin: string, label: string): string | null => {
    const p = String(rawPin || '').trim();
    if (!p) return null;
    if (seenPinOwner.has(p)) {
      return `รหัส PIN ซ้ำกันระหว่าง "${seenPinOwner.get(p)}" และ "${label}" กรุณากำหนดรหัสไม่ให้ซ้ำกัน`;
    }
    seenPinOwner.set(p, label);
    return null;
  };

  const pErr = register(params.primaryPin, params.primaryOwner || DEFAULT_PRIMARY_ADMIN_OWNER);
  if (pErr) return pErr;

  for (let i = 0; i < params.additionalPins.length; i++) {
    const slot = params.additionalPins[i];
    const err = register(slot.pin, slot.ownerName || `แอดมินระบบ ${i + 2}`);
    if (err) return err;
  }

  for (let i = 0; i < params.unitPins.length; i++) {
    const slot = params.unitPins[i];
    const cleanPin = String(slot.pin || '').trim();
    const label = slot.ownerName || slot.clinic || `แอดมินหน่วยงาน ${i + 1}`;
    if (cleanPin) {
      const sysCheck = verifyAdminPinWithOwner(cleanPin, {
        adminPin: params.primaryPin,
        primaryAdminOwner: params.primaryOwner,
        additionalAdminPins: params.additionalPins,
      });
      if (sysCheck.valid && sysCheck.role === 'system') {
        return `รหัส PIN ของ "${label}" ซ้ำกับรหัสแอดมินระบบ "${sysCheck.ownerName}" กรุณากำหนดรหัสอื่น`;
      }
    }
    const err = register(cleanPin, label);
    if (err) return err;
  }

  return null;
}
