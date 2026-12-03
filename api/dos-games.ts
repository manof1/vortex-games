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
const BOT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) BOX161TorrentBot/1.0';
const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{0,120}$/;
const ALLOWED_SORTS = new Set(['popular', 'rating', 'year', 'title']);
const MAX_ZIP_BYTES = 100 * 1024 * 1024; // 100 MB safety limit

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

      res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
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

      const isPlayable = Boolean(zipHeadRes && zipHeadRes.ok);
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
        bundleDownloadPath: isPlayable ? `/api/dos-games?action=bundle&slug=${encodeURIComponent(slug)}` : null,
        bundleSizeBytes: Number.isFinite(bundleSizeBytes) ? bundleSizeBytes : null,
        bundleSizeLabel: formatBytes(bundleSizeBytes),
        ratingValue: ldGame?.aggregateRating?.ratingValue ? Number(ldGame.aggregateRating.ratingValue) : null
      };

      res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      return res.status(200).json({ game: detail });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Falha ao carregar detalhes do jogo MS-DOS' });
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

      const zipRes = await fetch(targetZipUrl, {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        headers: {
          'User-Agent': BOT_UA,
          Referer: refererUrl
        },
        signal: AbortSignal.timeout(30000)
      });

      if (!zipRes.ok) {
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
      if (declaredSize > MAX_ZIP_BYTES) {
        return res.status(413).json({ error: 'Pacote excede o limite máximo suportado pelo proxy.' });
      }

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${slug}-msdos.zip"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
      if (contentLengthHeader) {
        res.setHeader('Content-Length', contentLengthHeader);
      }

      if (req.method === 'HEAD') {
        return res.status(200).end();
      }

      const arrayBuffer = await zipRes.arrayBuffer();
      if (arrayBuffer.byteLength > MAX_ZIP_BYTES) {
        return res.status(413).json({ error: 'Pacote excede o limite máximo suportado.' });
      }
      const buffer = Buffer.from(arrayBuffer);

      res.status(200);
      if (typeof res.send === 'function') {
        return res.send(buffer);
      }
      return res.end(buffer);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao baixar pacote MS-DOS' });
    }
  }

  return res.status(400).json({ error: 'Ação inválida.' });
}
