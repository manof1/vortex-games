interface VercelRequest {
  method?: string;
  query: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (data: any) => void;
  setHeader: (name: string, value: string) => void;
  end: (chunk?: any) => void;
}

const REPACKLAB_ORIGIN = 'https://repacklab.com';
const REPACKLAB_ADULT_CAT_ID = 66;
const REPACKLAB_EXCLUDED_CATS = '88,89'; // software, mobile-tech
const BOT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function decodeHtml(html: string): string {
  if (!html) return '';
  return html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#8211;/g, '–')
    .replace(/&#8212;/g, '—')
    .replace(/&#8217;/g, "'")
    .replace(/&#8220;/g, '"')
    .replace(/&#8221;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeSlug(text: string): string {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function mapGenres(rawGenreStr: string, isAdult: boolean): string[] {
  const mapped: string[] = [];
  const lower = (rawGenreStr || '').toLowerCase();
  if (lower.includes('action') || lower.includes('ação')) mapped.push('Ação');
  if (lower.includes('adventure') || lower.includes('aventura')) mapped.push('Aventura');
  if (lower.includes('rpg') || lower.includes('role-playing')) mapped.push('RPG');
  if (lower.includes('strategy') || lower.includes('estrat')) mapped.push('Estratégia');
  if (lower.includes('simulat')) mapped.push('Simulação');
  if (lower.includes('indie')) mapped.push('Indie');
  if (lower.includes('horror')) mapped.push('Terror');
  if (lower.includes('racing')) mapped.push('Corrida');
  if (lower.includes('sport')) mapped.push('Esportes');
  if (lower.includes('shooter') || lower.includes('fps')) mapped.push('Tiro / FPS');
  if (lower.includes('roguelike') || lower.includes('roguelite')) mapped.push('Roguelike');
  if (lower.includes('visual novel') || lower.includes('anime')) mapped.push('Visual Novel');
  if (lower.includes('survival')) mapped.push('Sobrevivência');
  if (isAdult && !mapped.includes('Adulto 18+')) mapped.push('Adulto 18+');
  if (mapped.length === 0) mapped.push(isAdult ? 'Adulto 18+' : 'Ação', 'PC Pré-Instalado');
  return Array.from(new Set(mapped)).slice(0, 4);
}

function extractSizeLabel(contentHtml: string): string {
  const storageField = contentHtml.match(/<strong>\s*Storage:\s*<\/strong>\s*([^<\n]+)/i)?.[1] || '';
  const sizeNum =
    storageField.match(/(\d+(?:[.,]\d+)?\s*(?:GB|MB))/i)?.[1] ||
    contentHtml.match(/(?:File\s*Size|Size|Storage)\s*:\s*[^<\d]{0,18}(\d+(?:[.,]\d+)?\s*(?:GB|MB))/i)?.[1];
  if (!sizeNum) return '4.0 GB';
  return sizeNum.replace(',', '.').replace(/\s+/g, ' ').trim().toUpperCase();
}

function detectHostName(url: string, label: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('datanodes.to')) return 'DataNodes';
  if (lower.includes('filekeeper.net')) return 'FileKeeper';
  if (lower.includes('gofile.io')) return 'GoFile';
  if (lower.includes('pixeldrain.com')) return 'PixelDrain';
  if (lower.includes('mega.nz')) return 'MEGA';
  if (lower.includes('1fichier.com')) return '1Fichier';
  if (lower.includes('mediafire.com')) return 'MediaFire';
  if (lower.includes('buzzheavier.com')) return 'Buzzheavier';
  if (/mirror/i.test(label)) return 'Mirror Direto';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Download Direto';
  }
}

function extractDownloadLinksFromHtml(fullHtml: string, postId: number, sizeLabel: string) {
  const btnsMatch = fullHtml.match(/<div\s+class="btns">([\s\S]*?)<\/div>/i)?.[1] || '';
  const seenUrls = new Set<string>();
  const links: Array<{
    id: string;
    type: 'direct' | 'mirror';
    format: 'direct';
    platform: 'PC';
    label: string;
    url: string;
    size: string;
    hostName: string;
  }> = [];

  for (const m of btnsMatch.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const rawUrl = String(m[1] || '').trim();
    const rawLabel = decodeHtml(m[2] || '');
    if (!/^https?:\/\//i.test(rawUrl)) continue;
    if (/discord\.gg|discord\.com|t\.me|x\.com|twitter\.com|reddit\.com/i.test(rawUrl)) continue;
    if (/apk\s*port|android|macos\s*port/i.test(rawLabel)) continue;
    if (seenUrls.has(rawUrl)) continue;
    seenUrls.add(rawUrl);

    const host = detectHostName(rawUrl, rawLabel);
    const isMirror = links.length > 0 || /mirror/i.test(rawLabel);
    links.push({
      id: `dl-repacklab-${postId}-${links.length + 1}`,
      type: isMirror ? 'mirror' : 'direct',
      format: 'direct',
      platform: 'PC',
      label: isMirror
        ? `Mirror Direto: ${host} (RepackLab Pré-Instalado)`
        : `Download Direto: ${host} (RepackLab Pré-Instalado)`,
      url: rawUrl,
      size: sizeLabel,
      hostName: host
    });
  }

  return links;
}

function normalizeWpPostSummary(post: any) {
  const cats: number[] = Array.isArray(post?.categories) ? post.categories : [];
  const isAdult = cats.includes(REPACKLAB_ADULT_CAT_ID);
  const rawTitle = decodeHtml(post?.title?.rendered || '');
  const cleanTitle = rawTitle.replace(/\s+(?:PC\s+)?Free\s+Download$/i, '').trim();
  const coverUrl =
    post?._embedded?.['wp:featuredmedia']?.[0]?.source_url ||
    post?.content?.rendered?.match(/https:\/\/repacklab\.com\/wp-content\/uploads\/[^"'\s<>]+\.(?:jpg|jpeg|png|webp)/i)?.[0] ||
    '';

  return {
    postId: Number(post.id),
    slug: String(post.slug || ''),
    url: String(post.link || ''),
    title: cleanTitle,
    coverUrl,
    date: String(post.date || ''),
    isAdult,
    sizeLabel: extractSizeLabel(String(post?.content?.rendered || ''))
  };
}

async function hydrateRepackLabPost(wpPost: any) {
  const postId = Number(wpPost.id);
  const postUrl = String(wpPost.link || '').trim();
  if (!postId || !postUrl) {
    throw new Error('Dados inválidos do post RepackLab.');
  }

  const pageRes = await fetch(postUrl, {
    headers: { 'User-Agent': BOT_UA },
    signal: AbortSignal.timeout(10000)
  });
  const fullHtml = pageRes.ok ? await pageRes.text() : '';
  const contentHtml = String(wpPost?.content?.rendered || fullHtml);

  const cats: number[] = Array.isArray(wpPost?.categories) ? wpPost.categories : [];
  const isAdult =
    cats.includes(REPACKLAB_ADULT_CAT_ID) ||
    /\b(?:adult\s+release|nsfw|hentai|porn|18\+)\b/i.test(decodeHtml(wpPost?.title?.rendered || '') + ' ' + decodeHtml(wpPost?.excerpt?.rendered || ''));

  const rawTitle = decodeHtml(wpPost?.title?.rendered || '');
  const title = rawTitle.replace(/\s+(?:PC\s+)?Free\s+Download$/i, '').trim();
  const sizeLabel = extractSizeLabel(contentHtml);
  const downloadLinks = extractDownloadLinksFromHtml(fullHtml, postId, sizeLabel);

  if (downloadLinks.length === 0) {
    throw new Error(`Nenhum link de download direto encontrado em "${title}".`);
  }

  const genreRaw = decodeHtml(contentHtml.match(/<strong>\s*Genre:\s*<\/strong>\s*([^<\n]+)/i)?.[1] || 'Action, Adventure');
  const developer = decodeHtml(contentHtml.match(/<strong>\s*Developer:\s*<\/strong>\s*([^<\n]+)/i)?.[1] || 'RepackLab Release') || 'RepackLab Release';
  const publisher = decodeHtml(contentHtml.match(/<strong>\s*Publisher:\s*<\/strong>\s*([^<\n]+)/i)?.[1] || developer) || developer;
  const releaseYear =
    Number(contentHtml.match(/<strong>\s*Release Year:\s*<\/strong>\s*(\d{4})/i)?.[1] || String(wpPost.date || '').slice(0, 4)) ||
    new Date().getFullYear();

  const os = decodeHtml(contentHtml.match(/<strong>\s*OS:\s*<\/strong>\s*([^<\n]+)/i)?.[1] || 'Windows 10/11 (64-bit)');
  const cpu = decodeHtml(contentHtml.match(/<strong>\s*CPU:\s*<\/strong>\s*([^<\n]+)/i)?.[1] || 'Intel Core i5 / AMD Ryzen 5');
  const ram = decodeHtml(contentHtml.match(/<strong>\s*RAM:\s*<\/strong>\s*([^<\n]+)/i)?.[1] || '8 GB RAM');
  const gpu = decodeHtml(contentHtml.match(/<strong>\s*GPU:\s*<\/strong>\s*([^<\n]+)/i)?.[1] || 'NVIDIA GTX 1060 / RX 580');

  const featuredCover = wpPost?._embedded?.['wp:featuredmedia']?.[0]?.source_url || '';
  const bodyShots = [...new Set(
    [...contentHtml.matchAll(/https:\/\/repacklab\.com\/wp-content\/uploads\/[^"'\s<>]+\.(?:jpg|jpeg|png|webp)/gi)]
      .map(m => m[0])
      .filter(u => !/REPACKLAB-BACKGROUND|favicon|banner|70-100/i.test(u))
  )].slice(0, 5);
  const coverUrl = featuredCover || bodyShots[0] || '';

  const rawSummary = decodeHtml(
    contentHtml.match(/<section[^>]*id="game-summary"[^>]*>([\s\S]*?)<\/section>/i)?.[1] ||
      wpPost?.excerpt?.rendered ||
      ''
  )
    .replace(new RegExp(`${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*PC\\s*Free\\s*Download\\s*Repacklab`, 'gi'), '')
    .replace(/RepackLab TOP 10 GAMES/gi, '')
    .trim();

  const description =
    rawSummary.slice(0, 520) ||
    `${title} — versão pré-instalada para PC disponível via RepackLab com links diretos verificados.`;

  const genres = mapGenres(genreRaw, isAdult);
  const categories = isAdult ? ['RepackLab', 'Adulto 18+'] : ['RepackLab', 'Lançamentos'];
  const tags = isAdult
    ? ['RepackLab', 'Adulto 18+', 'Pré-Instalado', ...genres.slice(0, 2)]
    : ['RepackLab', 'Pré-Instalado', 'PC Direto', ...genres.slice(0, 2)];

  const baseSlug = makeSlug(String(wpPost.slug || title).replace(/-free-download$/i, ''));
  const gameId = `repacklab-${postId}`;
  const gameSlug = `${baseSlug || gameId}-repacklab`;

  return {
    id: gameId,
    title: title.slice(0, 100),
    slug: gameSlug,
    coverUrl,
    bannerUrl: bodyShots[0] || coverUrl,
    shortDescription: description.slice(0, 180) + (description.length > 180 ? '...' : ''),
    description,
    genres,
    categories,
    releaseYear,
    releaseDate: String(wpPost.date || '').slice(0, 10) || String(releaseYear),
    developer,
    publisher,
    repackInfo: {
      repacker: 'RepackLab',
      version: isAdult ? 'Pré-Instalado (+18)' : 'Pré-Instalado [PC]',
      repackSize: sizeLabel,
      originalSize: sizeLabel,
      crackStatus: 'DRM Free' as const,
      crackGroup: 'RepackLab'
    },
    downloadLinks,
    systemRequirements: {
      minimum: {
        os,
        processor: cpu,
        memory: ram,
        graphics: gpu,
        storage: `${sizeLabel} livres`,
        directx: 'Versão 11 / 12'
      },
      recommended: {
        os: 'Windows 10/11 (64-bit)',
        processor: cpu,
        memory: ram,
        graphics: gpu,
        storage: `${sizeLabel} em SSD`,
        directx: 'Versão 12'
      }
    },
    rating: 0,
    totalVotes: 0,
    screenshots: bodyShots.length > 0 ? bodyShots : [coverUrl],
    tags,
    downloadsCount: 0,
    viewsCount: 0,
    createdAt: wpPost.date ? new Date(wpPost.date).toISOString() : new Date().toISOString(),
    hasPtBrAudio: false,
    hasPtBrSubs: false,
    hasPcTorrent: false,
    hasPkgFormat: false,
    isAdult,
    sourceOrigin: 'RepackLab' as const,
    originalTrackerUrl: postUrl,
    platform: 'PC'
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const action = String(req.query.action || 'browse');

  try {
    if (action === 'search') {
      const q = String(req.query.q || '').trim();
      if (q.length < 2) {
        return res.status(200).json({ items: [] });
      }
      const filter = String(req.query.filter || 'all');
      const qs = new URLSearchParams({
        search: q,
        per_page: '20',
        _embed: '1'
      });
      if (filter === 'games') {
        qs.set('categories_exclude', `${REPACKLAB_ADULT_CAT_ID},${REPACKLAB_EXCLUDED_CATS}`);
      } else if (filter === 'adult') {
        qs.set('categories', String(REPACKLAB_ADULT_CAT_ID));
      } else {
        qs.set('categories_exclude', REPACKLAB_EXCLUDED_CATS);
      }

      const apiRes = await fetch(`${REPACKLAB_ORIGIN}/wp-json/wp/v2/posts?${qs.toString()}`, {
        headers: { 'User-Agent': BOT_UA },
        signal: AbortSignal.timeout(10000)
      });
      if (!apiRes.ok) {
        return res.status(502).json({ error: `Busca RepackLab retornou HTTP ${apiRes.status}` });
      }
      const posts: any[] = await apiRes.json();
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
      return res.status(200).json({
        items: Array.isArray(posts) ? posts.map(normalizeWpPostSummary) : []
      });
    }

    if (action === 'import') {
      const idParam = Number(req.query.id || 0);
      const urlParam = String(req.query.url || '').trim();
      let wpPost: any = null;

      if (idParam > 0) {
        const pRes = await fetch(`${REPACKLAB_ORIGIN}/wp-json/wp/v2/posts/${idParam}?_embed=1`, {
          headers: { 'User-Agent': BOT_UA },
          signal: AbortSignal.timeout(10000)
        });
        if (pRes.ok) wpPost = await pRes.json();
      } else if (urlParam) {
        const parsed = new URL(urlParam, REPACKLAB_ORIGIN);
        if (parsed.hostname !== 'repacklab.com' && parsed.hostname !== 'www.repacklab.com') {
          return res.status(400).json({ error: 'URL inválida do RepackLab.' });
        }
        const slug = parsed.pathname.replace(/^\/+|\/+$/g, '').split('/')[0];
        const pRes = await fetch(`${REPACKLAB_ORIGIN}/wp-json/wp/v2/posts?slug=${encodeURIComponent(slug)}&_embed=1`, {
          headers: { 'User-Agent': BOT_UA },
          signal: AbortSignal.timeout(10000)
        });
        if (pRes.ok) {
          const arr = await pRes.json();
          wpPost = Array.isArray(arr) ? arr[0] : null;
        }
      }

      if (!wpPost) {
        return res.status(404).json({ error: 'Jogo não encontrado no RepackLab.' });
      }

      const game = await hydrateRepackLabPost(wpPost);
      res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=3600, stale-while-revalidate=86400');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      return res.status(200).json({ game });
    }

    // Default: browse
    const page = Math.max(1, Math.min(1000, Number(req.query.page || 1) || 1));
    const filter = String(req.query.filter || 'all');
    const qs = new URLSearchParams({
      page: String(page),
      per_page: '20',
      _embed: '1'
    });
    if (filter === 'games') {
      qs.set('categories_exclude', `${REPACKLAB_ADULT_CAT_ID},${REPACKLAB_EXCLUDED_CATS}`);
    } else if (filter === 'adult') {
      qs.set('categories', String(REPACKLAB_ADULT_CAT_ID));
    } else {
      qs.set('categories_exclude', REPACKLAB_EXCLUDED_CATS);
    }

    const apiRes = await fetch(`${REPACKLAB_ORIGIN}/wp-json/wp/v2/posts?${qs.toString()}`, {
      headers: { 'User-Agent': BOT_UA },
      signal: AbortSignal.timeout(10000)
    });
    if (!apiRes.ok) {
      return res.status(502).json({ error: `RepackLab API retornou HTTP ${apiRes.status}` });
    }
    const posts: any[] = await apiRes.json();
    const total = Number(apiRes.headers.get('x-wp-total') || 0);
    const totalPages = Number(apiRes.headers.get('x-wp-totalpages') || 1);

    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400');
    res.setHeader('CDN-Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
    return res.status(200).json({
      page,
      total,
      totalPages,
      items: Array.isArray(posts) ? posts.map(normalizeWpPostSummary) : []
    });
  } catch (err: any) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(500).json({ error: err?.message || 'Erro interno no serviço RepackLab.' });
  }
}
