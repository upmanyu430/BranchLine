import { useMemo, useState } from 'react';
import { ExternalLink, Rocket, Tag } from 'lucide-react';
import type { BuildsResponse, BuildState } from '../../types/github';
import { formatDuration, formatNumber, formatRelativeTime, safeUrl } from '../../lib/format';
import { BuildStatusIndicator } from '../BuildStatusIndicator';

type RunFilter = 'all' | 'passing' | 'building' | 'failed';

export function RepoBuildsTab({
  data,
  loading,
  error,
  onRetry,
}: {
  data: BuildsResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const [filter, setFilter] = useState<RunFilter>('all');

  const filteredRuns = useMemo(() => {
    const runs = data?.runs || [];
    if (filter === 'all') return runs;
    return runs.filter((r) => r.buildState === filter);
  }, [data, filter]);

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
      <div className="border-2 border-[#111111] bg-[#FFE4E6] p-6 text-sm font-bold text-[#9F1239] shadow-[4px_4px_0px_0px_#111111] dark:border-[#FB7185] dark:bg-[#2A1215] dark:text-[#FDA4AF]">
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

  const filterButtons: Array<{ id: RunFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: data.runs.length },
    { id: 'passing', label: 'Passing', count: data.summary.passing },
    { id: 'building', label: 'Building', count: data.summary.inProgress },
    { id: 'failed', label: 'Failed', count: data.summary.failed },
  ];

  return (
    <div className="space-y-6">
      {/* Build summary strip */}
      <section className="nb-surface grid grid-cols-2 lg:grid-cols-4 divide-y-2 lg:divide-y-0 lg:divide-x-2 divide-[#111111] dark:divide-[#EAE4D7]">
        <div className="p-4 sm:p-5 bg-[#D8FF3E] text-[#111111]">
          <p className="text-xs font-bold text-[#111111]/75">Pass rate</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums">
            {data.summary.passRate !== null ? `${data.summary.passRate}%` : '—'}
          </p>
          <p className="mt-1 text-xs font-bold text-[#111111]/75 tabular-nums">
            Last {data.summary.sampleSize} runs
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-bold text-[#525252] dark:text-[#A3A3A3]">Total CI runs</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111] dark:text-[#F4F0E8]">
            {formatNumber(data.totalRuns)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252] dark:text-[#A3A3A3] tabular-nums">
            {data.workflows.length} active workflows
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-bold text-[#525252] dark:text-[#A3A3A3]">Median duration</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111] dark:text-[#F4F0E8]">
            {formatDuration(data.summary.medianDurationSec)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252] dark:text-[#A3A3A3]">
            Across recent runs
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-bold text-[#525252] dark:text-[#A3A3A3]">Deployments</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111] dark:text-[#F4F0E8]">
            {data.deployments.length}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252] dark:text-[#A3A3A3]">
            {data.releases.length} recent releases
          </p>
        </div>
      </section>

      {/* External commit checks fallback if present */}
      {data.commitStatus.statuses.length > 0 && (
        <div className="nb-surface p-5">
          <h2 className="text-base font-extrabold tracking-tight text-[#111111] dark:text-[#F4F0E8] mb-3">
            Default branch commit checks
          </h2>
          <div className="divide-y-2 divide-[#111111]/15 dark:divide-[#EAE4D7]/20">
            {data.commitStatus.statuses.map((s) => {
              const state: BuildState =
                s.state === 'success'
                  ? 'passing'
                  : s.state === 'pending'
                    ? 'building'
                    : s.state === 'failure' || s.state === 'error'
                      ? 'failed'
                      : 'none';
              const href = safeUrl(s.url);
              return (
                <div
                  key={`${s.context}-${s.updatedAt || ''}`}
                  className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-[#111111] dark:text-[#F4F0E8]">
                      {s.context}
                    </span>
                    {s.description && (
                      <span className="ml-2 text-[#525252] dark:text-[#A3A3A3]">
                        {s.description}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <BuildStatusIndicator state={state} />
                    {href && (
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#111111] hover:opacity-70 dark:text-[#F4F0E8]"
                        aria-label={`Open ${s.context}`}
                      >
                        <ExternalLink className="h-3.5 w-3.5 stroke-[2.5]" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter bar + Workflow Runs Table */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex border-2 border-[#111111] bg-white shadow-[2px_2px_0px_0px_#111111] dark:border-[#EAE4D7] dark:bg-[#1A1A1A] dark:shadow-[2px_2px_0px_0px_#EAE4D7]">
            {filterButtons.map((opt, idx) => (
              <button
                key={opt.id}
                onClick={() => setFilter(opt.id)}
                className={`px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap tabular-nums ${
                  idx > 0 ? 'border-l-2 border-[#111111] dark:border-[#EAE4D7]' : ''
                } ${
                  filter === opt.id
                    ? 'bg-[#111111] text-[#D8FF3E] dark:bg-[#D8FF3E] dark:text-[#111111]'
                    : 'text-[#111111] hover:bg-[#F4F0E6] dark:text-[#F4F0E8] dark:hover:bg-[#262626]'
                }`}
              >
                {opt.label} <span className="opacity-70">{opt.count}</span>
              </button>
            ))}
          </div>
          <span className="font-mono text-xs font-bold text-[#525252] dark:text-[#A3A3A3] tabular-nums">
            {filteredRuns.length} workflow runs
          </span>
        </div>

        <div className="nb-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-[#111111] bg-[#F4F0E6] text-xs font-extrabold text-[#111111] dark:border-[#EAE4D7] dark:bg-[#141414] dark:text-[#F4F0E8]">
                  <th className="py-3.5 pl-4 pr-3 whitespace-nowrap">Status</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Run</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Branch</th>
                  <th className="hidden md:table-cell py-3.5 px-3 whitespace-nowrap">Trigger</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Duration</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Updated</th>
                  <th className="py-3.5 pl-2 pr-4 text-right whitespace-nowrap">
                    <span className="sr-only">Link</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-[#111111]/20 dark:divide-[#EAE4D7]/20 text-xs">
                {filteredRuns.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-4 text-center font-medium text-[#525252] dark:text-[#A3A3A3]">
                      {data.runs.length === 0
                        ? 'No GitHub Actions workflow runs found for this repository.'
                        : 'No workflow runs match this status filter.'}
                    </td>
                  </tr>
                ) : (
                  filteredRuns.map((run) => {
                    const href = safeUrl(run.url);
                    return (
                      <tr key={run.id} className="hover:bg-[#FAF7EE] dark:hover:bg-[#222222]">
                        <td className="py-3 pl-4 pr-3 align-middle">
                          <BuildStatusIndicator state={run.buildState} />
                        </td>
                        <td className="py-3 px-3 max-w-[340px]">
                          <p className="font-bold text-[#111111] dark:text-[#F4F0E8] truncate">
                            {run.displayTitle}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#525252] dark:text-[#A3A3A3] truncate">
                            {run.name} · <span className="font-mono font-bold">#{run.runNumber}</span>
                            {run.actorLogin ? ` · ${run.actorLogin}` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap font-mono">
                          <span className="font-bold text-[#111111] dark:text-[#F4F0E8]">
                            {run.branch || '—'}
                          </span>
                          {run.sha && (
                            <span className="ml-1.5 text-[#737373] dark:text-[#A3A3A3]">
                              {run.sha}
                            </span>
                          )}
                        </td>
                        <td className="hidden md:table-cell py-3 px-3 font-medium text-[#525252] dark:text-[#A3A3A3] whitespace-nowrap">
                          {run.event.replace(/_/g, ' ')}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-[#111111] dark:text-[#F4F0E8] whitespace-nowrap">
                          {formatDuration(run.durationSec)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#525252] dark:text-[#A3A3A3] whitespace-nowrap">
                          {formatRelativeTime(run.updatedAt || run.createdAt)}
                        </td>
                        <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                          {href && (
                            <a
                              href={href}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex border-2 border-transparent p-1 text-[#525252] hover:border-[#111111] hover:bg-white hover:text-[#111111] dark:text-[#A3A3A3] dark:hover:border-[#EAE4D7] dark:hover:bg-[#141414] dark:hover:text-[#F4F0E8]"
                              aria-label={`Open run ${run.runNumber} on GitHub`}
                            >
                              <ExternalLink className="h-3.5 w-3.5 stroke-[2.5]" />
                            </a>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Deployments & Releases split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="nb-surface p-5">
          <h2 className="text-base font-extrabold tracking-tight text-[#111111] dark:text-[#F4F0E8] mb-3 flex items-center gap-2">
            <Rocket className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            <span>Recent deployments</span>
          </h2>
          {data.deployments.length === 0 ? (
            <p className="text-xs font-medium text-[#525252] dark:text-[#A3A3A3]">
              No GitHub deployments recorded for this repository.
            </p>
          ) : (
            <ul className="divide-y-2 divide-[#111111]/15 dark:divide-[#EAE4D7]/20 text-xs">
              {data.deployments.map((dep) => (
                <li key={dep.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <span className="font-bold text-[#111111] dark:text-[#F4F0E8]">
                      {dep.environment}
                    </span>
                    <span className="ml-2 font-mono text-[#525252] dark:text-[#A3A3A3]">
                      {dep.ref} · {dep.sha}
                    </span>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-[#525252] dark:text-[#A3A3A3] shrink-0">
                    {formatRelativeTime(dep.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="nb-surface p-5">
          <h2 className="text-base font-extrabold tracking-tight text-[#111111] dark:text-[#F4F0E8] mb-3 flex items-center gap-2">
            <Tag className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            <span>Published releases</span>
          </h2>
          {data.releases.length === 0 ? (
            <p className="text-xs font-medium text-[#525252] dark:text-[#A3A3A3]">
              No published releases yet.
            </p>
          ) : (
            <ul className="divide-y-2 divide-[#111111]/15 dark:divide-[#EAE4D7]/20 text-xs">
              {data.releases.map((rel) => {
                const href = safeUrl(rel.url);
                return (
                  <li key={rel.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0 truncate">
                      <span className="font-mono font-bold text-[#111111] dark:text-[#F4F0E8]">
                        {rel.tagName}
                      </span>
                      {rel.prerelease && (
                        <span className="ml-2 font-bold text-[#B45309] dark:text-[#FFD43B]">Pre-release</span>
                      )}
                      {rel.name && rel.name !== rel.tagName && (
                        <span className="ml-2 text-[#525252] dark:text-[#A3A3A3]">{rel.name}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono tabular-nums text-[#525252] dark:text-[#A3A3A3]">
                        {formatRelativeTime(rel.publishedAt)}
                      </span>
                      {href && (
                        <a
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#111111] hover:opacity-70 dark:text-[#F4F0E8]"
                          aria-label={`Open release ${rel.tagName}`}
                        >
                          <ExternalLink className="h-3.5 w-3.5 stroke-[2.5]" />
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
