import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Download,
  GitBranch,
  LayoutGrid,
  Plus,
  RefreshCw,
  Search,
  Settings,
  X,
} from 'lucide-react';
import type { RepoOverview, WatchedRepo } from '../types/github';
import type { DetailTab } from './repo/RepoDetailView';
import { BuildStatusIndicator } from './BuildStatusIndicator';

type PaletteItem = {
  id: string;
  section: 'Navigation' | 'Repositories' | 'Detail tabs' | 'Actions';
  label: string;
  sublabel?: string;
  shortcut?: string;
  icon: React.ReactNode;
  badge?: React.ReactNode;
  onSelect: () => void;
};

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  watchlist: WatchedRepo[];
  overviews: Record<string, RepoOverview>;
  selectedRepo: { owner: string; repo: string } | null;
  onSelectOverview: () => void;
  onSelectAttention: () => void;
  onSelectRepo: (owner: string, repo: string) => void;
  onSelectTab: (tab: DetailTab) => void;
  onOpenAddModal: () => void;
  onOpenSettings: () => void;
  onRefresh: () => void;
  onExportMarkdown: () => void;
  onExportCsv: () => void;
}

export function CommandPalette({
  open,
  onClose,
  watchlist,
  overviews,
  selectedRepo,
  onSelectOverview,
  onSelectAttention,
  onSelectRepo,
  onSelectTab,
  onOpenAddModal,
  onOpenSettings,
  onRefresh,
  onExportMarkdown,
  onExportCsv,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [
      {
        id: 'nav:overview',
        section: 'Navigation',
        label: 'Overview',
        sublabel: 'All tracked repositories',
        icon: <LayoutGrid className="h-4 w-4 stroke-[2.5]" />,
        onSelect: () => {
          onSelectOverview();
          onClose();
        },
      },
      {
        id: 'nav:attention',
        section: 'Navigation',
        label: 'Needs attention',
        sublabel: 'Failing builds, active runs, and high PR queues',
        icon: <AlertTriangle className="h-4 w-4 stroke-[2.5]" />,
        onSelect: () => {
          onSelectAttention();
          onClose();
        },
      },
    ];

    if (selectedRepo) {
      const tabs: Array<{ id: DetailTab; label: string; key: string }> = [
        { id: 'overview', label: 'Overview tab', key: '1' },
        { id: 'builds', label: 'Builds tab', key: '2' },
        { id: 'worktrees', label: 'Worktrees tab', key: '3' },
        { id: 'merges', label: 'Merges tab', key: '4' },
        { id: 'commits', label: 'Commits tab', key: '5' },
      ];
      for (const t of tabs) {
        list.push({
          id: `tab:${t.id}`,
          section: 'Detail tabs',
          label: `${selectedRepo.repo} · ${t.label}`,
          shortcut: t.key,
          icon: <ArrowRight className="h-4 w-4 stroke-[2.5]" />,
          onSelect: () => {
            onSelectTab(t.id);
            onClose();
          },
        });
      }
    }

    for (const repo of watchlist) {
      const ov = overviews[repo.fullName.toLowerCase()];
      list.push({
        id: `repo:${repo.fullName}`,
        section: 'Repositories',
        label: repo.fullName,
        sublabel: repo.group ? `Group: ${repo.group}` : ov?.language || undefined,
        icon: <GitBranch className="h-4 w-4 stroke-[2.5]" />,
        badge: ov ? <BuildStatusIndicator state={ov.buildState} compact /> : undefined,
        onSelect: () => {
          onSelectRepo(repo.owner, repo.repo);
          onClose();
        },
      });
    }

    list.push(
      {
        id: 'act:add',
        section: 'Actions',
        label: 'Add repository',
        sublabel: 'Add by URL or import from GitHub username',
        icon: <Plus className="h-4 w-4 stroke-[2.5]" />,
        onSelect: () => {
          onClose();
          onOpenAddModal();
        },
      },
      {
        id: 'act:refresh',
        section: 'Actions',
        label: 'Refresh data',
        sublabel: 'Fetch fresh snapshots from GitHub',
        icon: <RefreshCw className="h-4 w-4 stroke-[2.5]" />,
        onSelect: () => {
          onClose();
          onRefresh();
        },
      },
      {
        id: 'act:settings',
        section: 'Actions',
        label: 'Settings',
        sublabel: 'Token, auto-refresh, notifications, and backup',
        icon: <Settings className="h-4 w-4 stroke-[2.5]" />,
        onSelect: () => {
          onClose();
          onOpenSettings();
        },
      },
      {
        id: 'act:md',
        section: 'Actions',
        label: 'Export Markdown report',
        sublabel: 'Download weekly progress summary (.md)',
        icon: <Download className="h-4 w-4 stroke-[2.5]" />,
        onSelect: () => {
          onClose();
          onExportMarkdown();
        },
      },
      {
        id: 'act:csv',
        section: 'Actions',
        label: 'Export CSV snapshot',
        sublabel: 'Download spreadsheet-ready metrics (.csv)',
        icon: <Download className="h-4 w-4 stroke-[2.5]" />,
        onSelect: () => {
          onClose();
          onExportCsv();
        },
      },
    );

    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((item) => {
      const hay = `${item.label} ${item.sublabel || ''} ${item.section}`.toLowerCase();
      return hay.includes(q);
    });
  }, [
    query,
    watchlist,
    overviews,
    selectedRepo,
    onSelectOverview,
    onSelectAttention,
    onSelectRepo,
    onSelectTab,
    onOpenAddModal,
    onOpenSettings,
    onRefresh,
    onExportMarkdown,
    onExportCsv,
    onClose,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (items.length ? (i + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].onSelect();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, items, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[10vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div className="fixed inset-0 bg-black/55" onClick={onClose} aria-hidden="true" />
      <div className="nb-surface relative z-10 w-full max-w-xl overflow-hidden bg-white">
        <div className="flex items-center gap-2.5 border-b-2 border-[#111111] bg-[#F4F0E6] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 stroke-[2.5] text-[#111111]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a repo, tab, or action…"
            className="w-full bg-transparent text-sm font-bold text-[#111111] placeholder:font-normal placeholder:text-[#737373] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="border-2 border-[#111111] bg-white p-1 text-[#111111] hover:bg-[#D8FF3E]"
            aria-label="Close command palette"
          >
            <X className="h-3.5 w-3.5 stroke-[2.5]" />
          </button>
        </div>

        <ul className="max-h-[55vh] divide-y-2 divide-[#111111]/10 overflow-y-auto">
          {items.length === 0 ? (
            <li className="px-4 py-10 text-center text-xs font-medium text-[#525252]">
              No matching repositories or commands.
            </li>
          ) : (
            items.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={item.onSelect}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                      active ? 'bg-[#D8FF3E] text-[#111111]' : 'bg-white text-[#111111] hover:bg-[#FAF7EE]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="shrink-0">{item.icon}</span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold">{item.label}</p>
                        {item.sublabel && (
                          <p className="truncate text-[11px] font-medium text-[#525252]">
                            {item.sublabel}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {item.badge}
                      {item.shortcut && (
                        <kbd className="border-2 border-[#111111] bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold">
                          {item.shortcut}
                        </kbd>
                      )}
                      <span className="hidden sm:inline font-mono text-[10px] font-bold uppercase opacity-60">
                        {item.section}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div className="flex items-center justify-between border-t-2 border-[#111111] bg-[#F4F0E6] px-4 py-2 text-[11px] font-bold text-[#525252]">
          <span>Use ↑↓ arrows and Enter</span>
          <span className="font-mono">Esc to close</span>
        </div>
      </div>
    </div>
  );
}
