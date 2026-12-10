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
            Company-Only Single Sign-On (SSO)
          </div>
          <p className="mt-1 text-slate-600">
            Access is restricted exclusively to verified <strong>@andortech.com</strong> corporate accounts.
          </p>
        </div>

        {domainError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div>
              <div className="font-semibold">Non-Company Account Blocked (403)</div>
              <p className="mt-0.5">{domainError}</p>
            </div>
          </div>
        )}

        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={() => {
              onClearError?.();
              void startAndotechSsoLogin();
            }}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-semibold text-white shadow-xs hover:bg-red-700"
          >
            <LogIn className="h-4 w-4" /> Sign in with AndorTech SSO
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
