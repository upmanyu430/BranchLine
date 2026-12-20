import { ChevronRight, Menu, Plus, RefreshCw } from 'lucide-react';

interface TopBarProps {
  selectedRepo: { owner: string; repo: string } | null;
  onSelectOverview: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  onOpenAddModal: () => void;
  onOpenMobileMenu: () => void;
}

export function TopBar({
  selectedRepo,
  onSelectOverview,
  onRefresh,
  refreshing,
  onOpenAddModal,
  onOpenMobileMenu,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b-2 border-[#111111] bg-[#FFFDF8] px-4 sm:px-6">
      {/* Left: Mobile drawer button + contextual breadcrumb */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          onClick={onOpenMobileMenu}
          className="lg:hidden nb-btn bg-white text-[#111111] p-1.5"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5 stroke-[2.5]" />
        </button>

        <nav className="flex min-w-0 items-center gap-1.5 text-sm overflow-hidden" aria-label="Breadcrumb">
          {selectedRepo ? (
            <>
              <button
                onClick={onSelectOverview}
                className="hidden sm:inline font-bold text-[#525252] hover:text-[#111111] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Repositories
              </button>
              <ChevronRight className="hidden sm:block h-4 w-4 text-[#111111] stroke-[2.5] shrink-0" aria-hidden="true" />
              <span className="hidden md:inline font-mono font-medium text-[#525252] truncate max-w-[140px]">
                {selectedRepo.owner}
              </span>
              <ChevronRight className="hidden md:block h-4 w-4 text-[#111111] stroke-[2.5] shrink-0" aria-hidden="true" />
              <span className="font-mono font-bold text-[#111111] truncate">
                {selectedRepo.repo}
              </span>
            </>
          ) : (
            <span className="text-base font-extrabold tracking-tight text-[#111111] whitespace-nowrap">
              Overview
            </span>
          )}
        </nav>
      </div>

      {/* Right: Concise primary actions */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          onClick={onRefresh}
          disabled={refreshing}
          className="nb-btn inline-flex items-center gap-1.5 bg-white px-3.5 py-2 text-xs font-bold text-[#111111] disabled:opacity-60 whitespace-nowrap shrink-0"
          title="Refresh data from GitHub"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 stroke-[2.5] ${refreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">{refreshing ? 'Refreshing' : 'Refresh'}</span>
        </button>

        <button
          onClick={onOpenAddModal}
          className="nb-btn inline-flex items-center gap-1.5 bg-[#2563EB] px-4 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
          <span>Add repository</span>
        </button>
      </div>
    </header>
  );
}
