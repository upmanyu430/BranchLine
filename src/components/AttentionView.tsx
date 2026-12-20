import { AlertTriangle, ArrowRight, CheckCircle2, GitPullRequest, Loader2 } from 'lucide-react';
import type { RepoOverview, WatchedRepo } from '../types/github';
import type { DetailTab } from './repo/RepoDetailView';
import { formatNumber, formatRelativeTime, pluralize } from '../lib/format';
import { BuildStatusIndicator } from './BuildStatusIndicator';

interface AttentionViewProps {
  watchlist: WatchedRepo[];
  overviews: Record<string, RepoOverview>;
  errorMap: Record<string, string>;
  onOpenRepoTab: (owner: string, repo: string, tab: DetailTab) => void;
  onRetryRepo?: (owner: string, repo: string) => void;
  onBackToOverview: () => void;
}

export function AttentionView({
  watchlist,
  overviews,
  errorMap,
  onOpenRepoTab,
  onRetryRepo,
  onBackToOverview,
}: AttentionViewProps) {
  const failing = watchlist.filter((r) => overviews[r.fullName.toLowerCase()]?.buildState === 'failed');
  const building = watchlist.filter((r) => overviews[r.fullName.toLowerCase()]?.buildState === 'building');
  const syncErrors = watchlist.filter((r) => Boolean(errorMap[r.fullName.toLowerCase()]) && !overviews[r.fullName.toLowerCase()]);
  const busyPrs = watchlist
    .filter((r) => (overviews[r.fullName.toLowerCase()]?.openPrCount || 0) >= 10)
    .sort((a, b) => (overviews[b.fullName.toLowerCase()]?.openPrCount || 0) - (overviews[a.fullName.toLowerCase()]?.openPrCount || 0));

  const totalItems = failing.length + building.length + syncErrors.length + busyPrs.length;

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#111111]">
            Needs attention
          </h1>
          <p className="mt-1.5 text-sm font-medium text-[#525252]">
            Actionable view of failing CI runs, active builds, sync errors, and high open pull request queues.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToOverview}
          className="nb-btn bg-white px-3.5 py-2 text-xs font-bold text-[#111111]"
        >
          Back to overview
        </button>
      </div>

      <section className="nb-surface bl-stagger grid grid-cols-2 lg:grid-cols-4 divide-y-2 lg:divide-y-0 lg:divide-x-2 divide-[#111111]">
        <div className="p-4 sm:p-5 bg-[#FFE4E6]">
          <p className="text-xs font-bold text-[#9F1239]">Failing builds</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">{formatNumber(failing.length)}</p>
        </div>
        <div className="p-4 sm:p-5 bg-[#FFFBEB]">
          <p className="text-xs font-bold text-[#B45309]">Building now</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">{formatNumber(building.length)}</p>
        </div>
        <div className="p-4 sm:p-5 bg-white">
          <p className="text-xs font-bold text-[#525252]">High PR queues (10+)</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">{formatNumber(busyPrs.length)}</p>
        </div>
        <div className="p-4 sm:p-5 bg-white">
          <p className="text-xs font-bold text-[#525252]">Sync errors</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">{formatNumber(syncErrors.length)}</p>
        </div>
      </section>

      {totalItems === 0 ? (
        <div className="nb-surface p-10 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 stroke-[2.5] text-[#15803D]" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-extrabold text-[#111111]">Everything looks calm</h2>
          <p className="mt-1 text-xs font-medium text-[#525252]">
            No failing builds, sync errors, or backed-up pull request queues across your tracked repositories.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {failing.length > 0 && (
            <section className="nb-surface overflow-hidden">
              <div className="flex items-center gap-2 border-b-2 border-[#111111] bg-[#FFE4E6] px-4 py-3 text-xs font-extrabold text-[#9F1239]">
                <AlertTriangle className="h-4 w-4 stroke-[2.5] shrink-0" aria-hidden="true" />
                <span>Failing CI builds ({formatNumber(failing.length)})</span>
              </div>
              <ul className="divide-y-2 divide-[#111111]/15">
                {failing.map((item) => {
                  const ov = overviews[item.fullName.toLowerCase()];
                  return (
                    <li key={item.fullName} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#FAF7EE]">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                          <span className="font-mono text-sm font-bold text-[#111111] [overflow-wrap:anywhere]">{item.fullName}</span>
                          <BuildStatusIndicator state="failed" />
                        </div>
                        {ov?.latestBuild && (
                          <p dir="auto" className="mt-0.5 text-xs text-[#525252] truncate max-w-xl" title={ov.latestBuild.displayTitle}>
                            {ov.latestBuild.displayTitle} · {formatRelativeTime(ov.latestBuild.updatedAt || ov.latestBuild.createdAt)}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenRepoTab(item.owner, item.repo, 'builds')}
                        className="nb-btn inline-flex items-center gap-1.5 bg-[#D8FF3E] px-3 py-1.5 text-xs font-bold text-[#111111]"
                      >
                        <span>Inspect builds</span>
                        <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {building.length > 0 && (
            <section className="nb-surface overflow-hidden">
              <div className="flex items-center gap-2 border-b-2 border-[#111111] bg-[#FFFBEB] px-4 py-3 text-xs font-extrabold text-[#B45309]">
                <Loader2 className="h-4 w-4 stroke-[2.5] animate-spin shrink-0" aria-hidden="true" />
                <span>In progress ({formatNumber(building.length)})</span>
              </div>
              <ul className="divide-y-2 divide-[#111111]/15">
                {building.map((item) => {
                  const ov = overviews[item.fullName.toLowerCase()];
                  return (
                    <li key={item.fullName} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#FAF7EE]">
                      <div className="min-w-0 flex-1">
                        <span className="font-mono text-sm font-bold text-[#111111] [overflow-wrap:anywhere]">{item.fullName}</span>
                        {ov?.latestBuild && (
                          <p dir="auto" className="mt-0.5 text-xs text-[#525252] truncate max-w-xl" title={ov.latestBuild.displayTitle}>
                            {ov.latestBuild.displayTitle}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenRepoTab(item.owner, item.repo, 'builds')}
                        className="nb-btn inline-flex items-center gap-1.5 bg-white px-3 py-1.5 text-xs font-bold text-[#111111]"
                      >
                        <span>Open builds</span>
                        <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {busyPrs.length > 0 && (
            <section className="nb-surface overflow-hidden">
              <div className="flex items-center gap-2 border-b-2 border-[#111111] bg-[#F4F0E6] px-4 py-3 text-xs font-extrabold text-[#111111]">
                <GitPullRequest className="h-4 w-4 stroke-[2.5] shrink-0" aria-hidden="true" />
                <span>High open PR queues ({formatNumber(busyPrs.length)})</span>
              </div>
              <ul className="divide-y-2 divide-[#111111]/15">
                {busyPrs.map((item) => {
                  const ov = overviews[item.fullName.toLowerCase()];
                  const openPrs = ov?.openPrCount ?? 0;
                  const wtCount = ov?.activeWorktreeCount ?? 0;
                  return (
                    <li key={item.fullName} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#FAF7EE]">
                      <div className="min-w-0 flex-1">
                        <span className="font-mono text-sm font-bold text-[#111111] [overflow-wrap:anywhere]">{item.fullName}</span>
                        <p className="mt-0.5 text-xs text-[#525252] tabular-nums">
                          {formatNumber(openPrs)} open {pluralize(openPrs, 'PR')} · {formatNumber(wtCount)} active {pluralize(wtCount, 'worktree')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenRepoTab(item.owner, item.repo, 'merges')}
                          className="nb-btn bg-white px-3 py-1.5 text-xs font-bold text-[#111111]"
                        >
                          Merges
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenRepoTab(item.owner, item.repo, 'worktrees')}
                          className="nb-btn bg-white px-3 py-1.5 text-xs font-bold text-[#111111]"
                        >
                          Worktrees
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {syncErrors.length > 0 && (
            <section className="nb-surface overflow-hidden">
              <div className="flex items-center gap-2 border-b-2 border-[#111111] bg-[#FFE4E6] px-4 py-3 text-xs font-extrabold text-[#9F1239]">
                <AlertTriangle className="h-4 w-4 stroke-[2.5] shrink-0" aria-hidden="true" />
                <span>Sync errors ({formatNumber(syncErrors.length)})</span>
              </div>
              <ul className="divide-y-2 divide-[#111111]/15">
                {syncErrors.map((item) => {
                  const errText = errorMap[item.fullName.toLowerCase()];
                  return (
                    <li key={item.fullName} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#FAF7EE]">
                      <div className="min-w-0 flex-1">
                        <span className="font-mono text-sm font-bold text-[#111111] [overflow-wrap:anywhere]">{item.fullName}</span>
                        <p dir="auto" className="mt-0.5 text-xs text-[#9F1239] [overflow-wrap:anywhere]">
                          {errText}
                        </p>
                      </div>
                      {onRetryRepo && (
                        <button
                          type="button"
                          onClick={() => onRetryRepo(item.owner, item.repo)}
                          className="nb-btn bg-white px-3 py-1.5 text-xs font-bold text-[#111111] shrink-0"
                        >
                          Retry
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
