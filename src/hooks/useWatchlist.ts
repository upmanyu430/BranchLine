import { useCallback, useEffect, useState } from 'react';
import type { WatchedRepo } from '../types/github';

const STORAGE_KEY = 'branchline:watchlist:v1';

const DEFAULT_WATCHLIST: WatchedRepo[] = [
  {
    owner: 'vitejs',
    repo: 'vite',
    fullName: 'vitejs/vite',
    addedAt: 1,
    pinned: true,
    order: 0,
  },
  {
    owner: 'tailwindlabs',
    repo: 'tailwindcss',
    fullName: 'tailwindlabs/tailwindcss',
    addedAt: 2,
    pinned: false,
    order: 1,
  },
  {
    owner: 'lucide-icons',
    repo: 'lucide',
    fullName: 'lucide-icons/lucide',
    addedAt: 3,
    pinned: false,
    order: 2,
  },
];

function sanitizeWatchedRepo(item: unknown, fallbackOrder: number): WatchedRepo | null {
  if (!item || typeof item !== 'object') return null;
  const r = item as Record<string, unknown>;
  if (typeof r.owner !== 'string' || typeof r.repo !== 'string') return null;
  const owner = r.owner.trim();
  const repo = r.repo.trim();
  if (!owner || !repo) return null;
  const fullName =
    typeof r.fullName === 'string' && r.fullName.includes('/')
      ? r.fullName.trim()
      : `${owner}/${repo}`;
  const group = typeof r.group === 'string' && r.group.trim() ? r.group.trim().slice(0, 32) : undefined;
  const pinnedBranches = Array.isArray(r.pinnedBranches)
    ? r.pinnedBranches.filter((b): b is string => typeof b === 'string' && b.trim().length > 0).slice(0, 8)
    : undefined;
  return {
    owner,
    repo,
    fullName,
    addedAt: typeof r.addedAt === 'number' ? r.addedAt : Date.now(),
    pinned: Boolean(r.pinned),
    group,
    order: typeof r.order === 'number' && Number.isFinite(r.order) ? r.order : fallbackOrder,
    pinnedBranches: pinnedBranches?.length ? Array.from(new Set(pinnedBranches)) : undefined,
  };
}

function loadWatchlist(): WatchedRepo[] {
  if (typeof window === 'undefined') return DEFAULT_WATCHLIST;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WATCHLIST;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item, idx) => sanitizeWatchedRepo(item, idx))
        .filter((item): item is WatchedRepo => item !== null);
    }
  } catch {
    // Fall back to default sample repos if saved data is unreadable.
  }
  return DEFAULT_WATCHLIST;
}

export function useWatchlist() {
  const [watchlist, setWatchlist] = useState<WatchedRepo[]>(loadWatchlist);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(watchlist));
    } catch {
      // Skip saving if browser storage is full or disabled.
    }
  }, [watchlist]);

  const addRepo = useCallback(
    (owner: string, repo: string, group?: string) => {
      const fullName = `${owner}/${repo}`;
      const key = fullName.toLowerCase();
      if (watchlist.some((r) => r.fullName.toLowerCase() === key)) {
        return false;
      }
      setWatchlist((prev) => {
        if (prev.some((r) => r.fullName.toLowerCase() === key)) {
          return prev;
        }
        const nextOrder = prev.reduce((max, r) => Math.max(max, r.order ?? 0), -1) + 1;
        return [
          ...prev,
          {
            owner,
            repo,
            fullName,
            addedAt: Date.now(),
            pinned: false,
            group: group?.trim() || undefined,
            order: nextOrder,
          },
        ];
      });
      return true;
    },
    [watchlist],
  );

  const addManyRepos = useCallback(
    (repos: Array<{ owner: string; repo: string }>) => {
      const existing = new Set(watchlist.map((r) => r.fullName.toLowerCase()));
      const additions: WatchedRepo[] = [];
      let nextOrder = watchlist.reduce((max, r) => Math.max(max, r.order ?? 0), -1) + 1;
      for (const r of repos) {
        const key = `${r.owner}/${r.repo}`.toLowerCase();
        if (!existing.has(key)) {
          existing.add(key);
          additions.push({
            owner: r.owner,
            repo: r.repo,
            fullName: `${r.owner}/${r.repo}`,
            addedAt: Date.now(),
            pinned: false,
            order: nextOrder,
          });
          nextOrder += 1;
        }
      }
      if (additions.length === 0) return 0;
      setWatchlist((prev) => {
        const prevExisting = new Set(prev.map((r) => r.fullName.toLowerCase()));
        const unique = additions.filter((item) => !prevExisting.has(item.fullName.toLowerCase()));
        return unique.length > 0 ? [...prev, ...unique] : prev;
      });
      return additions.length;
    },
    [watchlist],
  );

  const removeRepo = useCallback((fullName: string) => {
    setWatchlist((prev) => prev.filter((r) => r.fullName.toLowerCase() !== fullName.toLowerCase()));
  }, []);

  const togglePin = useCallback((fullName: string) => {
    setWatchlist((prev) =>
      prev.map((r) =>
        r.fullName.toLowerCase() === fullName.toLowerCase()
          ? { ...r, pinned: !r.pinned }
          : r,
      ),
    );
  }, []);

  const setRepoGroup = useCallback((fullName: string, group: string) => {
    const cleaned = group.trim().slice(0, 32) || undefined;
    setWatchlist((prev) =>
      prev.map((r) =>
        r.fullName.toLowerCase() === fullName.toLowerCase()
          ? { ...r, group: cleaned }
          : r,
      ),
    );
  }, []);

  const togglePinnedBranch = useCallback((fullName: string, branch: string) => {
    const b = branch.trim();
    if (!b) return;
    setWatchlist((prev) =>
      prev.map((r) => {
        if (r.fullName.toLowerCase() !== fullName.toLowerCase()) return r;
        const current = new Set(r.pinnedBranches || []);
        if (current.has(b)) current.delete(b);
        else current.add(b);
        const next = Array.from(current).slice(0, 8);
        return { ...r, pinnedBranches: next.length ? next : undefined };
      }),
    );
  }, []);

  const reorderRepos = useCallback((sourceFullName: string, targetFullName: string) => {
    const srcKey = sourceFullName.toLowerCase();
    const tgtKey = targetFullName.toLowerCase();
    if (srcKey === tgtKey) return;
    setWatchlist((prev) => {
      const sorted = [...prev].sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        const oa = typeof a.order === 'number' ? a.order : Number.MAX_SAFE_INTEGER;
        const ob = typeof b.order === 'number' ? b.order : Number.MAX_SAFE_INTEGER;
        if (oa !== ob) return oa - ob;
        return a.fullName.localeCompare(b.fullName);
      });
      const srcIdx = sorted.findIndex((r) => r.fullName.toLowerCase() === srcKey);
      const tgtIdx = sorted.findIndex((r) => r.fullName.toLowerCase() === tgtKey);
      if (srcIdx === -1 || tgtIdx === -1) return prev;
      const [moved] = sorted.splice(srcIdx, 1);
      sorted.splice(tgtIdx, 0, moved);
      return sorted.map((r, idx) => ({ ...r, order: idx }));
    });
  }, []);

  const importWatchlistJson = useCallback((rawText: string): { added: number; error?: string } => {
    try {
      const parsed = JSON.parse(rawText);
      const list: unknown[] | null = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.repositories)
          ? parsed.repositories
          : null;
      if (!list) {
        return { added: 0, error: 'Invalid JSON format. Expected an array or { repositories: [...] }.' };
      }
      const valid: WatchedRepo[] = list
        .map((item, idx) => sanitizeWatchedRepo(item, idx))
        .filter((item): item is WatchedRepo => item !== null);
      if (valid.length === 0) {
        return { added: 0, error: 'No valid repositories found in the imported JSON file.' };
      }

      const existingKeys = new Set(watchlist.map((r) => r.fullName.toLowerCase()));
      const additions: WatchedRepo[] = valid.filter(
        (r) => !existingKeys.has(r.fullName.toLowerCase()),
      );
      if (additions.length === 0) {
        return { added: 0 };
      }

      setWatchlist((prev) => {
        const prevKeys = new Set(prev.map((r) => r.fullName.toLowerCase()));
        let nextOrder = prev.reduce((max, r) => Math.max(max, r.order ?? 0), -1) + 1;
        const unique = additions
          .filter((r) => !prevKeys.has(r.fullName.toLowerCase()))
          .map((r) => ({ ...r, order: nextOrder++ }));
        return unique.length > 0 ? [...prev, ...unique] : prev;
      });
      return { added: additions.length };
    } catch {
      return { added: 0, error: 'Could not parse JSON file.' };
    }
  }, [watchlist]);

  const resetDefaults = useCallback(() => {
    setWatchlist(DEFAULT_WATCHLIST);
  }, []);

  const sortedWatchlist = [...watchlist].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    const oa = typeof a.order === 'number' ? a.order : Number.MAX_SAFE_INTEGER;
    const ob = typeof b.order === 'number' ? b.order : Number.MAX_SAFE_INTEGER;
    if (oa !== ob) return oa - ob;
    return a.fullName.localeCompare(b.fullName);
  });

  const groups = Array.from(
    new Set(sortedWatchlist.map((r) => r.group).filter((g): g is string => Boolean(g))),
  ).sort((a, b) => a.localeCompare(b));

  return {
    watchlist: sortedWatchlist,
    groups,
    addRepo,
    addManyRepos,
    removeRepo,
    togglePin,
    setRepoGroup,
    togglePinnedBranch,
    reorderRepos,
    importWatchlistJson,
    resetDefaults,
  };
}
