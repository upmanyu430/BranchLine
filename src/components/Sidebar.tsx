import { useState } from 'react';
import {
  AlertTriangle,
  GitBranch,
  GripVertical,
  LayoutGrid,
  Pin,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import type { RateLimitInfo, RepoOverview, WatchedRepo } from '../types/github';
import { formatNumber, formatResetTime } from '../lib/format';
import { BuildStatusIndicator } from './BuildStatusIndicator';

interface SidebarProps {
  watchlist: WatchedRepo[];
  overviews: Record<string, RepoOverview>;
  activeView: 'overview' | 'attention' | 'repo';
  selectedRepo: string | null;
  attentionCount: number;
  onSelectOverview: () => void;
  onSelectAttention: () => void;
  onSelectRepo: (owner: string, repo: string) => void;
  onOpenAddModal: () => void;
  onOpenSettings: () => void;
  onTogglePin: (fullName: string) => void;
  onReorderRepos: (sourceFullName: string, targetFullName: string) => void;
  rateLimit: RateLimitInfo | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  watchlist,
  overviews,
  activeView,
  selectedRepo,
  attentionCount,
  onSelectOverview,
  onSelectAttention,
  onSelectRepo,
  onOpenAddModal,
  onOpenSettings,
  onTogglePin,
  onReorderRepos,
  rateLimit,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [draggingName, setDraggingName] = useState<string | null>(null);
  const [dragOverName, setDragOverName] = useState<string | null>(null);

  const isLowQuota = rateLimit !== null && rateLimit.remaining <= 10;
  const resetText =
    rateLimit?.resetAt && rateLimit.resetAt > Date.now()
      ? `Resets ${formatResetTime(rateLimit.resetAt)}`
      : null;

  const groupedSections = (() => {
    const map = new Map<string, WatchedRepo[]>();
    for (const item of watchlist) {
      const key = item.group || '';
      const arr = map.get(key) || [];
      arr.push(item);
      map.set(key, arr);
    }
    const entries = Array.from(map.entries());
    entries.sort(([a], [b]) => {
      if (!a && b) return 1;
      if (a && !b) return -1;
      return a.localeCompare(b);
    });
    return entries;
  })();

  const hasGroups = groupedSections.some(([name]) => Boolean(name));

  function renderRepoItem(item: WatchedRepo) {
    const key = item.fullName.toLowerCase();
    const overview = overviews[key];
    const isActive = activeView === 'repo' && selectedRepo?.toLowerCase() === key;
    const isDropTarget = dragOverName === item.fullName && draggingName !== item.fullName;

    return (
      <li
        key={item.fullName}
        draggable
        onDragStart={(e) => {
          setDraggingName(item.fullName);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', item.fullName);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dragOverName !== item.fullName) setDragOverName(item.fullName);
        }}
        onDragLeave={() => {
          if (dragOverName === item.fullName) setDragOverName(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          const source = e.dataTransfer.getData('text/plain') || draggingName;
          if (source && source !== item.fullName) {
            onReorderRepos(source, item.fullName);
          }
          setDraggingName(null);
          setDragOverName(null);
        }}
        onDragEnd={() => {
          setDraggingName(null);
          setDragOverName(null);
        }}
        className={`group flex items-center gap-1 transition-all ${
          isDropTarget ? 'border-t-2 border-[#2563EB] pt-1' : ''
        } ${draggingName === item.fullName ? 'opacity-50' : ''}`}
      >
        <span
          className="cursor-grab text-[#A3A3A3] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-60 hover:text-[#111111] shrink-0"
          title="Drag to reorder"
          aria-hidden="true"
        >
          <GripVertical className="h-3.5 w-3.5 stroke-[2.5]" />
        </span>
        <button
          onClick={() => {
            onSelectRepo(item.owner, item.repo);
            onCloseMobile();
          }}
          className={`flex-1 min-w-0 flex items-center justify-between gap-2 px-2 py-2 text-left text-xs font-bold transition-colors ${
            isActive
              ? 'nb-btn bg-[#D8FF3E] text-[#111111]'
              : 'border-2 border-transparent text-[#262626] hover:border-[#111111] hover:bg-white'
          }`}
        >
          <span className="truncate font-mono">
            <span className={isActive ? 'opacity-70 font-normal' : 'text-[#737373] font-normal'}>
              {item.owner}/
            </span>
            <span>{item.repo}</span>
          </span>
          <span className="shrink-0 flex items-center">
            {overview ? <BuildStatusIndicator state={overview.buildState} compact /> : null}
          </span>
        </button>
        <button
          onClick={() => onTogglePin(item.fullName)}
          className={`p-1.5 transition-opacity shrink-0 border-2 ${
            item.pinned
              ? 'border-[#111111] bg-[#FFD43B] text-[#111111] opacity-100'
              : 'border-transparent text-[#737373] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-70 hover:border-[#111111] hover:text-[#111111]'
          }`}
          title={item.pinned ? 'Unpin repository' : 'Pin repository'}
          aria-label={item.pinned ? `Unpin ${item.fullName}` : `Pin ${item.fullName}`}
        >
          <Pin className="h-3 w-3 stroke-[2.5]" />
        </button>
      </li>
    );
  }

  const content = (
    <div className="flex h-full flex-col bg-[#FFFDF8] border-r-2 border-[#111111]">
      <div className="flex h-16 items-center justify-between px-4 border-b-2 border-[#111111] shrink-0">
        <button
          onClick={() => {
            onSelectOverview();
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <span className="flex h-8 w-8 items-center justify-center bg-[#D8FF3E] text-[#111111] border-2 border-[#111111] shadow-[2px_2px_0px_0px_#111111]">
            <GitBranch className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
          </span>
          <span className="text-[17px] font-extrabold tracking-[-0.03em] text-[#111111] whitespace-nowrap">
            Branchline
          </span>
        </button>
        <button
          onClick={onCloseMobile}
          className="lg:hidden nb-btn bg-white text-[#111111] p-1.5"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4 stroke-[2.5]" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Workspace navigation">
        <div className="space-y-1.5">
          <button
            onClick={() => {
              onSelectOverview();
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-bold transition-colors ${
              activeView === 'overview'
                ? 'nb-btn bg-[#D8FF3E] text-[#111111]'
                : 'border-2 border-transparent text-[#262626] hover:border-[#111111] hover:bg-white'
            }`}
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <LayoutGrid className="h-4 w-4 shrink-0 stroke-[2.5]" aria-hidden="true" />
              <span>Overview</span>
            </span>
            <span className="font-mono text-xs font-bold tabular-nums">
              {formatNumber(watchlist.length)}
            </span>
          </button>

          <button
            onClick={() => {
              onSelectAttention();
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-bold transition-colors ${
              activeView === 'attention'
                ? 'nb-btn bg-[#FFE4E6] text-[#111111]'
                : 'border-2 border-transparent text-[#262626] hover:border-[#111111] hover:bg-white'
            }`}
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <AlertTriangle
                className={`h-4 w-4 shrink-0 stroke-[2.5] ${
                  attentionCount > 0 ? 'text-[#9F1239]' : ''
                }`}
                aria-hidden="true"
              />
              <span>Needs attention</span>
            </span>
            <span
              className={`font-mono text-xs font-bold tabular-nums ${
                attentionCount > 0
                  ? 'border border-[#111111] bg-[#FFE4E6] px-1.5 py-0.5 text-[#9F1239]'
                  : ''
              }`}
            >
              {formatNumber(attentionCount)}
            </span>
          </button>
        </div>

        <div>
          <div className="flex items-center justify-between px-2 mb-2.5">
            <span className="text-xs font-bold text-[#525252]">Repositories</span>
            <button
              onClick={onOpenAddModal}
              className="nb-btn bg-white text-[#111111] p-1"
              title="Add repository"
              aria-label="Add repository"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            </button>
          </div>

          {watchlist.length === 0 ? (
            <p className="px-2 py-2 text-xs text-[#525252]">No repositories tracked yet.</p>
          ) : hasGroups ? (
            <div className="space-y-4">
              {groupedSections.map(([groupName, items]) => (
                <div key={groupName || 'ungrouped'}>
                  <p className="px-2 mb-1 text-[10px] font-extrabold uppercase tracking-wider text-[#737373]">
                    {groupName || 'Other'}
                  </p>
                  <ul className="space-y-1">{items.map(renderRepoItem)}</ul>
                </div>
              ))}
            </div>
          ) : (
            <ul className="space-y-1">{watchlist.map(renderRepoItem)}</ul>
          )}
        </div>
      </nav>

      <div className="border-t-2 border-[#111111] p-3.5 space-y-3 shrink-0 bg-[#F4F0E6]">
        <button
          onClick={() => {
            onOpenSettings();
            onCloseMobile();
          }}
          className="nb-btn w-full flex items-center justify-between bg-white px-3 py-2 text-xs font-bold text-[#111111]"
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            <Settings className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            <span>Settings</span>
          </span>
          <span className="font-mono text-[10px] opacity-65">Backup &amp; Alerts</span>
        </button>

        {rateLimit && (
          <div className="px-1 text-xs">
            <div className="flex items-center justify-between font-bold text-[#111111]">
              <span>API quota</span>
              <span
                className={`font-mono tabular-nums ${
                  isLowQuota ? 'text-[#B45309]' : ''
                }`}
              >
                {formatNumber(rateLimit.remaining)}/{formatNumber(rateLimit.limit)}
              </span>
            </div>
            <div className="mt-1.5 h-3 w-full overflow-hidden border-2 border-[#111111] bg-white">
              <div
                className={`h-full w-full origin-left transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  isLowQuota ? 'bg-[#FFD43B]' : 'bg-[#2563EB]'
                }`}
                style={{
                  transform: `scaleX(${Math.min(1, Math.max(0, rateLimit.remaining / Math.max(1, rateLimit.limit)))})`,
                }}
              />
            </div>
            <p className="mt-1.5 text-[11px] font-medium text-[#525252]">
              {isLowQuota && resetText
                ? `Low quota · ${resetText}`
                : rateLimit.limit > 60
                  ? 'Authenticated GitHub token'
                  : 'No GitHub token needed'}
            </p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-68 shrink-0 h-screen sticky top-0">{content}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="bl-modal-backdrop fixed inset-0 bg-black/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="bl-drawer-panel relative z-10 w-72 max-w-[85vw] h-full">{content}</aside>
        </div>
      )}
    </>
  );
}
