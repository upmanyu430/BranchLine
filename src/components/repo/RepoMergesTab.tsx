import { Fragment, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ChevronDown,
  ExternalLink,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  Loader2,
  Search,
} from 'lucide-react';
import type { MergesResponse, PrDetailsResponse, RateLimitInfo } from '../../types/github';
import { fetchPrDetails } from '../../lib/githubApi';
import { formatHours, formatNumber, formatRelativeTime, pluralize, safeUrl } from '../../lib/format';

type PrFilter = 'all' | 'merged' | 'open' | 'closed';

export function RepoMergesTab({
  owner,
  repo,
  data,
  loading,
  error,
  onRateLimitUpdate,
  onRetry,
}: {
  owner: string;
  repo: string;
  data: MergesResponse | null;
  loading: boolean;
  error: string | null;
  onRateLimitUpdate: (rl: RateLimitInfo) => void;
  onRetry: () => void;
}) {
  const [filter, setFilter] = useState<PrFilter>('all');
  const [query, setQuery] = useState('');
  const [expandedPr, setExpandedPr] = useState<number | null>(null);
  const [prDetailsMap, setPrDetailsMap] = useState<Record<number, PrDetailsResponse>>({});
  const [prDetailsLoading, setPrDetailsLoading] = useState<number | null>(null);

  async function togglePrDetails(prNumber: number) {
    if (expandedPr === prNumber) {
      setExpandedPr(null);
      return;
    }
    setExpandedPr(prNumber);
    if (prDetailsMap[prNumber]) return;
    setPrDetailsLoading(prNumber);
    try {
      const details = await fetchPrDetails(owner, repo, prNumber);
      setPrDetailsMap((prev) => ({ ...prev, [prNumber]: details }));
      onRateLimitUpdate(details.rateLimit);
    } catch {
      // Leave the row expanded so the fallback message can render.
    } finally {
      setPrDetailsLoading((cur) => (cur === prNumber ? null : cur));
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.pulls || []).filter((pr) => {
      if (filter !== 'all' && pr.state !== filter) return false;
      if (q) {
        const hay = `${pr.number} ${pr.title} ${pr.authorLogin || ''} ${pr.headRef} ${pr.baseRef}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, filter, query]);

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="nb-surface h-24 animate-pulse" />
        <div className="nb-surface h-56 animate-pulse" />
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

  const filterButtons: Array<{ id: PrFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: data.pulls.length },
    { id: 'merged', label: 'Merged', count: data.summary.mergedRecent },
    { id: 'open', label: 'Open', count: data.summary.open },
    { id: 'closed', label: 'Closed', count: data.summary.closedRecent },
  ];

  return (
    <div className="space-y-6">
      <section className="nb-surface grid grid-cols-2 lg:grid-cols-4 divide-y-2 lg:divide-y-0 lg:divide-x-2 divide-[#111111]">
        <div className="p-4 sm:p-5 bg-[#D8FF3E] text-[#111111]">
          <p className="text-xs font-bold text-[#111111]/75">
            {data.summary.totalMergedExact !== null ? 'Total merged PRs' : 'Recent merged PRs'}
          </p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums">
            {formatNumber(data.summary.totalMergedExact ?? data.summary.mergedRecent)}
          </p>
          <p className="mt-1 text-xs font-bold text-[#111111]/75 tabular-nums">
            {formatNumber(data.summary.mergedRecent)} in last {formatNumber(data.summary.sampleSize)} {pluralize(data.summary.sampleSize, 'PR')}
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-bold text-[#525252]">Open PRs</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">
            {formatNumber(data.summary.open)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252] tabular-nums">
            {formatNumber(data.summary.closedRecent)} closed unmerged
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-bold text-[#525252]">Merge rate</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">
            {data.summary.mergeRatePercent !== null ? `${data.summary.mergeRatePercent}%` : '—'}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252]">
            Of closed pull requests
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-bold text-[#525252]">
            Median time to merge
          </p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">
            {formatHours(data.summary.medianTimeToMergeHours)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252] tabular-nums">
            Avg {formatHours(data.summary.avgTimeToMergeHours)}
          </p>
        </div>
      </section>

      <div className="nb-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-[#111111]">
              Merge velocity
            </h2>
            <p className="text-xs font-medium text-[#525252]">
              Pull requests merged vs opened across the past 10 weeks (from latest 100 PRs)
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-bold text-[#111111]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 border border-[#111111] bg-[#16A34A]" aria-hidden="true" />
              Merged
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 border border-[#111111] bg-[#2563EB]" aria-hidden="true" />
              Opened
            </span>
          </div>
        </div>

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.velocity} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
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
              />
              <YAxis
                tick={{ fill: '#737373', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip
                cursor={{ fill: 'rgba(115,115,115,0.14)' }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as {
                    label: string;
                    merged: number;
                    opened: number;
                  };
                  return (
                    <div className="nb-tooltip px-3 py-2 text-xs font-bold">
                      <p className="opacity-70">Week of {pt.label}</p>
                      <p className="mt-1 font-mono tabular-nums text-[#15803D]">
                        {formatNumber(pt.merged)} merged
                      </p>
                      <p className="font-mono tabular-nums text-[#2563EB]">
                        {formatNumber(pt.opened)} opened
                      </p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="merged" fill="#16A34A" stroke="#111111" strokeWidth={1.5} radius={[0, 0, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="opened" fill="#2563EB" stroke="#111111" strokeWidth={1.5} radius={[0, 0, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="space-y-3">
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
              placeholder="Search pull requests…"
              className="nb-input w-full pl-9 pr-3 py-2 text-xs font-bold placeholder:text-[#737373] placeholder:font-normal"
            />
          </div>
        </div>

        <div className="nb-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-[#111111] bg-[#F4F0E6] text-xs font-extrabold text-[#111111]">
                  <th className="py-3.5 pl-4 pr-3 whitespace-nowrap">State</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Pull request</th>
                  <th className="hidden lg:table-cell py-3.5 px-3 whitespace-nowrap">Branches</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Merge time</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Updated</th>
                  <th className="py-3.5 pl-2 pr-4 text-right whitespace-nowrap">
                    <span className="sr-only">Link</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-[#111111]/20 text-xs">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 px-4 text-center font-medium text-[#525252]">
                      No pull requests match your filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((pr) => {
                    const href = safeUrl(pr.url);
                    const isExpanded = expandedPr === pr.number;
                    const details = prDetailsMap[pr.number];
                    return (
                      <Fragment key={pr.id}>
                      <tr className="hover:bg-[#FAF7EE]">
                        <td className="py-3 pl-4 pr-3 whitespace-nowrap">
                          {pr.state === 'merged' ? (
                            <span className="inline-flex items-center gap-1.5 font-bold text-[#15803D]">
                              <GitMerge className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                              Merged
                            </span>
                          ) : pr.state === 'open' ? (
                            <span className="inline-flex items-center gap-1.5 font-bold text-[#2563EB]">
                              <GitPullRequest className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                              {pr.draft ? 'Draft' : 'Open'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-bold text-[#525252]">
                              <GitPullRequestClosed className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                              Closed
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 max-w-[380px]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono font-bold text-[#525252] shrink-0">
                              #{pr.number}
                            </span>
                            {href ? (
                              <a
                                href={href}
                                target="_blank"
                                rel="noreferrer"
                                className="truncate font-bold text-[#111111] hover:underline"
                              >
                                {pr.title}
                              </a>
                            ) : (
                              <span className="truncate font-bold text-[#111111]">
                                {pr.title}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#525252] truncate">
                            {pr.authorLogin || 'unknown'}
                            {pr.labels.length > 0 && ` · ${pr.labels.join(', ')}`}
                          </p>
                        </td>
                        <td
                          className="hidden lg:table-cell py-3 px-3 font-mono text-[11px] font-medium text-[#525252] whitespace-nowrap max-w-[240px] truncate"
                          title={`${pr.headRef} → ${pr.baseRef}`}
                        >
                          {pr.headRef} → {pr.baseRef}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-[#111111] whitespace-nowrap">
                          {pr.state === 'merged' ? formatHours(pr.timeToMergeHours) : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#525252] whitespace-nowrap">
                          {formatRelativeTime(pr.mergedAt || pr.updatedAt || pr.createdAt)}
                        </td>
                        <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void togglePrDetails(pr.number)}
                              className={`border-2 p-1 text-[#111111] ${
                                isExpanded
                                  ? 'border-[#111111] bg-[#D8FF3E]'
                                  : 'border-transparent hover:border-[#111111] hover:bg-white'
                              }`}
                              title="Toggle review and diff details"
                              aria-label={`Toggle details for PR #${pr.number}`}
                              aria-expanded={isExpanded}
                            >
                              <ChevronDown
                                className={`h-3.5 w-3.5 stroke-[2.5] transition-transform ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                            {href && (
                              <a
                                href={href}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex border-2 border-transparent p-1 text-[#525252] hover:border-[#111111] hover:bg-white hover:text-[#111111]"
                                aria-label={`Open PR #${pr.number}`}
                              >
                                <ExternalLink className="h-3.5 w-3.5 stroke-[2.5]" />
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-[#FAF7EE] bl-row-reveal">
                          <td colSpan={6} className="px-4 py-3">
                            {prDetailsLoading === pr.number ? (
                              <span className="inline-flex items-center gap-2 text-xs font-bold text-[#525252]">
                                <Loader2 className="h-3.5 w-3.5 animate-spin stroke-[2.5]" />
                                Loading review &amp; diff stats…
                              </span>
                            ) : details ? (
                              <div className="flex flex-wrap items-center gap-3 text-xs">
                                <span
                                  className={`border-2 border-[#111111] px-2 py-0.5 font-bold ${
                                    details.reviewState === 'approved'
                                      ? 'bg-[#DCFCE7] text-[#15803D]'
                                      : details.reviewState === 'changes_requested'
                                        ? 'bg-[#FFE4E6] text-[#9F1239]'
                                        : details.reviewState === 'pending'
                                          ? 'bg-[#FFFBEB] text-[#B45309]'
                                          : 'bg-white text-[#525252]'
                                  }`}
                                >
                                  {details.reviewState === 'approved'
                                    ? 'Approved'
                                    : details.reviewState === 'changes_requested'
                                      ? 'Changes requested'
                                      : details.reviewState === 'pending'
                                        ? 'Review pending'
                                        : 'No reviews'}
                                </span>
                                <span className="font-mono font-bold tabular-nums">
                                  <span className="text-[#15803D]">+{formatNumber(details.additions)}</span>
                                  <span className="mx-1 text-[#737373]">/</span>
                                  <span className="text-[#9F1239]">-{formatNumber(details.deletions)}</span>
                                </span>
                                <span className="font-bold text-[#525252] tabular-nums">
                                  {formatNumber(details.changedFiles)} {pluralize(details.changedFiles, 'file')}
                                </span>
                                <span className="font-bold text-[#525252] tabular-nums">
                                  {formatNumber(details.comments)} {pluralize(details.comments, 'comment')}
                                </span>
                                {details.reviewers.length > 0 && (
                                  <span className="text-[#525252]">
                                    Reviewers: <span className="font-mono font-bold text-[#111111]">{details.reviewers.slice(0, 4).join(', ')}</span>
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs font-medium text-[#525252]">
                                Review details unavailable.
                              </span>
                            )}
                          </td>
                        </tr>
                      )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
