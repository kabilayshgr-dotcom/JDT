import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  MonitorDown,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';

export const OfflineIndicator: React.FC<{ isOnline: boolean }> = ({ isOnline }) => {
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-md w-[calc(100%-2rem)] bg-amber-950 text-amber-50 px-4 py-2.5 rounded-xl shadow-lg border border-amber-700/60 flex items-center gap-2.5 text-xs sm:text-sm font-medium"
    >
      <WifiOff className="w-4 h-4 text-amber-300 shrink-0" />
      <span>Offline mode active. Cached screens remain available; reconnect to submit exams or extract papers.</span>
    </div>
  );
};

interface PWAInstallButtonProps {
  isInstalled: boolean;
  canNativeInstall: boolean;
  onTriggerInstall: () => void;
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  isInstalled,
  canNativeInstall,
  onTriggerInstall,
  compact = false,
}) => {
  if (isInstalled) return null;

  return (
    <button
      type="button"
      onClick={onTriggerInstall}
      aria-label="Install JDT Official App"
      className={`jdt-block-btn inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 dark:border-cyan-500/50 bg-indigo-50 dark:bg-sky-950/80 text-indigo-800 dark:text-cyan-200 hover:bg-indigo-100 dark:hover:bg-sky-900 transition whitespace-nowrap shrink-0 ${
        compact
          ? 'px-2.5 py-1.5 text-xs min-h-[36px]'
          : 'px-3 py-2 text-xs sm:text-sm min-h-[40px]'
      }`}
    >
      <Download className="w-4 h-4 text-indigo-600 dark:text-cyan-400 shrink-0" />
      <span>INSTALL</span>
    </button>
  );
};

interface InstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  isIOS: boolean;
  canNativeInstall: boolean;
  onNativeInstall: () => void;
}

export const InstallGuideModal: React.FC<InstallGuideModalProps> = ({
  open,
  onClose,
  isIOS,
  canNativeInstall,
  onNativeInstall,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const isEmbedded =
    typeof window !== 'undefined' && window.self !== window.top;
  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : '/';

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-guide-title"
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border-2 border-slate-200 dark:border-cyan-500/40 jdt-glow-sky max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="JDT Official App Icon"
              className="w-12 h-12 rounded-2xl border border-amber-300 shadow-xs shrink-0"
            />
            <div>
              <h2 id="pwa-install-guide-title" className="jdt-block-title text-lg text-slate-900 dark:text-white">
                INSTALL JDT OFFICIAL APP
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-300">
                Install directly onto your Phone or PC Home Screen
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close install guide"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {canNativeInstall ? (
          <button
            type="button"
            onClick={onNativeInstall}
            className="jdt-block-btn jdt-glow-btn w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-sm flex items-center justify-center gap-2 hover:brightness-110 transition"
          >
            <Download className="w-4 h-4" />
            INSTALL NOW ON THIS DEVICE
          </button>
        ) : (
          <div className="p-3.5 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/70 border border-indigo-200 dark:border-cyan-500/40 space-y-2.5">
            <div className="text-xs sm:text-sm font-semibold text-indigo-950 dark:text-cyan-100">
              {isEmbedded
                ? 'Quick Tip: Open JDT in its own browser tab so your browser shows the 1-click Install popup.'
                : 'Open in Chrome, Edge, or Safari to install JDT directly to your device.'}
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={appUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="jdt-block-btn flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-indigo-600 text-white text-xs hover:bg-indigo-500 transition whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                OPEN FULL TAB
              </a>
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="jdt-block-btn inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 text-indigo-800 dark:text-cyan-200 text-xs hover:bg-indigo-100/60 dark:hover:bg-slate-800 transition whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    COPIED LINK
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    COPY LINK
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
          <div className={`p-3.5 rounded-2xl border ${isIOS ? 'bg-sky-50/80 dark:bg-sky-950/60 border-sky-200 dark:border-cyan-500/40' : 'bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-700'}`}>
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white mb-1">
              <Smartphone className="w-4 h-4 text-teal-600 dark:text-emerald-400" />
              Android (Chrome)
            </div>
            <ol className="list-decimal list-inside space-y-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <li>Tap <strong>Open Full Tab</strong> above (if in preview).</li>
              <li>Tap the browser 3-dot menu and choose <strong>Install app</strong> / <strong>Add to Home screen</strong>.</li>
            </ol>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white mb-1">
              <Share className="w-4 h-4 text-indigo-600 dark:text-violet-400" />
              iPhone &amp; iPad (Safari)
            </div>
            <ol className="list-decimal list-inside space-y-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <li>Open the app URL in Safari, then tap the <strong>Share</strong> icon.</li>
              <li>Tap <strong>Add to Home Screen</strong> and confirm <strong>Add</strong>.</li>
            </ol>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white mb-1">
              <MonitorDown className="w-4 h-4 text-sky-600 dark:text-cyan-400" />
              Windows / Mac (Chrome or Edge)
            </div>
            <ol className="list-decimal list-inside space-y-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <li>Click <strong>Open Full Tab</strong> above.</li>
              <li>Click the <strong>Install</strong> icon on the right side of the address bar.</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
};
