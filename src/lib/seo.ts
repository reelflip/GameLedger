import { BRAND_CONFIG } from '../config/brand.ts';

interface SeoInput {
  title: string;
  description: string;
  path?: string;
  image?: string | null;
  structuredData?: Record<string, unknown> | null;
}

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function updatePageSeo({ title, description, path, image, structuredData }: SeoInput) {
  document.title = title;

  const origin = window.location.origin;
  const canonicalUrl = `${origin}${path || window.location.pathname}`;

  setMetaTag('name', 'description', description);
  setMetaTag('property', 'og:title', title);
  setMetaTag('property', 'og:description', description);
  setMetaTag('property', 'og:url', canonicalUrl);
  setMetaTag('name', 'twitter:title', title);
  setMetaTag('name', 'twitter:description', description);

  if (image) {
    const absImage = image.startsWith('http') ? image : `${origin}${image}`;
    setMetaTag('property', 'og:image', absImage);
    setMetaTag('name', 'twitter:image', absImage);
  }

  let canonical = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', canonicalUrl);

  const ldId = 'gameledger-jsonld';
  let script = document.getElementById(ldId) as HTMLScriptElement | null;
  if (structuredData) {
    if (!script) {
      script = document.createElement('script');
      script.id = ldId;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(structuredData);
  } else if (script) {
    script.remove();
  }

  // Optional GA4 page_view when VITE_GA4_MEASUREMENT_ID is configured
  const w = window as unknown as { gtag?: (...args: unknown[]) => void };
  if (BRAND_CONFIG.ga4MeasurementId && typeof w.gtag === 'function') {
    w.gtag('event', 'page_view', { page_path: path || window.location.pathname, page_title: title });
  }
}
