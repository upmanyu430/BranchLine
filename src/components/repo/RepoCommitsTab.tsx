import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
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
import { Avatar } from '../Avatar';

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
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [branchQuery, setBranchQuery] = useState('');
  const branchMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!branchMenuOpen) return;
    function handlePointerDown(e: MouseEvent) {
      if (branchMenuRef.current && !branchMenuRef.current.contains(e.target as Node)) {
        setBranchMenuOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setBranchMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [branchMenuOpen]);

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

  const filteredBranchOptions = useMemo(() => {
    const q = branchQuery.trim().toLowerCase();
    if (!q) return branchOptions;
    return branchOptions.filter((br) => br.toLowerCase().includes(q));
  }, [branchOptions, branchQuery]);

  const activeBranch = selectedBranch || defaultBranch;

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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div ref={branchMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setBranchMenuOpen((open) => {
                  const next = !open;
                  if (next) setBranchQuery('');
                  return next;
                });
              }}
              aria-haspopup="listbox"
              aria-expanded={branchMenuOpen}
              aria-label={`Select branch (current: ${activeBranch})`}
              className="nb-btn inline-flex items-center gap-2 bg-white px-3 py-1.5 font-mono text-xs font-bold text-[#111111]"
            >
              <GitBranch className="h-3.5 w-3.5 stroke-[2.5] shrink-0" aria-hidden="true" />
              <span className="max-w-[200px] truncate">{activeBranch}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 stroke-[2.5] shrink-0 transition-transform duration-150 ${
                  branchMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {branchMenuOpen && (
              <div className="nb-surface bl-popover-top-left absolute left-0 top-full z-40 mt-2 w-72 max-w-[calc(100vw-2rem)] overflow-hidden bg-white">
                {branchOptions.length > 6 && (
                  <div className="border-b-2 border-[#111111] bg-[#F4F0E6] p-2">
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#525252] stroke-[2.5]"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={branchQuery}
                        onChange={(e) => setBranchQuery(e.target.value)}
                        placeholder="Find a branch…"
                        autoFocus
                        className="nb-input w-full pl-8 pr-2.5 py-1.5 font-mono text-xs font-bold placeholder:font-sans placeholder:font-normal placeholder:text-[#737373]"
                      />
                    </div>
                  </div>
                )}

                <ul
                  role="listbox"
                  aria-label="Branches"
                  className="max-h-72 divide-y-2 divide-[#111111]/15 overflow-y-auto"
                >
                  {filteredBranchOptions.length === 0 ? (
                    <li className="px-3 py-4 text-center text-xs font-medium text-[#525252]">
                      No matching branches.
                    </li>
                  ) : (
                    filteredBranchOptions.map((br) => {
                      const isSelected = br === activeBranch;
                      return (
                        <li key={br} role="option" aria-selected={isSelected}>
                          <button
                            type="button"
                            onClick={() => {
                              onBranchChange(br);
                              setBranchMenuOpen(false);
                              setBranchQuery('');
                            }}
                            className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left font-mono text-xs font-bold transition-colors ${
                              isSelected
                                ? 'bg-[#D8FF3E] text-[#111111]'
                                : 'bg-white text-[#111111] hover:bg-[#F4F0E6]'
                            }`}
                          >
                            <span className="truncate">{br}</span>
                            <span className="flex shrink-0 items-center gap-1.5">
                              {br === defaultBranch && (
                                <span className="border border-[#111111] bg-white px-1.5 py-0.5 font-sans text-[10px] font-bold text-[#111111]">
                                  default
                                </span>
                              )}
                              {isSelected && (
                                <Check className="h-3.5 w-3.5 stroke-[3] text-[#111111]" aria-hidden="true" />
                              )}
                            </span>
                          </button>
                        </li>
                      );
                    })
                  )}
                </ul>
              </div>
            )}
          </div>

          {data && (
            <span className="text-xs font-medium text-[#525252] tabular-nums">
              <span className="font-mono font-bold text-[#111111]">
                {formatNumber(data.totalCommits)}
              </span>{' '}
              total commits on branch
            </span>
          )}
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
            placeholder="Filter commits on page…"
            className="nb-input w-full pl-9 pr-3 py-2 text-xs font-bold placeholder:text-[#737373] placeholder:font-normal"
          />
        </div>
      </div>

      {loading && !data ? (
        <div className="nb-surface space-y-2 p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-12 animate-pulse bg-[#F0ECE2]" />
          ))}
        </div>
      ) : error && !data ? (
        <div className="border-2 border-[#111111] bg-[#FFE4E6] p-6 text-sm font-bold text-[#9F1239] shadow-[4px_4px_0px_0px_#111111]">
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
          <ul className="divide-y-2 divide-[#111111]/20">
            {filtered.length === 0 ? (
              <li className="py-10 px-4 text-center text-xs font-medium text-[#525252]">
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
                    className="px-4 py-3.5 hover:bg-[#FAF7EE] transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          {isMerge && (
                            <GitMerge
                              className="h-3.5 w-3.5 shrink-0 stroke-[2.5] text-[#15803D]"
                              aria-label="Merge commit"
                            />
                          )}
                          {commit.body ? (
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              dir="auto"
                              title={commit.message}
                              onClick={() =>
                                setExpandedSha(isExpanded ? null : commit.fullSha)
                              }
                              className="text-left text-sm font-bold text-[#111111] hover:underline truncate"
                            >
                              {commit.message}
                            </button>
                          ) : (
                            <span dir="auto" title={commit.message} className="text-sm font-bold text-[#111111] truncate">
                              {commit.message}
                            </span>
                          )}
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#525252]">
                          <Avatar
                            src={commit.authorAvatar}
                            alt={commit.authorName || commit.authorLogin || '?'}
                            className="h-4 w-4 border"
                            textClassName="text-[8px]"
                          />
                          <span className="font-bold text-[#111111]">
                            {commit.authorLogin || commit.authorName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono" title={formatDateTime(commit.date)}>
                            {formatRelativeTime(commit.date)}
                          </span>
                          {isMerge && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-bold text-[#15803D]">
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
                          <pre dir="auto" className="bl-row-reveal mt-2.5 whitespace-pre-wrap [overflow-wrap:anywhere] border-2 border-[#111111] bg-[#F4F0E6] p-3 font-mono text-[11px] leading-relaxed text-[#111111]">
                            {commit.body}
                          </pre>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => copySha(commit.fullSha, commit.sha)}
                          className="nb-btn inline-flex items-center gap-1.5 bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-[#111111]"
                          title="Copy full SHA"
                        >
                          {copiedSha === commit.sha ? (
                            <Check className="h-3 w-3 stroke-[3] text-[#15803D]" />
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
                            className="border-2 border-transparent p-1.5 text-[#525252] hover:border-[#111111] hover:bg-white hover:text-[#111111]"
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

          {data && (page > 1 || data.hasNextPage) && (
            <div className="flex items-center justify-between border-t-2 border-[#111111] bg-[#F4F0E6] px-4 py-3 text-xs">
              <span className="font-mono font-bold text-[#111111] tabular-nums">
                Page {formatNumber(page)}
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  disabled={page <= 1 || loading}
                  onClick={() => onPageChange(page - 1)}
                  className="nb-btn inline-flex items-center gap-1 bg-white px-3 py-1.5 font-bold text-[#111111] disabled:opacity-50"
                >
                  <ChevronLeft className="h-3.5 w-3.5 stroke-[2.5]" />
                  Previous
                </button>
                <button
                  disabled={!data.hasNextPage || loading}
                  onClick={() => onPageChange(page + 1)}
                  className="nb-btn inline-flex items-center gap-1 bg-white px-3 py-1.5 font-bold text-[#111111] disabled:opacity-50"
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
