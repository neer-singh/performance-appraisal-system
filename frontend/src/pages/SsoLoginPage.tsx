import { useState } from 'react';
import { AlertTriangle, LogIn, ShieldCheck } from 'lucide-react';
import { startAndotechSsoLogin } from '../lib/oidc';

export function SsoLoginPage({
  domainError,
  onClearError,
  onUseDevMode,
  devModeAvailable,
}: {
  domainError?: string | null;
  onClearError?: () => void;
  onUseDevMode?: () => void;
  devModeAvailable?: boolean;
}) {
  const [ssoNotice, setSsoNotice] = useState<string | null>(null);
  const [checkingSso, setCheckingSso] = useState(false);

  const activeError = domainError ?? ssoNotice;

  const handleSsoClick = async () => {
    onClearError?.();
    setSsoNotice(null);
    setCheckingSso(true);
    const res = await startAndotechSsoLogin();
    setCheckingSso(false);
    if (!res.ok && res.error) {
      setSsoNotice(res.error);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-1.5">
          <img src="/andortech-logo.svg" alt="AndorTech" className="h-6 w-auto self-start object-contain" />
          <p className="text-xs font-medium text-slate-500">PeoplePulse — Performance Appraisal System</p>
        </div>

        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-red-600" />
            AndorTech Microsoft 365 SSO Only
          </div>
          <p className="mt-1 text-slate-600">
            Access is restricted exclusively to verified <strong>@andortech.com</strong> Microsoft 365 accounts (no separate password required once signed into Microsoft 365).
          </p>
        </div>

        {activeError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div>
              <div className="font-semibold">
                {domainError ? 'Non-Company Account Blocked (403)' : 'SSO Server Not Started'}
              </div>
              <p className="mt-0.5">{activeError}</p>
            </div>
          </div>
        )}

        <div className="mt-6 space-y-3">
          <button
            type="button"
            disabled={checkingSso}
            onClick={() => void handleSsoClick()}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-semibold text-white shadow-xs hover:bg-red-700 disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            {checkingSso ? 'Connecting to AndorTech SSO...' : 'Sign in with AndorTech SSO'}
          </button>

          {devModeAvailable && onUseDevMode && (
            <button
              type="button"
              onClick={onUseDevMode}
              className="flex w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Continue with Local Dev QA Switcher
            </button>
          )}
        </div>

        <p className="mt-6 text-center text-[11px] text-slate-400">
          Secured via OIDC PKCE &bull; Gateway Domain Policy Enforced
        </p>
      </div>
    </div>
  );
}
