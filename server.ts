import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import https from 'node:https';
import crypto from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GITHUB_API_BASE = 'https://api.github.com';

const NAME_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9._-]{0,98}[a-zA-Z0-9])?$/;
const BRANCH_RE = /^[a-zA-Z0-9._\-/+]{1,200}$/;

type CacheEntry = {
  expiresAt: number;
  storedAt: number;
  data: unknown;
};

type RateLimitState = {
  limit: number;
  remaining: number;
  resetAt: number | null;
  updatedAt: number | null;
};

type GhFetchResult<T> = {
  ok: boolean;
  status: number;
  data: T | null;
  headers: Headers;
  fromCache: boolean;
  stale: boolean;
  rateLimited: boolean;
  error?: string;
};

const cache = new Map<string, CacheEntry>();
const MAX_CACHE_ENTRIES = 250;
const inFlight = new Map<string, Promise<GhFetchResult<unknown>>>();

const GITHUB_TOKEN = (process.env.GITHUB_TOKEN || '').trim();

const rateLimit: RateLimitState = {
  limit: GITHUB_TOKEN ? 5000 : 60,
  remaining: GITHUB_TOKEN ? 5000 : 60,
  resetAt: null,
  updatedAt: null,
};

function setCacheEntry(key: string, entry: CacheEntry) {
  if (cache.has(key)) {
    cache.delete(key);
  }
  cache.set(key, entry);

  if (cache.size <= MAX_CACHE_ENTRIES) return;

  const now = Date.now();
  for (const [k, v] of cache) {
    if (v.expiresAt <= now) {
      cache.delete(k);
    }
  }
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
}

function isValidOwnerOrRepo(val: string): boolean {
  return Boolean(val) && NAME_RE.test(val) && !val.includes('..');
}

function isValidBranch(val: string): boolean {
  return (
    Boolean(val) &&
    BRANCH_RE.test(val) &&
    !val.includes('..') &&
    !val.startsWith('/') &&
    !val.endsWith('/')
  );
}

function isSafeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function updateRateLimit(headers: Headers) {
  const resource = headers.get('x-ratelimit-resource');
  if (resource && resource !== 'core') return;
  const limit = Number(headers.get('x-ratelimit-limit'));
  const remaining = Number(headers.get('x-ratelimit-remaining'));
  const reset = Number(headers.get('x-ratelimit-reset'));
  if (!Number.isNaN(limit) && limit > 0) rateLimit.limit = limit;
  if (!Number.isNaN(remaining) && remaining >= 0) rateLimit.remaining = remaining;
  if (!Number.isNaN(reset) && reset > 0) rateLimit.resetAt = reset * 1000;
  rateLimit.updatedAt = Date.now();
}

function parseLinkLastPage(linkHeader: string | null): number | null {
  if (!linkHeader) return null;
  const parts = linkHeader.split(',');
  for (const part of parts) {
    if (part.includes('rel="last"')) {
      const match = part.match(/[?&]page=(\d+)/);
      if (match) {
        const parsed = Number(match[1]);
        if (Number.isFinite(parsed) && parsed >= 0) return parsed;
      }
    }
  }
  return null;
}

const tokenContext = new AsyncLocalStorage<string | null>();

function getEffectiveToken(): string {
  const override = tokenContext.getStore();
  if (override) return override;
  return GITHUB_TOKEN;
}

function getTokenCacheScope(token: string): string {
  if (!token) return 'anon';
  return crypto.createHash('sha256').update(token).digest('hex').slice(0, 10);
}

function buildHeaders(token: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'Branchline-Dashboard/1.0',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function githubHttpsGet(
  url: string,
  headers: Record<string, string>,
  timeoutMs: number,
): Promise<{ status: number; headers: Headers; text: string }> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { headers, family: 4, timeout: timeoutMs },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          const respHeaders = new Headers();
          for (const [k, v] of Object.entries(res.headers)) {
            if (typeof v === 'string') respHeaders.set(k, v);
            else if (Array.isArray(v)) respHeaders.set(k, v.join(', '));
          }
          resolve({
            status: res.statusCode ?? 502,
            headers: respHeaders,
            text: Buffer.concat(chunks).toString('utf8'),
          });
        });
        res.on('error', reject);
      },
    );
    req.on('timeout', () => {
      req.destroy(new Error('The operation was aborted due to timeout'));
    });
    req.on('error', reject);
  });
}

async function ghFetch<T>(
  apiPath: string,
  options: { ttlMs?: number; bypassCache?: boolean; captureLink?: boolean } = {},
): Promise<GhFetchResult<T>> {
  const ttlMs = options.ttlMs ?? 120_000;
  const bypassCache = Boolean(options.bypassCache);
  const fullUrl = new URL(apiPath, GITHUB_API_BASE);
  if (fullUrl.origin !== GITHUB_API_BASE) {
    return {
      ok: false,
      status: 400,
      data: null,
      headers: new Headers(),
      fromCache: false,
      stale: false,
      rateLimited: false,
      error: 'Disallowed upstream origin',
    };
  }

  const token = getEffectiveToken();
  const cacheKey = `${getTokenCacheScope(token)}:${options.captureLink ? 'LINK:' : ''}${fullUrl.toString()}`;
  const now = Date.now();
  const cached = cache.get(cacheKey);

  // If rate limit exhausted and reset time is in the future, serve cached entry if available
  const quotaExhausted =
    rateLimit.remaining === 0 && rateLimit.resetAt !== null && rateLimit.resetAt > now;

  if (cached && (!bypassCache && cached.expiresAt > now)) {
    const stored = cached.data as { body: T; linkHeader: string | null };
    const h = new Headers();
    if (stored.linkHeader) h.set('link', stored.linkHeader);
    return {
      ok: true,
      status: 200,
      data: stored.body,
      headers: h,
      fromCache: true,
      stale: false,
      rateLimited: false,
    };
  }

  if (quotaExhausted && cached) {
    const stored = cached.data as { body: T; linkHeader: string | null };
    const h = new Headers();
    if (stored.linkHeader) h.set('link', stored.linkHeader);
    return {
      ok: true,
      status: 200,
      data: stored.body,
      headers: h,
      fromCache: true,
      stale: true,
      rateLimited: true,
    };
  }

  const existing = inFlight.get(cacheKey);
  if (existing && !bypassCache) {
    return (await existing) as GhFetchResult<T>;
  }

  const task = (async (): Promise<GhFetchResult<unknown>> => {
    try {
      const resp = await githubHttpsGet(fullUrl.toString(), buildHeaders(token), 12_000);
      updateRateLimit(resp.headers);

      if (resp.status === 202) {
        return {
          ok: true,
          status: 202,
          data: null,
          headers: resp.headers,
          fromCache: false,
          stale: false,
          rateLimited: false,
        };
      }

      if (resp.status === 403 || resp.status === 429) {
        const isRateLimit =
          resp.status === 429 ||
          resp.headers.get('x-ratelimit-remaining') === '0';
        if (isRateLimit && cached) {
          const stored = cached.data as { body: T; linkHeader: string | null };
          const h = new Headers();
          if (stored.linkHeader) h.set('link', stored.linkHeader);
          return {
            ok: true,
            status: 200,
            data: stored.body,
            headers: h,
            fromCache: true,
            stale: true,
            rateLimited: true,
          };
        }
        return {
          ok: false,
          status: resp.status,
          data: null,
          headers: resp.headers,
          fromCache: false,
          stale: false,
          rateLimited: isRateLimit,
          error: isRateLimit
            ? `GitHub API rate limit reached (${rateLimit.limit}/hour). Showing cached data until reset.`
            : 'Access denied by GitHub API.',
        };
      }

      if (resp.status < 200 || resp.status >= 300) {
        return {
          ok: false,
          status: resp.status,
          data: null,
          headers: resp.headers,
          fromCache: false,
          stale: false,
          rateLimited: false,
          error:
            resp.status === 404
              ? 'Repository or resource not found (or private).'
              : `GitHub API returned status ${resp.status}.`,
        };
      }

      const body = resp.text ? JSON.parse(resp.text) : null;
      const linkHeader = resp.headers.get('link');
      setCacheEntry(cacheKey, {
        storedAt: Date.now(),
        expiresAt: Date.now() + ttlMs,
        data: { body, linkHeader },
      });

      return {
        ok: true,
        status: resp.status,
        data: body,
        headers: resp.headers,
        fromCache: false,
        stale: false,
        rateLimited: false,
      };
    } catch (err) {
      if (cached) {
        const stored = cached.data as { body: T; linkHeader: string | null };
        const h = new Headers();
        if (stored.linkHeader) h.set('link', stored.linkHeader);
        return {
          ok: true,
          status: 200,
          data: stored.body,
          headers: h,
          fromCache: true,
          stale: true,
          rateLimited: false,
        };
      }
      const message =
        err instanceof Error ? err.message : 'Network error talking to GitHub';
      return {
        ok: false,
        status: 502,
        data: null,
        headers: new Headers(),
        fromCache: false,
        stale: false,
        rateLimited: false,
        error: message,
      };
    } finally {
      inFlight.delete(cacheKey);
    }
  })();

  inFlight.set(cacheKey, task);
  return (await task) as GhFetchResult<T>;
}

function getBuildStateFromRun(run: Record<string, unknown> | null): string {
  if (!run) return 'none';
  const status = String(run.status || '').toLowerCase();
  const conclusion = String(run.conclusion || '').toLowerCase();
  if (status === 'queued' || status === 'in_progress' || status === 'waiting' || status === 'requested' || status === 'pending') {
    return 'building';
  }
  if (conclusion === 'success') return 'passing';
  if (conclusion === 'failure' || conclusion === 'timed_out' || conclusion === 'startup_failure' || conclusion === 'action_required') {
    return 'failed';
  }
  if (conclusion === 'cancelled' || conclusion === 'skipped' || conclusion === 'neutral') {
    return 'cancelled';
  }
  return 'none';
}

function mapBuildRun(run: Record<string, unknown>) {
  const createdAt = typeof run.created_at === 'string' ? run.created_at : null;
  const startedAt = typeof run.run_started_at === 'string' ? run.run_started_at : createdAt;
  const updatedAt = typeof run.updated_at === 'string' ? run.updated_at : null;
  let durationSec: number | null = null;
  if (startedAt && updatedAt) {
    const startMs = Date.parse(startedAt);
    const endMs = Date.parse(updatedAt);
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs >= startMs) {
      durationSec = Math.round((endMs - startMs) / 1000);
    }
  }
  const actor = (run.actor as Record<string, unknown> | undefined) || {};
  const headCommit = (run.head_commit as Record<string, unknown> | undefined) || {};
  return {
    id: Number(run.id) || 0,
    runNumber: Number(run.run_number) || 0,
    name: String(run.name || 'Workflow'),
    displayTitle: String(run.display_title || headCommit.message || run.name || 'Workflow run'),
    status: String(run.status || 'unknown'),
    conclusion: typeof run.conclusion === 'string' ? run.conclusion : null,
    buildState: getBuildStateFromRun(run),
    event: String(run.event || 'push'),
    branch: String(run.head_branch || ''),
    sha: String(run.head_sha || '').slice(0, 7),
    fullSha: String(run.head_sha || ''),
    createdAt,
    startedAt,
    updatedAt,
    durationSec,
    actorLogin: typeof actor.login === 'string' ? actor.login : null,
    actorAvatar: isSafeHttpsUrl(actor.avatar_url),
    url: isSafeHttpsUrl(run.html_url),
  };
}

function parseRepoTarget(raw: string): { owner: string; repo: string } | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('..') || trimmed.includes('\\')) return null;
  let candidate = trimmed;
  let isFullUrl = false;
  if (candidate.startsWith('http://') || candidate.startsWith('https://')) {
    try {
      const u = new URL(candidate);
      if (u.hostname.replace(/^www\./, '') !== 'github.com') return null;
      candidate = u.pathname.replace(/^\/+/, '');
      isFullUrl = true;
    } catch {
      return null;
    }
  } else if (candidate.startsWith('github.com/')) {
    candidate = candidate.slice('github.com/'.length);
    isFullUrl = true;
  }
  candidate = candidate.replace(/\.git$/i, '').replace(/\/+$/, '');
  const parts = candidate.split('/').filter(Boolean);
  if (!isFullUrl && parts.length !== 2) return null;
  if (isFullUrl && parts.length < 2) return null;
  const owner = parts[0];
  const repo = parts[1];
  if (!isValidOwnerOrRepo(owner) || !isValidOwnerOrRepo(repo)) return null;
  return { owner, repo };
}

function validateRepoParams(req: Request, res: Response, next: NextFunction) {
  const owner = String(req.params.owner || '');
  const repo = String(req.params.repo || '');
  if (!isValidOwnerOrRepo(owner) || !isValidOwnerOrRepo(repo)) {
    res.status(400).json({ error: 'Invalid repository owner or name.' });
    return;
  }
  next();
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

// Guarded API router
const api = express.Router();

// Bind optional per-request X-GitHub-Token header into AsyncLocalStorage (never logged or persisted)
api.use((req, _res, next) => {
  const raw = req.get('x-github-token');
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  const valid =
    trimmed.length > 0 && trimmed.length <= 256 && /^[\x21-\x7E]+$/.test(trimmed)
      ? trimmed
      : null;
  tokenContext.run(valid, next);
});

api.get('/status', (_req, res) => {
  const override = tokenContext.getStore();
  const effective = getEffectiveToken();
  res.json({
    rateLimit: { ...rateLimit },
    cacheEntries: cache.size,
    authenticated: Boolean(effective),
    tokenSource: override ? 'header' : GITHUB_TOKEN ? 'env' : 'none',
  });
});

api.get('/validate', async (req, res) => {
  const target = String(req.query.target || '');
  const parsed = parseRepoTarget(target);
  if (!parsed) {
    res.status(400).json({ error: 'Enter a valid owner/repo or https://github.com/owner/repo URL.' });
    return;
  }
  const result = await ghFetch<Record<string, unknown>>(
    `/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`,
    { ttlMs: 120_000 },
  );
  if (!result.ok || !result.data) {
    res.status(result.status || 404).json({
      error: result.error || 'Repository not found.',
      rateLimit: { ...rateLimit },
    });
    return;
  }
  const d = result.data;
  const ownerObj = (d.owner as Record<string, unknown>) || {};
  res.json({
    owner: String(ownerObj.login || parsed.owner),
    repo: String(d.name || parsed.repo),
    fullName: String(d.full_name || `${parsed.owner}/${parsed.repo}`),
    description: typeof d.description === 'string' ? d.description : null,
    language: typeof d.language === 'string' ? d.language : null,
    stars: Number(d.stargazers_count) || 0,
    forks: Number(d.forks_count) || 0,
    defaultBranch: String(d.default_branch || 'main'),
    avatarUrl: isSafeHttpsUrl(ownerObj.avatar_url),
    url: isSafeHttpsUrl(d.html_url),
    rateLimit: { ...rateLimit },
  });
});

api.get('/users/:username/repos', async (req, res) => {
  const username = String(req.params.username || '').trim();
  if (!isValidOwnerOrRepo(username)) {
    res.status(400).json({ error: 'Invalid GitHub username or organization.' });
    return;
  }
  const refresh = req.query.refresh === 'true';
  const result = await ghFetch<Array<Record<string, unknown>>>(
    `/users/${encodeURIComponent(username)}/repos?sort=pushed&direction=desc&per_page=30&type=owner`,
    { ttlMs: 180_000, bypassCache: refresh },
  );
  if (!result.ok || !Array.isArray(result.data)) {
    res.status(result.status || 404).json({
      error: result.error || 'User or organization not found.',
      rateLimit: { ...rateLimit },
    });
    return;
  }
  const repos = result.data.map((r) => {
    const ownerObj = (r.owner as Record<string, unknown>) || {};
    return {
      owner: String(ownerObj.login || username),
      repo: String(r.name || ''),
      fullName: String(r.full_name || ''),
      description: typeof r.description === 'string' ? r.description : null,
      language: typeof r.language === 'string' ? r.language : null,
      stars: Number(r.stargazers_count) || 0,
      forks: Number(r.forks_count) || 0,
      openIssues: Number(r.open_issues_count) || 0,
      defaultBranch: String(r.default_branch || 'main'),
      pushedAt: typeof r.pushed_at === 'string' ? r.pushed_at : null,
      archived: Boolean(r.archived),
      fork: Boolean(r.fork),
      avatarUrl: isSafeHttpsUrl(ownerObj.avatar_url),
      url: isSafeHttpsUrl(r.html_url),
    };
  });
  res.json({ repos, rateLimit: { ...rateLimit } });
});

// Multi-repo overview snapshot (compact & cached to respect public quota)
api.get('/repos/:owner/:repo/overview', validateRepoParams, async (req, res) => {
  const owner = encodeURIComponent(String(req.params.owner));
  const repo = encodeURIComponent(String(req.params.repo));
  const refresh = req.query.refresh === 'true';
  const ttl = 300_000;

  const repoRes = await ghFetch<Record<string, unknown>>(`/repos/${owner}/${repo}`, {
    ttlMs: ttl,
    bypassCache: refresh,
  });

  if (!repoRes.ok || !repoRes.data) {
    res.status(repoRes.status || 404).json({
      error: repoRes.error || 'Could not load repository.',
      rateLimited: repoRes.rateLimited,
      rateLimit: { ...rateLimit },
    });
    return;
  }

  const d = repoRes.data;
  const defaultBranch = String(d.default_branch || 'main');
  const encodedBranch = encodeURIComponent(defaultBranch);

  const fetchOptionalStats = refresh || rateLimit.remaining > 15;

  const [commitsCountRes, runsRes, branchesRes, pullsRes, releaseRes, activityRes] =
    await Promise.all([
      ghFetch<Array<Record<string, unknown>>>(
        `/repos/${owner}/${repo}/commits?sha=${encodedBranch}&per_page=1`,
        { ttlMs: 600_000, bypassCache: refresh, captureLink: true },
      ),
      ghFetch<{ workflow_runs?: Array<Record<string, unknown>>; total_count?: number }>(
        `/repos/${owner}/${repo}/actions/runs?per_page=10`,
        { ttlMs: 180_000, bypassCache: refresh },
      ),
      ghFetch<Array<Record<string, unknown>>>(
        `/repos/${owner}/${repo}/branches?per_page=100`,
        { ttlMs: 300_000, bypassCache: refresh, captureLink: true },
      ),
      ghFetch<Array<Record<string, unknown>>>(
        `/repos/${owner}/${repo}/pulls?state=all&sort=updated&direction=desc&per_page=100`,
        { ttlMs: 240_000, bypassCache: refresh, captureLink: true },
      ),
      fetchOptionalStats
        ? ghFetch<Record<string, unknown>>(
            `/repos/${owner}/${repo}/releases/latest`,
            { ttlMs: 600_000, bypassCache: refresh },
          )
        : Promise.resolve({
            ok: false,
            status: 204,
            data: null,
            headers: new Headers(),
            fromCache: false,
            stale: false,
            rateLimited: false,
          }),
      fetchOptionalStats
        ? ghFetch<Array<{ total: number; week: number; days: number[] }>>(
            `/repos/${owner}/${repo}/stats/commit_activity`,
            { ttlMs: 900_000, bypassCache: refresh },
          )
        : Promise.resolve({
            ok: false,
            status: 204,
            data: null,
            headers: new Headers(),
            fromCache: false,
            stale: false,
            rateLimited: false,
          }),
    ]);

  // Exact total commits from Link header
  const totalCommits =
    parseLinkLastPage(commitsCountRes.headers.get('link')) ??
    (Array.isArray(commitsCountRes.data) ? commitsCountRes.data.length : 0);

  // Latest CI run & optional commit status fallback when repo uses external CI
  const rawRuns = Array.isArray(runsRes.data?.workflow_runs)
    ? runsRes.data!.workflow_runs!
    : [];
  const mappedRuns = rawRuns.map(mapBuildRun);
  let latestBuild = mappedRuns[0] || null;
  let commitCheckState: string | null = null;
  let commitCheckSource: string = latestBuild ? 'actions' : 'none';

  if (!latestBuild && rateLimit.remaining > 4) {
    const statusRes = await ghFetch<{
      state?: string;
      total_count?: number;
      statuses?: Array<Record<string, unknown>>;
    }>(`/repos/${owner}/${repo}/commits/${encodedBranch}/status`, {
      ttlMs: 120_000,
      bypassCache: refresh,
    });
    if (statusRes.ok && statusRes.data && (statusRes.data.total_count ?? 0) > 0) {
      const st = String(statusRes.data.state || '').toLowerCase();
      commitCheckState =
        st === 'success'
          ? 'passing'
          : st === 'failure' || st === 'error'
            ? 'failed'
            : st === 'pending'
              ? 'building'
              : 'none';
      commitCheckSource = 'status';
      const firstStatus = statusRes.data.statuses?.[0];
      latestBuild = {
        id: 0,
        runNumber: 0,
        name: typeof firstStatus?.context === 'string' ? firstStatus.context : 'External Check',
        displayTitle:
          typeof firstStatus?.description === 'string'
            ? firstStatus.description
            : 'Combined commit check',
        status: st === 'pending' ? 'in_progress' : 'completed',
        conclusion: st === 'success' ? 'success' : st === 'pending' ? null : 'failure',
        buildState: commitCheckState,
        event: 'status',
        branch: defaultBranch,
        sha: '',
        fullSha: '',
        createdAt: typeof firstStatus?.created_at === 'string' ? firstStatus.created_at : null,
        startedAt: typeof firstStatus?.created_at === 'string' ? firstStatus.created_at : null,
        updatedAt: typeof firstStatus?.updated_at === 'string' ? firstStatus.updated_at : null,
        durationSec: null,
        actorLogin: null,
        actorAvatar: null,
        url: isSafeHttpsUrl(firstStatus?.target_url),
      };
    }
  }

  // Recent 10-run pass rate
  const completedRuns = mappedRuns.filter(
    (r) => r.buildState === 'passing' || r.buildState === 'failed' || r.buildState === 'cancelled',
  );
  const passingCount = completedRuns.filter((r) => r.buildState === 'passing').length;
  const recentPassRate =
    completedRuns.length > 0 ? Math.round((passingCount / completedRuns.length) * 100) : null;

  // Branches count (when paginated, report guaranteed lower bound (lastPage - 1) * 100 with branchesCapped=true)
  const branchesList = Array.isArray(branchesRes.data) ? branchesRes.data : [];
  const branchLastPage = parseLinkLastPage(branchesRes.headers.get('link'));
  const branchCount = branchLastPage ? Math.max(branchesList.length, (branchLastPage - 1) * 100) : branchesList.length;
  const branchesCapped = Boolean(branchLastPage);

  // Pull Requests summary (up to latest 100 updated PRs)
  const pullsList = Array.isArray(pullsRes.data) ? pullsRes.data : [];
  let openPrs = 0;
  let mergedRecent = 0;
  let closedRecent = 0;
  for (const pr of pullsList) {
    if (pr.state === 'open') openPrs += 1;
    else if (pr.merged_at) mergedRecent += 1;
    else closedRecent += 1;
  }

  // Unique active worktrees = non-default branches + open PR head branches (deduped)
  const openPrBranches = new Set<string>();
  for (const pr of pullsList) {
    if (pr.state === 'open') {
      const head = (pr.head as Record<string, unknown> | undefined) || {};
      if (typeof head.ref === 'string') openPrBranches.add(head.ref);
    }
  }
  const branchNames = new Set<string>();
  for (const b of branchesList) {
    if (typeof b.name === 'string') branchNames.add(b.name);
  }
  for (const prRef of openPrBranches) branchNames.add(prRef);
  const activeWorktreeCount = Math.max(branchNames.size, branchCount);

  // 12-week commit sparkline (graceful if GitHub stats returns 202 computing)
  const activity = Array.isArray(activityRes.data) ? activityRes.data : [];
  const commitSparkline = activity.slice(-12).map((w) => ({
    week: w.week * 1000,
    commits: Number(w.total) || 0,
  }));
  const commitsLast12Weeks = commitSparkline.reduce((acc, w) => acc + w.commits, 0);

  // Latest commit snippet from count call
  const latestCommitItem = Array.isArray(commitsCountRes.data)
    ? commitsCountRes.data[0]
    : null;
  const latestCommitMeta = (latestCommitItem?.commit as Record<string, unknown> | undefined) || {};
  const latestCommitAuthor =
    (latestCommitMeta.author as Record<string, unknown> | undefined) || {};

  const ownerObj = (d.owner as Record<string, unknown>) || {};
  const releaseData = releaseRes.ok && releaseRes.data ? releaseRes.data : null;

  res.json({
    owner: String(ownerObj.login || req.params.owner),
    repo: String(d.name || req.params.repo),
    fullName: String(d.full_name || `${req.params.owner}/${req.params.repo}`),
    description: typeof d.description === 'string' ? d.description : null,
    avatarUrl: isSafeHttpsUrl(ownerObj.avatar_url),
    url: isSafeHttpsUrl(d.html_url),
    defaultBranch,
    language: typeof d.language === 'string' ? d.language : null,
    license:
      typeof (d.license as Record<string, unknown> | null)?.spdx_id === 'string'
        ? String((d.license as Record<string, unknown>).spdx_id)
        : null,
    stars: Number(d.stargazers_count) || 0,
    forks: Number(d.forks_count) || 0,
    openIssues: Number(d.open_issues_count) || 0,
    watchers: Number(d.subscribers_count ?? d.watchers_count) || 0,
    pushedAt: typeof d.pushed_at === 'string' ? d.pushed_at : null,
    updatedAt: typeof d.updated_at === 'string' ? d.updated_at : null,
    createdAt: typeof d.created_at === 'string' ? d.created_at : null,
    archived: Boolean(d.archived),
    totalCommits,
    commitsLast12Weeks: activity.length > 0 ? commitsLast12Weeks : null,
    latestCommit: latestCommitItem
      ? {
          sha: String(latestCommitItem.sha || '').slice(0, 7),
          message: String(latestCommitMeta.message || '').split('\n')[0],
          author: String(latestCommitAuthor.name || 'Unknown'),
          date: typeof latestCommitAuthor.date === 'string' ? latestCommitAuthor.date : null,
        }
      : null,
    latestBuild,
    buildSource: commitCheckSource,
    buildState: latestBuild ? latestBuild.buildState : 'none',
    totalWorkflowRuns: Number(runsRes.data?.total_count) || mappedRuns.length,
    recentPassRate,
    prSummary: {
      open: openPrs,
      mergedRecent,
      closedRecent,
      sampleSize: pullsList.length,
      hasMore: Boolean(parseLinkLastPage(pullsRes.headers.get('link'))),
    },
    branchCount,
    branchesCapped,
    openPrCount: openPrs,
    activeWorktreeCount,
    latestRelease: releaseData
      ? {
          tagName: String(releaseData.tag_name || ''),
          name: String(releaseData.name || releaseData.tag_name || ''),
          publishedAt:
            typeof releaseData.published_at === 'string' ? releaseData.published_at : null,
          url: isSafeHttpsUrl(releaseData.html_url),
        }
      : null,
    commitSparkline,
    sparklineReady: activity.length > 0,
    fetchedAt: Date.now(),
    cached:
      repoRes.fromCache && runsRes.fromCache && pullsRes.fromCache && branchesRes.fromCache,
    stale: repoRes.stale || runsRes.stale || pullsRes.stale,
    rateLimit: { ...rateLimit },
  });
});

// Drill-down: Branches list (lightweight for pre-populating Commits dropdown)
api.get('/repos/:owner/:repo/branches', validateRepoParams, async (req, res) => {
  const owner = encodeURIComponent(String(req.params.owner));
  const repo = encodeURIComponent(String(req.params.repo));
  const refresh = req.query.refresh === 'true';
  const defaultBranch = String(req.query.branch || 'main');

  const branchesRes = await ghFetch<Array<Record<string, unknown>>>(
    `/repos/${owner}/${repo}/branches?per_page=100`,
    { ttlMs: 180_000, bypassCache: refresh, captureLink: true },
  );

  if (!branchesRes.ok || !Array.isArray(branchesRes.data)) {
    res.status(branchesRes.status || 502).json({
      error: branchesRes.error || 'Failed to load branches.',
      rateLimit: { ...rateLimit },
    });
    return;
  }

  const branches = branchesRes.data
    .map((b) => String(b.name || ''))
    .filter(Boolean);
  const capped = Boolean(parseLinkLastPage(branchesRes.headers.get('link')));

  res.json({
    defaultBranch,
    branches,
    capped,
    rateLimit: { ...rateLimit },
  });
});

// Drill-down: Workflow run jobs & steps
api.get('/repos/:owner/:repo/builds/:runId/jobs', validateRepoParams, async (req, res) => {
  const owner = encodeURIComponent(String(req.params.owner));
  const repo = encodeURIComponent(String(req.params.repo));
  const runId = Number(req.params.runId);
  if (!Number.isInteger(runId) || runId <= 0) {
    res.status(400).json({ error: 'Invalid workflow run ID.' });
    return;
  }
  const refresh = req.query.refresh === 'true';

  const jobsRes = await ghFetch<{ jobs?: Array<Record<string, unknown>> }>(
    `/repos/${owner}/${repo}/actions/runs/${runId}/jobs?per_page=30`,
    { ttlMs: 120_000, bypassCache: refresh },
  );

  if (!jobsRes.ok || !jobsRes.data) {
    res.status(jobsRes.status || 502).json({
      error: jobsRes.error || 'Could not load workflow run jobs.',
      rateLimit: { ...rateLimit },
    });
    return;
  }

  const jobs = (Array.isArray(jobsRes.data.jobs) ? jobsRes.data.jobs : []).map((job) => {
    const startedAt = typeof job.started_at === 'string' ? job.started_at : null;
    const completedAt = typeof job.completed_at === 'string' ? job.completed_at : null;
    let durationSec: number | null = null;
    if (startedAt && completedAt) {
      const s = Date.parse(startedAt);
      const e = Date.parse(completedAt);
      if (!Number.isNaN(s) && !Number.isNaN(e) && e >= s) {
        durationSec = Math.round((e - s) / 1000);
      }
    }
    const rawSteps = Array.isArray(job.steps) ? (job.steps as Array<Record<string, unknown>>) : [];
    const steps = rawSteps.map((st) => ({
      number: Number(st.number) || 0,
      name: String(st.name || 'Step'),
      status: String(st.status || 'unknown'),
      conclusion: typeof st.conclusion === 'string' ? st.conclusion : null,
    }));
    return {
      id: Number(job.id) || 0,
      name: String(job.name || 'Job'),
      status: String(job.status || 'unknown'),
      conclusion: typeof job.conclusion === 'string' ? job.conclusion : null,
      buildState: getBuildStateFromRun(job),
      durationSec,
      url: isSafeHttpsUrl(job.html_url),
      steps,
    };
  });

  res.json({
    runId,
    jobs,
    rateLimit: { ...rateLimit },
  });
});

// Drill-down: PR review state & diff stats
api.get('/repos/:owner/:repo/pulls/:number/details', validateRepoParams, async (req, res) => {
  const owner = encodeURIComponent(String(req.params.owner));
  const repo = encodeURIComponent(String(req.params.repo));
  const prNumber = Number(req.params.number);
  if (!Number.isInteger(prNumber) || prNumber <= 0) {
    res.status(400).json({ error: 'Invalid pull request number.' });
    return;
  }
  const refresh = req.query.refresh === 'true';

  const [prRes, reviewsRes] = await Promise.all([
    ghFetch<Record<string, unknown>>(`/repos/${owner}/${repo}/pulls/${prNumber}`, {
      ttlMs: 180_000,
      bypassCache: refresh,
    }),
    ghFetch<Array<Record<string, unknown>>>(`/repos/${owner}/${repo}/pulls/${prNumber}/reviews?per_page=30`, {
      ttlMs: 180_000,
      bypassCache: refresh,
    }),
  ]);

  if (!prRes.ok || !prRes.data) {
    res.status(prRes.status || 502).json({
      error: prRes.error || 'Could not load pull request details.',
      rateLimit: { ...rateLimit },
    });
    return;
  }

  const pr = prRes.data;
  const reviews = Array.isArray(reviewsRes.data) ? reviewsRes.data : [];
  const latestByReviewer = new Map<string, string>();
  for (const rev of reviews) {
    const userObj = (rev.user as Record<string, unknown> | undefined) || {};
    const login = typeof userObj.login === 'string' ? userObj.login : null;
    const state = String(rev.state || '').toUpperCase();
    if (!login || state === 'COMMENTED' || state === 'DISMISSED') continue;
    latestByReviewer.set(login, state);
  }
  const states = Array.from(latestByReviewer.values());
  const requestedReviewers = Array.isArray(pr.requested_reviewers)
    ? (pr.requested_reviewers as Array<Record<string, unknown>>)
        .map((u) => (typeof u.login === 'string' ? u.login : ''))
        .filter(Boolean)
    : [];

  let reviewState: 'approved' | 'changes_requested' | 'pending' | 'none' = 'none';
  if (states.includes('CHANGES_REQUESTED')) reviewState = 'changes_requested';
  else if (states.includes('APPROVED')) reviewState = 'approved';
  else if (requestedReviewers.length > 0 || states.includes('PENDING')) reviewState = 'pending';

  const reviewers = Array.from(new Set([...latestByReviewer.keys(), ...requestedReviewers]));

  res.json({
    number: prNumber,
    additions: Number(pr.additions) || 0,
    deletions: Number(pr.deletions) || 0,
    changedFiles: Number(pr.changed_files) || 0,
    comments: (Number(pr.comments) || 0) + (Number(pr.review_comments) || 0),
    reviewState,
    reviewers,
    rateLimit: { ...rateLimit },
  });
});

// Drill-down: Builds, Deployments & Releases
api.get('/repos/:owner/:repo/builds', validateRepoParams, async (req, res) => {
  const owner = encodeURIComponent(String(req.params.owner));
  const repo = encodeURIComponent(String(req.params.repo));
  const refresh = req.query.refresh === 'true';
  const defaultBranch = String(req.query.branch || 'main');
  const encodedBranch = isValidBranch(defaultBranch)
    ? encodeURIComponent(defaultBranch)
    : 'main';
  const runBranchParam = typeof req.query.runBranch === 'string' ? req.query.runBranch.trim() : '';
  const runBranchQuery =
    runBranchParam && isValidBranch(runBranchParam)
      ? `&branch=${encodeURIComponent(runBranchParam)}`
      : '';

  const [runsRes, deploymentsRes, releasesRes, statusRes] = await Promise.all([
    ghFetch<{ workflow_runs?: Array<Record<string, unknown>>; total_count?: number }>(
      `/repos/${owner}/${repo}/actions/runs?per_page=30${runBranchQuery}`,
      { ttlMs: 90_000, bypassCache: refresh },
    ),
    ghFetch<Array<Record<string, unknown>>>(
      `/repos/${owner}/${repo}/deployments?per_page=10`,
      { ttlMs: 180_000, bypassCache: refresh },
    ),
    ghFetch<Array<Record<string, unknown>>>(
      `/repos/${owner}/${repo}/releases?per_page=8`,
      { ttlMs: 300_000, bypassCache: refresh },
    ),
    ghFetch<{ state?: string; total_count?: number; statuses?: Array<Record<string, unknown>> }>(
      `/repos/${owner}/${repo}/commits/${encodedBranch}/status`,
      { ttlMs: 90_000, bypassCache: refresh },
    ),
  ]);

  if (runsRes.rateLimited && !runsRes.data) {
    res.status(429).json({ error: runsRes.error, rateLimit: { ...rateLimit } });
    return;
  }

  const runs = (Array.isArray(runsRes.data?.workflow_runs) ? runsRes.data!.workflow_runs! : []).map(
    mapBuildRun,
  );
  const completed = runs.filter(
    (r) => r.buildState === 'passing' || r.buildState === 'failed' || r.buildState === 'cancelled',
  );
  const passing = completed.filter((r) => r.buildState === 'passing').length;
  const failed = completed.filter((r) => r.buildState === 'failed').length;
  const inProgress = runs.filter((r) => r.buildState === 'building').length;
  const durations = runs
    .map((r) => r.durationSec)
    .filter((d): d is number => typeof d === 'number' && d > 0)
    .sort((a, b) => a - b);
  const medianDurationSec =
    durations.length > 0 ? durations[Math.floor(durations.length / 2)] : null;

  // Group workflow breakdown
  const wfMap = new Map<string, { name: string; total: number; passing: number; failed: number }>();
  for (const r of runs) {
    const cur = wfMap.get(r.name) || { name: r.name, total: 0, passing: 0, failed: 0 };
    cur.total += 1;
    if (r.buildState === 'passing') cur.passing += 1;
    if (r.buildState === 'failed') cur.failed += 1;
    wfMap.set(r.name, cur);
  }

  const deployments = (Array.isArray(deploymentsRes.data) ? deploymentsRes.data : []).map((dep) => {
    const creator = (dep.creator as Record<string, unknown> | undefined) || {};
    return {
      id: Number(dep.id) || 0,
      environment: String(dep.environment || 'production'),
      ref: String(dep.ref || ''),
      sha: String(dep.sha || '').slice(0, 7),
      description: typeof dep.description === 'string' ? dep.description : null,
      createdAt: typeof dep.created_at === 'string' ? dep.created_at : null,
      creatorLogin: typeof creator.login === 'string' ? creator.login : null,
    };
  });

  const releases = (Array.isArray(releasesRes.data) ? releasesRes.data : []).map((rel) => ({
    id: Number(rel.id) || 0,
    tagName: String(rel.tag_name || ''),
    name: String(rel.name || rel.tag_name || ''),
    body: typeof rel.body === 'string' ? rel.body.slice(0, 12_000) : null,
    prerelease: Boolean(rel.prerelease),
    draft: Boolean(rel.draft),
    publishedAt: typeof rel.published_at === 'string' ? rel.published_at : null,
    url: isSafeHttpsUrl(rel.html_url),
  }));

  const checkStatuses = (
    Array.isArray(statusRes.data?.statuses) ? statusRes.data!.statuses! : []
  ).map((s) => ({
    context: String(s.context || 'check'),
    state: String(s.state || 'unknown'),
    description: typeof s.description === 'string' ? s.description : null,
    updatedAt: typeof s.updated_at === 'string' ? s.updated_at : null,
    url: isSafeHttpsUrl(s.target_url),
  }));

  res.json({
    totalRuns: Number(runsRes.data?.total_count) || runs.length,
    runs,
    summary: {
      passing,
      failed,
      inProgress,
      sampleSize: runs.length,
      passRate: completed.length > 0 ? Math.round((passing / completed.length) * 100) : null,
      medianDurationSec,
    },
    workflows: Array.from(wfMap.values()).sort((a, b) => b.total - a.total),
    deployments,
    releases,
    commitStatus: {
      state: String(statusRes.data?.state || 'none'),
      totalCount: Number(statusRes.data?.total_count) || checkStatuses.length,
      statuses: checkStatuses,
    },
    rateLimit: { ...rateLimit },
  });
});

// Drill-down: Active Worktrees (Branches + Open PRs + Ahead/Behind Compare)
api.get('/repos/:owner/:repo/worktrees', validateRepoParams, async (req, res) => {
  const owner = encodeURIComponent(String(req.params.owner));
  const repo = encodeURIComponent(String(req.params.repo));
  const refresh = req.query.refresh === 'true';
  const defaultBranch = String(req.query.branch || 'main');

  const [branchesRes, openPullsRes] = await Promise.all([
    ghFetch<Array<Record<string, unknown>>>(
      `/repos/${owner}/${repo}/branches?per_page=100`,
      { ttlMs: 180_000, bypassCache: refresh, captureLink: true },
    ),
    ghFetch<Array<Record<string, unknown>>>(
      `/repos/${owner}/${repo}/pulls?state=open&sort=updated&direction=desc&per_page=60`,
      { ttlMs: 120_000, bypassCache: refresh },
    ),
  ]);

  if (!branchesRes.ok && !openPullsRes.ok) {
    res.status(branchesRes.status || 502).json({
      error: branchesRes.error || 'Failed to load branches and pull requests.',
      rateLimit: { ...rateLimit },
    });
    return;
  }

  const branches = Array.isArray(branchesRes.data) ? branchesRes.data : [];
  const openPulls = Array.isArray(openPullsRes.data) ? openPullsRes.data : [];

  const prByHeadRef = new Map<string, Record<string, unknown>>();
  for (const pr of openPulls) {
    const head = (pr.head as Record<string, unknown> | undefined) || {};
    if (typeof head.ref === 'string') {
      prByHeadRef.set(head.ref, pr);
    }
  }

  type WorktreeRow = {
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
  };

  const rows: WorktreeRow[] = [];
  const seen = new Set<string>();

  for (const b of branches) {
    const name = String(b.name || '');
    if (!name) continue;
    seen.add(name);
    const commitObj = (b.commit as Record<string, unknown> | undefined) || {};
    const sha = String(commitObj.sha || '');
    const pr = prByHeadRef.get(name) || null;
    const isDefault = name === defaultBranch;
    const userObj = (pr?.user as Record<string, unknown> | undefined) || {};
    const baseObj = (pr?.base as Record<string, unknown> | undefined) || {};

    rows.push({
      id: `branch:${name}`,
      name,
      isDefault,
      protected: Boolean(b.protected),
      kind: isDefault ? 'default' : pr ? 'branch-with-pr' : 'branch',
      sha: sha.slice(0, 7),
      aheadBy: isDefault ? 0 : null,
      behindBy: isDefault ? 0 : null,
      compareStatus: isDefault ? 'identical' : null,
      linkedPr: pr
        ? {
            number: Number(pr.number) || 0,
            title: String(pr.title || ''),
            draft: Boolean(pr.draft),
            authorLogin: typeof userObj.login === 'string' ? userObj.login : null,
            authorAvatar: isSafeHttpsUrl(userObj.avatar_url),
            baseRef: String(baseObj.ref || defaultBranch),
            updatedAt: typeof pr.updated_at === 'string' ? pr.updated_at : null,
            url: isSafeHttpsUrl(pr.html_url),
          }
        : null,
      commitUrl: `https://github.com/${String(req.params.owner)}/${String(req.params.repo)}/tree/${encodeURIComponent(name)}`,
    });
  }

  // Also include open fork PRs whose head ref is not an origin branch
  for (const pr of openPulls) {
    const head = (pr.head as Record<string, unknown> | undefined) || {};
    const headLabel = typeof head.label === 'string' ? head.label : String(head.ref || '');
    const headRef = String(head.ref || '');
    if (!headRef || seen.has(headRef)) continue;
    const userObj = (pr.user as Record<string, unknown> | undefined) || {};
    const baseObj = (pr.base as Record<string, unknown> | undefined) || {};
    rows.push({
      id: `pr:${String(pr.number)}`,
      name: headLabel || `pr-${String(pr.number)}`,
      isDefault: false,
      protected: false,
      kind: 'fork-pr',
      sha: String(head.sha || '').slice(0, 7),
      aheadBy: null,
      behindBy: null,
      compareStatus: null,
      linkedPr: {
        number: Number(pr.number) || 0,
        title: String(pr.title || ''),
        draft: Boolean(pr.draft),
        authorLogin: typeof userObj.login === 'string' ? userObj.login : null,
        authorAvatar: isSafeHttpsUrl(userObj.avatar_url),
        baseRef: String(baseObj.ref || defaultBranch),
        updatedAt: typeof pr.updated_at === 'string' ? pr.updated_at : null,
        url: isSafeHttpsUrl(pr.html_url),
      },
      commitUrl: isSafeHttpsUrl(pr.html_url),
    });
  }

  // Sort: default branch first, then branches with PRs, then local branches, then fork PRs
  const order: Record<WorktreeRow['kind'], number> = {
    default: 0,
    'branch-with-pr': 1,
    branch: 2,
    'fork-pr': 3,
  };
  rows.sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name));

  // Fetch ahead/behind comparison for up to 6 non-default origin branches if quota allows
  if (rateLimit.remaining > 10 && isValidBranch(defaultBranch)) {
    const compareTargets = rows
      .filter((r) => !r.isDefault && r.kind !== 'fork-pr' && isValidBranch(r.name))
      .slice(0, 6);

    await Promise.all(
      compareTargets.map(async (target) => {
        const cmpRes = await ghFetch<{
          ahead_by?: number;
          behind_by?: number;
          status?: string;
        }>(
          `/repos/${owner}/${repo}/compare/${encodeURIComponent(defaultBranch)}...${encodeURIComponent(target.name)}`,
          { ttlMs: 180_000, bypassCache: refresh },
        );
        if (cmpRes.ok && cmpRes.data) {
          target.aheadBy = Number(cmpRes.data.ahead_by) || 0;
          target.behindBy = Number(cmpRes.data.behind_by) || 0;
          target.compareStatus = String(cmpRes.data.status || '');
        }
      }),
    );
  }

  const branchLastPage = parseLinkLastPage(branchesRes.headers.get('link'));
  res.json({
    defaultBranch,
    totalBranches: branchLastPage ? Math.max(branches.length, (branchLastPage - 1) * 100) : branches.length,
    branchesCapped: Boolean(branchLastPage),
    openPrCount: openPulls.length,
    activeWorktrees: rows.length,
    protectedCount: rows.filter((r) => r.protected).length,
    draftPrCount: rows.filter((r) => r.linkedPr?.draft).length,
    worktrees: rows,
    rateLimit: { ...rateLimit },
  });
});

// Drill-down: Merges & Pull Requests
api.get('/repos/:owner/:repo/merges', validateRepoParams, async (req, res) => {
  const owner = encodeURIComponent(String(req.params.owner));
  const repo = encodeURIComponent(String(req.params.repo));
  const refresh = req.query.refresh === 'true';

  const pullsRes = await ghFetch<Array<Record<string, unknown>>>(
    `/repos/${owner}/${repo}/pulls?state=all&sort=updated&direction=desc&per_page=100`,
    { ttlMs: 120_000, bypassCache: refresh },
  );

  if (!pullsRes.ok || !Array.isArray(pullsRes.data)) {
    res.status(pullsRes.status || 502).json({
      error: pullsRes.error || 'Could not load pull requests.',
      rateLimit: { ...rateLimit },
    });
    return;
  }

  const pulls = pullsRes.data.map((pr) => {
    const userObj = (pr.user as Record<string, unknown> | undefined) || {};
    const headObj = (pr.head as Record<string, unknown> | undefined) || {};
    const baseObj = (pr.base as Record<string, unknown> | undefined) || {};
    const createdAt = typeof pr.created_at === 'string' ? pr.created_at : null;
    const mergedAt = typeof pr.merged_at === 'string' ? pr.merged_at : null;
    const closedAt = typeof pr.closed_at === 'string' ? pr.closed_at : null;
    let timeToMergeHours: number | null = null;
    if (createdAt && mergedAt) {
      const c = Date.parse(createdAt);
      const m = Date.parse(mergedAt);
      if (!Number.isNaN(c) && !Number.isNaN(m) && m >= c) {
        timeToMergeHours = Math.round(((m - c) / 3_600_000) * 10) / 10;
      }
    }
    const prState =
      pr.state === 'open' ? 'open' : mergedAt ? 'merged' : 'closed';

    return {
      id: Number(pr.id) || 0,
      number: Number(pr.number) || 0,
      title: String(pr.title || ''),
      state: prState,
      draft: Boolean(pr.draft),
      authorLogin: typeof userObj.login === 'string' ? userObj.login : null,
      authorAvatar: isSafeHttpsUrl(userObj.avatar_url),
      headRef: String(headObj.ref || ''),
      baseRef: String(baseObj.ref || ''),
      createdAt,
      updatedAt: typeof pr.updated_at === 'string' ? pr.updated_at : null,
      mergedAt,
      closedAt,
      timeToMergeHours,
      labels: Array.isArray(pr.labels)
        ? pr.labels.slice(0, 3).map((l: Record<string, unknown>) => String(l.name || ''))
        : [],
      url: isSafeHttpsUrl(pr.html_url),
    };
  });

  const merged = pulls.filter((p) => p.state === 'merged');
  const open = pulls.filter((p) => p.state === 'open');
  const closed = pulls.filter((p) => p.state === 'closed');

  const mergeTimes = merged
    .map((p) => p.timeToMergeHours)
    .filter((t): t is number => typeof t === 'number' && t >= 0)
    .sort((a, b) => a - b);
  const avgTimeToMergeHours =
    mergeTimes.length > 0
      ? Math.round((mergeTimes.reduce((s, v) => s + v, 0) / mergeTimes.length) * 10) / 10
      : null;
  const medianTimeToMergeHours =
    mergeTimes.length > 0 ? mergeTimes[Math.floor(mergeTimes.length / 2)] : null;

  // Build weekly merge velocity buckets (last 10 weeks)
  const now = Date.now();
  const weekMs = 7 * 24 * 3_600_000;
  const buckets = new Array(10).fill(0).map((_, i) => {
    const start = now - (10 - i) * weekMs;
    const labelDate = new Date(start + weekMs / 2);
    return {
      label: labelDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      weekStart: start,
      weekEnd: start + weekMs,
      merged: 0,
      opened: 0,
    };
  });
  for (const p of pulls) {
    if (p.mergedAt) {
      const m = Date.parse(p.mergedAt);
      const b = buckets.find((x) => m >= x.weekStart && m < x.weekEnd);
      if (b) b.merged += 1;
    }
    if (p.createdAt) {
      const c = Date.parse(p.createdAt);
      const b = buckets.find((x) => c >= x.weekStart && c < x.weekEnd);
      if (b) b.opened += 1;
    }
  }

  // Try exact total merged count via search API if rate-limit headroom is healthy
  let totalMergedExact: number | null = null;
  if (rateLimit.remaining > 15) {
    const q = encodeURIComponent(`repo:${String(req.params.owner)}/${String(req.params.repo)} type:pr is:merged`);
    const searchRes = await ghFetch<{ total_count?: number }>(
      `/search/issues?q=${q}&per_page=1`,
      { ttlMs: 300_000, bypassCache: refresh },
    );
    if (searchRes.ok && typeof searchRes.data?.total_count === 'number') {
      totalMergedExact = searchRes.data.total_count;
    }
  }

  res.json({
    summary: {
      mergedRecent: merged.length,
      open: open.length,
      closedRecent: closed.length,
      sampleSize: pulls.length,
      totalMergedExact,
      avgTimeToMergeHours,
      medianTimeToMergeHours,
      mergeRatePercent:
        merged.length + closed.length > 0
          ? Math.round((merged.length / (merged.length + closed.length)) * 100)
          : null,
    },
    velocity: buckets.map(({ label, merged: m, opened: o }) => ({
      label,
      merged: m,
      opened: o,
    })),
    pulls,
    rateLimit: { ...rateLimit },
  });
});

// Drill-down: Commits (filterable by branch & paginated)
api.get('/repos/:owner/:repo/commits', validateRepoParams, async (req, res) => {
  const owner = encodeURIComponent(String(req.params.owner));
  const repo = encodeURIComponent(String(req.params.repo));
  const refresh = req.query.refresh === 'true';
  const branchParam = typeof req.query.branch === 'string' ? req.query.branch : '';
  const page = Math.max(1, Math.min(20, Number(req.query.page) || 1));

  if (branchParam && !isValidBranch(branchParam)) {
    res.status(400).json({ error: 'Invalid branch name.' });
    return;
  }

  const shaQuery = branchParam ? `&sha=${encodeURIComponent(branchParam)}` : '';
  const [commitsRes, countRes] = await Promise.all([
    ghFetch<Array<Record<string, unknown>>>(
      `/repos/${owner}/${repo}/commits?per_page=30&page=${page}${shaQuery}`,
      { ttlMs: 120_000, bypassCache: refresh },
    ),
    ghFetch<Array<Record<string, unknown>>>(
      `/repos/${owner}/${repo}/commits?per_page=1${shaQuery}`,
      { ttlMs: 240_000, bypassCache: refresh, captureLink: true },
    ),
  ]);

  if (!commitsRes.ok || !Array.isArray(commitsRes.data)) {
    res.status(commitsRes.status || 502).json({
      error: commitsRes.error || 'Could not load commits.',
      rateLimit: { ...rateLimit },
    });
    return;
  }

  const totalCommits =
    parseLinkLastPage(countRes.headers.get('link')) ??
    (Array.isArray(countRes.data) ? countRes.data.length : commitsRes.data.length);

  const commits = commitsRes.data.map((c) => {
    const commitObj = (c.commit as Record<string, unknown> | undefined) || {};
    const authorMeta = (commitObj.author as Record<string, unknown> | undefined) || {};
    const ghAuthor = (c.author as Record<string, unknown> | undefined) || {};
    const verification = (commitObj.verification as Record<string, unknown> | undefined) || {};
    const fullMsg = String(commitObj.message || '');
    const [headline, ...rest] = fullMsg.split('\n');
    const body = rest.join('\n').trim();
    return {
      sha: String(c.sha || '').slice(0, 7),
      fullSha: String(c.sha || ''),
      message: headline || 'Commit',
      body: body || null,
      authorName: String(authorMeta.name || ghAuthor.login || 'Unknown'),
      authorLogin: typeof ghAuthor.login === 'string' ? ghAuthor.login : null,
      authorAvatar: isSafeHttpsUrl(ghAuthor.avatar_url),
      date: typeof authorMeta.date === 'string' ? authorMeta.date : null,
      verified: Boolean(verification.verified),
      url: isSafeHttpsUrl(c.html_url),
      parentsCount: Array.isArray(c.parents) ? c.parents.length : 1,
    };
  });

  res.json({
    branch: branchParam || null,
    page,
    totalCommits,
    hasNextPage: commits.length === 30 && page < 20,
    commits,
    rateLimit: { ...rateLimit },
  });
});

// Drill-down: Contributors, Languages & 52-week Commit Activity
api.get('/repos/:owner/:repo/insights', validateRepoParams, async (req, res) => {
  const owner = encodeURIComponent(String(req.params.owner));
  const repo = encodeURIComponent(String(req.params.repo));
  const refresh = req.query.refresh === 'true';

  const [activityRes, contributorsRes, languagesRes] = await Promise.all([
    ghFetch<Array<{ total: number; week: number; days: number[] }>>(
      `/repos/${owner}/${repo}/stats/commit_activity`,
      { ttlMs: 600_000, bypassCache: refresh },
    ),
    ghFetch<Array<Record<string, unknown>>>(
      `/repos/${owner}/${repo}/contributors?per_page=12`,
      { ttlMs: 600_000, bypassCache: refresh },
    ),
    ghFetch<Record<string, number>>(
      `/repos/${owner}/${repo}/languages`,
      { ttlMs: 600_000, bypassCache: refresh },
    ),
  ]);

  const recentActivityWeeks = Array.isArray(activityRes.data)
    ? activityRes.data.slice(-26)
    : [];

  const activity = recentActivityWeeks.map((w) => ({
    week: w.week * 1000,
    label: new Date(w.week * 1000).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    }),
    commits: Number(w.total) || 0,
  }));

  const heatmap: Array<{ date: string; count: number }> = [];
  for (const w of recentActivityWeeks) {
    const days = Array.isArray(w.days) ? w.days : [];
    for (let i = 0; i < days.length && i < 7; i += 1) {
      const dayMs = (w.week + i * 86_400) * 1000;
      const dateStr = new Date(dayMs).toISOString().slice(0, 10);
      heatmap.push({ date: dateStr, count: Number(days[i]) || 0 });
    }
  }

  const contributors = Array.isArray(contributorsRes.data)
    ? contributorsRes.data.map((u) => ({
        login: String(u.login || 'contributor'),
        avatarUrl: isSafeHttpsUrl(u.avatar_url),
        contributions: Number(u.contributions) || 0,
        url: isSafeHttpsUrl(u.html_url),
      }))
    : [];

  const rawLangs = languagesRes.data && typeof languagesRes.data === 'object'
    ? languagesRes.data
    : {};
  const totalBytes = Object.values(rawLangs).reduce(
    (sum, n) => sum + (typeof n === 'number' ? n : 0),
    0,
  );
  const languages = Object.entries(rawLangs)
    .map(([name, bytes]) => ({
      name,
      bytes: Number(bytes) || 0,
      percent: totalBytes > 0 ? Math.round(((Number(bytes) || 0) / totalBytes) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 8);

  res.json({
    activityReady: activity.length > 0,
    activity,
    heatmap,
    contributors,
    languages,
    rateLimit: { ...rateLimit },
  });
});

app.use('/api/github', api);

// Serve Vite in dev or static build in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'API route not found' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Branchline server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
