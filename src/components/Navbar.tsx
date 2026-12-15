import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AppView, AuthUser } from '../types/grievance';

interface NavbarProps {
  currentView: AppView;
  user: AuthUser | null;
  onNavigate: (view: AppView, opts?: { dashboardTab?: 'list' | 'new' | 'profile' }) => void;
  onLogout: () => void;
}

export function Navbar({ currentView, user, onNavigate, onLogout }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (
    view: AppView,
    opts?: { dashboardTab?: 'list' | 'new' | 'profile' },
  ) => {
    setMobileOpen(false);
    onNavigate(view, opts);
  };

  const linkClass = (active: boolean) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
      active
        ? 'text-slate-900 border-blue-700'
        : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Smart Grievance
        </button>

        {/* Zone 2: 4 concise single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7"
        >
          <button
            type="button"
            onClick={() => handleNav('home')}
            className={`${linkClass(currentView === 'home')} cursor-pointer`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => handleNav('track')}
            className={`${linkClass(currentView === 'track')} cursor-pointer`}
          >
            Track Status
          </button>
          <button
            type="button"
            onClick={() => handleNav('submit')}
            className={`${linkClass(currentView === 'submit')} cursor-pointer`}
          >
            File Complaint
          </button>
          {user ? (
            <button
              type="button"
              onClick={() =>
                handleNav(user.role === 'admin' ? 'admin' : 'dashboard', {
                  dashboardTab: 'list',
                })
              }
              className={`${linkClass(
                currentView === 'dashboard' || currentView === 'admin',
              )} cursor-pointer`}
            >
              {user.role === 'admin' ? 'Admin Portal' : 'My Dashboard'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className={`${linkClass(currentView === 'admin')} cursor-pointer`}
            >
              Admin Portal
            </button>
          )}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="hidden md:flex items-center shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('auth')}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>

        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="md:hidden inline-flex items-center justify-center h-11 w-11 text-slate-700 hover:text-slate-900 rounded-md cursor-pointer"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2">
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="block w-full text-left px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 rounded-md"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => handleNav('track')}
            className="block w-full text-left px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 rounded-md"
          >
            Track Status
          </button>
          <button
            type="button"
            onClick={() => handleNav('submit')}
            className="block w-full text-left px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 rounded-md"
          >
            File Complaint
          </button>
          {user ? (
            <button
              type="button"
              onClick={() =>
                handleNav(user.role === 'admin' ? 'admin' : 'dashboard', {
                  dashboardTab: 'list',
                })
              }
              className="block w-full text-left px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 rounded-md"
            >
              {user.role === 'admin' ? 'Admin Portal' : 'My Dashboard'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className="block w-full text-left px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 rounded-md"
            >
              Admin Portal
            </button>
          )}
          <div className="pt-2 border-t border-slate-200">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onLogout();
                }}
                className="w-full px-4 py-2.5 text-sm font-medium text-slate-800 border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Sign Out ({user.name})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNav('auth')}
                className="w-full px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Sign In / Register
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
