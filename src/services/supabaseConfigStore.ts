import type { SystemSettings } from '../types';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export const LOCAL_SUPABASE_CONFIG_KEY = 'pcmc_supabase_config_v1';
export const EXPLICIT_SHEETS_OVERRIDE_KEY = 'pcmc_explicit_sheets_override_v1';

export function getEnvSupabaseConfig(): SupabaseConfig {
  try {
    const env = (import.meta as any)?.env || {};
    const envUrl = String(env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
    const envAnonKey = String(env.VITE_SUPABASE_ANON_KEY || '').trim();
    return { url: envUrl, anonKey: envAnonKey };
  } catch {
    return { url: '', anonKey: '' };
  }
}

export function isValidSupabaseCredentials(config?: Partial<SupabaseConfig> | null): boolean {
  const url = String(config?.url || '').trim().replace(/\/+$/, '');
  const anonKey = String(config?.anonKey || '').trim();
  return /^https?:\/\/.+/i.test(url) && anonKey.length > 20;
}

export function loadLocalSupabaseConfig(): SupabaseConfig {
  try {
    if (typeof localStorage === 'undefined') return { url: '', anonKey: '' };
    const raw = localStorage.getItem(LOCAL_SUPABASE_CONFIG_KEY);
    if (!raw) return { url: '', anonKey: '' };
    const parsed = JSON.parse(raw);
    return {
      url: String(parsed?.url || '').trim().replace(/\/+$/, ''),
      anonKey: String(parsed?.anonKey || '').trim(),
    };
  } catch {
    return { url: '', anonKey: '' };
  }
}

export function saveLocalSupabaseConfig(config: Partial<SupabaseConfig>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const cleanUrl = String(config.url || '').trim().replace(/\/+$/, '');
    const cleanKey = String(config.anonKey || '').trim();
    if (!cleanUrl && !cleanKey) {
      localStorage.removeItem(LOCAL_SUPABASE_CONFIG_KEY);
      return;
    }
    localStorage.setItem(
      LOCAL_SUPABASE_CONFIG_KEY,
      JSON.stringify({ url: cleanUrl, anonKey: cleanKey })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function isExplicitSheetsOverrideActive(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(EXPLICIT_SHEETS_OVERRIDE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setExplicitSheetsOverrideFlag(active: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (active) {
      localStorage.setItem(EXPLICIT_SHEETS_OVERRIDE_KEY, 'true');
    } else {
      localStorage.removeItem(EXPLICIT_SHEETS_OVERRIDE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function resolveSupabaseConfig(
  settings?: Partial<SystemSettings> | null,
  override?: Partial<SupabaseConfig> | null
): SupabaseConfig {
  const localCfg = loadLocalSupabaseConfig();
  const envCfg = getEnvSupabaseConfig();
  const url = (
    override?.url ||
    settings?.supabaseUrl ||
    localCfg.url ||
    envCfg.url ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const anonKey = (
    override?.anonKey ||
    settings?.supabaseAnonKey ||
    localCfg.anonKey ||
    envCfg.anonKey ||
    ''
  ).trim();
  return { url, anonKey };
}

export function isSupabaseConfigured(
  settings?: Partial<SystemSettings> | null,
  override?: Partial<SupabaseConfig> | null
): boolean {
  const cfg = resolveSupabaseConfig(settings, override);
  return isValidSupabaseCredentials(cfg);
}

export function isSupabasePrimaryActive(settings?: Partial<SystemSettings> | null): boolean {
  return settings?.storageProvider === 'supabase' && isSupabaseConfigured(settings);
}

/**
 * Resolves effective primary database mode on boot / server hydration:
 * - If explicit Sheets override was chosen by Admin on this machine (or explicitly sent from remote/server), stays on 'sheets'.
 * - Otherwise, whenever VITE_SUPABASE_* or saved local Supabase config has valid credentials and storageProvider is unset
 *   (e.g. other PCs, fresh browsers, Chrome-installed web apps), auto-activates 'supabase' immediately.
 */
export function resolveAutoSupabaseSettings(
  settings: SystemSettings,
  options?: { trustRemoteSheetsProvider?: boolean }
): SystemSettings {
  const envCfg = getEnvSupabaseConfig();
  const localCfg = loadLocalSupabaseConfig();
  const resolvedCfg = resolveSupabaseConfig(settings);
  const explicitSheets = isExplicitSheetsOverrideActive();

  const mergedUrl = resolvedCfg.url || undefined;
  const mergedAnonKey = resolvedCfg.anonKey || undefined;

  if (options?.trustRemoteSheetsProvider && settings.storageProvider === 'sheets') {
    return {
      ...settings,
      ...(mergedUrl ? { supabaseUrl: mergedUrl } : {}),
      ...(mergedAnonKey ? { supabaseAnonKey: mergedAnonKey } : {}),
      storageProvider: 'sheets',
    };
  }

  if (settings.storageProvider === 'supabase' && isValidSupabaseCredentials(resolvedCfg)) {
    return {
      ...settings,
      storageProvider: 'supabase',
      supabaseUrl: resolvedCfg.url,
      supabaseAnonKey: resolvedCfg.anonKey,
    };
  }

  if (explicitSheets || settings.storageProvider === 'sheets') {
    // Auto-upgrade legacy accidental 'sheets' only if env build explicitly configures Supabase AND user never set explicit override
    if (
      !explicitSheets &&
      isValidSupabaseCredentials(envCfg) &&
      !options?.trustRemoteSheetsProvider
    ) {
      return {
        ...settings,
        storageProvider: 'supabase',
        supabaseUrl: mergedUrl || envCfg.url,
        supabaseAnonKey: mergedAnonKey || envCfg.anonKey,
      };
    }
    return {
      ...settings,
      ...(mergedUrl ? { supabaseUrl: mergedUrl } : {}),
      ...(mergedAnonKey ? { supabaseAnonKey: mergedAnonKey } : {}),
    };
  }

  const hasAutoDiscoverableSb =
    isValidSupabaseCredentials(envCfg) || isValidSupabaseCredentials(localCfg) || isValidSupabaseCredentials(resolvedCfg);

  if (hasAutoDiscoverableSb && isValidSupabaseCredentials(resolvedCfg)) {
    return {
      ...settings,
      storageProvider: 'supabase',
      supabaseUrl: resolvedCfg.url,
      supabaseAnonKey: resolvedCfg.anonKey,
    };
  }

  return {
    ...settings,
    ...(mergedUrl ? { supabaseUrl: mergedUrl } : {}),
    ...(mergedAnonKey ? { supabaseAnonKey: mergedAnonKey } : {}),
  };
}
