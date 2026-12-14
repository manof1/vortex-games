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

const SLIM_CATALOG_COLUMNS = [
  'id',
  'title',
  'slug',
  'cover_url',
  'short_description',
  'genres',
  'categories',
  'release_year',
  'release_date',
  'developer',
  'publisher',
  'repacker',
  'version',
  'repack_size',
  'original_size',
  'crack_status',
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

function sanitizeSlimLinks(rawLinks: any): any[] {
  if (!Array.isArray(rawLinks)) return [];
  const filtered: any[] = [];
  for (const link of rawLinks) {
    if (!link || typeof link !== 'object') continue;
    const urlStr = String(link.url || '').toLowerCase();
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
    filtered.push({
      id: link.id,
      type: link.type,
      format: link.format,
      platform: link.platform,
      label: link.label,
      url: link.url,
      hostName: link.hostName,
      size: link.size,
      language: link.language,
      isPtBrAudio: link.isPtBrAudio,
      isPtBrSubs: link.isPtBrSubs
    });
  }
  return filtered;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  // Cache na CDN Edge da Vercel por 5 minutos (s-maxage=300) + revalidação em segundo plano por 1 hora
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');

  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || DEFAULT_ANON_KEY;

  const supabase = createClient(supabaseUrl, supabaseKey);

  const idParam = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  const slugParam = Array.isArray(req.query.slug) ? req.query.slug[0] : req.query.slug;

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
        res.status(500).json({ error: error.message });
        return;
      }
      if (!data) {
        res.status(404).json({ error: 'Game not found' });
        return;
      }

      res.status(200).json({ game: data });
      return;
    }

    // 2. Modo Catálogo Paginado Resumido (/api/games?offset=0&limit=1000)
    const offsetRaw = Array.isArray(req.query.offset) ? req.query.offset[0] : req.query.offset;
    const limitRaw = Array.isArray(req.query.limit) ? req.query.limit[0] : req.query.limit;

    const offset = Math.max(0, parseInt(String(offsetRaw || '0'), 10) || 0);
    const limit = Math.min(1000, Math.max(1, parseInt(String(limitRaw || '1000'), 10) || 1000));

    const { data, error } = await supabase
      .from('games')
      .select(SLIM_CATALOG_COLUMNS)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    const rows = Array.isArray(data) ? data : [];
    const slimGames = rows
      .filter((row: any) => !/^zuko-(ps[1-5]|psp|vita)-/i.test(String(row?.id || '')))
      .map((row: any) => ({
        ...row,
        download_links: sanitizeSlimLinks(row.download_links)
      }));

    res.status(200).json({
      games: slimGames,
      offset,
      limit,
      hasMore: rows.length === limit
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro interno ao consultar catálogo' });
  }
}
