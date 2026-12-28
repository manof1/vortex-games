import { createClient } from '@supabase/supabase-js';

interface VercelRequest {
  method?: string;
  query: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  setHeader: (name: string, value: string) => VercelResponse | void;
  json: (data: any) => void;
  end: () => void;
}

const DEFAULT_SUPABASE_URL = 'https://vcegxjfqmufdmyrhufan.supabase.co';
const DEFAULT_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZjZWd4amZxbXVmZG15cmh1ZmFuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEzMjgzOTAsImV4cCI6MjEwNjkwNDM5MH0.t-QVE78O6Clb4KKo8hhb1iXnIxXqhnxZgIoMK3D6Tdw';

const SUPABASE_MAX_ROWS = 1000;
const MAX_API_LIMIT = 2000;

const SLIM_CATALOG_COLUMNS = [
  'id',
  'title',
  'slug',
  'cover_url',
  'genres',
  'categories',
  'release_year',
  'repacker',
  'version',
  'repack_size',
  'crack_group',
  'title_id',
  'source_origin',
  'has_pkg_format',
  'has_pc_torrent',
  'has_pt_br_audio',
  'has_pt_br_subs',
  'tags',
  'languages',
  'rating',
  'total_votes',
  'downloads_count',
  'views_count',
  'is_featured',
  'is_trending',
  'created_at',
  'platform',
  'download_links'
].join(',');

function setPublicCache(res: VercelResponse, maxAge: number, sMaxAge: number, swr = 604800) {
  res.setHeader('Cache-Control', `public, max-age=${maxAge}, s-maxage=${sMaxAge}, stale-while-revalidate=${swr}`);
  res.setHeader('CDN-Cache-Control', `public, s-maxage=${sMaxAge}, stale-while-revalidate=${swr}`);
}

function isQuotaError(message?: string): boolean {
  const low = String(message || '').toLowerCase();
  return low.includes('exceed_egress_quota') || low.includes('restricted') || low.includes('quota');
}

function compactSlimLinks(rawLinks: any, repackSize?: string): any[] {
  if (!Array.isArray(rawLinks)) return [];
  const filtered: any[] = [];
  const seenKey = new Set<string>();

  for (const link of rawLinks) {
    if (!link || typeof link !== 'object') continue;
    const rawUrl = String(link.url || '');
    const urlStr = rawUrl.toLowerCase();
    const labelStr = String(link.label || '').toLowerCase();
    const hostStr = String(link.hostName || '').toLowerCase();
    if (
      urlStr.includes('riotpixels.com') ||
      labelStr.includes('riotpixels') ||
      hostStr.includes('riotpixels') ||
      urlStr.includes('thezukostore') ||
      urlStr.includes('zukostore') ||
      labelStr.includes('thezukostore') ||
      labelStr.includes('zukostore') ||
      hostStr.includes('thezukostore') ||
      hostStr.includes('zukostore')
    ) {
      continue;
    }

    const isArchiveRom = urlStr.includes('archive.org/download/') || urlStr.includes('archive.org/items/');
    const dedupKey = `${link.type || ''}|${link.format || ''}|${link.platform || ''}|${isArchiveRom ? urlStr : ''}`;
    if (seenKey.has(dedupKey)) continue;
    seenKey.add(dedupKey);

    const compact: Record<string, any> = {};
    if (link.type) compact.type = link.type;
    if (link.format) compact.format = link.format;
    if (link.platform) compact.platform = link.platform;
    if (link.size && link.size !== repackSize) compact.size = link.size;
    if (link.isPtBrAudio) compact.isPtBrAudio = true;
    if (link.language && String(link.language).toLowerCase().includes('dublado')) {
      compact.language = link.language;
    }
    // Mantém apenas URLs de ROMs diretas do Internet Archive para o selo "Jogar Online";
    // magnets/mirrors completos são carregados sob demanda via /api/games?id=...
    if (isArchiveRom) {
      compact.url = rawUrl;
    }

    filtered.push(compact);
    if (filtered.length >= 3) break;
  }
  return filtered;
}

function compactGameRow(row: any): Record<string, any> {
  const out: Record<string, any> = {
    id: row.id,
    title: row.title,
    slug: row.slug
  };
  if (row.cover_url) out.cover_url = row.cover_url;
  if (Array.isArray(row.genres) && row.genres.length > 0) out.genres = row.genres;
  if (Array.isArray(row.categories) && row.categories.length > 0) out.categories = row.categories;
  if (row.release_year) out.release_year = row.release_year;
  if (row.repacker) out.repacker = row.repacker;
  if (row.version) out.version = row.version;
  if (row.repack_size) out.repack_size = row.repack_size;
  if (row.crack_group) out.crack_group = row.crack_group;
  if (row.title_id) out.title_id = row.title_id;
  if (row.source_origin) out.source_origin = row.source_origin;
  if (row.has_pkg_format) out.has_pkg_format = true;
  if (row.has_pc_torrent) out.has_pc_torrent = true;
  if (row.has_pt_br_audio) out.has_pt_br_audio = true;
  if (row.has_pt_br_subs) out.has_pt_br_subs = true;
  if (Array.isArray(row.tags) && row.tags.length > 0) out.tags = row.tags;
  if (Array.isArray(row.languages) && row.languages.length > 0) out.languages = row.languages;
  if (Number(row.rating) > 0) out.rating = Number(row.rating);
  if (Number(row.total_votes) > 0) out.total_votes = Number(row.total_votes);
  if (Number(row.downloads_count) > 0) out.downloads_count = Number(row.downloads_count);
  if (Number(row.views_count) > 0) out.views_count = Number(row.views_count);
  if (row.is_featured) out.is_featured = true;
  if (row.is_trending) out.is_trending = true;
  if (row.created_at) out.created_at = row.created_at;
  if (row.platform) out.platform = row.platform;

  const links = compactSlimLinks(row.download_links, row.repack_size);
  if (links.length > 0) out.download_links = links;

  return out;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Cache-Control', 'no-store');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || DEFAULT_ANON_KEY;

  const supabase = createClient(supabaseUrl, supabaseKey);

  const idParam = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  const slugParam = Array.isArray(req.query.slug) ? req.query.slug[0] : req.query.slug;
  const sinceRaw = Array.isArray(req.query.since) ? req.query.since[0] : req.query.since;

  try {
    // 1. Modo Detalhe Sob Demanda (/api/games?id=... ou ?slug=...)
    if (idParam || slugParam) {
      let query = supabase.from('games').select('*');
      if (idParam) {
        query = query.eq('id', idParam);
      } else if (slugParam) {
        query = query.eq('slug', slugParam);
      }

      const { data, error } = await query.maybeSingle();
      if (error) {
        res.setHeader('Cache-Control', 'no-store');
        const quota = isQuotaError(error.message);
        res.status(quota ? 429 : 500).json({ error: error.message, ...(quota ? { quotaRestricted: true } : {}) });
        return;
      }
      if (!data) {
        res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900');
        res.status(404).json({ error: 'Game not found' });
        return;
      }

      setPublicCache(res, 600, 3600, 86400);
      res.status(200).json({ game: data });
      return;
    }

    // 2. Modo Delta Sync (/api/games?since=<ISO>&limit=1000) — retorna apenas jogos novos
    if (sinceRaw) {
      const parsedMs = Date.parse(String(sinceRaw));
      if (Number.isNaN(parsedMs)) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(400).json({ error: 'Parâmetro "since" inválido (use data ISO).' });
        return;
      }
      const sinceIso = new Date(parsedMs).toISOString();
      const limitRaw = Array.isArray(req.query.limit) ? req.query.limit[0] : req.query.limit;
      const deltaLimit = Math.min(SUPABASE_MAX_ROWS, Math.max(1, parseInt(String(limitRaw || '1000'), 10) || 1000));

      const { data, error } = await supabase
        .from('games')
        .select(SLIM_CATALOG_COLUMNS)
        .gt('created_at', sinceIso)
        .order('created_at', { ascending: false })
        .limit(deltaLimit);

      if (error) {
        res.setHeader('Cache-Control', 'no-store');
        const quota = isQuotaError(error.message);
        res.status(quota ? 429 : 500).json({ error: error.message, ...(quota ? { quotaRestricted: true } : {}) });
        return;
      }

      const rows = Array.isArray(data) ? data : [];
      const slimGames = rows
        .filter((row: any) => !/^zuko-(ps[1-5]|psp|vita)-/i.test(String(row?.id || '')))
        .map(compactGameRow);

      setPublicCache(res, 300, 3600, 86400);
      res.status(200).json({
        games: slimGames,
        isDelta: true,
        since: sinceIso,
        hasMore: rows.length === deltaLimit
      });
      return;
    }

    // 3. Modo Catálogo Paginado Compacto (/api/games?offset=0&limit=2000)
    const offsetRaw = Array.isArray(req.query.offset) ? req.query.offset[0] : req.query.offset;
    const limitRaw = Array.isArray(req.query.limit) ? req.query.limit[0] : req.query.limit;
    const withCountRaw = Array.isArray(req.query.withCount) ? req.query.withCount[0] : req.query.withCount;

    const offset = Math.max(0, parseInt(String(offsetRaw || '0'), 10) || 0);
    const limit = Math.min(MAX_API_LIMIT, Math.max(1, parseInt(String(limitRaw || String(MAX_API_LIMIT)), 10) || MAX_API_LIMIT));
    const includeCount = offset === 0 && (withCountRaw === '1' || withCountRaw === 'true');

    // Divide em sub-faixas paralelas de até 1000 linhas (respeita max-rows padrão do PostgREST)
    const slices: Array<{ from: number; to: number; withExactCount: boolean }> = [];
    for (let start = 0; start < limit; start += SUPABASE_MAX_ROWS) {
      const size = Math.min(SUPABASE_MAX_ROWS, limit - start);
      slices.push({
        from: offset + start,
        to: offset + start + size - 1,
        withExactCount: includeCount && start === 0
      });
    }

    const sliceResults = await Promise.all(
      slices.map(slice =>
        supabase
          .from('games')
          .select(SLIM_CATALOG_COLUMNS, slice.withExactCount ? { count: 'exact' } : undefined)
          .order('created_at', { ascending: false })
          .range(slice.from, slice.to)
      )
    );

    const rows: any[] = [];
    let totalCount: number | undefined;

    for (let i = 0; i < sliceResults.length; i++) {
      const result = sliceResults[i];
      if (result.error) {
        if (i === 0) {
          res.setHeader('Cache-Control', 'no-store');
          const quota = isQuotaError(result.error.message);
          res.status(quota ? 429 : 500).json({ error: result.error.message, ...(quota ? { quotaRestricted: true } : {}) });
          return;
        }
        break;
      }
      if (typeof result.count === 'number') {
        totalCount = result.count;
      }
      if (Array.isArray(result.data) && result.data.length > 0) {
        rows.push(...result.data);
      }
      if (!Array.isArray(result.data) || result.data.length < (slices[i].to - slices[i].from + 1)) {
        break;
      }
    }

    const slimGames = rows
      .filter((row: any) => !/^zuko-(ps[1-5]|psp|vita)-/i.test(String(row?.id || '')))
      .map(compactGameRow);

    // Cache longo na CDN da Vercel (24h fresh + 7d SWR) e 1h no navegador
    setPublicCache(res, 3600, 86400, 604800);
    res.status(200).json({
      games: slimGames,
      offset,
      limit,
      hasMore: typeof totalCount === 'number' ? offset + rows.length < totalCount : rows.length === limit,
      ...(typeof totalCount === 'number' ? { totalCount } : {})
    });
  } catch (err: any) {
    res.setHeader('Cache-Control', 'no-store');
    const quota = isQuotaError(err?.message);
    res.status(quota ? 429 : 500).json({
      error: err?.message || 'Erro interno ao consultar catálogo',
      ...(quota ? { quotaRestricted: true } : {})
    });
  }
}
