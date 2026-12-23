import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  X,
  Shield,
  Users,
  KeyRound,
  Send,
  Layers,
  Settings,
  LogOut,
  Search,
  RefreshCw,
  CheckCircle,
  AlertCircle,
  Ban,
  Check,
  Plus,
  Trash2,
  Eye,
  Lock,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import type { SiteConfig, TelegramPopupConfig, WebsiteAccessMode } from '../types.ts';

interface AdminUser {
  key: string;
  accountKey: string;
  userId: string;
  name: string;
  mobile: string;
  email: string;
  loginId: string;
  authMethods: string[];
  hasPassword: boolean;
  loginCount?: number;
  unlockedBatches: Array<{ id: string; title: string; thumbnail?: string }>;
  unlockedCount: number;
  activeSessionCount: number;
  blocked: boolean;
  blockedReason?: string;
  lastActiveAt: string;
}

interface AdminAccessCode {
  id: string;
  label: string;
  enabled: boolean;
  usageCount: number;
  maxUses: number | null;
  createdAt: string;
  lastUsedAt?: string;
}

interface AdminUnlockedBatch {
  courseId: string;
  title: string;
  thumbnail?: string;
  unlockedAt: string;
  updatedAt: string;
  accountCount: number;
  isHidden?: boolean;
}

interface AdminCatalogBatch {
  courseId: string;
  title: string;
  thumbnail?: string;
  isUnlocked: boolean;
  isHidden: boolean;
}

interface AdminLoginEvent {
  id: string;
  userId: string;
  name: string;
  mobile: string;
  email: string;
  authMethod: 'otp' | 'password' | 'access_code';
  accessCodeLabel?: string;
  unlockedCount: number;
  loginCount?: number;
  timestamp: string;
}

interface AdminOverviewData {
  stats: {
    totalUsers: number;
    activeSessions: number;
    accessCodeActiveSessions: number;
    totalUnlockedBatches: number;
    hiddenBatchesCount?: number;
    blockedUsers: number;
    totalAccessCodeUses: number;
  };
  users: AdminUser[];
  unlockedBatches: AdminUnlockedBatch[];
  allBatches?: AdminCatalogBatch[];
  config: {
    websiteAccessMode: WebsiteAccessMode;
    maintenanceMessage: string;
    telegramPopup: TelegramPopupConfig;
    hiddenCourseIds?: string[];
    loginEvents: AdminLoginEvent[];
    accessCodes: AdminAccessCode[];
    isUsingEnvPasscode: boolean;
    isUsingEnvAdminPhone?: boolean;
    adminPhone?: string;
    updatedAt: string;
  };
}

type AdminTab = 'overview' | 'users' | 'codes' | 'telegram' | 'batches' | 'settings';

interface AdminPanelProps {
  isOpen: boolean;
  onClose: () => void;
  initialAdminToken?: string;
  onAdminTokenConsumed?: () => void;
  onBatchesChanged?: () => void;
  onSiteConfigUpdated: (config?: SiteConfig) => void;
  onPreviewTelegram: (popup: TelegramPopupConfig) => void;
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  isOpen,
  onClose,
  initialAdminToken,
  onAdminTokenConsumed,
  onBatchesChanged,
  onSiteConfigUpdated,
  onPreviewTelegram
}) => {
  // Keep admin Bearer token strictly in React memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string>('');
  const [requiresSetup, setRequiresSetup] = useState<boolean>(false);
  const [isUsingEnvPasscode, setIsUsingEnvPasscode] = useState<boolean>(false);
  const [isUsingEnvAdminPhone, setIsUsingEnvAdminPhone] = useState<boolean>(false);
  const [checkingStatus, setCheckingStatus] = useState<boolean>(false);

  const [passwordInput, setPasswordInput] = useState<string>('');
  const [confirmSetupPassword, setConfirmSetupPassword] = useState<string>('');
  const [setupPhoneInput, setSetupPhoneInput] = useState<string>('');
  const [authLoading, setAuthLoading] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState<boolean>(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; msg: string } | null>(null);

  // Users search & expand
  const [userSearch, setUserSearch] = useState<string>('');
  const [expandedUserKey, setExpandedUserKey] = useState<string | null>(null);
  const [togglingUserKey, setTogglingUserKey] = useState<string | null>(null);

  // Batches filter & visibility toggle
  const [batchSearch, setBatchSearch] = useState<string>('');
  const [batchFilter, setBatchFilter] = useState<'unlocked' | 'all' | 'hidden'>('unlocked');
  const [togglingBatchId, setTogglingBatchId] = useState<string | null>(null);

  // Access Code creation
  const [newCodeLabel, setNewCodeLabel] = useState<string>('');
  const [newCodeValue, setNewCodeValue] = useState<string>('');
  const [newCodeMaxUses, setNewCodeMaxUses] = useState<string>('');
  const [creatingCode, setCreatingCode] = useState<boolean>(false);

  // Telegram popup draft
  const [tgEnabled, setTgEnabled] = useState<boolean>(true);
  const [tgTitle, setTgTitle] = useState<string>('');
  const [tgMessage, setTgMessage] = useState<string>('');
  const [tgUrl, setTgUrl] = useState<string>('');
  const [tgButtonText, setTgButtonText] = useState<string>('');
  const [tgShowMode, setTgShowMode] = useState<'every_login' | 'once_per_session'>('every_login');
  const [tgHighlightsText, setTgHighlightsText] = useState<string>('');
  const [savingTelegram, setSavingTelegram] = useState<boolean>(false);

  // Website permission draft
  const [accessMode, setAccessMode] = useState<WebsiteAccessMode>('open');
  const [maintenanceMsg, setMaintenanceMsg] = useState<string>('');
  const [adminPhoneDraft, setAdminPhoneDraft] = useState<string>('');
  const [savingAccessMode, setSavingAccessMode] = useState<boolean>(false);

  // Admin password change
  const [currentAdminPw, setCurrentAdminPw] = useState<string>('');
  const [nextAdminPw, setNextAdminPw] = useState<string>('');
  const [changingPw, setChangingPw] = useState<boolean>(false);

  const hydrateDraftsFromConfig = useCallback((cfg: AdminOverviewData['config']) => {
    setAccessMode(cfg.websiteAccessMode);
    setMaintenanceMsg(cfg.maintenanceMessage);
    setAdminPhoneDraft(cfg.adminPhone || '');
    setTgEnabled(cfg.telegramPopup.enabled);
    setTgTitle(cfg.telegramPopup.title);
    setTgMessage(cfg.telegramPopup.message);
    setTgUrl(cfg.telegramPopup.telegramUrl);
    setTgButtonText(cfg.telegramPopup.buttonText);
    setTgShowMode(cfg.telegramPopup.showMode);
    setTgHighlightsText((cfg.telegramPopup.highlights || []).join('\n'));
    setIsUsingEnvPasscode(cfg.isUsingEnvPasscode);
    setIsUsingEnvAdminPhone(Boolean(cfg.isUsingEnvAdminPhone));
  }, []);

  const refreshPublicSiteConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/site/config', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as SiteConfig & { success?: boolean };
        onSiteConfigUpdated({
          websiteAccessMode: data.websiteAccessMode,
          maintenanceMessage: data.maintenanceMessage,
          accessCodeLoginEnabled: data.accessCodeLoginEnabled,
          telegramPopup: data.telegramPopup,
          totalUnlockedBatches: data.totalUnlockedBatches
        });
      }
    } catch {}
  }, [onSiteConfigUpdated]);

  const fetchOverview = useCallback(
    async (token: string) => {
      if (!token) return;
      setLoadingOverview(true);
      try {
        const res = await fetch('/api/admin/overview', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.status === 401) {
          setAdminToken('');
          setOverview(null);
          setNotice({ type: 'info', msg: 'Admin session expired. Please sign in again.' });
          return;
        }
        const data = (await res.json()) as AdminOverviewData & { success?: boolean; msg?: string };
        if (res.ok && data.success) {
          setOverview(data);
          hydrateDraftsFromConfig(data.config);
        } else {
          setNotice({ type: 'error', msg: data.msg || 'Could not load admin dashboard.' });
        }
      } catch {
        setNotice({ type: 'error', msg: 'Network error loading admin dashboard.' });
      } finally {
        setLoadingOverview(false);
      }
    },
    [hydrateDraftsFromConfig]
  );

  // Accept token passed from secret phone + password login trigger
  useEffect(() => {
    if (isOpen && initialAdminToken) {
      setAdminToken(initialAdminToken);
      setRequiresSetup(false);
      onAdminTokenConsumed?.();
    }
  }, [isOpen, initialAdminToken, onAdminTokenConsumed]);

  useEffect(() => {
    if (!isOpen) return;
    setNotice(null);
    let cancelled = false;

    const check = async () => {
      setCheckingStatus(true);
      try {
        const res = await fetch('/api/admin/status', {
          cache: 'no-store',
          headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : {}
        });
        if (!cancelled && res.ok) {
          const data = (await res.json()) as {
            requiresSetup?: boolean;
            isUsingEnvPasscode?: boolean;
            authenticated?: boolean;
          };
          setRequiresSetup(Boolean(data.requiresSetup));
          setIsUsingEnvPasscode(Boolean(data.isUsingEnvPasscode));
          if (data.authenticated && adminToken) {
            await fetchOverview(adminToken);
          } else if (adminToken && !data.authenticated) {
            setAdminToken('');
            setOverview(null);
          }
        }
      } catch {
        if (!cancelled) {
          setNotice({ type: 'error', msg: 'Could not reach admin server.' });
        }
      } finally {
        if (!cancelled) setCheckingStatus(false);
      }
    };

    void check();
    return () => {
      cancelled = true;
    };
  }, [isOpen, adminToken, fetchOverview]);

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput.trim().length < 4) {
      setNotice({ type: 'error', msg: 'Password must be at least 4 characters.' });
      return;
    }
    if (passwordInput !== confirmSetupPassword) {
      setNotice({ type: 'error', msg: 'Both passwords must match.' });
      return;
    }
    setAuthLoading(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: passwordInput.trim(),
          phone: setupPhoneInput.trim() || undefined
        })
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        token?: string;
        msg?: string;
      };
      if (res.ok && data.success && data.token) {
        setRequiresSetup(false);
        setAdminToken(data.token);
        setPasswordInput('');
        setConfirmSetupPassword('');
        setSetupPhoneInput('');
        setNotice({ type: 'success', msg: 'Admin password saved securely and signed in.' });
        await fetchOverview(data.token);
      } else {
        setNotice({ type: 'error', msg: data.msg || 'Could not set admin password.' });
      }
    } catch {
      setNotice({ type: 'error', msg: 'Network error during setup.' });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput) {
      setNotice({ type: 'error', msg: 'Enter your admin password.' });
      return;
    }
    setAuthLoading(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput })
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        token?: string;
        requiresSetup?: boolean;
        msg?: string;
      };
      if (data.requiresSetup) {
        setRequiresSetup(true);
        setNotice({ type: 'info', msg: data.msg || 'Please set your admin password first.' });
        return;
      }
      if (res.ok && data.success && data.token) {
        setAdminToken(data.token);
        setPasswordInput('');
        setNotice({ type: 'success', msg: 'Signed into Admin Panel.' });
        await fetchOverview(data.token);
      } else {
        setNotice({ type: 'error', msg: data.msg || 'Incorrect admin password.' });
      }
    } catch {
      setNotice({ type: 'error', msg: 'Network error during sign in.' });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAdminLogout = async () => {
    if (adminToken) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` }
        });
      } catch {}
    }
    setAdminToken('');
    setOverview(null);
    setNotice({ type: 'info', msg: 'Signed out of Admin Panel.' });
  };

  const handleToggleUserPermission = async (user: AdminUser) => {
    setTogglingUserKey(user.key);
    setNotice(null);
    const nextBlocked = !user.blocked;
    try {
      const res = await fetch('/api/admin/users/permission', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          accountKey: user.accountKey,
          userId: user.userId,
          mobile: user.mobile,
          email: user.email,
          label: user.name || user.mobile || user.email || user.userId,
          blocked: nextBlocked,
          reason: 'Access suspended by administrator.'
        })
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; msg?: string };
      if (res.ok && data.success) {
        setNotice({
          type: 'success',
          msg: nextBlocked
            ? `Blocked ${user.name || user.mobile || user.userId} and ended active sessions.`
            : `Allowed ${user.name || user.mobile || user.userId} to use the website.`
        });
        await fetchOverview(adminToken);
      } else {
        setNotice({ type: 'error', msg: data.msg || 'Could not update user permission.' });
      }
    } catch {
      setNotice({ type: 'error', msg: 'Network error updating user permission.' });
    } finally {
      setTogglingUserKey(null);
    }
  };

  const handleCreateAccessCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCodeValue.trim() || newCodeValue.trim().length < 3) {
      setNotice({ type: 'error', msg: 'Access code must be at least 3 characters.' });
      return;
    }
    setCreatingCode(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/access-codes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          label: newCodeLabel.trim() || 'Student Access Code',
          code: newCodeValue.trim(),
          maxUses: newCodeMaxUses.trim() ? Number(newCodeMaxUses) : null
        })
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; msg?: string };
      if (res.ok && data.success) {
        setNewCodeLabel('');
        setNewCodeValue('');
        setNewCodeMaxUses('');
        setNotice({ type: 'success', msg: 'New access code created and active immediately.' });
        await fetchOverview(adminToken);
        await refreshPublicSiteConfig();
      } else {
        setNotice({ type: 'error', msg: data.msg || 'Could not create access code.' });
      }
    } catch {
      setNotice({ type: 'error', msg: 'Network error creating access code.' });
    } finally {
      setCreatingCode(false);
    }
  };

  const handleToggleAccessCode = async (code: AdminAccessCode) => {
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/access-codes/${encodeURIComponent(code.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({ enabled: !code.enabled })
      });
      if (res.ok) {
        setNotice({
          type: 'success',
          msg: code.enabled
            ? `Disabled "${code.label}" and ended its active guest sessions.`
            : `Enabled "${code.label}".`
        });
        await fetchOverview(adminToken);
        await refreshPublicSiteConfig();
      } else {
        setNotice({ type: 'error', msg: 'Could not update access code.' });
      }
    } catch {
      setNotice({ type: 'error', msg: 'Network error updating access code.' });
    }
  };

  const handleDeleteAccessCode = async (code: AdminAccessCode) => {
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/access-codes/${encodeURIComponent(code.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      if (res.ok) {
        setNotice({ type: 'success', msg: `Deleted access code "${code.label}".` });
        await fetchOverview(adminToken);
        await refreshPublicSiteConfig();
      } else {
        setNotice({ type: 'error', msg: 'Could not delete access code.' });
      }
    } catch {
      setNotice({ type: 'error', msg: 'Network error deleting access code.' });
    }
  };

  const handleSaveTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTelegram(true);
    setNotice(null);
    const highlights = tgHighlightsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 5);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          telegramPopup: {
            enabled: tgEnabled,
            title: tgTitle.trim(),
            message: tgMessage.trim(),
            buttonText: tgButtonText.trim(),
            telegramUrl: tgUrl.trim(),
            showMode: tgShowMode,
            highlights
          }
        })
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; msg?: string };
      if (res.ok && data.success) {
        setNotice({ type: 'success', msg: 'Telegram Join popup updated for all logins.' });
        await fetchOverview(adminToken);
        await refreshPublicSiteConfig();
      } else {
        setNotice({ type: 'error', msg: data.msg || 'Could not save Telegram popup settings.' });
      }
    } catch {
      setNotice({ type: 'error', msg: 'Network error saving Telegram popup.' });
    } finally {
      setSavingTelegram(false);
    }
  };

  const handleSaveAccessMode = async (modeOverride?: WebsiteAccessMode) => {
    const targetMode = modeOverride || accessMode;
    setSavingAccessMode(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          websiteAccessMode: targetMode,
          maintenanceMessage: maintenanceMsg.trim(),
          adminPhone: !isUsingEnvAdminPhone ? adminPhoneDraft.trim() : undefined
        })
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; msg?: string };
      if (res.ok && data.success) {
        setAccessMode(targetMode);
        setNotice({
          type: 'success',
          msg: modeOverride
            ? targetMode === 'open'
              ? 'Website is open for everyone (Access Code + OTP + Password).'
              : targetMode === 'access_code_only'
              ? 'Website switched to Access Code Only mode.'
              : 'Website locked in Maintenance mode.'
            : 'Settings saved successfully.'
        });
        await fetchOverview(adminToken);
        await refreshPublicSiteConfig();
      } else {
        setNotice({ type: 'error', msg: data.msg || 'Could not update website permission.' });
      }
    } catch {
      setNotice({ type: 'error', msg: 'Network error saving website permission.' });
    } finally {
      setSavingAccessMode(false);
    }
  };

  const handleToggleBatchVisibility = async (courseId: string, title: string, hide: boolean) => {
    setTogglingBatchId(courseId);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/batches/visibility', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({ courseId, hidden: hide })
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; msg?: string };
      if (res.ok && data.success) {
        setNotice({
          type: 'success',
          msg: hide
            ? `Removed "${title}" from everyone's view.`
            : `Restored "${title}" so users can see it again.`
        });
        await fetchOverview(adminToken);
        await refreshPublicSiteConfig();
        onBatchesChanged?.();
      } else {
        setNotice({ type: 'error', msg: data.msg || 'Could not update batch visibility.' });
      }
    } catch {
      setNotice({ type: 'error', msg: 'Network error updating batch visibility.' });
    } finally {
      setTogglingBatchId(null);
    }
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nextAdminPw.trim().length < 4) {
      setNotice({ type: 'error', msg: 'New password must be at least 4 characters.' });
      return;
    }
    setChangingPw(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          currentPassword: currentAdminPw,
          newPassword: nextAdminPw.trim()
        })
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; msg?: string };
      if (res.ok && data.success) {
        setCurrentAdminPw('');
        setNextAdminPw('');
        setNotice({ type: 'success', msg: 'Admin password updated successfully.' });
      } else {
        setNotice({ type: 'error', msg: data.msg || 'Could not change admin password.' });
      }
    } catch {
      setNotice({ type: 'error', msg: 'Network error updating password.' });
    } finally {
      setChangingPw(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const list = overview?.users || [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.mobile.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.loginId.toLowerCase().includes(q) ||
        u.userId.toLowerCase().includes(q) ||
        u.unlockedBatches.some((b) => b.title.toLowerCase().includes(q))
    );
  }, [overview?.users, userSearch]);

  const filteredBatches = useMemo(() => {
    const source: AdminCatalogBatch[] =
      overview?.allBatches && overview.allBatches.length > 0
        ? overview.allBatches
        : (overview?.unlockedBatches || []).map((b) => ({
            courseId: b.courseId,
            title: b.title,
            thumbnail: b.thumbnail,
            isUnlocked: true,
            isHidden: Boolean(b.isHidden)
          }));
    const q = batchSearch.trim().toLowerCase();
    return source.filter((b) => {
      if (batchFilter === 'unlocked' && (!b.isUnlocked || b.isHidden)) return false;
      if (batchFilter === 'hidden' && !b.isHidden) return false;
      if (q && !b.title.toLowerCase().includes(q) && !b.courseId.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [overview?.allBatches, overview?.unlockedBatches, batchFilter, batchSearch]);

  if (!isOpen) return null;

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <Shield className="w-4 h-4" /> },
    { id: 'users', label: 'Users', icon: <Users className="w-4 h-4" /> },
    { id: 'codes', label: 'Access Codes', icon: <KeyRound className="w-4 h-4" /> },
    { id: 'telegram', label: 'Telegram Popup', icon: <Send className="w-4 h-4" /> },
    { id: 'batches', label: 'Batches', icon: <Layers className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> }
  ];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 bg-[#03050c]/88 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Control Panel"
    >
      <div className="absolute inset-0" onClick={onClose} />

      <div
        className={`relative z-10 panel-3d rounded-3xl overflow-hidden flex flex-col ${
          adminToken ? 'w-full max-w-6xl h-[92vh]' : 'w-full max-w-md'
        }`}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-white/10 bg-[#0d142b]/80 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-b from-amber-400 to-orange-600 text-[#231002] flex items-center justify-center border border-amber-200/60 shadow-[0_3px_0_#7c2d12] shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-white truncate font-heading">
                Admin Control Panel
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {adminToken
                  ? 'Users, permissions, access codes, Telegram popup & batches'
                  : requiresSetup
                  ? 'First-time admin password setup'
                  : 'Protected administrator access'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {adminToken && (
              <>
                <button
                  type="button"
                  onClick={() => void fetchOverview(adminToken)}
                  disabled={loadingOverview}
                  className="btn-3d btn-3d-slate px-3 py-2 rounded-xl text-xs"
                  title="Refresh data"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={handleAdminLogout}
                  className="btn-3d btn-3d-rose px-3 py-2 rounded-xl text-xs"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="btn-3d btn-3d-slate !p-2 rounded-xl"
              aria-label="Close Admin Panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Notice banner */}
        {notice && (
          <div className="px-5 sm:px-6 pt-3 shrink-0">
            <div
              className={`px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2 border ${
                notice.type === 'error'
                  ? 'bg-rose-500/15 text-rose-200 border-rose-400/35'
                  : notice.type === 'success'
                  ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/35'
                  : 'bg-sky-500/15 text-sky-200 border-sky-400/35'
              }`}
            >
              {notice.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{notice.msg}</span>
            </div>
          </div>
        )}

        {/* Auth Gate (Setup or Login) */}
        {!adminToken ? (
          <div className="p-6">
            {checkingStatus ? (
              <div className="py-10 text-center text-sm text-slate-300">Checking admin access...</div>
            ) : requiresSetup ? (
              <form onSubmit={handleAdminSetup} className="space-y-4">
                <p className="text-sm text-slate-300 leading-relaxed">
                  Create your administrator password to unlock the panel. Once saved, it is hashed securely on the server and this setup locks automatically.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    New Admin Password
                  </label>
                  <input
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Choose admin password"
                    autoFocus
                    className="input-3d w-full rounded-xl px-4 py-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Admin Trigger Mobile Number (Optional)
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={setupPhoneInput}
                    onChange={(e) => setSetupPhoneInput(e.target.value)}
                    placeholder="10-digit mobile for secret login"
                    className="input-3d w-full rounded-xl px-4 py-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Confirm Admin Password
                  </label>
                  <input
                    type="password"
                    value={confirmSetupPassword}
                    onChange={(e) => setConfirmSetupPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="input-3d w-full rounded-xl px-4 py-3 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="btn-3d btn-3d-amber w-full py-3 px-4 rounded-xl text-sm"
                >
                  <Lock className="w-4 h-4" />
                  <span>{authLoading ? 'Saving...' : 'Save & Open Admin Panel'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleAdminLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Admin Password
                  </label>
                  <input
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Enter admin password"
                    autoFocus
                    className="input-3d w-full rounded-xl px-4 py-3 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="btn-3d btn-3d-amber w-full py-3 px-4 rounded-xl text-sm"
                >
                  <Shield className="w-4 h-4" />
                  <span>{authLoading ? 'Verifying...' : 'Unlock Admin Panel'}</span>
                </button>
              </form>
            )}
          </div>
        ) : (
          /* Main Authenticated Admin Workspace */
          <div className="flex-1 min-h-0 flex flex-col">
            {/* Tab Navigation */}
            <div className="px-4 sm:px-6 pt-3 pb-3 border-b border-white/10 flex items-center gap-2 overflow-x-auto hide-scroll shrink-0">
              {navItems.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`btn-3d px-3.5 py-2 rounded-xl text-xs whitespace-nowrap shrink-0 ${
                    activeTab === tab.id ? 'btn-3d-blue' : 'btn-3d-slate'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-6">
              {overview && !isUsingEnvAdminPhone && !overview.config.adminPhone && activeTab !== 'settings' && (
                <div className="rounded-2xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-amber-100 leading-relaxed">
                    <span className="font-bold text-amber-300">Admin Trigger Number not set yet:</span>{' '}
                    Save your 10-digit mobile number in Settings (or add <span className="font-mono font-semibold">ADMIN_PHONE</span> in Settings → Secrets) to lock Admin login to your number only.
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className="btn-3d btn-3d-amber px-3.5 py-2 rounded-xl text-xs whitespace-nowrap shrink-0"
                  >
                    Set Number
                  </button>
                </div>
              )}
              {activeTab === 'overview' && (
                <>
                  {/* KPI Grid */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <div className="panel-3d rounded-2xl p-4">
                      <p className="text-xs font-medium text-slate-400">Logged-in Users</p>
                      <p className="text-2xl sm:text-3xl font-bold text-white tabular-nums mt-1">
                        {overview?.stats.totalUsers ?? 0}
                      </p>
                    </div>
                    <div className="panel-3d rounded-2xl p-4">
                      <p className="text-xs font-medium text-slate-400">Active Sessions</p>
                      <p className="text-2xl sm:text-3xl font-bold text-emerald-300 tabular-nums mt-1">
                        {overview?.stats.activeSessions ?? 0}
                      </p>
                    </div>
                    <div className="panel-3d rounded-2xl p-4">
                      <p className="text-xs font-medium text-slate-400">Unlocked Batches</p>
                      <p className="text-2xl sm:text-3xl font-bold text-sky-300 tabular-nums mt-1">
                        {overview?.stats.totalUnlockedBatches ?? 0}
                      </p>
                    </div>
                    <div className="panel-3d rounded-2xl p-4">
                      <p className="text-xs font-medium text-slate-400">Access Code Logins</p>
                      <p className="text-2xl sm:text-3xl font-bold text-amber-300 tabular-nums mt-1">
                        {overview?.stats.totalAccessCodeUses ?? 0}
                      </p>
                    </div>
                  </div>

                  {/* Quick Website Permission Control */}
                  <div className="panel-3d rounded-2xl p-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                      <div>
                        <h3 className="text-base font-bold text-white font-heading">
                          Website Access Permission
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Control who can enter and use the website right now.
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-amber-300">
                        {overview?.stats.blockedUsers ?? 0} blocked user(s)
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        disabled={savingAccessMode}
                        onClick={() => void handleSaveAccessMode('open')}
                        className={`btn-3d px-4 py-2.5 rounded-xl text-xs ${
                          accessMode === 'open' ? 'btn-3d-emerald' : 'btn-3d-slate'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Open for Everyone</span>
                      </button>
                      <button
                        type="button"
                        disabled={savingAccessMode}
                        onClick={() => void handleSaveAccessMode('access_code_only')}
                        className={`btn-3d px-4 py-2.5 rounded-xl text-xs ${
                          accessMode === 'access_code_only' ? 'btn-3d-amber' : 'btn-3d-slate'
                        }`}
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Access Code Only</span>
                      </button>
                      <button
                        type="button"
                        disabled={savingAccessMode}
                        onClick={() => void handleSaveAccessMode('maintenance')}
                        className={`btn-3d px-4 py-2.5 rounded-xl text-xs ${
                          accessMode === 'maintenance' ? 'btn-3d-rose' : 'btn-3d-slate'
                        }`}
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Lock Website (Maintenance)</span>
                      </button>
                    </div>
                  </div>

                  {/* Recent Login Activity */}
                  <div className="panel-3d rounded-2xl p-5">
                    <h3 className="text-base font-bold text-white mb-3 font-heading">
                      Recent Login Activity
                    </h3>
                    {(overview?.config.loginEvents || []).length === 0 ? (
                      <p className="text-sm text-slate-400">No login activity recorded yet.</p>
                    ) : (
                      <div className="divide-y divide-white/10">
                        {(overview?.config.loginEvents || []).slice(0, 15).map((ev) => (
                          <div
                            key={ev.id}
                            className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-white">{ev.name || 'Student'}</span>
                              {ev.mobile && ev.mobile !== ev.name && (
                                <>
                                  <span className="text-slate-400 mx-2">·</span>
                                  <span className="text-slate-300 font-mono text-xs">{ev.mobile}</span>
                                </>
                              )}
                              {!ev.mobile && (ev.email || ev.accessCodeLabel) && (
                                <>
                                  <span className="text-slate-400 mx-2">·</span>
                                  <span className="text-slate-300 font-mono text-xs">
                                    {ev.email || ev.accessCodeLabel}
                                  </span>
                                </>
                              )}
                            </div>
                            <div className="text-xs text-slate-400 flex items-center gap-2 shrink-0">
                              <span>
                                {ev.authMethod === 'access_code'
                                  ? `Access Code (${ev.accessCodeLabel || 'Shared'})`
                                  : ev.authMethod === 'password'
                                  ? 'Password se'
                                  : 'OTP se'}
                              </span>
                              {ev.loginCount && ev.loginCount > 1 && (
                                <>
                                  <span>·</span>
                                  <span className="text-sky-300 tabular-nums">{ev.loginCount}x</span>
                                </>
                              )}
                              <span>·</span>
                              <span className="tabular-nums">{ev.unlockedCount} batches</span>
                              <span>·</span>
                              <span className="tabular-nums">{formatDateTime(ev.timestamp)}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {activeTab === 'users' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search name, mobile, email, ID or batch..."
                        className="input-3d w-full rounded-xl pl-10 pr-4 py-2.5 text-sm"
                      />
                    </div>
                    <p className="text-xs text-slate-400">
                      Passwords are never displayed here for account safety; saved password status is shown below.
                    </p>
                  </div>

                  {filteredUsers.length === 0 ? (
                    <div className="panel-3d rounded-2xl p-8 text-center text-sm text-slate-400">
                      No matching users found.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredUsers.map((user) => {
                        const isExpanded = expandedUserKey === user.key;
                        return (
                          <div key={user.key} className="panel-3d rounded-2xl p-4">
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center flex-wrap gap-2">
                                  <span className="text-sm font-bold text-white">
                                    {user.name || 'Student'}
                                  </span>
                                  <span className="text-xs text-slate-400">·</span>
                                  <span className="text-xs font-mono text-sky-300">
                                    {user.mobile || user.email || user.loginId || user.userId}
                                  </span>
                                  {user.blocked && (
                                    <span className="text-xs font-semibold text-rose-300">
                                      · Blocked
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                                  <span>
                                    Login:{' '}
                                    <strong className="text-slate-200">
                                      {user.authMethods.length > 0
                                        ? user.authMethods.join(', ')
                                        : 'OTP se'}
                                    </strong>
                                  </span>
                                  <span>·</span>
                                  <span>
                                    Password:{' '}
                                    <strong className={user.hasPassword ? 'text-amber-200' : 'text-emerald-300'}>
                                      {user.hasPassword ? 'Protected (Hidden)' : 'OTP se'}
                                    </strong>
                                  </span>
                                  {user.loginCount && user.loginCount > 1 && (
                                    <>
                                      <span>·</span>
                                      <span className="tabular-nums">{user.loginCount} logins</span>
                                    </>
                                  )}
                                  <span>·</span>
                                  <span className="tabular-nums">
                                    {user.unlockedCount} batch(es)
                                  </span>
                                  <span>·</span>
                                  <span className="tabular-nums">
                                    Last: {formatDateTime(user.lastActiveAt)}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedUserKey(isExpanded ? null : user.key)
                                  }
                                  className="btn-3d btn-3d-slate px-3 py-2 rounded-xl text-xs"
                                >
                                  {isExpanded ? (
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  )}
                                  <span>Batches ({user.unlockedCount})</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={togglingUserKey === user.key}
                                  onClick={() => void handleToggleUserPermission(user)}
                                  className={`btn-3d px-3.5 py-2 rounded-xl text-xs ${
                                    user.blocked ? 'btn-3d-emerald' : 'btn-3d-rose'
                                  }`}
                                >
                                  {user.blocked ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Allow Access</span>
                                    </>
                                  ) : (
                                    <>
                                      <Ban className="w-3.5 h-3.5" />
                                      <span>Block User</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>

                            {isExpanded && (
                              <div className="mt-4 pt-3 border-t border-white/10">
                                {user.unlockedBatches.length === 0 ? (
                                  <p className="text-xs text-slate-400">
                                    No purchased batches synced yet for this user.
                                  </p>
                                ) : (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                    {user.unlockedBatches.map((b) => (
                                      <div
                                        key={b.id}
                                        className="flex items-center gap-2.5 p-2 rounded-xl bg-white/[0.04] border border-white/10"
                                      >
                                        {b.thumbnail ? (
                                          <img
                                            src={b.thumbnail}
                                            alt={b.title}
                                            className="w-14 h-9 rounded-lg object-cover shrink-0"
                                            referrerPolicy="no-referrer"
                                          />
                                        ) : null}
                                        <div className="min-w-0">
                                          <p className="text-xs font-semibold text-white truncate">
                                            {b.title}
                                          </p>
                                          <p className="text-[11px] font-mono text-slate-400">
                                            ID: {b.id}
                                          </p>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'codes' && (
                <div className="space-y-5">
                  <form onSubmit={handleCreateAccessCode} className="panel-3d rounded-2xl p-5 space-y-4">
                    <div>
                      <h3 className="text-base font-bold text-white font-heading">
                        Create Access Code
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Anyone with an active code can enter directly without phone number, OTP, or password and access all unlocked batches.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                          Label / Batch Group
                        </label>
                        <input
                          type="text"
                          value={newCodeLabel}
                          onChange={(e) => setNewCodeLabel(e.target.value)}
                          placeholder="e.g. VIP Group Code"
                          className="input-3d w-full rounded-xl px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                          Access Code
                        </label>
                        <input
                          type="text"
                          value={newCodeValue}
                          onChange={(e) => setNewCodeValue(e.target.value)}
                          placeholder="e.g. RWA2026"
                          className="input-3d w-full rounded-xl px-3.5 py-2.5 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                          Max Uses (Optional)
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={newCodeMaxUses}
                          onChange={(e) => setNewCodeMaxUses(e.target.value)}
                          placeholder="Unlimited"
                          className="input-3d w-full rounded-xl px-3.5 py-2.5 text-sm tabular-nums"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={creatingCode}
                      className="btn-3d btn-3d-emerald px-5 py-2.5 rounded-xl text-sm"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{creatingCode ? 'Creating...' : 'Create Access Code'}</span>
                    </button>
                  </form>

                  <div className="panel-3d rounded-2xl p-5">
                    <h3 className="text-base font-bold text-white mb-3 font-heading">
                      Active &amp; Saved Access Codes
                    </h3>
                    {(overview?.config.accessCodes || []).length === 0 ? (
                      <p className="text-sm text-slate-400">
                        No access codes created yet. Create one above so users can enter without OTP login.
                      </p>
                    ) : (
                      <div className="divide-y divide-white/10">
                        {(overview?.config.accessCodes || []).map((code) => (
                          <div
                            key={code.id}
                            className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-white">{code.label}</p>
                              <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                                {code.enabled ? 'Enabled' : 'Disabled'} · Used {code.usageCount}
                                {code.maxUses ? ` / ${code.maxUses}` : ' times'} · Created{' '}
                                {formatDateTime(code.createdAt)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleToggleAccessCode(code)}
                                className={`btn-3d px-3 py-2 rounded-xl text-xs ${
                                  code.enabled ? 'btn-3d-amber' : 'btn-3d-emerald'
                                }`}
                              >
                                <span>{code.enabled ? 'Disable' : 'Enable'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteAccessCode(code)}
                                className="btn-3d btn-3d-rose !p-2 rounded-xl"
                                aria-label={`Delete ${code.label}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'telegram' && (
                <form onSubmit={handleSaveTelegram} className="panel-3d rounded-2xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-white font-heading">
                        Telegram Join Popup Message
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Shown automatically right after users sign in (OTP, Password, or Access Code).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onPreviewTelegram({
                          enabled: true,
                          title: tgTitle,
                          message: tgMessage,
                          buttonText: tgButtonText,
                          telegramUrl: tgUrl,
                          showMode: tgShowMode,
                          highlights: tgHighlightsText
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean)
                        })
                      }
                      className="btn-3d btn-3d-slate px-4 py-2 rounded-xl text-xs"
                    >
                      <Eye className="w-4 h-4" />
                      <span>Preview Popup</span>
                    </button>
                  </div>

                  <label className="flex items-center gap-3 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={tgEnabled}
                      onChange={(e) => setTgEnabled(e.target.checked)}
                      className="w-4 h-4 accent-sky-500"
                    />
                    <span className="text-sm font-semibold text-white">
                      Show Telegram popup after login
                    </span>
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Popup Title
                      </label>
                      <input
                        type="text"
                        value={tgTitle}
                        onChange={(e) => setTgTitle(e.target.value)}
                        className="input-3d w-full rounded-xl px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Button Text
                      </label>
                      <input
                        type="text"
                        value={tgButtonText}
                        onChange={(e) => setTgButtonText(e.target.value)}
                        className="input-3d w-full rounded-xl px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Telegram Channel Link
                      </label>
                      <input
                        type="url"
                        value={tgUrl}
                        onChange={(e) => setTgUrl(e.target.value)}
                        placeholder="https://t.me/yourchannel"
                        className="input-3d w-full rounded-xl px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Popup Frequency
                      </label>
                      <select
                        value={tgShowMode}
                        onChange={(e) =>
                          setTgShowMode(
                            e.target.value === 'once_per_session'
                              ? 'once_per_session'
                              : 'every_login'
                          )
                        }
                        className="input-3d w-full rounded-xl px-3.5 py-2.5 text-sm"
                      >
                        <option value="every_login">Show on every login</option>
                        <option value="once_per_session">Show once per session</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Custom Message
                    </label>
                    <textarea
                      rows={3}
                      value={tgMessage}
                      onChange={(e) => setTgMessage(e.target.value)}
                      className="input-3d w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Highlight Points (one per line)
                    </label>
                    <textarea
                      rows={3}
                      value={tgHighlightsText}
                      onChange={(e) => setTgHighlightsText(e.target.value)}
                      className="input-3d w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingTelegram}
                    className="btn-3d btn-3d-blue px-5 py-2.5 rounded-xl text-sm"
                  >
                    <Send className="w-4 h-4" />
                    <span>{savingTelegram ? 'Saving...' : 'Save Telegram Popup'}</span>
                  </button>
                </form>
              )}

              {activeTab === 'batches' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-white font-heading">
                        Manage Batches ({filteredBatches.length})
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Remove (hide) any batch you don&apos;t want users to see. You can restore hidden batches anytime.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setBatchFilter('unlocked')}
                        className={`btn-3d px-3 py-1.5 rounded-xl text-xs ${
                          batchFilter === 'unlocked' ? 'btn-3d-emerald' : 'btn-3d-slate'
                        }`}
                      >
                        Unlocked ({overview?.stats.totalUnlockedBatches ?? 0})
                      </button>
                      <button
                        type="button"
                        onClick={() => setBatchFilter('all')}
                        className={`btn-3d px-3 py-1.5 rounded-xl text-xs ${
                          batchFilter === 'all' ? 'btn-3d-blue' : 'btn-3d-slate'
                        }`}
                      >
                        All Batches
                      </button>
                      <button
                        type="button"
                        onClick={() => setBatchFilter('hidden')}
                        className={`btn-3d px-3 py-1.5 rounded-xl text-xs ${
                          batchFilter === 'hidden' ? 'btn-3d-rose' : 'btn-3d-slate'
                        }`}
                      >
                        Removed ({overview?.stats.hiddenBatchesCount ?? 0})
                      </button>
                    </div>
                  </div>

                  <div className="relative max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={batchSearch}
                      onChange={(e) => setBatchSearch(e.target.value)}
                      placeholder="Search batch title or ID..."
                      className="input-3d w-full rounded-xl pl-10 pr-4 py-2.5 text-sm"
                    />
                  </div>

                  {filteredBatches.length === 0 ? (
                    <div className="panel-3d rounded-2xl p-8 text-center text-sm text-slate-400">
                      {batchFilter === 'hidden'
                        ? 'No batches are currently removed.'
                        : 'No matching batches found.'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {filteredBatches.map((batch) => (
                        <div
                          key={batch.courseId}
                          className={`panel-3d rounded-2xl overflow-hidden flex flex-col ${
                            batch.isHidden ? 'opacity-75 ring-1 ring-rose-500/40' : ''
                          }`}
                        >
                          {batch.thumbnail ? (
                            <img
                              src={batch.thumbnail}
                              alt={batch.title}
                              className="w-full aspect-[16/9] object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ) : null}
                          <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                            <div>
                              <h4 className="text-sm font-bold text-white leading-snug">
                                {batch.title}
                              </h4>
                              <p className="text-xs text-slate-400 tabular-nums mt-1">
                                ID: {batch.courseId}
                                {batch.isUnlocked ? ' · Unlocked' : ''}
                                {batch.isHidden ? ' · Hidden from everyone' : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={togglingBatchId === batch.courseId}
                              onClick={() =>
                                void handleToggleBatchVisibility(
                                  batch.courseId,
                                  batch.title,
                                  !batch.isHidden
                                )
                              }
                              className={`btn-3d w-full py-2 px-3 rounded-xl text-xs ${
                                batch.isHidden ? 'btn-3d-emerald' : 'btn-3d-rose'
                              }`}
                            >
                              {batch.isHidden ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Restore Batch</span>
                                </>
                              ) : (
                                <>
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Remove from Website</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'settings' && (
                <div className="space-y-5">
                  <div className="panel-3d rounded-2xl p-5 space-y-4">
                    <h3 className="text-base font-bold text-white font-heading">
                      Maintenance &amp; Global Access Message
                    </h3>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Website Access Mode
                      </label>
                      <select
                        value={accessMode}
                        onChange={(e) => {
                          const v = e.target.value;
                          setAccessMode(
                            v === 'access_code_only' || v === 'maintenance' ? v : 'open'
                          );
                        }}
                        className="input-3d w-full max-w-sm rounded-xl px-3.5 py-2.5 text-sm"
                      >
                        <option value="open">Open (Access Code + OTP + Password)</option>
                        <option value="access_code_only">Access Code Only</option>
                        <option value="maintenance">Maintenance Lock (Block Everyone)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Maintenance / Lock Message
                      </label>
                      <textarea
                        rows={2}
                        value={maintenanceMsg}
                        onChange={(e) => setMaintenanceMsg(e.target.value)}
                        className="input-3d w-full rounded-xl px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Admin Login Trigger Mobile Number
                      </label>
                      {isUsingEnvAdminPhone ? (
                        <p className="text-xs text-amber-200">
                          Managed via ADMIN_PHONE environment secret in Settings → Secrets.
                        </p>
                      ) : (
                        <input
                          type="tel"
                          inputMode="numeric"
                          value={adminPhoneDraft}
                          onChange={(e) => setAdminPhoneDraft(e.target.value)}
                          placeholder="10-digit mobile number"
                          className="input-3d w-full max-w-sm rounded-xl px-3.5 py-2.5 text-sm font-mono"
                        />
                      )}
                      <p className="text-xs text-slate-400 mt-1">
                        Entering this number with your Admin Password on the Login screen opens the Admin Panel directly. Entering your real RWA password logs you in normally.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={savingAccessMode}
                      onClick={() => void handleSaveAccessMode()}
                      className="btn-3d btn-3d-blue px-5 py-2.5 rounded-xl text-sm"
                    >
                      <Check className="w-4 h-4" />
                      <span>{savingAccessMode ? 'Saving...' : 'Save Access Settings'}</span>
                    </button>
                  </div>

                  <div className="panel-3d rounded-2xl p-5 space-y-4">
                    <h3 className="text-base font-bold text-white font-heading">
                      Change Admin Password
                    </h3>
                    {isUsingEnvPasscode ? (
                      <p className="text-sm text-amber-200">
                        Admin password is currently overridden by the server environment secret (ADMIN_PASSCODE). Update it in Settings → Secrets to change it.
                      </p>
                    ) : (
                      <form onSubmit={handleChangeAdminPassword} className="space-y-3 max-w-sm">
                        <input
                          type="password"
                          value={currentAdminPw}
                          onChange={(e) => setCurrentAdminPw(e.target.value)}
                          placeholder="Current password"
                          className="input-3d w-full rounded-xl px-3.5 py-2.5 text-sm"
                        />
                        <input
                          type="password"
                          value={nextAdminPw}
                          onChange={(e) => setNextAdminPw(e.target.value)}
                          placeholder="New password"
                          className="input-3d w-full rounded-xl px-3.5 py-2.5 text-sm"
                        />
                        <button
                          type="submit"
                          disabled={changingPw}
                          className="btn-3d btn-3d-amber px-5 py-2.5 rounded-xl text-sm"
                        >
                          <Lock className="w-4 h-4" />
                          <span>{changingPw ? 'Updating...' : 'Update Password'}</span>
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
