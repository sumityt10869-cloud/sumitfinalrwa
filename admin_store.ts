import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type WebsiteAccessMode = 'open' | 'access_code_only' | 'maintenance';

export interface AccessCodeRecord {
  id: string;
  label: string;
  codeHash: string;
  enabled: boolean;
  usageCount: number;
  maxUses: number | null;
  createdAt: string;
  lastUsedAt?: string;
}

export interface TelegramPopupConfig {
  enabled: boolean;
  title: string;
  message: string;
  buttonText: string;
  telegramUrl: string;
  showMode: 'every_login' | 'once_per_session';
  highlights: string[];
}

export interface BlockedUserRecord {
  blocked: boolean;
  reason?: string;
  label?: string;
  updatedAt: string;
}

export interface LoginEventRecord {
  id: string;
  userId: string;
  accountKey: string;
  mobile: string;
  email: string;
  name: string;
  authMethod: 'otp' | 'password' | 'access_code';
  accessCodeLabel?: string;
  unlockedCount: number;
  loginCount?: number;
  timestamp: string;
}

export interface AdminConfig {
  version: number;
  adminPasswordHash: string;
  adminPhone: string;
  websiteAccessMode: WebsiteAccessMode;
  maintenanceMessage: string;
  blockedUsers: Record<string, BlockedUserRecord>;
  hiddenCourseIds: string[];
  userNames: Record<string, string>;
  accessCodes: AccessCodeRecord[];
  telegramPopup: TelegramPopupConfig;
  loginEvents: LoginEventRecord[];
  updatedAt: string;
}

const DEFAULT_TELEGRAM_POPUP: TelegramPopupConfig = {
  enabled: true,
  title: 'Join Our Official Telegram Channel',
  message:
    'Get instant updates on new batches, daily study notes, class PDFs, exam alerts, and direct live lecture links!',
  buttonText: 'Join Telegram Now',
  telegramUrl: 'https://t.me/rojgarwithankit',
  showMode: 'every_login',
  highlights: [
    'Daily updated lecture PDFs & class notes',
    'Instant notifications for newly added batches',
    'Free updates for all competitive exams'
  ]
};

const MAX_LOGIN_EVENTS = 250;
const ADMIN_TOKEN_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

export function sanitizeHttpUrl(rawUrl: string, fallback = ''): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {}
  return fallback;
}

export function hashSecret(raw: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(raw, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecretHash(raw: string, storedHash: string): boolean {
  if (!raw || !storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const expected = Buffer.from(expectedHex, 'hex');
    const actual = crypto.scryptSync(raw, salt, expected.length);
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function verifyEnvPasscode(raw: string, envValue: string): boolean {
  if (!raw || !envValue) return false;
  const a = Buffer.from(raw, 'utf8');
  const b = Buffer.from(envValue, 'utf8');
  const maxLen = Math.max(a.length, b.length, 32);
  const pa = Buffer.alloc(maxLen);
  const pb = Buffer.alloc(maxLen);
  a.copy(pa);
  b.copy(pb);
  return a.length === b.length && crypto.timingSafeEqual(pa, pb);
}

function isSafeKey(key: string): boolean {
  return Boolean(key) && key !== '__proto__' && key !== 'constructor' && key !== 'prototype';
}

function normalizePhone(raw?: string): string {
  const digits = String(raw || '').replace(/\D+/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
}

export function createAdminStore(dataDir: string) {
  const mainFile = path.join(dataDir, 'admin_config.json');
  const backupFile = path.join(dataDir, 'admin_config.backup.json');
  const adminTokens = new Map<string, { expiresAt: number }>();

  const defaultConfig = (): AdminConfig => ({
    version: 1,
    adminPasswordHash: '',
    adminPhone: '',
    websiteAccessMode: 'open',
    maintenanceMessage:
      'Website is temporarily under maintenance. Please check back shortly.',
    blockedUsers: {},
    hiddenCourseIds: [],
    userNames: {},
    accessCodes: [],
    telegramPopup: { ...DEFAULT_TELEGRAM_POPUP },
    loginEvents: [],
    updatedAt: new Date().toISOString()
  });

  const normalizeConfig = (raw: Partial<AdminConfig> | null): AdminConfig => {
    const base = defaultConfig();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;

    const mode: WebsiteAccessMode =
      raw.websiteAccessMode === 'access_code_only' || raw.websiteAccessMode === 'maintenance'
        ? raw.websiteAccessMode
        : 'open';

    const blockedUsers: Record<string, BlockedUserRecord> = {};
    if (raw.blockedUsers && typeof raw.blockedUsers === 'object' && !Array.isArray(raw.blockedUsers)) {
      for (const key of Object.keys(raw.blockedUsers)) {
        if (!isSafeKey(key) || !Object.hasOwn(raw.blockedUsers, key)) continue;
        const entry = raw.blockedUsers[key];
        if (!entry || typeof entry !== 'object') continue;
        blockedUsers[key] = {
          blocked: Boolean(entry.blocked),
          reason: typeof entry.reason === 'string' ? entry.reason.slice(0, 240) : undefined,
          label: typeof entry.label === 'string' ? entry.label.slice(0, 120) : undefined,
          updatedAt: String(entry.updatedAt || base.updatedAt)
        };
      }
    }

    const accessCodes: AccessCodeRecord[] = [];
    if (Array.isArray(raw.accessCodes)) {
      for (const item of raw.accessCodes) {
        if (!item || typeof item !== 'object') continue;
        const id = String(item.id || '').trim();
        const codeHash = String(item.codeHash || '').trim();
        if (!id || !codeHash) continue;
        accessCodes.push({
          id,
          label: String(item.label || 'Access Code').slice(0, 80),
          codeHash,
          enabled: item.enabled !== false,
          usageCount: Number.isFinite(Number(item.usageCount)) ? Math.max(0, Number(item.usageCount)) : 0,
          maxUses:
            item.maxUses === null || item.maxUses === undefined
              ? null
              : Number.isFinite(Number(item.maxUses)) && Number(item.maxUses) > 0
              ? Math.floor(Number(item.maxUses))
              : null,
          createdAt: String(item.createdAt || base.updatedAt),
          lastUsedAt: item.lastUsedAt ? String(item.lastUsedAt) : undefined
        });
      }
    }

    const tp = raw.telegramPopup;
    const telegramPopup: TelegramPopupConfig = {
      enabled: tp && typeof tp.enabled === 'boolean' ? tp.enabled : DEFAULT_TELEGRAM_POPUP.enabled,
      title:
        tp && typeof tp.title === 'string' && tp.title.trim()
          ? tp.title.trim().slice(0, 120)
          : DEFAULT_TELEGRAM_POPUP.title,
      message:
        tp && typeof tp.message === 'string' && tp.message.trim()
          ? tp.message.trim().slice(0, 500)
          : DEFAULT_TELEGRAM_POPUP.message,
      buttonText:
        tp && typeof tp.buttonText === 'string' && tp.buttonText.trim()
          ? tp.buttonText.trim().slice(0, 48)
          : DEFAULT_TELEGRAM_POPUP.buttonText,
      telegramUrl:
        tp && typeof tp.telegramUrl === 'string'
          ? sanitizeHttpUrl(tp.telegramUrl, DEFAULT_TELEGRAM_POPUP.telegramUrl)
          : DEFAULT_TELEGRAM_POPUP.telegramUrl,
      showMode: tp?.showMode === 'once_per_session' ? 'once_per_session' : 'every_login',
      highlights:
        tp && Array.isArray(tp.highlights)
          ? tp.highlights
              .map((h) => String(h || '').trim().slice(0, 120))
              .filter(Boolean)
              .slice(0, 5)
          : [...DEFAULT_TELEGRAM_POPUP.highlights]
    };

    const hiddenCourseIds: string[] = Array.isArray(raw.hiddenCourseIds)
      ? Array.from(
          new Set(
            raw.hiddenCourseIds
              .map((id) => String(id || '').trim())
              .filter(Boolean)
          )
        )
      : [];

    const userNames: Record<string, string> = {};
    if (raw.userNames && typeof raw.userNames === 'object' && !Array.isArray(raw.userNames)) {
      for (const key of Object.keys(raw.userNames)) {
        if (!isSafeKey(key) || !Object.hasOwn(raw.userNames, key)) continue;
        const val = String(raw.userNames[key] || '').trim().slice(0, 60);
        if (val) userNames[key] = val;
      }
    }

    const loginEvents: LoginEventRecord[] = [];
    if (Array.isArray(raw.loginEvents)) {
      for (const ev of raw.loginEvents.slice(0, MAX_LOGIN_EVENTS)) {
        if (!ev || typeof ev !== 'object') continue;
        loginEvents.push({
          id: String(ev.id || crypto.randomUUID()),
          userId: String(ev.userId || '').slice(0, 80),
          accountKey: String(ev.accountKey || '').slice(0, 120),
          mobile: String(ev.mobile || '').slice(0, 24),
          email: String(ev.email || '').slice(0, 120),
          name: String(ev.name || 'Student').slice(0, 80),
          authMethod:
            ev.authMethod === 'password' || ev.authMethod === 'access_code' ? ev.authMethod : 'otp',
          accessCodeLabel: ev.accessCodeLabel ? String(ev.accessCodeLabel).slice(0, 80) : undefined,
          unlockedCount: Number.isFinite(Number(ev.unlockedCount)) ? Math.max(0, Number(ev.unlockedCount)) : 0,
          loginCount: Number.isFinite(Number(ev.loginCount)) ? Math.max(1, Number(ev.loginCount)) : 1,
          timestamp: String(ev.timestamp || base.updatedAt)
        });
      }
    }

    return {
      version: 1,
      adminPasswordHash: typeof raw.adminPasswordHash === 'string' ? raw.adminPasswordHash : '',
      adminPhone: normalizePhone(raw.adminPhone),
      websiteAccessMode: mode,
      maintenanceMessage:
        typeof raw.maintenanceMessage === 'string' && raw.maintenanceMessage.trim()
          ? raw.maintenanceMessage.trim().slice(0, 300)
          : base.maintenanceMessage,
      blockedUsers,
      hiddenCourseIds,
      userNames,
      accessCodes,
      telegramPopup,
      loginEvents,
      updatedAt: String(raw.updatedAt || base.updatedAt)
    };
  };

  const atomicWrite = (target: string, data: unknown) => {
    const dir = path.dirname(target);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmp = `${target}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    const serialized = `${JSON.stringify(data, null, 2)}\n`;
    let fd: number | undefined;
    try {
      fd = fs.openSync(tmp, 'w', 0o600);
      fs.writeSync(fd, serialized, 0, 'utf8');
      fs.fsyncSync(fd);
      fs.closeSync(fd);
      fd = undefined;
      fs.renameSync(tmp, target);
    } catch (err) {
      if (fd !== undefined) {
        try {
          fs.closeSync(fd);
        } catch {}
      }
      try {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      } catch {}
      throw err;
    }
  };

  const readJson = (target: string): Partial<AdminConfig> | null => {
    try {
      if (!fs.existsSync(target)) return null;
      const raw = fs.readFileSync(target, 'utf8');
      if (!raw.trim()) return null;
      return JSON.parse(raw) as Partial<AdminConfig>;
    } catch {
      return null;
    }
  };

  let config: AdminConfig = (() => {
    const main = readJson(mainFile);
    if (main) {
      const normalized = normalizeConfig(main);
      if (!fs.existsSync(backupFile)) {
        try {
          atomicWrite(backupFile, normalized);
        } catch {}
      }
      return normalized;
    }
    const backup = readJson(backupFile);
    if (backup) {
      const normalized = normalizeConfig(backup);
      try {
        atomicWrite(mainFile, normalized);
      } catch {}
      return normalized;
    }
    const fresh = defaultConfig();
    try {
      atomicWrite(mainFile, fresh);
      atomicWrite(backupFile, fresh);
    } catch {}
    return fresh;
  })();

  const save = () => {
    config.updatedAt = new Date().toISOString();
    try {
      atomicWrite(mainFile, config);
      atomicWrite(backupFile, config);
    } catch (err) {
      console.warn('Could not persist admin config:', (err as Error).message);
    }
  };

  const getEnvPasscode = () => String(process.env.ADMIN_PASSCODE || '').trim();
  const getEnvAdminPhone = () => normalizePhone(process.env.ADMIN_PHONE);

  const isUsingEnvPasscode = () => getEnvPasscode().length > 0;
  const isUsingEnvAdminPhone = () => getEnvAdminPhone().length > 0;

  const getAdminPhone = () => getEnvAdminPhone() || config.adminPhone || '';
  const hasAdminPhone = () => getAdminPhone().length === 10;

  const isAdminConfigured = () => isUsingEnvPasscode() || Boolean(config.adminPasswordHash);

  const requiresAdminSetup = () => !isAdminConfigured();

  const verifyAdminPassword = (input: string): boolean => {
    const candidate = String(input || '');
    if (!candidate) return false;
    const envPass = getEnvPasscode();
    if (envPass) {
      return verifyEnvPasscode(candidate, envPass);
    }
    if (!config.adminPasswordHash) return false;
    return verifySecretHash(candidate, config.adminPasswordHash);
  };

  const verifyAdminLoginTrigger = (identifier: string, password: string): boolean => {
    if (!isAdminConfigured()) return false;
    const configuredPhone = getAdminPhone();
    if (!configuredPhone) return false;
    const normalizedInputPhone = normalizePhone(identifier);
    if (!normalizedInputPhone) return false;
    if (!verifyEnvPasscode(normalizedInputPhone, configuredPhone)) return false;
    return verifyAdminPassword(password);
  };

  const setAdminPassword = (newPassword: string) => {
    config.adminPasswordHash = hashSecret(newPassword);
    save();
  };

  const setAdminPhone = (phone: string) => {
    const clean = normalizePhone(phone);
    config.adminPhone = clean;
    save();
    return clean;
  };

  const createAdminToken = (): string => {
    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    // Prune expired tokens opportunistically
    for (const [k, v] of adminTokens.entries()) {
      if (v.expiresAt <= now) adminTokens.delete(k);
    }
    adminTokens.set(token, { expiresAt: now + ADMIN_TOKEN_TTL_MS });
    return token;
  };

  const isAdminTokenValid = (token: string): boolean => {
    if (!token) return false;
    const entry = adminTokens.get(token);
    if (!entry) return false;
    if (entry.expiresAt <= Date.now()) {
      adminTokens.delete(token);
      return false;
    }
    return true;
  };

  const revokeAdminToken = (token: string) => {
    if (token) adminTokens.delete(token);
  };

  const isUserBlocked = (identifiers: {
    accountKey?: string;
    userId?: string;
    mobile?: string;
    email?: string;
  }): BlockedUserRecord | null => {
    const candidates: string[] = [];
    if (identifiers.accountKey) candidates.push(identifiers.accountKey.trim());
    if (identifiers.userId) candidates.push(`uid:${identifiers.userId.trim()}`, identifiers.userId.trim());
    const phone = normalizePhone(identifiers.mobile);
    if (phone) candidates.push(`phone:${phone}`, phone);
    if (identifiers.email) {
      const em = identifiers.email.trim().toLowerCase();
      if (em) candidates.push(`email:${em}`, em);
    }

    for (const key of candidates) {
      if (!isSafeKey(key)) continue;
      const rec = config.blockedUsers[key];
      if (rec && rec.blocked) return rec;
    }
    return null;
  };

  const setUserPermission = (params: {
    key: string;
    blocked: boolean;
    reason?: string;
    label?: string;
    extraKeys?: string[];
  }) => {
    const keys = [params.key, ...(params.extraKeys || [])]
      .map((k) => String(k || '').trim())
      .filter((k) => isSafeKey(k));
    const nowIso = new Date().toISOString();
    for (const key of keys) {
      if (params.blocked) {
        config.blockedUsers[key] = {
          blocked: true,
          reason: String(params.reason || 'Access suspended by administrator.').trim().slice(0, 240),
          label: params.label ? String(params.label).trim().slice(0, 120) : undefined,
          updatedAt: nowIso
        };
      } else {
        delete config.blockedUsers[key];
      }
    }
    save();
  };

  const hasEnabledAccessCode = () =>
    config.accessCodes.some(
      (c) => c.enabled && (c.maxUses === null || c.usageCount < c.maxUses)
    );

  const createAccessCode = (params: {
    label: string;
    code: string;
    maxUses?: number | null;
  }) => {
    const cleanCode = String(params.code || '').trim();
    if (cleanCode.length < 3) {
      throw new Error('Access code must be at least 3 characters.');
    }
    const maxUses =
      params.maxUses !== undefined && params.maxUses !== null && Number(params.maxUses) > 0
        ? Math.floor(Number(params.maxUses))
        : null;
    const record: AccessCodeRecord = {
      id: crypto.randomUUID(),
      label: String(params.label || 'Shared Access Code').trim().slice(0, 80) || 'Shared Access Code',
      codeHash: hashSecret(cleanCode),
      enabled: true,
      usageCount: 0,
      maxUses,
      createdAt: new Date().toISOString()
    };
    config.accessCodes.unshift(record);
    save();
    return {
      id: record.id,
      label: record.label,
      enabled: record.enabled,
      usageCount: record.usageCount,
      maxUses: record.maxUses,
      createdAt: record.createdAt
    };
  };

  const updateAccessCode = (
    id: string,
    patch: { enabled?: boolean; label?: string; maxUses?: number | null }
  ) => {
    const target = config.accessCodes.find((c) => c.id === id);
    if (!target) return null;
    if (typeof patch.enabled === 'boolean') target.enabled = patch.enabled;
    if (typeof patch.label === 'string' && patch.label.trim()) {
      target.label = patch.label.trim().slice(0, 80);
    }
    if (patch.maxUses !== undefined) {
      target.maxUses =
        patch.maxUses === null || Number(patch.maxUses) <= 0
          ? null
          : Math.floor(Number(patch.maxUses));
    }
    save();
    return {
      id: target.id,
      label: target.label,
      enabled: target.enabled,
      usageCount: target.usageCount,
      maxUses: target.maxUses,
      createdAt: target.createdAt,
      lastUsedAt: target.lastUsedAt
    };
  };

  const deleteAccessCode = (id: string): boolean => {
    const idx = config.accessCodes.findIndex((c) => c.id === id);
    if (idx === -1) return false;
    config.accessCodes.splice(idx, 1);
    save();
    return true;
  };

  const verifyAndConsumeAccessCode = (rawCode: string): AccessCodeRecord | null => {
    const candidate = String(rawCode || '').trim();
    if (!candidate) return null;
    for (const rec of config.accessCodes) {
      if (!rec.enabled) continue;
      if (rec.maxUses !== null && rec.usageCount >= rec.maxUses) continue;
      if (verifySecretHash(candidate, rec.codeHash)) {
        rec.usageCount += 1;
        rec.lastUsedAt = new Date().toISOString();
        save();
        return rec;
      }
    }
    return null;
  };

  const isAccessCodeStillActive = (id?: string): boolean => {
    if (!id) return false;
    const rec = config.accessCodes.find((c) => c.id === id);
    return Boolean(rec && rec.enabled);
  };

  const updateSettings = (patch: {
    websiteAccessMode?: WebsiteAccessMode;
    maintenanceMessage?: string;
    telegramPopup?: Partial<TelegramPopupConfig>;
  }) => {
    if (
      patch.websiteAccessMode === 'open' ||
      patch.websiteAccessMode === 'access_code_only' ||
      patch.websiteAccessMode === 'maintenance'
    ) {
      config.websiteAccessMode = patch.websiteAccessMode;
    }
    if (typeof patch.maintenanceMessage === 'string' && patch.maintenanceMessage.trim()) {
      config.maintenanceMessage = patch.maintenanceMessage.trim().slice(0, 300);
    }
    if (patch.telegramPopup && typeof patch.telegramPopup === 'object') {
      const tp = patch.telegramPopup;
      if (typeof tp.enabled === 'boolean') config.telegramPopup.enabled = tp.enabled;
      if (typeof tp.title === 'string' && tp.title.trim()) {
        config.telegramPopup.title = tp.title.trim().slice(0, 120);
      }
      if (typeof tp.message === 'string' && tp.message.trim()) {
        config.telegramPopup.message = tp.message.trim().slice(0, 500);
      }
      if (typeof tp.buttonText === 'string' && tp.buttonText.trim()) {
        config.telegramPopup.buttonText = tp.buttonText.trim().slice(0, 48);
      }
      if (typeof tp.telegramUrl === 'string') {
        const safeUrl = sanitizeHttpUrl(tp.telegramUrl, '');
        if (!safeUrl) {
          throw new Error('Telegram URL must start with https:// or http://');
        }
        config.telegramPopup.telegramUrl = safeUrl;
      }
      if (tp.showMode === 'every_login' || tp.showMode === 'once_per_session') {
        config.telegramPopup.showMode = tp.showMode;
      }
      if (Array.isArray(tp.highlights)) {
        config.telegramPopup.highlights = tp.highlights
          .map((h) => String(h || '').trim().slice(0, 120))
          .filter(Boolean)
          .slice(0, 5);
      }
    }
    save();
  };

  const isCourseHidden = (courseId: string): boolean => {
    const clean = String(courseId || '').trim();
    return Boolean(clean && config.hiddenCourseIds.includes(clean));
  };

  const getHiddenCourseIds = (): string[] => [...config.hiddenCourseIds];

  const setCourseHidden = (courseId: string, hidden: boolean): string[] => {
    const clean = String(courseId || '').trim();
    if (!clean) return [...config.hiddenCourseIds];
    const set = new Set(config.hiddenCourseIds);
    if (hidden) set.add(clean);
    else set.delete(clean);
    config.hiddenCourseIds = Array.from(set);
    save();
    return [...config.hiddenCourseIds];
  };

  const buildIdentityKeys = (ids: {
    accountKey?: string;
    userId?: string;
    mobile?: string;
    email?: string;
  }): string[] => {
    const out: string[] = [];
    const phone = normalizePhone(ids.mobile);
    if (phone) out.push(`phone:${phone}`);
    if (ids.email) {
      const em = ids.email.trim().toLowerCase();
      if (em) out.push(`email:${em}`);
    }
    if (ids.userId) {
      const uid = ids.userId.trim();
      if (uid) out.push(`uid:${uid}`);
    }
    if (ids.accountKey) {
      const ak = ids.accountKey.trim();
      if (ak && !out.includes(ak)) out.push(ak);
    }
    return out.filter(isSafeKey);
  };

  const setUserDisplayName = (
    identifiers: { accountKey?: string; userId?: string; mobile?: string; email?: string },
    rawName: string
  ): string => {
    const cleanName = String(rawName || '').trim().slice(0, 60);
    if (!cleanName) return '';
    const keys = buildIdentityKeys(identifiers);
    for (const k of keys) {
      config.userNames[k] = cleanName;
    }
    // Also update matching loginEvent so Admin Panel updates immediately
    const phone = normalizePhone(identifiers.mobile);
    const email = String(identifiers.email || '').trim().toLowerCase();
    for (const ev of config.loginEvents) {
      const evPhone = normalizePhone(ev.mobile);
      const evEmail = String(ev.email || '').trim().toLowerCase();
      if (
        (phone && evPhone === phone) ||
        (email && evEmail === email) ||
        (identifiers.userId && ev.userId === identifiers.userId) ||
        (identifiers.accountKey && ev.accountKey === identifiers.accountKey)
      ) {
        ev.name = cleanName;
      }
    }
    save();
    return cleanName;
  };

  const getUserDisplayName = (identifiers: {
    accountKey?: string;
    userId?: string;
    mobile?: string;
    email?: string;
  }): string => {
    const keys = buildIdentityKeys(identifiers);
    for (const k of keys) {
      const val = config.userNames[k];
      if (val) return val;
    }
    return '';
  };

  const recordLoginEvent = (event: Omit<LoginEventRecord, 'id' | 'timestamp' | 'loginCount'>) => {
    const phone = normalizePhone(event.mobile);
    const email = String(event.email || '').trim().toLowerCase();
    const savedName = getUserDisplayName({
      accountKey: event.accountKey,
      userId: event.userId,
      mobile: event.mobile,
      email: event.email
    });
    const cleanEventName =
      savedName ||
      (event.name && normalizePhone(event.name) !== phone && event.name !== 'Student'
        ? event.name
        : '');

    const nowIso = new Date().toISOString();
    // Deduplicate: update existing record for the same user instead of repeating the same number
    const existingIdx = config.loginEvents.findIndex((ev) => {
      if (event.authMethod === 'access_code' && ev.authMethod === 'access_code') {
        return ev.accountKey === event.accountKey && (ev.name || '') === (cleanEventName || event.name || '');
      }
      const evPhone = normalizePhone(ev.mobile);
      const evEmail = String(ev.email || '').trim().toLowerCase();
      if (phone && evPhone && phone === evPhone) return true;
      if (email && evEmail && email === evEmail) return true;
      if (event.userId && ev.userId && event.userId === ev.userId && !event.userId.startsWith('code:')) {
        return true;
      }
      if (event.accountKey && ev.accountKey && event.accountKey === ev.accountKey && !event.accountKey.startsWith('access_code:')) {
        return true;
      }
      return false;
    });

    if (existingIdx >= 0) {
      const existing = config.loginEvents.splice(existingIdx, 1)[0];
      const updated: LoginEventRecord = {
        ...existing,
        userId: event.userId || existing.userId,
        accountKey: event.accountKey || existing.accountKey,
        mobile: phone || existing.mobile,
        email: email || existing.email,
        name: cleanEventName || existing.name || 'Student',
        authMethod: event.authMethod,
        accessCodeLabel: event.accessCodeLabel || existing.accessCodeLabel,
        unlockedCount: Math.max(event.unlockedCount, existing.unlockedCount || 0),
        loginCount: (existing.loginCount || 1) + 1,
        timestamp: nowIso
      };
      config.loginEvents.unshift(updated);
    } else {
      const rec: LoginEventRecord = {
        ...event,
        mobile: phone || event.mobile,
        email: email || event.email,
        name: cleanEventName || event.name || 'Student',
        id: crypto.randomUUID(),
        loginCount: 1,
        timestamp: nowIso
      };
      config.loginEvents.unshift(rec);
    }

    if (config.loginEvents.length > MAX_LOGIN_EVENTS) {
      config.loginEvents.length = MAX_LOGIN_EVENTS;
    }
    save();
  };

  const getPublicSiteConfig = (totalUnlockedBatches: number) => ({
    websiteAccessMode: config.websiteAccessMode,
    maintenanceMessage: config.maintenanceMessage,
    accessCodeLoginEnabled: hasEnabledAccessCode(),
    telegramPopup: config.telegramPopup,
    totalUnlockedBatches
  });

  const getSafeAccessCodes = () =>
    config.accessCodes.map((c) => ({
      id: c.id,
      label: c.label,
      enabled: c.enabled,
      usageCount: c.usageCount,
      maxUses: c.maxUses,
      createdAt: c.createdAt,
      lastUsedAt: c.lastUsedAt
    }));

  const getConfigSnapshot = () => ({
    websiteAccessMode: config.websiteAccessMode,
    maintenanceMessage: config.maintenanceMessage,
    telegramPopup: config.telegramPopup,
    blockedUsers: config.blockedUsers,
    hiddenCourseIds: config.hiddenCourseIds,
    userNames: config.userNames,
    loginEvents: config.loginEvents,
    accessCodes: getSafeAccessCodes(),
    isUsingEnvPasscode: isUsingEnvPasscode(),
    isUsingEnvAdminPhone: isUsingEnvAdminPhone(),
    adminPhone: getAdminPhone(),
    updatedAt: config.updatedAt
  });

  return {
    isUsingEnvPasscode,
    isUsingEnvAdminPhone,
    getAdminPhone,
    hasAdminPhone,
    setAdminPhone,
    isAdminConfigured,
    requiresAdminSetup,
    verifyAdminPassword,
    verifyAdminLoginTrigger,
    setAdminPassword,
    createAdminToken,
    isAdminTokenValid,
    revokeAdminToken,
    isUserBlocked,
    setUserPermission,
    isCourseHidden,
    getHiddenCourseIds,
    setCourseHidden,
    setUserDisplayName,
    getUserDisplayName,
    hasEnabledAccessCode,
    createAccessCode,
    updateAccessCode,
    deleteAccessCode,
    verifyAndConsumeAccessCode,
    isAccessCodeStillActive,
    updateSettings,
    recordLoginEvent,
    getPublicSiteConfig,
    getSafeAccessCodes,
    getConfigSnapshot
  };
}
