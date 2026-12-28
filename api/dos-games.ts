import zlib from 'zlib';

interface VercelRequest {
  method?: string;
  query: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (data: any) => void;
  setHeader: (name: string, value: string) => void;
  send?: (body: any) => void;
  end: (chunk?: any) => void;
}

const DOS_GAMES_ORIGIN = 'https://dos.games';
const DOS_EMULATOR_BASE = 'https://dos.games/emulator/v/1fde0b9988f3';
const ALLOWED_EMU_FILES = new Set([
  'js-dos.js',
  'js-dos.css',
  'emulators/emulators.js',
  'emulators/wlibzip.js',
  'emulators/wlibzip.wasm',
  'emulators/wdosbox.js',
  'emulators/wdosbox.wasm',
  'emulators/wdosbox-jspi.js',
  'emulators/wdosbox-jspi.wasm',
  'emulators/wdosbox-x.js',
  'emulators/wdosbox-x.wasm',
  'emulators/wdosbox-x-jspi.js',
  'emulators/wdosbox-x-jspi.wasm'
]);
const BOT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{0,120}$/;
const SOCKDRIVE_SUBPATH_REGEX = /^[a-zA-Z0-9._/-]+\.(?:metaj|raw)$/;
const JSDOS_PATH_REGEX = /^\/sockdrive\/[a-zA-Z0-9._/-]+\.jsdos$/;
const ORIGIN_REGEX = /^https?:\/\/[a-zA-Z0-9.-]+(?::\d+)?$/;
const ALLOWED_SORTS = new Set(['popular', 'rating', 'year', 'title']);
const MAX_ZIP_BYTES = 100 * 1024 * 1024; // 100 MB safety limit

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function setCorsHeaders(res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
}

function resolveRequestOrigin(req: VercelRequest): string {
  const queryOrigin = getQueryParam(req, 'origin').trim();
  if (queryOrigin && ORIGIN_REGEX.test(queryOrigin)) {
    return queryOrigin.replace(/\/+$/, '');
  }
  const rawProto = Array.isArray(req.headers['x-forwarded-proto'])
    ? req.headers['x-forwarded-proto'][0]
    : req.headers['x-forwarded-proto'];
  const rawHost = Array.isArray(req.headers['x-forwarded-host'])
    ? req.headers['x-forwarded-host'][0]
    : (req.headers['x-forwarded-host'] || (Array.isArray(req.headers.host) ? req.headers.host[0] : req.headers.host));
  const proto = rawProto && /^(https?)$/i.test(rawProto) ? rawProto.toLowerCase() : 'https';
  const host = (rawHost || '').trim();
  if (host) {
    const candidate = `${proto}://${host}`;
    if (ORIGIN_REGEX.test(candidate)) {
      return candidate;
    }
  }
  return 'http://localhost:3000';
}

function rewriteJsdosArchive(zipBuffer: Buffer, sockdriveProxyPrefix: string): Buffer {
  let eocdOffset = -1;
  const minOffset = Math.max(0, zipBuffer.length - 65558);
  for (let i = zipBuffer.length - 22; i >= minOffset; i--) {
    if (
      zipBuffer[i] === 0x50 &&
      zipBuffer[i + 1] === 0x4b &&
      zipBuffer[i + 2] === 0x05 &&
      zipBuffer[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Arquivo .jsdos inválido (EOCD ausente).');
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);

  interface RebuiltEntry {
    nameBuf: Buffer;
    data: Buffer;
    compData: Buffer;
    method: number;
    crc: number;
    modTime: number;
    modDate: number;
    externalAttr: number;
    localOffset: number;
  }

  const rebuiltEntries: RebuiltEntry[] = [];
  const localParts: Buffer[] = [];
  let cursor = cdOffset;
  let currentOffset = 0;

  const sockdriveMarker = Buffer.from('https://dos.games/sockdrive/', 'utf8');

  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > zipBuffer.length || zipBuffer.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error('Cabeçalho Central Directory inválido no .jsdos.');
    }

    const compressionMethod = zipBuffer.readUInt16LE(cursor + 10);
    const modTime = zipBuffer.readUInt16LE(cursor + 12);
    const modDate = zipBuffer.readUInt16LE(cursor + 14);
    const compSize = zipBuffer.readUInt32LE(cursor + 20);
    const nameLen = zipBuffer.readUInt16LE(cursor + 28);
    const extraLen = zipBuffer.readUInt16LE(cursor + 30);
    const commentLen = zipBuffer.readUInt16LE(cursor + 32);
    const externalAttr = zipBuffer.readUInt32LE(cursor + 38);
    const localHeaderOffset = zipBuffer.readUInt32LE(cursor + 42);

    const nameBuf = zipBuffer.subarray(cursor + 46, cursor + 46 + nameLen);
    const nameStr = nameBuf.toString('utf8');
    cursor += 46 + nameLen + extraLen + commentLen;

    if (localHeaderOffset + 30 > zipBuffer.length || zipBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error(`Cabeçalho local inválido para ${nameStr}`);
    }

    const lhNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const lhExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const rawComp = zipBuffer.subarray(dataStart, dataStart + compSize);

    let uncompData: Buffer;
    if (compressionMethod === 0) {
      uncompData = Buffer.from(rawComp);
    } else if (compressionMethod === 8) {
      uncompData = zlib.inflateRawSync(rawComp);
    } else {
      throw new Error(`Método de compressão ZIP não suportado (${compressionMethod}) em ${nameStr}`);
    }

    if (!nameStr.endsWith('/') && uncompData.includes(sockdriveMarker)) {
      const rewrittenText = uncompData
        .toString('utf8')
        .replace(/https:\/\/dos\.games\/sockdrive\//g, sockdriveProxyPrefix);
      uncompData = Buffer.from(rewrittenText, 'utf8');
    }

    const entryCrc = crc32(uncompData);
    const useDeflate = !nameStr.endsWith('/') && uncompData.length > 0;
    const method = useDeflate ? 8 : 0;
    const compData = useDeflate ? zlib.deflateRawSync(uncompData) : uncompData;

    const lfh = Buffer.alloc(30 + nameBuf.length);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4); // version needed
    lfh.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(modTime, 10);
    lfh.writeUInt16LE(modDate, 12);
    lfh.writeUInt32LE(entryCrc, 14);
    lfh.writeUInt32LE(compData.length, 18);
    lfh.writeUInt32LE(uncompData.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28);
    nameBuf.copy(lfh, 30);

    rebuiltEntries.push({
      nameBuf,
      data: uncompData,
      compData,
      method,
      crc: entryCrc,
      modTime,
      modDate,
      externalAttr,
      localOffset: currentOffset
    });

    localParts.push(lfh, compData);
    currentOffset += lfh.length + compData.length;
  }

  const cdParts: Buffer[] = [];
  let cdSize = 0;

  for (const entry of rebuiltEntries) {
    const cdh = Buffer.alloc(46 + entry.nameBuf.length);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4); // version made by
    cdh.writeUInt16LE(20, 6); // version needed
    cdh.writeUInt16LE(0x0800, 8); // UTF-8
    cdh.writeUInt16LE(entry.method, 10);
    cdh.writeUInt16LE(entry.modTime, 12);
    cdh.writeUInt16LE(entry.modDate, 14);
    cdh.writeUInt32LE(entry.crc, 16);
    cdh.writeUInt32LE(entry.compData.length, 20);
    cdh.writeUInt32LE(entry.data.length, 24);
    cdh.writeUInt16LE(entry.nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30);
    cdh.writeUInt16LE(0, 32);
    cdh.writeUInt16LE(0, 34);
    cdh.writeUInt16LE(0, 36);
    cdh.writeUInt32LE(entry.externalAttr, 38);
    cdh.writeUInt32LE(entry.localOffset, 42);
    entry.nameBuf.copy(cdh, 46);
    cdParts.push(cdh);
    cdSize += cdh.length;
  }

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(rebuiltEntries.length, 8);
  eocd.writeUInt16LE(rebuiltEntries.length, 10);
  eocd.writeUInt32LE(cdSize, 12);
  eocd.writeUInt32LE(currentOffset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...cdParts, eocd]);
}

export interface DosGameCatalogItem {
  slug: string;
  title: string;
  coverUrl: string;
  releaseYear: number;
  genre: string;
  playUrl: string;
  detailUrl: string;
}

export interface DosGameDetail extends DosGameCatalogItem {
  description: string;
  developer: string;
  publisher: string;
  screenshots: string[];
  isPlayable: boolean;
  bundleDownloadPath: string | null;
  bundleSizeBytes: number | null;
  bundleSizeLabel: string;
  ratingValue: number | null;
}

function decodeHtml(str: string): string {
  if (!str) return '';
  return str
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeAssetUrl(rawPath: string | undefined): string {
  if (!rawPath) return '';
  let decoded = rawPath;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    decoded = rawPath;
  }
  const clean = decoded.trim();
  if (!clean) return '';
  if (clean.startsWith('https://dos.games/')) return clean;
  if (clean.startsWith('/')) return `${DOS_GAMES_ORIGIN}${clean}`;
  return '';
}

function formatBytes(bytes: number | null): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '2.5 MB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getQueryParam(req: VercelRequest, key: string): string {
  const val = req.query?.[key];
  if (Array.isArray(val)) return val[0] || '';
  return typeof val === 'string' ? val : '';
}

function parseCatalogCards(html: string): DosGameCatalogItem[] {
  const results: DosGameCatalogItem[] = [];
  const seen = new Set<string>();
  const cardMatches = html.matchAll(
    /<a[^>]+class="group flex flex-col gap-2[^>]+href="\/([^"?#/]+)"[^>]*>([\s\S]*?)<\/a>/g
  );

  for (const match of cardMatches) {
    const slug = (match[1] || '').trim().toLowerCase();
    if (!SLUG_REGEX.test(slug) || seen.has(slug)) continue;

    const body = match[2] || '';
    const titleRaw = body.match(/title="([^"]+)"/)?.[1] || slug.replace(/-/g, ' ');
    const title = decodeHtml(titleRaw);

    const coverParam = body.match(/url=([^&"]+)/)?.[1] || body.match(/src="(\/(?:uploads|covers)[^"]+)"/)?.[1];
    const coverUrl = normalizeAssetUrl(coverParam);

    const metaRaw = decodeHtml(body.match(/font-mono tracking-tight[^>]*>([^<]+)</)?.[1] || '');
    const yearMatch = metaRaw.match(/\b(19\d{2}|20\d{2})\b/);
    const releaseYear = yearMatch ? Number(yearMatch[1]) : 1993;

    const metaParts = metaRaw.split('·').map(p => p.trim()).filter(Boolean);
    const genre = metaParts.length >= 2 ? metaParts[1] : (metaParts[0] && !/^\d{4}$/.test(metaParts[0]) ? metaParts[0] : 'Action');

    seen.add(slug);
    results.push({
      slug,
      title,
      coverUrl,
      releaseYear,
      genre,
      playUrl: `${DOS_GAMES_ORIGIN}/${slug}/play`,
      detailUrl: `${DOS_GAMES_ORIGIN}/${slug}`
    });
  }

  return results;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  const action = (getQueryParam(req, 'action') || 'catalog').trim().toLowerCase();

  if (action === 'catalog' || action === 'search') {
    try {
      const rawQuery = getQueryParam(req, 'q').trim().slice(0, 80);
      const rawPage = Number(getQueryParam(req, 'page') || 1);
      const page = Number.isFinite(rawPage) ? Math.min(250, Math.max(1, Math.floor(rawPage))) : 1;
      const playableOnly = getQueryParam(req, 'playable') !== '0';
      const rawSort = getQueryParam(req, 'sort').trim().toLowerCase();
      const sort = ALLOWED_SORTS.has(rawSort) ? rawSort : 'popular';

      let targetUrl: string;
      if (rawQuery) {
        const qs = new URLSearchParams({ q: rawQuery });
        if (page > 1) qs.set('page', String(page));
        targetUrl = `${DOS_GAMES_ORIGIN}/search?${qs.toString()}`;
      } else {
        const qs = new URLSearchParams({
          page: String(page),
          sort
        });
        if (playableOnly) qs.set('playable', '1');
        targetUrl = `${DOS_GAMES_ORIGIN}/catalog?${qs.toString()}`;
      }

      const upstream = await fetch(targetUrl, {
        headers: {
          'User-Agent': BOT_UA,
          Accept: 'text/html,application/xhtml+xml'
        },
        signal: AbortSignal.timeout(15000)
      });

      if (!upstream.ok) {
        return res.status(502).json({ error: `Erro ao consultar dos.games: HTTP ${upstream.status}` });
      }

      const html = await upstream.text();
      const items = parseCatalogCards(html);

      res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=3600, stale-while-revalidate=86400');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      return res.status(200).json({
        items,
        page,
        query: rawQuery,
        totalApprox: rawQuery ? items.length : (playableOnly ? 1666 : 7379),
        totalPagesApprox: rawQuery ? (items.length >= 60 ? page + 1 : page) : (playableOnly ? 28 : 123)
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Falha ao consultar catálogo dos.games' });
    }
  }

  if (action === 'detail') {
    const slug = getQueryParam(req, 'slug').trim().toLowerCase();
    if (!SLUG_REGEX.test(slug)) {
      return res.status(400).json({ error: 'Identificador de jogo inválido.' });
    }

    try {
      const detailUrl = `${DOS_GAMES_ORIGIN}/${slug}`;
      const playUrl = `${DOS_GAMES_ORIGIN}/${slug}/play`;
      const bundleUrl = `${DOS_GAMES_ORIGIN}/games/${slug}.zip`;

      const [pageRes, zipHeadRes] = await Promise.all([
        fetch(detailUrl, {
          headers: { 'User-Agent': BOT_UA, Accept: 'text/html,application/xhtml+xml' },
          signal: AbortSignal.timeout(15000)
        }),
        fetch(bundleUrl, {
          method: 'HEAD',
          headers: {
            'User-Agent': BOT_UA,
            Referer: playUrl
          },
          signal: AbortSignal.timeout(8000)
        }).catch(() => null)
      ]);

      if (!pageRes.ok) {
        return res.status(pageRes.status === 404 ? 404 : 502).json({
          error: pageRes.status === 404 ? 'Jogo não encontrado no dos.games' : `Erro HTTP ${pageRes.status}`
        });
      }

      const html = await pageRes.text();

      let ldGame: any = null;
      for (const match of html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
        try {
          const parsed = JSON.parse(match[1]);
          const types = Array.isArray(parsed?.['@type']) ? parsed['@type'] : [parsed?.['@type']];
          if (types.includes('VideoGame') || types.includes('WebApplication')) {
            ldGame = parsed;
            break;
          }
        } catch {
          // ignore malformed ld+json block
        }
      }

      const rawScreenshots = [...html.matchAll(/\/screenshots\/[a-zA-Z0-9._/-]+/g)]
        .map(m => `${DOS_GAMES_ORIGIN}${m[0]}`);
      const screenshots = Array.from(new Set(rawScreenshots)).slice(0, 6);

      let coverUrl = '';
      if (typeof ldGame?.image === 'string') {
        coverUrl = ldGame.image.startsWith('http')
          ? ldGame.image
          : normalizeAssetUrl(ldGame.image);
      }
      if (!coverUrl) {
        const ogImage = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i)?.[1];
        if (ogImage) coverUrl = normalizeAssetUrl(ogImage) || ogImage;
      }

      const hasZipBundle = Boolean(zipHeadRes && zipHeadRes.ok);
      const isPlayable = hasZipBundle || html.includes(`/${slug}/play`);
      const rawLength = zipHeadRes?.headers?.get('content-length');
      const bundleSizeBytes = rawLength ? Number(rawLength) : null;

      const detail: DosGameDetail = {
        slug,
        title: decodeHtml(String(ldGame?.name || slug.replace(/-/g, ' '))),
        coverUrl,
        releaseYear: Number(String(ldGame?.datePublished || '').match(/\d{4}/)?.[0] || 1993),
        genre: decodeHtml(String(ldGame?.genre || 'Action')),
        playUrl,
        detailUrl,
        description: decodeHtml(String(ldGame?.description || '')),
        developer: decodeHtml(String(ldGame?.creator?.name || 'MS-DOS Developer')),
        publisher: decodeHtml(String(ldGame?.publisher?.name || 'MS-DOS Archive')),
        screenshots: screenshots.length > 0 ? screenshots : (coverUrl ? [coverUrl] : []),
        isPlayable,
        bundleDownloadPath: hasZipBundle ? `/api/dos-games?action=bundle&slug=${encodeURIComponent(slug)}` : null,
        bundleSizeBytes: Number.isFinite(bundleSizeBytes) ? bundleSizeBytes : null,
        bundleSizeLabel: formatBytes(bundleSizeBytes),
        ratingValue: ldGame?.aggregateRating?.ratingValue ? Number(ldGame.aggregateRating.ratingValue) : null
      };

      res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=7200, stale-while-revalidate=86400');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=7200, stale-while-revalidate=86400');
      return res.status(200).json({ game: detail });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Falha ao carregar detalhes do jogo MS-DOS' });
    }
  }

  if (action === 'play-info') {
    const slug = getQueryParam(req, 'slug').trim().toLowerCase();
    if (!SLUG_REGEX.test(slug)) {
      return res.status(400).json({ error: 'Identificador de jogo inválido.' });
    }

    try {
      const playUrl = `${DOS_GAMES_ORIGIN}/${slug}/play`;
      const defaultBundleUrl = `${DOS_GAMES_ORIGIN}/games/${slug}.zip`;

      const [playRes, headRes] = await Promise.all([
        fetch(playUrl, {
          headers: {
            'User-Agent': BOT_UA,
            Accept: 'text/html,application/xhtml+xml',
            Referer: `${DOS_GAMES_ORIGIN}/${slug}`
          },
          signal: AbortSignal.timeout(15000)
        }),
        fetch(defaultBundleUrl, {
          method: 'HEAD',
          headers: {
            'User-Agent': BOT_UA,
            Referer: playUrl
          },
          signal: AbortSignal.timeout(8000)
        }).catch(() => null)
      ]);

      if (!playRes.ok) {
        return res.status(playRes.status === 404 ? 404 : 502).json({
          error: `Página de execução indisponível para este jogo (HTTP ${playRes.status}).`
        });
      }

      const html = await playRes.text();
      const unescapedHtml = html.replace(/\\"/g, '"');
      const jsdosMatch = unescapedHtml.match(/(?:https:\/\/dos\.games)?(\/sockdrive\/[a-zA-Z0-9._/-]+\.jsdos)/i);
      const jsdosPath = jsdosMatch?.[1] && JSDOS_PATH_REGEX.test(jsdosMatch[1]) && !jsdosMatch[1].includes('..')
        ? jsdosMatch[1]
        : null;

      const runtimeKindMatch = unescapedHtml.match(/"runtimeKind"\s*:\s*"([^"]+)"/);
      const backendMatch = unescapedHtml.match(/"backend"\s*:\s*"([^"]+)"/);
      const hasControlsUrl = /"controlsUrl"\s*:\s*"[^"]+"/i.test(unescapedHtml);
      const bundleSizeRaw = headRes?.ok ? headRes.headers.get('content-length') : null;
      const bundleSizeBytes = bundleSizeRaw && Number.isFinite(Number(bundleSizeRaw)) ? Number(bundleSizeRaw) : null;

      const runtimeKind = runtimeKindMatch?.[1] || 'dosbox';
      const backend = backendMatch?.[1] || 'dosboxX';

      res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=3600, stale-while-revalidate=86400');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');

      if (jsdosPath) {
        return res.status(200).json({
          slug,
          mode: 'jsdos',
          jsdosPath,
          jsdosEndpoint: `/api/dos-games?action=play-jsdos&slug=${encodeURIComponent(slug)}&path=${encodeURIComponent(jsdosPath)}`,
          zipEndpoint: `/api/dos-games?action=bundle&slug=${encodeURIComponent(slug)}`,
          confEndpoint: `/api/dos-games?action=conf&slug=${encodeURIComponent(slug)}`,
          controlsEndpoint: hasControlsUrl ? `/api/dos-games?action=controls&slug=${encodeURIComponent(slug)}` : null,
          bundleSizeBytes,
          runtimeKind,
          backend,
          externalPlayUrl: playUrl
        });
      }

      return res.status(200).json({
        slug,
        mode: 'compose-jsdos',
        jsdosPath: null,
        jsdosEndpoint: null,
        zipEndpoint: `/api/dos-games?action=bundle&slug=${encodeURIComponent(slug)}`,
        confEndpoint: `/api/dos-games?action=conf&slug=${encodeURIComponent(slug)}`,
        controlsEndpoint: hasControlsUrl ? `/api/dos-games?action=controls&slug=${encodeURIComponent(slug)}` : null,
        bundleSizeBytes,
        runtimeKind,
        backend,
        externalPlayUrl: playUrl
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao preparar inicialização do emulador MS-DOS' });
    }
  }

  if (action === 'controls') {
    const slug = getQueryParam(req, 'slug').trim().toLowerCase();
    if (!SLUG_REGEX.test(slug)) {
      return res.status(400).json({ error: 'Identificador de jogo inválido.' });
    }

    try {
      const controlsUrl = `${DOS_GAMES_ORIGIN}/api/games/${slug}/controls.json`;
      const playUrl = `${DOS_GAMES_ORIGIN}/${slug}/play`;
      const controlsRes = await fetch(controlsUrl, {
        headers: {
          'User-Agent': BOT_UA,
          Referer: playUrl,
          Accept: 'application/json, */*'
        },
        signal: AbortSignal.timeout(10000)
      });

      if (!controlsRes.ok) {
        res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=7200, stale-while-revalidate=86400');
        res.setHeader('CDN-Cache-Control', 'public, s-maxage=7200, stale-while-revalidate=86400');
        return res.status(200).json({});
      }

      const data = await controlsRes.json().catch(() => ({}));
      res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=7200, stale-while-revalidate=86400');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=7200, stale-while-revalidate=86400');
      return res.status(200).json(data || {});
    } catch {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({});
    }
  }

  if (action === 'conf') {
    const slug = getQueryParam(req, 'slug').trim().toLowerCase();
    if (!SLUG_REGEX.test(slug)) {
      return res.status(400).json({ error: 'Identificador de jogo inválido.' });
    }

    try {
      const confUrl = `${DOS_GAMES_ORIGIN}/api/games/${slug}/dosbox.conf`;
      const playUrl = `${DOS_GAMES_ORIGIN}/${slug}/play`;
      const confRes = await fetch(confUrl, {
        headers: {
          'User-Agent': BOT_UA,
          Referer: playUrl,
          Accept: 'text/plain, */*'
        },
        signal: AbortSignal.timeout(12000)
      });

      let confText = '';
      if (confRes.ok) {
        confText = await confRes.text();
      } else {
        confText = '[dosbox]\nmachine=svga_s3\nmemsize=16\n\n[cpu]\ncore=auto\ncycles=auto\n\n[autoexec]\n@echo off\nmount c .\nc:\n';
      }

      const requestOrigin = resolveRequestOrigin(req);
      const sockdriveProxyPrefix = `${requestOrigin}/api/dos-games?action=sockdrive&slug=${encodeURIComponent(slug)}&subpath=`;
      confText = confText.replace(/https:\/\/dos\.games\/sockdrive\//g, sockdriveProxyPrefix);

      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=7200, stale-while-revalidate=86400');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=7200, stale-while-revalidate=86400');
      res.status(200);
      if (typeof res.send === 'function') {
        return res.send(confText);
      }
      return res.end(confText);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao obter dosbox.conf' });
    }
  }

  if (action === 'play-jsdos') {
    const slug = getQueryParam(req, 'slug').trim().toLowerCase();
    if (!SLUG_REGEX.test(slug)) {
      return res.status(400).json({ error: 'Identificador de jogo inválido.' });
    }

    try {
      const playUrl = `${DOS_GAMES_ORIGIN}/${slug}/play`;
      let jsdosPath = getQueryParam(req, 'path').trim();

      if (!jsdosPath || !JSDOS_PATH_REGEX.test(jsdosPath) || jsdosPath.includes('..')) {
        const playRes = await fetch(playUrl, {
          headers: {
            'User-Agent': BOT_UA,
            Accept: 'text/html,application/xhtml+xml',
            Referer: `${DOS_GAMES_ORIGIN}/${slug}`
          },
          signal: AbortSignal.timeout(15000)
        });
        if (!playRes.ok) {
          return res.status(playRes.status === 404 ? 404 : 502).json({
            error: `Falha ao localizar bundle .jsdos (HTTP ${playRes.status}).`
          });
        }
        const html = await playRes.text();
        const jsdosMatch = html.match(/(?:https:\/\/dos\.games)?(\/sockdrive\/[a-zA-Z0-9._/-]+\.jsdos)/i);
        jsdosPath = jsdosMatch?.[1] || '';
      }

      if (!jsdosPath || !JSDOS_PATH_REGEX.test(jsdosPath) || jsdosPath.includes('..')) {
        return res.status(404).json({ error: 'Bundle .jsdos não encontrado para este título.' });
      }

      const targetJsdosUrl = `${DOS_GAMES_ORIGIN}${jsdosPath}`;
      const upstream = await fetch(targetJsdosUrl, {
        headers: {
          'User-Agent': BOT_UA,
          Referer: playUrl
        },
        signal: AbortSignal.timeout(20000)
      });

      if (!upstream.ok) {
        return res.status(upstream.status === 404 ? 404 : 502).json({
          error: `Erro ao carregar .jsdos upstream (HTTP ${upstream.status}).`
        });
      }

      const rawBuf = Buffer.from(await upstream.arrayBuffer());
      const requestOrigin = resolveRequestOrigin(req);
      const sockdriveProxyPrefix = `${requestOrigin}/api/dos-games?action=sockdrive&slug=${encodeURIComponent(slug)}&subpath=`;
      const rewrittenZip = rewriteJsdosArchive(rawBuf, sockdriveProxyPrefix);

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Length', String(rewrittenZip.length));
      res.setHeader('Cache-Control', 'no-store');
      res.status(200);
      if (typeof res.send === 'function') {
        return res.send(rewrittenZip);
      }
      return res.end(rewrittenZip);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Falha ao processar bundle .jsdos' });
    }
  }

  if (action === 'sockdrive') {
    const slug = getQueryParam(req, 'slug').trim().toLowerCase();
    const rawSubpath = getQueryParam(req, 'subpath').trim().replace(/^\/+/, '');
    if (!SLUG_REGEX.test(slug)) {
      return res.status(400).json({ error: 'Slug inválido.' });
    }
    if (!rawSubpath || rawSubpath.includes('..') || rawSubpath.includes('\\') || !SOCKDRIVE_SUBPATH_REGEX.test(rawSubpath)) {
      return res.status(400).json({ error: 'Caminho sockdrive inválido.' });
    }

    try {
      const targetUrl = `${DOS_GAMES_ORIGIN}/sockdrive/${rawSubpath}`;
      const playUrl = `${DOS_GAMES_ORIGIN}/${slug}/play`;
      const reqHeaders: Record<string, string> = {
        'User-Agent': BOT_UA,
        Referer: playUrl
      };
      const rawRange = Array.isArray(req.headers.range) ? req.headers.range[0] : req.headers.range;
      if (rawRange && /^bytes=\d+-\d*$/.test(rawRange.trim())) {
        reqHeaders.Range = rawRange.trim();
      }

      const upstream = await fetch(targetUrl, {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        headers: reqHeaders,
        signal: AbortSignal.timeout(25000)
      });

      if (upstream.status === 404) {
        return res.status(404).end();
      }
      if (!upstream.ok && upstream.status !== 206) {
        return res.status(502).json({ error: `Erro sockdrive HTTP ${upstream.status}` });
      }

      const contentType = rawSubpath.endsWith('.metaj')
        ? 'application/json; charset=utf-8'
        : 'application/octet-stream';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Accept-Ranges', 'bytes');
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) {
        res.setHeader('Content-Range', contentRange);
      }
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=604800, stale-while-revalidate=604800');

      if (req.method === 'HEAD') {
        return res.status(upstream.status).end();
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Length', String(buf.length));
      res.status(upstream.status);
      if (typeof res.send === 'function') {
        return res.send(buf);
      }
      return res.end(buf);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro no streaming sockdrive' });
    }
  }

  if (action === 'bundle') {
    const slug = getQueryParam(req, 'slug').trim().toLowerCase();
    if (!SLUG_REGEX.test(slug)) {
      return res.status(400).json({ error: 'Identificador de pacote inválido.' });
    }

    try {
      const targetZipUrl = `${DOS_GAMES_ORIGIN}/games/${slug}.zip`;
      const refererUrl = `${DOS_GAMES_ORIGIN}/${slug}/play`;

      const startParam = getQueryParam(req, 'start').trim();
      const endParam = getQueryParam(req, 'end').trim();
      const rawRangeHeader = Array.isArray(req.headers.range) ? req.headers.range[0] : req.headers.range;

      let rangeHeader: string | undefined;
      if (startParam !== '' && endParam !== '' && /^\d+$/.test(startParam) && /^\d+$/.test(endParam)) {
        const s = Number(startParam);
        const e = Number(endParam);
        if (s >= 0 && e >= s && (e - s + 1) <= 4 * 1024 * 1024) {
          rangeHeader = `bytes=${s}-${e}`;
        }
      } else if (rawRangeHeader && /^bytes=\d+-\d+$/.test(rawRangeHeader.trim())) {
        rangeHeader = rawRangeHeader.trim();
      }

      const fetchHeaders: Record<string, string> = {
        'User-Agent': BOT_UA,
        Referer: refererUrl
      };
      if (rangeHeader && req.method !== 'HEAD') {
        fetchHeaders.Range = rangeHeader;
      }

      const zipRes = await fetch(targetZipUrl, {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        headers: fetchHeaders,
        signal: AbortSignal.timeout(30000)
      });

      if (!zipRes.ok && zipRes.status !== 206) {
        return res.status(zipRes.status === 404 ? 404 : 502).json({
          error: 'Pacote MS-DOS (.zip) indisponível para este título.'
        });
      }

      const contentType = (zipRes.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('zip') && !contentType.includes('octet-stream')) {
        return res.status(502).json({ error: 'Resposta inválida ao baixar pacote MS-DOS.' });
      }

      const contentLengthHeader = zipRes.headers.get('content-length');
      const declaredSize = contentLengthHeader ? Number(contentLengthHeader) : 0;
      if (!rangeHeader && declaredSize > MAX_ZIP_BYTES) {
        return res.status(413).json({ error: 'Pacote excede o limite máximo suportado pelo proxy.' });
      }

      res.setHeader('Content-Type', rangeHeader ? 'application/octet-stream' : 'application/zip');
      res.setHeader('Accept-Ranges', 'bytes');
      const contentRange = zipRes.headers.get('content-range');
      if (contentRange) {
        res.setHeader('Content-Range', contentRange);
      }
      const inlinePlay = getQueryParam(req, 'inline') === '1';
      if (!inlinePlay && !rangeHeader) {
        res.setHeader('Content-Disposition', `attachment; filename="${slug}-msdos.zip"`);
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=604800, stale-while-revalidate=604800');
      if (contentLengthHeader) {
        res.setHeader('Content-Length', contentLengthHeader);
      }

      if (req.method === 'HEAD') {
        return res.status(zipRes.status === 206 ? 206 : 200).end();
      }

      const arrayBuffer = await zipRes.arrayBuffer();
      if (!rangeHeader && arrayBuffer.byteLength > MAX_ZIP_BYTES) {
        return res.status(413).json({ error: 'Pacote excede o limite máximo suportado.' });
      }
      const buffer = Buffer.from(arrayBuffer);

      res.status(zipRes.status === 206 ? 206 : 200);
      if (typeof res.send === 'function') {
        return res.send(buffer);
      }
      return res.end(buffer);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao baixar pacote MS-DOS' });
    }
  }

  if (action === 'emu') {
    const file = getQueryParam(req, 'file').trim().replace(/^\/+/, '');
    if (!ALLOWED_EMU_FILES.has(file)) {
      return res.status(400).json({ error: 'Arquivo do emulador não permitido.' });
    }

    try {
      const targetUrl = `${DOS_EMULATOR_BASE}/${file}`;
      const startParam = getQueryParam(req, 'start').trim();
      const endParam = getQueryParam(req, 'end').trim();
      const rawRangeHeader = Array.isArray(req.headers.range) ? req.headers.range[0] : req.headers.range;

      let rangeHeader: string | undefined;
      if (startParam !== '' && endParam !== '' && /^\d+$/.test(startParam) && /^\d+$/.test(endParam)) {
        const s = Number(startParam);
        const e = Number(endParam);
        if (s >= 0 && e >= s && (e - s + 1) <= 4 * 1024 * 1024) {
          rangeHeader = `bytes=${s}-${e}`;
        }
      } else if (rawRangeHeader && /^bytes=\d+-\d+$/.test(rawRangeHeader.trim())) {
        rangeHeader = rawRangeHeader.trim();
      }

      const fetchHeaders: Record<string, string> = {
        'User-Agent': BOT_UA,
        Referer: `${DOS_GAMES_ORIGIN}/`
      };
      if (rangeHeader && req.method !== 'HEAD') {
        fetchHeaders.Range = rangeHeader;
      }

      const upstream = await fetch(targetUrl, {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        headers: fetchHeaders,
        signal: AbortSignal.timeout(30000)
      });

      if (!upstream.ok && upstream.status !== 206) {
        return res.status(upstream.status === 404 ? 404 : 502).json({
          error: `Erro ao carregar runtime do emulador (HTTP ${upstream.status}).`
        });
      }

      const contentType = file.endsWith('.wasm')
        ? (rangeHeader ? 'application/octet-stream' : 'application/wasm')
        : file.endsWith('.css')
          ? 'text/css; charset=utf-8'
          : 'application/javascript; charset=utf-8';

      res.setHeader('Content-Type', contentType);
      res.setHeader('Accept-Ranges', 'bytes');
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) {
        res.setHeader('Content-Range', contentRange);
      }
      const contentLengthHeader = upstream.headers.get('content-length');
      if (contentLengthHeader) {
        res.setHeader('Content-Length', contentLengthHeader);
      }
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800');

      if (req.method === 'HEAD') {
        return res.status(upstream.status === 206 ? 206 : 200).end();
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      res.status(upstream.status === 206 ? 206 : 200);
      if (typeof res.send === 'function') {
        return res.send(buf);
      }
      return res.end(buf);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao carregar runtime do emulador' });
    }
  }

  return res.status(400).json({ error: 'Ação inválida.' });
}
