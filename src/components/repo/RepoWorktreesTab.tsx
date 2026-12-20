import { useMemo, useState } from 'react';
import {
  ExternalLink,
  GitBranch,
  GitPullRequest,
  Lock,
  Pin,
  Search,
} from 'lucide-react';
import type { WorktreesResponse } from '../../types/github';
import { formatNumber, formatRelativeTime, safeUrl } from '../../lib/format';

type WorktreeFilter = 'all' | 'with-pr' | 'protected' | 'branch' | 'fork-pr';

export function RepoWorktreesTab({
  data,
  loading,
  error,
  pinnedBranches,
  onTogglePinnedBranch,
  onRetry,
  onInspectBranchCommits,
}: {
  data: WorktreesResponse | null;
  loading: boolean;
  error: string | null;
  pinnedBranches: string[];
  onTogglePinnedBranch: (branch: string) => void;
  onRetry: () => void;
  onInspectBranchCommits: (branch: string) => void;
}) {
  const [filter, setFilter] = useState<WorktreeFilter>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.worktrees || []).filter((item) => {
      if (filter === 'with-pr' && !item.linkedPr) return false;
      if (filter === 'protected' && !item.protected) return false;
      if (filter === 'branch' && item.kind !== 'branch' && item.kind !== 'default') return false;
      if (filter === 'fork-pr' && item.kind !== 'fork-pr') return false;
      if (q) {
        const hay = `${item.name} ${item.linkedPr?.title || ''} ${item.linkedPr?.authorLogin || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, filter, query]);

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="nb-surface h-24 animate-pulse" />
        <div className="nb-surface h-72 animate-pulse" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="border-2 border-[#111111] bg-[#FFE4E6] p-6 text-sm font-bold text-[#9F1239] shadow-[4px_4px_0px_0px_#111111]">
        <p>{error}</p>
        <button
          onClick={onRetry}
          className="nb-btn mt-3 bg-white px-3.5 py-1.5 text-xs font-bold text-[#111111]"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const filterButtons: Array<{ id: WorktreeFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: data.worktrees.length },
    { id: 'with-pr', label: 'With PR', count: data.worktrees.filter((w) => w.linkedPr).length },
    { id: 'protected', label: 'Protected', count: data.protectedCount },
    {
      id: 'fork-pr',
      label: 'Fork PRs',
      count: data.worktrees.filter((w) => w.kind === 'fork-pr').length,
    },
  ];

  return (
    <div className="space-y-6">
      <section className="nb-surface grid grid-cols-2 lg:grid-cols-4 divide-y-2 lg:divide-y-0 lg:divide-x-2 divide-[#111111]">
        <div className="p-4 sm:p-5 bg-[#D8FF3E] text-[#111111]">
          <p className="text-xs font-bold text-[#111111]/75">Active worktrees</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums">
            {data.branchesCapped ? `${formatNumber(data.activeWorktrees)}+` : formatNumber(data.activeWorktrees)}
          </p>
          <p className="mt-1 text-xs font-bold text-[#111111]/75">
            Branches & open PR heads
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-bold text-[#525252]">Origin branches</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">
            {data.branchesCapped ? `${formatNumber(data.totalBranches)}+` : formatNumber(data.totalBranches)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252]">
            Default: <span className="font-mono font-bold">{data.defaultBranch}</span>
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-bold text-[#525252]">Open PR worktrees</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">
            {formatNumber(data.openPrCount)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252] tabular-nums">
            {formatNumber(data.draftPrCount)} marked as draft
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-bold text-[#525252]">Protected branches</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">
            {formatNumber(data.protectedCount)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252]">
            Branch rules enabled
          </p>
        </div>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex flex-wrap border-2 border-[#111111] bg-white shadow-[2px_2px_0px_0px_#111111]">
          {filterButtons.map((opt, idx) => (
            <button
              key={opt.id}
              onClick={() => setFilter(opt.id)}
              className={`px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap tabular-nums ${
                idx > 0 ? 'border-l-2 border-[#111111]' : ''
              } ${
                filter === opt.id
                  ? 'bg-[#111111] text-[#D8FF3E]'
                  : 'text-[#111111] hover:bg-[#F4F0E6]'
              }`}
            >
              {opt.label} <span className="opacity-70">{formatNumber(opt.count)}</span>
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#525252] stroke-[2.5]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter branches or PRs…"
            className="nb-input w-full pl-9 pr-3 py-2 text-xs font-bold placeholder:text-[#737373] placeholder:font-normal"
          />
        </div>
      </div>

      <div className="nb-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-[#111111] bg-[#F4F0E6] text-xs font-extrabold text-[#111111]">
                <th className="py-3.5 pl-4 pr-3 whitespace-nowrap">Branch / Worktree</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Linked PR</th>
                <th className="py-3.5 px-3 text-right whitespace-nowrap">Divergence</th>
                <th className="hidden md:table-cell py-3.5 px-3 whitespace-nowrap">Head SHA</th>
                <th className="py-3.5 pl-2 pr-4 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-[#111111]/20 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 px-4 text-center font-medium text-[#525252]">
                    No active worktrees match your filter.
                  </td>
                </tr>
              ) : (
                filtered.map((wt) => {
                  const prHref = safeUrl(wt.linkedPr?.url);
                  const branchHref = safeUrl(wt.commitUrl);
                  return (
                    <tr key={wt.id} className="hover:bg-[#FAF7EE]">
                      <td className="py-3 pl-4 pr-3 max-w-[320px]">
                        <div className="flex items-center gap-2 min-w-0">
                          {wt.kind === 'fork-pr' ? (
                            <GitPullRequest className="h-3.5 w-3.5 text-[#2563EB] stroke-[2.5] shrink-0" aria-hidden="true" />
                          ) : (
                            <GitBranch className="h-3.5 w-3.5 text-[#525252] stroke-[2.5] shrink-0" aria-hidden="true" />
                          )}
                          <span className="font-mono font-bold text-[#111111] truncate" title={wt.name}>
                            {wt.name}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 pl-5.5 text-[11px] font-medium text-[#525252]">
                          {wt.isDefault && <span>Default</span>}
                          {wt.protected && (
                            <span className="inline-flex items-center gap-1 font-bold text-[#111111]">
                              <Lock className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                              Protected
                            </span>
                          )}
                          {wt.kind === 'fork-pr' && <span>Fork PR</span>}
                          {!wt.isDefault && !wt.protected && wt.kind !== 'fork-pr' && (
                            <span>Branch</span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3 max-w-[340px]">
                        {wt.linkedPr ? (
                          <div>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono font-bold text-[#525252] shrink-0">
                                #{wt.linkedPr.number}
                              </span>
                              {prHref ? (
                                <a
                                  href={prHref}
                                  target="_blank"
                                  rel="noreferrer"
                                  dir="auto"
                                  title={wt.linkedPr.title}
                                  className="truncate font-bold text-[#111111] hover:underline"
                                >
                                  {wt.linkedPr.title}
                                </a>
                              ) : (
                                <span className="truncate font-bold text-[#111111]">
                                  {wt.linkedPr.title}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-[#525252] truncate">
                              {wt.linkedPr.draft ? 'Draft' : 'Ready'} · into{' '}
                              <span className="font-mono font-medium">{wt.linkedPr.baseRef}</span>
                              {wt.linkedPr.authorLogin ? ` · ${wt.linkedPr.authorLogin}` : ''} ·{' '}
                              {formatRelativeTime(wt.linkedPr.updatedAt)}
                            </p>
                          </div>
                        ) : (
                          <span className="text-[#737373]">No open PR</span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                        {wt.isDefault ? (
                          <span className="text-[#525252]">base</span>
                        ) : wt.aheadBy !== null && wt.behindBy !== null ? (
                          <span>
                            <span className="text-[#15803D]">
                              +{formatNumber(wt.aheadBy)}
                            </span>
                            <span className="mx-1 text-[#737373]">/</span>
                            <span className="text-[#B45309]">
                              -{formatNumber(wt.behindBy)}
                            </span>
                          </span>
                        ) : (
                          <span className="text-[#737373]">—</span>
                        )}
                      </td>

                      <td className="hidden md:table-cell py-3 px-3 font-mono font-bold text-[#525252] whitespace-nowrap">
                        {wt.sha || '—'}
                      </td>

                      <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {wt.kind !== 'fork-pr' && !wt.isDefault && (
                            <button
                              type="button"
                              onClick={() => onTogglePinnedBranch(wt.name)}
                              className={`border-2 p-1 ${
                                pinnedBranches.includes(wt.name)
                                  ? 'border-[#111111] bg-[#FFD43B] text-[#111111]'
                                  : 'border-transparent text-[#525252] hover:border-[#111111] hover:bg-white hover:text-[#111111]'
                              }`}
                              title={
                                pinnedBranches.includes(wt.name)
                                  ? 'Unpin branch from Builds filter'
                                  : 'Pin branch to Builds filter'
                              }
                              aria-label={
                                pinnedBranches.includes(wt.name)
                                  ? `Unpin ${wt.name}`
                                  : `Pin ${wt.name}`
                              }
                            >
                              <Pin className="h-3.5 w-3.5 stroke-[2.5]" />
                            </button>
                          )}
                          {wt.kind !== 'fork-pr' && (
                            <button
                              onClick={() => onInspectBranchCommits(wt.name)}
                              className="font-bold underline underline-offset-4 text-[#2563EB]"
                            >
                              Commits
                            </button>
                          )}
                          {(prHref || branchHref) && (
                            <a
                              href={prHref || branchHref || '#'}
                              target="_blank"
                              rel="noreferrer"
                              className="border-2 border-transparent p-1 text-[#525252] hover:border-[#111111] hover:bg-white hover:text-[#111111]"
                              aria-label={`Open ${wt.name} on GitHub`}
                            >
                              <ExternalLink className="h-3.5 w-3.5 stroke-[2.5]" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs font-medium text-[#525252]">
        Worktrees synthesize repository branches and open pull requests from GitHub. Ahead/behind divergence counts are computed relative to <span className="font-mono font-bold">{data.defaultBranch}</span> for active origin branches.
      </p>
    </div>
  );
}
