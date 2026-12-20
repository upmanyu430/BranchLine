import {
  GitBranch,
  LayoutGrid,
  Moon,
  Pin,
  Plus,
  Sun,
  X,
} from 'lucide-react';
import type { RateLimitInfo, RepoOverview, WatchedRepo } from '../types/github';
import type { ThemeMode } from '../hooks/useTheme';
import { formatResetTime } from '../lib/format';
import { BuildStatusIndicator } from './BuildStatusIndicator';

interface SidebarProps {
  watchlist: WatchedRepo[];
  overviews: Record<string, RepoOverview>;
  selectedRepo: string | null;
  onSelectOverview: () => void;
  onSelectRepo: (owner: string, repo: string) => void;
  onOpenAddModal: () => void;
  onTogglePin: (fullName: string) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  rateLimit: RateLimitInfo | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  watchlist,
  overviews,
  selectedRepo,
  onSelectOverview,
  onSelectRepo,
  onOpenAddModal,
  onTogglePin,
  theme,
  onToggleTheme,
  rateLimit,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const isLowQuota = rateLimit !== null && rateLimit.remaining <= 10;
  const resetText =
    rateLimit?.resetAt && rateLimit.resetAt > Date.now()
      ? `Resets ${formatResetTime(rateLimit.resetAt)}`
      : null;

  const content = (
    <div className="flex h-full flex-col bg-[#FFFDF8] dark:bg-[#141414] border-r-2 border-[#111111] dark:border-[#EAE4D7]">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between px-4 border-b-2 border-[#111111] dark:border-[#EAE4D7] shrink-0">
        <button
          onClick={() => {
            onSelectOverview();
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <span className="flex h-8 w-8 items-center justify-center bg-[#D8FF3E] text-[#111111] border-2 border-[#111111] shadow-[2px_2px_0px_0px_#111111] dark:border-[#EAE4D7] dark:shadow-[2px_2px_0px_0px_#EAE4D7]">
            <GitBranch className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
          </span>
          <span className="text-[17px] font-extrabold tracking-[-0.03em] text-[#111111] dark:text-[#F4F0E8] whitespace-nowrap">
            Branchline
          </span>
        </button>
        <button
          onClick={onCloseMobile}
          className="lg:hidden nb-btn bg-white text-[#111111] p-1.5 dark:bg-[#1A1A1A] dark:text-[#F4F0E8]"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4 stroke-[2.5]" />
        </button>
      </div>

      {/* Primary navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Workspace navigation">
        <div>
          <button
            onClick={() => {
              onSelectOverview();
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-bold transition-colors ${
              selectedRepo === null
                ? 'nb-btn bg-[#D8FF3E] text-[#111111]'
                : 'border-2 border-transparent text-[#262626] hover:border-[#111111] hover:bg-white dark:text-[#D4D4D4] dark:hover:border-[#EAE4D7] dark:hover:bg-[#1F1F1F] dark:hover:text-[#F4F0E8]'
            }`}
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <LayoutGrid className="h-4 w-4 shrink-0 stroke-[2.5]" aria-hidden="true" />
              <span>Overview</span>
            </span>
            <span className="font-mono text-xs font-bold tabular-nums">
              {watchlist.length}
            </span>
          </button>
        </div>

        <div>
          <div className="flex items-center justify-between px-2 mb-2.5">
            <span className="text-xs font-bold text-[#525252] dark:text-[#A3A3A3]">
              Repositories
            </span>
            <button
              onClick={onOpenAddModal}
              className="nb-btn bg-white text-[#111111] p-1 dark:bg-[#1F1F1F] dark:text-[#F4F0E8]"
              title="Add repository"
              aria-label="Add repository"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            </button>
          </div>

          {watchlist.length === 0 ? (
            <p className="px-2 py-2 text-xs text-[#525252] dark:text-[#A3A3A3]">
              No repositories tracked yet.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {watchlist.map((item) => {
                const key = item.fullName.toLowerCase();
                const overview = overviews[key];
                const isActive = selectedRepo?.toLowerCase() === key;
                return (
                  <li key={item.fullName} className="group flex items-center gap-1">
                    <button
                      onClick={() => {
                        onSelectRepo(item.owner, item.repo);
                        onCloseMobile();
                      }}
                      className={`flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-2 text-left text-xs font-bold transition-colors ${
                        isActive
                          ? 'nb-btn bg-[#D8FF3E] text-[#111111]'
                          : 'border-2 border-transparent text-[#262626] hover:border-[#111111] hover:bg-white dark:text-[#E5E5E5] dark:hover:border-[#EAE4D7] dark:hover:bg-[#1F1F1F]'
                      }`}
                    >
                      <span className="truncate font-mono">
                        <span className={isActive ? 'opacity-70 font-normal' : 'text-[#737373] dark:text-[#8C8C8C] font-normal'}>
                          {item.owner}/
                        </span>
                        <span>{item.repo}</span>
                      </span>
                      <span className="shrink-0 flex items-center">
                        {overview ? (
                          <BuildStatusIndicator state={overview.buildState} compact />
                        ) : null}
                      </span>
                    </button>
                    <button
                      onClick={() => onTogglePin(item.fullName)}
                      className={`p-1.5 transition-opacity shrink-0 border-2 ${
                        item.pinned
                          ? 'border-[#111111] bg-[#FFD43B] text-[#111111] opacity-100 dark:border-[#EAE4D7]'
                          : 'border-transparent text-[#737373] opacity-0 group-hover:opacity-100 hover:border-[#111111] hover:text-[#111111] dark:hover:border-[#EAE4D7] dark:hover:text-[#F4F0E8]'
                      }`}
                      title={item.pinned ? 'Unpin repository' : 'Pin repository'}
                      aria-label={item.pinned ? `Unpin ${item.fullName}` : `Pin ${item.fullName}`}
                    >
                      <Pin className="h-3 w-3 stroke-[2.5]" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </nav>

      {/* Footer controls: theme toggle + API quota summary */}
      <div className="border-t-2 border-[#111111] dark:border-[#EAE4D7] p-3.5 space-y-3 shrink-0 bg-[#F4F0E6] dark:bg-[#101010]">
        {rateLimit && (
          <div className="px-1 text-xs">
            <div className="flex items-center justify-between font-bold text-[#111111] dark:text-[#F4F0E8]">
              <span>Public API quota</span>
              <span
                className={`font-mono tabular-nums ${
                  isLowQuota ? 'text-[#B45309] dark:text-[#FFD43B]' : ''
                }`}
              >
                {rateLimit.remaining}/{rateLimit.limit}
              </span>
            </div>
            <div className="mt-1.5 h-3 w-full border-2 border-[#111111] bg-white dark:border-[#EAE4D7] dark:bg-[#1A1A1A]">
              <div
                className={`h-full transition-all duration-300 ${
                  isLowQuota ? 'bg-[#FFD43B]' : 'bg-[#2563EB] dark:bg-[#D8FF3E]'
                }`}
                style={{
                  width: `${Math.min(100, Math.max(0, (rateLimit.remaining / Math.max(1, rateLimit.limit)) * 100))}%`,
                }}
              />
            </div>
            <p className="mt-1.5 text-[11px] font-medium text-[#525252] dark:text-[#A3A3A3]">
              {isLowQuota && resetText
                ? `Low quota · ${resetText}`
                : rateLimit.limit > 60
                  ? 'Authenticated GitHub token'
                  : 'No GitHub token needed'}
            </p>
          </div>
        )}

        <button
          onClick={onToggleTheme}
          className="nb-btn w-full flex items-center justify-between bg-white px-3 py-2 text-xs font-bold text-[#111111] dark:bg-[#1A1A1A] dark:text-[#F4F0E8]"
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-[#FFD43B] stroke-[2.5]" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 text-[#111111] stroke-[2.5]" aria-hidden="true" />
            )}
            <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
          </span>
          <span className="font-mono text-[11px] opacity-65">
            {theme === 'dark' ? 'Dark' : 'Light'}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-68 shrink-0 h-screen sticky top-0">{content}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full">{content}</aside>
        </div>
      )}
    </>
  );
}
