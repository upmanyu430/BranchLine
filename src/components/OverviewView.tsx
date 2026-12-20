import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  Plus,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import type { BuildState, RepoOverview, WatchedRepo } from '../types/github';
import {
  downloadCsvReport,
  downloadMarkdownReport,
  downloadWatchlistJson,
} from '../lib/exportReport';
import {
  formatCompact,
  formatNumber,
  formatRelativeTime,
  languageColor,
  pluralize,
  safeUrl,
} from '../lib/format';
import { BuildStatusIndicator } from './BuildStatusIndicator';
import { Sparkline } from './Sparkline';

type FilterStatus = 'all' | 'passing' | 'building' | 'failed' | 'none';
type SortField = 'pushed' | 'commits' | 'merges' | 'worktrees' | 'name';

interface OverviewViewProps {
  watchlist: WatchedRepo[];
  groups: string[];
  overviews: Record<string, RepoOverview>;
  loadingMap: Record<string, boolean>;
  errorMap: Record<string, string>;
  onSelectRepo: (owner: string, repo: string) => void;
  onRemoveRepo: (fullName: string) => void;
  onSetRepoGroup: (fullName: string, group: string) => void;
  onOpenAddModal: () => void;
  onRetryRepo: (owner: string, repo: string) => void;
  onResetDefaults: () => void;
  onNotify: (msg: string) => void;
}

const PAGE_SIZE = 50;

export function OverviewView({
  watchlist,
  groups,
  overviews,
  loadingMap,
  errorMap,
  onSelectRepo,
  onRemoveRepo,
  onSetRepoGroup,
  onOpenAddModal,
  onRetryRepo,
  onResetDefaults,
  onNotify,
}: OverviewViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [sortField, setSortField] = useState<SortField>('pushed');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [exportOpen, setExportOpen] = useState(false);
  const [page, setPage] = useState(1);
  const exportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPage(1);
  }, [query, statusFilter, groupFilter, sortField, sortDir, watchlist.length]);

  useEffect(() => {
    if (!exportOpen) return;
    function onDown(e: MouseEvent) {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setExportOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [exportOpen]);

  const aggregate = useMemo(() => {
    let passing = 0;
    let building = 0;
    let failed = 0;
    let mergedPrs = 0;
    let openPrs = 0;
    let worktrees = 0;
    let commitsTotal = 0;
    let loaded = 0;

    for (const item of watchlist) {
      const ov = overviews[item.fullName.toLowerCase()];
      if (!ov) continue;
      loaded += 1;
      if (ov.buildState === 'passing') passing += 1;
      else if (ov.buildState === 'building') building += 1;
      else if (ov.buildState === 'failed') failed += 1;
      mergedPrs += ov.prSummary.mergedRecent;
      openPrs += ov.openPrCount;
      worktrees += ov.activeWorktreeCount;
      commitsTotal += ov.totalCommits;
    }

    return {
      total: watchlist.length,
      loaded,
      passing,
      building,
      failed,
      mergedPrs,
      openPrs,
      worktrees,
      commitsTotal,
    };
  }, [watchlist, overviews]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = watchlist.filter((item) => {
      const ov = overviews[item.fullName.toLowerCase()];
      if (q) {
        const hay = `${item.fullName} ${item.group || ''} ${ov?.description || ''} ${ov?.language || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (groupFilter !== 'all' && (item.group || '') !== groupFilter) {
        return false;
      }
      if (statusFilter !== 'all') {
        const state: BuildState = ov?.buildState || 'none';
        if (state !== statusFilter) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      const oa = overviews[a.fullName.toLowerCase()];
      const ob = overviews[b.fullName.toLowerCase()];
      const mult = sortDir === 'asc' ? 1 : -1;

      if (sortField === 'name') {
        return a.fullName.localeCompare(b.fullName) * mult;
      }
      if (sortField === 'commits') {
        return ((oa?.totalCommits ?? -1) - (ob?.totalCommits ?? -1)) * mult;
      }
      if (sortField === 'merges') {
        return ((oa?.prSummary.mergedRecent ?? -1) - (ob?.prSummary.mergedRecent ?? -1)) * mult;
      }
      if (sortField === 'worktrees') {
        return ((oa?.activeWorktreeCount ?? -1) - (ob?.activeWorktreeCount ?? -1)) * mult;
      }
      const ta = oa?.pushedAt ? Date.parse(oa.pushedAt) : 0;
      const tb = ob?.pushedAt ? Date.parse(ob.pushedAt) : 0;
      return (ta - tb) * mult;
    });

    return filtered;
  }, [watchlist, overviews, query, groupFilter, statusFilter, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(
    () => rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [rows, safePage],
  );

  function toggleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir(field === 'name' ? 'asc' : 'desc');
    }
  }

  const filterOptions: Array<{ id: FilterStatus; label: string; count: number }> = [
    { id: 'all', label: 'All', count: watchlist.length },
    { id: 'passing', label: 'Passing', count: aggregate.passing },
    { id: 'building', label: 'Building', count: aggregate.building },
    { id: 'failed', label: 'Failed', count: aggregate.failed },
  ];

  if (watchlist.length === 0) {
    return (
      <div className="nb-surface mx-auto max-w-2xl p-10 text-center mt-10">
        <h1 className="text-2xl font-extrabold tracking-tight text-[#111111]">
          Track your first GitHub repository
        </h1>
        <p className="mt-2 text-sm text-[#525252]">
          Add any public repository or import from a GitHub username to monitor build status, merges, active worktrees, and commit velocity.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={onOpenAddModal}
            className="nb-btn inline-flex items-center gap-1.5 bg-[#2563EB] px-4 py-2.5 text-sm font-bold text-white"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Add repository</span>
          </button>
          <button
            onClick={onResetDefaults}
            className="nb-btn bg-[#D8FF3E] px-4 py-2.5 text-sm font-bold text-[#111111]"
          >
            Restore sample repos
          </button>
        </div>
        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#111111] bg-[#F4F0E6] px-4 py-3 text-xs">
            <span className="font-mono font-bold text-[#111111] tabular-nums">
              Showing {formatNumber((safePage - 1) * PAGE_SIZE + 1)}–
              {formatNumber(Math.min(safePage * PAGE_SIZE, rows.length))} of {formatNumber(rows.length)}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="nb-btn bg-white px-3 py-1.5 font-bold text-[#111111] disabled:opacity-50"
              >
                Previous
              </button>
              <span className="font-mono font-bold text-[#525252] tabular-nums whitespace-nowrap">
                {formatNumber(safePage)} / {formatNumber(totalPages)}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="nb-btn bg-white px-3 py-1.5 font-bold text-[#111111] disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#111111]">
          Repository progress
        </h1>
        <p className="mt-1.5 text-sm font-medium text-[#525252]">
          Live builds, pull request merges, active branch worktrees, and commit velocity across your tracked repositories.
        </p>
      </div>

      <section
        aria-label="Aggregate repository metrics"
        className="nb-surface bl-stagger grid grid-cols-2 lg:grid-cols-5 divide-y-2 lg:divide-y-0 lg:divide-x-2 divide-[#111111]"
      >
        <div className="p-4 sm:p-5 bg-white">
          <p className="text-xs font-bold text-[#525252]">
            Tracked repos
          </p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">
            {formatNumber(aggregate.total)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252]">
            {formatNumber(aggregate.loaded)} synced
          </p>
        </div>

        <div className="p-4 sm:p-5 bg-[#D8FF3E] text-[#111111]">
          <p className="text-xs font-bold text-[#111111]/75">
            Passing builds
          </p>
          <p className="mt-2 font-mono text-2xl xl:text-3xl font-bold tabular-nums text-[#111111] whitespace-nowrap">
            {formatNumber(aggregate.passing)}
            <span className="text-lg xl:text-2xl opacity-45">/{formatNumber(aggregate.loaded || aggregate.total)}</span>
          </p>
          <p className="mt-1 text-xs font-bold text-[#111111]/80 tabular-nums">
            {aggregate.loaded === 0
              ? 'Not synced'
              : aggregate.failed > 0
                ? `${formatNumber(aggregate.failed)} failed`
                : aggregate.building > 0
                  ? `${formatNumber(aggregate.building)} building`
                  : aggregate.passing > 0
                    ? 'All green'
                    : 'No CI runs'}
          </p>
        </div>

        <div className="p-4 sm:p-5 bg-white">
          <p className="text-xs font-bold text-[#525252]">
            Recent merges
          </p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">
            {formatNumber(aggregate.mergedPrs)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252] tabular-nums">
            {formatNumber(aggregate.openPrs)} open {pluralize(aggregate.openPrs, 'PR')}
          </p>
        </div>

        <div className="p-4 sm:p-5 bg-white">
          <p className="text-xs font-bold text-[#525252]">
            Active worktrees
          </p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">
            {formatNumber(aggregate.worktrees)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252]">
            Branches & open PRs
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 p-4 sm:p-5 bg-white">
          <p className="text-xs font-bold text-[#525252]">
            Total commits
          </p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">
            {formatCompact(aggregate.commitsTotal)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252]">
            Default branches
          </p>
        </div>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex flex-wrap border-2 border-[#111111] bg-white shadow-[2px_2px_0px_0px_#111111]">
            {filterOptions.map((opt, idx) => (
              <button
                key={opt.id}
                onClick={() => setStatusFilter(opt.id)}
                className={`px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  idx > 0 ? 'border-l-2 border-[#111111]' : ''
                } ${
                  statusFilter === opt.id
                    ? 'bg-[#111111] text-[#D8FF3E]'
                    : 'text-[#111111] hover:bg-[#F4F0E6]'
                }`}
              >
                {opt.label} <span className="opacity-70">{formatNumber(opt.count)}</span>
              </button>
            ))}
          </div>

          {groups.length > 0 && (
            <div className="inline-flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setGroupFilter('all')}
                className={`px-2.5 py-1.5 border-2 border-[#111111] text-[11px] font-bold ${
                  groupFilter === 'all' ? 'bg-[#D8FF3E] text-[#111111]' : 'bg-white text-[#111111] hover:bg-[#F4F0E6]'
                }`}
              >
                All groups
              </button>
              {groups.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroupFilter(groupFilter === g ? 'all' : g)}
                  className={`px-2.5 py-1.5 border-2 border-[#111111] text-[11px] font-bold ${
                    groupFilter === g ? 'bg-[#D8FF3E] text-[#111111]' : 'bg-white text-[#111111] hover:bg-[#F4F0E6]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#525252] stroke-[2.5]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter repositories…"
              className="nb-input w-full pl-9 pr-3 py-2 text-xs font-bold placeholder:text-[#737373] placeholder:font-normal"
            />
          </div>

          <div ref={exportRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setExportOpen((o) => !o)}
              className="nb-btn inline-flex items-center gap-1.5 bg-white px-3 py-2 text-xs font-bold text-[#111111] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
              <span className="hidden sm:inline">Export</span>
              <ChevronDown className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
            </button>
            {exportOpen && (
              <div className="nb-surface bl-popover-top-right absolute right-0 top-full z-40 mt-2 w-48 overflow-hidden bg-white">
                <button
                  type="button"
                  onClick={() => {
                    downloadMarkdownReport(watchlist, overviews);
                    setExportOpen(false);
                    onNotify('Downloaded Markdown report');
                  }}
                  className="block w-full px-3.5 py-2.5 text-left text-xs font-bold text-[#111111] hover:bg-[#D8FF3E]"
                >
                  Markdown report (.md)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadCsvReport(watchlist, overviews);
                    setExportOpen(false);
                    onNotify('Downloaded CSV snapshot');
                  }}
                  className="block w-full border-t-2 border-[#111111]/15 px-3.5 py-2.5 text-left text-xs font-bold text-[#111111] hover:bg-[#D8FF3E]"
                >
                  CSV snapshot (.csv)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadWatchlistJson(watchlist);
                    setExportOpen(false);
                    onNotify('Exported watchlist JSON');
                  }}
                  className="block w-full border-t-2 border-[#111111]/15 px-3.5 py-2.5 text-left text-xs font-bold text-[#111111] hover:bg-[#D8FF3E]"
                >
                  Watchlist JSON (.json)
                </button>
              </div>
            )}
          </div>
        </div>
        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#111111] bg-[#F4F0E6] px-4 py-3 text-xs">
            <span className="font-mono font-bold text-[#111111] tabular-nums">
              Showing {formatNumber((safePage - 1) * PAGE_SIZE + 1)}–
              {formatNumber(Math.min(safePage * PAGE_SIZE, rows.length))} of {formatNumber(rows.length)}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="nb-btn bg-white px-3 py-1.5 font-bold text-[#111111] disabled:opacity-50"
              >
                Previous
              </button>
              <span className="font-mono font-bold text-[#525252] tabular-nums whitespace-nowrap">
                {formatNumber(safePage)} / {formatNumber(totalPages)}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="nb-btn bg-white px-3 py-1.5 font-bold text-[#111111] disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="nb-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-[#111111] bg-[#F4F0E6] text-xs font-extrabold text-[#111111]">
                <th className="py-3.5 pl-4 pr-3">
                  <button
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:underline underline-offset-4 whitespace-nowrap"
                  >
                    <span>Repository</span>
                    <ArrowUpDown className="h-3.5 w-3.5 stroke-[2.5]" />
                  </button>
                </th>
                <th className="py-3.5 px-3 whitespace-nowrap">Build</th>
                <th className="py-3.5 px-3 text-right whitespace-nowrap">
                  <button
                    onClick={() => toggleSort('merges')}
                    className="inline-flex items-center gap-1 hover:underline underline-offset-4"
                  >
                    <span>Merges</span>
                    <ArrowUpDown className="h-3.5 w-3.5 stroke-[2.5]" />
                  </button>
                </th>
                <th className="py-3.5 px-3 text-right whitespace-nowrap">
                  <button
                    onClick={() => toggleSort('worktrees')}
                    className="inline-flex items-center gap-1 hover:underline underline-offset-4"
                  >
                    <span>Worktrees</span>
                    <ArrowUpDown className="h-3.5 w-3.5 stroke-[2.5]" />
                  </button>
                </th>
                <th className="py-3.5 px-3 text-right whitespace-nowrap">
                  <button
                    onClick={() => toggleSort('commits')}
                    className="inline-flex items-center gap-1 hover:underline underline-offset-4"
                  >
                    <span>Commits</span>
                    <ArrowUpDown className="h-3.5 w-3.5 stroke-[2.5]" />
                  </button>
                </th>
                <th className="hidden xl:table-cell py-3.5 px-3 whitespace-nowrap">
                  12-week trend
                </th>
                <th className="hidden md:table-cell py-3.5 px-3 text-right whitespace-nowrap">
                  <button
                    onClick={() => toggleSort('pushed')}
                    className="inline-flex items-center gap-1 hover:underline underline-offset-4"
                  >
                    <span>Last push</span>
                    <ArrowUpDown className="h-3.5 w-3.5 stroke-[2.5]" />
                  </button>
                </th>
                <th className="py-3.5 pl-2 pr-4 text-right whitespace-nowrap">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-[#111111] text-sm">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center text-sm font-medium text-[#525252]">
                    No repositories match your current filter.
                  </td>
                </tr>
              ) : (
                pagedRows.map((item) => {
                  const key = item.fullName.toLowerCase();
                  const ov = overviews[key];
                  const isLoading = Boolean(loadingMap[key]) && !ov;
                  const error = errorMap[key];
                  const ghHref = safeUrl(ov?.url) || `https://github.com/${item.owner}/${item.repo}`;

                  if (isLoading) {
                    return (
                      <tr key={item.fullName} className="animate-pulse">
                        <td className="py-4 pl-4 pr-3">
                          <div className="h-4 w-40 bg-[#E5E0D5]" />
                          <div className="mt-2 h-3 w-56 bg-[#F0ECE2]" />
                        </td>
                        <td className="py-4 px-3">
                          <div className="h-4 w-16 bg-[#E5E0D5]" />
                        </td>
                        <td className="py-4 px-3">
                          <div className="ml-auto h-4 w-12 bg-[#E5E0D5]" />
                        </td>
                        <td className="py-4 px-3">
                          <div className="ml-auto h-4 w-10 bg-[#E5E0D5]" />
                        </td>
                        <td className="py-4 px-3">
                          <div className="ml-auto h-4 w-14 bg-[#E5E0D5]" />
                        </td>
                        <td className="hidden xl:table-cell py-4 px-3">
                          <div className="h-6 w-24 bg-[#F0ECE2]" />
                        </td>
                        <td className="hidden md:table-cell py-4 px-3">
                          <div className="ml-auto h-4 w-14 bg-[#E5E0D5]" />
                        </td>
                        <td className="py-4 pl-2 pr-4" />
                      </tr>
                    );
                  }

                  if (error && !ov) {
                    return (
                      <tr key={item.fullName} className="bg-[#FFE4E6]">
                        <td colSpan={7} className="py-4 pl-4 pr-3">
                          <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                            <span className="font-mono text-[#111111]">
                              {item.fullName}
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-[#9F1239]">
                              <AlertTriangle className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                              <span>{error}</span>
                            </span>
                            <button
                              onClick={() => onRetryRepo(item.owner, item.repo)}
                              className="underline text-[#111111]"
                            >
                              Retry
                            </button>
                          </div>
                        </td>
                        <td className="py-4 pl-2 pr-4 text-right">
                          <button
                            onClick={() => onRemoveRepo(item.fullName)}
                            className="p-1.5 text-[#111111] hover:bg-[#111111] hover:text-white"
                            aria-label={`Remove ${item.fullName}`}
                          >
                            <Trash2 className="h-3.5 w-3.5 stroke-[2.5]" />
                          </button>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr
                      key={item.fullName}
                      onClick={() => onSelectRepo(item.owner, item.repo)}
                      className="group cursor-pointer hover:bg-[#FAF7EE] transition-colors"
                    >
                      <td className="py-4 pl-4 pr-3 max-w-[340px]">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                          <span className="font-bold text-[#111111] truncate max-w-full" title={item.fullName}>
                            <span className="font-normal text-[#6B6B6B]">
                              {item.owner}/
                            </span>
                            {item.repo}
                          </span>
                          {ov?.latestRelease?.tagName && (
                            <span
                              className="font-mono text-[11px] font-medium text-[#525252] whitespace-nowrap max-w-[140px] truncate shrink-0"
                              title={ov.latestRelease.tagName}
                            >
                              {ov.latestRelease.tagName}
                            </span>
                          )}
                          {item.group && (
                            <span dir="auto" className="border border-[#111111] bg-[#F4F0E6] px-1.5 py-0.5 text-[10px] font-bold text-[#111111] whitespace-nowrap shrink-0 max-w-[120px] truncate" title={item.group}>
                              {item.group}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-[#525252] truncate">
                          {ov?.language && (
                            <span className="inline-flex items-center gap-1.5 shrink-0 font-medium">
                              <span
                                className="h-2.5 w-2.5 border border-[#111111]"
                                style={{ backgroundColor: languageColor(ov.language) }}
                                aria-hidden="true"
                              />
                              <span>{ov.language}</span>
                            </span>
                          )}
                          {ov?.language && <span aria-hidden="true">·</span>}
                          <span className="font-mono shrink-0">{ov?.defaultBranch || 'main'}</span>
                          {ov?.stale && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-bold text-[#B45309] shrink-0">
                                Cached
                              </span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-4 px-3 align-middle">
                        {ov ? (
                          <div>
                            <BuildStatusIndicator state={ov.buildState} useShortLabel />
                            <p className="mt-0.5 font-mono text-[11px] text-[#525252] tabular-nums whitespace-nowrap">
                              {ov.recentPassRate !== null
                                ? `${ov.recentPassRate}% pass`
                                : ov.buildSource === 'status'
                                  ? 'Commit check'
                                  : 'No runs'}
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs text-[#737373]">—</span>
                        )}
                      </td>

                      <td className="py-4 px-3 text-right align-middle whitespace-nowrap">
                        {ov ? (
                          <div>
                            <span className="font-mono text-sm font-bold tabular-nums text-[#111111]">
                              {formatNumber(ov.prSummary.mergedRecent)}
                            </span>
                            <p className="mt-0.5 font-mono text-[11px] text-[#525252] tabular-nums">
                              {formatNumber(ov.openPrCount)} open
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs text-[#737373]">—</span>
                        )}
                      </td>

                      <td className="py-4 px-3 text-right align-middle whitespace-nowrap">
                        {ov ? (
                          <div>
                            <span className="font-mono text-sm font-bold tabular-nums text-[#111111]">
                              {ov.branchesCapped ? `${formatNumber(ov.activeWorktreeCount)}+` : formatNumber(ov.activeWorktreeCount)}
                            </span>
                            <p className="mt-0.5 font-mono text-[11px] text-[#525252] tabular-nums">
                              {ov.branchesCapped ? `${formatNumber(ov.branchCount)}+` : formatNumber(ov.branchCount)} br
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs text-[#737373]">—</span>
                        )}
                      </td>

                      <td className="py-4 px-3 text-right align-middle whitespace-nowrap">
                        {ov ? (
                          <div>
                            <span className="font-mono text-sm font-bold tabular-nums text-[#111111]">
                              {formatNumber(ov.totalCommits)}
                            </span>
                            <p className="mt-0.5 font-mono text-[11px] text-[#525252] tabular-nums">
                              {ov.commitsLast12Weeks !== null
                                ? `${formatCompact(ov.commitsLast12Weeks)} / 12w`
                                : ov.latestCommit?.sha || '—'}
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs text-[#737373]">—</span>
                        )}
                      </td>

                      <td
                        className="hidden xl:table-cell py-4 px-3 align-middle"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {ov ? (
                          <Sparkline
                            data={ov.commitSparkline}
                            ready={ov.sparklineReady}
                            idSuffix={ov.fullName}
                          />
                        ) : null}
                      </td>

                      <td className="hidden md:table-cell py-4 px-3 text-right align-middle whitespace-nowrap">
                        <span className="font-mono text-xs font-medium tabular-nums text-[#525252]">
                          {formatRelativeTime(ov?.pushedAt)}
                        </span>
                      </td>

                      <td
                        className="py-4 pl-2 pr-4 text-right align-middle whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              const next = window.prompt(
                                `Group label for ${item.fullName} (leave empty to clear):`,
                                item.group || '',
                              );
                              if (next !== null) {
                                onSetRepoGroup(item.fullName, next);
                                onNotify(
                                  next.trim()
                                    ? `Assigned ${item.repo} to "${next.trim()}"`
                                    : `Cleared group for ${item.repo}`,
                                );
                              }
                            }}
                            className="p-1.5 border-2 border-transparent text-[#525252] hover:border-[#111111] hover:bg-white hover:text-[#111111]"
                            title="Set group tag"
                            aria-label={`Set group tag for ${item.fullName}`}
                          >
                            <Tag className="h-3.5 w-3.5 stroke-[2.5]" />
                          </button>
                          <a
                            href={ghHref}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 border-2 border-transparent text-[#525252] hover:border-[#111111] hover:bg-white hover:text-[#111111]"
                            title="Open on GitHub"
                            aria-label={`Open ${item.fullName} on GitHub`}
                          >
                            <ExternalLink className="h-3.5 w-3.5 stroke-[2.5]" />
                          </a>
                          <button
                            onClick={() => onRemoveRepo(item.fullName)}
                            className="p-1.5 border-2 border-transparent text-[#525252] hover:border-[#111111] hover:bg-[#FFE4E6] hover:text-[#9F1239]"
                            title="Remove repository"
                            aria-label={`Remove ${item.fullName}`}
                          >
                            <Trash2 className="h-3.5 w-3.5 stroke-[2.5]" />
                          </button>
                          <button
                            onClick={() => onSelectRepo(item.owner, item.repo)}
                            className="p-1.5 border-2 border-transparent text-[#111111] group-hover:bg-[#D8FF3E] group-hover:border-[#111111]"
                            aria-label={`Open ${item.fullName} details`}
                          >
                            <ChevronRight className="h-4 w-4 stroke-[2.5]" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#111111] bg-[#F4F0E6] px-4 py-3 text-xs">
            <span className="font-mono font-bold text-[#111111] tabular-nums">
              Showing {formatNumber((safePage - 1) * PAGE_SIZE + 1)}–
              {formatNumber(Math.min(safePage * PAGE_SIZE, rows.length))} of {formatNumber(rows.length)}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="nb-btn bg-white px-3 py-1.5 font-bold text-[#111111] disabled:opacity-50"
              >
                Previous
              </button>
              <span className="font-mono font-bold text-[#525252] tabular-nums whitespace-nowrap">
                {formatNumber(safePage)} / {formatNumber(totalPages)}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="nb-btn bg-white px-3 py-1.5 font-bold text-[#111111] disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      <p className="text-xs font-medium text-[#525252]">
        Merge totals on the overview reflect each repository’s latest 100 updated pull requests. Click any row for full merge velocity, build run logs, branch divergence, and commit history.
      </p>
    </div>
  );
}
