export interface BrandConfig {
  name: string;
  tagline: string;
  supportEmail: string;
  ga4MeasurementId: string;
}

export const BRAND_CONFIG: BrandConfig = {
  name:
    (typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_BRAND_NAME) ||
    'GameLedger',
  tagline: 'Discover Games. Share Opinions. Find Your Next Favourite.',
  supportEmail: 'editorial@gameledger.example',
  ga4MeasurementId:
    (typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_GA4_MEASUREMENT_ID) ||
    '',
};
