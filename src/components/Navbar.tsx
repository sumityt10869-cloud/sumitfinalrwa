import React from 'react';
import { Bookmark, Layers, Star, User } from 'lucide-react';
import { APP_ICON } from '../utils/helpers.ts';
import type { UserSession } from '../types.ts';

interface NavbarProps {
  currentTab: 'new' | 'wishlist' | 'favorites';
  onSelectTab: (tab: 'new' | 'wishlist' | 'favorites') => void;
  enrolledCount: number;
  favoriteCount: number;
  totalBatchCount: number;
  onGoHome: () => void;
  isInsideCourse: boolean;
  session: UserSession | null;
  onOpenLoginModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  onSelectTab,
  enrolledCount,
  favoriteCount,
  onGoHome,
  isInsideCourse,
  session,
  onOpenLoginModal
}) => {
  const displayLabel = session?.firstName?.trim() || 'Account';

  return (
    <header className="sticky top-0 z-40 w-full nav-glass">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 min-h-16 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {/* Brand Lockup */}
        <button
          type="button"
          onClick={onGoHome}
          className="flex items-center gap-2.5 sm:gap-3 text-left focus:outline-none whitespace-nowrap shrink-0 group"
        >
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl overflow-hidden bg-white/10 border border-amber-300/40 shadow-[0_3px_0_rgba(120,53,15,0.65),0_8px_18px_-6px_rgba(245,158,11,0.45)] shrink-0 transition-transform group-active:translate-y-0.5">
            <img
              src={APP_ICON}
              alt="Rojgar With Ankit"
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
          </div>
          <span className="font-heading font-bold text-sm sm:text-lg tracking-[0.08em] sm:tracking-[0.12em] text-[#fde68a] uppercase whitespace-nowrap shrink-0 drop-shadow-[0_2px_8px_rgba(251,191,36,0.28)]">
            Rojgar With Ankit
          </span>
        </button>

        {/* Right Sculpted 3D Controls */}
        <nav className="flex items-center flex-wrap justify-end gap-2 sm:gap-2.5 min-w-0">
          {!isInsideCourse && (
            <>
              <button
                type="button"
                onClick={() => onSelectTab(currentTab === 'favorites' ? 'new' : 'favorites')}
                className={`btn-3d px-3 sm:px-3.5 py-2 rounded-xl text-xs whitespace-nowrap shrink-0 ${
                  currentTab === 'favorites' ? 'btn-3d-amber' : 'btn-3d-slate'
                }`}
                title="Open Favourite Batches"
              >
                <Star
                  className={`w-3.5 h-3.5 shrink-0 ${
                    currentTab === 'favorites' || favoriteCount > 0
                      ? 'fill-current text-amber-200'
                      : ''
                  }`}
                />
                <span>{favoriteCount > 0 ? `Favourites (${favoriteCount})` : 'Favourites'}</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectTab(currentTab === 'wishlist' ? 'new' : 'wishlist')}
                className={`btn-3d px-3 sm:px-4 py-2 rounded-xl text-xs whitespace-nowrap shrink-0 ${
                  currentTab === 'wishlist' ? 'btn-3d-emerald' : 'btn-3d-blue'
                }`}
              >
                {currentTab === 'wishlist' ? (
                  <>
                    <Layers className="w-3.5 h-3.5 shrink-0" />
                    <span>All Batches</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-3.5 h-3.5 shrink-0" />
                    <span>{enrolledCount > 0 ? `My Batches (${enrolledCount})` : 'My Batches'}</span>
                  </>
                )}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onOpenLoginModal}
            className="btn-3d btn-3d-slate px-3 sm:px-3.5 py-2 rounded-xl text-xs whitespace-nowrap shrink-0"
          >
            <User className="w-3.5 h-3.5 shrink-0" />
            <span className="max-w-[104px] sm:max-w-[140px] truncate">
              {session ? displayLabel : 'Login'}
            </span>
          </button>
        </nav>
      </div>
    </header>
  );
};
