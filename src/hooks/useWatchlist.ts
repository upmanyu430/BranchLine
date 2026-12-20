import { useCallback, useEffect, useState } from 'react';
import type { WatchedRepo } from '../types/github';

const STORAGE_KEY = 'branchline:watchlist:v1';

// Three well-known active public repos seeded on first load (fits comfortably inside 60 req/hr quota)
const DEFAULT_WATCHLIST: WatchedRepo[] = [
  {
    owner: 'vitejs',
    repo: 'vite',
    fullName: 'vitejs/vite',
    addedAt: 1,
    pinned: true,
  },
  {
    owner: 'tailwindlabs',
    repo: 'tailwindcss',
    fullName: 'tailwindlabs/tailwindcss',
    addedAt: 2,
    pinned: false,
  },
  {
    owner: 'lucide-icons',
    repo: 'lucide',
    fullName: 'lucide-icons/lucide',
    addedAt: 3,
    pinned: false,
  },
];

function loadWatchlist(): WatchedRepo[] {
  if (typeof window === 'undefined') return DEFAULT_WATCHLIST;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WATCHLIST;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is WatchedRepo =>
          Boolean(item) &&
          typeof item.owner === 'string' &&
          typeof item.repo === 'string' &&
          typeof item.fullName === 'string',
      );
    }
  } catch {
    // ignore malformed storage
  }
  return DEFAULT_WATCHLIST;
}

export function useWatchlist() {
  const [watchlist, setWatchlist] = useState<WatchedRepo[]>(loadWatchlist);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(watchlist));
    } catch {
      // ignore quota errors
    }
  }, [watchlist]);

  const addRepo = useCallback(
    (owner: string, repo: string) => {
      const fullName = `${owner}/${repo}`;
      const key = fullName.toLowerCase();
      if (watchlist.some((r) => r.fullName.toLowerCase() === key)) {
        return false;
      }
      setWatchlist((prev) => {
        if (prev.some((r) => r.fullName.toLowerCase() === key)) {
          return prev;
        }
        return [{ owner, repo, fullName, addedAt: Date.now(), pinned: false }, ...prev];
      });
      return true;
    },
    [watchlist],
  );

  const addManyRepos = useCallback(
    (repos: Array<{ owner: string; repo: string }>) => {
      const existing = new Set(watchlist.map((r) => r.fullName.toLowerCase()));
      const additions: WatchedRepo[] = [];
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
          });
        }
      }
      if (additions.length === 0) return 0;
      setWatchlist((prev) => {
        const prevExisting = new Set(prev.map((r) => r.fullName.toLowerCase()));
        const unique = additions.filter((item) => !prevExisting.has(item.fullName.toLowerCase()));
        return unique.length > 0 ? [...unique, ...prev] : prev;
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

  const resetDefaults = useCallback(() => {
    setWatchlist(DEFAULT_WATCHLIST);
  }, []);

  const sortedWatchlist = [...watchlist].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return a.fullName.localeCompare(b.fullName);
  });

  return {
    watchlist: sortedWatchlist,
    addRepo,
    addManyRepos,
    removeRepo,
    togglePin,
    resetDefaults,
  };
}
