import type {
  BranchesResponse,
  BuildJobsResponse,
  BuildsResponse,
  CommitsResponse,
  InsightsResponse,
  MergesResponse,
  PrDetailsResponse,
  RateLimitInfo,
  RepoOverview,
  UserRepoOption,
  ValidatedRepo,
  WorktreesResponse,
} from '../types/github';

let sessionTokenHeader = '';

export function setSessionTokenHeader(token: string) {
  sessionTokenHeader = token.trim();
}

export class ApiError extends Error {
  status: number;
  rateLimited: boolean;
  rateLimit?: RateLimitInfo;

  constructor(message: string, status: number, rateLimited = false, rateLimit?: RateLimitInfo) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.rateLimited = rateLimited;
    this.rateLimit = rateLimit;
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  const headers: Record<string, string> = {};
  if (sessionTokenHeader) {
    headers['X-GitHub-Token'] = sessionTokenHeader;
  }
  const res = await fetch(url, { headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      typeof body.error === 'string' ? body.error : `Request failed (${res.status})`,
      res.status,
      Boolean(body.rateLimited || res.status === 429),
      body.rateLimit,
    );
  }
  return body as T;
}

function repoBase(owner: string, repo: string) {
  return `/api/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
}

export function getApiStatus() {
  return fetchJson<{
    rateLimit: RateLimitInfo;
    cacheEntries: number;
    authenticated?: boolean;
    tokenSource?: 'header' | 'env' | 'none';
  }>('/api/github/status');
}

export function validateRepo(target: string) {
  return fetchJson<ValidatedRepo>(`/api/github/validate?target=${encodeURIComponent(target)}`);
}

export function fetchUserRepos(username: string, refresh = false) {
  const q = refresh ? '?refresh=true' : '';
  return fetchJson<{ repos: UserRepoOption[]; rateLimit: RateLimitInfo }>(
    `/api/github/users/${encodeURIComponent(username)}/repos${q}`,
  );
}

export function fetchRepoOverview(owner: string, repo: string, refresh = false) {
  const q = refresh ? '?refresh=true' : '';
  return fetchJson<RepoOverview>(`${repoBase(owner, repo)}/overview${q}`);
}

export function fetchRepoBranches(
  owner: string,
  repo: string,
  branch: string,
  refresh = false,
) {
  const params = new URLSearchParams({ branch });
  if (refresh) params.set('refresh', 'true');
  return fetchJson<BranchesResponse>(`${repoBase(owner, repo)}/branches?${params.toString()}`);
}

export function fetchRepoBuilds(
  owner: string,
  repo: string,
  branch: string,
  refresh = false,
  runBranch?: string,
) {
  const params = new URLSearchParams({ branch });
  if (runBranch) params.set('runBranch', runBranch);
  if (refresh) params.set('refresh', 'true');
  return fetchJson<BuildsResponse>(`${repoBase(owner, repo)}/builds?${params.toString()}`);
}

export function fetchBuildJobs(
  owner: string,
  repo: string,
  runId: number,
  refresh = false,
) {
  const q = refresh ? '?refresh=true' : '';
  return fetchJson<BuildJobsResponse>(`${repoBase(owner, repo)}/builds/${runId}/jobs${q}`);
}

export function fetchPrDetails(
  owner: string,
  repo: string,
  prNumber: number,
  refresh = false,
) {
  const q = refresh ? '?refresh=true' : '';
  return fetchJson<PrDetailsResponse>(`${repoBase(owner, repo)}/pulls/${prNumber}/details${q}`);
}

export function fetchRepoWorktrees(owner: string, repo: string, branch: string, refresh = false) {
  const params = new URLSearchParams({ branch });
  if (refresh) params.set('refresh', 'true');
  return fetchJson<WorktreesResponse>(`${repoBase(owner, repo)}/worktrees?${params.toString()}`);
}

export function fetchRepoMerges(owner: string, repo: string, refresh = false) {
  const q = refresh ? '?refresh=true' : '';
  return fetchJson<MergesResponse>(`${repoBase(owner, repo)}/merges${q}`);
}

export function fetchRepoCommits(
  owner: string,
  repo: string,
  options: { branch?: string; page?: number; refresh?: boolean } = {},
) {
  const params = new URLSearchParams();
  if (options.branch) params.set('branch', options.branch);
  if (options.page && options.page > 1) params.set('page', String(options.page));
  if (options.refresh) params.set('refresh', 'true');
  const q = params.toString();
  return fetchJson<CommitsResponse>(`${repoBase(owner, repo)}/commits${q ? `?${q}` : ''}`);
}

export function fetchRepoInsights(owner: string, repo: string, refresh = false) {
  const q = refresh ? '?refresh=true' : '';
  return fetchJson<InsightsResponse>(`${repoBase(owner, repo)}/insights${q}`);
}
