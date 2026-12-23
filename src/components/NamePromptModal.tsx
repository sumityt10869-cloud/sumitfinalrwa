import React, { useEffect, useState } from 'react';
import { User, CheckCircle, AlertCircle } from 'lucide-react';

interface NamePromptModalProps {
  isOpen: boolean;
  initialName?: string;
  sessionId?: string;
  onSaved: (name: string) => void;
  onClose: () => void;
}

export const NamePromptModal: React.FC<NamePromptModalProps> = ({
  isOpen,
  initialName = '',
  sessionId,
  onSaved,
  onClose
}) => {
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName(initialName);
      setError(null);
    }
  }, [isOpen, initialName]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (cleaned.length < 2) {
      setError('Kripya kam se kam 2 akshar ka sahi naam likhein.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sessionId) headers['X-Session-Id'] = sessionId;

      const res = await fetch('/api/user/profile', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: cleaned })
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        name?: string;
        msg?: string;
      };
      if (res.ok && data.success) {
        onSaved(data.name || cleaned);
      } else {
        setError(data.msg || 'Naam save nahi ho paya. Dobara koshish karein.');
      }
    } catch {
      setError('Network error. Kripya dobara try karein.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-[#03050c]/85 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Enter Your Name"
    >
      <div className="relative w-full max-w-sm panel-3d rounded-3xl p-6 sm:p-7 overflow-hidden">
        <div
          className="pointer-events-none absolute -top-20 -right-20 w-44 h-44 rounded-full blur-3xl opacity-35"
          style={{ background: 'radial-gradient(circle, rgba(56,189,248,0.7) 0%, transparent 70%)' }}
        />

        <div className="flex flex-col items-center text-center mb-5 relative">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-b from-sky-400 to-blue-600 text-white flex items-center justify-center border border-sky-200/60 shadow-[0_4px_0_#1e3a8a,0_12px_24px_-8px_rgba(37,99,235,0.6)] mb-3">
            <User className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-bold text-white font-heading">Apna Naam Batayein</h2>
          <p className="text-xs text-slate-300 mt-1 leading-relaxed">
            Aapka number chhupa kar website par aapka yehi naam dikhaya jayega.
          </p>
        </div>

        {error && (
          <div className="mb-4 px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2 bg-rose-500/15 text-rose-200 border border-rose-400/35">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Full Name
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                maxLength={50}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jaise: Rahul Sharma"
                className="input-3d w-full rounded-xl pl-10 pr-3 py-3 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="btn-3d btn-3d-emerald w-full py-3 px-4 rounded-xl text-sm"
          >
            <CheckCircle className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Name & Continue'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors"
          >
            Skip for now
          </button>
        </form>
      </div>
    </div>
  );
};
