import { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  GitBranch,
  GitMerge,
  Search,
} from 'lucide-react';
import type { CommitsResponse } from '../../types/github';
import { formatDateTime, formatNumber, formatRelativeTime, safeUrl } from '../../lib/format';

export function RepoCommitsTab({
  data,
  loading,
  error,
  selectedBranch,
  defaultBranch,
  availableBranches,
  page,
  onBranchChange,
  onPageChange,
  onRetry,
  onNotify,
}: {
  data: CommitsResponse | null;
  loading: boolean;
  error: string | null;
  selectedBranch: string;
  defaultBranch: string;
  availableBranches: string[];
  page: number;
  onBranchChange: (branch: string) => void;
  onPageChange: (page: number) => void;
  onRetry: () => void;
  onNotify: (msg: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [copiedSha, setCopiedSha] = useState<string | null>(null);
  const [expandedSha, setExpandedSha] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = data?.commits || [];
    if (!q) return list;
    return list.filter(
      (c) =>
        c.message.toLowerCase().includes(q) ||
        c.authorName.toLowerCase().includes(q) ||
        (c.authorLogin || '').toLowerCase().includes(q) ||
        c.sha.toLowerCase().includes(q),
    );
  }, [data, query]);

  const branchOptions = useMemo(() => {
    const set = new Set<string>([defaultBranch, ...availableBranches]);
    if (selectedBranch) set.add(selectedBranch);
    return Array.from(set).filter(Boolean);
  }, [defaultBranch, availableBranches, selectedBranch]);

  async function copySha(fullSha: string, shortSha: string) {
    try {
      await navigator.clipboard.writeText(fullSha);
      setCopiedSha(shortSha);
      onNotify(`Copied commit ${shortSha}`);
      window.setTimeout(() => setCopiedSha((cur) => (cur === shortSha ? null : cur)), 1600);
    } catch {
      onNotify('Could not copy commit SHA');
    }
  }

  return (
    <div className="space-y-5">
      {/* Controls bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="nb-surface-sm inline-flex items-center gap-2 px-3 py-1.5">
            <GitBranch className="h-3.5 w-3.5 stroke-[2.5] shrink-0" aria-hidden="true" />
            <label htmlFor="branch-select" className="sr-only">
              Select branch
            </label>
            <select
              id="branch-select"
              value={selectedBranch || defaultBranch}
              onChange={(e) => onBranchChange(e.target.value)}
              className="bg-transparent font-mono text-xs font-bold text-[#111111] focus:outline-none dark:text-[#F4F0E8] max-w-[200px]"
            >
              {branchOptions.map((br) => (
                <option key={br} value={br} className="bg-white text-[#111111] dark:bg-[#1A1A1A] dark:text-[#F4F0E8]">
                  {br}
                </option>
              ))}
            </select>
          </div>

          {data && (
            <span className="text-xs font-medium text-[#525252] dark:text-[#A3A3A3] tabular-nums">
              <span className="font-mono font-bold text-[#111111] dark:text-[#F4F0E8]">
                {formatNumber(data.totalCommits)}
              </span>{' '}
              total commits on branch
            </span>
          )}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#525252] dark:text-[#A3A3A3] stroke-[2.5]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter commits on page…"
            className="nb-input w-full pl-9 pr-3 py-2 text-xs font-bold placeholder:text-[#737373] placeholder:font-normal"
          />
        </div>
      </div>

      {loading && !data ? (
        <div className="nb-surface space-y-2 p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-12 animate-pulse bg-[#F0ECE2] dark:bg-[#242424]" />
          ))}
        </div>
      ) : error && !data ? (
        <div className="border-2 border-[#111111] bg-[#FFE4E6] p-6 text-sm font-bold text-[#9F1239] shadow-[4px_4px_0px_0px_#111111] dark:border-[#FB7185] dark:bg-[#2A1215] dark:text-[#FDA4AF]">
          <p>{error}</p>
          <button
            onClick={onRetry}
            className="nb-btn mt-3 bg-white px-3.5 py-1.5 text-xs font-bold text-[#111111]"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="nb-surface overflow-hidden">
          <ul className="divide-y-2 divide-[#111111]/20 dark:divide-[#EAE4D7]/20">
            {filtered.length === 0 ? (
              <li className="py-10 px-4 text-center text-xs font-medium text-[#525252] dark:text-[#A3A3A3]">
                No commits match your filter on this page.
              </li>
            ) : (
              filtered.map((commit) => {
                const href = safeUrl(commit.url);
                const isMerge = commit.parentsCount > 1;
                const isExpanded = expandedSha === commit.fullSha;
                return (
                  <li
                    key={commit.fullSha}
                    className="px-4 py-3.5 hover:bg-[#FAF7EE] dark:hover:bg-[#222222] transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          {isMerge && (
                            <GitMerge
                              className="h-3.5 w-3.5 shrink-0 stroke-[2.5] text-[#15803D] dark:text-[#4ADE80]"
                              aria-label="Merge commit"
                            />
                          )}
                          {commit.body ? (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSha(isExpanded ? null : commit.fullSha)
                              }
                              className="text-left text-sm font-bold text-[#111111] hover:underline dark:text-[#F4F0E8] truncate"
                            >
                              {commit.message}
                            </button>
                          ) : (
                            <span className="text-sm font-bold text-[#111111] dark:text-[#F4F0E8] truncate">
                              {commit.message}
                            </span>
                          )}
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#525252] dark:text-[#A3A3A3]">
                          {commit.authorAvatar && (
                            <img
                              src={commit.authorAvatar}
                              alt={commit.authorName}
                              referrerPolicy="no-referrer"
                              className="h-4 w-4 object-cover border border-[#111111] dark:border-[#EAE4D7]"
                            />
                          )}
                          <span className="font-bold text-[#111111] dark:text-[#F4F0E8]">
                            {commit.authorLogin || commit.authorName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono" title={formatDateTime(commit.date)}>
                            {formatRelativeTime(commit.date)}
                          </span>
                          {isMerge && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-bold text-[#15803D] dark:text-[#4ADE80]">
                                Merge commit
                              </span>
                            </>
                          )}
                          {commit.verified && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-bold">Verified</span>
                            </>
                          )}
                        </div>

                        {isExpanded && commit.body && (
                          <pre className="mt-2.5 whitespace-pre-wrap border-2 border-[#111111] bg-[#F4F0E6] p-3 font-mono text-[11px] leading-relaxed text-[#111111] dark:border-[#EAE4D7] dark:bg-[#101010] dark:text-[#F4F0E8]">
                            {commit.body}
                          </pre>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => copySha(commit.fullSha, commit.sha)}
                          className="nb-btn inline-flex items-center gap-1.5 bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-[#111111] dark:bg-[#141414] dark:text-[#F4F0E8]"
                          title="Copy full SHA"
                        >
                          {copiedSha === commit.sha ? (
                            <Check className="h-3 w-3 stroke-[3] text-[#15803D] dark:text-[#4ADE80]" />
                          ) : (
                            <Copy className="h-3 w-3 stroke-[2.5]" />
                          )}
                          <span>{commit.sha}</span>
                        </button>
                        {href && (
                          <a
                            href={href}
                            target="_blank"
                            rel="noreferrer"
                            className="border-2 border-transparent p-1.5 text-[#525252] hover:border-[#111111] hover:bg-white hover:text-[#111111] dark:text-[#A3A3A3] dark:hover:border-[#EAE4D7] dark:hover:bg-[#141414] dark:hover:text-[#F4F0E8]"
                            aria-label={`View commit ${commit.sha} on GitHub`}
                          >
                            <ExternalLink className="h-3.5 w-3.5 stroke-[2.5]" />
                          </a>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })
            )}
          </ul>

          {/* Pagination */}
          {data && (page > 1 || data.hasNextPage) && (
            <div className="flex items-center justify-between border-t-2 border-[#111111] bg-[#F4F0E6] px-4 py-3 text-xs dark:border-[#EAE4D7] dark:bg-[#141414]">
              <span className="font-mono font-bold text-[#111111] dark:text-[#F4F0E8] tabular-nums">
                Page {page}
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  disabled={page <= 1 || loading}
                  onClick={() => onPageChange(page - 1)}
                  className="nb-btn inline-flex items-center gap-1 bg-white px-3 py-1.5 font-bold text-[#111111] disabled:opacity-50 dark:bg-[#1A1A1A] dark:text-[#F4F0E8]"
                >
                  <ChevronLeft className="h-3.5 w-3.5 stroke-[2.5]" />
                  Previous
                </button>
                <button
                  disabled={!data.hasNextPage || loading}
                  onClick={() => onPageChange(page + 1)}
                  className="nb-btn inline-flex items-center gap-1 bg-white px-3 py-1.5 font-bold text-[#111111] disabled:opacity-50 dark:bg-[#1A1A1A] dark:text-[#F4F0E8]"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5 stroke-[2.5]" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
