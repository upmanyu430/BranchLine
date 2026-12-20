import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { AppSettings, RateLimitInfo, WatchedRepo } from '../types/github';
import {
  getNotificationPermission,
  requestNotificationPermission,
} from '../lib/notifications';
import { downloadWatchlistJson } from '../lib/exportReport';
import { formatNumber } from '../lib/format';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  sessionToken: string;
  rateLimit: RateLimitInfo | null;
  watchlist: WatchedRepo[];
  onSetAutoRefreshSec: (sec: AppSettings['autoRefreshSec']) => void;
  onSetNotificationsEnabled: (enabled: boolean) => void;
  onSetRememberToken: (remember: boolean) => void;
  onSetSessionToken: (token: string) => void;
  onClearSessionToken: () => void;
  onImportWatchlistJson: (raw: string) => { added: number; error?: string };
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const REFRESH_OPTIONS: Array<{ value: AppSettings['autoRefreshSec']; label: string }> = [
  { value: 0, label: 'Off' },
  { value: 60, label: '1m' },
  { value: 300, label: '5m' },
  { value: 900, label: '15m' },
];

export function SettingsModal({
  open,
  onClose,
  settings,
  sessionToken,
  rateLimit,
  watchlist,
  onSetAutoRefreshSec,
  onSetNotificationsEnabled,
  onSetRememberToken,
  onSetSessionToken,
  onClearSessionToken,
  onImportWatchlistJson,
  onNotify,
}: SettingsModalProps) {
  const [tokenDraft, setTokenDraft] = useState(sessionToken);
  const [showToken, setShowToken] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const permission = getNotificationPermission();

  async function handleToggleNotifications() {
    if (settings.notificationsEnabled) {
      onSetNotificationsEnabled(false);
      onNotify('Desktop notifications disabled');
      return;
    }
    const result = await requestNotificationPermission();
    if (result === 'granted') {
      onSetNotificationsEnabled(true);
      onNotify('Desktop build notifications enabled');
    } else if (result === 'unsupported') {
      onNotify('Notifications are not supported in this browser', 'error');
    } else {
      onNotify('Browser notification permission was denied', 'error');
    }
  }

  function handleSaveToken(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = tokenDraft.trim();
    if (!cleaned) {
      onClearSessionToken();
      onNotify('Session GitHub token cleared');
      return;
    }
    onSetSessionToken(cleaned);
    onNotify('Session GitHub token applied');
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = onImportWatchlistJson(text);
      if (res.error) {
        onNotify(res.error, 'error');
      } else if (res.added === 0) {
        onNotify('All repositories in that file are already tracked');
      } else {
        onNotify(`Imported ${res.added} ${res.added === 1 ? 'repository' : 'repositories'}`);
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="bl-modal-backdrop fixed inset-0 bg-black/55" onClick={onClose} aria-hidden="true" />
      <div className="nb-surface bl-modal-panel relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white">
        <div className="flex items-center justify-between border-b-2 border-[#111111] bg-[#D8FF3E] px-5 py-4">
          <div>
            <h2 id="settings-modal-title" className="text-lg font-extrabold tracking-tight text-[#111111]">
              Settings
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#111111]/80">
              Token override, auto-refresh, notifications, and watchlist backup.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="nb-btn bg-white p-1.5 text-[#111111]"
            aria-label="Close settings"
          >
            <X className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>

        <div className="divide-y-2 divide-[#111111]/15">
          <form onSubmit={handleSaveToken} className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <label
                htmlFor="session-gh-token"
                className="flex items-center gap-2 text-xs font-extrabold text-[#111111]"
              >
                <KeyRound className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                <span>GitHub token override</span>
              </label>
              {rateLimit && (
                <span className="font-mono text-[11px] font-bold text-[#525252] tabular-nums">
                  {formatNumber(rateLimit.remaining)}/{formatNumber(rateLimit.limit)} req/hr
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  id="session-gh-token"
                  type={showToken ? 'text' : 'password'}
                  value={tokenDraft}
                  onChange={(e) => setTokenDraft(e.target.value)}
                  placeholder="Optional: paste personal access token…"
                  autoComplete="off"
                  className="nb-input w-full pl-3 pr-9 py-2 font-mono text-xs font-bold placeholder:font-sans placeholder:font-normal placeholder:text-[#737373]"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#525252] hover:text-[#111111]"
                  aria-label={showToken ? 'Hide token' : 'Show token'}
                >
                  {showToken ? <EyeOff className="h-3.5 w-3.5 stroke-[2.5]" /> : <Eye className="h-3.5 w-3.5 stroke-[2.5]" />}
                </button>
              </div>
              <button
                type="submit"
                className="nb-btn bg-[#2563EB] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap"
              >
                Apply
              </button>
              {sessionToken && (
                <button
                  type="button"
                  onClick={() => {
                    setTokenDraft('');
                    onClearSessionToken();
                    onNotify('Session GitHub token cleared');
                  }}
                  className="nb-btn bg-white p-2 text-[#9F1239] hover:bg-[#FFE4E6]"
                  title="Clear session token"
                  aria-label="Clear session token"
                >
                  <Trash2 className="h-3.5 w-3.5 stroke-[2.5]" />
                </button>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-[#525252] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.rememberToken}
                onChange={(e) => onSetRememberToken(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#111111]"
              />
              <span>Remember token in this browser (stored in localStorage)</span>
            </label>

            <p className="text-[11px] text-[#525252]">
              Sent via <span className="font-mono font-bold">X-GitHub-Token</span> header only—never written to <span className="font-mono">.env</span> or Git.
            </p>
          </form>

          <div className="p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#111111]">
              <RefreshCw className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              <span>Auto-refresh interval</span>
            </div>
            <div className="inline-flex border-2 border-[#111111] bg-white shadow-[2px_2px_0px_0px_#111111]">
              {REFRESH_OPTIONS.map((opt, idx) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onSetAutoRefreshSec(opt.value);
                    onNotify(
                      opt.value === 0
                        ? 'Auto-refresh turned off'
                        : `Auto-refresh set to ${opt.label}`,
                    );
                  }}
                  className={`px-4 py-2 text-xs font-bold transition-colors ${
                    idx > 0 ? 'border-l-2 border-[#111111]' : ''
                  } ${
                    settings.autoRefreshSec === opt.value
                      ? 'bg-[#111111] text-[#D8FF3E]'
                      : 'text-[#111111] hover:bg-[#F4F0E6]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-5 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#111111]">
                <Bell className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                <span>Build status notifications</span>
              </div>
              <p className="text-[11px] text-[#525252]">
                Desktop alert when CI flips Passing ↔ Failed. Permission:{' '}
                <span className="font-mono font-bold">{permission}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleToggleNotifications()}
              className={`nb-btn px-3.5 py-2 text-xs font-bold whitespace-nowrap ${
                settings.notificationsEnabled
                  ? 'bg-[#D8FF3E] text-[#111111]'
                  : 'bg-white text-[#111111]'
              }`}
            >
              {settings.notificationsEnabled ? 'Enabled' : 'Enable'}
            </button>
          </div>

          <div className="p-5 space-y-3">
            <p className="text-xs font-extrabold text-[#111111]">Watchlist backup</p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  downloadWatchlistJson(watchlist);
                  onNotify('Exported watchlist JSON');
                }}
                className="nb-btn inline-flex items-center gap-1.5 bg-white px-3.5 py-2 text-xs font-bold text-[#111111]"
              >
                <Download className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>Export JSON</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="nb-btn inline-flex items-center gap-1.5 bg-white px-3.5 py-2 text-xs font-bold text-[#111111]"
              >
                <Upload className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>Import JSON</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
