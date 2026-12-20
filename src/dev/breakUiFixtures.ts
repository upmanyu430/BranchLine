import type { RateLimitInfo, RepoOverview, SparklinePoint, WatchedRepo } from '../types/github';

export type BreakUiMode = 'demo' | 'worst' | 'empty' | 'one' | 'huge';

export interface BreakUiDataset {
  watchlist: WatchedRepo[];
  overviews: Record<string, RepoOverview>;
  errorMap: Record<string, string>;
  rateLimit: RateLimitInfo;
}

const DEFAULT_RL: RateLimitInfo = {
  limit: 5000,
  remaining: 4820,
  resetAt: Date.now() + 42 * 60 * 1000,
  updatedAt: Date.now(),
};

function makeSparkline(values: number[]): SparklinePoint[] {
  const now = Date.now();
  return values.map((commits, i) => ({
    week: now - (values.length - 1 - i) * 7 * 86400_000,
    commits,
  }));
}

function makeOverview(
  owner: string,
  repo: string,
  overrides: Partial<RepoOverview> = {},
): RepoOverview {
  const fullName = `${owner}/${repo}`;
  return {
    owner,
    repo,
    fullName,
    description: 'Repository description',
    avatarUrl: null,
    url: `https://example.com/${owner}/${repo}`,
    defaultBranch: 'main',
    language: 'TypeScript',
    license: 'MIT',
    stars: 1240,
    forks: 184,
    openIssues: 23,
    watchers: 95,
    pushedAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
    updatedAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
    createdAt: new Date(Date.now() - 400 * 86400_000).toISOString(),
    archived: false,
    totalCommits: 1284,
    commitsLast12Weeks: 142,
    latestCommit: {
      sha: '9f8e7d6',
      message: 'fix: handle edge case in parser',
      author: 'Aleksandra Wiśniewska-Kowalczyk',
      date: new Date(Date.now() - 3 * 3600_000).toISOString(),
    },
    latestBuild: {
      id: 1,
      runNumber: 412,
      name: 'CI',
      displayTitle: 'Build & test',
      status: 'completed',
      conclusion: 'success',
      buildState: 'passing',
      event: 'push',
      branch: 'main',
      sha: '9f8e7d6',
      fullSha: '9f8e7d6c5b4a4c3d8e2f1a0b9c8d7e6f9f8e7d6c',
      createdAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
      startedAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
      updatedAt: new Date(Date.now() - 1 * 3600_000).toISOString(),
      durationSec: 185,
      actorLogin: 'awisniewska',
      actorAvatar: null,
      url: `https://example.com/${owner}/${repo}/actions/runs/1`,
    },
    buildSource: 'actions',
    buildState: 'passing',
    totalWorkflowRuns: 412,
    recentPassRate: 92,
    prSummary: {
      open: 12,
      mergedRecent: 34,
      closedRecent: 5,
      sampleSize: 100,
      hasMore: true,
    },
    branchCount: 18,
    branchesCapped: false,
    openPrCount: 12,
    activeWorktreeCount: 24,
    latestRelease: {
      tagName: 'v2.4.1',
      name: 'Release v2.4.1',
      publishedAt: new Date(Date.now() - 5 * 86400_000).toISOString(),
      url: `https://example.com/${owner}/${repo}/releases/tag/v2.4.1`,
    },
    commitSparkline: makeSparkline([12, 18, 9, 24, 30, 15, 19, 22, 11, 28, 35, 21]),
    sparklineReady: true,
    fetchedAt: Date.now(),
    cached: true,
    stale: false,
    rateLimit: DEFAULT_RL,
    ...overrides,
  };
}

export function buildBreakUiDataset(mode: BreakUiMode): BreakUiDataset {
  if (mode === 'empty') {
    return { watchlist: [], overviews: {}, errorMap: {}, rateLimit: DEFAULT_RL };
  }

  if (mode === 'one') {
    const w: WatchedRepo = {
      owner: 'jo',
      repo: 'solo',
      fullName: 'jo/solo',
      addedAt: 1,
      pinned: true,
      order: 0,
    };
    return {
      watchlist: [w],
      overviews: {
        'jo/solo': makeOverview('jo', 'solo', {
          totalCommits: 1,
          commitsLast12Weeks: 1,
          stars: 1,
          forks: 1,
          openIssues: 1,
          totalWorkflowRuns: 1,
          recentPassRate: 100,
          openPrCount: 1,
          branchCount: 1,
          activeWorktreeCount: 1,
          prSummary: { open: 1, mergedRecent: 1, closedRecent: 1, sampleSize: 1, hasMore: false },
          latestBuild: {
            id: 10,
            runNumber: 1,
            name: 'CI',
            displayTitle: 'Initial run',
            status: 'completed',
            conclusion: 'success',
            buildState: 'passing',
            event: 'push',
            branch: 'main',
            sha: 'abc1234',
            fullSha: 'abc1234567890abcdef1234567890abcdef12345',
            createdAt: new Date(Date.now() - 60_000).toISOString(),
            startedAt: new Date(Date.now() - 60_000).toISOString(),
            updatedAt: new Date(Date.now() - 50_000).toISOString(),
            durationSec: 12,
            actorLogin: 'jo',
            actorAvatar: null,
            url: 'https://example.com/jo/solo/runs/1',
          },
          commitSparkline: makeSparkline([1]),
        }),
      },
      errorMap: {},
      rateLimit: { ...DEFAULT_RL, remaining: 1, limit: 60 },
    };
  }

  if (mode === 'huge') {
    const watchlist: WatchedRepo[] = [];
    const overviews: Record<string, RepoOverview> = {};
    for (let i = 0; i < 1000; i += 1) {
      const owner = `org-${Math.floor(i / 25)}`;
      const repo = `service-${String(i + 1).padStart(4, '0')}`;
      const fullName = `${owner}/${repo}`;
      watchlist.push({ owner, repo, fullName, addedAt: i, order: i, group: `team-${i % 6}` });
      overviews[fullName.toLowerCase()] = makeOverview(owner, repo, {
        buildState: i % 17 === 0 ? 'failed' : i % 11 === 0 ? 'building' : 'passing',
        totalCommits: (i + 1) * 137,
        openPrCount: i % 20,
        activeWorktreeCount: (i % 15) + 1,
        pushedAt: new Date(Date.now() - i * 3600_000).toISOString(),
        commitSparkline: makeSparkline([i % 5, (i + 2) % 9, (i + 4) % 7, (i + 1) % 12, i % 6, (i + 3) % 8]),
      });
    }
    return { watchlist, overviews, errorMap: {}, rateLimit: DEFAULT_RL };
  }

  if (mode === 'worst') {
    const watchlist: WatchedRepo[] = [
      {
        owner: 'northwind-industries-holdings',
        repo: 'extremely-long-monorepo-platform-infrastructure-services',
        fullName:
          'northwind-industries-holdings/extremely-long-monorepo-platform-infrastructure-services',
        addedAt: 1,
        pinned: true,
        group: 'Benachrichtigungseinstellungen',
        order: 0,
      },
      {
        owner: 'j',
        repo: 'x',
        fullName: 'j/x',
        addedAt: 2,
        order: 1,
      },
      {
        owner: 'unicode-team',
        repo: 'arabic-rtl-ui',
        fullName: 'unicode-team/arabic-rtl-ui',
        addedAt: 3,
        group: 'واجهة المستخدم',
        order: 2,
      },
      {
        owner: 'broken-sync',
        repo: 'unreachable-private-repo',
        fullName: 'broken-sync/unreachable-private-repo',
        addedAt: 4,
        order: 3,
      },
      {
        owner: 'legacy-corp',
        repo: 'archive-1970',
        fullName: 'legacy-corp/archive-1970',
        addedAt: 5,
        order: 4,
      },
    ];

    const overviews: Record<string, RepoOverview> = {
      'northwind-industries-holdings/extremely-long-monorepo-platform-infrastructure-services':
        makeOverview(
          'northwind-industries-holdings',
          'extremely-long-monorepo-platform-infrastructure-services',
          {
            description:
              'Đặng Thị Ngọc Hân — <script>alert(1)</script> &amp; **bold** https://example.com/workspaces/acme/projects/q3-launch/docs/9f8e7d6c5b4a?tab=comments',
            avatarUrl: 'https://invalid.example.test/404-avatar.png',
            buildState: 'failed',
            totalCommits: 1_284_912,
            commitsLast12Weeks: 14_230,
            openPrCount: 1_284,
            branchCount: 100,
            branchesCapped: true,
            activeWorktreeCount: 142,
            recentPassRate: 12,
            latestBuild: {
              id: 99,
              runNumber: 98421,
              name: 'ci-matrix-build-linux-x64-node22',
              displayTitle:
                'Deploy production-eu-west-1 bartholomew.fitzgerald@northwind-industries-holdings.example.com',
              status: 'completed',
              conclusion: 'failure',
              buildState: 'failed',
              event: 'workflow_dispatch',
              branch: 'release/v12.0.0-rc.1-with-very-long-suffix',
              sha: '9f8e7d6',
              fullSha: '9f8e7d6c5b4a4c3d8e2f1a0b9c8d7e6f9f8e7d6c',
              createdAt: new Date(Date.now() - 4_622_400_000).toISOString(),
              startedAt: new Date(Date.now() - 4_622_400_000).toISOString(),
              updatedAt: new Date(Date.now() + 3 * 86400_000).toISOString(),
              durationSec: 4_622_400,
              actorLogin: 'bartholomew.fitzgerald',
              actorAvatar: 'https://invalid.example.test/404.png',
              url: 'https://example.com/run/99',
            },
            latestRelease: {
              tagName: 'v12.0.0-rc.1+build.20261221',
              name: 'Q3 Board Deck — FINAL (revised) v12 [approved]',
              publishedAt: new Date(Date.now() + 2 * 86400_000).toISOString(),
              url: 'https://example.com/rel/12',
            },
            latestCommit: {
              sha: 'abc1234',
              message: '🦊 Fox & 👩🏽‍💻 Priya — Đặng Thị Ngọc Hân fixed overflow',
              author: '👩🏽‍💻 Priya',
              date: new Date(Date.now() + 3600_000).toISOString(),
            },
            prSummary: { open: 1_284, mergedRecent: 99, closedRecent: 0, sampleSize: 100, hasMore: true },
            stale: true,
          },
        ),
      'j/x': makeOverview('j', 'x', {
        language: null,
        license: null,
        description: null,
        latestRelease: null,
        latestBuild: null,
        buildState: 'none',
        buildSource: 'none',
        recentPassRate: null,
        totalCommits: 0,
        commitsLast12Weeks: 0,
        openPrCount: 0,
        branchCount: 1,
        activeWorktreeCount: 1,
        prSummary: { open: 0, mergedRecent: 0, closedRecent: 0, sampleSize: 0, hasMore: false },
        commitSparkline: [],
        sparklineReady: false,
      }),
      'unicode-team/arabic-rtl-ui': makeOverview('unicode-team', 'arabic-rtl-ui', {
        description: 'نور الهدى عبد الرحمن — واجهة المستخدم الحديثة مع دعم اللغة العربية بالكامل',
        buildState: 'building',
        latestBuild: {
          id: 50,
          runNumber: 42,
          name: 'RTL CI',
          displayTitle: 'تحسين تخطيط القائمة الجانبية ودعم الاتجاه من اليمين إلى اليسار',
          status: 'in_progress',
          conclusion: null,
          buildState: 'building',
          event: 'pull_request',
          branch: 'feat/rtl-layout',
          sha: '1122334',
          fullSha: '11223344556677889900aabbccddeeff11223344',
          createdAt: new Date(Date.now() - 120_000).toISOString(),
          startedAt: new Date(Date.now() - 120_000).toISOString(),
          updatedAt: new Date(Date.now() - 30_000).toISOString(),
          durationSec: 12.345,
          actorLogin: 'noor',
          actorAvatar: null,
          url: 'https://example.com/run/50',
        },
        pushedAt: new Date(Date.now() + 3 * 86400_000).toISOString(),
      }),
      'legacy-corp/archive-1970': makeOverview('legacy-corp', 'archive-1970', {
        pushedAt: '1970-01-01T00:00:00.000Z',
        buildState: 'cancelled',
        recentPassRate: 0,
        archived: true,
        latestRelease: {
          tagName: 'v0.0.1',
          name: 'Epoch release',
          publishedAt: '1970-01-01T00:00:00.000Z',
          url: null,
        },
      }),
    };

    return {
      watchlist,
      overviews,
      errorMap: {
        'broken-sync/unreachable-private-repo':
          'Repository not found or access denied (HTTP 404). Check owner/repo spelling or add a GitHub token in Settings.',
      },
      rateLimit: {
        limit: 60,
        remaining: 0,
        resetAt: Date.now() + 25 * 60_000,
        updatedAt: Date.now(),
      },
    };
  }

  return {
    watchlist: [
      { owner: 'vitejs', repo: 'vite', fullName: 'vitejs/vite', addedAt: 1, pinned: true, order: 0 },
      { owner: 'tailwindlabs', repo: 'tailwindcss', fullName: 'tailwindlabs/tailwindcss', addedAt: 2, order: 1 },
      { owner: 'lucide-icons', repo: 'lucide', fullName: 'lucide-icons/lucide', addedAt: 3, order: 2 },
    ],
    overviews: {
      'vitejs/vite': makeOverview('vitejs', 'vite'),
      'tailwindlabs/tailwindcss': makeOverview('tailwindlabs', 'tailwindcss', {
        language: 'CSS',
        totalCommits: 4820,
        buildState: 'building',
      }),
      'lucide-icons/lucide': makeOverview('lucide-icons', 'lucide', {
        totalCommits: 9320,
        buildState: 'failed',
      }),
    },
    errorMap: {},
    rateLimit: DEFAULT_RL,
  };
}
