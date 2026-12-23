import React, { useState, useEffect } from 'react';
import {
  X,
  LogIn,
  LogOut,
  RefreshCw,
  CheckCircle,
  AlertCircle,
  Smartphone,
  KeyRound,
  User,
  Lock,
  Eye,
  EyeOff,
  Shield,
  Ticket
} from 'lucide-react';
import type { Batch, SiteConfig, UserSession } from '../types.ts';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  required?: boolean;
  session: UserSession | null;
  enrolledCount: number;
  localEnrolledIds: string[];
  localBatches?: Batch[];
  onLoginSuccess: (payload: {
    session: UserSession;
    enrolledIds: string[];
    unlockedIds?: string[];
    syncedBatches: Batch[];
    unlockedBatches?: Batch[];
    catalogBatches?: Batch[];
  }) => void;
  onSyncNow: () => Promise<void>;
  onLogout: () => Promise<void>;
  siteConfig?: SiteConfig | null;
  onOpenAdminPanel?: () => void;
  onAdminLoginSuccess?: (adminToken: string) => void;
  onEditName?: () => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  required = false,
  session,
  enrolledCount,
  localEnrolledIds,
  onLoginSuccess,
  onSyncNow,
  onLogout,
  siteConfig,
  onOpenAdminPanel,
  onAdminLoginSuccess,
  onEditName
}) => {
  const accessCodeAvailable = Boolean(
    siteConfig?.accessCodeLoginEnabled || siteConfig?.websiteAccessMode === 'access_code_only'
  );
  const accessCodeOnly = siteConfig?.websiteAccessMode === 'access_code_only';
  const isMaintenance = siteConfig?.websiteAccessMode === 'maintenance';

  const [loginMode, setLoginMode] = useState<'code' | 'otp' | 'password'>(
    accessCodeAvailable ? 'code' : 'otp'
  );
  const [accessCode, setAccessCode] = useState('');
  const [guestName, setGuestName] = useState('');
  const [loggingInCode, setLoggingInCode] = useState(false);
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [otpRequestId, setOtpRequestId] = useState('');
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [loggingInPassword, setLoggingInPassword] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [status, setStatus] = useState<{ type: 'info' | 'success' | 'error'; msg: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStatus(null);
      setResetToken(null);
      setNewPassword('');
      if (session?.mobile) {
        setMobile(session.mobile);
      } else {
        try {
          const lastMobile = localStorage.getItem('rwa_last_mobile');
          if (lastMobile) setMobile((prev) => prev || lastMobile);
        } catch {}
      }
    }
  }, [isOpen, session?.mobile]);

  useEffect(() => {
    if (accessCodeOnly && loginMode !== 'code') {
      setLoginMode('code');
    } else if (accessCodeAvailable && loginMode === 'otp' && !mobile) {
      setLoginMode('code');
    } else if (!accessCodeAvailable && loginMode === 'code') {
      setLoginMode('otp');
    }
  }, [accessCodeAvailable, accessCodeOnly]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isOpen) return null;

  const handleModeSwitch = (mode: 'code' | 'otp' | 'password') => {
    setLoginMode(mode);
    setResetToken(null);
    setNewPassword('');
    setStatus(null);
  };

  const handleAccessCodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = accessCode.trim();
    if (!trimmedCode) {
      setStatus({ type: 'error', msg: 'Please enter the access code.' });
      return;
    }
    setLoggingInCode(true);
    setStatus({ type: 'info', msg: 'Checking access code and unlocking batches...' });
    try {
      const res = await fetch('/api/auth/access_code_login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: trimmedCode,
          name: guestName.trim() || undefined
        })
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        msg?: string;
        session?: UserSession;
        enrolledIds?: string[];
        unlockedIds?: string[];
        syncedBatches?: Batch[];
        unlockedBatches?: Batch[];
        catalogBatches?: Batch[];
      };
      if (res.ok && data.success && data.session) {
        onLoginSuccess({
          session: data.session,
          enrolledIds: Array.isArray(data.enrolledIds) ? data.enrolledIds : [],
          unlockedIds: Array.isArray(data.unlockedIds) ? data.unlockedIds : [],
          syncedBatches: Array.isArray(data.syncedBatches) ? data.syncedBatches : [],
          unlockedBatches: Array.isArray(data.unlockedBatches) ? data.unlockedBatches : [],
          catalogBatches: Array.isArray(data.catalogBatches) ? data.catalogBatches : undefined
        });
        setAccessCode('');
        setStatus({ type: 'success', msg: 'Access granted! Opening your batches...' });
        if (!required) setTimeout(() => onClose(), 400);
      } else {
        setStatus({ type: 'error', msg: data.msg || 'Invalid or disabled access code.' });
      }
    } catch {
      setStatus({ type: 'error', msg: 'Network error while verifying access code.' });
    } finally {
      setLoggingInCode(false);
    }
  };

  const handleSendOtp = async () => {
    const raw = mobile.trim();
    const cleaned = raw.replace(/\D+/g, '');
    const isEmail = raw.includes('@');
    const identifier = isEmail ? raw : cleaned.slice(-10);

    if (!identifier || (!isEmail && identifier.length < 10)) {
      setStatus({ type: 'error', msg: 'Please enter a valid 10-digit mobile number or email.' });
      return;
    }

    setSendingOtp(true);
    setResetToken(null);
    setStatus({ type: 'info', msg: 'Sending OTP via Rojgar With Ankit...' });
    try {
      const res = await fetch(`/api/auth/send_otp?mobile=${encodeURIComponent(identifier)}`);
      const data = (await res.json().catch(() => ({}))) as {
        state?: number;
        success?: boolean;
        otpRequestId?: string;
        msg?: string;
        error?: string;
      };

      if (res.ok && (data.state === 200 || data.success !== false)) {
        if (data.otpRequestId) setOtpRequestId(data.otpRequestId);
        setStatus({ type: 'success', msg: data.msg || 'OTP sent successfully. Check your messages.' });
      } else {
        setStatus({ type: 'error', msg: data.msg || data.error || 'Could not send OTP.' });
      }
    } catch {
      setStatus({ type: 'error', msg: 'Network error while sending OTP.' });
    } finally {
      setSendingOtp(false);
    }
  };

  const handleCompletePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetToken || !newPassword.trim()) {
      setStatus({ type: 'error', msg: 'Please enter a new password to complete login.' });
      return;
    }

    setVerifying(true);
    setStatus({ type: 'info', msg: 'Updating password and syncing your RWA batches...' });
    try {
      const res = await fetch('/api/auth/complete_password_reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resetToken,
          newPassword: newPassword.trim(),
          identifier: mobile.trim(),
          localEnrolledIds
        })
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        msg?: string;
        session?: UserSession;
        enrolledIds?: string[];
        unlockedIds?: string[];
        syncedBatches?: Batch[];
        catalogBatches?: Batch[];
      };

      if (res.ok && data.success && data.session) {
        onLoginSuccess({
          session: data.session,
          enrolledIds: Array.isArray(data.enrolledIds) ? data.enrolledIds : [],
          unlockedIds: Array.isArray(data.unlockedIds) ? data.unlockedIds : [],
          syncedBatches: Array.isArray(data.syncedBatches) ? data.syncedBatches : [],
          catalogBatches: Array.isArray(data.catalogBatches) ? data.catalogBatches : undefined
        });
        setOtp('');
        setOtpRequestId('');
        setResetToken(null);
        setNewPassword('');
        setStatus({ type: 'success', msg: 'Logged in & RWA batches synced!' });
        if (!required) setTimeout(() => onClose(), 450);
      } else {
        setStatus({ type: 'error', msg: data.msg || 'Could not complete password update.' });
      }
    } catch {
      setStatus({ type: 'error', msg: 'Network error while updating password.' });
    } finally {
      setVerifying(false);
    }
  };

  const handleVerifyLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = mobile.trim();
    const cleaned = raw.replace(/\D+/g, '');
    const isEmail = raw.includes('@');
    const identifier = isEmail ? raw : cleaned.slice(-10);
    const cleanedOtp = otp.trim();

    if (!identifier || (!isEmail && identifier.length < 10) || !cleanedOtp) {
      setStatus({ type: 'error', msg: 'Both mobile number / email and OTP are required.' });
      return;
    }

    setVerifying(true);
    setStatus({ type: 'info', msg: 'Verifying login and syncing your Rojgar With Ankit batches...' });
    try {
      const res = await fetch('/api/auth/verify_login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobile: identifier,
          identifier,
          otp: cleanedOtp,
          otpRequestId: otpRequestId || undefined,
          localEnrolledIds
        })
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        needsPasswordReset?: boolean;
        resetToken?: string;
        msg?: string;
        session?: UserSession;
        enrolledIds?: string[];
        unlockedIds?: string[];
        syncedBatches?: Batch[];
        catalogBatches?: Batch[];
      };

      if (res.ok && data.needsPasswordReset && data.resetToken) {
        setResetToken(data.resetToken);
        setStatus({
          type: 'info',
          msg: data.msg || 'OTP verified. Enter a new password to complete your RWA login.'
        });
        return;
      }

      if (res.ok && data.success && data.session) {
        onLoginSuccess({
          session: data.session,
          enrolledIds: Array.isArray(data.enrolledIds) ? data.enrolledIds : [],
          unlockedIds: Array.isArray(data.unlockedIds) ? data.unlockedIds : [],
          syncedBatches: Array.isArray(data.syncedBatches) ? data.syncedBatches : [],
          catalogBatches: Array.isArray(data.catalogBatches) ? data.catalogBatches : undefined
        });
        setOtp('');
        setOtpRequestId('');
        setStatus({ type: 'success', msg: 'Logged in & RWA batches synced!' });
        if (!required) setTimeout(() => onClose(), 450);
      } else {
        setStatus({ type: 'error', msg: data.msg || 'Invalid OTP or login failed.' });
      }
    } catch {
      setStatus({ type: 'error', msg: 'Network error during login verification.' });
    } finally {
      setVerifying(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedId = loginId.trim();
    const cleanedPassword = password.trim();

    if (!cleanedId || !cleanedPassword) {
      setStatus({ type: 'error', msg: 'Mobile number / Email and Password are required.' });
      return;
    }

    const looksLikePhone = /^\+?[\d\s-]{10,}$/.test(cleanedId);
    const extractedDigits = looksLikePhone ? cleanedId.replace(/\D+/g, '').slice(-10) : '';
    const effectiveEmail = !looksLikePhone && cleanedId.includes('@') ? cleanedId.toLowerCase() : '';
    const effectiveUserId = looksLikePhone ? extractedDigits : effectiveEmail || cleanedId;
    const effectiveMobile = looksLikePhone ? extractedDigits : '';

    setLoggingInPassword(true);
    setStatus({ type: 'info', msg: 'Signing in with Rojgar With Ankit and syncing your batches...' });
    try {
      const loginRes = await fetch('/api/auth/password_login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          loginId: cleanedId,
          userId: effectiveUserId,
          mobile: effectiveMobile,
          email: effectiveEmail,
          password: cleanedPassword,
          localEnrolledIds
        })
      });

      const loginData = (await loginRes.json().catch(() => ({}))) as {
        success?: boolean;
        isAdmin?: boolean;
        adminToken?: string;
        next?: string;
        otpRequestId?: string;
        msg?: string;
        error?: string;
        session?: UserSession;
        enrolledIds?: string[];
        unlockedIds?: string[];
        syncedBatches?: Batch[];
        catalogBatches?: Batch[];
      };

      // Handle Admin Panel access triggered by configured phone + password
      if (loginRes.ok && loginData.success && loginData.isAdmin && loginData.adminToken) {
        setPassword('');
        setShowPassword(false);
        setStatus(null);
        if (onAdminLoginSuccess) {
          onAdminLoginSuccess(loginData.adminToken);
        }
        if (!required) onClose();
        return;
      }

      if (loginData.next === 'password_expired') {
        setMobile(effectiveMobile || cleanedId);
        if (loginData.otpRequestId) setOtpRequestId(loginData.otpRequestId);
        setLoginMode('otp');
        setStatus({
          type: 'info',
          msg: loginData.msg || 'Password expired. Verify the OTP sent to your mobile.'
        });
        return;
      }

      if (!loginRes.ok || !loginData.success || !loginData.session) {
        setStatus({ type: 'error', msg: loginData.msg || loginData.error || 'Could not sign in right now.' });
        return;
      }

      // Trigger immediate batch fetch for this account to guarantee the latest catalog & user batches
      let fetchedCatalog: Batch[] | undefined = Array.isArray(loginData.catalogBatches)
        ? loginData.catalogBatches
        : undefined;
      let fetchedUserBatches: Batch[] = [];
      let fetchedEnrolledIds: string[] = [];
      let fetchedUnlockedIds: string[] = [];

      const batchesRes = await fetch('/api/batches?refresh=1', {
        cache: 'no-store',
        headers: loginData.session.sessionId
          ? { 'X-Session-Id': loginData.session.sessionId }
          : {}
      }).catch(() => null);

      if (batchesRes && batchesRes.ok) {
        const bData = (await batchesRes.json().catch(() => null)) as {
          new?: Batch[];
          old?: Batch[];
          userBatches?: Batch[];
          enrolledIds?: string[];
          unlockedIds?: string[];
        } | null;
        if (bData) {
          const freshList = [...(bData.new || []), ...(bData.old || [])];
          if (freshList.length > 0) fetchedCatalog = freshList;
          if (Array.isArray(bData.userBatches)) fetchedUserBatches = bData.userBatches;
          if (Array.isArray(bData.enrolledIds)) fetchedEnrolledIds = bData.enrolledIds;
          if (Array.isArray(bData.unlockedIds)) fetchedUnlockedIds = bData.unlockedIds;
        }
      }

      const mergedEnrolled = Array.from(
        new Set([
          ...localEnrolledIds,
          ...(Array.isArray(loginData.enrolledIds) ? loginData.enrolledIds : []),
          ...fetchedEnrolledIds
        ])
      );
      const mergedUnlocked = Array.from(
        new Set([
          ...(Array.isArray(loginData.unlockedIds) ? loginData.unlockedIds : []),
          ...fetchedUnlockedIds
        ])
      );
      const mergedSyncedMap = new Map<string, Batch>();
      for (const b of [
        ...(Array.isArray(loginData.syncedBatches) ? loginData.syncedBatches : []),
        ...fetchedUserBatches
      ]) {
        if (b?.id) mergedSyncedMap.set(String(b.id), b);
      }

      onLoginSuccess({
        session: loginData.session,
        enrolledIds: mergedEnrolled,
        unlockedIds: mergedUnlocked,
        syncedBatches: Array.from(mergedSyncedMap.values()),
        catalogBatches: fetchedCatalog
      });

      setPassword('');
      setShowPassword(false);
      setStatus({ type: 'success', msg: 'Logged in & RWA batches synced!' });
      if (!required) setTimeout(() => onClose(), 450);
    } catch {
      setStatus({ type: 'error', msg: 'Network error while signing in.' });
    } finally {
      setLoggingInPassword(false);
    }
  };

  const handleManualSync = async () => {
    setSyncing(true);
    setStatus(null);
    try {
      await onSyncNow();
      setStatus({ type: 'success', msg: 'Rojgar With Ankit batches & enrolled list synced.' });
    } catch {
      setStatus({ type: 'error', msg: 'Could not sync batches right now.' });
    } finally {
      setSyncing(false);
    }
  };

  const handleLogoutClick = async () => {
    setLoggingOut(true);
    try {
      await onLogout();
      setOtp('');
      setOtpRequestId('');
      setPassword('');
      setResetToken(null);
      setNewPassword('');
      setStatus({ type: 'info', msg: 'Logged out. Your catalog and saved batches remain intact.' });
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-[60] flex items-center justify-center p-4 ${
        required ? 'page-bg' : 'bg-[#03050c]/82 backdrop-blur-md'
      }`}
    >
      {!required && <div className="absolute inset-0" onClick={onClose} />}
      <div className="relative w-full max-w-md panel-3d rounded-3xl p-6 sm:p-7 z-10 overflow-hidden">
        <div
          className="pointer-events-none absolute -top-24 -right-24 w-56 h-56 rounded-full blur-3xl opacity-35"
          style={{ background: 'radial-gradient(circle, rgba(59,130,246,0.7) 0%, transparent 70%)' }}
        />

        {!required && (
          <button
            type="button"
            onClick={onClose}
            className="btn-3d btn-3d-slate !p-2 rounded-xl absolute top-4 right-4 z-20"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="mb-5 relative">
          <p className="text-xs font-semibold tracking-wider text-amber-300 mb-1">
            Rojgar With Ankit Portal
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-white font-heading">
            {session
              ? 'Account & Shared Batches'
              : isMaintenance
              ? 'Temporarily Locked'
              : accessCodeOnly
              ? 'Enter Access Code'
              : 'Welcome — Sign In'}
          </h2>
          <p className="text-xs text-slate-300 mt-1 leading-relaxed">
            {session
              ? session.authMethod === 'access_code'
                ? `Entered using Access Code${session.accessCodeLabel ? ` (${session.accessCodeLabel})` : ''}. All unlocked batches are ready.`
                : 'Your purchased batches and all shared unlocked batches are synced.'
              : isMaintenance
              ? siteConfig?.maintenanceMessage ||
                'Website is temporarily under maintenance. Please check back shortly.'
              : accessCodeAvailable
              ? 'Have an Access Code? Enter directly without OTP or password. Otherwise sign in with OTP or Password.'
              : 'Sign in with your Rojgar With Ankit account to sync purchased batches automatically.'}
          </p>
        </div>

        {status && (
          <div
            className={`mb-4 px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2 border ${
              status.type === 'error'
                ? 'bg-rose-500/15 text-rose-200 border-rose-400/35'
                : status.type === 'success'
                ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/35'
                : 'bg-sky-500/15 text-sky-200 border-sky-400/35'
            }`}
          >
            {status.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{status.msg}</span>
          </div>
        )}

        {isMaintenance && !session ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-400/30 text-sm text-rose-200 text-center">
              Access is currently paused by the administrator.
            </div>
            {onOpenAdminPanel && (
              <button
                type="button"
                onClick={onOpenAdminPanel}
                className="btn-3d btn-3d-amber w-full py-3 px-4 rounded-xl text-sm"
              >
                <Shield className="w-4 h-4" />
                <span>Admin Panel</span>
              </button>
            )}
          </div>
        ) : session ? (
          <div className="space-y-4">
            <div className="bg-[#0a1022]/90 border border-white/10 rounded-2xl p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Name</span>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-white font-semibold truncate">
                    {session.firstName || 'Student'}
                  </span>
                  {onEditName && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onEditName();
                      }}
                      className="text-[11px] font-semibold text-sky-300 hover:underline shrink-0"
                    >
                      Edit
                    </button>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Login Method</span>
                <span className="text-sky-300 font-semibold">
                  {session.authMethod === 'access_code'
                    ? 'Access Code'
                    : session.authMethod === 'password'
                    ? 'Password'
                    : 'Mobile OTP'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Unlocked / Saved Batches</span>
                <span className="text-emerald-300 font-semibold tabular-nums">{enrolledCount}</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              {session.authMethod !== 'access_code' && (
                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={syncing}
                  className="btn-3d btn-3d-blue flex-1 py-3 px-4 rounded-xl text-xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  <span>{syncing ? 'Syncing...' : 'Sync Batches'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleLogoutClick}
                disabled={loggingOut}
                className="btn-3d btn-3d-rose flex-1 py-3 px-4 rounded-xl text-xs"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{loggingOut ? 'Logging out...' : 'Logout'}</span>
              </button>
            </div>
          </div>
        ) : resetToken ? (
          <form onSubmit={handleCompletePasswordReset} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Set New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter new password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="input-3d w-full text-sm rounded-xl pl-10 pr-10 py-2.5"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={verifying}
              className="btn-3d btn-3d-emerald w-full py-3 px-4 rounded-xl text-sm"
            >
              <LogIn className="w-4 h-4" />
              <span>{verifying ? 'Saving & Syncing...' : 'Save Password & Sync Batches'}</span>
            </button>
          </form>
        ) : (
          <div>
            {/* Segmented 3D Login Method Switcher */}
            {!accessCodeOnly && (
              <div
                role="tablist"
                aria-label="Login method"
                className={`grid ${accessCodeAvailable ? 'grid-cols-3' : 'grid-cols-2'} gap-2 mb-5`}
              >
                {accessCodeAvailable && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={loginMode === 'code'}
                    onClick={() => handleModeSwitch('code')}
                    className={`btn-3d py-2.5 px-2 rounded-xl text-xs whitespace-nowrap ${
                      loginMode === 'code' ? 'btn-3d-emerald' : 'btn-3d-slate'
                    }`}
                  >
                    <Ticket className="w-3.5 h-3.5 shrink-0" />
                    <span>Code</span>
                  </button>
                )}
                <button
                  type="button"
                  role="tab"
                  aria-selected={loginMode === 'otp'}
                  onClick={() => handleModeSwitch('otp')}
                  className={`btn-3d py-2.5 px-2 rounded-xl text-xs whitespace-nowrap ${
                    loginMode === 'otp' ? 'btn-3d-blue' : 'btn-3d-slate'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>OTP</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={loginMode === 'password'}
                  onClick={() => handleModeSwitch('password')}
                  className={`btn-3d py-2.5 px-2 rounded-xl text-xs whitespace-nowrap ${
                    loginMode === 'password' ? 'btn-3d-amber' : 'btn-3d-slate'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Password</span>
                </button>
              </div>
            )}

            {loginMode === 'code' && accessCodeAvailable ? (
              <form onSubmit={handleAccessCodeLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Access Code
                  </label>
                  <div className="relative">
                    <Ticket className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Enter access code"
                      value={accessCode}
                      onChange={(e) => setAccessCode(e.target.value)}
                      autoFocus
                      className="input-3d w-full text-sm rounded-xl pl-10 pr-3 py-3 font-mono tracking-wide"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Your Name (Optional)
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Display name"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      className="input-3d w-full text-sm rounded-xl pl-10 pr-3 py-2.5"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loggingInCode}
                  className="btn-3d btn-3d-emerald w-full py-3 px-4 rounded-xl text-sm"
                >
                  <LogIn className="w-4 h-4" />
                  <span>
                    {loggingInCode ? 'Entering Portal...' : 'Enter Directly with Code'}
                  </span>
                </button>
              </form>
            ) : loginMode === 'otp' ? (
              <form onSubmit={handleVerifyLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Mobile Number or Email
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Smartphone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        inputMode="tel"
                        placeholder="10-digit mobile or email"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        className="input-3d w-full text-sm rounded-xl pl-10 pr-3 py-2.5"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={sendingOtp}
                      className="btn-3d btn-3d-amber px-4 py-2.5 rounded-xl text-xs whitespace-nowrap"
                    >
                      {sendingOtp ? 'Sending...' : 'Send OTP'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    OTP Code
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Enter OTP"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      className="input-3d w-full text-sm rounded-xl pl-10 pr-3 py-2.5"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={verifying}
                  className="btn-3d btn-3d-blue w-full py-3 px-4 rounded-xl text-sm"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{verifying ? 'Verifying & Syncing...' : 'Login & Sync Batches'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handlePasswordLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Mobile Number / Email
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      autoComplete="username"
                      placeholder="Enter mobile number or email"
                      value={loginId}
                      onChange={(e) => setLoginId(e.target.value)}
                      className="input-3d w-full text-sm rounded-xl pl-10 pr-3 py-2.5"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Enter password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="input-3d w-full text-sm rounded-xl pl-10 pr-10 py-2.5"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loggingInPassword}
                  className="btn-3d btn-3d-amber w-full py-3 px-4 rounded-xl text-sm"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{loggingInPassword ? 'Logging in...' : 'Login with Password'}</span>
                </button>
              </form>
            )}
          </div>
        )}

        {/* Quiet shared batch count without exposing Admin button */}
        {!isMaintenance && siteConfig && siteConfig.totalUnlockedBatches > 0 && (
          <div className="mt-5 pt-4 border-t border-white/10 text-center">
            <span className="text-xs text-slate-400">
              {siteConfig.totalUnlockedBatches} shared batch(es) unlocked for members
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
