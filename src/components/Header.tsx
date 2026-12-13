import { useState } from 'react';
import { Menu, Search, Shield, User, X } from 'lucide-react';
import type { UserProfile } from '../types.ts';

interface HeaderProps {
  brandName: string;
  currentPath: string;
  user: UserProfile | null;
  onNavigate: (path: string) => void;
  onOpenSearch: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
}

export function Header({
  brandName,
  currentPath,
  user,
  onNavigate,
  onOpenSearch,
  onOpenAuth,
  onSignOut,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const navItems = [
    { label: 'Discover', path: '/discover' },
    { label: 'Top Rated', path: '/discover?sort=top_rated' },
    { label: 'Lists', path: '/lists' },
    { label: 'New Releases', path: '/discover?sort=newest' },
    { label: 'Compare', path: '/compare' },
  ];

  const handleNav = (path: string) => {
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
    onNavigate(path);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#09090D]/90 backdrop-blur-md border-b border-white/[0.08]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand wordmark */}
        <button
          type="button"
          onClick={() => handleNav('/')}
          className="font-display text-lg font-bold tracking-tight text-white hover:text-indigo-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {brandName}
        </button>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-300"
        >
          {navItems.map((item) => {
            const isActive =
              item.path === currentPath ||
              (item.path === '/discover' && currentPath.startsWith('/discover')) ||
              (item.path === '/lists' && currentPath.startsWith('/lists'));
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNav(item.path)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-white border-indigo-500'
                    : 'border-transparent text-slate-300 hover:text-white hover:border-white/30'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Search trigger & primary account action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search games"
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 bg-[#111218] border border-white/[0.08] rounded-lg hover:border-white/20 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden sm:inline">Search</span>
          </button>

          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((o) => !o)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-[#161822] border border-white/[0.1] rounded-lg hover:border-indigo-500/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <User className="w-3.5 h-3.5 text-indigo-400" />
                <span className="max-w-[110px] truncate">{user.displayName}</span>
              </button>

              {accountMenuOpen ? (
                <div className="absolute right-0 mt-2 w-52 bg-[#111218] border border-white/[0.1] rounded-xl shadow-xl py-1.5 z-50">
                  <button
                    type="button"
                    onClick={() => handleNav('/profile')}
                    className="w-full text-left px-4 py-2 text-sm text-slate-200 hover:bg-white/[0.06] cursor-pointer"
                  >
                    Reviewer Profile
                  </button>
                  {user.role === 'admin' ? (
                    <button
                      type="button"
                      onClick={() => handleNav('/admin')}
                      className="w-full text-left px-4 py-2 text-sm text-indigo-300 hover:bg-white/[0.06] flex items-center gap-2 cursor-pointer"
                    >
                      <Shield className="w-3.5 h-3.5" />
                      <span>Admin Console</span>
                    </button>
                  ) : null}
                  <div className="my-1 border-t border-white/[0.08]" />
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onSignOut();
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileMenuOpen((o) => !o)}
            className="lg:hidden p-2 text-slate-300 hover:text-white cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen ? (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden border-t border-white/[0.08] bg-[#0D0E14] px-4 py-3 flex flex-col gap-1"
        >
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleNav(item.path)}
              className="w-full text-left px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/[0.05] rounded-lg cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </nav>
      ) : null}
    </header>
  );
}
