import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, ExternalLink, Loader2, Rocket, Tag } from 'lucide-react';
import type { BuildJob, BuildsResponse, BuildState, RateLimitInfo } from '../../types/github';
import { fetchBuildJobs } from '../../lib/githubApi';
import { formatDuration, formatNumber, formatRelativeTime, pluralize, safeUrl } from '../../lib/format';
import { BuildStatusIndicator } from '../BuildStatusIndicator';

type RunFilter = 'all' | 'passing' | 'building' | 'failed';

export function RepoBuildsTab({
  owner,
  repo,
  data,
  loading,
  error,
  pinnedBranches,
  activeRunBranch,
  onRunBranchChange,
  onRateLimitUpdate,
  onRetry,
}: {
  owner: string;
  repo: string;
  data: BuildsResponse | null;
  loading: boolean;
  error: string | null;
  pinnedBranches: string[];
  activeRunBranch: string;
  onRunBranchChange: (branch: string) => void;
  onRateLimitUpdate: (rl: RateLimitInfo) => void;
  onRetry: () => void;
}) {
  const [filter, setFilter] = useState<RunFilter>('all');
  const [expandedRunId, setExpandedRunId] = useState<number | null>(null);
  const [jobsMap, setJobsMap] = useState<Record<number, BuildJob[]>>({});
  const [jobsLoadingRunId, setJobsLoadingRunId] = useState<number | null>(null);
  const [expandedReleaseId, setExpandedReleaseId] = useState<number | null>(null);

  async function toggleRunJobs(runId: number) {
    if (expandedRunId === runId) {
      setExpandedRunId(null);
      return;
    }
    setExpandedRunId(runId);
    if (jobsMap[runId]) return;
    setJobsLoadingRunId(runId);
    try {
      const res = await fetchBuildJobs(owner, repo, runId);
      setJobsMap((prev) => ({ ...prev, [runId]: res.jobs }));
      onRateLimitUpdate(res.rateLimit);
    } catch {
      // Leave the row expanded so the fallback message can render.
    } finally {
      setJobsLoadingRunId((cur) => (cur === runId ? null : cur));
    }
  }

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

  const filterButtons: Array<{ id: RunFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: data.runs.length },
    { id: 'passing', label: 'Passing', count: data.summary.passing },
    { id: 'building', label: 'Building', count: data.summary.inProgress },
    { id: 'failed', label: 'Failed', count: data.summary.failed },
  ];

  return (
    <div className="space-y-6">
      <section className="nb-surface grid grid-cols-2 lg:grid-cols-4 divide-y-2 lg:divide-y-0 lg:divide-x-2 divide-[#111111]">
        <div className="p-4 sm:p-5 bg-[#D8FF3E] text-[#111111]">
          <p className="text-xs font-bold text-[#111111]/75">Pass rate</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums">
            {data.summary.passRate !== null ? `${data.summary.passRate}%` : '—'}
          </p>
          <p className="mt-1 text-xs font-bold text-[#111111]/75 tabular-nums">
            Last {formatNumber(data.summary.sampleSize)} {pluralize(data.summary.sampleSize, 'run')}
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-bold text-[#525252]">Total CI runs</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">
            {formatNumber(data.totalRuns)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252] tabular-nums">
            {formatNumber(data.workflows.length)} active {pluralize(data.workflows.length, 'workflow')}
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-bold text-[#525252]">Median duration</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">
            {formatDuration(data.summary.medianDurationSec)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252]">
            Across recent runs
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-bold text-[#525252]">Deployments</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#111111]">
            {formatNumber(data.deployments.length)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525252]">
            {formatNumber(data.releases.length)} recent {pluralize(data.releases.length, 'release')}
          </p>
        </div>
      </section>

      {data.commitStatus.statuses.length > 0 && (
        <div className="nb-surface p-5">
          <h2 className="text-base font-extrabold tracking-tight text-[#111111] mb-3">
            Default branch commit checks
          </h2>
          <div className="divide-y-2 divide-[#111111]/15">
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
                  <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <span className="font-bold text-[#111111]">
                      {s.context}
                    </span>
                    {s.description && (
                      <span dir="auto" className="ml-2 text-[#525252]">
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
                        className="text-[#111111] hover:opacity-70"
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

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex border-2 border-[#111111] bg-white shadow-[2px_2px_0px_0px_#111111]">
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

            {pinnedBranches.length > 0 && (
              <div className="inline-flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onRunBranchChange('')}
                  className={`border-2 border-[#111111] px-2.5 py-1.5 text-[11px] font-bold ${
                    !activeRunBranch ? 'bg-[#D8FF3E] text-[#111111]' : 'bg-white text-[#111111] hover:bg-[#F4F0E6]'
                  }`}
                >
                  All branches
                </button>
                {pinnedBranches.map((br) => (
                  <button
                    key={br}
                    type="button"
                    onClick={() => onRunBranchChange(activeRunBranch === br ? '' : br)}
                    className={`border-2 border-[#111111] px-2.5 py-1.5 font-mono text-[11px] font-bold ${
                      activeRunBranch === br ? 'bg-[#D8FF3E] text-[#111111]' : 'bg-white text-[#111111] hover:bg-[#F4F0E6]'
                    }`}
                  >
                    {br}
                  </button>
                ))}
              </div>
            )}
          </div>
          <span className="font-mono text-xs font-bold text-[#525252] tabular-nums">
            {formatNumber(filteredRuns.length)} workflow {pluralize(filteredRuns.length, 'run')}
          </span>
        </div>

        <div className="nb-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-[#111111] bg-[#F4F0E6] text-xs font-extrabold text-[#111111]">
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
              <tbody className="divide-y-2 divide-[#111111]/20 text-xs">
                {filteredRuns.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-4 text-center font-medium text-[#525252]">
                      {data.runs.length === 0
                        ? 'No GitHub Actions workflow runs found for this repository.'
                        : 'No workflow runs match this status filter.'}
                    </td>
                  </tr>
                ) : (
                  filteredRuns.map((run) => {
                    const href = safeUrl(run.url);
                    const isExpanded = expandedRunId === run.id;
                    const jobs = jobsMap[run.id];
                    return (
                      <Fragment key={run.id}>
                      <tr className="hover:bg-[#FAF7EE]">
                        <td className="py-3 pl-4 pr-3 align-middle">
                          <BuildStatusIndicator state={run.buildState} />
                        </td>
                        <td className="py-3 px-3 max-w-[340px]">
                          <p className="font-bold text-[#111111] truncate">
                            {run.displayTitle}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#525252] truncate">
                            {run.name} · <span className="font-mono font-bold">#{run.runNumber}</span>
                            {run.actorLogin ? ` · ${run.actorLogin}` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap font-mono">
                          <span className="font-bold text-[#111111]">
                            {run.branch || '—'}
                          </span>
                          {run.sha && (
                            <span className="ml-1.5 text-[#737373]">
                              {run.sha}
                            </span>
                          )}
                        </td>
                        <td className="hidden md:table-cell py-3 px-3 font-medium text-[#525252] whitespace-nowrap">
                          {run.event.replace(/_/g, ' ')}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-[#111111] whitespace-nowrap">
                          {formatDuration(run.durationSec)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#525252] whitespace-nowrap">
                          {formatRelativeTime(run.updatedAt || run.createdAt)}
                        </td>
                        <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void toggleRunJobs(run.id)}
                              className={`border-2 p-1 text-[#111111] ${
                                isExpanded
                                  ? 'border-[#111111] bg-[#D8FF3E]'
                                  : 'border-transparent hover:border-[#111111] hover:bg-white'
                              }`}
                              title="Toggle jobs and failed steps"
                              aria-label={`Toggle jobs for run ${run.runNumber}`}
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
                                aria-label={`Open run ${run.runNumber} on GitHub`}
                              >
                                <ExternalLink className="h-3.5 w-3.5 stroke-[2.5]" />
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-[#FAF7EE] bl-row-reveal">
                          <td colSpan={7} className="px-4 py-3">
                            {jobsLoadingRunId === run.id ? (
                              <span className="inline-flex items-center gap-2 text-xs font-bold text-[#525252]">
                                <Loader2 className="h-3.5 w-3.5 animate-spin stroke-[2.5]" />
                                Loading workflow jobs &amp; steps…
                              </span>
                            ) : jobs && jobs.length > 0 ? (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                {jobs.map((job) => {
                                  const jobHref = safeUrl(job.url);
                                  const failedSteps = job.steps.filter(
                                    (s) => s.conclusion === 'failure' || s.conclusion === 'timed_out',
                                  );
                                  return (
                                    <div
                                      key={job.id}
                                      className="border-2 border-[#111111] bg-white p-3 space-y-1.5"
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="truncate font-bold text-[#111111]">
                                          {job.name}
                                        </span>
                                        <div className="flex items-center gap-2 shrink-0">
                                          <BuildStatusIndicator state={job.buildState} compact />
                                          <span className="font-mono text-[11px] font-bold text-[#525252] tabular-nums">
                                            {formatDuration(job.durationSec)}
                                          </span>
                                          {jobHref && (
                                            <a
                                              href={jobHref}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="text-[#111111] hover:opacity-70"
                                              aria-label={`Open job ${job.name}`}
                                            >
                                              <ExternalLink className="h-3 w-3 stroke-[2.5]" />
                                            </a>
                                          )}
                                        </div>
                                      </div>
                                      {failedSteps.length > 0 && (
                                        <div className="border-t border-[#111111]/15 pt-1.5 space-y-1">
                                          {failedSteps.map((st) => (
                                            <p
                                              key={st.number}
                                              className="font-mono text-[11px] font-bold text-[#9F1239] [overflow-wrap:anywhere]"
                                            >
                                              ✗ Step {st.number}: {st.name}
                                            </p>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <span className="text-xs font-medium text-[#525252]">
                                No job details available for this run.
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="nb-surface p-5">
          <h2 className="text-base font-extrabold tracking-tight text-[#111111] mb-3 flex items-center gap-2">
            <Rocket className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            <span>Recent deployments</span>
          </h2>
          {data.deployments.length === 0 ? (
            <p className="text-xs font-medium text-[#525252]">
              No GitHub deployments recorded for this repository.
            </p>
          ) : (
            <ul className="divide-y-2 divide-[#111111]/15 text-xs">
              {data.deployments.map((dep) => (
                <li key={dep.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <span className="font-bold text-[#111111]">
                      {dep.environment}
                    </span>
                    <span className="ml-2 font-mono text-[#525252]">
                      {dep.ref} · {dep.sha}
                    </span>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-[#525252] shrink-0">
                    {formatRelativeTime(dep.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="nb-surface p-5">
          <h2 className="text-base font-extrabold tracking-tight text-[#111111] mb-3 flex items-center gap-2">
            <Tag className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            <span>Published releases</span>
          </h2>
          {data.releases.length === 0 ? (
            <p className="text-xs font-medium text-[#525252]">
              No published releases yet.
            </p>
          ) : (
            <ul className="divide-y-2 divide-[#111111]/15 text-xs">
              {data.releases.map((rel) => {
                const href = safeUrl(rel.url);
                const isExpanded = expandedReleaseId === rel.id;
                const hasNotes = Boolean(rel.body && rel.body.trim());
                return (
                  <li key={rel.id} className="py-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 truncate">
                        {hasNotes ? (
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() => setExpandedReleaseId(isExpanded ? null : rel.id)}
                            className="inline-flex items-center gap-1.5 font-mono font-bold text-[#111111] hover:underline"
                          >
                            <ChevronDown
                              className={`h-3 w-3 stroke-[2.5] transition-transform ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                            <span>{rel.tagName}</span>
                          </button>
                        ) : (
                          <span className="font-mono font-bold text-[#111111]">
                            {rel.tagName}
                          </span>
                        )}
                        {rel.prerelease && (
                          <span className="ml-2 font-bold text-[#B45309]">Pre-release</span>
                        )}
                        {rel.name && rel.name !== rel.tagName && (
                          <span className="ml-2 text-[#525252]">{rel.name}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-mono tabular-nums text-[#525252]">
                          {formatRelativeTime(rel.publishedAt)}
                        </span>
                        {href && (
                          <a
                            href={href}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#111111] hover:opacity-70"
                            aria-label={`Open release ${rel.tagName}`}
                          >
                            <ExternalLink className="h-3.5 w-3.5 stroke-[2.5]" />
                          </a>
                        )}
                      </div>
                    </div>
                    {isExpanded && hasNotes && (
                      <pre className="bl-row-reveal whitespace-pre-wrap break-words border-2 border-[#111111] bg-[#F4F0E6] p-3 font-mono text-[11px] leading-relaxed text-[#111111] max-h-64 overflow-y-auto">
                        {rel.body}
                      </pre>
                    )}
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
