interface FooterProps {
  brandName: string;
  onNavigate: (path: string) => void;
}

export function Footer({ brandName, onNavigate }: FooterProps) {
  const categoryLinks = [
    { label: 'Best PC Games', path: '/categories/best-pc-games' },
    { label: 'Best Android Games', path: '/categories/best-android-games' },
    { label: 'Best Racing Games', path: '/categories/best-racing-games' },
    { label: 'Best Multiplayer Games', path: '/categories/best-multiplayer-games' },
    { label: 'Best Free Games', path: '/categories/best-free-games' },
    { label: 'Highest Rated Games', path: '/categories/highest-rated-games' },
  ];

  const legalLinks = [
    { label: 'About', path: '/about' },
    { label: 'Contact', path: '/contact' },
    { label: 'Privacy Policy', path: '/privacy' },
    { label: 'Terms', path: '/terms' },
    { label: 'Community Guidelines', path: '/guidelines' },
  ];

  return (
    <footer className="border-t border-white/[0.08] bg-[#09090D] mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="font-display text-lg font-bold text-white cursor-pointer"
            >
              {brandName}
            </button>
            <p className="text-sm text-slate-400 leading-relaxed max-w-sm">
              Independent community-driven video game ratings and reviews across PC, console,
              mobile, and browser platforms. All scores come directly from players.
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-300 tracking-wide">
              Curated Categories
            </h3>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-slate-400">
              {categoryLinks.map((link) => (
                <li key={link.path}>
                  <button
                    type="button"
                    onClick={() => onNavigate(link.path)}
                    className="hover:text-white transition-colors text-left cursor-pointer"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-300 tracking-wide">
              Platform &amp; Governance
            </h3>
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-400">
              {legalLinks.map((link) => (
                <li key={link.path}>
                  <button
                    type="button"
                    onClick={() => onNavigate(link.path)}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
            <p className="text-xs text-slate-500 pt-2">
              Guest ratings are labelled as unverified ownership. Sponsored and affiliate
              placements never influence community scores.
            </p>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>&copy; {new Date().getFullYear()} {brandName}. Community Game Review Platform.</p>
          <a href="/sitemap.xml" className="hover:text-slate-300 transition-colors">
            XML Sitemap
          </a>
        </div>
      </div>
    </footer>
  );
}
