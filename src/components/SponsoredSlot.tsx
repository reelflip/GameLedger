import { ExternalLink } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { AffiliateLink, SponsoredListing } from '../types.ts';

interface SponsoredBannerProps {
  listing?: SponsoredListing;
  adsEnabled?: boolean;
  slotName: string;
  onNavigate?: (path: string) => void;
}

export function SponsoredSlot({
  listing,
  adsEnabled = true,
  slotName,
  onNavigate,
}: SponsoredBannerProps) {
  if (!adsEnabled || !listing) return null;

  const handleClick = () => {
    apiFetch('/api/monetization/track', {
      method: 'POST',
      body: JSON.stringify({ type: 'sponsored_click', id: listing.id }),
    }).catch(() => {});

    if (listing.targetUrl.startsWith('/') && onNavigate) {
      onNavigate(listing.targetUrl);
    } else if (listing.targetUrl.startsWith('http')) {
      window.open(listing.targetUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <aside
      aria-label={`Sponsored placement (${slotName})`}
      className="bg-[#111218] border border-white/[0.08] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="space-y-1 min-w-0">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="font-medium text-indigo-300">Sponsored</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{listing.sponsorName}</span>
        </div>
        <h4 className="font-display text-base font-semibold text-white truncate">
          {listing.headline}
        </h4>
        {listing.subtitle ? (
          <p className="text-sm text-slate-400 line-clamp-2">{listing.subtitle}</p>
        ) : null}
      </div>

      <button
        type="button"
        onClick={handleClick}
        className="shrink-0 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
      >
        <span>{listing.ctaLabel}</span>
        <ExternalLink className="w-3.5 h-3.5" />
      </button>
    </aside>
  );
}

interface AffiliateListProps {
  links: AffiliateLink[];
}

export function AffiliateSection({ links }: AffiliateListProps) {
  if (!links || links.length === 0) return null;

  return (
    <div className="bg-[#111218] border border-white/[0.08] rounded-xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-sm font-semibold text-white">
          Recommended Gear &amp; Store Editions
        </h3>
        <span className="text-xs text-slate-400">Affiliate Disclosure</span>
      </div>
      <div className="divide-y divide-white/[0.06]">
        {links.map((item) => (
          <a
            key={item.id}
            href={item.targetUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            onClick={() => {
              apiFetch('/api/monetization/track', {
                method: 'POST',
                body: JSON.stringify({ type: 'affiliate_click', id: item.id }),
              }).catch(() => {});
            }}
            className="py-2.5 flex items-center justify-between gap-3 group"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-200 group-hover:text-indigo-300 truncate transition-colors">
                {item.title}
              </p>
              <p className="text-xs text-slate-400">
                {item.partnerName} · {item.disclosureLabel}
              </p>
            </div>
            <div className="shrink-0 flex items-center gap-2 text-xs font-mono tabular-nums text-indigo-300">
              {item.priceDisplay ? <span>{item.priceDisplay}</span> : null}
              <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-300" />
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
