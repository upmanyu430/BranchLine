import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { useTheme } from './hooks/useTheme';
import { useWatchlist } from './hooks/useWatchlist';
import { fetchRepoOverview, getApiStatus } from './lib/githubApi';
import type { RateLimitInfo, RepoOverview } from './types/github';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { OverviewView } from './components/OverviewView';
import { AddRepoModal } from './components/AddRepoModal';
import { RepoDetailView } from './components/repo/RepoDetailView';
import { formatResetTime } from './lib/format';

type ToastState = { id: number; message: string; tone: 'success' | 'error' } | null;

const SNAPSHOT_STORAGE_KEY = 'branchline:snapshots:v1';
const SNAPSHOT_FRESH_MS = 5 * 60 * 1000;

function loadCachedOverviews(): Record<string, RepoOverview> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed as Record<string, RepoOverview>;
  } catch {
    // ignore malformed cache
  }
  return {};
}

function parseHashRepo(): { owner: string; repo: string } | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash;
  if (!hash.startsWith('#/repo/')) return null;
  const parts = hash.slice('#/repo/'.length).split('/');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  return { owner: decodeURIComponent(parts[0]), repo: decodeURIComponent(parts[1]) };
}

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const { watchlist, addRepo, addManyRepos, removeRepo, togglePin, resetDefaults } = useWatchlist();

  const [selectedRepo, setSelectedRepo] = useState<{ owner: string; repo: string } | null>(
    parseHashRepo,
  );
  const [overviews, setOverviews] = useState<Record<string, RepoOverview>>(loadCachedOverviews);
  const [loadingMap, setLoadingMap] = useState<Record<string, boolean>>({});
  const [errorMap, setErrorMap] = useState<Record<string, string>>({});
  const [rateLimit, setRateLimit] = useState<RateLimitInfo | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [detailRefreshSignal, setDetailRefreshSignal] = useState(0);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);

  const fetchedKeysRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(overviews));
    } catch {
      // ignore quota errors
    }
  }, [overviews]);

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    const id = Date.now();
    setToast({ id, message, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, 3000);
  }, []);

  const updateRateLimit = useCallback((rl: RateLimitInfo) => {
    setRateLimit((prev) => {
      if (!prev) return rl;
      if ((rl.updatedAt || 0) >= (prev.updatedAt || 0)) return rl;
      return prev;
    });
  }, []);

  // Sync URL hash for refresh persistence
  useEffect(() => {
    const desired = selectedRepo
      ? `#/repo/${encodeURIComponent(selectedRepo.owner)}/${encodeURIComponent(selectedRepo.repo)}`
      : '#/';
    if (window.location.hash !== desired) {
      window.history.replaceState(null, '', desired);
    }
  }, [selectedRepo]);

  // Initial API quota check
  useEffect(() => {
    getApiStatus()
      .then((res) => updateRateLimit(res.rateLimit))
      .catch(() => {});
  }, [updateRateLimit]);

  const loadOneOverview = useCallback(
    async (owner: string, repo: string, refresh = false) => {
      const key = `${owner}/${repo}`.toLowerCase();
      setLoadingMap((prev) => ({ ...prev, [key]: true }));
      setErrorMap((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });

      try {
        const data = await fetchRepoOverview(owner, repo, refresh);
        setOverviews((prev) => ({ ...prev, [key]: data }));
        updateRateLimit(data.rateLimit);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Could not load repository.';
        setErrorMap((prev) => ({ ...prev, [key]: message }));
      } finally {
        setLoadingMap((prev) => ({ ...prev, [key]: false }));
      }
    },
    [updateRateLimit],
  );

  // Fetch overview for newly tracked repos (skip if a fresh cached snapshot exists)
  useEffect(() => {
    const now = Date.now();
    for (const item of watchlist) {
      const key = item.fullName.toLowerCase();
      if (fetchedKeysRef.current.has(key)) continue;
      fetchedKeysRef.current.add(key);
      const cachedSnap = overviews[key];
      if (cachedSnap && now - cachedSnap.fetchedAt < SNAPSHOT_FRESH_MS) {
        continue;
      }
      void loadOneOverview(item.owner, item.repo, false);
    }
  }, [watchlist, overviews, loadOneOverview]);

  // Ensure selected repo from hash is fetched if missing or stale
  useEffect(() => {
    if (!selectedRepo) return;
    const key = `${selectedRepo.owner}/${selectedRepo.repo}`.toLowerCase();
    if (fetchedKeysRef.current.has(key)) return;
    fetchedKeysRef.current.add(key);
    const cachedSnap = overviews[key];
    if (cachedSnap && Date.now() - cachedSnap.fetchedAt < SNAPSHOT_FRESH_MS) {
      return;
    }
    void loadOneOverview(selectedRepo.owner, selectedRepo.repo, false);
  }, [selectedRepo, overviews, loadOneOverview]);

  const handleSelectOverview = useCallback(() => {
    setSelectedRepo(null);
  }, []);

  const handleSelectRepo = useCallback((owner: string, repo: string) => {
    setSelectedRepo({ owner, repo });
  }, []);

  const handleRemoveRepo = useCallback(
    (fullName: string) => {
      removeRepo(fullName);
      const key = fullName.toLowerCase();
      fetchedKeysRef.current.delete(key);
      setOverviews((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setErrorMap((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      notify(`Removed ${fullName}`);
    },
    [removeRepo, notify],
  );

  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      if (selectedRepo) {
        await loadOneOverview(selectedRepo.owner, selectedRepo.repo, true);
        setDetailRefreshSignal((n) => n + 1);
      } else {
        await Promise.all(
          watchlist.map((item) => loadOneOverview(item.owner, item.repo, true)),
        );
      }
      notify('Data refreshed');
    } finally {
      setRefreshing(false);
    }
  }, [refreshing, selectedRepo, watchlist, loadOneOverview, notify]);

  const selectedKey = selectedRepo
    ? `${selectedRepo.owner}/${selectedRepo.repo}`.toLowerCase()
    : null;
  const quotaExhausted =
    rateLimit !== null &&
    rateLimit.remaining === 0 &&
    rateLimit.resetAt !== null &&
    rateLimit.resetAt > Date.now();

  return (
    <div className="min-h-screen flex bg-[#F4F0E6] text-[#111111] dark:bg-[#101010] dark:text-[#F4F0E8]">
      <Sidebar
        watchlist={watchlist}
        overviews={overviews}
        selectedRepo={selectedKey}
        onSelectOverview={handleSelectOverview}
        onSelectRepo={handleSelectRepo}
        onOpenAddModal={() => setAddModalOpen(true)}
        onTogglePin={togglePin}
        theme={theme}
        onToggleTheme={toggleTheme}
        rateLimit={rateLimit}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          selectedRepo={selectedRepo}
          onSelectOverview={handleSelectOverview}
          onRefresh={() => void handleRefresh()}
          refreshing={refreshing}
          onOpenAddModal={() => setAddModalOpen(true)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-7">
          {quotaExhausted && (
            <div
              role="status"
              className="mb-6 flex items-start gap-3 border-2 border-[#111111] bg-[#FFD43B] px-4 py-3 text-xs text-[#111111] shadow-[4px_4px_0px_0px_#111111] dark:border-[#EAE4D7] dark:shadow-[4px_4px_0px_0px_#EAE4D7]"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 stroke-[2.5]" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="font-extrabold">GitHub public API rate limit reached</p>
                <p className="font-medium">
                  Using GitHub&apos;s API ({rateLimit?.limit ?? 60} requests/hour). Showing cached
                  repository snapshots until the quota resets {formatResetTime(rateLimit?.resetAt)}.
                </p>
              </div>
            </div>
          )}

          {selectedRepo && selectedKey ? (
            <RepoDetailView
              owner={selectedRepo.owner}
              repo={selectedRepo.repo}
              overview={overviews[selectedKey]}
              overviewLoading={Boolean(loadingMap[selectedKey])}
              overviewError={errorMap[selectedKey]}
              refreshSignal={detailRefreshSignal}
              onBack={handleSelectOverview}
              onRemoveRepo={handleRemoveRepo}
              onRateLimitUpdate={updateRateLimit}
              onNotify={notify}
              onRetryOverview={() =>
                void loadOneOverview(selectedRepo.owner, selectedRepo.repo, true)
              }
            />
          ) : (
            <OverviewView
              watchlist={watchlist}
              overviews={overviews}
              loadingMap={loadingMap}
              errorMap={errorMap}
              onSelectRepo={handleSelectRepo}
              onRemoveRepo={handleRemoveRepo}
              onOpenAddModal={() => setAddModalOpen(true)}
              onRetryRepo={(o, r) => void loadOneOverview(o, r, true)}
              onResetDefaults={() => {
                fetchedKeysRef.current.clear();
                resetDefaults();
                notify('Restored sample repositories');
              }}
            />
          )}
        </main>
      </div>

      <AddRepoModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        existingWatchlist={watchlist}
        onAddRepo={(owner, repo) => {
          const added = addRepo(owner, repo);
          if (added) {
            setSelectedRepo({ owner, repo });
          }
          return added;
        }}
        onAddManyRepos={(repos) => addManyRepos(repos)}
        onNotify={notify}
      />

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 border-2 border-[#111111] px-4 py-2.5 text-xs font-bold shadow-[4px_4px_0px_0px_#111111] dark:border-[#EAE4D7] dark:shadow-[4px_4px_0px_0px_#EAE4D7] ${
            toast.tone === 'error'
              ? 'bg-[#FFE4E6] text-[#9F1239]'
              : 'bg-[#D8FF3E] text-[#111111]'
          }`}
        >
          {toast.tone === 'error' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 stroke-[2.5]" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 stroke-[2.5]" aria-hidden="true" />
          )}
          <span>{toast.message}</span>
          <button
            onClick={() => setToast(null)}
            className="ml-1 hover:opacity-70"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5 stroke-[2.5]" />
          </button>
        </div>
      )}
    </div>
  );
}
