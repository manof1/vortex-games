/**
 * Utility functions to filter out non-functional, clutter, ad-heavy, or permanently blocked sources
 * such as riotpixels.com / riotpixels.net (screenshots) and thezukostore.com (excessive ads).
 */

export const BLOCKED_SOURCE_DOMAINS = [
  'thezukostore.com',
  'thezukostore',
  'zukostore'
] as const;

export function isBlockedSourceText(value?: string | null): boolean {
  if (!value) return false;
  const lower = String(value).toLowerCase();
  return BLOCKED_SOURCE_DOMAINS.some(domain => lower.includes(domain));
}

export function isBlockedSourceLink(dl?: { url?: string; label?: string; hostName?: string } | null): boolean {
  if (!dl) return false;
  return (
    isBlockedSourceText(dl.url) ||
    isBlockedSourceText(dl.label) ||
    isBlockedSourceText(dl.hostName)
  );
}

export function isBlockedSourceGame(game?: {
  id?: string;
  sourceOrigin?: string;
  source_origin?: string;
  originalTrackerUrl?: string;
  repackInfo?: { repacker?: string };
  repacker?: string;
} | null): boolean {
  if (!game) return false;
  const id = String(game.id || '').toLowerCase();
  if (/^zuko-(ps[1-5]|psp|vita)-/i.test(id)) return true;

  const source = game.sourceOrigin || game.source_origin || '';
  const repacker = game.repackInfo?.repacker || game.repacker || '';
  // Preserve multi-source Tapochek/FitGirl releases while blocking pure ZukoStore entries
  if (isBlockedSourceText(source) && !repacker.toLowerCase().includes('tapochek') && !repacker.toLowerCase().includes('fitgirl')) {
    return true;
  }
  return isBlockedSourceText(game.originalTrackerUrl) && !repacker.toLowerCase().includes('tapochek');
}

export function isRiotPixelsLink(dl?: { url?: string; label?: string; hostName?: string } | null): boolean {
  if (!dl) return false;
  const u = (dl.url || '').toLowerCase();
  const l = (dl.label || '').toLowerCase();
  const h = (dl.hostName || '').toLowerCase();

  return (
    u.includes('riotpixels') ||
    l.includes('riot pixels') ||
    l.includes('riotpixels') ||
    h.includes('riot pixels') ||
    h.includes('riotpixels')
  );
}

export function filterOutRiotPixels<T extends { url?: string; label?: string; hostName?: string }>(links: T[] = []): T[] {
  if (!Array.isArray(links)) return [];
  return links.filter(link => !isRiotPixelsLink(link) && !isBlockedSourceLink(link));
}

export const filterOutBlockedLinks = filterOutRiotPixels;
