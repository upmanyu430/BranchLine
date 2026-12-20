import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { useWatchlist } from './hooks/useWatchlist';
import { useSettings } from './hooks/useSettings';
import { fetchRepoOverview, getApiStatus } from './lib/githubApi';
import { sendBuildTransitionNotification } from './lib/notifications';
import { downloadCsvReport, downloadMarkdownReport } from './lib/exportReport';
import type { BuildState, RateLimitInfo, RepoOverview } from './types/github';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { OverviewView } from './components/OverviewView';
import { AttentionView } from './components/AttentionView';
import { AddRepoModal } from './components/AddRepoModal';
import { SettingsModal } from './components/SettingsModal';
import { CommandPalette } from './components/CommandPalette';
import { RepoDetailView, type DetailTab } from './components/repo/RepoDetailView';
import { formatResetTime } from './lib/format';
import { buildBreakUiDataset, type BreakUiMode } from './dev/breakUiFixtures';
import { BreakUiToggle } from './dev/BreakUiToggle';

function parseBreakUiMode(): BreakUiMode | null {
  if (!import.meta.env.DEV || typeof window === 'undefined') return null;
  const param = new URLSearchParams(window.location.search).get('data');
  if (param === 'demo' || param === 'worst' || param === 'empty' || param === 'one' || param === 'huge') {
    return param;
  }
  return null;
}

type ToastState = { id: number; message: string; tone: 'success' | 'error' } | null;
type ActiveView = 'overview' | 'attention' | 'repo';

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
    // localStorage can be corrupted or blocked in private browsing.
  }
  return {};
}

function parseHashRoute(): { view: ActiveView; repo: { owner: string; repo: string } | null } {
  if (typeof window === 'undefined') return { view: 'overview', repo: null };
  const hash = window.location.hash;
  if (hash === '#/attention') return { view: 'attention', repo: null };
  if (hash.startsWith('#/repo/')) {
    const parts = hash.slice('#/repo/'.length).split('/');
    if (parts.length === 2 && parts[0] && parts[1]) {
      return {
        view: 'repo',
        repo: { owner: decodeURIComponent(parts[0]), repo: decodeURIComponent(parts[1]) },
      };
    }
  }
  return { view: 'overview', repo: null };
}

export default function App() {
  const {
    watchlist,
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
  } = useWatchlist();

  const {
    settings,
    sessionToken,
    setAutoRefreshSec,
    setNotificationsEnabled,
    setRememberToken,
    setSessionToken,
    clearSessionToken,
  } = useSettings();

  const initialRoute = useMemo(parseHashRoute, []);
  const [activeView, setActiveView] = useState<ActiveView>(initialRoute.view);
  const [selectedRepo, setSelectedRepo] = useState<{ owner: string; repo: string } | null>(
    initialRoute.repo,
  );
  const [requestedTab, setRequestedTab] = useState<{ tab: DetailTab; nonce: number } | null>(null);
  const [overviews, setOverviews] = useState<Record<string, RepoOverview>>(loadCachedOverviews);
  const [loadingMap, setLoadingMap] = useState<Record<string, boolean>>({});
  const [errorMap, setErrorMap] = useState<Record<string, string>>({});
  const [rateLimit, setRateLimit] = useState<RateLimitInfo | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [detailRefreshSignal, setDetailRefreshSignal] = useState(0);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const [breakUiMode, setBreakUiMode] = useState<BreakUiMode | null>(parseBreakUiMode);

  const breakUiData = useMemo(
    () => (import.meta.env.DEV && breakUiMode ? buildBreakUiDataset(breakUiMode) : null),
    [breakUiMode],
  );

  const effectiveWatchlist = breakUiData ? breakUiData.watchlist : watchlist;
  const effectiveOverviews = breakUiData ? breakUiData.overviews : overviews;
  const effectiveErrorMap = breakUiData ? breakUiData.errorMap : errorMap;
  const effectiveRateLimit = breakUiData ? breakUiData.rateLimit : rateLimit;
  const effectiveGroups = useMemo(
    () =>
      breakUiData
        ? Array.from(
            new Set(
              breakUiData.watchlist
                .map((r) => r.group)
                .filter((g): g is string => Boolean(g)),
            ),
          ).sort((a, b) => a.localeCompare(b))
        : groups,
    [breakUiData, groups],
  );

  const handleBreakUiChange = useCallback((next: BreakUiMode) => {
    setBreakUiMode(next);
    const url = new URL(window.location.href);
    url.searchParams.set('data', next);
    window.history.replaceState(null, '', url.toString());
  }, []);

  const fetchedKeysRef = useRef<Set<string>>(new Set());
  const prevBuildStatesRef = useRef<Record<string, BuildState>>({});
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(overviews));
    } catch {
      // Skip saving if browser storage is full or disabled.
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

  // Keep the selected view in the URL hash (#/...) so refreshing the page keeps your place.
  useEffect(() => {
    const desired =
      activeView === 'repo' && selectedRepo
        ? `#/repo/${encodeURIComponent(selectedRepo.owner)}/${encodeURIComponent(selectedRepo.repo)}`
        : activeView === 'attention'
          ? '#/attention'
          : '#/';
    if (window.location.hash !== desired) {
      window.history.replaceState(null, '', desired);
    }
  }, [activeView, selectedRepo]);

  useEffect(() => {
    getApiStatus()
      .then((res) => updateRateLimit(res.rateLimit))
      .catch(() => {});
  }, [updateRateLimit, sessionToken]);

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
        const prevState = prevBuildStatesRef.current[key];
        prevBuildStatesRef.current[key] = data.buildState;
        if (settings.notificationsEnabled && prevState && prevState !== data.buildState) {
          sendBuildTransitionNotification(data.fullName, prevState, data.buildState);
        }
        setOverviews((prev) => ({ ...prev, [key]: data }));
        updateRateLimit(data.rateLimit);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Could not load repository.';
        setErrorMap((prev) => ({ ...prev, [key]: message }));
      } finally {
        setLoadingMap((prev) => ({ ...prev, [key]: false }));
      }
    },
    [updateRateLimit, settings.notificationsEnabled],
  );

  // Fetch newly added repos once; reuse localStorage snapshots while they are still fresh.
  useEffect(() => {
    const now = Date.now();
    for (const item of watchlist) {
      const key = item.fullName.toLowerCase();
      if (fetchedKeysRef.current.has(key)) continue;
      fetchedKeysRef.current.add(key);
      const cachedSnap = overviews[key];
      if (cachedSnap) {
        prevBuildStatesRef.current[key] = cachedSnap.buildState;
      }
      if (cachedSnap && now - cachedSnap.fetchedAt < SNAPSHOT_FRESH_MS) {
        continue;
      }
      void loadOneOverview(item.owner, item.repo, false);
    }
  }, [watchlist, overviews, loadOneOverview]);

  // If a user lands directly on #/repo/owner/repo, make sure that repo is loaded.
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
    setActiveView('overview');
    setSelectedRepo(null);
  }, []);

  const handleSelectAttention = useCallback(() => {
    setActiveView('attention');
    setSelectedRepo(null);
  }, []);

  const handleSelectRepo = useCallback((owner: string, repo: string) => {
    setSelectedRepo({ owner, repo });
    setActiveView('repo');
  }, []);

  const handleOpenRepoTab = useCallback((owner: string, repo: string, tab: DetailTab) => {
    setSelectedRepo({ owner, repo });
    setActiveView('repo');
    setRequestedTab({ tab, nonce: Date.now() });
  }, []);

  const handleRemoveRepo = useCallback(
    (fullName: string) => {
      removeRepo(fullName);
      const key = fullName.toLowerCase();
      fetchedKeysRef.current.delete(key);
      delete prevBuildStatesRef.current[key];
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

  const handleRefresh = useCallback(
    async (silent = false) => {
      if (refreshing) return;
      setRefreshing(true);
      try {
        if (activeView === 'repo' && selectedRepo) {
          await loadOneOverview(selectedRepo.owner, selectedRepo.repo, true);
          setDetailRefreshSignal((n) => n + 1);
        } else {
          await Promise.all(
            watchlist.map((item) => loadOneOverview(item.owner, item.repo, true)),
          );
        }
        if (!silent) notify('Data refreshed');
      } finally {
        setRefreshing(false);
      }
    },
    [refreshing, activeView, selectedRepo, watchlist, loadOneOverview, notify],
  );

  // Only auto-refresh when the browser tab is visible to avoid wasting API quota.
  useEffect(() => {
    if (!settings.autoRefreshSec) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void handleRefresh(true);
      }
    }, settings.autoRefreshSec * 1000);
    return () => window.clearInterval(id);
  }, [settings.autoRefreshSec, handleRefresh]);

  // Ignore single-key tab shortcuts while the user is typing inside an input or modal.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (typing || paletteOpen || addModalOpen || settingsOpen) return;

      if (activeView === 'repo' && selectedRepo && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const map: Record<string, DetailTab> = {
          '1': 'overview',
          '2': 'builds',
          '3': 'worktrees',
          '4': 'merges',
          '5': 'commits',
        };
        const nextTab = map[e.key];
        if (nextTab) {
          setRequestedTab({ tab: nextTab, nonce: Date.now() });
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen, addModalOpen, settingsOpen, activeView, selectedRepo]);

  const selectedKey = selectedRepo
    ? `${selectedRepo.owner}/${selectedRepo.repo}`.toLowerCase()
    : null;
  const selectedWatchItem = selectedKey
    ? watchlist.find((r) => r.fullName.toLowerCase() === selectedKey)
    : undefined;

  const attentionCount = useMemo(() => {
    let count = 0;
    for (const item of effectiveWatchlist) {
      const key = item.fullName.toLowerCase();
      const ov = effectiveOverviews[key];
      if (ov?.buildState === 'failed') count += 1;
      else if (effectiveErrorMap[key] && !ov) count += 1;
    }
    return count;
  }, [effectiveWatchlist, effectiveOverviews, effectiveErrorMap]);

  const quotaExhausted =
    effectiveRateLimit !== null &&
    effectiveRateLimit.remaining === 0 &&
    effectiveRateLimit.resetAt !== null &&
    effectiveRateLimit.resetAt > Date.now();

  return (
    <div className="min-h-screen flex bg-[#F4F0E6] text-[#111111]">
      <Sidebar
        watchlist={effectiveWatchlist}
        overviews={effectiveOverviews}
        activeView={activeView}
        selectedRepo={selectedKey}
        attentionCount={attentionCount}
        onSelectOverview={handleSelectOverview}
        onSelectAttention={handleSelectAttention}
        onSelectRepo={handleSelectRepo}
        onOpenAddModal={() => setAddModalOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onTogglePin={togglePin}
        onReorderRepos={reorderRepos}
        rateLimit={effectiveRateLimit}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeView={activeView}
          selectedRepo={selectedRepo}
          onSelectOverview={handleSelectOverview}
          onRefresh={() => void handleRefresh(false)}
          refreshing={refreshing}
          onOpenAddModal={() => setAddModalOpen(true)}
          onOpenCommandPalette={() => setPaletteOpen(true)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-7">
          {quotaExhausted && (
            <div
              role="status"
              className="mb-6 flex items-start gap-3 border-2 border-[#111111] bg-[#FFD43B] px-4 py-3 text-xs text-[#111111] shadow-[4px_4px_0px_0px_#111111]"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 stroke-[2.5]" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="font-extrabold">GitHub API rate limit reached</p>
                <p className="font-medium">
                  Using GitHub&apos;s API ({effectiveRateLimit?.limit ?? 60} requests/hour). Showing cached
                  repository snapshots until the quota resets {formatResetTime(effectiveRateLimit?.resetAt)}.
                </p>
              </div>
            </div>
          )}

          {activeView === 'repo' && selectedRepo && selectedKey ? (
            <div key={`repo:${selectedKey}`} className="bl-view-enter">
              <RepoDetailView
                owner={selectedRepo.owner}
                repo={selectedRepo.repo}
                overview={effectiveOverviews[selectedKey]}
                overviewLoading={Boolean(loadingMap[selectedKey])}
                overviewError={effectiveErrorMap[selectedKey]}
                refreshSignal={detailRefreshSignal}
                requestedTab={requestedTab}
                pinnedBranches={selectedWatchItem?.pinnedBranches || []}
                onTogglePinnedBranch={(br) =>
                  togglePinnedBranch(`${selectedRepo.owner}/${selectedRepo.repo}`, br)
                }
                onBack={handleSelectOverview}
                onRemoveRepo={handleRemoveRepo}
                onRateLimitUpdate={updateRateLimit}
                onNotify={notify}
                onRetryOverview={() =>
                  void loadOneOverview(selectedRepo.owner, selectedRepo.repo, true)
                }
              />
            </div>
          ) : activeView === 'attention' ? (
            <div key="attention" className="bl-view-enter">
              <AttentionView
                watchlist={effectiveWatchlist}
                overviews={effectiveOverviews}
                errorMap={effectiveErrorMap}
                onOpenRepoTab={handleOpenRepoTab}
                onRetryRepo={(o, r) => void loadOneOverview(o, r, true)}
                onBackToOverview={handleSelectOverview}
              />
            </div>
          ) : (
            <div key="overview" className="bl-view-enter">
              <OverviewView
                watchlist={effectiveWatchlist}
                groups={effectiveGroups}
                overviews={effectiveOverviews}
                loadingMap={loadingMap}
                errorMap={effectiveErrorMap}
                onSelectRepo={handleSelectRepo}
                onRemoveRepo={handleRemoveRepo}
                onSetRepoGroup={setRepoGroup}
                onOpenAddModal={() => setAddModalOpen(true)}
                onRetryRepo={(o, r) => void loadOneOverview(o, r, true)}
                onResetDefaults={() => {
                  fetchedKeysRef.current.clear();
                  resetDefaults();
                  notify('Restored sample repositories');
                }}
                onNotify={(msg) => notify(msg)}
              />
            </div>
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
            setActiveView('repo');
          }
          return added;
        }}
        onAddManyRepos={(repos) => addManyRepos(repos)}
        onNotify={notify}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        sessionToken={sessionToken}
        rateLimit={rateLimit}
        watchlist={watchlist}
        onSetAutoRefreshSec={setAutoRefreshSec}
        onSetNotificationsEnabled={setNotificationsEnabled}
        onSetRememberToken={setRememberToken}
        onSetSessionToken={setSessionToken}
        onClearSessionToken={clearSessionToken}
        onImportWatchlistJson={importWatchlistJson}
        onNotify={notify}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        watchlist={watchlist}
        overviews={overviews}
        selectedRepo={activeView === 'repo' ? selectedRepo : null}
        onSelectOverview={handleSelectOverview}
        onSelectAttention={handleSelectAttention}
        onSelectRepo={handleSelectRepo}
        onSelectTab={(tab) => setRequestedTab({ tab, nonce: Date.now() })}
        onOpenAddModal={() => setAddModalOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onRefresh={() => void handleRefresh(false)}
        onExportMarkdown={() => {
          downloadMarkdownReport(watchlist, overviews);
          notify('Downloaded Markdown report');
        }}
        onExportCsv={() => {
          downloadCsvReport(watchlist, overviews);
          notify('Downloaded CSV snapshot');
        }}
      />

      {toast && (
        <div
          key={toast.id}
          role="status"
          className={`bl-toast-enter fixed bottom-5 right-5 z-50 flex items-center gap-2 border-2 border-[#111111] px-4 py-2.5 text-xs font-bold shadow-[4px_4px_0px_0px_#111111] ${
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
      {import.meta.env.DEV && breakUiMode && (
        <BreakUiToggle mode={breakUiMode} onChange={handleBreakUiChange} />
      )}
    </div>
  );
}
