import { createClient } from '@supabase/supabase-js';

interface VercelRequest {
  method?: string;
  query: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  setHeader: (name: string, value: string) => void;
  json: (data: any) => void;
  end: (chunk?: any) => void;
}

export interface UpcomingReleaseItem {
  id: string;
  title: string;
  isoDate: string | null; // YYYY-MM-DD when exact day is known
  monthKey: string | null; // YYYY-MM when month/day is known
  dateLabel: string; // Human-readable PT-BR date label
  isExactDate: boolean;
  platforms: string[];
  genres: string[];
  summary: string;
  developer: string;
  publisher: string;
  coverUrl: string;
  sourceUrl: string;
  sources: string[];
  catalogGameId?: string;
  catalogSlug?: string;
}

const DEFAULT_SUPABASE_URL = 'https://vcegxjfqmufdmyrhufan.supabase.co';
const DEFAULT_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZjZWd4amZxbXVmZG15cmh1ZmFuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEzMjgzOTAsImV4cCI6MjEwNjkwNDM5MH0.t-QVE78O6Clb4KKo8hhb1iXnIxXqhnxZgIoMK3D6Tdw';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const WIKI_UA = 'VortexGamesBot/1.0 (https://vortex-games-seven.vercel.app)';

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour auto-refresh

const ALLOWED_SOURCE_HOSTS = new Set([
  'www.metacritic.com',
  'metacritic.com',
  'store.steampowered.com',
  'en.wikipedia.org'
]);

const ALLOWED_IMAGE_HOSTS = new Set([
  'www.metacritic.com',
  'shared.fastly.steamstatic.com',
  'shared.akamai.steamstatic.com',
  'steamcdn-a.akamaihd.net',
  'cdn.akamai.steamstatic.com',
  'store.steampowered.com',
  'upload.wikimedia.org',
  'images.igdb.com'
]);

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  janeiro: 1,
  feb: 2,
  february: 2,
  fev: 2,
  fevereiro: 2,
  mar: 3,
  march: 3,
  'março': 3,
  marco: 3,
  apr: 4,
  april: 4,
  abr: 4,
  abril: 4,
  may: 5,
  mai: 5,
  maio: 5,
  jun: 6,
  june: 6,
  junho: 6,
  jul: 7,
  july: 7,
  julho: 7,
  aug: 8,
  august: 8,
  ago: 8,
  agosto: 8,
  sep: 9,
  sept: 9,
  september: 9,
  set: 9,
  setembro: 9,
  oct: 10,
  october: 10,
  out: 10,
  outubro: 10,
  nov: 11,
  november: 11,
  novembro: 11,
  dec: 12,
  december: 12,
  dez: 12,
  dezembro: 12
};

const PT_MONTH_SHORT = [
  '',
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez'
];

function getQueryParam(req: VercelRequest, key: string): string {
  const val = req.query?.[key];
  if (Array.isArray(val)) return String(val[0] || '');
  return typeof val === 'string' ? val : '';
}

function getSupabaseClient() {
  const url =
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    DEFAULT_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    DEFAULT_ANON_KEY;
  return createClient(url, key);
}

function decodeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—');
}

function cleanText(raw: string, maxLen = 220): string {
  return decodeHtml(raw)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function normalizeTitleKey(title: string): string {
  return cleanText(title, 180)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[:\-–—'’".,!?™®©]/g, ' ')
    .replace(/\b(edition|definitive|remastered|complete|deluxe)\b/g, ' ')
    .replace(/\s+/g, '')
    .trim();
}

function sanitizeSafeUrl(raw: string, allowedHosts: Set<string>): string {
  try {
    const u = new URL(decodeHtml(raw).trim());
    if (u.protocol !== 'https:') return '';
    if (!allowedHosts.has(u.hostname.toLowerCase())) return '';
    return u.toString();
  } catch {
    return '';
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseReleaseDate(
  rawDate: string,
  fallbackYear?: number
): { isoDate: string | null; monthKey: string | null; dateLabel: string; isExactDate: boolean } {
  const txt = cleanText(rawDate, 80)
    .replace(/\((?:WW|NA|EU|JP|PAL|Global)\)/gi, '')
    .trim();

  if (!txt || /^(?:tba|tbd|unknown|to be announced|em breve|a definir|coming soon)$/i.test(txt)) {
    return { isoDate: null, monthKey: null, dateLabel: 'Em breve', isExactDate: false };
  }

  // Pattern 1: "15 dez. 2026" / "15 de dez. de 2026" / "15 December 2026"
  const ptOrDayFirst = txt.match(/^(\d{1,2})\s+(?:de\s+)?([a-zçãõáéíóú]+)\.?(?:\s+(?:de\s+)?(\d{4}))?/i);
  if (ptOrDayFirst) {
    const day = Number(ptOrDayFirst[1]);
    const monthToken = ptOrDayFirst[2].toLowerCase().replace('.', '');
    const month = MONTH_MAP[monthToken];
    const year = ptOrDayFirst[3] ? Number(ptOrDayFirst[3]) : fallbackYear;
    if (month && year && day >= 1 && day <= 31) {
      return {
        isoDate: `${year}-${pad2(month)}-${pad2(day)}`,
        monthKey: `${year}-${pad2(month)}`,
        dateLabel: `${pad2(day)} ${PT_MONTH_SHORT[month]} ${year}`,
        isExactDate: true
      };
    }
  }

  // Pattern 2: "Dec 16, 2026" / "December 16, 2026" / "December 16"
  const monthFirst = txt.match(/^([a-zçãõáéíóú]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?/i);
  if (monthFirst) {
    const monthToken = monthFirst[1].toLowerCase().replace('.', '');
    const month = MONTH_MAP[monthToken];
    const day = Number(monthFirst[2]);
    const year = monthFirst[3] ? Number(monthFirst[3]) : fallbackYear;
    if (month && year && day >= 1 && day <= 31) {
      return {
        isoDate: `${year}-${pad2(month)}-${pad2(day)}`,
        monthKey: `${year}-${pad2(month)}`,
        dateLabel: `${pad2(day)} ${PT_MONTH_SHORT[month]} ${year}`,
        isExactDate: true
      };
    }
  }

  // Pattern 3: Month + Year ("jan. 2027", "May 2027", "December")
  const monthOnly = txt.match(/^([a-zçãõáéíóú]+)\.?(?:\s+(?:de\s+)?(\d{4}))?$/i);
  if (monthOnly) {
    const month = MONTH_MAP[monthOnly[1].toLowerCase().replace('.', '')];
    const year = monthOnly[2] ? Number(monthOnly[2]) : fallbackYear;
    if (month && year) {
      return {
        isoDate: null,
        monthKey: `${year}-${pad2(month)}`,
        dateLabel: `${PT_MONTH_SHORT[month]} ${year}`,
        isExactDate: false
      };
    }
  }

  // Pattern 4: Quarter + Year ("Q1 2027", "T2 2027", "Q4")
  const quarter = txt.match(/^(Q|T)([1-4])(?:\s*(\d{4}))?/i);
  if (quarter) {
    const year = quarter[3] ? Number(quarter[3]) : fallbackYear;
    return {
      isoDate: null,
      monthKey: null,
      dateLabel: year ? `${quarter[2]}º Trim ${year}` : `${quarter[2]}º Trim`,
      isExactDate: false
    };
  }

  // Pattern 5: Year only ("2027")
  const yearOnly = txt.match(/^(202\d)$/);
  if (yearOnly) {
    return { isoDate: null, monthKey: null, dateLabel: yearOnly[1], isExactDate: false };
  }

  return { isoDate: null, monthKey: null, dateLabel: txt, isExactDate: false };
}

function mapMetacriticPlatforms(iconTokens: string[], fallbackPlatform: string): string[] {
  const out = new Set<string>();
  for (const tok of iconTokens) {
    const low = tok.toLowerCase();
    if (low.includes('pc')) out.add('PC');
    else if (low.includes('ps5')) out.add('PS5');
    else if (low.includes('ps4')) out.add('PS4');
    else if (low.includes('switch2')) out.add('Switch 2');
    else if (low.includes('switch')) out.add('Switch');
    else if (low.includes('xboxx') || low.includes('series')) out.add('Xbox Series X|S');
    else if (low.includes('xboxone')) out.add('Xbox One');
  }
  if (out.size === 0 && fallbackPlatform) {
    out.add(fallbackPlatform);
  }
  return [...out];
}

function mapWikiPlatforms(raw: string): string[] {
  const out = new Set<string>();
  const tokens = cleanText(raw, 120)
    .split(/[,/]+/)
    .map(s => s.trim().toUpperCase())
    .filter(Boolean);

  for (const t of tokens) {
    if (t === 'WIN' || t === 'PC' || t === 'WINDOWS') out.add('PC');
    else if (t === 'PS5') out.add('PS5');
    else if (t === 'PS4') out.add('PS4');
    else if (t === 'NS2') out.add('Switch 2');
    else if (t === 'NS' || t === 'SWITCH') out.add('Switch');
    else if (t === 'XBX/S' || t === 'XSX' || t === 'XBSX') out.add('Xbox Series X|S');
    else if (t === 'XBO') out.add('Xbox One');
    else if (t === 'OSX' || t === 'MAC') out.add('Mac');
    else if (t === 'LIN' || t === 'LINUX') out.add('Linux');
    else if (t === 'IOS' || t === 'DROID') out.add('Mobile');
  }
  return [...out];
}

async function fetchMetacriticFeed(slug: string, fallbackPlatform: string): Promise<UpcomingReleaseItem[]> {
  try {
    const res = await fetch(`https://www.metacritic.com/browse/games/release-date/coming-soon/${slug}/date/`, {
      headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html' },
      signal: AbortSignal.timeout(9000)
    });
    if (!res.ok) return [];
    const html = await res.text();
    const blocks = html.split('data-testid="filter-results"').slice(1);
    const items: UpcomingReleaseItem[] = [];

    for (const block of blocks) {
      const snippet = block.slice(0, 4200);
      const href = snippet.match(/href="(\/game\/[^"/]+\/)"/i)?.[1] || '';
      const rawTitle =
        snippet.match(/data-testid="product-title"[^>]*>(?:<!--.*?-->|\s)*<span>([^<]+)<\/span>/i)?.[1] || '';
      const title = cleanText(rawTitle, 120);
      if (!title || !href) continue;

      const rawDate = snippet.match(/uppercase mb-1">\s*<span>([^<]+)<\/span>/i)?.[1] || '';
      const parsedDate = parseReleaseDate(rawDate);

      const rawSummary =
        snippet.match(/line-clamp-2[^>]*>\s*<span>([\s\S]*?)<\/span>/i)?.[1] || '';
      const summary = cleanText(rawSummary, 240);

      const rawImg =
        snippet.match(/<img[^>]+src="(https:\/\/www\.metacritic\.com\/a\/img\/[^"]+)"/i)?.[1] || '';
      const coverUrl = sanitizeSafeUrl(rawImg, ALLOWED_IMAGE_HOSTS);

      const iconTokens = [...snippet.matchAll(/i-mc-platform:([a-z0-9_-]+)/gi)].map(m => m[1]);
      const platforms = mapMetacriticPlatforms(iconTokens, fallbackPlatform);
      const sourceUrl = sanitizeSafeUrl(`https://www.metacritic.com${href}`, ALLOWED_SOURCE_HOSTS);

      items.push({
        id: `mc-${normalizeTitleKey(title)}`,
        title,
        isoDate: parsedDate.isoDate,
        monthKey: parsedDate.monthKey,
        dateLabel: parsedDate.dateLabel,
        isExactDate: parsedDate.isExactDate,
        platforms,
        genres: [],
        summary,
        developer: '',
        publisher: '',
        coverUrl,
        sourceUrl,
        sources: ['Metacritic']
      });
    }

    return items;
  } catch {
    return [];
  }
}

async function fetchSteamComingSoon(): Promise<UpcomingReleaseItem[]> {
  try {
    const res = await fetch(
      'https://store.steampowered.com/search/results/?query=&filter=popularcomingsoon&cc=br&l=portuguese&start=0&count=50&infinite=1',
      {
        headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(9000)
      }
    );
    if (!res.ok) return [];
    const data: any = await res.json();
    const html = String(data?.results_html || '');
    if (!html) return [];

    const rows = html.split('<a href="https://store.steampowered.com/app/').slice(1);
    const items: UpcomingReleaseItem[] = [];

    for (const row of rows) {
      const appId = row.match(/^(\d+)\//)?.[1] || '';
      const title = cleanText(row.match(/<span class="title">([\s\S]*?)<\/span>/i)?.[1] || '', 120);
      if (!appId || !title) continue;

      const rawDate = row.match(/class="search_released[^"]*">([\s\S]*?)<\/div>/i)?.[1] || '';
      const parsedDate = parseReleaseDate(rawDate);

      const rawImg = row.match(/<img[^>]+src="([^"]+)"/i)?.[1] || '';
      const headerImg = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`;
      const coverUrl =
        sanitizeSafeUrl(rawImg, ALLOWED_IMAGE_HOSTS) ||
        sanitizeSafeUrl(headerImg, ALLOWED_IMAGE_HOSTS);

      const platforms: string[] = ['PC'];
      if (row.includes('platform_img mac')) platforms.push('Mac');
      if (row.includes('platform_img linux')) platforms.push('Linux');

      const hrefPath = row.match(/^([^"?]+)/)?.[1] || `${appId}/`;
      const sourceUrl = sanitizeSafeUrl(`https://store.steampowered.com/app/${hrefPath}`, ALLOWED_SOURCE_HOSTS);

      items.push({
        id: `steam-${appId}`,
        title,
        isoDate: parsedDate.isoDate,
        monthKey: parsedDate.monthKey,
        dateLabel: parsedDate.dateLabel,
        isExactDate: parsedDate.isExactDate,
        platforms,
        genres: [],
        summary: '',
        developer: '',
        publisher: '',
        coverUrl,
        sourceUrl,
        sources: ['Steam']
      });
    }

    return items;
  } catch {
    return [];
  }
}

function parseWikiReleaseTable(tableHtml: string, defaultYear: number): UpcomingReleaseItem[] {
  const trs = [...tableHtml.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map(m => m[0]);
  if (trs.length < 2) return [];

  const headerCells = [...trs[0].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map(m =>
    cleanText(m[1], 60).toLowerCase()
  );

  const hasDateFirst = headerCells[0]?.includes('release') || headerCells[0]?.includes('month') || headerCells[0]?.includes('date');
  const isApproxTable = headerCells[0]?.includes('title') && headerCells[1]?.includes('approximate');
  if (!hasDateFirst && !isApproxTable) return [];

  const totalCols = headerCells.length;
  const activeSpans: Array<{ remaining: number; text: string } | null> = Array(totalCols).fill(null);
  const items: UpcomingReleaseItem[] = [];

  for (let r = 1; r < trs.length; r++) {
    const cellMatches = [...trs[r].matchAll(/<t([hd])([^>]*)>([\s\S]*?)<\/t[hd]>/gi)];
    if (cellMatches.length === 0) continue;

    const rowValues: string[] = Array(totalCols).fill('');
    let cellIdx = 0;

    for (let col = 0; col < totalCols; col++) {
      const span = activeSpans[col];
      if (span && span.remaining > 0) {
        rowValues[col] = span.text;
        span.remaining -= 1;
        if (span.remaining <= 0) activeSpans[col] = null;
        continue;
      }

      const cell = cellMatches[cellIdx++];
      if (!cell) continue;
      const attrs = cell[2] || '';
      const text = cleanText(cell[3] || '', 180);
      rowValues[col] = text;

      const rs = Number(attrs.match(/rowspan=["']?(\d+)/i)?.[1] || 1);
      const cs = Number(attrs.match(/colspan=["']?(\d+)/i)?.[1] || 1);
      if (rs > 1) {
        activeSpans[col] = { remaining: rs - 1, text };
      }
      if (cs > 1) {
        for (let k = 1; k < cs && col + k < totalCols; k++) {
          rowValues[col + k] = text;
        }
        col += cs - 1;
      }
    }

    let rawDate = '';
    let title = '';
    let rawPlatforms = '';
    let rawGenres = '';
    let developer = '';
    let publisher = '';

    if (hasDateFirst) {
      rawDate = rowValues[0] || '';
      title = rowValues[1] || '';
      rawPlatforms = rowValues[2] || '';
      rawGenres = rowValues[4] || '';
      developer = rowValues[5] || '';
      publisher = rowValues[6] || '';
    } else {
      title = rowValues[0] || '';
      rawDate = rowValues[1] || '';
      rawPlatforms = rowValues[2] || '';
      rawGenres = rowValues[4] || '';
      developer = rowValues[5] || '';
      publisher = rowValues[6] || '';
    }

    title = title.replace(/\((?:WW|NA|EU|JP|PAL|Global)\)/gi, '').trim();
    if (!title || title.length < 2) continue;

    const parsedDate = parseReleaseDate(rawDate, defaultYear);
    const platforms = mapWikiPlatforms(rawPlatforms);
    if (platforms.length === 0) continue;

    const genres = rawGenres
      .split(',')
      .map(g => g.trim())
      .filter(g => g && g !== '—')
      .slice(0, 3);

    items.push({
      id: `wiki-${normalizeTitleKey(title)}`,
      title,
      isoDate: parsedDate.isoDate,
      monthKey: parsedDate.monthKey,
      dateLabel: parsedDate.dateLabel,
      isExactDate: parsedDate.isExactDate,
      platforms,
      genres,
      summary: '',
      developer: developer === '—' ? '' : developer,
      publisher: publisher === '—' ? '' : publisher,
      coverUrl: '',
      sourceUrl: `https://en.wikipedia.org/wiki/List_of_video_games_released_in_${defaultYear}`,
      sources: ['Wikipedia']
    });
  }

  return items;
}

async function fetchWikipediaYear(year: number): Promise<UpcomingReleaseItem[]> {
  try {
    const res = await fetch(
      `https://en.wikipedia.org/w/api.php?action=parse&page=List_of_video_games_released_in_${year}&prop=text&format=json`,
      {
        headers: { 'User-Agent': WIKI_UA },
        signal: AbortSignal.timeout(10000)
      }
    );
    if (!res.ok) return [];
    const data: any = await res.json();
    const html = String(data?.parse?.text?.['*'] || '');
    if (!html) return [];

    const tables = [...html.matchAll(/<table[^>]*class="wikitable[^"]*"[^>]*>([\s\S]*?)<\/table>/gi)];
    const items: UpcomingReleaseItem[] = [];
    for (const t of tables) {
      items.push(...parseWikiReleaseTable(t[1], year));
    }
    return items;
  } catch {
    return [];
  }
}

async function fetchWikipediaUpcomingDev(nextYear: number): Promise<UpcomingReleaseItem[]> {
  try {
    const res = await fetch(
      'https://en.wikipedia.org/w/api.php?action=parse&page=List_of_video_games_in_development&prop=text&format=json',
      {
        headers: { 'User-Agent': WIKI_UA },
        signal: AbortSignal.timeout(10000)
      }
    );
    if (!res.ok) return [];
    const data: any = await res.json();
    const html = String(data?.parse?.text?.['*'] || '');
    if (!html) return [];

    const tables = [...html.matchAll(/<table[^>]*class="wikitable[^"]*"[^>]*>([\s\S]*?)<\/table>/gi)];
    const items: UpcomingReleaseItem[] = [];
    for (const t of tables) {
      const parsed = parseWikiReleaseTable(t[1], nextYear);
      // Keep dated/quarterly upcoming entries plus top 40 notable console/PC titles
      items.push(...parsed.slice(0, 45));
    }
    return items;
  } catch {
    return [];
  }
}

async function buildUpcomingReleases(): Promise<{
  updatedAt: string;
  items: UpcomingReleaseItem[];
  sourcesActive: string[];
}> {
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const nextYear = currentYear + 1;

  // Keep releases from yesterday onward so today's & upcoming launches show cleanly
  const cutoffDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const cutoffIso = cutoffDate.toISOString().slice(0, 10);

  const [mcAll, mcPs5, mcSwitch2, mcSwitch, mcXbox, steamItems, wikiCur, wikiNext, wikiDev] =
    await Promise.all([
      fetchMetacriticFeed('all', 'PC'),
      fetchMetacriticFeed('ps5', 'PS5'),
      fetchMetacriticFeed('nintendo-switch-2', 'Switch 2'),
      fetchMetacriticFeed('nintendo-switch', 'Switch'),
      fetchMetacriticFeed('xbox-series-x', 'Xbox Series X|S'),
      fetchSteamComingSoon(),
      fetchWikipediaYear(currentYear),
      fetchWikipediaYear(nextYear),
      fetchWikipediaUpcomingDev(nextYear)
    ]);

  const sourcesSet = new Set<string>();
  const combinedRaw = [
    ...mcAll,
    ...mcPs5,
    ...mcSwitch2,
    ...mcSwitch,
    ...mcXbox,
    ...steamItems,
    ...wikiCur,
    ...wikiNext,
    ...wikiDev
  ];

  // Merge duplicates across platforms & sources
  const mergedMap = new Map<string, UpcomingReleaseItem>();

  for (const raw of combinedRaw) {
    // Filter out older past releases when exact ISO date is known
    if (raw.isoDate && raw.isoDate < cutoffIso) continue;

    const key = normalizeTitleKey(raw.title);
    if (!key) continue;

    raw.sources.forEach(s => sourcesSet.add(s));

    const existing = mergedMap.get(key);
    if (!existing) {
      mergedMap.set(key, {
        ...raw,
        platforms: [...new Set(raw.platforms)],
        genres: [...new Set(raw.genres)],
        sources: [...new Set(raw.sources)]
      });
      continue;
    }

    const platformUnion = new Set([...existing.platforms, ...raw.platforms]);
    const genreUnion = new Set([...existing.genres, ...raw.genres]);
    const sourceUnion = new Set([...existing.sources, ...raw.sources]);

    // Prefer exact date over approximate month/quarter
    let isoDate = existing.isoDate;
    let monthKey = existing.monthKey;
    let dateLabel = existing.dateLabel;
    let isExactDate = existing.isExactDate;

    if (!existing.isExactDate && raw.isExactDate) {
      isoDate = raw.isoDate;
      monthKey = raw.monthKey;
      dateLabel = raw.dateLabel;
      isExactDate = true;
    } else if (!existing.monthKey && raw.monthKey) {
      monthKey = raw.monthKey;
      dateLabel = raw.dateLabel;
    } else if (existing.dateLabel === 'Em breve' && raw.dateLabel !== 'Em breve') {
      dateLabel = raw.dateLabel;
    }

    mergedMap.set(key, {
      ...existing,
      isoDate,
      monthKey,
      dateLabel,
      isExactDate,
      platforms: [...platformUnion],
      genres: [...genreUnion].slice(0, 3),
      summary: existing.summary || raw.summary,
      developer: existing.developer || raw.developer,
      publisher: existing.publisher || raw.publisher,
      coverUrl: existing.coverUrl || raw.coverUrl,
      sourceUrl: existing.sources.includes('Steam')
        ? existing.sourceUrl
        : raw.sources.includes('Steam')
        ? raw.sourceUrl
        : existing.sourceUrl || raw.sourceUrl,
      sources: [...sourceUnion]
    });
  }

  // Cross-match with existing VortexGames catalog in Supabase
  try {
    const supabase = getSupabaseClient();
    const { data: catalogRows } = await supabase
      .from('games')
      .select('id, title, slug, cover_url')
      .order('created_at', { ascending: false })
      .limit(1200);

    if (Array.isArray(catalogRows)) {
      const catalogByKey = new Map<string, { id: string; slug: string; coverUrl: string }>();
      for (const g of catalogRows) {
        const k = normalizeTitleKey(String(g.title || ''));
        if (k && !catalogByKey.has(k)) {
          catalogByKey.set(k, {
            id: String(g.id),
            slug: String(g.slug || ''),
            coverUrl: String(g.cover_url || '')
          });
        }
      }

      for (const [k, item] of mergedMap.entries()) {
        const cat = catalogByKey.get(k);
        if (cat) {
          item.catalogGameId = cat.id;
          item.catalogSlug = cat.slug;
          if (!item.coverUrl && cat.coverUrl) {
            item.coverUrl = cat.coverUrl;
          }
        }
      }
    }
  } catch {
    // Non-fatal: catalog cross-matching is an enhancement
  }

  const sorted = [...mergedMap.values()].sort((a, b) => {
    if (a.isoDate && b.isoDate) {
      if (a.isoDate !== b.isoDate) return a.isoDate < b.isoDate ? -1 : 1;
      const scoreA = (a.coverUrl ? 2 : 0) + a.platforms.length + a.sources.length;
      const scoreB = (b.coverUrl ? 2 : 0) + b.platforms.length + b.sources.length;
      return scoreB - scoreA || a.title.localeCompare(b.title);
    }
    if (a.isoDate && !b.isoDate) return -1;
    if (!a.isoDate && b.isoDate) return 1;
    if (a.monthKey && b.monthKey && a.monthKey !== b.monthKey) {
      return a.monthKey < b.monthKey ? -1 : 1;
    }
    if (a.monthKey && !b.monthKey) return -1;
    if (!a.monthKey && b.monthKey) return 1;
    const scoreA = (a.coverUrl ? 2 : 0) + a.platforms.length + a.sources.length;
    const scoreB = (b.coverUrl ? 2 : 0) + b.platforms.length + b.sources.length;
    return scoreB - scoreA || a.title.localeCompare(b.title);
  });

  const datedSlice = sorted.filter(i => Boolean(i.isoDate)).slice(0, 320);
  const approxSlice = sorted.filter(i => !i.isoDate).slice(0, 80);

  return {
    updatedAt: new Date().toISOString(),
    items: [...datedSlice, ...approxSlice],
    sourcesActive: [...sourcesSet]
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const forceRefresh = getQueryParam(req, 'refresh') === '1';
  const g = globalThis as any;

  if (
    !forceRefresh &&
    g.__vortexUpcomingCache &&
    Date.now() - g.__vortexUpcomingCache.at < CACHE_TTL_MS
  ) {
    res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=7200, stale-while-revalidate=86400');
    res.setHeader('CDN-Cache-Control', 'public, s-maxage=7200, stale-while-revalidate=86400');
    return res.status(200).json(g.__vortexUpcomingCache.payload);
  }

  try {
    const payload = await buildUpcomingReleases();
    g.__vortexUpcomingCache = { at: Date.now(), payload };
    if (forceRefresh) {
      res.setHeader('Cache-Control', 'no-store');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=7200, stale-while-revalidate=86400');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=7200, stale-while-revalidate=86400');
    }
    return res.status(200).json(payload);
  } catch (err: any) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(500).json({
      error: err?.message || 'Erro ao carregar calendário de lançamentos.'
    });
  }
}
