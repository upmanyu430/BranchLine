import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, ExternalLink, Tag } from 'lucide-react';
import type { InsightsResponse, RepoOverview } from '../../types/github';
import {
  formatDuration,
  formatNumber,
  formatRelativeTime,
  languageColor,
  safeUrl,
} from '../../lib/format';
import { BuildStatusIndicator } from '../BuildStatusIndicator';

interface RepoOverviewTabProps {
  overview: RepoOverview;
  insights: InsightsResponse | null;
  insightsLoading: boolean;
  onNavigateTab: (tab: 'builds' | 'worktrees' | 'merges' | 'commits') => void;
}

export function RepoOverviewTab({
  overview,
  insights,
  insightsLoading,
  onNavigateTab,
}: RepoOverviewTabProps) {
  const buildUrl = safeUrl(overview.latestBuild?.url);
  const releaseUrl = safeUrl(overview.latestRelease?.url);

  return (
    <div className="space-y-6">
      {/* KPI row */}
      <section className="nb-surface bl-stagger grid grid-cols-2 lg:grid-cols-4 divide-y-2 lg:divide-y-0 lg:divide-x-2 divide-[#111111]">
        <button
          type="button"
          onClick={() => onNavigateTab('builds')}
          className="p-4 sm:p-5 text-left bg-[#D8FF3E] text-[#111111] hover:bg-[#CEF52C] transition-colors"
        >
          <p className="text-xs font-bold text-[#111111]/80">Latest build</p>
          <div className="mt-2">
            <span className="inline-flex border-2 border-[#111111] bg-white px-2 py-0.5 shadow-[2px_2px_0px_0px_#111111]">
              <BuildStatusIndicator state={overview.buildState} useShortLabel />
            </span>
          </div>
          <p className="mt-2 text-xs font-bold text-[#111111] tabular-nums">
            {overview.recentPassRate !== null
              ? `${overview.recentPassRate}% pass rate`
              : `${overview.totalWorkflowRuns} workflow runs`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('merges')}
          className="p-4 sm:p-5 text-left bg-white hover:bg-[#FAF7EE] transition-colors"
        >
          <p className="text-xs font-bold text-[#525252]">
            Recent merges
          </p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">
            {formatNumber(overview.prSummary.mergedRecent)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252] tabular-nums">
            {overview.openPrCount} open · {overview.prSummary.closedRecent} closed
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('worktrees')}
          className="p-4 sm:p-5 text-left bg-white hover:bg-[#FAF7EE] transition-colors"
        >
          <p className="text-xs font-bold text-[#525252]">
            Active worktrees
          </p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">
            {overview.branchesCapped
              ? `${overview.activeWorktreeCount}+`
              : formatNumber(overview.activeWorktreeCount)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252] tabular-nums">
            {overview.branchesCapped ? `${overview.branchCount}+` : overview.branchCount} branches · {overview.openPrCount} open PRs
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('commits')}
          className="p-4 sm:p-5 text-left bg-white hover:bg-[#FAF7EE] transition-colors"
        >
          <p className="text-xs font-bold text-[#525252]">
            Total commits
          </p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">
            {formatNumber(overview.totalCommits)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252] tabular-nums">
            {overview.commitsLast12Weeks !== null
              ? `${formatNumber(overview.commitsLast12Weeks)} in last 12 weeks`
              : `on ${overview.defaultBranch}`}
          </p>
        </button>
      </section>

      {/* Commit activity chart + Latest Build & Release column */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 nb-surface p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-extrabold tracking-tight text-[#111111]">
                Commit velocity
              </h2>
              <p className="text-xs font-medium text-[#525252]">
                Weekly commits across the past 6 months
              </p>
            </div>
            <button
              onClick={() => onNavigateTab('commits')}
              className="nb-btn inline-flex items-center gap-1 bg-white px-3 py-1.5 text-xs font-bold text-[#111111] whitespace-nowrap"
            >
              <span>Browse commits</span>
              <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
            </button>
          </div>

          {insightsLoading && !insights ? (
            <div className="h-60 animate-pulse bg-[#F0ECE2]" />
          ) : insights?.activityReady && insights.activity.length > 0 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={insights.activity} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="commitAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2563EB" stopOpacity={0.38} />
                      <stop offset="100%" stopColor="#2563EB" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="0"
                    vertical={false}
                    stroke="rgba(115,115,115,0.28)"
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#737373', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    axisLine={{ stroke: '#737373', strokeWidth: 1.5 }}
                    tickLine={false}
                    minTickGap={28}
                  />
                  <YAxis
                    tick={{ fill: '#737373', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as { label: string; commits: number };
                      return (
                        <div className="nb-tooltip px-3 py-2 text-xs font-bold">
                          <p className="opacity-70">Week of {pt.label}</p>
                          <p className="mt-0.5 font-mono tabular-nums text-sm">
                            {pt.commits} commits
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="linear"
                    dataKey="commits"
                    stroke="#2563EB"
                    strokeWidth={2.5}
                    fill="url(#commitAreaGrad)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-60 items-center justify-center border-2 border-dashed border-[#111111]/40 px-6 text-center text-xs font-medium text-[#525252]">
              GitHub is still preparing weekly commit statistics for this repository. Refresh shortly or inspect recent commits directly.
            </div>
          )}
        </div>

        {/* Right summary stack */}
        <div className="space-y-6">
          <div className="nb-surface p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-base font-extrabold tracking-tight text-[#111111]">
                Latest build run
              </h2>
              <button
                onClick={() => onNavigateTab('builds')}
                className="text-xs font-bold underline underline-offset-4 text-[#2563EB]"
              >
                All runs
              </button>
            </div>

            {overview.latestBuild ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <BuildStatusIndicator state={overview.latestBuild.buildState} />
                  <span className="font-mono text-xs font-bold tabular-nums text-[#525252]">
                    {formatDuration(overview.latestBuild.durationSec)}
                  </span>
                </div>
                <div>
                  <p className="text-sm font-bold text-[#111111] line-clamp-2">
                    {overview.latestBuild.displayTitle}
                  </p>
                  <p className="mt-1 text-xs text-[#525252]">
                    {overview.latestBuild.name}
                    {overview.latestBuild.branch && (
                      <>
                        {' · '}
                        <span className="font-mono font-medium">{overview.latestBuild.branch}</span>
                      </>
                    )}
                    {overview.latestBuild.sha && (
                      <>
                        {' · '}
                        <span className="font-mono font-medium">{overview.latestBuild.sha}</span>
                      </>
                    )}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2.5 border-t-2 border-[#111111]/15 text-xs text-[#525252]">
                  <span className="font-mono">{formatRelativeTime(overview.latestBuild.updatedAt || overview.latestBuild.createdAt)}</span>
                  {buildUrl && (
                    <a
                      href={buildUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-[#111111] hover:underline"
                    >
                      <span>View log</span>
                      <ExternalLink className="h-3 w-3 stroke-[2.5]" />
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs font-medium text-[#525252]">
                No GitHub Actions workflow runs or commit statuses found yet.
              </p>
            )}
          </div>

          <div className="nb-surface p-5">
            <h2 className="text-base font-extrabold tracking-tight text-[#111111] mb-3">
              Latest release
            </h2>
            {overview.latestRelease ? (
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-mono text-sm font-bold text-[#111111]">
                    <Tag className="h-4 w-4 shrink-0 stroke-[2.5]" aria-hidden="true" />
                    <span className="truncate">{overview.latestRelease.tagName}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#525252] truncate">
                    {overview.latestRelease.name} ·{' '}
                    {formatRelativeTime(overview.latestRelease.publishedAt)}
                  </p>
                </div>
                {releaseUrl && (
                  <a
                    href={releaseUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="nb-btn bg-white p-1.5 text-[#111111] shrink-0"
                    aria-label="Open release on GitHub"
                  >
                    <ExternalLink className="h-3.5 w-3.5 stroke-[2.5]" />
                  </a>
                )}
              </div>
            ) : (
              <p className="text-xs font-medium text-[#525252]">
                No published releases yet.
              </p>
            )}

            {overview.latestCommit && (
              <div className="mt-4 pt-4 border-t-2 border-[#111111]/15">
                <p className="text-xs font-bold text-[#525252]">
                  Latest commit on <span className="font-mono">{overview.defaultBranch}</span>
                </p>
                <p className="mt-1 text-xs font-bold text-[#111111] truncate">
                  {overview.latestCommit.message}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[#525252]">
                  {overview.latestCommit.sha} · {overview.latestCommit.author} ·{' '}
                  {formatRelativeTime(overview.latestCommit.date)}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Daily Commit Activity Heatmap */}
      {insights?.heatmap && insights.heatmap.length > 0 && (
        <div className="nb-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-extrabold tracking-tight text-[#111111]">
                Daily commit heatmap
              </h2>
              <p className="text-xs font-medium text-[#525252]">
                Last 26 weeks of daily commit activity on {overview.defaultBranch}
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#525252]">
              <span>Less</span>
              <span className="h-3 w-3 border border-[#111111] bg-[#F4F0E6]" aria-hidden="true" />
              <span className="h-3 w-3 border border-[#111111] bg-[#D8FF3E]" aria-hidden="true" />
              <span className="h-3 w-3 border border-[#111111] bg-[#84CC16]" aria-hidden="true" />
              <span className="h-3 w-3 border border-[#111111] bg-[#2563EB]" aria-hidden="true" />
              <span>More</span>
            </div>
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="inline-grid grid-flow-col grid-rows-7 gap-1">
              {insights.heatmap.map((day) => {
                const bg =
                  day.count === 0
                    ? '#F4F0E6'
                    : day.count <= 2
                      ? '#D8FF3E'
                      : day.count <= 5
                        ? '#84CC16'
                        : '#2563EB';
                return (
                  <div
                    key={day.date}
                    title={`${day.date}: ${day.count} ${day.count === 1 ? 'commit' : 'commits'}`}
                    className="bl-heatmap-cell relative h-3 w-3 border border-[#111111]/40"
                    style={{ backgroundColor: bg }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Bottom row: Language breakdown + Contributors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="nb-surface p-5">
          <h2 className="text-base font-extrabold tracking-tight text-[#111111] mb-3">
            Languages
          </h2>
          {insightsLoading && !insights ? (
            <div className="h-24 animate-pulse bg-[#F0ECE2]" />
          ) : insights && insights.languages.length > 0 ? (
            <div className="space-y-4">
              <div className="flex h-4 w-full overflow-hidden border-2 border-[#111111] bg-[#F4F0E6]">
                {insights.languages.map((lang) => (
                  <div
                    key={lang.name}
                    style={{
                      width: `${Math.max(lang.percent, 0.8)}%`,
                      backgroundColor: languageColor(lang.name),
                    }}
                    title={`${lang.name}: ${lang.percent}%`}
                  />
                ))}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-2.5 gap-x-4 text-xs">
                {insights.languages.map((lang) => (
                  <div key={lang.name} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 min-w-0 font-bold text-[#111111]">
                      <span
                        className="h-2.5 w-2.5 border border-[#111111] shrink-0"
                        style={{ backgroundColor: languageColor(lang.name) }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{lang.name}</span>
                    </span>
                    <span className="font-mono font-bold tabular-nums text-[#525252] shrink-0">
                      {lang.percent}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs font-medium text-[#525252]">
              No language breakdown available.
            </p>
          )}
        </div>

        <div className="nb-surface p-5">
          <h2 className="text-base font-extrabold tracking-tight text-[#111111] mb-3">
            Top contributors
          </h2>
          {insightsLoading && !insights ? (
            <div className="h-24 animate-pulse bg-[#F0ECE2]" />
          ) : insights && insights.contributors.length > 0 ? (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {insights.contributors.slice(0, 8).map((c) => {
                const href = safeUrl(c.url);
                return (
                  <li key={c.login} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      {c.avatarUrl ? (
                        <img
                          src={c.avatarUrl}
                          alt={c.login}
                          referrerPolicy="no-referrer"
                          className="h-6 w-6 object-cover border-2 border-[#111111] shrink-0"
                        />
                      ) : (
                        <span className="h-6 w-6 border-2 border-[#111111] bg-[#F4F0E6] shrink-0" />
                      )}
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className="truncate font-bold text-[#111111] hover:underline"
                        >
                          {c.login}
                        </a>
                      ) : (
                        <span className="truncate font-bold text-[#111111]">
                          {c.login}
                        </span>
                      )}
                    </div>
                    <span className="font-mono font-bold tabular-nums text-[#525252] shrink-0">
                      {formatNumber(c.contributions)}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-xs font-medium text-[#525252]">
              Contributor data unavailable.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
