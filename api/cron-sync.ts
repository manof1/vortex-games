import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

interface VercelRequest {
  method?: string;
  query: Record<string, string | string[] | undefined>;
  body?: any;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (data: any) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

const DEFAULT_SUPABASE_URL = 'https://vcegxjfqmufdmyrhufan.supabase.co';
const DEFAULT_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZjZWd4amZxbXVmZG15cmh1ZmFuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEzMjgzOTAsImV4cCI6MjEwNjkwNDM5MH0.t-QVE78O6Clb4KKo8hhb1iXnIxXqhnxZgIoMK3D6Tdw';
const BOT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) VortexGamesBot/1.0';
const OLD_GAMES_PER_SITE_PER_DAY = 10;
const BACKFILL_DEADLINE_ISO = '2026-12-31T23:59:59.999Z';

function decodeHtml(html: string): string {
  if (!html) return '';
  return html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#8211;/g, '–')
    .replace(/&#8217;/g, "'")
    .replace(/&#8220;/g, '"')
    .replace(/&#8221;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toWpIsoNoMs(dateLike: string): string {
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

async function fetchJsonSafe(url: string): Promise<{ ok: boolean; status: number; headers: Headers; data: any }> {
  const res = await fetch(url, { headers: { 'User-Agent': BOT_UA, Accept: 'application/json' } });
  const text = await res.text();
  if (!res.ok) return { ok: false, status: res.status, headers: res.headers, data: null };
  try {
    return { ok: true, status: res.status, headers: res.headers, data: JSON.parse(text) };
  } catch {
    return { ok: false, status: res.status, headers: res.headers, data: null };
  }
}

function toUtcIso(post: any): string {
  if (post?.date_gmt) {
    const d = new Date(post.date_gmt.endsWith('Z') ? post.date_gmt : `${post.date_gmt}Z`);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  if (post?.date) {
    const d = new Date(post.date);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return new Date().toISOString();
}

function makeSlug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '') || 'game';
}

function ensureUniqueSlug(desiredSlug: string, suffix: string, existingSlugs: Set<string>): string {
  const base = desiredSlug.slice(0, 88);
  if (!existingSlugs.has(base)) {
    existingSlugs.add(base);
    return base;
  }
  const withSuffix = `${base}-${suffix}`.slice(0, 96);
  if (!existingSlugs.has(withSuffix)) {
    existingSlugs.add(withSuffix);
    return withSuffix;
  }
  let n = 2;
  while (existingSlugs.has(`${withSuffix}-${n}`)) n++;
  const finalSlug = `${withSuffix}-${n}`.slice(0, 100);
  existingSlugs.add(finalSlug);
  return finalSlug;
}

function mapGenres(rawText: string): string[] {
  const mapped = new Set<string>();
  const low = (rawText || '').toLowerCase();
  if (low.includes('action') || low.includes('ação')) mapped.add('Ação');
  if (low.includes('adventure') || low.includes('aventura')) mapped.add('Aventura');
  if (low.includes('rpg') || low.includes('role-playing')) mapped.add('RPG');
  if (low.includes('strategy') || low.includes('puzzle') || low.includes('estratégia')) mapped.add('Estratégia');
  if (low.includes('racing') || low.includes('driving') || low.includes('corrida')) mapped.add('Corrida');
  if (low.includes('simulation') || low.includes('simulator') || low.includes('simulação')) mapped.add('Simulação');
  if (low.includes('horror') || low.includes('terror')) mapped.add('Terror');
  if (low.includes('sport') || low.includes('esporte')) mapped.add('Esportes');
  if (low.includes('indie')) mapped.add('Indie');
  if (low.includes('shooter') || low.includes('fps')) mapped.add('FPS');
  if (mapped.size === 0) {
    mapped.add('Ação');
    mapped.add('Aventura');
  }
  return Array.from(mapped);
}

function parseFitGirlPost(post: any) {
  const rawTitle = decodeHtml(post.title?.rendered || '');
  if (!rawTitle) return null;

  const content = post.content?.rendered || '';
  const allMagnets = [...content.matchAll(/href="(magnet:\?[^"]+)"/gi)].map(m => m[1]);
  if (allMagnets.length === 0) return null; // Pula digests/notícias sem repack

  const cleanTitle = rawTitle.replace(/\s*–\s*v.*$/, '').replace(/\[.*\]/, '').trim() || rawTitle;
  const baseSlug = makeSlug(cleanTitle);
  const id = `fg-${baseSlug.slice(0, 45)}`;

  const match1337x = content.match(/1337x[\s\S]*?href="(magnet:\?[^"]+)"/i);
  const matchRuTor = content.match(/RuTor[\s\S]*?href="(magnet:\?[^"]+)"/i);
  const primaryMagnet = match1337x ? match1337x[1] : allMagnets[0];
  const secondaryMagnet = matchRuTor ? matchRuTor[1] : (allMagnets[1] || allMagnets[0]);

  const sizeMatch = content.match(/Repack Size:.*?([\d.,]+\s*[MG]B)/i) || content.match(/from ([\d.,]+\s*[MG]B)/i);
  const origSizeMatch = content.match(/Original Size:.*?([\d.,]+\s*[MG]B)/i) || content.match(/to ([\d.,]+\s*[MG]B)/i);
  const repackSize = sizeMatch ? sizeMatch[1] : '30 GB';
  const originalSize = origSizeMatch ? origSizeMatch[1] : '50 GB';

  const imgMatch = content.match(/<img[^>]+src="([^">]+)"/i);
  const coverUrl = (imgMatch && !imgMatch[1].includes('fg_updates'))
    ? imgMatch[1]
    : 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=800&q=80';

  const riotMatches = [...content.matchAll(/src="(http[^"]+riotpixels[^"]+)"/gi)].map(m => m[1]);
  let screenshots = riotMatches.map(u => u.replace(/^http:/, 'https:').replace(/\.240p\.jpg$/, ''));
  if (screenshots.length === 0) {
    screenshots = [...content.matchAll(/<img[^>]+src="([^">]+)"/gi)]
      .map(m => m[1])
      .filter(u => !u.includes('emoji') && !u.includes('torrent-stats') && !u.includes('fg_updates'))
      .slice(0, 5);
  }
  if (screenshots.length === 0) screenshots = [coverUrl];

  const rawMirrors = [...content.matchAll(/<a\s+[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)]
    .map(m => ({ url: m[1], text: m[2].replace(/<[^>]+>/g, '').trim() }))
    .filter(l =>
      l.url.startsWith('http') &&
      !l.url.includes('fitgirl-repacks.site') &&
      !l.url.includes('wp-content') &&
      !l.url.toLowerCase().includes('riotpixels') &&
      !l.url.startsWith('magnet:')
    );

  const downloadLinks: any[] = [
    {
      id: `dl-fg-${baseSlug}`,
      type: 'magnet',
      format: 'torrent',
      platform: 'PC',
      label: '1337x | [magnet] (FitGirl Oficial)',
      url: primaryMagnet,
      size: repackSize,
      seeders: 3500,
      hostName: '1337x (FitGirl Repack)'
    }
  ];
  if (secondaryMagnet && secondaryMagnet !== primaryMagnet) {
    downloadLinks.push({
      id: `dl-fg-rutor-${baseSlug}`,
      type: 'magnet',
      format: 'torrent',
      platform: 'PC',
      label: 'RuTor | [magnet] (Mirror Alternativo)',
      url: secondaryMagnet,
      size: repackSize,
      seeders: 1800,
      hostName: 'RuTor Tracker'
    });
  }
  if (rawMirrors[0]?.url) {
    downloadLinks.push({
      id: `dl-fg-direct-${baseSlug}`,
      type: 'direct',
      format: 'direct',
      platform: 'PC',
      label: rawMirrors[0].text.length > 2 ? `Mirror Direto: ${rawMirrors[0].text.slice(0, 30)}` : 'Mirror Direto: Servidor Rápido',
      url: rawMirrors[0].url,
      size: repackSize,
      hostName: 'Servidor Direto'
    });
  }

  const createdAt = toUtcIso(post);
  const pubDate = new Date(createdAt);
  const numSize = parseFloat(repackSize.replace(/[^0-9.]/g, '')) || 30;
  const genreLine = content.match(/Genres\/Tags:\s*([^\n<]+)/i)?.[1] || '';

  return {
    id,
    title: cleanTitle.slice(0, 100),
    slug: baseSlug.slice(0, 100),
    cover_url: coverUrl,
    banner_url: coverUrl,
    short_description: `Repack oficial FitGirl para ${cleanTitle}. Descompactação sem perdas e instalação otimizada para PC.`,
    description: `Lançamento oficial da FitGirl Repacks para ${cleanTitle}. Inclui compressão máxima de dados sem perdas de áudio ou vídeo, arquivos intactos verificados e crack pré-aplicado.`,
    genres: mapGenres(genreLine),
    categories: ['Lançamentos', 'Repacks', ...(numSize <= 15 ? ['Repacks Leves'] : [])],
    release_year: pubDate.getFullYear() || 2024,
    release_date: pubDate.toLocaleDateString('pt-BR'),
    developer: 'Estúdio Oficial',
    publisher: 'FitGirl Repacks',
    repacker: 'FitGirl Repack',
    version: rawTitle.slice(0, 80),
    repack_size: repackSize,
    original_size: originalSize,
    crack_status: 'Crackeado',
    crack_group: 'RUNE / TENOKE',
    has_pc_torrent: true,
    has_pt_br_subs: true,
    rating: 0,
    total_votes: 0,
    downloads_count: 0,
    views_count: 0,
    is_trending: false,
    download_links: downloadLinks,
    system_requirements: {
      minimum: {
        os: 'Windows 10 64-bit',
        processor: 'Intel Core i5-8400 ou AMD Ryzen 5 2600',
        memory: numSize > 40 ? '16 GB RAM' : '8 GB RAM',
        graphics: 'NVIDIA GeForce GTX 1060 (6 GB) ou AMD Radeon RX 580',
        storage: `${Math.ceil(numSize * 1.5)} GB de espaço livre`,
        directx: 'Versão 12'
      },
      recommended: {
        os: 'Windows 10/11 64-bit',
        processor: 'Intel Core i7-10700 ou AMD Ryzen 7 3700X',
        memory: '16 GB RAM',
        graphics: 'NVIDIA GeForce RTX 3060 ou AMD Radeon RX 6600 XT',
        storage: `${Math.ceil(numSize * 1.5)} GB em SSD`,
        directx: 'Versão 12'
      }
    },
    screenshots,
    tags: ['FitGirl Repack', 'Torrent PC', 'Compressão Sem Perdas'],
    source_origin: 'FitGirl',
    platform: 'PC',
    created_at: createdAt
  };
}

function parseDodiPost(post: any) {
  const rawTitle = decodeHtml(post.title?.rendered || '');
  if (!rawTitle) return null;

  const content = decodeHtml(post.content?.rendered || '');
  const lowTitle = rawTitle.toLowerCase();
  if (lowTitle.includes('giveaway') || lowTitle.includes('discord') || lowTitle.includes('donate')) return null;

  const hasDownloadIndicator = /href="https?:\/\/[^"]+"/.test(content) && (
    lowTitle.includes('repack') ||
    /^\d+[\s-]+/.test(rawTitle) ||
    /repack\s*size/i.test(content) ||
    /from\s+[\d.,]+\s*[mg]b/i.test(rawTitle)
  );
  if (!hasDownloadIndicator) return null;

  let cleanTitle = rawTitle
    .replace(/^\d+[\s-]+/, '')
    .replace(/\s*\(Build[\s\S]*$/i, '')
    .replace(/\s*\(v[\d.]+[\s\S]*$/i, '')
    .replace(/\s*\(From[\s\S]*$/i, '')
    .replace(/\[DODI[\s\S]*\]/i, '')
    .trim();
  if (!cleanTitle) cleanTitle = rawTitle.replace(/^\d+[\s-]+/, '').trim();

  const slug = makeSlug(cleanTitle);
  const id = `dodi-${slug.slice(0, 45)}`;

  const sizeMatch = rawTitle.match(/From\s+([\d.,]+\s*[MG]B)/i) ||
    content.match(/Repack\s*Size\s*:\s*([\d.,]+\s*[MG]B)/i) ||
    content.match(/([\d.,]+\s*GB)/i);
  const repackSize = sizeMatch ? sizeMatch[1] : '38.0 GB';

  const imgMatch = content.match(/src="([^">]+\.(?:jpg|png|jpeg|webp))"/i);
  const coverUrl = imgMatch ? imgMatch[1] : 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=800&q=80';
  const allImgs = [...content.matchAll(/src="([^">]+\.(?:jpg|png|jpeg|webp))"/gi)]
    .map(m => m[1])
    .filter(u => !u.includes('emoji') && !u.includes('dodi-repacks.site/wp-content'));
  const screenshots = allImgs.length > 1 ? allImgs.slice(1, 6) : [coverUrl];

  const ytMatch = content.match(/(?:youtube\.com\/(?:embed\/|watch\?v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  const trailerYoutubeId = ytMatch ? ytMatch[1] : null;

  const rawDodiMirrors = [...content.matchAll(/<a\s+[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)]
    .map(m => ({ url: m[1], text: m[2].replace(/<[^>]+>/g, '').trim() }))
    .filter(l =>
      l.url.startsWith('http') &&
      !l.url.includes('dodi-repacks.site') &&
      !l.url.includes('wp-content') &&
      !l.url.includes('youtu.be') &&
      !l.url.includes('youtube.com') &&
      !l.url.includes('category') &&
      !l.url.startsWith('#')
    );

  const downloadLinks: any[] = [
    {
      id: `dl-dodi-1-${slug}`,
      type: 'magnet',
      format: 'torrent',
      platform: 'PC',
      label: 'Torrent Magnet DODI (Fonte 1: OpenTrackr)',
      url: `magnet:?xt=urn:btih:${slug.replace(/[^a-z0-9]/g, '').padEnd(40, '0').slice(0, 40)}&dn=${encodeURIComponent(cleanTitle + '-DODI')}&tr=udp%3A%2F%2Ftracker.opentrackr.org%3A1337%2Fannounce`,
      seeders: 4200,
      leechers: 480,
      size: repackSize,
      hostName: 'DODI Official Tracker'
    }
  ];

  rawDodiMirrors.slice(0, 3).forEach((m, i) => {
    downloadLinks.push({
      id: `dl-dodi-direct-${slug}-${i + 1}`,
      type: 'direct',
      format: 'direct',
      platform: 'PC',
      label: m.text && m.text.length > 2 ? `Mirror Direto: ${m.text.slice(0, 35)}` : `Mirror Direto DODI #${i + 1}`,
      url: m.url,
      size: repackSize,
      hostName: 'DODI Mirror Direto'
    });
  });

  const createdAt = toUtcIso(post);
  const pubDate = new Date(createdAt);
  const numSize = parseFloat(repackSize.replace(/[^0-9.]/g, '')) || 35;
  const genreLine = content.match(/GENRE\s*:\s*([^\n<]+)/i)?.[1] || '';

  return {
    id,
    title: cleanTitle.slice(0, 100),
    slug: slug.slice(0, 100),
    cover_url: coverUrl,
    banner_url: coverUrl,
    short_description: `Repack oficial DODI para ${cleanTitle}. Instalação rápida sem perdas com mirrors diretos.`,
    description: `Lançamento oficial da DODI Repacks para ${cleanTitle}. Instalação ágil e sem perdas, suporte a múltiplos idiomas e crack pré-aplicado pronto para jogar.`,
    genres: mapGenres(genreLine),
    categories: ['Repacks', 'Lançamentos', ...(numSize > 25 ? ['AAA'] : ['Repacks Leves'])],
    release_year: pubDate.getFullYear() || 2024,
    release_date: pubDate.toLocaleDateString('pt-BR'),
    developer: 'Estúdio Oficial',
    publisher: 'DODI Repacks',
    repacker: 'DODI Repack',
    version: rawTitle.slice(0, 80),
    repack_size: repackSize,
    original_size: '65.0 GB',
    crack_status: 'Crackeado',
    crack_group: 'RUNE / TENOKE',
    download_links: downloadLinks,
    system_requirements: {
      minimum: {
        os: 'Windows 10 64-bit',
        processor: 'AMD Ryzen 5 2600X ou Intel Core i5-8600',
        memory: '16 GB RAM',
        graphics: 'NVIDIA GeForce GTX 1070 ou AMD Radeon RX 5700',
        storage: `${Math.ceil(numSize * 1.5)} GB de espaço livre (SSD Requerido)`,
        directx: 'Versão 12'
      },
      recommended: {
        os: 'Windows 10 / 11 64-bit',
        processor: 'AMD Ryzen 5 5600X ou Intel Core i7-11700',
        memory: '16 GB RAM',
        graphics: 'NVIDIA GeForce RTX 2070 ou AMD Radeon RX 6700 XT',
        storage: `${Math.ceil(numSize * 1.5)} GB em NVMe SSD`,
        directx: 'Versão 12'
      }
    },
    screenshots,
    trailer_youtube_id: trailerYoutubeId,
    rating: 0,
    total_votes: 0,
    tags: ['DODI Repack', 'Torrent PC', 'Dual Source', 'PC Game'],
    downloads_count: 0,
    views_count: 0,
    has_pt_br_audio: false,
    has_pt_br_subs: true,
    has_pc_torrent: true,
    source_origin: 'Scene',
    platform: 'PC',
    created_at: createdAt
  };
}

function parseFourFNetPost(post: any) {
  const rawTitle = decodeHtml(post.title?.rendered || '');
  if (!rawTitle) return null;

  const content = post.content?.rendered || '';
  const createdAt = toUtcIso(post);
  const pubDate = new Date(createdAt);

  const bracketMatches = [...rawTitle.matchAll(/\[([^\]]+)\]/g)].map(m => m[1].trim());
  const versionTags = bracketMatches.filter(b => b.toUpperCase() !== 'PC');
  const versionStr = versionTags.length > 0 ? versionTags.join(' • ') : 'Completa [PC]';

  const cleanTitle = rawTitle
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\bPC\s+Download\b/gi, '')
    .replace(/\bFree\s+Download\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim() || rawTitle;

  const baseSlug = (post.slug || makeSlug(cleanTitle)).slice(0, 75);
  const id = `4fnet-${baseSlug.slice(0, 40)}`;

  const vcBtns = [...content.matchAll(/\[vc_btn\s+([^\]]+)\]/gi)];
  let steamAppId: string | null = null;
  let detectedSize = '';
  const downloadLinks: any[] = [];
  const seenUrls = new Set<string>();

  vcBtns.forEach((btn, idx) => {
    const attrs = btn[1];
    const linkMatch = attrs.match(/link=(?:&#8221;|&#8243;|&quot;|")url:([^|"&]+)/i);
    if (!linkMatch) return;
    let u = linkMatch[1].trim();
    try { u = decodeURIComponent(u).trim(); } catch {}
    if (!u.startsWith('http')) return;
    const steamM = u.match(/store\.steampowered\.com\/app\/(\d+)/i);
    if (steamM) { steamAppId = steamM[1]; return; }

    const titleAttrM = attrs.match(/title=(?:&#8221;|&#8243;|&quot;|")([\s\S]*?)(?:&#8221;|&#8243;|&quot;|")/i);
    const sizeM = titleAttrM?.[1]?.match(/([\d.,]+\s*(?:GB|MB))/i);
    const btnSize = sizeM ? sizeM[1].toUpperCase() : detectedSize || 'Download Direto';
    if (sizeM && !detectedSize) detectedSize = sizeM[1].toUpperCase();
    if (seenUrls.has(u)) return;
    seenUrls.add(u);

    const low = u.toLowerCase();
    const hostName = low.includes('megaup')
      ? 'MegaUp'
      : low.includes('pixeldrain')
      ? 'PixelDrain'
      : low.includes('akirabox')
      ? 'Akirabox'
      : low.includes('filekeeper')
      ? 'FileKeeper'
      : '4FNet Mirror';

    downloadLinks.push({
      id: `dl-4fnet-${baseSlug}-${idx + 1}`,
      type: 'direct',
      format: 'direct',
      platform: 'PC',
      label: `Mirror Direto: ${hostName} (${btnSize})`,
      url: u,
      size: btnSize,
      hostName
    });
  });

  if (downloadLinks.length === 0 && post.link) {
    downloadLinks.push({
      id: `dl-4fnet-post-${baseSlug}`,
      type: 'direct',
      format: 'direct',
      platform: 'PC',
      label: 'Página Oficial 4FNet (Links Diretos)',
      url: post.link,
      size: detectedSize || 'PC',
      hostName: '4FNet.org'
    });
  }

  const repackSize = detectedSize || '5.0 GB';
  const wpCover = post._embedded?.['wp:featuredmedia']?.[0]?.source_url || '';
  const steamHeader = steamAppId ? `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${steamAppId}/header.jpg` : '';
  const coverUrl = wpCover || steamHeader || 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=600&q=80';

  const colMatch = content.match(/\[vc_column_text\]([\s\S]*?)\[\/vc_column_text\]/i);
  const desc = colMatch
    ? decodeHtml(colMatch[1].replace(/<div class="td-post-box-wrapper">[\s\S]*?<\/div>\s*<\/div>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\[[^\]]+\]/g, ' '))
    : `Versão completa de ${cleanTitle} da coleção 4FNet com download direto.`;

  const ytMatch = content.match(/(?:youtube\.com\/(?:embed\/|watch\?v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  const termNames = (post._embedded?.['wp:term'] || []).flat().map((t: any) => decodeHtml(t.name || '')).join(' ');
  const numSize = parseFloat(repackSize.replace(/[^0-9.]/g, '')) || 5;

  return {
    id,
    title: cleanTitle.slice(0, 100),
    slug: `${baseSlug}-4fnet`.slice(0, 100),
    cover_url: coverUrl,
    banner_url: steamHeader || coverUrl,
    short_description: desc.slice(0, 182) + (desc.length > 182 ? '...' : ''),
    description: desc,
    genres: mapGenres(termNames),
    categories: ['4FNet', 'Lançamentos', ...(numSize <= 15 ? ['Repacks Leves'] : [])],
    release_year: pubDate.getFullYear() || 2026,
    release_date: pubDate.toLocaleDateString('pt-BR'),
    developer: 'PC Release',
    publisher: '4FNet Archive',
    repacker: '4FNet',
    version: versionStr.slice(0, 80),
    repack_size: repackSize,
    original_size: repackSize,
    crack_status: rawTitle.toLowerCase().includes('gog') ? 'DRM Free' : 'Crackeado',
    crack_group: rawTitle.toLowerCase().includes('gog') ? 'GOG' : 'Pre-Cracked / Scene',
    download_links: downloadLinks,
    system_requirements: {
      minimum: {
        os: 'Windows 10 64-bit',
        processor: 'Intel Core i5 / AMD Ryzen 3',
        memory: '8 GB RAM',
        graphics: 'NVIDIA GeForce GTX 960 / AMD Radeon R9 280',
        storage: `${Math.max(2, Math.ceil(numSize * 1.5))} GB de espaço livre`,
        directx: 'Versão 11'
      },
      recommended: {
        os: 'Windows 10/11 64-bit',
        processor: 'Intel Core i5-10400 / AMD Ryzen 5 3600',
        memory: '16 GB RAM',
        graphics: 'NVIDIA GeForce GTX 1660 / AMD Radeon RX 5600 XT',
        storage: `${Math.max(2, Math.ceil(numSize * 1.5))} GB em SSD`,
        directx: 'Versão 12'
      }
    },
    screenshots: Array.from(new Set([steamHeader, coverUrl].filter(Boolean))),
    trailer_youtube_id: ytMatch ? ytMatch[1] : null,
    tags: ['4FNet', 'Download Direto'],
    rating: 0,
    total_votes: 0,
    downloads_count: 0,
    views_count: 0,
    has_pt_br_audio: false,
    has_pt_br_subs: false,
    has_pc_torrent: false,
    source_origin: '4FNet',
    platform: 'PC',
    created_at: createdAt
  };
}

interface SiteSyncStats {
  site: string;
  repacker: string;
  newAdded: number;
  oldAdded: number;
  totalInDb: number;
  totalAvailable: number;
  archiveCompleted: boolean;
  oldestCursorUsed: string | null;
}

async function syncSiteNewPlusDailyBackfill(params: {
  supabase: any;
  siteKey: 'fitgirl' | 'dodi' | '4fnet';
  repackerName: string;
  slugSuffix: string;
  apiBase: string;
  useEmbed: boolean;
  parser: (post: any) => any | null;
  existingIds: Set<string>;
  existingSlugs: Set<string>;
  oldestCursorIso: string | null;
  initialCountInDb: number;
  oldLimit: number;
}): Promise<SiteSyncStats> {
  const {
    supabase,
    siteKey,
    repackerName,
    slugSuffix,
    apiBase,
    useEmbed,
    parser,
    existingIds,
    existingSlugs,
    oldestCursorIso,
    initialCountInDb,
    oldLimit
  } = params;

  const embedParam = useEmbed ? '&_embed=1' : '';
  const rowsToInsert: any[] = [];
  let newAdded = 0;
  let oldAdded = 0;
  let totalAvailable = 0;
  let archiveCompleted = false;

  // 1. TODOS OS JOGOS NOVOS (página 1+, até encontrar algum jogo já existente no catálogo)
  try {
    for (let page = 1; page <= 3; page++) {
      const url = `${apiBase}?per_page=20&page=${page}${embedParam}`;
      const res = await fetchJsonSafe(url);
      if (!res.ok) break;
      if (page === 1) totalAvailable = Number(res.headers.get('x-wp-total') || 0);
      const posts = res.data;
      if (!Array.isArray(posts) || posts.length === 0) break;

      let hitExisting = false;
      for (const post of posts) {
        const parsed = parser(post);
        if (!parsed) continue;
        if (existingIds.has(parsed.id)) {
          hitExisting = true;
          continue;
        }
        parsed.slug = ensureUniqueSlug(parsed.slug, slugSuffix, existingSlugs);
        existingIds.add(parsed.id);
        rowsToInsert.push(parsed);
        newAdded++;
      }

      if (hitExisting || posts.length < 20) break;
    }
  } catch (err) {
    console.error(`[${siteKey}] Erro ao buscar lançamentos novos:`, err);
  }

  // 2. BACKFILL GRADUAL DOS ANTIGOS (10 jogos antigos por dia até zerar todo o histórico)
  if (oldLimit > 0) {
    try {
      let currentCursor = oldestCursorIso ? toWpIsoNoMs(oldestCursorIso) : null;

      for (let page = 1; page <= 5 && oldAdded < oldLimit; page++) {
        const beforeQuery = currentCursor ? `&before=${encodeURIComponent(currentCursor)}` : '';
        const url = `${apiBase}?per_page=25${beforeQuery}${embedParam}`;
        const res = await fetchJsonSafe(url);
        if (!res.ok) {
          if (res.status === 400) archiveCompleted = true;
          break;
        }
        if (!totalAvailable && page === 1) {
          totalAvailable = Number(res.headers.get('x-wp-total') || 0);
        }
        const posts = res.data;
        if (!Array.isArray(posts) || posts.length === 0) {
          if (page === 1) archiveCompleted = true;
          break;
        }

        let oldestInBatch: string | null = null;
        for (const post of posts) {
          const postIso = toUtcIso(post);
          if (!oldestInBatch || new Date(postIso).getTime() < new Date(oldestInBatch).getTime()) {
            oldestInBatch = postIso;
          }
          if (oldAdded >= oldLimit) continue;
          const parsed = parser(post);
          if (!parsed) continue;
          if (existingIds.has(parsed.id)) continue;

          parsed.slug = ensureUniqueSlug(parsed.slug, slugSuffix, existingSlugs);
          existingIds.add(parsed.id);
          rowsToInsert.push(parsed);
          oldAdded++;
        }

        if (posts.length < 25) {
          if (oldAdded === 0) archiveCompleted = true;
          break;
        }
        if (!oldestInBatch || oldestInBatch === currentCursor) break;
        currentCursor = toWpIsoNoMs(oldestInBatch);
      }
    } catch (err) {
      console.error(`[${siteKey}] Erro no backfill de jogos antigos:`, err);
    }
  }

  // 3. Upsert em lote no Supabase
  if (rowsToInsert.length > 0) {
    const { error } = await supabase.from('games').upsert(rowsToInsert, { onConflict: 'id' });
    if (error) {
      console.warn(`[${siteKey}] Batch upsert aviso (${error.message}), salvando item a item...`);
      for (const row of rowsToInsert) {
        await supabase.from('games').upsert(row, { onConflict: 'id' });
      }
    }
  }

  return {
    site: siteKey,
    repacker: repackerName,
    newAdded,
    oldAdded,
    totalInDb: initialCountInDb + newAdded + oldAdded,
    totalAvailable,
    archiveCompleted,
    oldestCursorUsed: oldestCursorIso
  };
}

function cleanBrotherGameTitle(rawTitle: string): string {
  return rawTitle
    .replace(/\s*–\s*v.*$/, '')
    .replace(/\[.*\]/, '')
    .replace(/\s*PORT\s+PC\s+NATIVO[\s\S]*$/i, '')
    .replace(/\s*PORT\s+NATIVO[\s\S]*$/i, '')
    .replace(/\s*NO\s+EMULADOR[\s\S]*$/i, '')
    .replace(/\s*JOGO\s+PARA\s+EMULADOR[\s\S]*$/i, '')
    .replace(/\s*CRACK\s+NORMAL[\s\S]*$/i, '')
    .replace(/\s*REPACK[\s\S]*$/i, '')
    .trim() || rawTitle.trim();
}

function isNonGameBrotherPost(text: string): boolean {
  const low = (text || '').toLowerCase();
  return (
    low.includes('camrip') ||
    low.includes('hdcam') ||
    low.includes('telesync') ||
    low.includes('webrip') ||
    low.includes('dublado-camrip')
  );
}

function extractBrotherGameLinksFromHtml(html: string, defaultSize: string, slug: string): any[] {
  const re = /href=["'](https?:\/\/[^"']+|magnet:\?[^"']+)["']/gi;
  let match: RegExpExecArray | null;
  const urls: string[] = [];
  while ((match = re.exec(html)) !== null) {
    urls.push(match[1]);
  }

  const validLinks: any[] = [];
  const seenUrls = new Set<string>();
  let idx = 0;

  for (const rawUrl of urls) {
    const u = rawUrl.trim();
    const lower = u.toLowerCase();

    if (
      lower.includes('wix') ||
      lower.includes('brothergame.org') ||
      lower.includes('discord.gg') ||
      lower.includes('chromewebstore.google.com') ||
      lower.includes('google.com/detail') ||
      lower.includes('google.com/search') ||
      lower.includes('.css') ||
      lower.includes('.js') ||
      lower.includes('wikipedia.org') ||
      lower.includes('fandom.com') ||
      lower.includes('steampowered.com') ||
      lower.includes('nintendo.com') ||
      lower.includes('gran-turismo.com') ||
      lower.includes('marketplace.xbox.com')
    ) {
      continue;
    }

    if (seenUrls.has(u)) continue;
    seenUrls.add(u);

    let hostName = 'Download Direto';
    let label = 'Download Direto';
    let type: 'magnet' | 'direct' = 'direct';
    let format: 'torrent' | 'direct' = 'direct';

    if (lower.startsWith('magnet:?')) {
      type = 'magnet';
      format = 'torrent';
      hostName = 'Magnet Torrent';
      label = 'Torrent Magnet (Brother Game)';
    } else if (lower.includes('mediafire.com')) {
      hostName = 'MediaFire';
      label = 'MediaFire (Download Direto)';
    } else if (lower.includes('drive.google.com')) {
      hostName = 'Google Drive';
      label = 'Google Drive (Download Nuvem)';
    } else if (lower.includes('gofile.io')) {
      hostName = 'Gofile';
      label = 'Gofile (Alta Velocidade)';
    } else if (lower.includes('buzzheavier.com')) {
      hostName = 'Buzzheavier';
      label = 'Buzzheavier (Download Rápido)';
    } else if (lower.includes('fileditch')) {
      hostName = 'Fileditch';
      label = 'Fileditch (Download Direto)';
    } else if (lower.includes('pixeldrain.com')) {
      hostName = 'PixelDrain';
      label = 'PixelDrain (Mirror Direto)';
    } else if (lower.includes('vikingfile') || lower.includes('vik1ngfile')) {
      hostName = 'VikingFile';
      label = 'VikingFile (Download Rápido)';
    } else if (lower.includes('blazeupload.com')) {
      hostName = 'BlazeUpload';
      label = 'BlazeUpload (Mirror Direto)';
    } else if (lower.includes('mega.nz') || lower.includes('1fichier.com') || lower.includes('akirabox') || lower.includes('megaup')) {
      hostName = 'Mirror Nuvem';
      label = 'Mirror Direto Nuvem';
    } else if (lower.includes('link-vault.org') || lower.includes('clica.so')) {
      hostName = 'Servidor Brother Game';
      label = 'Mirror Alternativo Brother Game';
    } else if (lower.includes('github.com') || lower.includes('gitlab.com') || lower.includes('itch.io')) {
      hostName = 'GitHub / Releases';
      label = 'Repositório Oficial do Port';
    } else {
      continue;
    }

    idx++;
    validLinks.push({
      id: `dl-bg-${slug}-${idx}`,
      type,
      format,
      platform: 'PC',
      label,
      url: u,
      size: defaultSize,
      hostName
    });
  }

  return validLinks;
}

function buildBrotherGameRow(params: {
  id: string;
  title: string;
  slug: string;
  rawTitle: string;
  description: string;
  coverUrl: string;
  postUrl: string;
  extractedLinks: any[];
  createdAt: string;
}) {
  const { id, title, slug, rawTitle, description, coverUrl, postUrl, extractedLinks, createdAt } = params;
  const pubDate = new Date(createdAt);
  const lowRaw = rawTitle.toLowerCase();
  const lowDesc = description.toLowerCase();
  const isDublado = lowRaw.includes('pt.br') || lowRaw.includes('pt-br') || lowDesc.includes('português');
  const isPortNativo = lowRaw.includes('port') || lowDesc.includes('port nativo');
  const repackSize = isPortNativo ? '3.5 GB' : '18.0 GB';

  const downloadLinks = [
    ...extractedLinks,
    {
      id: `dl-bg-page-${slug}`,
      type: 'direct',
      format: 'direct',
      platform: 'PC',
      label: 'Página Oficial Brother Game',
      url: postUrl,
      size: repackSize,
      hostName: 'BrotherGame.org'
    }
  ];

  return {
    id,
    title: title.slice(0, 100),
    slug,
    cover_url: coverUrl,
    banner_url: coverUrl,
    short_description: (description || `Port nativo de PC para ${title} com suporte e otimizações.`).slice(0, 180) + (description.length > 180 ? '...' : ''),
    description: description || `Lançamento oficial Brother Game para ${title}.`,
    genres: mapGenres(`${rawTitle} ${description}`),
    categories: ['BrotherGame', 'Lançamentos', 'Repacks'],
    release_year: pubDate.getFullYear() || 2026,
    release_date: pubDate.toLocaleDateString('pt-BR'),
    developer: 'Brother Game Community',
    publisher: 'Brother Game',
    repacker: 'Brother Game',
    version: rawTitle.slice(0, 80),
    repack_size: repackSize,
    original_size: '30.0 GB',
    crack_status: 'DRM Free',
    crack_group: 'Brother Game Team',
    download_links: downloadLinks,
    system_requirements: {
      minimum: {
        os: 'Windows 10/11 64-bit',
        processor: 'Intel Core i3 / AMD Ryzen 3',
        memory: '8 GB RAM',
        graphics: 'NVIDIA GTX 960 / AMD RX 560',
        storage: '10 GB de espaço livre',
        directx: 'Versão 11'
      },
      recommended: {
        os: 'Windows 10/11 64-bit',
        processor: 'Intel Core i5 / AMD Ryzen 5',
        memory: '16 GB RAM',
        graphics: 'NVIDIA GTX 1060 / AMD RX 580',
        storage: '20 GB em SSD',
        directx: 'Versão 12'
      }
    },
    screenshots: [coverUrl],
    rating: 0,
    total_votes: 0,
    tags: ['Brother Game', 'Port Nativo PC', 'Tradução PT-BR'],
    downloads_count: 0,
    views_count: 0,
    has_pt_br_audio: isDublado,
    has_pt_br_subs: isDublado,
    has_pc_torrent: extractedLinks.some(l => l.type === 'magnet'),
    source_origin: 'BrotherGame',
    platform: 'PC',
    created_at: createdAt
  };
}

async function syncBrotherGameNewPlusDailyBackfill(params: {
  supabase: any;
  existingIds: Set<string>;
  existingSlugs: Set<string>;
  oldestCursorIso: string | null;
  initialCountInDb: number;
  oldLimit: number;
}): Promise<SiteSyncStats> {
  const { supabase, existingIds, existingSlugs, oldestCursorIso, initialCountInDb, oldLimit } = params;
  const rowsToInsert: any[] = [];
  let newAdded = 0;
  let oldAdded = 0;
  let totalAvailable = 0;
  let archiveCompleted = false;

  // 1. TODOS OS JOGOS NOVOS via RSS (blog-feed.xml)
  try {
    const bgRes = await fetch('https://www.brothergame.org/blog-feed.xml', {
      headers: { 'User-Agent': BOT_UA }
    });
    if (bgRes.ok) {
      const bgXml = await bgRes.text();
      const bgItems = bgXml.match(/<item>([\s\S]*?)<\/item>/g) || [];
      for (const itemXml of bgItems) {
        const rawTitle = decodeHtml(itemXml.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '');
        if (!rawTitle || isNonGameBrotherPost(rawTitle)) continue;

        const link = decodeHtml(itemXml.match(/<link>([\s\S]*?)<\/link>/)?.[1] || 'https://www.brothergame.org');
        if (isNonGameBrotherPost(link)) continue;

        const cleanTitle = cleanBrotherGameTitle(rawTitle);
        const slugBase = makeSlug(cleanTitle);
        const id = `bg-${slugBase.slice(0, 45)}`;
        if (existingIds.has(id)) continue;

        const pubDate = new Date(itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || Date.now());
        const description = decodeHtml(itemXml.match(/<description>([\s\S]*?)<\/description>/)?.[1] || '').replace(/<[^>]+>/g, ' ').trim();
        const coverUrl = itemXml.match(/<enclosure\s+[^>]*url="([^"]+)"/i)?.[1] || 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=800&q=80';
        const isPortNativo = rawTitle.toLowerCase().includes('port') || description.toLowerCase().includes('port nativo');
        const repackSize = isPortNativo ? '3.5 GB' : '18.0 GB';

        let extractedLinks: any[] = [];
        try {
          const postRes = await fetch(link, { headers: { 'User-Agent': BOT_UA } });
          if (postRes.ok) {
            const html = await postRes.text();
            extractedLinks = extractBrotherGameLinksFromHtml(html, repackSize, slugBase);
          }
        } catch {}

        const uniqueSlug = ensureUniqueSlug(`${slugBase}-brothergame`, 'bg', existingSlugs);
        existingIds.add(id);
        rowsToInsert.push(
          buildBrotherGameRow({
            id,
            title: cleanTitle,
            slug: uniqueSlug,
            rawTitle,
            description,
            coverUrl,
            postUrl: link,
            extractedLinks,
            createdAt: Number.isNaN(pubDate.getTime()) ? new Date().toISOString() : pubDate.toISOString()
          })
        );
        newAdded++;
      }
    }
  } catch (err) {
    console.error('[brothergame] Erro ao buscar novos do RSS:', err);
  }

  // 2. BACKFILL GRADUAL DOS ANTIGOS via Sitemap Oficial (blog-posts-sitemap.xml -> 10 antigos/dia)
  if (oldLimit > 0) {
    try {
      const smRes = await fetch('https://www.brothergame.org/blog-posts-sitemap.xml', {
        headers: { 'User-Agent': BOT_UA }
      });
      if (smRes.ok) {
        const smXml = await smRes.text();
        const entries = [...smXml.matchAll(/<url>([\s\S]*?)<\/url>/g)]
          .map(m => ({
            loc: m[1].match(/<loc>(.*?)<\/loc>/)?.[1] || '',
            lastmod: m[1].match(/<lastmod>(.*?)<\/lastmod>/)?.[1] || '',
            img: m[1].match(/<image:loc>(.*?)<\/image:loc>/)?.[1] || ''
          }))
          .filter(e => e.loc && e.lastmod && !isNonGameBrotherPost(e.loc));

        totalAvailable = entries.length;
        entries.sort((a, b) => b.lastmod.localeCompare(a.lastmod) || a.loc.localeCompare(b.loc));

        const cursorDate = oldestCursorIso ? oldestCursorIso.slice(0, 10) : '9999-12-31';
        const candidates = entries.filter(e => e.lastmod <= cursorDate);

        if (candidates.length === 0) {
          archiveCompleted = true;
        } else {
          const batchSize = Math.min(12, oldLimit + 2);
          for (let offset = 0; offset < candidates.length && offset < 36 && oldAdded < oldLimit; offset += batchSize) {
            const batch = candidates.slice(offset, offset + batchSize);
            const parsedBatch = await Promise.all(
              batch.map(async entry => {
                try {
                  const pRes = await fetch(entry.loc, { headers: { 'User-Agent': BOT_UA } });
                  if (!pRes.ok) return null;
                  const html = await pRes.text();
                  const ogTitle = decodeHtml(
                    html.match(/property="og:title"\s+content="([^"]*)"/i)?.[1] ||
                    html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ||
                    ''
                  );
                  if (!ogTitle || isNonGameBrotherPost(ogTitle)) return null;

                  const cleanTitle = cleanBrotherGameTitle(ogTitle);
                  const slugBase = makeSlug(cleanTitle);
                  const id = `bg-${slugBase.slice(0, 45)}`;
                  if (existingIds.has(id)) return null;

                  const isPortNativo = ogTitle.toLowerCase().includes('port');
                  const repackSize = isPortNativo ? '3.5 GB' : '18.0 GB';
                  const extractedLinks = extractBrotherGameLinksFromHtml(html, repackSize, slugBase);
                  if (extractedLinks.length === 0) return null;

                  const ogDesc = decodeHtml(
                    html.match(/property="og:description"\s+content="([^"]*)"/i)?.[1] || ''
                  );
                  const ogImg =
                    html.match(/property="og:image"\s+content="([^"]*)"/i)?.[1] ||
                    entry.img ||
                    'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=800&q=80';
                  const pubMeta = html.match(/article:published_time"\s+content="([^"]*)"/i)?.[1] || '';

                  // Mantém cursor consistente com entry.lastmod para nunca pular datas do sitemap
                  let createdAt = `${entry.lastmod}T12:00:00.000Z`;
                  if (pubMeta && pubMeta.slice(0, 10) === entry.lastmod) {
                    const parsedPub = new Date(pubMeta);
                    if (!Number.isNaN(parsedPub.getTime())) createdAt = parsedPub.toISOString();
                  }

                  return {
                    id,
                    title: cleanTitle,
                    slugBase,
                    rawTitle: ogTitle,
                    description: ogDesc,
                    coverUrl: ogImg,
                    postUrl: entry.loc,
                    extractedLinks,
                    createdAt
                  };
                } catch {
                  return null;
                }
              })
            );

            for (const item of parsedBatch) {
              if (!item || oldAdded >= oldLimit) continue;
              if (existingIds.has(item.id)) continue;
              const uniqueSlug = ensureUniqueSlug(`${item.slugBase}-brothergame`, 'bg', existingSlugs);
              existingIds.add(item.id);
              rowsToInsert.push(
                buildBrotherGameRow({
                  id: item.id,
                  title: item.title,
                  slug: uniqueSlug,
                  rawTitle: item.rawTitle,
                  description: item.description,
                  coverUrl: item.coverUrl,
                  postUrl: item.postUrl,
                  extractedLinks: item.extractedLinks,
                  createdAt: item.createdAt
                })
              );
              oldAdded++;
            }
          }
        }
      }
    } catch (err) {
      console.error('[brothergame] Erro no backfill do sitemap:', err);
    }
  }

  if (rowsToInsert.length > 0) {
    const { error } = await supabase.from('games').upsert(rowsToInsert, { onConflict: 'id' });
    if (error) {
      for (const row of rowsToInsert) {
        await supabase.from('games').upsert(row, { onConflict: 'id' });
      }
    }
  }

  return {
    site: 'brothergame',
    repacker: 'Brother Game',
    newAdded,
    oldAdded,
    totalInDb: initialCountInDb + newAdded + oldAdded,
    totalAvailable,
    archiveCompleted,
    oldestCursorUsed: oldestCursorIso
  };
}

const IGG_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const IGG_ADULT_CATEGORY_TOKENS = [
  'adult',
  'eroge',
  'nudity',
  'hentai',
  'nsfw',
  'porn',
  '3d-comics',
  '3d comics',
  'erotic',
  'ecchi',
  'futa',
  'fetish',
  'sexual content',
  '18+',
  'xxx'
];
const IGG_ADULT_TEXT_REGEX = /\b(porn|hentai|nsfw|eroge|erotic|xxx|milf|bdsm|incest|ecchi|koikatsu|honey\s*select|futanari|futa|futabu|femboy|onlyfans|adult\s+games?|erolabs|nutaku|cuckold|brothel|strip\s*club|harem\s+hotel|waifu\s+sex|sex\s+(?:game|sim|simulator|club|doll|wife|power)|being\s+a\s+dik|treasure\s+of\s+nadia|lust\s+(?:academy|theory|epidemic|ville|flame)|succubus\s+affection|horny\s+energy|18\+)\b/i;

function isNonGameIggPost(textOrUrl: string): boolean {
  const low = (textOrUrl || '').toLowerCase();
  return (
    low.includes('/how-to-') ||
    low.includes('/faq') ||
    low.includes('/dmca') ||
    low.includes('/contact') ||
    low.includes('/privacy') ||
    low.includes('/request') ||
    low.includes('/changelog') ||
    low.includes('/tag/') ||
    low.includes('/category/') ||
    low.includes('how to install') ||
    low.includes('game list')
  );
}

function isAdultIggGames(params: {
  rawTitle?: string;
  url?: string;
  categories?: string[];
  description?: string;
}): boolean {
  // Nota: 'Mature' isolado é usado em jogos AAA convencionais (ex: GTA V), portanto não bloqueamos 'mature' sozinho.
  const cats = (params.categories || []).map(c => c.toLowerCase().trim());
  for (const cat of cats) {
    if (IGG_ADULT_CATEGORY_TOKENS.some(tok => cat === tok || cat.includes(tok))) {
      return true;
    }
  }
  const urlLow = (params.url || '').toLowerCase();
  if (
    urlLow.includes('/category/adult') ||
    urlLow.includes('/category/eroge') ||
    urlLow.includes('/category/nudity') ||
    urlLow.includes('/category/hentai')
  ) {
    return true;
  }
  const titleAndUrl = `${params.rawTitle || ''} ${urlLow.replace(/[-_/]/g, ' ')}`;
  if (IGG_ADULT_TEXT_REGEX.test(titleAndUrl)) return true;
  if (params.description && IGG_ADULT_TEXT_REGEX.test(params.description)) return true;
  return false;
}

function cleanIggTitle(rawTitle: string): string {
  const cleaned = decodeHtml(rawTitle)
    .replace(/\s*[«\-–|]\s*IGGGAMES(?:\.com)?\s*$/i, '')
    .replace(/\s*Free\s+Download.*$/i, '')
    .replace(/\s*REPACK\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || decodeHtml(rawTitle);
}

function extractIggCategoriesFromHtml(html: string): string[] {
  const cats = new Set<string>();
  const articleHtml = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i)?.[1] || html;
  const relTagRe = /rel="category tag"[^>]*>([^<]+)</gi;
  for (const m of articleHtml.matchAll(relTagRe)) {
    cats.add(decodeHtml(m[1]).toLowerCase());
  }
  const genreLine = articleHtml
    .replace(/<[^>]+>/g, ' ')
    .match(/Genre:\s*([^\n<]{3,160})/i)?.[1];
  if (genreLine) {
    for (const part of genreLine.split(',')) {
      const clean = part.trim().toLowerCase();
      if (clean && clean.length <= 40) cats.add(clean);
    }
  }
  return Array.from(cats);
}

function resolveIggHostMeta(headingText: string, url: string): {
  priority: number;
  hostName: string;
  baseLabel: string;
  type: string;
  format: string;
} | null {
  const h = `${headingText} ${url}`.toLowerCase();
  if (h.includes('megaup')) {
    return {
      priority: 0,
      hostName: 'MegaUp.net',
      baseLabel: 'MegaUp.net',
      type: 'direct',
      format: 'direct'
    };
  }
  if (h.includes('gofile')) {
    return { priority: 1, hostName: 'GoFile', baseLabel: 'GoFile', type: 'direct', format: 'direct' };
  }
  if (h.includes('pixeldrain')) {
    return { priority: 2, hostName: 'PixelDrain', baseLabel: 'PixelDrain', type: 'direct', format: 'direct' };
  }
  if (h.includes('mega.nz') || (h.includes('link mega') && !h.includes('megaup'))) {
    return { priority: 3, hostName: 'Mega.nz', baseLabel: 'Mega.nz', type: 'direct', format: 'direct' };
  }
  if (h.includes('1fichier')) {
    return { priority: 4, hostName: '1Fichier', baseLabel: '1Fichier', type: 'direct', format: 'direct' };
  }
  if (h.includes('mixdrop')) {
    return { priority: 5, hostName: 'MixDrop', baseLabel: 'MixDrop', type: 'direct', format: 'direct' };
  }
  if (h.includes('rapidgator')) {
    return { priority: 6, hostName: 'Rapidgator', baseLabel: 'Rapidgator', type: 'direct', format: 'direct' };
  }
  if (
    h.includes('bowfile') ||
    h.includes('clicknupload') ||
    h.includes('mediafire') ||
    h.includes('vikingfile') ||
    h.includes('datanodes') ||
    h.includes('buzzheavier') ||
    h.includes('filekeeper') ||
    h.includes('katfile') ||
    h.includes('qiwi') ||
    h.includes('uploaded')
  ) {
    const cleanHost = headingText.replace(/^link\s+/i, '').replace(/:$/, '').trim() || 'Mirror Direto';
    return { priority: 7, hostName: cleanHost, baseLabel: cleanHost, type: 'direct', format: 'direct' };
  }
  if (h.includes('torrent') || h.includes('pcgamestorrents') || h.startsWith('magnet:?') || h.endsWith('.torrent')) {
    return {
      priority: 8,
      hostName: 'Torrent IGG',
      baseLabel: 'Torrent',
      type: url.toLowerCase().startsWith('magnet:?') ? 'magnet' : 'torrent',
      format: 'torrent'
    };
  }
  return null;
}

function extractIggLinksFromArticle(articleHtml: string, defaultSize: string, slug: string): any[] {
  const candidates: Array<{
    priority: number;
    hostName: string;
    label: string;
    url: string;
    type: string;
    format: string;
  }> = [];
  const seenUrls = new Set<string>();

  // 1. Padrão principal do IGG-Games: <b class="uk-heading-bullet">Link MegaUp.net:</b> ... <a href="...">
  const bulletBlocks = [
    ...articleHtml.matchAll(/<b[^>]*class="[^"]*uk-heading-bullet[^"]*"[^>]*>([\s\S]*?)<\/b>([\s\S]*?)(?=<\/p>|<b[^>]*class="[^"]*uk-heading-bullet|$)/gi)
  ];

  for (const block of bulletBlocks) {
    const heading = decodeHtml(block[1].replace(/<[^>]+>/g, ' '));
    const linksArea = block[2];
    const anchors = [...linksArea.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)];
    if (anchors.length === 0) continue;

    for (const a of anchors) {
      const url = decodeHtml(a[1]).trim();
      const linkText = decodeHtml(a[2].replace(/<[^>]+>/g, ' ')).trim();
      if (!url || seenUrls.has(url)) continue;
      if (url.toLowerCase().includes('igg-games.com')) continue;

      const meta = resolveIggHostMeta(heading, url);
      if (!meta) continue;
      seenUrls.add(url);

      let label = meta.baseLabel;
      if (meta.priority === 0) {
        label = anchors.length > 1 && linkText && !/download here/i.test(linkText)
          ? `MegaUp.net (${linkText})`
          : 'MegaUp.net (Download Direto Prioritário)';
      } else if (meta.priority === 8) {
        label = 'Download via Torrent (PCGamesTorrents)';
      } else {
        label = anchors.length > 1 && linkText && !/download here/i.test(linkText)
          ? `Download Direto ${meta.hostName} (${linkText})`
          : `Download Direto ${meta.hostName}`;
      }

      candidates.push({
        priority: meta.priority,
        hostName: meta.hostName,
        label,
        url,
        type: meta.type,
        format: meta.format
      });
    }
  }

  // 2. Fallback para posts antigos sem uk-heading-bullet
  if (candidates.length === 0) {
    const allAnchors = [...articleHtml.matchAll(/<a[^>]+href="(https?:\/\/[^"]+|magnet:\?[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)];
    for (const a of allAnchors) {
      const url = decodeHtml(a[1]).trim();
      const linkText = decodeHtml(a[2].replace(/<[^>]+>/g, ' ')).trim();
      if (!url || seenUrls.has(url) || url.toLowerCase().includes('igg-games.com')) continue;
      const meta = resolveIggHostMeta(linkText, url);
      if (!meta) continue;
      seenUrls.add(url);
      candidates.push({
        priority: meta.priority,
        hostName: meta.hostName,
        label: meta.priority === 0 ? 'MegaUp.net (Download Direto Prioritário)' : `Download Direto ${meta.hostName}`,
        url,
        type: meta.type,
        format: meta.format
      });
    }
  }

  // Ordenar garantindo MegaUp.net (priority === 0) sempre em PRIMEIRO lugar
  candidates.sort((a, b) => a.priority - b.priority);

  // Manter todas as partes do MegaUp.net (até 25 partes) + até 2 mirrors por servidor alternativo
  const hostCounts: Record<string, number> = {};
  const finalLinks: any[] = [];
  let idx = 0;

  for (const item of candidates) {
    const count = hostCounts[item.hostName] || 0;
    const maxForHost = item.priority === 0 ? 25 : 2;
    if (count >= maxForHost) continue;
    hostCounts[item.hostName] = count + 1;
    idx++;
    finalLinks.push({
      id: `dl-igg-${slug}-${idx}`,
      type: item.type,
      format: item.format,
      platform: 'PC',
      label: item.label,
      url: item.url,
      size: defaultSize,
      hostName: item.hostName
    });
  }

  return finalLinks;
}

async function resolvePcGamesTorrentsLink(pcgUrl: string): Promise<string> {
  if (!pcgUrl || !pcgUrl.toLowerCase().includes('pcgamestorrents.com')) return pcgUrl;
  try {
    const res = await fetch(pcgUrl, {
      headers: { 'User-Agent': IGG_UA, 'Accept-Language': 'en-US,en;q=0.9' },
      signal: AbortSignal.timeout(7000)
    });
    if (!res.ok) return pcgUrl;
    const html = await res.text();
    if (html.includes('Just a moment...')) return pcgUrl;

    const blueMatch = html.match(
      /href="(https?:\/\/(?:magnet\.)?(?:urlbluemedia|bluemediafiles)[^"]+)"/i
    )?.[1];
    if (blueMatch) return decodeHtml(blueMatch).trim();

    const magnetMatch = html.match(/href="(magnet:\?[^"]+)"/i)?.[1];
    if (magnetMatch) return decodeHtml(magnetMatch).trim();

    const torrentMatch = html.match(/href="(https?:\/\/[^"]+\.torrent(?:\?[^"]*)?)"/i)?.[1];
    if (torrentMatch) return decodeHtml(torrentMatch).trim();

    return pcgUrl;
  } catch {
    return pcgUrl;
  }
}

function extractIggDetails(html: string, articleHtml: string, rawTitle: string, ogDesc: string) {
  const plainLines = articleHtml
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<(?:br|\/p|p|\/div|div|\/li|li|\/h[1-6]|h[1-6])[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .split('\n')
    .map(line => decodeHtml(line).trim())
    .filter(Boolean);
  const plain = plainLines.join('\n');

  const explicitSize = plain.match(/(?:File\s*Size|Game\s*Size|Repack\s*Size|Download\s*Size)\s*:?\s*(\d+(?:[.,]\d+)?\s*(?:GB|MB))/i)?.[1];
  const storageSize = plain.match(/\bStorage\s*:?\s*(?:~|approx\.?\s*)?(\d+(?:[.,]\d+)?\s*(?:GB|MB))/i)?.[1];
  const rawSize = explicitSize || storageSize;
  const repackSize = rawSize ? rawSize.toUpperCase().replace(/\s+/g, ' ').trim() : '12.0 GB';

  const cleanField = (val: string | undefined, fallback: string, maxLen = 70) => {
    if (!val) return fallback;
    const cleaned = val
      .replace(/\s+(?:Developer|Publisher|Release\s*Date|Genre|OS|Processor|Memory|Graphics|DirectX|Storage|Sound\s*Card|Additional\s*Notes|Recommended|Minimum)\s*:.*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned.length >= 2 ? cleaned.slice(0, maxLen) : fallback;
  };

  const developer = cleanField(
    plain.match(/Developer:\s*([\s\S]{2,120}?)(?=\s*(?:Publisher:|Release\s*Date:|Genre:|\n|$))/i)?.[1],
    'PC Release',
    60
  );
  const publisher = cleanField(
    plain.match(/Publisher:\s*([\s\S]{2,120}?)(?=\s*(?:Release\s*Date:|Genre:|\n|$))/i)?.[1],
    'IGG-Games Archive',
    60
  );
  const versionMatch = rawTitle.match(/\((v[\d.]+[^)]*)\)/i)?.[1] || 'Completa / Cracked';

  const osLine = cleanField(
    plain.match(/\bOS:\s*([\s\S]{2,120}?)(?=\s*(?:Processor:|Memory:|Graphics:|DirectX:|Storage:|Sound\s*Card:|Recommended:|\n|$))/i)?.[1],
    'Windows 10/11 64-bit',
    70
  );
  const cpuLine = cleanField(
    plain.match(/\bProcessor:\s*([\s\S]{2,120}?)(?=\s*(?:Memory:|Graphics:|DirectX:|Storage:|Sound\s*Card:|Recommended:|\n|$))/i)?.[1],
    'Intel Core i5 / AMD Ryzen 5',
    80
  );
  const ramLine = cleanField(
    plain.match(/\bMemory:\s*([\s\S]{2,80}?)(?=\s*(?:Graphics:|DirectX:|Storage:|Sound\s*Card:|Additional\s*Notes:|Recommended:|\n|$))/i)?.[1],
    '8 GB RAM',
    50
  );
  const gpuLine = cleanField(
    plain.match(/\bGraphics:\s*([\s\S]{2,120}?)(?=\s*(?:DirectX:|Storage:|Sound\s*Card:|Network:|Additional\s*Notes:|Recommended:|\n|$))/i)?.[1],
    'NVIDIA GTX 1060 / AMD RX 580',
    80
  );
  const dxLine = cleanField(
    plain.match(/\bDirectX:\s*([\s\S]{2,60}?)(?=\s*(?:Storage:|Network:|Sound\s*Card:|Additional\s*Notes:|Recommended:|\n|$))/i)?.[1],
    'Versão 11',
    40
  );
  const storageLine = cleanField(
    plain.match(/\bStorage:\s*([\s\S]{2,80}?)(?=\s*(?:Sound\s*Card:|Additional\s*Notes:|VR\s*Support:|Recommended:|\n|$))/i)?.[1],
    `${repackSize} disponíveis`,
    50
  );

  const ldThumb = html.match(/"thumbnailUrl"\s*:\s*"([^"]+)"/i)?.[1]?.replace(/\\\//g, '/') || '';
  const articleIggImgs = [...articleHtml.matchAll(/src="(https:\/\/igg-games\.com\/wp-content\/uploads\/[^"]+\.(?:jpg|jpeg|png|webp))"/gi)]
    .map(m => m[1])
    .filter((u, idx, arr) => arr.indexOf(u) === idx);

  const coverUrl = ldThumb || articleIggImgs[0] || 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=800&q=80';
  const screenshots = articleIggImgs.length > 0 ? articleIggImgs.slice(0, 5) : [coverUrl];

  const cleanDesc = (ogDesc || '')
    .replace(/^.*Free Download PC Game Cracked in Direct Link and Torrent\.\s*/i, '')
    .trim();

  return {
    repackSize,
    developer,
    publisher,
    version: versionMatch.trim().slice(0, 60),
    description: cleanDesc || `${cleanIggTitle(rawTitle)} completo para PC via download direto (MegaUp.net) e Torrent.`,
    coverUrl,
    screenshots,
    systemRequirements: {
      minimum: {
        os: osLine,
        processor: cpuLine,
        memory: ramLine,
        graphics: gpuLine,
        storage: storageLine,
        directx: dxLine
      },
      recommended: {
        os: 'Windows 10/11 64-bit',
        processor: 'Intel Core i5-10400 / AMD Ryzen 5 3600',
        memory: '16 GB RAM',
        graphics: 'NVIDIA RTX 2060 / AMD RX 5700',
        storage: storageLine,
        directx: 'Versão 12'
      }
    }
  };
}

function buildIggGamesRow(params: {
  id: string;
  title: string;
  slug: string;
  rawTitle: string;
  description: string;
  coverUrl: string;
  postUrl: string;
  repackSize: string;
  version: string;
  developer: string;
  publisher: string;
  screenshots: string[];
  systemRequirements: any;
  extractedLinks: any[];
  postCategories: string[];
  createdAt: string;
}) {
  const {
    id,
    title,
    slug,
    rawTitle,
    description,
    coverUrl,
    postUrl,
    repackSize,
    version,
    developer,
    publisher,
    screenshots,
    systemRequirements,
    extractedLinks,
    postCategories,
    createdAt
  } = params;
  const pubDate = new Date(createdAt);
  const numSize = parseFloat(repackSize) || 12;
  const isLightweight = /\bmb\b/i.test(repackSize) || numSize <= 20;
  const genres = mapGenres(`${rawTitle} ${postCategories.join(' ')} ${description}`);
  const hasMegaUp = extractedLinks.some(l => (l.hostName || '').toLowerCase().includes('megaup'));

  const downloadLinks = [
    ...extractedLinks,
    {
      id: `dl-igg-page-${slug}`,
      type: 'direct',
      format: 'direct',
      platform: 'PC',
      label: 'Página Oficial IGG-Games',
      url: postUrl,
      size: repackSize,
      hostName: 'IGG-Games.com'
    }
  ];

  return {
    id,
    title: title.slice(0, 100),
    slug,
    cover_url: coverUrl,
    banner_url: coverUrl,
    short_description: description.slice(0, 180) + (description.length > 180 ? '...' : ''),
    description,
    genres,
    categories: [
      'IGG-Games',
      'Lançamentos',
      ...(isLightweight ? ['Repacks Leves'] : [])
    ],
    release_year: pubDate.getFullYear() || 2026,
    release_date: pubDate.toLocaleDateString('pt-BR'),
    developer: developer.slice(0, 60),
    publisher: publisher.slice(0, 60),
    repacker: 'IGG-Games',
    version,
    repack_size: repackSize,
    original_size: repackSize,
    crack_status: 'Cracked / Pré-Ativado',
    crack_group: 'Scene / IGG-Games',
    download_links: downloadLinks,
    system_requirements: systemRequirements,
    screenshots,
    rating: 0,
    total_votes: 0,
    tags: [
      'IGG-Games',
      ...(hasMegaUp ? ['MegaUp.net'] : []),
      'Download Direto',
      ...genres.slice(0, 2)
    ],
    downloads_count: 0,
    views_count: 0,
    has_pt_br_audio: false,
    has_pt_br_subs: false,
    has_pc_torrent: extractedLinks.some(l => l.type === 'magnet' || l.type === 'torrent'),
    source_origin: 'IGG-Games',
    platform: 'PC',
    created_at: createdAt
  };
}

async function fetchAndParseIggPost(params: {
  postUrl: string;
  fallbackTitle?: string;
  fallbackCategories?: string[];
  fallbackDateIso?: string;
  existingIds: Set<string>;
}): Promise<{ rowData: any } | null> {
  const { postUrl, fallbackTitle = '', fallbackCategories = [], fallbackDateIso, existingIds } = params;
  if (!postUrl || isNonGameIggPost(postUrl)) return null;
  if (isAdultIggGames({ rawTitle: fallbackTitle, url: postUrl, categories: fallbackCategories })) {
    return null;
  }

  try {
    const res = await fetch(postUrl, {
      headers: { 'User-Agent': IGG_UA, 'Accept-Language': 'en-US,en;q=0.9' },
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) return null;
    const html = await res.text();
    if (html.includes('Just a moment...')) return null;

    const articleHtml = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i)?.[1] || '';
    if (!articleHtml) return null;

    const h1Title = decodeHtml(
      articleHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, ' ') ||
      html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ||
      fallbackTitle
    );
    if (!h1Title || isNonGameIggPost(h1Title)) return null;

    const metaDesc = decodeHtml(
      html.match(/name="description"\s+content="([^"]*)"/i)?.[1] ||
      html.match(/property="og:description"\s+content="([^"]*)"/i)?.[1] ||
      ''
    );

    const htmlCategories = extractIggCategoriesFromHtml(html);
    const allCategories = Array.from(new Set([...fallbackCategories.map(c => c.toLowerCase()), ...htmlCategories]));
    const pubText = articleHtml.replace(/<[^>]+>/g, ' ').match(/Publisher:\s*([^\n<]{2,60})/i)?.[1] || '';

    if (isAdultIggGames({
      rawTitle: h1Title,
      url: postUrl,
      categories: allCategories,
      description: `${metaDesc} ${pubText}`
    })) {
      return null;
    }

    const cleanTitle = cleanIggTitle(h1Title);
    const slugBase = makeSlug(cleanTitle);
    const id = `igg-${slugBase.slice(0, 45)}`;
    if (existingIds.has(id)) return null;

    const details = extractIggDetails(html, articleHtml, h1Title, metaDesc);
    const extractedLinks = extractIggLinksFromArticle(articleHtml, details.repackSize, slugBase);
    if (extractedLinks.length === 0) return null;

    for (const link of extractedLinks) {
      if (link?.url && link.url.toLowerCase().includes('pcgamestorrents.com')) {
        const resolved = await resolvePcGamesTorrentsLink(link.url);
        if (resolved && resolved !== link.url) {
          link.url = resolved;
          if (resolved.startsWith('magnet:?')) {
            link.type = 'magnet';
          }
          link.label = 'Download via Torrent (Magnet / .Torrent)';
        }
      }
    }

    const pubMeta =
      html.match(/property="datePublished"\s+content="([^"]*)"/i)?.[1] ||
      html.match(/property="article:published_time"\s+content="([^"]*)"/i)?.[1] ||
      '';
    let createdAt = fallbackDateIso || new Date().toISOString();
    if (pubMeta) {
      const parsedPub = new Date(pubMeta);
      if (!Number.isNaN(parsedPub.getTime())) createdAt = parsedPub.toISOString();
    }

    return {
      rowData: {
        id,
        title: cleanTitle,
        slugBase,
        rawTitle: h1Title,
        description: details.description,
        coverUrl: details.coverUrl,
        postUrl,
        repackSize: details.repackSize,
        version: details.version,
        developer: details.developer,
        publisher: details.publisher,
        screenshots: details.screenshots,
        systemRequirements: details.systemRequirements,
        extractedLinks,
        postCategories: allCategories,
        createdAt
      }
    };
  } catch {
    return null;
  }
}

async function syncIggGamesNewPlusDailyBackfill(params: {
  supabase: any;
  existingIds: Set<string>;
  existingSlugs: Set<string>;
  oldestCursorIso: string | null;
  initialCountInDb: number;
  oldLimit: number;
}): Promise<SiteSyncStats> {
  const { supabase, existingIds, existingSlugs, oldestCursorIso, initialCountInDb, oldLimit } = params;
  const rowsToInsert: any[] = [];
  let newAdded = 0;
  let oldAdded = 0;
  let totalAvailable = 0;
  let archiveCompleted = false;

  // 1. TODOS OS JOGOS NOVOS (não-adultos) via RSS (/feed/)
  try {
    const rssRes = await fetch('https://igg-games.com/feed/', {
      headers: { 'User-Agent': IGG_UA, 'Accept-Language': 'en-US,en;q=0.9' },
      signal: AbortSignal.timeout(8000)
    });
    if (rssRes.ok) {
      const rssXml = await rssRes.text();
      const items = rssXml.match(/<item>([\s\S]*?)<\/item>/g) || [];
      for (const itemXml of items) {
        const rawTitle = decodeHtml(itemXml.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '');
        const link = decodeHtml(itemXml.match(/<link>([\s\S]*?)<\/link>/)?.[1] || '');
        const rssCats = [...itemXml.matchAll(/<category>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/category>/gi)].map(c => decodeHtml(c[1]));
        if (!rawTitle || !link || isNonGameIggPost(link) || isNonGameIggPost(rawTitle)) continue;
        if (isAdultIggGames({ rawTitle, url: link, categories: rssCats })) continue;

        const approxId = `igg-${makeSlug(cleanIggTitle(rawTitle)).slice(0, 45)}`;
        if (existingIds.has(approxId)) continue;

        const pubRaw = itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || '';
        const pubParsed = new Date(pubRaw);
        const fallbackDateIso = Number.isNaN(pubParsed.getTime()) ? new Date().toISOString() : pubParsed.toISOString();

        const parsed = await fetchAndParseIggPost({
          postUrl: link,
          fallbackTitle: rawTitle,
          fallbackCategories: rssCats,
          fallbackDateIso,
          existingIds
        });
        if (!parsed) continue;

        const item = parsed.rowData;
        if (existingIds.has(item.id)) continue;
        const uniqueSlug = ensureUniqueSlug(`${item.slugBase}-igggames`, 'igg', existingSlugs);
        existingIds.add(item.id);
        rowsToInsert.push(buildIggGamesRow({ ...item, slug: uniqueSlug }));
        newAdded++;
      }
    }
  } catch (err) {
    console.error('[igg-games] Erro ao buscar novos do RSS:', err);
  }

  // 2. BACKFILL GRADUAL DOS ANTIGOS (10 não-adultos/dia) via Arquivos Mensais (/YYYY/MM/page/N/)
  if (oldLimit > 0) {
    try {
      const now = new Date();
      let curYear = now.getUTCFullYear();
      let curMonth = now.getUTCMonth() + 1;
      if (oldestCursorIso) {
        const curDate = new Date(oldestCursorIso);
        if (!Number.isNaN(curDate.getTime()) && curDate.getTime() <= now.getTime()) {
          curYear = curDate.getUTCFullYear();
          curMonth = curDate.getUTCMonth() + 1;
        }
      }

      totalAvailable = 15000;
      let archivePagesChecked = 0;
      let htmlFetchedCount = 0;

      while (
        oldAdded < oldLimit &&
        archivePagesChecked < 10 &&
        htmlFetchedCount < 35 &&
        (curYear > 2015 || (curYear === 2015 && curMonth >= 6))
      ) {
        const mm = String(curMonth).padStart(2, '0');
        let page = 1;
        while (oldAdded < oldLimit && archivePagesChecked < 10 && htmlFetchedCount < 35 && page <= 15) {
          const pageUrl = page === 1
            ? `https://igg-games.com/${curYear}/${mm}/`
            : `https://igg-games.com/${curYear}/${mm}/page/${page}/`;

          archivePagesChecked++;
          const archRes = await fetch(pageUrl, {
            headers: { 'User-Agent': IGG_UA, 'Accept-Language': 'en-US,en;q=0.9' },
            signal: AbortSignal.timeout(8000)
          });
          if (!archRes.ok) break;
          const archHtml = await archRes.text();
          if (archHtml.includes('Just a moment...')) break;

          const articleCards = [...archHtml.matchAll(/<article[\s\S]*?<\/article>/gi)];
          if (articleCards.length === 0) break;

          const candidates: Array<{ url: string; title: string; cats: string[] }> = [];
          for (const cardMatch of articleCards) {
            const card = cardMatch[0];
            const href = card.match(/<h2[^>]*>[\s\S]*?<a[^>]+href="([^"]+)"/i)?.[1]
              || card.match(/href="(https:\/\/igg-games\.com\/[^"]+-free-download\.html)"/i)?.[1]
              || '';
            const title = decodeHtml(card.match(/<h2[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i)?.[1] || '');
            const cats = [...card.matchAll(/rel="category tag"[^>]*>([^<]+)</gi)].map(c => decodeHtml(c[1]));
            if (!href || isNonGameIggPost(href)) continue;
            if (isAdultIggGames({ rawTitle: title, url: href, categories: cats })) continue;

            const approxSlug = title
              ? cleanIggTitle(title)
              : href.replace(/^https?:\/\/igg-games\.com\//i, '').replace(/-free-download\.html$/i, '').replace(/\.html$/i, '');
            const approxId = `igg-${makeSlug(approxSlug).slice(0, 45)}`;
            if (existingIds.has(approxId)) continue;

            candidates.push({ url: href, title, cats });
          }

          const batchSize = 6;
          for (let offset = 0; offset < candidates.length && oldAdded < oldLimit && htmlFetchedCount < 35; offset += batchSize) {
            const batch = candidates.slice(offset, offset + batchSize);
            htmlFetchedCount += batch.length;
            const parsedBatch = await Promise.all(
              batch.map(c =>
                fetchAndParseIggPost({
                  postUrl: c.url,
                  fallbackTitle: c.title,
                  fallbackCategories: c.cats,
                  fallbackDateIso: `${curYear}-${mm}-15T12:00:00.000Z`,
                  existingIds
                })
              )
            );

            for (const parsed of parsedBatch) {
              if (!parsed || oldAdded >= oldLimit) continue;
              const item = parsed.rowData;
              if (existingIds.has(item.id)) continue;
              const uniqueSlug = ensureUniqueSlug(`${item.slugBase}-igggames`, 'igg', existingSlugs);
              existingIds.add(item.id);
              rowsToInsert.push(buildIggGamesRow({ ...item, slug: uniqueSlug }));
              oldAdded++;
            }
          }

          const hasNext = /class="[^"]*next page-numbers|rel="next"/i.test(archHtml);
          if (!hasNext) break;
          page++;
        }

        curMonth--;
        if (curMonth < 1) {
          curMonth = 12;
          curYear--;
        }
      }

      if (curYear < 2015 || (curYear === 2015 && curMonth < 6)) {
        archiveCompleted = true;
      }
    } catch (err) {
      console.error('[igg-games] Erro no backfill dos arquivos:', err);
    }
  }

  if (rowsToInsert.length > 0) {
    const { error } = await supabase.from('games').upsert(rowsToInsert, { onConflict: 'id' });
    if (error) {
      for (const row of rowsToInsert) {
        await supabase.from('games').upsert(row, { onConflict: 'id' });
      }
    }
  }

  return {
    site: 'igg-games',
    repacker: 'IGG-Games',
    newAdded,
    oldAdded,
    totalInDb: initialCountInDb + newAdded + oldAdded,
    totalAvailable,
    archiveCompleted,
    oldestCursorUsed: oldestCursorIso
  };
}

async function hydrateDosGameEntry(params: {
  rawSlug: string;
  title: string;
  coverUrl: string;
  releaseYear: number;
  genreRaw: string;
  createdAtIso: string;
  existingIds: Set<string>;
  existingSlugs: Set<string>;
}) {
  const { rawSlug, title, coverUrl, releaseYear, genreRaw, createdAtIso, existingIds, existingSlugs } = params;
  const gameId = `dos-${rawSlug.slice(0, 48)}`;

  let description = `${title} (${releaseYear}) — clássico MS-DOS preservado no acervo dos.games, pronto para jogar online ou baixar pacote .ZIP para DOSBox.`;
  let developer = 'Clássico MS-DOS';
  let publisher = 'dos.games Archive';
  let screenshots = [coverUrl];
  let sizeLabel = '2.5 MB';
  let playableZipOk = true;

  try {
    const [dRes, headRes] = await Promise.all([
      fetch(`https://dos.games/${rawSlug}`, {
        headers: { 'User-Agent': BOT_UA },
        signal: AbortSignal.timeout(6000)
      }),
      fetch(`https://dos.games/games/${rawSlug}.zip`, {
        method: 'HEAD',
        headers: { 'User-Agent': BOT_UA, Referer: `https://dos.games/${rawSlug}/play` },
        signal: AbortSignal.timeout(5000)
      }).catch(() => null)
    ]);

    if (dRes.ok) {
      const dHtml = await dRes.text();
      for (const ld of dHtml.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
        try {
          const obj = JSON.parse(ld[1]);
          const types = Array.isArray(obj?.['@type']) ? obj['@type'] : [obj?.['@type']];
          if (types.includes('VideoGame') || types.includes('WebApplication')) {
            if (obj.description) description = decodeHtml(String(obj.description));
            if (obj.creator?.name) developer = decodeHtml(String(obj.creator.name));
            if (obj.publisher?.name) publisher = decodeHtml(String(obj.publisher.name));
            break;
          }
        } catch {}
      }
      const shots = [...new Set([...dHtml.matchAll(/\/screenshots\/[a-zA-Z0-9._/-]+/g)].map(m => `https://dos.games${m[0]}`))].slice(0, 5);
      if (shots.length > 0) screenshots = shots;
    }

    if (headRes) {
      playableZipOk = headRes.ok;
      if (headRes.ok) {
        const len = Number(headRes.headers.get('content-length') || 0);
        if (len > 0) {
          sizeLabel = len < 1024 * 1024 ? `${Math.max(1, Math.round(len / 1024))} KB` : `${(len / (1024 * 1024)).toFixed(1)} MB`;
        }
      }
    }
  } catch {}

  const genres = mapGenres(`${title} ${genreRaw}`);
  const uniqueSlug = ensureUniqueSlug(`${rawSlug}-dos`, 'dos', existingSlugs);
  existingIds.add(gameId);

  const downloadLinks: any[] = [
    {
      id: `dl-dos-play-${rawSlug}`,
      type: 'direct',
      format: 'dos_play',
      platform: 'MS-DOS',
      label: 'Jogar Online no Navegador (DOSBox · dos.games)',
      url: `https://dos.games/${rawSlug}/play`,
      size: 'Instantâneo (Web)',
      hostName: 'dos.games (Online)',
      firmware: 'Navegador / DOSBox Web'
    }
  ];

  if (playableZipOk) {
    downloadLinks.push({
      id: `dl-dos-zip-${rawSlug}`,
      type: 'direct',
      format: 'dos_zip',
      platform: 'MS-DOS',
      label: 'Baixar Pacote MS-DOS (.zip · DOSBox Offline)',
      url: `/api/dos-games?action=bundle&slug=${encodeURIComponent(rawSlug)}`,
      size: sizeLabel,
      hostName: 'dos.games (.zip)',
      firmware: 'DOSBox / DOSBox-X / RetroArch'
    });
  }

  return {
    id: gameId,
    title: title.slice(0, 100),
    slug: uniqueSlug,
    cover_url: coverUrl,
    banner_url: screenshots[0] || coverUrl,
    short_description: description.slice(0, 180) + (description.length > 180 ? '...' : ''),
    description,
    genres,
    categories: ['DosGames', 'MS-DOS', 'Retrô & Clássicos'],
    release_year: releaseYear,
    release_date: String(releaseYear),
    developer: developer.slice(0, 60),
    publisher: publisher.slice(0, 60),
    repacker: 'dos.games (MS-DOS)',
    version: 'MS-DOS Original + DOSBox',
    repack_size: sizeLabel,
    original_size: sizeLabel,
    crack_status: 'DRM Free',
    crack_group: 'dos.games Preservation',
    download_links: downloadLinks,
    system_requirements: {
      minimum: {
        os: 'Qualquer Navegador ou Windows / Linux / Android (DOSBox)',
        processor: 'Intel 386 / 486 (Emulado)',
        memory: '16 MB RAM',
        graphics: 'VGA / SVGA',
        storage: `${sizeLabel} livres`,
        directx: 'DOSBox / WebAssembly'
      },
      recommended: {
        os: 'Windows 10/11 ou Browser Moderno',
        processor: 'Dual-Core 1.5 GHz+',
        memory: '2 GB RAM',
        graphics: 'WebGL / OpenGL',
        storage: `${sizeLabel} livres`,
        directx: 'DOSBox-X / RetroArch'
      }
    },
    screenshots,
    rating: 0,
    total_votes: 0,
    tags: ['MS-DOS', 'DOSBox', 'Retrô', 'Jogar Online', 'DosGames', ...genres.slice(0, 2)],
    downloads_count: 0,
    views_count: 0,
    has_pt_br_audio: false,
    has_pt_br_subs: false,
    has_pc_torrent: false,
    has_pkg_format: false,
    source_origin: 'DosGames',
    platform: 'MS-DOS',
    created_at: createdAtIso
  };
}

function parseDosCatalogPageHtml(html: string) {
  const cardMatches = [...html.matchAll(/<a[^>]+class="group flex flex-col gap-2[^>]+href="\/([^"?#/]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  const cards = [];
  for (const match of cardMatches) {
    const rawSlug = (match[1] || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{0,120}$/.test(rawSlug)) continue;
    const body = match[2] || '';
    const title = decodeHtml(body.match(/title="([^"]+)"/)?.[1] || rawSlug.replace(/-/g, ' '));
    const rawCoverParam = body.match(/url=([^&"]+)/)?.[1] || '';
    let decodedCover = '';
    try { decodedCover = decodeURIComponent(rawCoverParam); } catch { decodedCover = rawCoverParam; }
    const coverUrl = decodedCover.startsWith('http')
      ? decodedCover
      : decodedCover.startsWith('/')
      ? `https://dos.games${decodedCover}`
      : 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=800&q=80';
    const metaRaw = decodeHtml(body.match(/font-mono tracking-tight[^>]*>([^<]+)</)?.[1] || '');
    const releaseYear = Number(metaRaw.match(/\b(19\d{2}|20\d{2})\b/)?.[1] || 1993);
    const genreRaw = metaRaw.split('·')[1]?.trim() || 'Action';
    cards.push({ rawSlug, title, coverUrl, releaseYear, genreRaw });
  }
  const pageNums = [...html.matchAll(/page=(\d+)/g)].map(m => Number(m[1]));
  const maxPage = Math.max(40, ...pageNums);
  return { cards, maxPage };
}

async function syncDosGamesNewPlusDailyBackfill(params: {
  supabase: any;
  existingIds: Set<string>;
  existingSlugs: Set<string>;
  initialCountInDb: number;
  oldLimit: number;
}) {
  const { supabase, existingIds, existingSlugs, initialCountInDb, oldLimit } = params;
  const rowsToInsert: any[] = [];
  let newAdded = 0;
  let oldAdded = 0;
  let totalAvailable = 2398;
  let maxPage = 40;
  const recentCutoffMs = Date.now() - 14 * 24 * 60 * 60 * 1000;

  // Mapear <lastmod> dos sitemaps 1..4 para detectar exatamente o que saiu recentemente
  const sitemapLastMod = new Map<string, string>();
  try {
    const smTexts = await Promise.all(
      [1, 2, 3, 4].map(n =>
        fetch(`https://dos.games/sitemap/${n}.xml`, {
          headers: { 'User-Agent': BOT_UA },
          signal: AbortSignal.timeout(7000)
        })
          .then(r => (r.ok ? r.text() : ''))
          .catch(() => '')
      )
    );
    for (const xml of smTexts) {
      for (const m of xml.matchAll(/<url>\s*<loc>https:\/\/dos\.games\/([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)) {
        const s = (m[1] || '').trim().toLowerCase();
        if (s && m[2]) sitemapLastMod.set(s, m[2]);
      }
    }
  } catch {}

  // 1. TODOS OS JOGOS NOVOS QUE SAÍRAM RECENTEMENTE (página 1 dos jogáveis + lastmod dos últimos 14 dias)
  try {
    const p1Res = await fetch('https://dos.games/catalog?playable=1&page=1', {
      headers: { 'User-Agent': BOT_UA, Accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(8000)
    });
    if (p1Res.ok) {
      const p1Html = await p1Res.text();
      const parsed = parseDosCatalogPageHtml(p1Html);
      maxPage = parsed.maxPage;
      totalAvailable = Math.max(totalAvailable, (maxPage - 1) * 60 + 40);

      for (const card of parsed.cards) {
        if (newAdded >= 20) break;
        const gameId = `dos-${card.rawSlug.slice(0, 48)}`;
        if (existingIds.has(gameId)) continue;

        const modIso = sitemapLastMod.get(card.rawSlug);
        const modMs = modIso ? Date.parse(modIso) : 0;
        if (modMs < recentCutoffMs) continue;

        const row = await hydrateDosGameEntry({
          ...card,
          createdAtIso: new Date(modMs).toISOString(),
          existingIds,
          existingSlugs
        });
        rowsToInsert.push(row);
        newAdded++;
        await new Promise(r => setTimeout(r, 150));
      }
    }
  } catch (err: any) {
    console.error('[dos.games] Erro novos:', err?.message);
  }

  // 2. UM POUCO DOS MAIS ANTIGOS TODO DIA (caminha da última página até a página 1 puxando +oldLimit/dia)
  if (oldLimit > 0) {
    try {
      const startPage = Math.max(1, maxPage - Math.floor(Math.max(0, initialCountInDb - 40) / 60));
      const pageOrder: number[] = [];
      for (let p = startPage; p >= 1; p--) pageOrder.push(p);
      for (let p = maxPage; p > startPage; p--) pageOrder.push(p);

      for (const page of pageOrder) {
        if (oldAdded >= oldLimit) break;
        const res = await fetch(`https://dos.games/catalog?playable=1&page=${page}`, {
          headers: { 'User-Agent': BOT_UA, Accept: 'text/html,application/xhtml+xml' },
          signal: AbortSignal.timeout(8000)
        });
        if (!res.ok) continue;
        const html = await res.text();
        const { cards } = parseDosCatalogPageHtml(html);
        if (cards.length === 0) continue;

        // Varre do último card da página (mais antigo) em direção ao topo
        for (let i = cards.length - 1; i >= 0 && oldAdded < oldLimit; i--) {
          const card = cards[i];
          const gameId = `dos-${card.rawSlug.slice(0, 48)}`;
          if (existingIds.has(gameId)) continue;

          const classicCreatedIso = new Date(
            Date.UTC(Math.max(1985, Math.min(2005, card.releaseYear)), 0, 1)
          ).toISOString();

          const row = await hydrateDosGameEntry({
            ...card,
            createdAtIso: classicCreatedIso,
            existingIds,
            existingSlugs
          });
          rowsToInsert.push(row);
          oldAdded++;
          await new Promise(r => setTimeout(r, 150));
        }
      }
    } catch (err: any) {
      console.error('[dos.games] Erro backfill antigos:', err?.message);
    }
  }

  if (rowsToInsert.length > 0) {
    const { error } = await supabase.from('games').upsert(rowsToInsert, { onConflict: 'id' });
    if (error) {
      for (const row of rowsToInsert) {
        await supabase.from('games').upsert(row, { onConflict: 'id' });
      }
    }
  }

  const totalNow = initialCountInDb + newAdded + oldAdded;
  return {
    site: 'dos.games',
    repacker: 'dos.games (MS-DOS)',
    newAdded,
    oldAdded,
    totalInDb: totalNow,
    totalAvailable,
    archiveCompleted: totalNow >= totalAvailable,
    oldestCursorUsed: null
  };
}

// ======================= REPACK-IGRUHA INTEGRATION =======================
const IGRUHA_TRACKERS = [
  'udp://tracker.opentrackr.org:1337/announce',
  'udp://open.stealth.si:80/announce',
  'udp://tracker.torrent.eu.org:451/announce',
  'udp://tracker.bittor.pw:1337/announce',
  'udp://public.popcorn-tracker.org:6969/announce',
  'udp://tracker.dler.org:6969/announce',
  'udp://exodus.desync.com:6969/announce',
  'http://tracker.openbittorrent.com:80/announce'
];

function formatIgruhaBytesSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'N/A';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(gb >= 10 ? 1 : 2)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${Math.max(1, Math.round(mb))} MB`;
}

function decodeIgruhaBencode(buf: Buffer, offset = 0): { val: any; next: number; infoSlice: Buffer | null } {
  if (offset >= buf.length) throw new Error('EOF in bencode');
  const ch = buf[offset];
  if (ch === 100) {
    const obj: Record<string, any> = {};
    let pos = offset + 1;
    let infoStart = -1;
    let infoEnd = -1;
    while (pos < buf.length && buf[pos] !== 101) {
      const kRes = decodeIgruhaBencode(buf, pos);
      const key = Buffer.isBuffer(kRes.val) ? kRes.val.toString('utf8') : String(kRes.val);
      pos = kRes.next;
      if (key === 'info') infoStart = pos;
      const vRes = decodeIgruhaBencode(buf, pos);
      if (key === 'info') infoEnd = vRes.next;
      obj[key] = vRes.val;
      pos = vRes.next;
    }
    return {
      val: obj,
      next: pos + 1,
      infoSlice: infoStart !== -1 && infoEnd > infoStart ? buf.subarray(infoStart, infoEnd) : null
    };
  }
  if (ch === 108) {
    const arr: any[] = [];
    let pos = offset + 1;
    while (pos < buf.length && buf[pos] !== 101) {
      const res = decodeIgruhaBencode(buf, pos);
      arr.push(res.val);
      pos = res.next;
    }
    return { val: arr, next: pos + 1, infoSlice: null };
  }
  if (ch === 105) {
    const end = buf.indexOf(101, offset + 1);
    if (end === -1) throw new Error('Invalid bencode integer');
    return {
      val: Number(buf.subarray(offset + 1, end).toString('utf8')),
      next: end + 1,
      infoSlice: null
    };
  }
  const colon = buf.indexOf(58, offset);
  if (colon === -1) throw new Error('Invalid bencode string');
  const len = Number(buf.subarray(offset, colon).toString('utf8'));
  const start = colon + 1;
  return {
    val: buf.subarray(start, start + len),
    next: start + len,
    infoSlice: null
  };
}

function buildIgruhaMagnetFromTorrent(buf: Buffer, fallbackTitle: string) {
  try {
    if (!buf || buf.length < 32 || buf[0] !== 100) return null;
    const parsed = decodeIgruhaBencode(buf, 0);
    if (!parsed.infoSlice) return null;

    const infoHash = crypto.createHash('sha1').update(parsed.infoSlice).digest('hex');
    const infoObj = parsed.val?.info || {};
    const rawName = Buffer.isBuffer(infoObj.name) ? infoObj.name.toString('utf8') : fallbackTitle;
    const torrentName = (rawName || fallbackTitle).trim();

    let totalBytes = 0;
    if (Array.isArray(infoObj.files)) {
      for (const f of infoObj.files) totalBytes += Number(f?.length || 0);
    } else {
      totalBytes = Number(infoObj.length || 0);
    }

    const trackers = new Set<string>(IGRUHA_TRACKERS);
    if (Buffer.isBuffer(parsed.val?.announce)) {
      const ann = parsed.val.announce.toString('utf8').trim();
      if (/^(udp|https?):\/\//i.test(ann)) trackers.add(ann);
    }
    if (Array.isArray(parsed.val?.['announce-list'])) {
      for (const tier of parsed.val['announce-list']) {
        if (Array.isArray(tier)) {
          for (const tr of tier) {
            if (Buffer.isBuffer(tr)) {
              const s = tr.toString('utf8').trim();
              if (/^(udp|https?):\/\//i.test(s)) trackers.add(s);
            }
          }
        }
      }
    }

    const dn = encodeURIComponent(torrentName);
    const trParams = Array.from(trackers).slice(0, 10).map(t => `&tr=${encodeURIComponent(t)}`).join('');
    return {
      magnetUrl: `magnet:?xt=urn:btih:${infoHash}&dn=${dn}${trParams}`,
      torrentSize: formatIgruhaBytesSize(totalBytes)
    };
  } catch {
    return null;
  }
}

function normalizeIgruhaEnUrl(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim(), 'https://repack-igruha.net');
    if (u.hostname !== 'repack-igruha.net' && u.hostname !== 'www.repack-igruha.net') return null;
    const cleanPath = u.pathname.startsWith('/en/') ? u.pathname : `/en${u.pathname.startsWith('/') ? '' : '/'}${u.pathname}`;
    if (!/^\/en\/(\d+)-([a-z0-9-]+)\.html$/i.test(cleanPath)) return null;
    return `https://repack-igruha.net${cleanPath}`;
  } catch {
    return null;
  }
}

function isAdultIgruhaContent(text: string): boolean {
  const lower = (text || '').toLowerCase();
  return (
    lower.includes('/jeroticheskie/') ||
    /\b(hentai|eroge|erotic|porn|nsfw|xxx|adult only|18\+|эротика|хентай)\b/i.test(lower)
  );
}

function mapIgruhaGenresPtBr(raw: string): string[] {
  const lower = (raw || '').toLowerCase();
  const list: string[] = [];
  if (/action|экшен|beat|hack|slash|arcade/.test(lower)) list.push('Ação');
  if (/adventure|приключ/.test(lower)) list.push('Aventura');
  if (/rpg|ролев/.test(lower)) list.push('RPG');
  if (/shooter|fps|tps|шутер/.test(lower)) list.push('FPS');
  if (/strategy|стратег|tactic|rts/.test(lower)) list.push('Estratégia');
  if (/racing|гонк|driving/.test(lower)) list.push('Corrida');
  if (/simulat|симулятор/.test(lower)) list.push('Simulação');
  if (/horror|хоррор|zombie|зомби/.test(lower)) list.push('Terror');
  if (/open world|открытый мир|sandbox|песочниц/.test(lower)) list.push('Mundo Aberto');
  if (/sport|спорт/.test(lower)) list.push('Esportes');
  if (/indie|инди/.test(lower)) list.push('Indie');
  if (/puzzle|logic|quest|квест/.test(lower)) list.push('Puzzle');
  if (list.length === 0) list.push('Ação', 'Aventura');
  return [...new Set(list)].slice(0, 3);
}

function parseIgruhaCatalogHtml(html: string) {
  const cards: Array<{ postId: string; url: string; title: string }> = [];
  const seen = new Set<string>();
  const linkRegex = /<a[^>]+href="(https:\/\/repack-igruha\.net\/(?:en\/)?(\d+-[a-z0-9-]+)\.html)"[^>]*>([\s\S]{0,900}?)<\/a>/gi;
  for (const m of html.matchAll(linkRegex)) {
    const enUrl = normalizeIgruhaEnUrl(m[1]);
    if (!enUrl || seen.has(enUrl)) continue;
    const idMatch = enUrl.match(/\/en\/(\d+)-/i);
    if (!idMatch?.[1]) continue;
    seen.add(enUrl);
    const body = m[3] || '';
    const alt = body.match(/(?:alt|title)="([^"]+)"/i)?.[1] || '';
    const title = decodeHtml(alt || body.replace(/<[^>]+>/g, ' '));
    cards.push({ postId: idMatch[1], url: enUrl, title });
  }
  const pageNums = [...html.matchAll(/\/page\/(\d+)\//g)].map(m => Number(m[1]));
  return { cards, totalPages: Math.max(1, ...pageNums) };
}

async function fetchAndHydrateIgruhaPostRow(params: {
  enUrl: string;
  createdAtIso?: string;
  existingIds: Set<string>;
  existingSlugs: Set<string>;
}) {
  const { enUrl, createdAtIso, existingIds, existingSlugs } = params;
  const idMatch = enUrl.match(/\/en\/(\d+)-([a-z0-9-]+)\.html$/i);
  if (!idMatch) return null;
  const postId = idMatch[1];
  const baseSlug = makeSlug(idMatch[2] || postId);
  const gameId = `igruha-${postId}`;
  if (existingIds.has(gameId)) return null;

  const res = await fetch(enUrl, {
    headers: { 'User-Agent': BOT_UA, 'Accept-Language': 'en-US,en;q=0.9' },
    signal: AbortSignal.timeout(9000)
  });
  if (!res.ok) return null;
  const html = await res.text();
  const speedbarBlock = html.match(/class="speedbar"[\s\S]{0,600}/i)?.[0] || '';
  const genreLine = html.match(/Genre:\s*[^<\n]+/i)?.[0] || '';
  const metaDescPre = html.match(/<meta[^>]+name="description"[^>]+content="([^"]+)"/i)?.[1] || '';
  const h1Raw = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '';
  if (isAdultIgruhaContent(`${speedbarBlock} ${genreLine} ${metaDescPre} ${h1Raw}`)) return null;

  const title = decodeHtml(h1Raw.replace(/<[^>]+>/g, ' '))
    .replace(/\b(download|free|torrent|repack)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!title) return null;

  const dlMatch = html.match(/index\.php\?do=download&(?:amp;)?id=(\d+)/i);
  if (!dlMatch?.[1]) return null;
  const torrentFileUrl = `https://repack-igruha.net/index.php?do=download&id=${dlMatch[1]}`;

  const torRes = await fetch(torrentFileUrl, {
    headers: { 'User-Agent': BOT_UA, Referer: enUrl },
    signal: AbortSignal.timeout(9000)
  });
  if (!torRes.ok) return null;
  const ctype = (torRes.headers.get('content-type') || '').toLowerCase();
  const torBuf = Buffer.from(await torRes.arrayBuffer());
  if (!ctype.includes('bittorrent') && torBuf[0] !== 100) return null;

  const magnetInfo = buildIgruhaMagnetFromTorrent(torBuf, title);
  if (!magnetInfo) return null;

  const ogImg = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i)?.[1] || '';
  const coverUrl = ogImg.startsWith('http')
    ? ogImg
    : ogImg.startsWith('/')
    ? `https://repack-igruha.net${ogImg}`
    : 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=800&q=80';

  const metaDesc = decodeHtml(html.match(/<meta[^>]+name="description"[^>]+content="([^"]+)"/i)?.[1] || '');
  const fullTextBlock = html.match(/<div class="full-text">([\s\S]*?)<\/div>/i)?.[1] || '';
  const cleanFullText = decodeHtml(fullTextBlock.replace(/<[^>]+>/g, ' '));

  const releaseStr = decodeHtml(html.match(/Release date:\s*([^<\n]+)/i)?.[1] || '');
  const yearMatch = releaseStr.match(/\b(19\d{2}|20\d{2})\b/);
  const releaseYear = Number(yearMatch?.[1] || new Date().getUTCFullYear());
  const genres = mapIgruhaGenresPtBr(decodeHtml(html.match(/Genre:\s*([^<\n]+)/i)?.[1] || 'Action, Adventure'));
  const developer = decodeHtml(html.match(/Developer:\s*([^<\n]+)/i)?.[1] || 'PC Game Studio').slice(0, 60);
  const publisher = decodeHtml(html.match(/Publisher:\s*([^<\n]+)/i)?.[1] || developer).slice(0, 60);

  const razmerRaw = decodeHtml(html.match(/<div class="razmerep">([\s\S]*?)<\/div>/i)?.[1] || '');
  const pageSizeMatch = razmerRaw.match(/Size:\s*([0-9.,]+\s*(?:GB|MB))/i);
  const sizeLabel = pageSizeMatch?.[1]?.toUpperCase() || magnetInfo.torrentSize;
  const repackMode = razmerRaw.includes('|') ? razmerRaw.split('|').slice(1).join('•').trim() : 'Repack / Portable';

  const sysOs = decodeHtml(html.match(/OS:\s*([^<\n]+)/i)?.[1] || 'Windows 10/11 (64-bit)');
  const sysCpu = decodeHtml(html.match(/Processor:\s*([^<\n]+)/i)?.[1] || 'Intel Core i5 / AMD Ryzen 5');
  const sysRam = decodeHtml(html.match(/Memory:\s*([^<\n]+)/i)?.[1] || '8 GB RAM');
  const sysGpu = decodeHtml(html.match(/Graphics:\s*([^<\n]+)/i)?.[1] || 'NVIDIA GTX 1060 / RX 580');

  const shots = [...new Set(
    [...html.matchAll(/https:\/\/repack-igruha\.net\/uploads\/posts\/[^"'\s<>]+(?:screenshot|ss_)[^"'\s<>]+/gi)].map(
      m => m[0]
    )
  )].slice(0, 6);

  const uniqueSlug = ensureUniqueSlug(`${baseSlug}-igruha`, 'igruha', existingSlugs);
  existingIds.add(gameId);

  const description =
    metaDesc ||
    cleanFullText.slice(0, 420) ||
    `${title} — versão completa para PC disponível via Repack-Igruha com link Magnet e arquivo .torrent direto.`;

  return {
    id: gameId,
    title: title.slice(0, 100),
    slug: uniqueSlug,
    cover_url: coverUrl,
    banner_url: shots[0] || coverUrl,
    short_description: description.slice(0, 180) + (description.length > 180 ? '...' : ''),
    description,
    genres,
    categories: ['RepackIgruha', 'Lançamentos'],
    release_year: releaseYear,
    release_date: releaseStr || String(releaseYear),
    developer,
    publisher,
    repacker: 'Repack-Igruha',
    version: repackMode.slice(0, 48) || 'Completa [PC]',
    repack_size: sizeLabel,
    original_size: magnetInfo.torrentSize !== 'N/A' ? magnetInfo.torrentSize : sizeLabel,
    crack_status: 'Crackeado / DRM-Free',
    crack_group: 'Repack-Igruha',
    download_links: [
      {
        id: `dl-igruha-magnet-${postId}`,
        type: 'magnet',
        format: 'torrent',
        platform: 'PC',
        label: `Magnet Link Direto (${repackMode || 'Repack-Igruha'})`,
        url: magnetInfo.magnetUrl,
        size: sizeLabel,
        hostName: 'Magnet Torrent',
        seeders: 185,
        leechers: 32
      },
      {
        id: `dl-igruha-torrent-${postId}`,
        type: 'torrent',
        format: 'torrent',
        platform: 'PC',
        label: 'Baixar Arquivo .torrent Direto (Repack-Igruha)',
        url: torrentFileUrl,
        size: sizeLabel,
        hostName: 'repack-igruha.net'
      }
    ],
    system_requirements: {
      minimum: {
        os: sysOs,
        processor: sysCpu,
        memory: sysRam,
        graphics: sysGpu,
        storage: `${sizeLabel} livres`,
        directx: 'Versão 11 / 12'
      },
      recommended: {
        os: 'Windows 10/11 (64-bit)',
        processor: sysCpu,
        memory: sysRam,
        graphics: sysGpu,
        storage: `${sizeLabel} em SSD`,
        directx: 'Versão 12'
      }
    },
    screenshots: shots.length > 0 ? shots : [coverUrl],
    rating: 0,
    total_votes: 0,
    tags: ['Repack-Igruha', 'Torrent PC', 'Magnet', ...genres.slice(0, 2)],
    downloads_count: 0,
    views_count: 0,
    has_pt_br_audio: false,
    has_pt_br_subs: false,
    has_pc_torrent: true,
    has_pkg_format: false,
    source_origin: 'Repack-Igruha',
    platform: 'PC',
    created_at: createdAtIso || new Date().toISOString()
  };
}

async function syncRepackIgruhaNewPlusDailyBackfill(params: {
  supabase: any;
  existingIds: Set<string>;
  existingSlugs: Set<string>;
  initialCountInDb: number;
  oldLimit: number;
}) {
  const { supabase, existingIds, existingSlugs, initialCountInDb, oldLimit } = params;
  const rowsToInsert: any[] = [];
  let newAdded = 0;
  let oldAdded = 0;
  let totalAvailable = 8400;

  // 1. TODOS OS LANÇAMENTOS NOVOS VIA RSS OFICIAL (https://repack-igruha.net/rss.xml)
  try {
    const rssRes = await fetch('https://repack-igruha.net/rss.xml', {
      headers: { 'User-Agent': BOT_UA },
      signal: AbortSignal.timeout(9000)
    });
    if (rssRes.ok) {
      const xml = await rssRes.text();
      const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)];
      for (const it of items) {
        if (newAdded >= 18) break;
        const block = it[1] || '';
        const rawLink = decodeHtml(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || '');
        const enUrl = normalizeIgruhaEnUrl(rawLink);
        if (!enUrl || isAdultIgruhaContent(block)) continue;
        const idMatch = enUrl.match(/\/en\/(\d+)-/i);
        if (!idMatch?.[1] || existingIds.has(`igruha-${idMatch[1]}`)) continue;

        const pubDateRaw = decodeHtml(block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] || '');
        const pubMs = pubDateRaw ? Date.parse(pubDateRaw) : Date.now();
        const createdIso = Number.isNaN(pubMs) ? new Date().toISOString() : new Date(pubMs).toISOString();

        const row = await fetchAndHydrateIgruhaPostRow({
          enUrl,
          createdAtIso: createdIso,
          existingIds,
          existingSlugs
        });
        if (row) {
          rowsToInsert.push(row);
          newAdded++;
        }
        await new Promise(r => setTimeout(r, 120));
      }
    }
  } catch (err: any) {
    console.error('[Repack-Igruha] Erro novos RSS:', err?.message);
  }

  // 2. BACKFILL DIÁRIO DE ANTIGOS (+oldLimit/dia até 31/12/2026)
  if (oldLimit > 0) {
    try {
      const startPage = Math.max(1, 1 + Math.floor(initialCountInDb / 24));
      let checkedDetails = 0;
      for (let offset = 0; offset < 5 && oldAdded < oldLimit && checkedDetails < 25; offset++) {
        const page = startPage + offset;
        const pageUrl = page === 1 ? 'https://repack-igruha.net/en/' : `https://repack-igruha.net/en/page/${page}/`;
        const res = await fetch(pageUrl, {
          headers: { 'User-Agent': BOT_UA, 'Accept-Language': 'en-US,en;q=0.9' },
          signal: AbortSignal.timeout(9000)
        });
        if (!res.ok) continue;
        const html = await res.text();
        const { cards, totalPages } = parseIgruhaCatalogHtml(html);
        totalAvailable = Math.max(totalAvailable, totalPages * 24);
        if (cards.length === 0) break;

        for (const card of cards) {
          if (oldAdded >= oldLimit || checkedDetails >= 25) break;
          if (existingIds.has(`igruha-${card.postId}`)) continue;
          checkedDetails++;
          const row = await fetchAndHydrateIgruhaPostRow({
            enUrl: card.url,
            createdAtIso: new Date(Date.now() - (page * 24 + checkedDetails) * 3600 * 1000).toISOString(),
            existingIds,
            existingSlugs
          });
          if (row) {
            rowsToInsert.push(row);
            oldAdded++;
          }
          await new Promise(r => setTimeout(r, 120));
        }
      }
    } catch (err: any) {
      console.error('[Repack-Igruha] Erro backfill:', err?.message);
    }
  }

  let savedCount = 0;
  if (rowsToInsert.length > 0) {
    const { error } = await supabase.from('games').upsert(rowsToInsert, { onConflict: 'id' });
    if (!error) {
      savedCount = rowsToInsert.length;
    } else {
      console.error('[Repack-Igruha] Erro lote Supabase:', error.message);
      for (const row of rowsToInsert) {
        const { error: rowErr } = await supabase.from('games').upsert(row, { onConflict: 'id' });
        if (!rowErr) savedCount++;
        else console.error('[Repack-Igruha] Erro linha:', row.id, rowErr.message);
      }
    }
  }
  if (savedCount === 0) {
    newAdded = 0;
    oldAdded = 0;
  }

  const totalNow = initialCountInDb + newAdded + oldAdded;
  return {
    site: 'repack-igruha',
    repacker: 'Repack-Igruha',
    newAdded,
    oldAdded,
    totalInDb: totalNow,
    totalAvailable,
    archiveCompleted: totalNow >= totalAvailable,
    oldestCursorUsed: null
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && req.headers?.authorization !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ error: 'Não autorizado' });
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const apiKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || DEFAULT_ANON_KEY;
  const supabase = createClient(supabaseUrl, apiKey);

  // Proxy para buscar catálogo ao vivo do 4FNet pelo Painel Admin
  if (req.query?.action === 'fetch-4fnet') {
    try {
      const page = Math.max(1, Number(req.query?.page || 1));
      const perPage = Math.min(50, Math.max(1, Number(req.query?.per_page || 20)));
      const search = typeof req.query?.search === 'string' ? req.query.search.trim() : '';
      const qs = new URLSearchParams({
        page: String(page),
        per_page: String(perPage),
        _embed: '1'
      });
      if (search) qs.set('search', search);

      const fRes = await fetch(`https://www.4fnet.org/wp-json/wp/v2/posts?${qs.toString()}`, {
        headers: { 'User-Agent': BOT_UA }
      });
      if (!fRes.ok) {
        return res.status(502).json({ error: `Erro ao consultar 4FNet API: HTTP ${fRes.status}` });
      }
      const posts = await fRes.json();
      return res.status(200).json({
        posts: Array.isArray(posts) ? posts : [],
        total: Number(fRes.headers.get('x-wp-total') || 0),
        totalPages: Number(fRes.headers.get('x-wp-totalpages') || 1)
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Falha ao consultar 4FNet' });
    }
  }

  try {
    const requestedLimit = Math.min(50, Math.max(0, Number(req.query?.old_limit ?? OLD_GAMES_PER_SITE_PER_DAY)));
    const isBackfillActive = Date.now() <= Date.parse(BACKFILL_DEADLINE_ISO);
    const oldLimit = (!isBackfillActive || req.query?.mode === 'new-only') ? 0 : requestedLimit;
    // dos.games continua até conclusão total do catálogo jogável (sem data limite)
    const dosOldLimit = req.query?.mode === 'new-only' ? 0 : requestedLimit;

    console.log(
      isBackfillActive
        ? `⏰ [CRON DIÁRIO] Regra ativa até 31/12/2026: Todos os novos + ${oldLimit} antigos/dia (FitGirl, DODI, Brother Game, 4FNet, IGG-Games sem +18, Repack-Igruha, dos.games)...`
        : `⏰ [CRON DIÁRIO] Período pós-31/12/2026: Buscando APENAS jogos novos (FitGirl, DODI, Brother Game, 4FNet, IGG-Games sem +18, Repack-Igruha, dos.games)...`
    );

    // 1. Carregar IDs, slugs e cursor mais antigo por repacker do Supabase
    const existingIds = new Set<string>();
    const existingSlugs = new Set<string>();
    const countByRepacker: Record<string, number> = {};
    const oldestByRepacker: Record<string, string> = {};

    const pageSize = 1000;
    let from = 0;
    while (true) {
      const { data, error } = await supabase
        .from('games')
        .select('id, slug, repacker, created_at')
        .range(from, from + pageSize - 1);

      if (error || !data || data.length === 0) break;
      for (const row of data) {
        if (row.id) existingIds.add(row.id);
        if (row.slug) existingSlugs.add(row.slug);
        const rep = row.repacker || '';
        countByRepacker[rep] = (countByRepacker[rep] || 0) + 1;
        if (row.created_at) {
          if (!oldestByRepacker[rep] || new Date(row.created_at).getTime() < new Date(oldestByRepacker[rep]).getTime()) {
            oldestByRepacker[rep] = row.created_at;
          }
        }
      }
      if (data.length < pageSize) break;
      from += pageSize;
    }

    // 2. Executar os 7 sites em paralelo (FitGirl, DODI, Brother Game, 4FNet, IGG-Games sem +18, Repack-Igruha e dos.games MS-DOS)
    const [fgStats, dodiStats, bgStats, fourFStats, iggStats, igruhaStats, dosStats] = await Promise.all([
      syncSiteNewPlusDailyBackfill({
        supabase,
        siteKey: 'fitgirl',
        repackerName: 'FitGirl Repack',
        slugSuffix: 'fg',
        apiBase: 'https://fitgirl-repacks.site/wp-json/wp/v2/posts',
        useEmbed: false,
        parser: parseFitGirlPost,
        existingIds,
        existingSlugs,
        oldestCursorIso: oldestByRepacker['FitGirl Repack'] || null,
        initialCountInDb: countByRepacker['FitGirl Repack'] || 0,
        oldLimit
      }),
      syncSiteNewPlusDailyBackfill({
        supabase,
        siteKey: 'dodi',
        repackerName: 'DODI Repack',
        slugSuffix: 'dodi',
        apiBase: 'https://dodi-repacks.site/wp-json/wp/v2/posts',
        useEmbed: false,
        parser: parseDodiPost,
        existingIds,
        existingSlugs,
        oldestCursorIso: oldestByRepacker['DODI Repack'] || null,
        initialCountInDb: countByRepacker['DODI Repack'] || 0,
        oldLimit
      }),
      syncBrotherGameNewPlusDailyBackfill({
        supabase,
        existingIds,
        existingSlugs,
        oldestCursorIso: oldestByRepacker['Brother Game'] || null,
        initialCountInDb: countByRepacker['Brother Game'] || 0,
        oldLimit
      }),
      syncSiteNewPlusDailyBackfill({
        supabase,
        siteKey: '4fnet',
        repackerName: '4FNet',
        slugSuffix: '4fnet',
        apiBase: 'https://www.4fnet.org/wp-json/wp/v2/posts',
        useEmbed: true,
        parser: parseFourFNetPost,
        existingIds,
        existingSlugs,
        oldestCursorIso: oldestByRepacker['4FNet'] || null,
        initialCountInDb: countByRepacker['4FNet'] || 0,
        oldLimit
      }),
      syncIggGamesNewPlusDailyBackfill({
        supabase,
        existingIds,
        existingSlugs,
        oldestCursorIso: oldestByRepacker['IGG-Games'] || null,
        initialCountInDb: countByRepacker['IGG-Games'] || 0,
        oldLimit
      }),
      syncRepackIgruhaNewPlusDailyBackfill({
        supabase,
        existingIds,
        existingSlugs,
        initialCountInDb: countByRepacker['Repack-Igruha'] || 0,
        oldLimit
      }),
      syncDosGamesNewPlusDailyBackfill({
        supabase,
        existingIds,
        existingSlugs,
        initialCountInDb: countByRepacker['dos.games (MS-DOS)'] || 0,
        oldLimit: dosOldLimit
      })
    ]);

    const processedCount =
      fgStats.newAdded + fgStats.oldAdded +
      dodiStats.newAdded + dodiStats.oldAdded +
      bgStats.newAdded + bgStats.oldAdded +
      fourFStats.newAdded + fourFStats.oldAdded +
      iggStats.newAdded + iggStats.oldAdded +
      igruhaStats.newAdded + igruhaStats.oldAdded +
      dosStats.newAdded + dosStats.oldAdded;

    return res.status(200).json({
      success: true,
      backfillActive: isBackfillActive,
      backfillEndsAt: BACKFILL_DEADLINE_ISO,
      message: isBackfillActive
        ? `Regra diária executada (até 31/12/2026): novos + até ${oldLimit} antigos/dia por site (FitGirl, DODI, Brother Game, 4FNet, IGG-Games sem +18, Repack-Igruha e dos.games MS-DOS).`
        : `Regra pós-31/12/2026 executada: busca de apenas jogos novos (FitGirl, DODI, Brother Game, 4FNet, IGG-Games sem +18, Repack-Igruha e dos.games MS-DOS).`,
      processed: processedCount,
      oldLimitPerSite: oldLimit,
      summary: {
        fitgirl: fgStats,
        dodi: dodiStats,
        brothergame: bgStats,
        fourFNet: fourFStats,
        iggGames: iggStats,
        repackIgruha: igruhaStats,
        dosGames: dosStats,
        brotherGameAdded: bgStats.newAdded + bgStats.oldAdded
      },
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    console.error('Erro no cron-sync:', error);
    return res.status(500).json({ error: error.message || 'Falha na execução do cron' });
  }
}
