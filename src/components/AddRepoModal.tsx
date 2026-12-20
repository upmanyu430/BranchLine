import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  Search,
  Star,
  User,
  X,
} from 'lucide-react';
import { fetchUserRepos, validateRepo } from '../lib/githubApi';
import { formatCompact, formatRelativeTime } from '../lib/format';
import type { UserRepoOption, WatchedRepo } from '../types/github';

interface AddRepoModalProps {
  open: boolean;
  onClose: () => void;
  existingWatchlist: WatchedRepo[];
  onAddRepo: (owner: string, repo: string) => boolean;
  onAddManyRepos: (repos: Array<{ owner: string; repo: string }>) => number;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export function AddRepoModal({
  open,
  onClose,
  existingWatchlist,
  onAddRepo,
  onAddManyRepos,
  onNotify,
}: AddRepoModalProps) {
  const [mode, setMode] = useState<'single' | 'user'>('single');
  const [repoInput, setRepoInput] = useState('');
  const [singleLoading, setSingleLoading] = useState(false);
  const [singleError, setSingleError] = useState<string | null>(null);

  const [usernameInput, setUsernameInput] = useState('');
  const [userLoading, setUserLoading] = useState(false);
  const [userError, setUserError] = useState<string | null>(null);
  const [userRepos, setUserRepos] = useState<UserRepoOption[]>([]);
  const [selectedNames, setSelectedNames] = useState<Set<string>>(new Set());
  const [repoFilter, setRepoFilter] = useState('');

  if (!open) return null;

  const existingSet = new Set(existingWatchlist.map((r) => r.fullName.toLowerCase()));

  async function handleSingleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const value = repoInput.trim();
    if (!value) return;
    setSingleError(null);
    setSingleLoading(true);
    try {
      const info = await validateRepo(value);
      const added = onAddRepo(info.owner, info.repo);
      if (added) {
        onNotify(`Added ${info.fullName}`);
        setRepoInput('');
        onClose();
      } else {
        setSingleError(`${info.fullName} is already in your dashboard.`);
      }
    } catch (err) {
      setSingleError(err instanceof Error ? err.message : 'Unable to verify repository.');
    } finally {
      setSingleLoading(false);
    }
  }

  async function handleUserSearch(e: React.FormEvent) {
    e.preventDefault();
    const username = usernameInput.trim().replace(/^@/, '');
    if (!username) return;
    setUserError(null);
    setUserLoading(true);
    setUserRepos([]);
    setSelectedNames(new Set());
    try {
      const res = await fetchUserRepos(username);
      if (res.repos.length === 0) {
        setUserError(`No public repositories found for "${username}".`);
      } else {
        setUserRepos(res.repos);
      }
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Could not fetch repositories.');
    } finally {
      setUserLoading(false);
    }
  }

  function toggleSelected(fullName: string) {
    setSelectedNames((prev) => {
      const next = new Set(prev);
      if (next.has(fullName)) next.delete(fullName);
      else next.add(fullName);
      return next;
    });
  }

  function handleBulkImport() {
    const picks = userRepos
      .filter((r) => selectedNames.has(r.fullName))
      .map((r) => ({ owner: r.owner, repo: r.repo }));
    if (picks.length === 0) return;
    const count = onAddManyRepos(picks);
    onNotify(`Imported ${count} ${count === 1 ? 'repository' : 'repositories'}`);
    setSelectedNames(new Set());
    setUserRepos([]);
    setUsernameInput('');
    onClose();
  }

  const filteredUserRepos = userRepos.filter((r) => {
    const q = repoFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      r.repo.toLowerCase().includes(q) ||
      (r.description || '').toLowerCase().includes(q) ||
      (r.language || '').toLowerCase().includes(q)
    );
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-repo-title"
    >
      <div
        className="fixed inset-0 bg-black/65"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="nb-surface relative z-10 w-full max-w-lg">
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[#111111] bg-[#D8FF3E] px-5 py-4 text-[#111111] dark:border-[#EAE4D7]">
          <div>
            <h2 id="add-repo-title" className="text-lg font-extrabold tracking-tight">
              Add repository
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#111111]/80">
              Connect any public GitHub repository or import from a profile.
            </p>
          </div>
          <button
            onClick={onClose}
            className="border-2 border-[#111111] bg-white p-1.5 text-[#111111] shadow-[2px_2px_0px_0px_#111111] hover:translate-x-[-1px] hover:translate-y-[-1px] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
            aria-label="Close modal"
          >
            <X className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>

        {/* Mode segmented switch */}
        <div className="px-5 pt-4">
          <div className="inline-flex border-2 border-[#111111] bg-[#F4F0E6] dark:border-[#EAE4D7] dark:bg-[#101010]">
            <button
              type="button"
              onClick={() => setMode('single')}
              className={`px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap border-r-2 border-[#111111] dark:border-[#EAE4D7] ${
                mode === 'single'
                  ? 'bg-[#111111] text-[#F4F0E8] dark:bg-[#D8FF3E] dark:text-[#111111]'
                  : 'text-[#111111] hover:bg-white dark:text-[#EAE4D7] dark:hover:bg-[#1F1F1F]'
              }`}
            >
              Repository URL
            </button>
            <button
              type="button"
              onClick={() => setMode('user')}
              className={`px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                mode === 'user'
                  ? 'bg-[#111111] text-[#F4F0E8] dark:bg-[#D8FF3E] dark:text-[#111111]'
                  : 'text-[#111111] hover:bg-white dark:text-[#EAE4D7] dark:hover:bg-[#1F1F1F]'
              }`}
            >
              Import by username
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5">
          {mode === 'single' ? (
            <form onSubmit={handleSingleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="repo-slug-input"
                  className="block text-xs font-bold text-[#111111] dark:text-[#F4F0E8] mb-1.5"
                >
                  GitHub repository
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#525252] dark:text-[#A3A3A3] stroke-[2.5]"
                    aria-hidden="true"
                  />
                  <input
                    id="repo-slug-input"
                    type="text"
                    value={repoInput}
                    onChange={(e) => {
                      setRepoInput(e.target.value);
                      if (singleError) setSingleError(null);
                    }}
                    placeholder="owner/repo or https://github.com/owner/repo"
                    autoFocus
                    className="nb-input w-full pl-9 pr-3 py-2.5 text-sm font-medium placeholder:text-[#737373]"
                  />
                </div>
                <p className="mt-2 text-xs text-[#525252] dark:text-[#A3A3A3]">
                  Examples: <span className="font-mono font-bold">facebook/react</span> ·{' '}
                  <span className="font-mono font-bold">vercel/next.js</span>
                </p>
              </div>

              {singleError && (
                <div className="flex items-start gap-2 border-2 border-[#111111] bg-[#FFE4E6] px-3 py-2.5 text-xs font-bold text-[#9F1239] dark:border-[#FB7185] dark:bg-[#2A1215] dark:text-[#FDA4AF]">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 stroke-[2.5]" aria-hidden="true" />
                  <span>{singleError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="nb-btn bg-white px-4 py-2 text-xs font-bold text-[#111111] dark:bg-[#1A1A1A] dark:text-[#F4F0E8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={singleLoading || !repoInput.trim()}
                  className="nb-btn inline-flex items-center gap-1.5 bg-[#2563EB] px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
                >
                  {singleLoading && <Loader2 className="h-3.5 w-3.5 animate-spin stroke-[2.5]" />}
                  <span>Verify and add</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <form onSubmit={handleUserSearch} className="flex items-center gap-2.5">
                <div className="relative flex-1">
                  <User
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#525252] dark:text-[#A3A3A3] stroke-[2.5]"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={usernameInput}
                    onChange={(e) => {
                      setUsernameInput(e.target.value);
                      if (userError) setUserError(null);
                    }}
                    placeholder="GitHub username or org (e.g. vitejs)"
                    autoFocus
                    className="nb-input w-full pl-9 pr-3 py-2 text-sm font-medium placeholder:text-[#737373]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={userLoading || !usernameInput.trim()}
                  className="nb-btn inline-flex items-center gap-1.5 bg-[#111111] px-4 py-2 text-xs font-bold text-[#F4F0E8] disabled:opacity-60 dark:bg-[#D8FF3E] dark:text-[#111111] whitespace-nowrap shrink-0"
                >
                  {userLoading && <Loader2 className="h-3.5 w-3.5 animate-spin stroke-[2.5]" />}
                  <span>Load repos</span>
                </button>
              </form>

              {userError && (
                <div className="flex items-start gap-2 border-2 border-[#111111] bg-[#FFE4E6] px-3 py-2.5 text-xs font-bold text-[#9F1239] dark:border-[#FB7185] dark:bg-[#2A1215] dark:text-[#FDA4AF]">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 stroke-[2.5]" aria-hidden="true" />
                  <span>{userError}</span>
                </div>
              )}

              {userRepos.length === 0 && (
                <div className="flex items-center justify-end pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="nb-btn bg-white px-4 py-2 text-xs font-bold text-[#111111] dark:bg-[#1A1A1A] dark:text-[#F4F0E8]"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {userRepos.length > 0 && (
                <>
                  <input
                    type="text"
                    value={repoFilter}
                    onChange={(e) => setRepoFilter(e.target.value)}
                    placeholder="Filter loaded repositories…"
                    className="nb-input w-full px-3 py-2 text-xs font-medium placeholder:text-[#737373]"
                  />

                  <ul className="max-h-60 divide-y-2 divide-[#111111] overflow-y-auto border-2 border-[#111111] dark:divide-[#EAE4D7] dark:border-[#EAE4D7]">
                    {filteredUserRepos.map((r) => {
                      const alreadyAdded = existingSet.has(r.fullName.toLowerCase());
                      const checked = selectedNames.has(r.fullName);
                      return (
                        <li key={r.fullName}>
                          <button
                            type="button"
                            disabled={alreadyAdded}
                            onClick={() => toggleSelected(r.fullName)}
                            className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors ${
                              alreadyAdded
                                ? 'opacity-50 cursor-not-allowed bg-[#F4F0E6] dark:bg-[#141414]'
                                : checked
                                  ? 'bg-[#D8FF3E] text-[#111111]'
                                  : 'bg-white hover:bg-[#F4F0E6] dark:bg-[#1A1A1A] dark:hover:bg-[#242424]'
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span
                                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border-2 border-[#111111] dark:border-[#EAE4D7] ${
                                  alreadyAdded || checked
                                    ? 'bg-[#111111] text-[#D8FF3E]'
                                    : 'bg-white dark:bg-[#141414]'
                                }`}
                              >
                                {(alreadyAdded || checked) && <Check className="h-3 w-3 stroke-[3]" />}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 text-xs font-bold">
                                  <span className="truncate font-mono">{r.repo}</span>
                                  {alreadyAdded && (
                                    <span className="text-[11px] font-normal opacity-70">
                                      Added
                                    </span>
                                  )}
                                </div>
                                {r.description && (
                                  <p className="mt-0.5 truncate text-[11px] opacity-75">
                                    {r.description}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="shrink-0 flex items-center gap-2 text-[11px] font-mono tabular-nums opacity-80">
                              {r.language && <span>{r.language}</span>}
                              <span className="inline-flex items-center gap-0.5">
                                <Star className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                                {formatCompact(r.stars)}
                              </span>
                              <span className="hidden sm:inline">{formatRelativeTime(r.pushedAt)}</span>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="flex items-center justify-between pt-1">
                    <span className="font-mono text-xs font-bold text-[#111111] dark:text-[#F4F0E8] tabular-nums">
                      {selectedNames.size} selected
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={onClose}
                        className="nb-btn bg-white px-4 py-2 text-xs font-bold text-[#111111] dark:bg-[#1A1A1A] dark:text-[#F4F0E8]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={selectedNames.size === 0}
                        onClick={handleBulkImport}
                        className="nb-btn bg-[#2563EB] px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
                      >
                        Import selected
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
