import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  GitFork,
  Star,
  Trash2,
} from 'lucide-react';
import type {
  BuildsResponse,
  CommitsResponse,
  InsightsResponse,
  MergesResponse,
  RateLimitInfo,
  RepoOverview,
  WorktreesResponse,
} from '../../types/github';
import {
  fetchRepoBranches,
  fetchRepoBuilds,
  fetchRepoCommits,
  fetchRepoInsights,
  fetchRepoMerges,
  fetchRepoWorktrees,
} from '../../lib/githubApi';
import { formatCompact, formatRelativeTime, safeUrl } from '../../lib/format';
import { BuildStatusIndicator } from '../BuildStatusIndicator';
import { RepoOverviewTab } from './RepoOverviewTab';
import { RepoBuildsTab } from './RepoBuildsTab';
import { RepoWorktreesTab } from './RepoWorktreesTab';
import { RepoMergesTab } from './RepoMergesTab';
import { RepoCommitsTab } from './RepoCommitsTab';

export type DetailTab = 'overview' | 'builds' | 'worktrees' | 'merges' | 'commits';

interface RepoDetailViewProps {
  owner: string;
  repo: string;
  overview: RepoOverview | undefined;
  overviewLoading: boolean;
  overviewError: string | undefined;
  refreshSignal: number;
  requestedTab?: { tab: DetailTab; nonce: number } | null;
  pinnedBranches: string[];
  onTogglePinnedBranch: (branch: string) => void;
  onBack: () => void;
  onRemoveRepo: (fullName: string) => void;
  onRateLimitUpdate: (rl: RateLimitInfo) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onRetryOverview: () => void;
}

export function RepoDetailView({
  owner,
  repo,
  overview,
  overviewLoading,
  overviewError,
  refreshSignal,
  requestedTab,
  pinnedBranches,
  onTogglePinnedBranch,
  onBack,
  onRemoveRepo,
  onRateLimitUpdate,
  onNotify,
  onRetryOverview,
}: RepoDetailViewProps) {
  const [tab, setTab] = useState<DetailTab>('overview');
  const defaultBranch = overview?.defaultBranch || 'main';

  const [preloadedBranches, setPreloadedBranches] = useState<string[]>([]);
  const [buildBranchFilter, setBuildBranchFilter] = useState<string>('');

  const [insights, setInsights] = useState<InsightsResponse | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);

  const [builds, setBuilds] = useState<BuildsResponse | null>(null);
  const [buildsLoading, setBuildsLoading] = useState(false);
  const [buildsError, setBuildsError] = useState<string | null>(null);

  const [worktrees, setWorktrees] = useState<WorktreesResponse | null>(null);
  const [worktreesLoading, setWorktreesLoading] = useState(false);
  const [worktreesError, setWorktreesError] = useState<string | null>(null);

  const [merges, setMerges] = useState<MergesResponse | null>(null);
  const [mergesLoading, setMergesLoading] = useState(false);
  const [mergesError, setMergesError] = useState<string | null>(null);

  const [commits, setCommits] = useState<CommitsResponse | null>(null);
  const [commitsLoading, setCommitsLoading] = useState(false);
  const [commitsError, setCommitsError] = useState<string | null>(null);
  const [commitBranch, setCommitBranch] = useState<string>('');
  const [commitPage, setCommitPage] = useState(1);

  useEffect(() => {
    setTab('overview');
    setPreloadedBranches([]);
    setBuildBranchFilter('');
    setInsights(null);
    setInsightsError(null);
    setBuilds(null);
    setBuildsError(null);
    setWorktrees(null);
    setWorktreesError(null);
    setMerges(null);
    setMergesError(null);
    setCommits(null);
    setCommitsError(null);
    setCommitBranch('');
    setCommitPage(1);
  }, [owner, repo]);

  // Honor external tab jump requests (Command Palette / Needs Attention / 1-5 shortcuts)
  useEffect(() => {
    if (requestedTab) {
      setTab(requestedTab.tab);
    }
  }, [requestedTab]);

  // Pre-load branch names so Commits dropdown is populated without visiting Worktrees first
  useEffect(() => {
    if (!overview) return;
    let cancelled = false;
    fetchRepoBranches(owner, repo, defaultBranch)
      .then((res) => {
        if (!cancelled) {
          setPreloadedBranches(res.branches);
          onRateLimitUpdate(res.rateLimit);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [owner, repo, overview?.fullName, defaultBranch, onRateLimitUpdate]);

  const loadInsights = useCallback(
    async (refresh = false) => {
      setInsightsLoading(true);
      setInsightsError(null);
      try {
        const res = await fetchRepoInsights(owner, repo, refresh);
        setInsights(res);
        onRateLimitUpdate(res.rateLimit);
      } catch (err) {
        setInsightsError(err instanceof Error ? err.message : 'Failed to load insights.');
      } finally {
        setInsightsLoading(false);
      }
    },
    [owner, repo, onRateLimitUpdate],
  );

  const loadBuilds = useCallback(
    async (refresh = false, runBranch?: string) => {
      setBuildsLoading(true);
      setBuildsError(null);
      const effectiveBranch = runBranch !== undefined ? runBranch : buildBranchFilter;
      try {
        const res = await fetchRepoBuilds(
          owner,
          repo,
          defaultBranch,
          refresh,
          effectiveBranch || undefined,
        );
        setBuilds(res);
        onRateLimitUpdate(res.rateLimit);
      } catch (err) {
        setBuildsError(err instanceof Error ? err.message : 'Failed to load builds.');
      } finally {
        setBuildsLoading(false);
      }
    },
    [owner, repo, defaultBranch, buildBranchFilter, onRateLimitUpdate],
  );

  const loadWorktrees = useCallback(
    async (refresh = false) => {
      setWorktreesLoading(true);
      setWorktreesError(null);
      try {
        const res = await fetchRepoWorktrees(owner, repo, defaultBranch, refresh);
        setWorktrees(res);
        onRateLimitUpdate(res.rateLimit);
      } catch (err) {
        setWorktreesError(err instanceof Error ? err.message : 'Failed to load worktrees.');
      } finally {
        setWorktreesLoading(false);
      }
    },
    [owner, repo, defaultBranch, onRateLimitUpdate],
  );

  const loadMerges = useCallback(
    async (refresh = false) => {
      setMergesLoading(true);
      setMergesError(null);
      try {
        const res = await fetchRepoMerges(owner, repo, refresh);
        setMerges(res);
        onRateLimitUpdate(res.rateLimit);
      } catch (err) {
        setMergesError(err instanceof Error ? err.message : 'Failed to load pull requests.');
      } finally {
        setMergesLoading(false);
      }
    },
    [owner, repo, onRateLimitUpdate],
  );

  const loadCommits = useCallback(
    async (branch: string, page: number, refresh = false) => {
      setCommitsLoading(true);
      setCommitsError(null);
      try {
        const res = await fetchRepoCommits(owner, repo, {
          branch: branch || defaultBranch,
          page,
          refresh,
        });
        setCommits(res);
        onRateLimitUpdate(res.rateLimit);
      } catch (err) {
        setCommitsError(err instanceof Error ? err.message : 'Failed to load commits.');
      } finally {
        setCommitsLoading(false);
      }
    },
    [owner, repo, defaultBranch, onRateLimitUpdate],
  );

  useEffect(() => {
    if (!overview) return;
    if (tab === 'overview' && !insights && !insightsLoading && !insightsError) {
      void loadInsights(false);
    } else if (tab === 'builds' && !builds && !buildsLoading && !buildsError) {
      void loadBuilds(false);
    } else if (tab === 'worktrees' && !worktrees && !worktreesLoading && !worktreesError) {
      void loadWorktrees(false);
    } else if (tab === 'merges' && !merges && !mergesLoading && !mergesError) {
      void loadMerges(false);
    } else if (tab === 'commits' && !commits && !commitsLoading && !commitsError) {
      void loadCommits(commitBranch || defaultBranch, commitPage, false);
    }
  }, [
    tab,
    overview,
    insights,
    insightsLoading,
    insightsError,
    builds,
    buildsLoading,
    buildsError,
    worktrees,
    worktreesLoading,
    worktreesError,
    merges,
    mergesLoading,
    mergesError,
    commits,
    commitsLoading,
    commitsError,
    commitBranch,
    commitPage,
    defaultBranch,
    loadInsights,
    loadBuilds,
    loadWorktrees,
    loadMerges,
    loadCommits,
  ]);

  useEffect(() => {
    if (refreshSignal === 0) return;
    if (tab === 'overview') void loadInsights(true);
    else if (tab === 'builds') void loadBuilds(true);
    else if (tab === 'worktrees') void loadWorktrees(true);
    else if (tab === 'merges') void loadMerges(true);
    else if (tab === 'commits') void loadCommits(commitBranch || defaultBranch, commitPage, true);
  }, [refreshSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  function handleInspectBranchCommits(branch: string) {
    setCommitBranch(branch);
    setCommitPage(1);
    setTab('commits');
    void loadCommits(branch, 1, false);
  }

  const availableBranches = Array.from(
    new Set([
      ...preloadedBranches,
      ...pinnedBranches,
      ...(worktrees?.worktrees || []).filter((w) => w.kind !== 'fork-pr').map((w) => w.name),
    ]),
  );

  const ghHref = safeUrl(overview?.url) || `https://github.com/${owner}/${repo}`;

  const tabs: Array<{ id: DetailTab; label: string; count?: string | number }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'builds', label: 'Builds', count: overview?.totalWorkflowRuns },
    {
      id: 'worktrees',
      label: 'Worktrees',
      count: overview
        ? overview.branchesCapped
          ? `${overview.activeWorktreeCount}+`
          : overview.activeWorktreeCount
        : undefined,
    },
    { id: 'merges', label: 'Merges', count: overview?.prSummary.mergedRecent },
    {
      id: 'commits',
      label: 'Commits',
      count: overview ? formatCompact(overview.totalCommits) : undefined,
    },
  ];

  if (overviewLoading && !overview) {
    return (
      <div className="space-y-6">
        <div className="nb-surface h-20 animate-pulse" />
        <div className="nb-surface h-24 animate-pulse" />
        <div className="nb-surface h-64 animate-pulse" />
      </div>
    );
  }

  if (overviewError && !overview) {
    return (
      <div className="nb-surface mx-auto max-w-xl p-10 text-center mt-10">
        <p className="text-sm font-bold text-[#9F1239]">{overviewError}</p>
        <div className="mt-5 flex items-center justify-center gap-3">
          <button
            onClick={onRetryOverview}
            className="nb-btn bg-[#2563EB] px-4 py-2 text-xs font-bold text-white"
          >
            Retry
          </button>
          <button
            onClick={onBack}
            className="nb-btn bg-white px-4 py-2 text-xs font-bold text-[#111111]"
          >
            Back to overview
          </button>
        </div>
      </div>
    );
  }

  if (!overview) return null;

  return (
    <div className="space-y-6">
      {/* Repository header block */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-2.5">
          <div>
            <button
              onClick={onBack}
              className="nb-btn inline-flex items-center gap-1.5 bg-white px-2.5 py-1 text-xs font-bold text-[#111111]"
            >
              <ArrowLeft className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
              <span>All repos</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {overview.avatarUrl && (
              <img
                src={overview.avatarUrl}
                alt={overview.owner}
                referrerPolicy="no-referrer"
                className="h-9 w-9 object-cover border-2 border-[#111111] shadow-[2px_2px_0px_0px_#111111] shrink-0"
              />
            )}
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-[#111111]">
              <span className="font-medium text-[#525252]">
                {overview.owner}/
              </span>
              {overview.repo}
            </h1>
            <BuildStatusIndicator state={overview.buildState} useShortLabel />
          </div>

          {overview.description && (
            <p className="max-w-3xl text-sm font-medium text-[#525252]">
              {overview.description}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-bold text-[#525252] tabular-nums">
            <span className="font-mono text-[#111111]">
              {overview.defaultBranch}
            </span>
            {overview.language && (
              <>
                <span aria-hidden="true">·</span>
                <span>{overview.language}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Star className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
              {formatCompact(overview.stars)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <GitFork className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
              {formatCompact(overview.forks)}
            </span>
            {overview.license && (
              <>
                <span aria-hidden="true">·</span>
                <span>{overview.license}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>Pushed {formatRelativeTime(overview.pushedAt)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <a
            href={ghHref}
            target="_blank"
            rel="noreferrer"
            className="nb-btn inline-flex items-center gap-1.5 bg-white px-3.5 py-2 text-xs font-bold text-[#111111] whitespace-nowrap"
          >
            <span>Open on GitHub</span>
            <ExternalLink className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
          </a>
          <button
            onClick={() => {
              onRemoveRepo(overview.fullName);
              onBack();
            }}
            className="nb-btn inline-flex items-center gap-1.5 bg-white px-3.5 py-2 text-xs font-bold text-[#9F1239] hover:bg-[#FFE4E6] whitespace-nowrap"
            title="Remove from watchlist"
          >
            <Trash2 className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
            <span>Remove</span>
          </button>
        </div>
      </div>

      {/* Neo-brutalist tab bar with mobile scroll cue */}
      <div className="relative">
        <div className="overflow-x-auto pb-1 pr-6 sm:pr-0">
          <nav
            className="inline-flex border-2 border-[#111111] bg-white shadow-[3px_3px_0px_0px_#111111]"
            aria-label="Repository sections"
          >
            {tabs.map((t, idx) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 ${
                    idx > 0 ? 'border-l-2 border-[#111111]' : ''
                  } ${
                    active
                      ? 'bg-[#D8FF3E] text-[#111111]'
                      : 'text-[#111111] hover:bg-[#F4F0E6]'
                  }`}
                >
                  <span>{t.label}</span>
                  {t.count !== undefined && (
                    <span className="font-mono text-[11px] font-bold tabular-nums opacity-70">
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
        <div
          className="pointer-events-none absolute right-0 top-0 bottom-1 w-8 bg-gradient-to-l from-[#F4F0E6] to-transparent sm:hidden"
          aria-hidden="true"
        />
      </div>

      {/* Tab panel */}
      <div key={tab} className="bl-panel-enter">
        {tab === 'overview' && (
          <RepoOverviewTab
            overview={overview}
            insights={insights}
            insightsLoading={insightsLoading}
            onNavigateTab={setTab}
          />
        )}
        {tab === 'builds' && (
          <RepoBuildsTab
            owner={owner}
            repo={repo}
            data={builds}
            loading={buildsLoading}
            error={buildsError}
            pinnedBranches={pinnedBranches}
            activeRunBranch={buildBranchFilter}
            onRunBranchChange={(br) => {
              setBuildBranchFilter(br);
              void loadBuilds(false, br);
            }}
            onRateLimitUpdate={onRateLimitUpdate}
            onRetry={() => void loadBuilds(true)}
          />
        )}
        {tab === 'worktrees' && (
          <RepoWorktreesTab
            data={worktrees}
            loading={worktreesLoading}
            error={worktreesError}
            pinnedBranches={pinnedBranches}
            onTogglePinnedBranch={onTogglePinnedBranch}
            onRetry={() => void loadWorktrees(true)}
            onInspectBranchCommits={handleInspectBranchCommits}
          />
        )}
        {tab === 'merges' && (
          <RepoMergesTab
            owner={owner}
            repo={repo}
            data={merges}
            loading={mergesLoading}
            error={mergesError}
            onRateLimitUpdate={onRateLimitUpdate}
            onRetry={() => void loadMerges(true)}
          />
        )}
        {tab === 'commits' && (
          <RepoCommitsTab
            data={commits}
            loading={commitsLoading}
            error={commitsError}
            selectedBranch={commitBranch || defaultBranch}
            defaultBranch={defaultBranch}
            availableBranches={availableBranches}
            page={commitPage}
            onBranchChange={(br) => {
              setCommitBranch(br);
              setCommitPage(1);
              void loadCommits(br, 1, false);
            }}
            onPageChange={(nextPage) => {
              setCommitPage(nextPage);
              void loadCommits(commitBranch || defaultBranch, nextPage, false);
            }}
            onRetry={() => void loadCommits(commitBranch || defaultBranch, commitPage, true)}
            onNotify={(msg) => onNotify(msg)}
          />
        )}
      </div>
    </div>
  );
}
