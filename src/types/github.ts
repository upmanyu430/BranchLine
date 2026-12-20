export type BuildState = 'passing' | 'building' | 'failed' | 'cancelled' | 'none';

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  resetAt: number | null;
  updatedAt: number | null;
}

export interface WatchedRepo {
  owner: string;
  repo: string;
  fullName: string;
  addedAt: number;
  pinned?: boolean;
  group?: string;
  order?: number;
  pinnedBranches?: string[];
}

export interface AppSettings {
  autoRefreshSec: 0 | 60 | 300 | 900;
  notificationsEnabled: boolean;
  rememberToken: boolean;
}

export interface BranchesResponse {
  defaultBranch: string;
  branches: string[];
  capped: boolean;
  rateLimit: RateLimitInfo;
}

export interface BuildJobStep {
  number: number;
  name: string;
  status: string;
  conclusion: string | null;
}

export interface BuildJob {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  buildState: BuildState;
  durationSec: number | null;
  url: string | null;
  steps: BuildJobStep[];
}

export interface BuildJobsResponse {
  runId: number;
  jobs: BuildJob[];
  rateLimit: RateLimitInfo;
}

export interface PrDetailsResponse {
  number: number;
  additions: number;
  deletions: number;
  changedFiles: number;
  comments: number;
  reviewState: 'approved' | 'changes_requested' | 'pending' | 'none';
  reviewers: string[];
  rateLimit: RateLimitInfo;
}

export interface HeatmapDay {
  date: string;
  count: number;
}

export interface BuildRun {
  id: number;
  runNumber: number;
  name: string;
  displayTitle: string;
  status: string;
  conclusion: string | null;
  buildState: BuildState;
  event: string;
  branch: string;
  sha: string;
  fullSha: string;
  createdAt: string | null;
  startedAt: string | null;
  updatedAt: string | null;
  durationSec: number | null;
  actorLogin: string | null;
  actorAvatar: string | null;
  url: string | null;
}

export interface ReleaseSummary {
  tagName: string;
  name: string;
  publishedAt: string | null;
  url: string | null;
}

export interface SparklinePoint {
  week: number;
  commits: number;
}

export interface RepoOverview {
  owner: string;
  repo: string;
  fullName: string;
  description: string | null;
  avatarUrl: string | null;
  url: string | null;
  defaultBranch: string;
  language: string | null;
  license: string | null;
  stars: number;
  forks: number;
  openIssues: number;
  watchers: number;
  pushedAt: string | null;
  updatedAt: string | null;
  createdAt: string | null;
  archived: boolean;
  totalCommits: number;
  commitsLast12Weeks: number | null;
  latestCommit: {
    sha: string;
    message: string;
    author: string;
    date: string | null;
  } | null;
  latestBuild: BuildRun | null;
  buildSource: 'actions' | 'status' | 'none';
  buildState: BuildState;
  totalWorkflowRuns: number;
  recentPassRate: number | null;
  prSummary: {
    open: number;
    mergedRecent: number;
    closedRecent: number;
    sampleSize: number;
    hasMore: boolean;
  };
  branchCount: number;
  branchesCapped: boolean;
  openPrCount: number;
  activeWorktreeCount: number;
  latestRelease: ReleaseSummary | null;
  commitSparkline: SparklinePoint[];
  sparklineReady: boolean;
  fetchedAt: number;
  cached: boolean;
  stale: boolean;
  rateLimit: RateLimitInfo;
}

export interface BuildsResponse {
  totalRuns: number;
  runs: BuildRun[];
  summary: {
    passing: number;
    failed: number;
    inProgress: number;
    sampleSize: number;
    passRate: number | null;
    medianDurationSec: number | null;
  };
  workflows: Array<{
    name: string;
    total: number;
    passing: number;
    failed: number;
  }>;
  deployments: Array<{
    id: number;
    environment: string;
    ref: string;
    sha: string;
    description: string | null;
    createdAt: string | null;
    creatorLogin: string | null;
  }>;
  releases: Array<{
    id: number;
    tagName: string;
    name: string;
    body?: string | null;
    prerelease: boolean;
    draft: boolean;
    publishedAt: string | null;
    url: string | null;
  }>;
  commitStatus: {
    state: string;
    totalCount: number;
    statuses: Array<{
      context: string;
      state: string;
      description: string | null;
      updatedAt: string | null;
      url: string | null;
    }>;
  };
  rateLimit: RateLimitInfo;
}

export interface WorktreeItem {
  id: string;
  name: string;
  isDefault: boolean;
  protected: boolean;
  kind: 'default' | 'branch-with-pr' | 'branch' | 'fork-pr';
  sha: string;
  aheadBy: number | null;
  behindBy: number | null;
  compareStatus: string | null;
  linkedPr: {
    number: number;
    title: string;
    draft: boolean;
    authorLogin: string | null;
    authorAvatar: string | null;
    baseRef: string;
    updatedAt: string | null;
    url: string | null;
  } | null;
  commitUrl: string | null;
}

export interface WorktreesResponse {
  defaultBranch: string;
  totalBranches: number;
  branchesCapped: boolean;
  openPrCount: number;
  activeWorktrees: number;
  protectedCount: number;
  draftPrCount: number;
  worktrees: WorktreeItem[];
  rateLimit: RateLimitInfo;
}

export interface PullRequestItem {
  id: number;
  number: number;
  title: string;
  state: 'open' | 'merged' | 'closed';
  draft: boolean;
  authorLogin: string | null;
  authorAvatar: string | null;
  headRef: string;
  baseRef: string;
  createdAt: string | null;
  updatedAt: string | null;
  mergedAt: string | null;
  closedAt: string | null;
  timeToMergeHours: number | null;
  labels: string[];
  url: string | null;
}

export interface MergesResponse {
  summary: {
    mergedRecent: number;
    open: number;
    closedRecent: number;
    sampleSize: number;
    totalMergedExact: number | null;
    avgTimeToMergeHours: number | null;
    medianTimeToMergeHours: number | null;
    mergeRatePercent: number | null;
  };
  velocity: Array<{
    label: string;
    merged: number;
    opened: number;
  }>;
  pulls: PullRequestItem[];
  rateLimit: RateLimitInfo;
}

export interface CommitItem {
  sha: string;
  fullSha: string;
  message: string;
  body: string | null;
  authorName: string;
  authorLogin: string | null;
  authorAvatar: string | null;
  date: string | null;
  verified: boolean;
  url: string | null;
  parentsCount: number;
}

export interface CommitsResponse {
  branch: string | null;
  page: number;
  totalCommits: number;
  hasNextPage: boolean;
  commits: CommitItem[];
  rateLimit: RateLimitInfo;
}

export interface InsightsResponse {
  activityReady: boolean;
  activity: Array<{
    week: number;
    label: string;
    commits: number;
  }>;
  heatmap?: HeatmapDay[];
  contributors: Array<{
    login: string;
    avatarUrl: string | null;
    contributions: number;
    url: string | null;
  }>;
  languages: Array<{
    name: string;
    bytes: number;
    percent: number;
  }>;
  rateLimit: RateLimitInfo;
}

export interface UserRepoOption {
  owner: string;
  repo: string;
  fullName: string;
  description: string | null;
  language: string | null;
  stars: number;
  forks: number;
  openIssues: number;
  defaultBranch: string;
  pushedAt: string | null;
  archived: boolean;
  fork: boolean;
  avatarUrl: string | null;
  url: string | null;
}

export interface ValidatedRepo {
  owner: string;
  repo: string;
  fullName: string;
  description: string | null;
  language: string | null;
  stars: number;
  forks: number;
  defaultBranch: string;
  avatarUrl: string | null;
  url: string | null;
  rateLimit: RateLimitInfo;
}
