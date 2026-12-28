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
const CONSOLE_OLD_GAMES_PER_SITE_PER_DAY = 100;
const BACKFILL_DEADLINE_ISO = '2026-12-31T23:59:59.999Z';
const EXTENDED_CONSOLE_BACKFILL_DEADLINE_ISO = '2027-02-01T23:59:59.999Z';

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

async function parseDodiPost(post: any) {
  const rawTitle = decodeHtml(post.title?.rendered || '');
  if (!rawTitle) return null;

  const content = decodeHtml(post.content?.rendered || '');
  const lowTitle = rawTitle.toLowerCase();
  if (
    lowTitle.includes('giveaway') ||
    lowTitle.includes('discord') ||
    lowTitle.includes('donate') ||
    lowTitle.includes('farewell') ||
    lowTitle.includes('backup site') ||
    lowTitle.includes('closed for good') ||
    lowTitle.includes('new repack team') ||
    lowTitle.includes('important message')
  ) {
    return null;
  }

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
  if (!cleanTitle || cleanTitle.length < 2) return null;

  const slug = makeSlug(cleanTitle);
  if (!slug || slug === 'game') return null;
  const id = `dodi-${slug.slice(0, 45)}`;

  const sizeMatch = rawTitle.match(/From\s+([\d.,]+\s*[MG]B)/i) ||
    content.match(/Repack\s*Size\s*:\s*([\d.,]+\s*[MG]B)/i) ||
    content.match(/([\d.,]+\s*GB)/i);
  const repackSize = sizeMatch ? sizeMatch[1] : '38.0 GB';

  const wpFeatured = post?._embedded?.['wp:featuredmedia']?.[0]?.source_url || '';
  const allImgs = [
    ...[wpFeatured].filter(Boolean),
    ...[...content.matchAll(/(?:data-lazy-src|data-src|src)="([^">]+\.(?:jpg|png|jpeg|webp))"/gi)].map(m => m[1])
  ].filter((u, idx, arr) =>
    u.startsWith('http') &&
    !u.startsWith('data:') &&
    !u.includes('emoji') &&
    !u.includes('dodi-repacks.site/wp-content/themes') &&
    arr.indexOf(u) === idx
  );
  const coverUrl = allImgs[0] || (await lookupSteamCover(cleanTitle)) || DEFAULT_CONSOLE_COVER;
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
  platform?: string;
  typeLabel?: string;
  newAdded: number;
  oldAdded: number;
  totalInDb: number;
  totalAvailable: number;
  archiveCompleted: boolean;
  oldestCursorUsed: string | null;
}

async function syncSiteNewPlusDailyBackfill(params: {
  supabase: any;
  siteKey: string;
  repackerName: string;
  platformLabel?: string;
  typeLabel?: string;
  slugSuffix: string;
  apiBase: string;
  extraQuery?: string;
  useEmbed: boolean;
  parser: (post: any) => Promise<any | null> | any | null;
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
    platformLabel = 'PC',
    typeLabel = 'Repacks PC',
    slugSuffix,
    apiBase,
    extraQuery = '',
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

  // 1. TODOS OS JOGOS NOVOS (varre páginas iniciais até encontrar algum jogo já indexado no catálogo)
  const coldStartCutoffMs = Date.now() - 14 * 24 * 60 * 60 * 1000;
  try {
    for (let page = 1; page <= 10; page++) {
      const url = `${apiBase}?per_page=25&page=${page}${extraQuery}${embedParam}`;
      const res = await fetchJsonSafe(url);
      if (!res.ok) break;
      if (page === 1) totalAvailable = Number(res.headers.get('x-wp-total') || 0);
      const posts = res.data;
      if (!Array.isArray(posts) || posts.length === 0) break;

      let hitExisting = false;
      for (const post of posts) {
        if (initialCountInDb === 0) {
          const postMs = new Date(toUtcIso(post)).getTime();
          if (!Number.isNaN(postMs) && postMs < coldStartCutoffMs) {
            hitExisting = true;
            break;
          }
        }
        const parsed = await parser(post);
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

      if (hitExisting || posts.length < 25) break;
    }
  } catch (err) {
    console.error(`[${siteKey}] Erro ao buscar lançamentos novos:`, err);
  }

  // 2. BACKFILL GRADUAL DOS ANTIGOS (10 jogos antigos por dia para esta plataforma/tipo até 31/12/2026)
  if (oldLimit > 0) {
    try {
      let currentCursor = oldestCursorIso ? toWpIsoNoMs(oldestCursorIso) : null;

      for (let page = 1; page <= 6 && oldAdded < oldLimit; page++) {
        const beforeQuery = currentCursor ? `&before=${encodeURIComponent(currentCursor)}` : '';
        const url = `${apiBase}?per_page=25${extraQuery}${beforeQuery}${embedParam}`;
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
          const parsed = await parser(post);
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
    platform: platformLabel,
    typeLabel,
    newAdded,
    oldAdded,
    totalInDb: initialCountInDb + newAdded + oldAdded,
    totalAvailable,
    archiveCompleted,
    oldestCursorUsed: oldestCursorIso
  };
}

function parseFitGirlSwitchPost(post: any) {
  const base = parseFitGirlPost(post);
  if (!base) return null;
  const cleanIdSlug = String(base.id || '').replace(/^fg-/, '');
  return {
    ...base,
    id: `fg-switch-${cleanIdSlug}`.slice(0, 52),
    platform: 'Nintendo Switch',
    categories: ['Nintendo Switch', 'Nintendo', 'Switch', 'FitGirl', 'Repacks', 'Lançamentos'],
    tags: ['Nintendo Switch', 'FitGirl Repack', 'Emulador Switch', 'Torrent'],
    version: `${String(base.version || 'Completa')} [Switch Emulated]`.slice(0, 80)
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
  forcePort?: boolean;
}) {
  const { id, title, slug, rawTitle, description, coverUrl, postUrl, extractedLinks, createdAt, forcePort } = params;
  const pubDate = new Date(createdAt);
  const lowRaw = rawTitle.toLowerCase();
  const lowDesc = description.toLowerCase();
  const isDublado = lowRaw.includes('pt.br') || lowRaw.includes('pt-br') || lowDesc.includes('português');
  const isPortNativo = forcePort !== undefined ? forcePort : (lowRaw.includes('port') || lowDesc.includes('port nativo'));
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
    categories: isPortNativo
      ? ['BrotherGame', 'Ports Nativos', 'Lançamentos']
      : ['BrotherGame', 'Lançamentos', 'Repacks'],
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
    tags: isPortNativo
      ? ['Brother Game', 'Port Nativo PC', 'Tradução PT-BR']
      : ['Brother Game', 'Repack PC', 'Tradução PT-BR'],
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
  modeType: 'ports' | 'repacks';
  existingIds: Set<string>;
  existingSlugs: Set<string>;
  oldestCursorIso: string | null;
  initialCountInDb: number;
  oldLimit: number;
}): Promise<SiteSyncStats> {
  const { supabase, modeType, existingIds, existingSlugs, oldestCursorIso, initialCountInDb, oldLimit } = params;
  const wantPort = modeType === 'ports';
  const rowsToInsert: any[] = [];
  let newAdded = 0;
  let oldAdded = 0;
  let totalAvailable = 0;
  let archiveCompleted = false;

  // 1. TODOS OS JOGOS NOVOS DO TIPO VIA RSS (blog-feed.xml)
  try {
    const bgRes = await fetch('https://www.brothergame.org/blog-feed.xml', {
      headers: { 'User-Agent': BOT_UA },
      signal: AbortSignal.timeout(10000)
    });
    if (bgRes.ok) {
      const bgXml = await bgRes.text();
      const bgItems = bgXml.match(/<item>([\s\S]*?)<\/item>/g) || [];
      for (const itemXml of bgItems) {
        const rawTitle = decodeHtml(itemXml.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '');
        if (!rawTitle || isNonGameBrotherPost(rawTitle)) continue;

        const link = decodeHtml(itemXml.match(/<link>([\s\S]*?)<\/link>/)?.[1] || 'https://www.brothergame.org');
        if (isNonGameBrotherPost(link)) continue;

        const description = decodeHtml(itemXml.match(/<description>([\s\S]*?)<\/description>/)?.[1] || '').replace(/<[^>]+>/g, ' ').trim();
        const isPortNativo =
          rawTitle.toLowerCase().includes('port') ||
          link.toLowerCase().includes('port') ||
          description.toLowerCase().includes('port nativo');
        if (isPortNativo !== wantPort) continue;

        const cleanTitle = cleanBrotherGameTitle(rawTitle);
        const slugBase = makeSlug(cleanTitle);
        const id = `bg-${slugBase.slice(0, 45)}`;
        if (existingIds.has(id)) continue;

        const pubDate = new Date(itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || Date.now());
        const coverUrl = itemXml.match(/<enclosure\s+[^>]*url="([^"]+)"/i)?.[1] || 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=800&q=80';
        const repackSize = isPortNativo ? '3.5 GB' : '18.0 GB';

        let extractedLinks: any[] = [];
        try {
          const postRes = await fetch(link, { headers: { 'User-Agent': BOT_UA }, signal: AbortSignal.timeout(8000) });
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
            createdAt: Number.isNaN(pubDate.getTime()) ? new Date().toISOString() : pubDate.toISOString(),
            forcePort: wantPort
          })
        );
        newAdded++;
      }
    }
  } catch (err) {
    console.error(`[brothergame_${modeType}] Erro ao buscar novos do RSS:`, err);
  }

  // 2. BACKFILL GRADUAL DOS ANTIGOS VIA SITEMAP FILTRADO POR TIPO (10 antigos/dia até 31/12/2026)
  if (oldLimit > 0) {
    try {
      const smRes = await fetch('https://www.brothergame.org/blog-posts-sitemap.xml', {
        headers: { 'User-Agent': BOT_UA },
        signal: AbortSignal.timeout(12000)
      });
      if (smRes.ok) {
        const smXml = await smRes.text();
        const entries = [...smXml.matchAll(/<url>([\s\S]*?)<\/url>/g)]
          .map(m => ({
            loc: m[1].match(/<loc>(.*?)<\/loc>/)?.[1] || '',
            lastmod: m[1].match(/<lastmod>(.*?)<\/lastmod>/)?.[1] || '',
            img: m[1].match(/<image:loc>(.*?)<\/image:loc>/)?.[1] || ''
          }))
          .filter(e => {
            if (!e.loc || !e.lastmod || isNonGameBrotherPost(e.loc)) return false;
            const looksPort = /port/i.test(e.loc);
            return wantPort ? looksPort : !looksPort;
          });

        totalAvailable = entries.length;
        entries.sort((a, b) => b.lastmod.localeCompare(a.lastmod) || a.loc.localeCompare(b.loc));

        const cursorDate = oldestCursorIso ? oldestCursorIso.slice(0, 10) : '9999-12-31';
        const candidates = entries.filter(e => e.lastmod <= cursorDate);

        if (candidates.length === 0) {
          archiveCompleted = true;
        } else {
          const batchSize = Math.min(8, oldLimit + 2);
          for (let offset = 0; offset < candidates.length && offset < 32 && oldAdded < oldLimit; offset += batchSize) {
            const batch = candidates.slice(offset, offset + batchSize);
            const parsedBatch = await Promise.all(
              batch.map(async entry => {
                try {
                  const pRes = await fetch(entry.loc, {
                    headers: { 'User-Agent': BOT_UA },
                    signal: AbortSignal.timeout(8000)
                  });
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

                  const isPortNativo = wantPort || ogTitle.toLowerCase().includes('port');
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
                  createdAt: item.createdAt,
                  forcePort: wantPort
                })
              );
              oldAdded++;
            }
          }
        }
      }
    } catch (err) {
      console.error(`[brothergame_${modeType}] Erro no backfill do sitemap:`, err);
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
    site: `brothergame_${modeType}`,
    repacker: 'Brother Game',
    platform: 'PC',
    typeLabel: wantPort ? 'Ports Nativos PC' : 'Repacks & Traduções',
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
        await new Promise(r => setTimeout(r, 120));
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
  typeHint?: 'repack' | 'portable' | 'gog';
  existingIds: Set<string>;
  existingSlugs: Set<string>;
}) {
  const { enUrl, createdAtIso, typeHint, existingIds, existingSlugs } = params;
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
  const fullTextBlock = html.match(/<div class="full-text[^"]*">([\s\S]*?)<\/div>/i)?.[1] || '';
  const cleanFullText = decodeHtml(fullTextBlock.replace(/<[^>]+>/g, ' '))
    .replace(/So,?\s*hurry up and download[^.]+TorrentIgruha\.?/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  const releaseStr = decodeHtml(html.match(/Release date:\s*([^<\n]+)/i)?.[1] || '');
  const yearMatch = releaseStr.match(/\b(19\d{2}|20\d{2})\b/);
  const releaseYear = Number(yearMatch?.[1] || new Date().getUTCFullYear());
  const genres = mapIgruhaGenresPtBr(decodeHtml(html.match(/Genre:\s*([^<\n]+)/i)?.[1] || 'Action, Adventure'));
  const developer = decodeHtml(html.match(/Developer:\s*([^<\n]+)/i)?.[1] || 'PC Game Studio').slice(0, 60);
  const publisher = decodeHtml(html.match(/Publisher:\s*([^<\n]+)/i)?.[1] || developer).slice(0, 60);

  const razmerRaw = decodeHtml(html.match(/<div class="razmerep">([\s\S]*?)<\/div>/i)?.[1] || '');
  const pageSizeMatch = razmerRaw.match(/Size:\s*([0-9.,]+\s*(?:GB|MB))/i);
  const sizeLabel = pageSizeMatch?.[1]?.toUpperCase() || magnetInfo.torrentSize;

  const inferredType: 'repack' | 'portable' | 'gog' =
    typeHint ||
    (/\/gog\/|\bgog\b/i.test(`${speedbarBlock} ${razmerRaw}`)
      ? 'gog'
      : /\/bez-ustanovki\/|\bportable\b/i.test(`${speedbarBlock} ${razmerRaw}`)
      ? 'portable'
      : 'repack');

  const typeLabelMap = {
    repack: 'Repack Igruha [PC]',
    portable: 'Portable [PC]',
    gog: 'GOG DRM-Free [PC]'
  };
  const typeCategoryMap = {
    repack: ['RepackIgruha', 'Repacks', 'Lançamentos'],
    portable: ['RepackIgruha', 'Portable', 'Lançamentos'],
    gog: ['RepackIgruha', 'GOG', 'Lançamentos']
  };
  const repackMode = razmerRaw.includes('|')
    ? `${typeLabelMap[inferredType]} • ${razmerRaw.split('|').slice(1).join(' ').trim()}`
    : typeLabelMap[inferredType];

  const sysOs = decodeHtml(html.match(/OS:\s*([^<\n]+)/i)?.[1] || 'Windows 10/11 (64-bit)');
  const sysCpu = decodeHtml(html.match(/Processor:\s*([^<\n]+)/i)?.[1] || 'Intel Core i5 / AMD Ryzen 5');
  const sysRam = decodeHtml(html.match(/Memory:\s*([^<\n]+)/i)?.[1] || '8 GB RAM');
  const sysGpu = decodeHtml(html.match(/Graphics:\s*([^<\n]+)/i)?.[1] || 'NVIDIA GTX 1060 / RX 580');

  const ssBlock = html.match(/<div class="item-screenstop">([\s\S]*?)(?:<div class="sect|<div id="dle-comments|$)/i)?.[1] || '';
  const highslideShots = ssBlock
    ? [...ssBlock.matchAll(/<a[^>]+href="(https:\/\/repack-igruha\.net\/uploads\/posts\/[^"]+)"[^>]*class="highslide"/gi)]
        .map(m => m[1].replace(/\|--.*$/, '').trim())
        .filter(u => u && !u.includes('/thumbs/'))
    : [];
  const shots = [...new Set(highslideShots)].slice(0, 6);
  const trailerYoutubeId =
    html.match(/<div class="youtube"[^>]+id="([A-Za-z0-9_-]{8,15})"/i)?.[1] || null;

  const uniqueSlug = ensureUniqueSlug(`${baseSlug}-igruha`, 'igruha', existingSlugs);
  existingIds.add(gameId);

  const description =
    (cleanFullText.length >= 40 ? cleanFullText.slice(0, 520) : '') ||
    metaDesc ||
    `${title} — versão ${typeLabelMap[inferredType]} para PC disponível via Repack-Igruha com link Magnet e arquivo .torrent direto.`;

  return {
    id: gameId,
    title: title.slice(0, 100),
    slug: uniqueSlug,
    cover_url: coverUrl,
    banner_url: shots[0] || coverUrl,
    short_description: description.slice(0, 180) + (description.length > 180 ? '...' : ''),
    description,
    genres,
    categories: typeCategoryMap[inferredType],
    release_year: releaseYear,
    release_date: releaseStr || String(releaseYear),
    developer,
    publisher,
    repacker: 'Repack-Igruha',
    version: repackMode.slice(0, 60),
    repack_size: sizeLabel,
    original_size: magnetInfo.torrentSize !== 'N/A' ? magnetInfo.torrentSize : sizeLabel,
    crack_status: inferredType === 'gog' ? 'DRM-Free (GOG)' : 'Crackeado / DRM-Free',
    crack_group: inferredType === 'gog' ? 'GOG' : 'Repack-Igruha',
    download_links: [
      {
        id: `dl-igruha-magnet-${postId}`,
        type: 'magnet',
        format: 'torrent',
        platform: 'PC',
        label: `Magnet Link Direto (${typeLabelMap[inferredType]})`,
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
        label: `Baixar Arquivo .torrent Direto (${typeLabelMap[inferredType]})`,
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
    trailer_youtube_id: trailerYoutubeId,
    rating: 0,
    total_votes: 0,
    tags: ['Repack-Igruha', inferredType.toUpperCase(), 'Torrent PC', 'Magnet', ...genres.slice(0, 2)],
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

async function syncRepackIgruhaTypeNewPlusBackfill(params: {
  supabase: any;
  typeKey: 'repack' | 'portable' | 'gog';
  existingIds: Set<string>;
  existingSlugs: Set<string>;
  initialCountInDb: number;
  oldLimit: number;
}): Promise<SiteSyncStats> {
  const { supabase, typeKey, existingIds, existingSlugs, initialCountInDb, oldLimit } = params;
  const pathMap = {
    repack: { baseUrl: 'https://repack-igruha.net/en/repack-ot-igruha/', label: 'Repacks Igruha', estTotal: 860 },
    portable: { baseUrl: 'https://repack-igruha.net/en/bez-ustanovki/', label: 'Portable (Sem Instalar)', estTotal: 4850 },
    gog: { baseUrl: 'https://repack-igruha.net/en/gog/', label: 'GOG DRM-Free', estTotal: 740 }
  };
  const cfg = pathMap[typeKey];
  const rowsToInsert: any[] = [];
  let newAdded = 0;
  let oldAdded = 0;
  let totalAvailable = cfg.estTotal;

  // 1. TODOS OS NOVOS DESTA SEÇÃO (Página 1 de novidades da categoria)
  try {
    const p1Res = await fetch(cfg.baseUrl, {
      headers: { 'User-Agent': BOT_UA, 'Accept-Language': 'en-US,en;q=0.9' },
      signal: AbortSignal.timeout(9000)
    });
    if (p1Res.ok) {
      const html = await p1Res.text();
      const { cards, totalPages } = parseIgruhaCatalogHtml(html);
      totalAvailable = Math.max(totalAvailable, totalPages * 24);
      const unseenTop: Array<{ postId: string; url: string }> = [];
      for (const card of cards) {
        if (existingIds.has(`igruha-${card.postId}`)) break;
        unseenTop.push(card);
      }
      // Apenas na primeira população não tratamos toda a página 1 como lançamento novo se já estamos limitando backfill inicial
      const effectiveTop = initialCountInDb > 0 ? unseenTop : unseenTop.slice(0, 6);
      for (let i = 0; i < effectiveTop.length; i += 4) {
        const batch = effectiveTop.slice(i, i + 4);
        const rows = await Promise.all(
          batch.map(card =>
            fetchAndHydrateIgruhaPostRow({
              enUrl: card.url,
              createdAtIso: new Date().toISOString(),
              typeHint: typeKey,
              existingIds,
              existingSlugs
            }).catch(() => null)
          )
        );
        for (const r of rows) {
          if (r) {
            rowsToInsert.push(r);
            newAdded++;
          }
        }
      }
    }
  } catch (err: any) {
    console.error(`[Repack-Igruha:${typeKey}] Erro novos:`, err?.message);
  }

  // 2. BACKFILL DIÁRIO DE ANTIGOS PARA ESTE TIPO (+oldLimit/dia até 31/12/2026)
  if (oldLimit > 0) {
    try {
      const startPage = Math.max(1, 1 + Math.floor(initialCountInDb / 24));
      let checkedDetails = 0;
      for (let offset = 0; offset < 5 && oldAdded < oldLimit && checkedDetails < 28; offset++) {
        const page = startPage + offset;
        const pageUrl = page === 1 ? cfg.baseUrl : `${cfg.baseUrl}page/${page}/`;
        const res = await fetch(pageUrl, {
          headers: { 'User-Agent': BOT_UA, 'Accept-Language': 'en-US,en;q=0.9' },
          signal: AbortSignal.timeout(9000)
        });
        if (!res.ok) continue;
        const html = await res.text();
        const { cards, totalPages } = parseIgruhaCatalogHtml(html);
        totalAvailable = Math.max(totalAvailable, totalPages * 24);
        if (cards.length === 0) break;

        const candidates = cards.filter(c => !existingIds.has(`igruha-${c.postId}`));
        for (let i = 0; i < candidates.length && oldAdded < oldLimit && checkedDetails < 28; i += 4) {
          const batch = candidates.slice(i, i + 4);
          checkedDetails += batch.length;
          const rows = await Promise.all(
            batch.map((card, idx) =>
              fetchAndHydrateIgruhaPostRow({
                enUrl: card.url,
                createdAtIso: new Date(Date.now() - (page * 24 + i + idx + 1) * 3600 * 1000).toISOString(),
                typeHint: typeKey,
                existingIds,
                existingSlugs
              }).catch(() => null)
            )
          );
          for (const r of rows) {
            if (!r || oldAdded >= oldLimit) continue;
            rowsToInsert.push(r);
            oldAdded++;
          }
        }
      }
    } catch (err: any) {
      console.error(`[Repack-Igruha:${typeKey}] Erro backfill:`, err?.message);
    }
  }

  let savedCount = 0;
  if (rowsToInsert.length > 0) {
    const { error } = await supabase.from('games').upsert(rowsToInsert, { onConflict: 'id' });
    if (!error) {
      savedCount = rowsToInsert.length;
    } else {
      for (const row of rowsToInsert) {
        const { error: rowErr } = await supabase.from('games').upsert(row, { onConflict: 'id' });
        if (!rowErr) savedCount++;
      }
    }
  }
  if (savedCount === 0) {
    newAdded = 0;
    oldAdded = 0;
  }

  const totalNow = initialCountInDb + newAdded + oldAdded;
  return {
    site: `igruha_${typeKey}`,
    repacker: 'Repack-Igruha',
    platform: 'PC',
    typeLabel: cfg.label,
    newAdded,
    oldAdded,
    totalInDb: totalNow,
    totalAvailable,
    archiveCompleted: totalNow >= totalAvailable,
    oldestCursorUsed: null
  };
}

async function hydrateRepackLabPostForCron(wpPost: any, existingSlugs: Set<string>) {
  const postId = Number(wpPost?.id || 0);
  const postUrl = String(wpPost?.link || '').trim();
  if (!postId || !postUrl) return null;

  const pageRes = await fetch(postUrl, {
    headers: { 'User-Agent': BOT_UA },
    signal: AbortSignal.timeout(10000)
  }).catch(() => null);
  const fullHtml = pageRes && pageRes.ok ? await pageRes.text() : '';
  const contentHtml = String(wpPost?.content?.rendered || fullHtml);

  const cats: number[] = Array.isArray(wpPost?.categories) ? wpPost.categories : [];
  if (cats.includes(88) || cats.includes(89)) return null;
  const isAdult =
    cats.includes(66) ||
    /\b(?:adult\s+release|nsfw|hentai|porn|18\+)\b/i.test(decodeHtml(wpPost?.title?.rendered || '') + ' ' + decodeHtml(wpPost?.excerpt?.rendered || ''));

  const rawTitle = decodeHtml(wpPost?.title?.rendered || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const title = rawTitle.replace(/\s+(?:PC\s+)?Free\s+Download$/i, '').trim();
  if (!title) return null;

  const storageField = contentHtml.match(/<strong>\s*Storage:\s*<\/strong>\s*([^<\n]+)/i)?.[1] || '';
  const sizeNum =
    storageField.match(/(\d+(?:[.,]\d+)?\s*(?:GB|MB))/i)?.[1] ||
    contentHtml.match(/(?:File\s*Size|Size|Storage)\s*:\s*[^<\d]{0,18}(\d+(?:[.,]\d+)?\s*(?:GB|MB))/i)?.[1];
  const sizeLabel = sizeNum ? sizeNum.replace(',', '.').replace(/\s+/g, ' ').trim().toUpperCase() : '4.0 GB';

  const btnsMatch = fullHtml.match(/<div\s+class="btns">([\s\S]*?)<\/div>/i)?.[1] || '';
  const seenUrls = new Set<string>();
  const downloadLinks: any[] = [];
  for (const m of btnsMatch.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const rawUrl = String(m[1] || '').trim();
    const rawLabel = decodeHtml(m[2] || '').replace(/<[^>]+>/g, ' ').trim();
    if (!/^https?:\/\//i.test(rawUrl)) continue;
    if (/discord\.gg|discord\.com|t\.me|x\.com|twitter\.com|reddit\.com/i.test(rawUrl)) continue;
    if (/apk\s*port|android|macos\s*port/i.test(rawLabel)) continue;
    if (seenUrls.has(rawUrl)) continue;
    seenUrls.add(rawUrl);

    const lower = rawUrl.toLowerCase();
    const hostName = lower.includes('datanodes.to')
      ? 'DataNodes'
      : lower.includes('filekeeper.net')
      ? 'FileKeeper'
      : lower.includes('gofile.io')
      ? 'GoFile'
      : lower.includes('pixeldrain.com')
      ? 'PixelDrain'
      : lower.includes('mega.nz')
      ? 'MEGA'
      : lower.includes('mediafire.com')
      ? 'MediaFire'
      : 'Download Direto';

    const isMirror = downloadLinks.length > 0 || /mirror/i.test(rawLabel);
    downloadLinks.push({
      id: `dl-repacklab-${postId}-${downloadLinks.length + 1}`,
      type: isMirror ? 'mirror' : 'direct',
      format: 'direct',
      platform: 'PC',
      label: isMirror ? `Mirror Direto: ${hostName} (RepackLab Pré-Instalado)` : `Download Direto: ${hostName} (RepackLab Pré-Instalado)`,
      url: rawUrl,
      size: sizeLabel,
      hostName
    });
  }
  if (downloadLinks.length === 0) return null;

  const genreRaw = decodeHtml(contentHtml.match(/<strong>\s*Genre:\s*<\/strong>\s*([^<\n]+)/i)?.[1] || 'Action, Adventure');
  const developer = decodeHtml(contentHtml.match(/<strong>\s*Developer:\s*<\/strong>\s*([^<\n]+)/i)?.[1] || 'RepackLab Release') || 'RepackLab Release';
  const publisher = decodeHtml(contentHtml.match(/<strong>\s*Publisher:\s*<\/strong>\s*([^<\n]+)/i)?.[1] || developer) || developer;
  const releaseYear = Number(contentHtml.match(/<strong>\s*Release Year:\s*<\/strong>\s*(\d{4})/i)?.[1] || String(wpPost.date || '').slice(0, 4)) || new Date().getFullYear();

  const os = decodeHtml(contentHtml.match(/<strong>\s*OS:\s*<\/strong>\s*([^<\n]+)/i)?.[1] || 'Windows 10/11 (64-bit)');
  const cpu = decodeHtml(contentHtml.match(/<strong>\s*CPU:\s*<\/strong>\s*([^<\n]+)/i)?.[1] || 'Intel Core i5 / AMD Ryzen 5');
  const ram = decodeHtml(contentHtml.match(/<strong>\s*RAM:\s*<\/strong>\s*([^<\n]+)/i)?.[1] || '8 GB RAM');
  const gpu = decodeHtml(contentHtml.match(/<strong>\s*GPU:\s*<\/strong>\s*([^<\n]+)/i)?.[1] || 'NVIDIA GTX 1060 / RX 580');

  const featuredCover = wpPost?._embedded?.['wp:featuredmedia']?.[0]?.source_url || '';
  const bodyShots = [...new Set(
    [...contentHtml.matchAll(/https:\/\/repacklab\.com\/wp-content\/uploads\/[^"'\s<>]+\.(?:jpg|jpeg|png|webp)/gi)]
      .map(m => m[0])
      .filter(u => !/REPACKLAB-BACKGROUND|favicon|banner|70-100/i.test(u))
  )].slice(0, 4);
  const coverUrl = featuredCover || bodyShots[0] || '';
  if (!coverUrl) return null;

  const genres = mapGenres(genreRaw);
  if (isAdult && !genres.includes('Adulto 18+')) genres.push('Adulto 18+');

  const categories = isAdult ? ['RepackLab', 'Adulto 18+'] : ['RepackLab', 'Lançamentos'];
  const tags = isAdult
    ? ['RepackLab', 'Adulto 18+', 'Pré-Instalado', ...genres.slice(0, 2)]
    : ['RepackLab', 'Pré-Instalado', 'PC Direto', ...genres.slice(0, 2)];

  const baseSlug = makeSlug(String(wpPost.slug || title).replace(/-free-download$/i, ''));
  const slug = ensureUniqueSlug(`${baseSlug || `repacklab-${postId}`}-repacklab`, 'repacklab', existingSlugs);
  const createdIso = toUtcIso(wpPost);

  return {
    id: `repacklab-${postId}`,
    title: title.slice(0, 100),
    slug,
    cover_url: coverUrl,
    banner_url: bodyShots[0] || coverUrl,
    short_description: `${title} (${isAdult ? 'Adulto +18' : 'PC Pré-Instalado'}) via RepackLab com links diretos verificados.`,
    description: `${title} — versão pré-instalada para PC disponível via RepackLab com links diretos verificados.`,
    genres,
    categories,
    release_year: releaseYear,
    release_date: String(wpPost.date || '').slice(0, 10) || String(releaseYear),
    developer,
    publisher,
    repacker: 'RepackLab',
    version: isAdult ? 'Pré-Instalado (+18)' : 'Pré-Instalado [PC]',
    repack_size: sizeLabel,
    original_size: sizeLabel,
    crack_status: 'DRM Free',
    crack_group: 'RepackLab',
    source_origin: 'RepackLab',
    has_pkg_format: false,
    has_pc_torrent: false,
    has_pt_br_audio: false,
    has_pt_br_subs: false,
    download_links: downloadLinks,
    system_requirements: {
      minimum: { os, processor: cpu, memory: ram, graphics: gpu, storage: `${sizeLabel} livres`, directx: 'Versão 11 / 12' },
      recommended: { os: 'Windows 10/11 (64-bit)', processor: cpu, memory: ram, graphics: gpu, storage: `${sizeLabel} em SSD`, directx: 'Versão 12' }
    },
    screenshots: bodyShots.length > 0 ? bodyShots : [coverUrl],
    tags,
    rating: 0,
    total_votes: 0,
    downloads_count: 0,
    views_count: 0,
    is_featured: false,
    is_trending: false,
    platform: 'PC',
    created_at: createdIso
  };
}

async function syncRepackLabTypeNewPlusDailyBackfill(opts: {
  supabase: any;
  modeType: 'normal' | 'adult';
  existingIds: Set<string>;
  existingSlugs: Set<string>;
  oldestCursorIso: string | null;
  initialCountInDb: number;
  oldLimit: number;
}): Promise<SiteSyncStats> {
  const { supabase, modeType, existingIds, existingSlugs, oldestCursorIso, initialCountInDb, oldLimit } = opts;
  const isAdultMode = modeType === 'adult';
  const catQuery = isAdultMode ? 'categories=66' : 'categories_exclude=66,88,89';
  const rowsToInsert: any[] = [];
  let newAdded = 0;
  let oldAdded = 0;
  let totalAvailable = isAdultMode ? 8358 : 13715;
  let archiveCompleted = false;

  // 1. TODOS OS LANÇAMENTOS NOVOS DESTE TIPO (página 1..5 até encontrar existente)
  try {
    for (let page = 1; page <= 5; page++) {
      const recentRes = await fetchJsonSafe(
        `https://repacklab.com/wp-json/wp/v2/posts?per_page=20&page=${page}&${catQuery}&_embed=1`
      );
      if (!recentRes.ok || !Array.isArray(recentRes.data) || recentRes.data.length === 0) break;
      if (page === 1) {
        const wpTotal = Number(recentRes.headers.get('x-wp-total') || 0);
        if (wpTotal > 0) totalAvailable = wpTotal;
      }

      let hitExisting = false;
      const toHydrate: any[] = [];
      for (const post of recentRes.data) {
        const gid = `repacklab-${post.id}`;
        if (existingIds.has(gid)) {
          hitExisting = true;
          continue;
        }
        toHydrate.push(post);
      }

      const cappedBatch = initialCountInDb > 0 ? toHydrate : toHydrate.slice(0, 10);
      for (let i = 0; i < cappedBatch.length; i += 4) {
        const chunk = cappedBatch.slice(i, i + 4);
        const hydrated = await Promise.all(
          chunk.map(p => hydrateRepackLabPostForCron(p, existingSlugs).catch(() => null))
        );
        for (const row of hydrated) {
          if (!row) continue;
          existingIds.add(row.id);
          rowsToInsert.push(row);
          newAdded++;
        }
      }

      if (hitExisting || initialCountInDb === 0 || recentRes.data.length < 20) break;
    }
  } catch {}

  // 2. BACKFILL DE ANTIGOS (+oldLimit/dia para este tipo usando cursor before=oldestCursorIso)
  if (oldLimit > 0) {
    try {
      let cursor = oldestCursorIso ? toWpIsoNoMs(oldestCursorIso) : null;
      for (let page = 1; page <= 4 && oldAdded < oldLimit; page++) {
        const url = cursor
          ? `https://repacklab.com/wp-json/wp/v2/posts?per_page=20&${catQuery}&before=${encodeURIComponent(cursor)}&_embed=1`
          : `https://repacklab.com/wp-json/wp/v2/posts?per_page=20&page=2&${catQuery}&_embed=1`;

        const oldRes = await fetchJsonSafe(url);
        if (!oldRes.ok || !Array.isArray(oldRes.data) || oldRes.data.length === 0) {
          if (oldRes.status === 400 || (Array.isArray(oldRes.data) && oldRes.data.length === 0)) archiveCompleted = true;
          break;
        }

        let oldestInBatch: string | null = null;
        const candidates: any[] = [];
        for (const post of oldRes.data) {
          const postIso = toUtcIso(post);
          if (!oldestInBatch || new Date(postIso).getTime() < new Date(oldestInBatch).getTime()) {
            oldestInBatch = postIso;
          }
          const gid = `repacklab-${post.id}`;
          if (existingIds.has(gid)) continue;
          candidates.push(post);
        }

        for (let i = 0; i < candidates.length && oldAdded < oldLimit; i += 4) {
          const needed = oldLimit - oldAdded;
          const chunk = candidates.slice(i, i + Math.min(4, needed + 1));
          const hydrated = await Promise.all(
            chunk.map(p => hydrateRepackLabPostForCron(p, existingSlugs).catch(() => null))
          );
          for (const row of hydrated) {
            if (!row || oldAdded >= oldLimit) continue;
            existingIds.add(row.id);
            rowsToInsert.push(row);
            oldAdded++;
          }
        }

        if (!oldestInBatch || oldestInBatch === cursor || oldRes.data.length < 20) break;
        cursor = toWpIsoNoMs(oldestInBatch);
      }
    } catch {}
  }

  let savedCount = 0;
  if (rowsToInsert.length > 0) {
    for (let i = 0; i < rowsToInsert.length; i += 20) {
      const batch = rowsToInsert.slice(i, i + 20);
      const { error } = await supabase.from('games').upsert(batch, { onConflict: 'id' });
      if (!error) savedCount += batch.length;
    }
  }
  if (savedCount === 0) {
    newAdded = 0;
    oldAdded = 0;
  }

  const totalNow = initialCountInDb + newAdded + oldAdded;
  return {
    site: `repacklab_${modeType}`,
    repacker: 'RepackLab',
    platform: 'PC',
    typeLabel: isAdultMode ? 'Adulto (+18)' : 'PC Pré-Instalado (Normal)',
    newAdded,
    oldAdded,
    totalInDb: totalNow,
    totalAvailable,
    archiveCompleted: archiveCompleted || totalNow >= totalAvailable,
    oldestCursorUsed: oldestCursorIso
  };
}

const BLOCKED_SCRAPER_HOSTS = ['thezukostore.com', 'thezukostore', 'zukostore'];
function isBlockedScraperSource(value: string): boolean {
  const lower = String(value || '').toLowerCase();
  return BLOCKED_SCRAPER_HOSTS.some((blocked) => lower.includes(blocked));
}

// ======================= 5 CONSOLE REPOSITORIES (+100/DAY + ALL NEW) =======================
const DEFAULT_CONSOLE_COVER = 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=800&q=80';
const CONSOLE_ADULT_RX = /\b(?:porn|hentai|nsfw|eroge|erotic|xxx|milf|bdsm|incest|ecchi|futa|fetish|waifu\s*sex|sex\s*(?:game|sim|simulator)|adult\s*release|18\+)\b/i;

function formatConsoleBytes(rawBytes: any): string {
  const bytes = Number(rawBytes);
  if (!Number.isFinite(bytes) || bytes <= 0) return 'N/A';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${Math.max(1, Math.round(bytes / (1024 * 1024)))} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function getPlatformFallbackCover(platform: string, fallbackUrl: string = DEFAULT_CONSOLE_COVER): string {
  const low = String(platform || '').toLowerCase();
  if (low.includes('vita')) return '/covers/psvita.svg';
  if (low.includes('psp')) return '/covers/psp.svg';
  if (low === 'wii' || low.includes('wiiware')) return '/covers/wii.svg';
  if (low.includes('dreamcast')) return '/covers/dreamcast.svg';
  return fallbackUrl;
}

function cleanConsoleGameTitle(raw: string): string {
  const baseName = String(raw || '').split(/[\\/]/).pop() || String(raw || '');
  return decodeHtml(baseName)
    .replace(/[®™©]/g, '')
    .replace(/\.(?:7z|zip|rar|chd|iso|rvz|cso|cdi|wad|cia|nsp|xci|nsz|bin|cue)$/i, '')
    .replace(/(?:usangvirtualconsole|europengvirtualconsole|japanngvirtualconsole|ngvirtualconsole|virtualconsole)$/i, '')
    .replace(/\s*\([^)]*(?:USA|Europe|Japan|World|Germany|France|Italy|Spain|Netherlands|Sweden|Denmark|Norway|Finland|Australia|Korea|Brazil|Asia|Rev\s*\d+|En(?:,[A-Za-z-]+)*|(?:CD|Disc|Disk)\s*\d+(?:\s*of\s*\d+)?|v\d+[^)]*|Proto|Beta|Demo|Promo|Sample|Unl|NTSC-U|NTSC-J|PAL|WiiWare|Virtual Console|DLC|Digital Download|Full Game|Rip|PSN|PS1|PS2 Classic|PS2|PS3|PSP|Vita|3DS|Switch|Selfboot|Echelon|Kalisto|Disney Classic Games|Mega Drive Mini|SGB Enhanced|Final Cut|Minis|PC Engine|TurboGrafx-16|NeoGeo Station|Split-Screen Co-Op|3\.61\+)[^)]*\)/gi, '')
    .replace(/\s*\[[^\]]+\]/g, '')
    .replace(/\s+(?:Switch|NSP|XCI|NSZ)\s+(?:Free\s+Download|NSP\s+Free\s+Download)$/i, '')
    .replace(/\s+Free\s+Download$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const KNOWN_CONSOLE_FRANCHISE_COVERS: Array<[RegExp, string]> = [
  [/god of war/i, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2322010/library_600x900.jpg'],
  [/last of us/i, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1888930/library_600x900.jpg'],
  [/uncharted/i, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1659420/library_600x900.jpg'],
  [/persona 4/i, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1113000/library_600x900.jpg'],
  [/persona 5/i, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1687950/library_600x900.jpg'],
  [/silent hill/i, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2124490/library_600x900.jpg'],
  [/resident evil/i, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2050650/library_600x900.jpg'],
  [/metal gear/i, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/287700/library_600x900.jpg'],
  [/final fantasy/i, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1462040/library_600x900.jpg'],
  [/tekken/i, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1778820/library_600x900.jpg'],
  [/devil may cry/i, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/601150/library_600x900.jpg'],
  [/dark souls/i, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/374320/library_600x900.jpg'],
  [/armored core/i, 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1888120/library_600x900.jpg']
];

const libretroTreeIndexCache = new Map<string, Promise<Array<{ name: string; baseNorm: string; tokens: string[]; regionScore: number }>>>();
const consoleCoverLookupCache = new Map<string, Promise<string>>();

function normalizeCoverMatchText(value: string): string {
  return decodeHtml(String(value || ''))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokenizeCoverTitle(value: string): string[] {
  const norm = normalizeCoverMatchText(value);
  return norm ? norm.split(/\s+/).filter(Boolean) : [];
}

function scoreCoverTitleMatch(query: string, candidateRaw: string): number {
  const qNorm = normalizeCoverMatchText(query);
  const cNoTags = String(candidateRaw || '').replace(/\.png$/i, '').replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ');
  const cNorm = normalizeCoverMatchText(cNoTags);
  if (!qNorm || !cNorm) return 0;
  if (qNorm === cNorm) return 1.0;

  const qTokens = qNorm.split(/\s+/).filter(Boolean);
  const cTokens = cNorm.split(/\s+/).filter(Boolean);
  if (qTokens.length === 0 || cTokens.length === 0) return 0;

  // Se houver números críticos (ex: 2, 3, 007, 2002), exigir presença para evitar trocar sequências
  const qNums = qTokens.filter(t => /^\d+$/.test(t));
  const cSet = new Set(cTokens);
  for (const num of qNums) {
    if (!cSet.has(num)) return 0;
  }

  let hits = 0;
  const qSet = new Set(qTokens);
  for (const t of qSet) {
    if (cSet.has(t)) hits++;
  }
  const dice = (2 * hits) / (qSet.size + cSet.size);
  const containment = hits / Math.min(qSet.size, cSet.size);
  if (cNorm.startsWith(qNorm) || qNorm.startsWith(cNorm)) {
    return Math.max(dice, hits >= Math.min(2, qSet.size) ? 0.85 : dice);
  }
  if (hits >= 2 && containment >= 0.75) {
    return Math.max(dice, 0.75);
  }
  return dice;
}

function getLibRetroRegionScore(fileName: string): number {
  if (/\((?:USA|World)\b/i.test(fileName)) return 10;
  if (/\(Europe\b/i.test(fileName)) return 8;
  if (/\((?:Australia|Brazil|Canada)\b/i.test(fileName)) return 7;
  if (/\((?:Germany|France|Spain|Italy)\b/i.test(fileName)) return 5;
  if (/\(Japan\b/i.test(fileName)) return 4;
  return 6;
}

function getLibRetroTreeIndex(libretroRepo: string): Promise<Array<{ name: string; baseNorm: string; tokens: string[]; regionScore: number }>> {
  const existing = libretroTreeIndexCache.get(libretroRepo);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const rootRes = await fetch(`https://api.github.com/repos/libretro-thumbnails/${libretroRepo}/git/trees/master`, {
        headers: { 'User-Agent': 'VortexGames-BoxArt/1.0', Accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(9000)
      });
      if (!rootRes.ok) return [];
      const rootJson: any = await rootRes.json();
      const boxartsNode = (rootJson?.tree || []).find((n: any) => n?.path === 'Named_Boxarts' && n?.sha);
      if (!boxartsNode?.sha) return [];

      const treeRes = await fetch(`https://api.github.com/repos/libretro-thumbnails/${libretroRepo}/git/trees/${boxartsNode.sha}`, {
        headers: { 'User-Agent': 'VortexGames-BoxArt/1.0', Accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(12000)
      });
      if (!treeRes.ok) return [];
      const treeJson: any = await treeRes.json();
      const entries = (treeJson?.tree || [])
        .filter((f: any) => typeof f?.path === 'string' && /\.png$/i.test(f.path) && !/\b(?:Demo|Sampler|Taikenban|Trial Edition)\b/i.test(f.path))
        .map((f: any) => {
          const base = f.path.replace(/\.png$/i, '').replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ');
          return {
            name: f.path,
            baseNorm: normalizeCoverMatchText(base),
            tokens: tokenizeCoverTitle(base),
            regionScore: getLibRetroRegionScore(f.path)
          };
        });
      return entries;
    } catch {
      return [];
    }
  })();

  libretroTreeIndexCache.set(libretroRepo, promise);
  return promise;
}

const libretroFolderIndexCache = new Map<string, Promise<Array<{ name: string; baseNorm: string; tokens: string[]; regionScore: number }>>>();

function getLibRetroFolderIndex(libretroRepo: string, folder: 'Named_Boxarts' | 'Named_Titles' | 'Named_Snaps'): Promise<Array<{ name: string; baseNorm: string; tokens: string[]; regionScore: number }>> {
  const key = `${libretroRepo}::${folder}`;
  const existing = libretroFolderIndexCache.get(key) || (folder === 'Named_Boxarts' ? libretroTreeIndexCache.get(libretroRepo) : undefined);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const rootRes = await fetch(`https://api.github.com/repos/libretro-thumbnails/${libretroRepo}/git/trees/master`, {
        headers: { 'User-Agent': 'VortexGames-BoxArt/1.0', Accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(9000)
      });
      if (!rootRes.ok) return [];
      const rootJson: any = await rootRes.json();
      const targetNode = (rootJson?.tree || []).find((n: any) => n?.path === folder && n?.sha);
      if (!targetNode?.sha) return [];

      const treeRes = await fetch(`https://api.github.com/repos/libretro-thumbnails/${libretroRepo}/git/trees/${targetNode.sha}`, {
        headers: { 'User-Agent': 'VortexGames-BoxArt/1.0', Accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(12000)
      });
      if (!treeRes.ok) return [];
      const treeJson: any = await treeRes.json();
      return (treeJson?.tree || [])
        .filter((f: any) => typeof f?.path === 'string' && /\.png$/i.test(f.path) && !/\b(?:Demo|Sampler|Taikenban|Trial Edition)\b/i.test(f.path))
        .map((f: any) => {
          const base = f.path.replace(/\.png$/i, '').replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ');
          return {
            name: f.path,
            baseNorm: normalizeCoverMatchText(base),
            tokens: tokenizeCoverTitle(base),
            regionScore: getLibRetroRegionScore(f.path)
          };
        });
    } catch {
      return [];
    }
  })();

  libretroFolderIndexCache.set(key, promise);
  if (folder === 'Named_Boxarts') libretroTreeIndexCache.set(libretroRepo, promise);
  return promise;
}

async function lookupLibRetroInRepoFolder(
  cleanTitle: string,
  libretroRepo: string,
  folder: 'Named_Boxarts' | 'Named_Titles' | 'Named_Snaps'
): Promise<string | null> {
  const entries = await getLibRetroFolderIndex(libretroRepo, folder);
  if (entries.length > 0) {
    let best: { name: string; score: number } | null = null;
    for (const item of entries) {
      const baseScore = scoreCoverTitleMatch(cleanTitle, item.name);
      if (baseScore < 0.72) continue;
      const totalScore = baseScore * 100 + item.regionScore;
      if (!best || totalScore > best.score) {
        best = { name: item.name, score: totalScore };
      }
    }
    if (best) {
      return `https://raw.githubusercontent.com/libretro-thumbnails/${libretroRepo}/master/${folder}/${encodeURIComponent(best.name)}`;
    }
  }
  return null;
}

async function lookupLibRetroFuzzyCover(cleanTitle: string, libretroRepo?: string, rawTitle?: string): Promise<string | null> {
  if (!libretroRepo || !cleanTitle) return null;

  const candidateRepos = [libretroRepo];
  const rawLow = String(rawTitle || '').toLowerCase();
  if (rawLow.includes('ps2 classic') && !candidateRepos.includes('Sony_-_PlayStation_2')) {
    candidateRepos.push('Sony_-_PlayStation_2');
  }
  if ((rawLow.includes('pc engine') || rawLow.includes('turbografx')) && !candidateRepos.includes('NEC_-_PC_Engine_-_TurboGrafx_16')) {
    candidateRepos.push('NEC_-_PC_Engine_-_TurboGrafx_16');
  }
  if ((rawLow.includes('neogeo') || rawLow.includes('virtualconsole') || rawLow.includes('ng')) && !candidateRepos.includes('SNK_-_Neo_Geo')) {
    candidateRepos.push('SNK_-_Neo_Geo');
  }

  for (const repo of candidateRepos) {
    for (const folder of ['Named_Boxarts', 'Named_Titles', 'Named_Snaps'] as const) {
      const found = await lookupLibRetroInRepoFolder(cleanTitle, repo, folder);
      if (found) return found;
    }
  }

  // Fallback HEAD direto caso API do GitHub sofra rate limit
  const safeName = cleanTitle.replace(/[&*/:`<>?\\|"]/g, '_');
  const directCandidates = [
    `https://raw.githubusercontent.com/libretro-thumbnails/${libretroRepo}/master/Named_Boxarts/${encodeURIComponent(`${safeName} (USA).png`)}`,
    `https://raw.githubusercontent.com/libretro-thumbnails/${libretroRepo}/master/Named_Boxarts/${encodeURIComponent(`${safeName} (Europe).png`)}`,
    `https://raw.githubusercontent.com/libretro-thumbnails/${libretroRepo}/master/Named_Boxarts/${encodeURIComponent(`${safeName} (World).png`)}`
  ];
  for (const url of directCandidates) {
    try {
      const r = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(2200) });
      if (r.ok) return url;
    } catch {}
  }
  return null;
}

function mapPlatformToLaunchBoxKeywords(platform: string): string[] {
  const low = (platform || '').toLowerCase();
  if (low.includes('gamecube')) return ['gamecube'];
  if (low.includes('dreamcast')) return ['dreamcast'];
  if (low.includes('wii')) return ['wii'];
  if (low.includes('3ds')) return ['3ds'];
  if (low.includes('switch')) return ['switch'];
  if (low.includes('vita')) return ['vita'];
  if (low.includes('psp')) return ['psp', 'playstation portable'];
  if (low.includes('ps3')) return ['playstation 3', 'ps3'];
  if (low.includes('ps2')) return ['playstation 2', 'ps2'];
  if (low.includes('ps1') || low.includes('psx')) return ['playstation'];
  return [];
}

let lastLaunchBoxCallMs = 0;
let launchBoxQueue: Promise<any> = Promise.resolve();
function scheduleLaunchBoxFetch<T>(fn: () => Promise<T>): Promise<T> {
  const run = launchBoxQueue.then(async () => {
    const wait = Math.max(0, 260 - (Date.now() - lastLaunchBoxCallMs));
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    lastLaunchBoxCallMs = Date.now();
    return fn();
  });
  launchBoxQueue = run.catch(() => undefined);
  return run;
}

async function lookupLaunchBoxCover(cleanTitle: string, platform: string): Promise<string | null> {
  if (!cleanTitle || cleanTitle.length < 2) return null;
  return scheduleLaunchBoxFetch(async () => {
    try {
      const query = cleanTitle.replace(/\s+-\s+/g, ' ').replace(/\s+(?:PS Vita Beta|PSP)$/i, '').slice(0, 70);
      const url = `https://gamesdb.launchbox-app.com/games/results/${encodeURIComponent(query)}`;
      const res = await fetch(url, { headers: { 'User-Agent': BOT_UA }, signal: AbortSignal.timeout(7000) });
      if (!res.ok) return null;
      const html = await res.text();
      const cards = html.split(/<a[^>]+href="\/games\/details\/[^"]+"[^>]*>/i).slice(1);
      const platKeywords = mapPlatformToLaunchBoxKeywords(platform);

      let best: { img: string; score: number } | null = null;
      for (const card of cards.slice(0, 18)) {
        const img = card.match(/https:\/\/images\.launchbox-app\.com\/[a-z0-9._/-]+\.(?:jpg|jpeg|png|webp)/i)?.[0];
        if (!img) continue;
        const cardTitle = decodeHtml(card.match(/<h4[^>]*>([\s\S]*?)<\/h4>/i)?.[1] || card.match(/alt="([^"]+)"/i)?.[1] || '');
        const cardPlat = decodeHtml(card.match(/class="[^"]*platform[^"]*"[^>]*>([\s\S]*?)<\/[^>]+>/i)?.[1] || card).toLowerCase();
        const sim = scoreCoverTitleMatch(query, cardTitle);
        if (sim < 0.65) continue;

        const platBonus = platKeywords.length === 0 || platKeywords.some(k => cardPlat.includes(k)) ? 12 : 0;
        const total = sim * 100 + platBonus;
        if (!best || total > best.score) {
          best = { img, score: total };
        }
      }
      return best ? best.img : null;
    } catch {
      return null;
    }
  });
}

let lastWikiCallMs = 0;
let wikiQueue: Promise<any> = Promise.resolve();
function scheduleWikiFetch<T>(fn: () => Promise<T>): Promise<T> {
  const run = wikiQueue.then(async () => {
    const wait = Math.max(0, 220 - (Date.now() - lastWikiCallMs));
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    lastWikiCallMs = Date.now();
    return fn();
  });
  wikiQueue = run.catch(() => undefined);
  return run;
}

async function lookupWikipediaCover(cleanTitle: string, platform: string): Promise<string | null> {
  if (!cleanTitle || cleanTitle.length < 3) return null;
  return scheduleWikiFetch(async () => {
    try {
      const baseQuery = cleanTitle.replace(/\s+-\s+/g, ' ').replace(/\s+(?:PS Vita Beta|PSP)$/i, '').slice(0, 70);
      const wikiUa = 'VortexGamesBoxArt/1.0 (https://vortexgames.app; contact@vortexgames.app)';
      const searchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(baseQuery)}&limit=4&format=json`;
      const res = await fetch(searchUrl, { headers: { 'User-Agent': wikiUa }, signal: AbortSignal.timeout(5000) });
      if (!res.ok) return null;
      const data: any = await res.json();
      const titles: string[] = Array.isArray(data?.[1]) ? data[1] : [];

      for (const pageTitle of titles.slice(0, 2)) {
        const cleanPageTitle = pageTitle.replace(/\s*\((?:video game|\d{4} video game|game)\)/i, '').trim();
        if (scoreCoverTitleMatch(baseQuery, cleanPageTitle) < 0.55) continue;

        const sumRes = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(pageTitle)}`, {
          headers: { 'User-Agent': wikiUa },
          signal: AbortSignal.timeout(4500)
        });
        if (!sumRes.ok) continue;
        const sum: any = await sumRes.json();
        const thumb = sum?.thumbnail?.source || sum?.originalimage?.source || '';
        if (!thumb || /\.svg$/i.test(thumb)) continue;
        const contextText = `${sum?.description || ''} ${sum?.extract || ''}`.toLowerCase();
        const looksLikeGame = /(video game|playstation|nintendo|gamecube|dreamcast|wii|xbox|arcade|console|released in)/i.test(contextText)
          || (platform && contextText.includes(platform.toLowerCase()));
        if (looksLikeGame) return thumb;
      }
      return null;
    } catch {
      return null;
    }
  });
}

async function lookupSteamCover(cleanTitle: string): Promise<string | null> {
  if (!cleanTitle || cleanTitle.length < 3) return null;
  try {
    const query = cleanTitle.replace(/\s+-\s+/g, ' ').slice(0, 70);
    const res = await fetch(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(query)}&l=english&cc=US`, {
      headers: { 'User-Agent': BOT_UA },
      signal: AbortSignal.timeout(4500)
    });
    if (!res.ok) return null;
    const json: any = await res.json();
    const items = Array.isArray(json?.items) ? json.items : [];
    for (const item of items.slice(0, 3)) {
      if (!item?.id || !item?.name) continue;
      if (scoreCoverTitleMatch(cleanTitle, item.name) < 0.72) continue;
      const cover = `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${item.id}/library_600x900.jpg`;
      const head = await fetch(cover, { method: 'HEAD', signal: AbortSignal.timeout(2500) }).catch(() => null);
      if (head?.ok) return cover;
    }
    return null;
  } catch {
    return null;
  }
}

async function resolveConsoleBoxArt(
  title: string,
  platform: string,
  libretroRepo?: string,
  fallbackUrl?: string
): Promise<string> {
  const effectiveFallback = fallbackUrl || getPlatformFallbackCover(platform, DEFAULT_CONSOLE_COVER);
  const clean = cleanConsoleGameTitle(title);
  if (!clean) return effectiveFallback;

  const cacheKey = `${libretroRepo || platform}::${clean.toLowerCase()}`;
  const cached = consoleCoverLookupCache.get(cacheKey);
  if (cached) return cached;

  const resolver = (async () => {
    const lrCover = await lookupLibRetroFuzzyCover(clean, libretroRepo, title);
    if (lrCover) return lrCover;

    const lbCover = await lookupLaunchBoxCover(clean, platform);
    if (lbCover) return lbCover;

    const steamCover = await lookupSteamCover(clean);
    if (steamCover) return steamCover;

    const wikiCover = await lookupWikipediaCover(clean, platform);
    if (wikiCover) return wikiCover;

    for (const [rx, url] of KNOWN_CONSOLE_FRANCHISE_COVERS) {
      if (rx.test(clean)) return url;
    }
    return effectiveFallback;
  })();

  consoleCoverLookupCache.set(cacheKey, resolver);
  return resolver;
}

function buildConsoleRequirements(platform: string, sizeLabel: string, firmware: string) {
  return {
    minimum: {
      os: `Console ${platform} Desbloqueado ou Emulador (Windows / Linux / Android)`,
      processor: `Compatível com ${platform}`,
      memory: '4 GB RAM',
      graphics: 'OpenGL / Vulkan',
      storage: `${sizeLabel} livres`,
      directx: firmware
    },
    recommended: {
      os: `Hardware Original (${firmware}) ou Emulador Atualizado`,
      processor: 'Quad-Core 2.5 GHz+',
      memory: '8 GB RAM',
      graphics: 'GPU compatível com Vulkan 1.2+',
      storage: `${sizeLabel} livres`,
      directx: firmware
    }
  };
}

// 1) NoPayStation (PS3, PS Vita, PSP, PS1 — PKG + RAP/zRIF direto da CDN Sony)
async function syncNoPayStationConsole(opts: {
  supabase: any;
  existingIds: Set<string>;
  existingSlugs: Set<string>;
  initialCountInDb: number;
  oldLimit: number;
}): Promise<SiteSyncStats> {
  const { supabase, existingIds, existingSlugs, initialCountInDb, oldLimit } = opts;
  const rowsToInsert: any[] = [];
  let newAdded = 0;
  let oldAdded = 0;
  let totalAvailable = 0;

  const feeds = [
    { key: 'ps3', platform: 'PS3', url: 'https://nopaystation.com/tsv/PS3_GAMES.tsv', libretro: 'Sony_-_PlayStation_3', firmware: 'CFW / HEN / RPCS3 (.PKG + .RAP)' },
    { key: 'psvita', platform: 'PS Vita', url: 'https://nopaystation.com/tsv/PSV_GAMES.tsv', libretro: 'Sony_-_PlayStation_Vita', firmware: 'HENkaku / NoNpDrm / Vita3K (.PKG)' },
    { key: 'psp', platform: 'PSP', url: 'https://nopaystation.com/tsv/PSP_GAMES.tsv', libretro: 'Sony_-_PlayStation_Portable', firmware: 'PRO-C / ARK-4 / PPSSPP (.PKG)' },
    { key: 'ps1', platform: 'PS1', url: 'https://nopaystation.com/tsv/PSX_GAMES.tsv', libretro: 'Sony_-_PlayStation', firmware: 'PS3/PSP/Vita Adrenaline / DuckStation (.PKG)' }
  ];

  const recentCutoffMs = Date.now() - 21 * 24 * 60 * 60 * 1000;
  const poolByFeed: Array<{ feed: typeof feeds[number]; entries: any[] }> = [];

  try {
    const tsvResults = await Promise.all(
      feeds.map(async (feed) => {
        try {
          const res = await fetch(feed.url, { headers: { 'User-Agent': BOT_UA }, signal: AbortSignal.timeout(12000) });
          if (!res.ok) return { feed, entries: [] };
          const text = await res.text();
          const lines = text.split(/\r?\n/).filter(Boolean);
          if (lines.length < 2) return { feed, entries: [] };

          const headers = lines[0].split('\t').map(h => h.trim().toLowerCase());
          const idxTitleId = headers.findIndex(h => h === 'title id');
          const idxRegion = headers.findIndex(h => h === 'region');
          const idxName = headers.findIndex(h => h === 'name');
          const idxPkg = headers.findIndex(h => h === 'pkg direct link');
          const idxRap = headers.findIndex(h => h === 'rap' || h === 'zrif');
          const idxRapUrl = headers.findIndex(h => h === 'download .rap file');
          const idxContentId = headers.findIndex(h => h === 'content id');
          const idxDate = headers.findIndex(h => h === 'last modification date');
          const idxSize = headers.findIndex(h => h === 'file size');

          const regionPriority: Record<string, number> = { US: 1, EU: 2, WORLD: 3, ASIA: 4, JP: 5 };
          const parsed: any[] = [];
          for (let i = 1; i < lines.length; i++) {
            const cols = lines[i].split('\t');
            const titleId = (cols[idxTitleId] || '').trim();
            const rawName = (cols[idxName] || '').trim();
            const pkgUrl = (cols[idxPkg] || '').trim();
            if (!titleId || !rawName || !/^https?:\/\//i.test(pkgUrl)) continue;
            const sizeBytes = Number(cols[idxSize] || 0);
            if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) continue;

            const region = (cols[idxRegion] || 'US').trim().toUpperCase();
            const id = `nps-${feed.key}-${makeSlug(titleId).slice(0, 24)}`;
            const modDateStr = (cols[idxDate] || '').trim();
            const modMs = modDateStr ? Date.parse(modDateStr.replace(' ', 'T') + 'Z') : 0;

            parsed.push({
              id,
              feed,
              titleId,
              region,
              regionRank: regionPriority[region] || 9,
              rawName,
              pkgUrl,
              rapValue: idxRap >= 0 ? (cols[idxRap] || '').trim() : '',
              rapUrl: idxRapUrl >= 0 ? (cols[idxRapUrl] || '').trim() : '',
              contentId: idxContentId >= 0 ? (cols[idxContentId] || '').trim() : '',
              sizeLabel: formatConsoleBytes(sizeBytes),
              modMs: Number.isNaN(modMs) ? 0 : modMs,
              createdAtIso: !Number.isNaN(modMs) && modMs > 0 ? new Date(modMs).toISOString() : new Date('2018-01-01T12:00:00Z').toISOString()
            });
          }

          parsed.sort((a, b) => (a.regionRank - b.regionRank) || (b.modMs - a.modMs));
          return { feed, entries: parsed };
        } catch {
          return { feed, entries: [] };
        }
      })
    );

    for (const item of tsvResults) {
      totalAvailable += item.entries.length;
      poolByFeed.push(item);
    }

    const picked: Array<{ item: any; isNew: boolean }> = [];
    // 1) Novos recentes (últimos 21 dias)
    if (initialCountInDb > 0) {
      for (const { entries } of poolByFeed) {
        for (const item of entries) {
          if (item.modMs >= recentCutoffMs && !existingIds.has(item.id)) {
            existingIds.add(item.id);
            picked.push({ item, isNew: true });
          }
        }
      }
    }

    // 2) Gradual backfill (oldLimit/dia dividido igualmente pelos 4 consoles Sony, preenchendo sobras)
    if (oldLimit > 0) {
      const cursors = poolByFeed.map(() => 0);
      while (picked.filter(p => !p.isNew).length < oldLimit) {
        let progressed = false;
        for (let fIdx = 0; fIdx < poolByFeed.length && picked.filter(p => !p.isNew).length < oldLimit; fIdx++) {
          const entries = poolByFeed[fIdx].entries;
          while (cursors[fIdx] < entries.length) {
            const candidate = entries[cursors[fIdx]++];
            if (existingIds.has(candidate.id)) continue;
            existingIds.add(candidate.id);
            picked.push({ item: candidate, isNew: false });
            progressed = true;
            break;
          }
        }
        if (!progressed) break;
      }
    }

    // Hydrate box-art covers in parallel batches
    const batchSize = 20;
    for (let i = 0; i < picked.length; i += batchSize) {
      const slice = picked.slice(i, i + batchSize);
      const built = await Promise.all(
        slice.map(async ({ item, isNew }) => {
          const cleanTitle = cleanConsoleGameTitle(item.rawName);
          if (!cleanTitle) return null;
          const coverUrl = await resolveConsoleBoxArt(cleanTitle, item.feed.platform, item.feed.libretro);
          const slugBase = makeSlug(`${cleanTitle}-${item.feed.key}-${item.titleId}`);
          const slug = ensureUniqueSlug(slugBase, 'nps', existingSlugs);
          const releaseYear = Number(item.createdAtIso.slice(0, 4)) || 2014;

          const downloadLinks: any[] = [
            {
              id: `dl-${item.id}-pkg`,
              type: 'pkg',
              format: 'pkg',
              platform: item.feed.platform,
              label: `PKG Oficial Sony CDN (${item.feed.platform} • ${item.region})`,
              url: item.pkgUrl,
              size: item.sizeLabel,
              hostName: 'Sony PlayStation CDN (NoPayStation)',
              titleId: item.titleId,
              firmware: item.feed.firmware
            }
          ];
          if (/^https?:\/\//i.test(item.rapUrl)) {
            downloadLinks.push({
              id: `dl-${item.id}-rap`,
              type: 'direct',
              format: 'direct',
              platform: item.feed.platform,
              label: 'Arquivo de Licença (.RAP)',
              url: item.rapUrl,
              size: '16 Bytes',
              hostName: 'NoPayStation License (.RAP)',
              titleId: item.titleId,
              firmware: item.feed.firmware
            });
          }

          const hasZrif = item.rapValue && item.rapValue !== 'MISSING' && item.rapValue !== 'NOT REQUIRED' && !/^https?:/i.test(item.rapValue);
          const licenseHint = hasZrif
            ? ` Chave zRIF/RAP incluída nos metadados (${item.contentId || item.titleId}).`
            : ` Licença ${item.contentId || item.titleId} (instalação via CFW/HEN/PKGi).`;

          return {
            isNew,
            row: {
              id: item.id,
              title: cleanTitle.slice(0, 100),
              slug,
              cover_url: coverUrl,
              banner_url: coverUrl,
              short_description: `${cleanTitle} para ${item.feed.platform} (${item.region}) em formato .PKG direto da CDN PlayStation via NoPayStation.`,
              description: `${cleanTitle} [${item.titleId}] — pacote oficial ${item.feed.platform} (${item.region}) indexado pelo NoPayStation com link direto dos servidores PlayStation sem anúncios.${licenseHint}`,
              genres: mapGenres(cleanTitle),
              categories: ['Consoles', item.feed.platform, 'NoPayStation', 'PlayStation'],
              release_year: releaseYear,
              release_date: item.createdAtIso.slice(0, 10),
              developer: 'PlayStation Store Archive',
              publisher: 'NoPayStation',
              repacker: 'NoPayStation',
              version: `${item.feed.platform} • ${item.region} [${item.titleId}]`,
              repack_size: item.sizeLabel,
              original_size: item.sizeLabel,
              crack_status: 'DRM Free',
              crack_group: 'Sony CDN / NoPayStation',
              title_id: item.titleId,
              firmware: item.feed.firmware,
              source_origin: 'NoPayStation',
              has_pkg_format: true,
              has_pc_torrent: false,
              has_pt_br_audio: false,
              has_pt_br_subs: false,
              download_links: downloadLinks,
              system_requirements: buildConsoleRequirements(item.feed.platform, item.sizeLabel, item.feed.firmware),
              screenshots: [coverUrl],
              tags: ['NoPayStation', item.feed.platform, 'PKG Oficial', item.region],
              rating: 0,
              total_votes: 0,
              downloads_count: 0,
              views_count: 0,
              is_featured: false,
              is_trending: false,
              platform: item.feed.platform,
              created_at: item.createdAtIso
            }
          };
        })
      );

      for (const b of built) {
        if (!b) continue;
        rowsToInsert.push(b.row);
        if (b.isNew) newAdded++;
        else oldAdded++;
      }
    }
  } catch (err: any) {
    console.error('[NoPayStation] Erro:', err?.message);
  }

  if (rowsToInsert.length > 0) {
    for (let i = 0; i < rowsToInsert.length; i += 25) {
      const batch = rowsToInsert.slice(i, i + 25);
      const { error } = await supabase.from('games').upsert(batch, { onConflict: 'id' });
      if (error) {
        for (const r of batch) await supabase.from('games').upsert(r, { onConflict: 'id' });
      }
    }
  }

  const totalNow = initialCountInDb + newAdded + oldAdded;
  return {
    site: 'nopaystation',
    repacker: 'NoPayStation',
    platform: 'PS3 / Vita / PSP / PS1',
    typeLabel: 'PSN PKG Direto',
    newAdded,
    oldAdded,
    totalInDb: totalNow,
    totalAvailable,
    archiveCompleted: totalAvailable > 0 && totalNow >= totalAvailable,
    oldestCursorUsed: null
  };
}

// 2) hShop (Nintendo 3DS .CIA — sem anúncios)
async function syncHShop3ds(opts: {
  supabase: any;
  existingIds: Set<string>;
  existingSlugs: Set<string>;
  initialCountInDb: number;
  oldLimit: number;
}): Promise<SiteSyncStats> {
  const { supabase, existingIds, existingSlugs, initialCountInDb, oldLimit } = opts;
  const rowsToInsert: any[] = [];
  let newAdded = 0;
  let oldAdded = 0;
  let totalAvailable = 3800;

  const regionPaths = [
    { path: '/c/games/s/north-america', region: 'USA' },
    { path: '/c/games/s/europe', region: 'EUR' },
    { path: '/c/games/s/world', region: 'WORLD' },
    { path: '/c/games/s/japan', region: 'JPN' }
  ];

  const parseHShopList = (html: string, region: string) => {
    const out: any[] = [];
    const seenLocal = new Set<string>();
    const countMatch = html.match(/showing\s+\d+\s*-\s*\d+\s+of\s+(\d+)/i);
    const regionTotal = countMatch ? Number(countMatch[1]) : 0;

    const blocks = html.split(/<a\s+href="\/t\//i).slice(1);
    for (const blk of blocks) {
      const hshopId = blk.match(/^(\d+)"/)?.[1];
      if (!hshopId || seenLocal.has(hshopId)) continue;
      seenLocal.add(hshopId);

      const rawTitle = decodeHtml(blk.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i)?.[1] || '');
      if (!rawTitle) continue;
      const text = blk.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      const titleId = text.match(/([0-9A-Fa-f]{16})\s+Title ID/i)?.[1] || '';
      const sizeLabel = text.match(/([\d.,]+\s*(?:GiB|MiB|KiB|GB|MB))\s+[\d.]+\s*⊡?\s*Size/i)?.[1]?.replace('GiB', 'GB').replace('MiB', 'MB') || '512 MB';
      const productCode = text.match(/([A-Z0-9-]{6,20})\s+Product Code/i)?.[1] || '';
      out.push({ hshopId, rawTitle, titleId, sizeLabel, productCode, region });
    }
    return { items: out, regionTotal };
  };

  try {
    let regTotalSum = 0;
    const collected: Array<{ item: any; isNew: boolean }> = [];

    // Página 0 (offset=0) de USA captura novidades / populares; caminha offset conforme total no DB
    const startGlobalOffset = Math.max(0, Math.floor(initialCountInDb / 100) * 100);
    for (const reg of regionPaths) {
      if (collected.filter(c => !c.isNew).length >= oldLimit) break;
      for (let pageStep = 0; pageStep < 5 && collected.filter(c => !c.isNew).length < oldLimit; pageStep++) {
        const offset = (startGlobalOffset + pageStep * 100) % 1200;
        const url = `https://hshop.erista.me${reg.path}?count=100&offset=${offset}`;
        const res = await fetch(url, { headers: { 'User-Agent': BOT_UA }, signal: AbortSignal.timeout(10000) });
        if (!res.ok) break;
        const html = await res.text();
        const { items, regionTotal } = parseHShopList(html, reg.region);
        if (pageStep === 0 && regionTotal > 0) regTotalSum += regionTotal;
        if (items.length === 0) break;

        for (const item of items) {
          if (collected.filter(c => !c.isNew).length >= oldLimit) break;
          const id = `hshop-3ds-${item.hshopId}`;
          if (existingIds.has(id)) continue;
          existingIds.add(id);
          collected.push({ item, isNew: false });
        }
        if (items.length < 50) break;
      }
    }

    if (regTotalSum > 0) totalAvailable = regTotalSum;

    const batchSize = 20;
    for (let i = 0; i < collected.length; i += batchSize) {
      const slice = collected.slice(i, i + batchSize);
      const built = await Promise.all(
        slice.map(async ({ item }) => {
          const cleanTitle = cleanConsoleGameTitle(item.rawTitle);
          if (!cleanTitle) return null;
          const id = `hshop-3ds-${item.hshopId}`;
          const iconUrl = `https://hshop.erista.me/api/title/${item.hshopId}/icon`;
          const coverUrl = await resolveConsoleBoxArt(cleanTitle, 'Nintendo 3DS', 'Nintendo_-_Nintendo_3DS', iconUrl);
          const slug = ensureUniqueSlug(makeSlug(`${cleanTitle}-3ds-${item.hshopId}`), '3ds', existingSlugs);
          const isAdult = CONSOLE_ADULT_RX.test(cleanTitle);

          return {
            id,
            title: cleanTitle.slice(0, 100),
            slug,
            cover_url: coverUrl,
            banner_url: coverUrl,
            short_description: `${cleanTitle} para Nintendo 3DS (${item.region}) em formato .CIA verificado pela hShop, livre de anúncios.`,
            description: `${cleanTitle} [${item.productCode || item.titleId || item.hshopId}] — arquivo .CIA preservado pela hShop (Erista) para instalação direta em Nintendo 3DS via FBI / app 3hs ou emuladores Citra / Azahar.`,
            genres: [...mapGenres(cleanTitle), ...(isAdult ? ['Adulto 18+'] : [])],
            categories: ['Consoles', 'Nintendo 3DS', 'hShop', 'Nintendo', ...(isAdult ? ['Adulto 18+'] : [])],
            release_year: 2016,
            release_date: 'Nintendo 3DS',
            developer: 'Nintendo 3DS Library',
            publisher: 'hShop (Erista)',
            repacker: 'hShop (3DS)',
            version: `Nintendo 3DS • ${item.region}${item.productCode ? ` [${item.productCode}]` : ''}`,
            repack_size: item.sizeLabel,
            original_size: item.sizeLabel,
            crack_status: 'DRM Free',
            crack_group: 'hShop Preservation (.CIA)',
            title_id: item.titleId || item.productCode || undefined,
            firmware: 'Luma3DS (FBI / 3hs) / Citra / Azahar',
            source_origin: 'hShop',
            has_pkg_format: false,
            has_pc_torrent: false,
            has_pt_br_audio: false,
            has_pt_br_subs: false,
            download_links: [
              {
                id: `dl-${id}-cia`,
                type: 'direct',
                format: 'cia',
                platform: 'Nintendo 3DS',
                label: `Página Oficial hShop (.CIA / QR Code FBI • ${item.region})`,
                url: `https://hshop.erista.me/t/${item.hshopId}`,
                size: item.sizeLabel,
                hostName: 'hShop (Sem Anúncios)',
                titleId: item.titleId || item.productCode,
                firmware: 'Luma3DS / 3hs / Citra'
              }
            ],
            system_requirements: buildConsoleRequirements('Nintendo 3DS', item.sizeLabel, 'Luma3DS / Citra / Azahar (.CIA)'),
            screenshots: [coverUrl],
            tags: ['hShop', 'Nintendo 3DS', 'CIA', item.region, ...(isAdult ? ['Adulto 18+'] : [])],
            rating: 0,
            total_votes: 0,
            downloads_count: 0,
            views_count: 0,
            is_featured: false,
            is_trending: false,
            platform: 'Nintendo 3DS',
            created_at: new Date().toISOString()
          };
        })
      );
      for (const row of built) {
        if (!row) continue;
        rowsToInsert.push(row);
        oldAdded++;
      }
    }
  } catch (err: any) {
    console.error('[hShop] Erro:', err?.message);
  }

  if (rowsToInsert.length > 0) {
    for (let i = 0; i < rowsToInsert.length; i += 25) {
      const batch = rowsToInsert.slice(i, i + 25);
      const { error } = await supabase.from('games').upsert(batch, { onConflict: 'id' });
      if (error) {
        for (const r of batch) await supabase.from('games').upsert(r, { onConflict: 'id' });
      }
    }
  }

  const totalNow = initialCountInDb + newAdded + oldAdded;
  return {
    site: 'hshop_3ds',
    repacker: 'hShop (3DS)',
    platform: 'Nintendo 3DS',
    typeLabel: '3DS .CIA Sem Anúncios',
    newAdded,
    oldAdded,
    totalInDb: totalNow,
    totalAvailable,
    archiveCompleted: totalNow >= totalAvailable,
    oldestCursorUsed: null
  };
}

// 3) Internet Archive (Coleções Abertas PS1, PS2, GameCube, Dreamcast, Wii — 206 OK sem login)
async function syncInternetArchiveConsoles(opts: {
  supabase: any;
  existingIds: Set<string>;
  existingSlugs: Set<string>;
  initialCountInDb: number;
  oldLimit: number;
}): Promise<SiteSyncStats> {
  const { supabase, existingIds, existingSlugs, initialCountInDb, oldLimit } = opts;
  const rowsToInsert: any[] = [];
  let newAdded = 0;
  let oldAdded = 0;
  let totalAvailable = 0;

  const collections = [
    { key: 'snes', identifier: 'ef_nintendo_snes_no-intro_2024-04-20', platform: 'SNES', format: 'rom', libretro: 'Nintendo_-_Super_Nintendo_Entertainment_System', firmware: 'EmulatorJS (Online) / Snes9x / RetroArch', year: 1993, isNoIntroRom: true },
    { key: 'megadrive', identifier: 'ef_mega_genesis_no-intro_2024-04-21', platform: 'Mega Drive', format: 'rom', libretro: 'Sega_-_Mega_Drive_-_Genesis', firmware: 'EmulatorJS (Online) / Genesis Plus GX', year: 1992, isNoIntroRom: true },
    { key: 'gba', identifier: 'ef_gba_no-intro_2024-02-21', platform: 'GBA', format: 'rom', libretro: 'Nintendo_-_Game_Boy_Advance', firmware: 'EmulatorJS (Online) / mGBA', year: 2002, isNoIntroRom: true },
    { key: 'n64', identifier: 'ef_nintendo_64_no-intro_2024-02-10', platform: 'N64', format: 'rom', libretro: 'Nintendo_-_Nintendo_64', firmware: 'EmulatorJS (Online) / Mupen64Plus', year: 1998, isNoIntroRom: true },
    { key: 'nes', identifier: 'ef_nintendo_entertainment_-system_-no-intro_2024-04-23', platform: 'NES', format: 'rom', libretro: 'Nintendo_-_Nintendo_Entertainment_System', firmware: 'EmulatorJS (Online) / FCEUX', year: 1989, isNoIntroRom: true },
    { key: 'gb', identifier: 'ef_Nintendo_Gameboy_No-Intro_2024-04-23', platform: 'GB', format: 'rom', libretro: 'Nintendo_-_Game_Boy', firmware: 'EmulatorJS (Online) / Gambatte', year: 1991, isNoIntroRom: true },
    { key: 'sms', identifier: 'ef_sms_No-Intro_2024-03-08', platform: 'Master System', format: 'rom', libretro: 'Sega_-_Master_System_-_Mark_III', firmware: 'EmulatorJS (Online) / Genesis Plus GX', year: 1989, isNoIntroRom: true },
    { key: 'ps1', identifier: 'Centuron-PSX', platform: 'PS1', format: 'iso', libretro: 'Sony_-_PlayStation', firmware: 'DuckStation / ePSXe / RetroArch', year: 1998, isNoIntroRom: false },
    { key: 'ps2', identifier: 'playstation2_essentials', platform: 'PS2', format: 'iso', libretro: 'Sony_-_PlayStation_2', firmware: 'PCSX2 / AetherSX2 / OPL', year: 2004, isNoIntroRom: false },
    { key: 'gc', identifier: 'zoocube', platform: 'GameCube', format: 'iso', libretro: 'Nintendo_-_GameCube', firmware: 'Dolphin Emulator / Nintendont', year: 2003, isNoIntroRom: false },
    { key: 'dc', identifier: 'DreamcastSelfBoot', platform: 'Dreamcast', format: 'cdi', libretro: 'Sega_-_Dreamcast', firmware: 'Flycast / Redream (.CDI)', year: 2000, isNoIntroRom: false },
    { key: 'wii', identifier: 'WiiWareDLCVirtualConsole', platform: 'Wii', format: 'wad', libretro: 'Nintendo_-_Wii', firmware: 'Dolphin Emulator / Wii Homebrew (.WAD)', year: 2008, isNoIntroRom: false }
  ];

  try {
    const metaResults = await Promise.all(
      collections.map(async (col) => {
        try {
          const r = await fetch(`https://archive.org/metadata/${col.identifier}/files`, {
            headers: { 'User-Agent': BOT_UA },
            signal: AbortSignal.timeout(16000)
          });
          if (!r.ok) return { col, files: [] as any[] };
          const json = await r.json();
          const minSize = col.isNoIntroRom ? 8 * 1024 : 50 * 1024;
          const files = (Array.isArray(json?.result) ? json.result : [])
            .filter((f: any) => {
              const name = String(f?.name || '');
              if (col.isNoIntroRom) {
                if (!/\.zip$/i.test(name)) return false;
                if (!/(?:\(USA|\(World|\(Brazil)/i.test(name)) return false;
                if (/\((?:Beta|Proto|Sample|Demo|Pirate|Unl|Aftermarket|Program|BIOS|Test|Competition|Kiosk|Promo|Alt|Virtual Console|Switch Online|NP|Rev\s*\d|Ja|Disney Classic Games|Anniversary Collection|Legacy Collection|Advance Collection|Final Cut)\)/i.test(name)) return false;
                if (/\[b\d*\]|\[BIOS\]/i.test(name)) return false;
              } else {
                if (!/\.(?:7z|zip|rar|chd|iso|rvz|cdi|wad|cso|bin)$/i.test(name)) return false;
              }
              if (/_archive|bios|readme|extras|manual|cover/i.test(name)) return false;
              if (Number(f?.size || 0) < minSize) return false;
              return true;
            });
          if (col.isNoIntroRom) {
            const iconicRx = /\b(Super Mario|Mario Kart|Donkey Kong|Zelda|Sonic|Streets of Rage|Street Fighter|Mortal Kombat|Chrono Trigger|Final Fantasy|Metroid|Castlevania|Mega Man|Pokemon|Pokémon|Kirby|Star Fox|F-Zero|GoldenEye|Banjo|EarthBound|Contra|Metal Slug|Aladdin|Top Gear|International Superstar Soccer|Punch-Out|Tetris|Shinobi|Phantasy Star|Golden Axe|Bomberman|Pac-Man|Double Dragon|Turtles|Yoshi)\b/i;
            files.sort((a: any, b: any) => {
              const aHot = iconicRx.test(String(a?.name || '')) ? 0 : 1;
              const bHot = iconicRx.test(String(b?.name || '')) ? 0 : 1;
              if (aHot !== bHot) return aHot - bHot;
              return String(a?.name || '').localeCompare(String(b?.name || ''));
            });
          }
          return { col, files };
        } catch {
          return { col, files: [] as any[] };
        }
      })
    );

    totalAvailable = metaResults.reduce((s, m) => s + m.files.length, 0);

    const picked: Array<{ col: typeof collections[number]; file: any; id: string }> = [];
    if (oldLimit > 0) {
      const cursors = metaResults.map(() => 0);
      while (picked.length < oldLimit) {
        let progressed = false;
        for (let i = 0; i < metaResults.length && picked.length < oldLimit; i++) {
          const { col, files } = metaResults[i];
          while (cursors[i] < files.length) {
            const f = files[cursors[i]++];
            const clean = cleanConsoleGameTitle(f.name);
            if (!clean || clean.length < 2) continue;
            const id = `ia-${col.key}-${makeSlug(clean).slice(0, 40)}`;
            if (existingIds.has(id)) continue;
            existingIds.add(id);
            picked.push({ col, file: f, id });
            progressed = true;
            break;
          }
        }
        if (!progressed) break;
      }
    }

    const batchSize = 20;
    for (let i = 0; i < picked.length; i += batchSize) {
      const slice = picked.slice(i, i + batchSize);
      const built = await Promise.all(
        slice.map(async ({ col, file, id }) => {
          const cleanTitle = cleanConsoleGameTitle(file.name);
          const coverUrl = await resolveConsoleBoxArt(cleanTitle, col.platform, col.libretro);
          const sizeLabel = formatConsoleBytes(file.size);
          const slug = ensureUniqueSlug(makeSlug(`${cleanTitle}-${col.key}`), 'ia', existingSlugs);
          const dlUrl = `https://archive.org/download/${col.identifier}/${String(file.name).split('/').map(encodeURIComponent).join('/')}`;

          return {
            id,
            title: cleanTitle.slice(0, 100),
            slug,
            cover_url: coverUrl,
            banner_url: coverUrl,
            short_description: col.isNoIntroRom
              ? `${cleanTitle} para ${col.platform} — jogue direto online no navegador (Save/Pause/Ranking) ou baixe a ROM (${sizeLabel}).`
              : `${cleanTitle} para ${col.platform} preservado no Internet Archive com download direto sem anúncios (${sizeLabel}).`,
            description: col.isNoIntroRom
              ? `${cleanTitle} (${col.platform}) preservado na coleção No-Intro ${col.identifier} do Internet Archive. Compatível com o Player Retrô Online (com Save State, Pause e Ranking Global) ou download direto.`
              : `${cleanTitle} — imagem preservada na coleção pública ${col.identifier} do Internet Archive para ${col.platform}, pronta para download direto sem encurtadores ou pop-ups.`,
            genres: mapGenres(cleanTitle),
            categories: col.isNoIntroRom
              ? ['Consoles', col.platform, 'Internet Archive', 'Retrô & Clássicos', 'Jogar Online']
              : ['Consoles', col.platform, 'Internet Archive', 'Retrô & Clássicos'],
            release_year: col.year || 2003,
            release_date: col.platform,
            developer: `${col.platform} Preservation`,
            publisher: 'Internet Archive',
            repacker: 'Internet Archive',
            version: `${col.platform} • ${col.format.toUpperCase()}`,
            repack_size: sizeLabel,
            original_size: sizeLabel,
            crack_status: 'DRM Free',
            crack_group: col.isNoIntroRom ? 'Internet Archive / No-Intro' : 'Internet Archive / Redump',
            firmware: col.firmware,
            source_origin: 'InternetArchive',
            has_pkg_format: false,
            has_pc_torrent: false,
            has_pt_br_audio: false,
            has_pt_br_subs: false,
            download_links: [
              {
                id: `dl-${id}-direct`,
                type: 'direct',
                format: col.format,
                platform: col.platform,
                label: `Download Direto ROM/ISO (${col.platform} • ${sizeLabel})`,
                url: dlUrl,
                size: sizeLabel,
                hostName: 'Archive.org (Sem Anúncios)',
                firmware: col.firmware
              },
              {
                id: `dl-${id}-page`,
                type: 'mirror',
                format: col.format,
                platform: col.platform,
                label: 'Acervo Completo no Internet Archive',
                url: `https://archive.org/details/${col.identifier}`,
                size: sizeLabel,
                hostName: 'Internet Archive'
              }
            ],
            system_requirements: buildConsoleRequirements(col.platform, sizeLabel, col.firmware),
            screenshots: [coverUrl],
            tags: col.isNoIntroRom
              ? ['Internet Archive', col.platform, 'ROM', 'Jogar Online', 'No-Intro']
              : ['Internet Archive', col.platform, col.format.toUpperCase(), 'Preservação'],
            rating: 0,
            total_votes: 0,
            downloads_count: 0,
            views_count: 0,
            is_featured: false,
            is_trending: false,
            platform: col.platform,
            created_at: new Date().toISOString()
          };
        })
      );

      for (const row of built) {
        rowsToInsert.push(row);
        oldAdded++;
      }
    }
  } catch (err: any) {
    console.error('[InternetArchive] Erro:', err?.message);
  }

  if (rowsToInsert.length > 0) {
    for (let i = 0; i < rowsToInsert.length; i += 25) {
      const batch = rowsToInsert.slice(i, i + 25);
      const { error } = await supabase.from('games').upsert(batch, { onConflict: 'id' });
      if (error) {
        for (const r of batch) await supabase.from('games').upsert(r, { onConflict: 'id' });
      }
    }
  }

  const totalNow = initialCountInDb + newAdded + oldAdded;
  return {
    site: 'archive_consoles',
    repacker: 'Internet Archive',
    platform: 'PS1 / PS2 / GC / DC / Wii',
    typeLabel: 'ISO / CDI / WAD Direto',
    newAdded,
    oldAdded,
    totalInDb: totalNow,
    totalAvailable,
    archiveCompleted: totalAvailable > 0 && totalNow >= totalAvailable,
    oldestCursorUsed: null
  };
}

// 4) CDRomance (Traduções, Hacks, Improvements & Decomps — cdromance.com)
function normalizeCdRomancePlatform(raw: string): string {
  const low = (raw || '').toLowerCase();
  if (low.includes('ps2') || low.includes('playstation 2')) return 'PS2';
  if (low.includes('psp')) return 'PSP';
  if (low.includes('psx') || low.includes('ps1') || low.includes('playstation')) return 'PS1';
  if (low.includes('3ds')) return 'Nintendo 3DS';
  if (low.includes('nds') || low.includes('ds')) return 'NDS';
  if (low.includes('gba') || low.includes('game boy advance')) return 'GBA';
  if (low.includes('snes') || low.includes('super famicom') || low.includes('super nintendo')) return 'SNES';
  if (low.includes('n64') || low.includes('nintendo 64')) return 'N64';
  if (low.includes('gamecube') || low.includes('ngc')) return 'GameCube';
  if (low.includes('wii')) return 'Wii';
  if (low.includes('dreamcast')) return 'Dreamcast';
  if (low.includes('switch')) return 'Nintendo Switch';
  return 'Emulador';
}

async function hydrateCdRomanceEntry(params: {
  pageUrl: string;
  isNew: boolean;
  existingIds: Set<string>;
  existingSlugs: Set<string>;
}) {
  const { pageUrl, isNew, existingIds, existingSlugs } = params;
  const slugTail = pageUrl.replace(/^https?:\/\/cdromance\.com\//i, '').replace(/\/$/, '').split('/').pop() || '';
  if (!slugTail) return null;
  const id = `cdr-${makeSlug(slugTail).slice(0, 48)}`;
  if (existingIds.has(id)) return null;

  try {
    const res = await fetch(pageUrl, { headers: { 'User-Agent': BOT_UA }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const html = await res.text();

    const rawTitleFull = decodeHtml(html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s*\|\s*CDRomance$/i, '').trim();
    const platParen = rawTitleFull.match(/\(([^)]+)\)\s*$/)?.[1] || '';
    const platform = normalizeCdRomancePlatform(platParen || html.match(/Home\s*›[^›]+›\s*([^<\n]+)/i)?.[1] || pageUrl);
    const title = cleanConsoleGameTitle(rawTitleFull.replace(/\s*\([^)]+\)\s*$/, '')) || slugTail.replace(/-/g, ' ');
    if (!title) return null;

    const ogImg = html.match(/property="og:image"\s+content="([^"]+)"/i)?.[1] || '';
    const rawImgs = [
      ...[ogImg ? (ogImg.startsWith('http') ? ogImg : `https://cdromance.com${ogImg}`) : ''].filter(Boolean),
      ...[...html.matchAll(/(?:data-lazy-src|data-src|src)="(\/media\/[^"]+\.(?:webp|jpg|png|jpeg))"/gi)]
        .map(m => `https://cdromance.com${m[1]}`)
    ].filter((u, idx, arr) => arr.indexOf(u) === idx);
    const fullCover = rawImgs.find(u => !u.includes('-t.')) || rawImgs[0] || (await resolveConsoleBoxArt(title, platform));
    const screenshots = rawImgs.slice(0, 4).length > 0 ? rawImgs.slice(0, 4) : [fullCover];

    const extLinks = [...new Set(
      [...html.matchAll(/href="(https?:\/\/[^"]+)"/gi)]
        .map(m => m[1].trim())
        .filter(u =>
          !/cdromance\.com|fonts\.|w3\.org|gravatar|twitter\.com|x\.com|discord|patreon|ko-fi|youtube\.com/i.test(u)
        )
    )];

    const descText = decodeHtml(
      html.match(/name="description"\s+content="([^"]*)"/i)?.[1] ||
      `${title} para ${platform} — tradução, hack ou melhoria preservada no acervo CDRomance.`
    );

    const downloadLinks: any[] = extLinks.slice(0, 3).map((u, idx) => ({
      id: `dl-${id}-${idx + 1}`,
      type: 'direct',
      format: 'rom',
      platform,
      label: u.includes('github.com') ? 'Repositório Oficial do Patch (GitHub)' : `Link Direto / Patch #${idx + 1} (${platform})`,
      url: u,
      size: 'Patch / ROM',
      hostName: u.includes('github.com') ? 'GitHub' : 'CDRomance Mirror'
    }));

    downloadLinks.push({
      id: `dl-${id}-page`,
      type: 'mirror',
      format: 'rom',
      platform,
      label: `Página Oficial CDRomance (${platform})`,
      url: pageUrl,
      size: 'ISO / Patch',
      hostName: 'CDRomance.com'
    });

    const isPtBr = /pt[\s-]*br|portugu[eê]s|brazil/i.test(`${rawTitleFull} ${descText}`);
    const uniqueSlug = ensureUniqueSlug(`${makeSlug(title)}-cdr`, 'cdr', existingSlugs);
    existingIds.add(id);

    const modMatch = html.match(/Updated\s+([A-Za-z]+\s+\d+,\s+\d{4})/i)?.[1];
    const parsedDate = modMatch ? new Date(modMatch) : new Date();
    const createdAtIso = !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : new Date().toISOString();

    return {
      isNew,
      row: {
        id,
        title: title.slice(0, 100),
        slug: uniqueSlug,
        cover_url: fullCover,
        banner_url: screenshots[0] || fullCover,
        short_description: descText.slice(0, 180) + (descText.length > 180 ? '...' : ''),
        description: descText,
        genres: mapGenres(`${title} ${descText}`),
        categories: ['Consoles', platform, 'CDRomance', 'Retrô & Clássicos'],
        release_year: parsedDate.getFullYear() || 2024,
        release_date: createdAtIso.slice(0, 10),
        developer: 'CDRomance Community',
        publisher: 'CDRomance',
        repacker: 'CDRomance',
        version: `${platform} • Patch / Tradução`,
        repack_size: 'Patch / ROM',
        original_size: 'ISO / ROM',
        crack_status: 'DRM Free',
        crack_group: 'CDRomance Preservation',
        firmware: platform,
        source_origin: 'CDRomance',
        has_pkg_format: false,
        has_pc_torrent: false,
        has_pt_br_audio: false,
        has_pt_br_subs: isPtBr,
        download_links: downloadLinks,
        system_requirements: buildConsoleRequirements(platform, 'Patch / ROM', `Emulador ${platform}`),
        screenshots,
        tags: ['CDRomance', platform, 'Traduções & Hacks', ...(isPtBr ? ['PT-BR'] : [])],
        rating: 0,
        total_votes: 0,
        downloads_count: 0,
        views_count: 0,
        is_featured: false,
        is_trending: false,
        platform,
        created_at: createdAtIso
      }
    };
  } catch {
    return null;
  }
}

async function syncCdRomanceDatabase(opts: {
  supabase: any;
  existingIds: Set<string>;
  existingSlugs: Set<string>;
  initialCountInDb: number;
  oldLimit: number;
}): Promise<SiteSyncStats> {
  const { supabase, existingIds, existingSlugs, initialCountInDb, oldLimit } = opts;
  const rowsToInsert: any[] = [];
  let newAdded = 0;
  let oldAdded = 0;
  let totalAvailable = 7650;

  try {
    const [feedXml, smXml] = await Promise.all([
      fetch('https://cdromance.com/feed.xml', { headers: { 'User-Agent': BOT_UA }, signal: AbortSignal.timeout(9000) })
        .then(r => (r.ok ? r.text() : '')).catch(() => ''),
      fetch('https://cdromance.com/sitemap-database.xml', { headers: { 'User-Agent': BOT_UA }, signal: AbortSignal.timeout(12000) })
        .then(r => (r.ok ? r.text() : '')).catch(() => '')
    ]);

    const feedLinks = [...feedXml.matchAll(/<link>(https:\/\/cdromance\.com\/(?:translations|hacks|improvements|decomps|ports)\/[^<]+)<\/link>/gi)].map(m => m[1].trim());
    const dbLinks = [...smXml.matchAll(/<loc>(https:\/\/cdromance\.com\/[^<]+)<\/loc>/gi)].map(m => m[1].trim());
    if (dbLinks.length > 0) totalAvailable = dbLinks.length;

    const toFetch: Array<{ url: string; isNew: boolean }> = [];
    const seenCandidate = new Set<string>();

    // Novos via RSS
    if (initialCountInDb > 0) {
      for (const u of feedLinks) {
        const slugTail = u.replace(/^https?:\/\/cdromance\.com\//i, '').replace(/\/$/, '').split('/').pop() || '';
        const id = `cdr-${makeSlug(slugTail).slice(0, 48)}`;
        if (!existingIds.has(id) && !seenCandidate.has(u)) {
          seenCandidate.add(u);
          toFetch.push({ url: u, isNew: true });
        }
      }
    }

    // 100/dia via sitemap-database.xml
    if (oldLimit > 0) {
      for (const u of dbLinks) {
        if (toFetch.filter(x => !x.isNew).length >= oldLimit) break;
        const slugTail = u.replace(/^https?:\/\/cdromance\.com\//i, '').replace(/\/$/, '').split('/').pop() || '';
        const id = `cdr-${makeSlug(slugTail).slice(0, 48)}`;
        if (existingIds.has(id) || seenCandidate.has(u)) continue;
        seenCandidate.add(u);
        toFetch.push({ url: u, isNew: false });
      }
    }

    const batchSize = 15;
    for (let i = 0; i < toFetch.length; i += batchSize) {
      const batch = toFetch.slice(i, i + batchSize);
      const res = await Promise.all(
        batch.map(item => hydrateCdRomanceEntry({ pageUrl: item.url, isNew: item.isNew, existingIds, existingSlugs }))
      );
      for (const built of res) {
        if (!built) continue;
        rowsToInsert.push(built.row);
        if (built.isNew) newAdded++;
        else oldAdded++;
      }
    }
  } catch (err: any) {
    console.error('[CDRomance] Erro:', err?.message);
  }

  if (rowsToInsert.length > 0) {
    for (let i = 0; i < rowsToInsert.length; i += 25) {
      const batch = rowsToInsert.slice(i, i + 25);
      const { error } = await supabase.from('games').upsert(batch, { onConflict: 'id' });
      if (error) {
        for (const r of batch) await supabase.from('games').upsert(r, { onConflict: 'id' });
      }
    }
  }

  const totalNow = initialCountInDb + newAdded + oldAdded;
  return {
    site: 'cdromance',
    repacker: 'CDRomance',
    platform: 'PS1 / PS2 / PSP / SNES / GBA',
    typeLabel: 'Traduções & Hacks',
    newAdded,
    oldAdded,
    totalInDb: totalNow,
    totalAvailable,
    archiveCompleted: totalNow >= totalAvailable,
    oldestCursorUsed: null
  };
}

// 5) RomsLab (Nintendo Switch NSP / XCI / NSZ — WordPress REST API + Blur Automático +18)
async function hydrateRomsLabPost(wpPost: any, isNew: boolean, existingIds: Set<string>, existingSlugs: Set<string>) {
  const postId = Number(wpPost?.id || 0);
  const postUrl = String(wpPost?.link || '').trim();
  if (!postId || !postUrl) return null;
  const id = `romslab-${postId}`;
  if (existingIds.has(id)) return null;

  try {
    const rawTitle = decodeHtml(wpPost?.title?.rendered || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const cleanTitle = cleanConsoleGameTitle(rawTitle);
    if (!cleanTitle) return null;

    const pageRes = await fetch(postUrl, { headers: { 'User-Agent': BOT_UA }, signal: AbortSignal.timeout(9000) }).catch(() => null);
    const fullHtml = pageRes && pageRes.ok ? await pageRes.text() : '';
    const contentHtml = String(wpPost?.content?.rendered || fullHtml);

    const extUrls = [...new Set(
      [...fullHtml.matchAll(/href="(https?:\/\/[^"]+)"/gi)]
        .map(m => m[1].trim())
        .filter(u =>
          /(?:datanodes\.to|filekeeper\.net|pixeldrain\.com|buzzheavier\.com|gofile\.io|mega\.nz|mediafire\.com|1fichier\.com|megaup\.net|vikingfile|akirabox)/i.test(u)
        )
    )];
    if (extUrls.length === 0) return null;

    const sizeMatch = fullHtml.match(/(?:File\s*Size|Size)\s*:?\s*<\/strong>\s*([^<\n]+)/i)?.[1]
      || contentHtml.match(/([\d.,]+\s*(?:GB|MB))/i)?.[1];
    const sizeLabel = sizeMatch ? sizeMatch.trim().toUpperCase() : '2.5 GB';

    const downloadLinks = extUrls.slice(0, 4).map((u, idx) => {
      const low = u.toLowerCase();
      const hostName = low.includes('datanodes')
        ? 'DataNodes'
        : low.includes('filekeeper')
        ? 'FileKeeper'
        : low.includes('pixeldrain')
        ? 'PixelDrain'
        : low.includes('buzzheavier')
        ? 'Buzzheavier'
        : low.includes('1fichier')
        ? '1Fichier'
        : low.includes('mega.nz')
        ? 'MEGA'
        : 'Mirror Direto';
      const fmt = /\.xci/i.test(u) ? 'xci' : /\.nsz/i.test(u) ? 'nsz' : 'nsp';
      return {
        id: `dl-${id}-${idx + 1}`,
        type: idx === 0 ? 'direct' : 'mirror',
        format: fmt,
        platform: 'Nintendo Switch',
        label: `Nintendo Switch (${fmt.toUpperCase()}) • ${hostName}`,
        url: u,
        size: sizeLabel,
        hostName,
        firmware: 'Atmosphere / Ryujinx / Sudachi'
      };
    });

    const isAdult = CONSOLE_ADULT_RX.test(`${rawTitle} ${postUrl} ${wpPost?.excerpt?.rendered || ''}`);
    const featuredCover = wpPost?._embedded?.['wp:featuredmedia']?.[0]?.source_url || DEFAULT_CONSOLE_COVER;
    const genreTerms = (wpPost?._embedded?.['wp:term'] || []).flat().map((t: any) => decodeHtml(t?.name || '')).join(' ');
    const genres = [...mapGenres(`${cleanTitle} ${genreTerms}`), ...(isAdult ? ['Adulto 18+'] : [])];

    const createdIso = toUtcIso(wpPost);
    const pubDate = new Date(createdIso);
    const slugBase = makeSlug(String(wpPost.slug || cleanTitle).replace(/-switch-nsp.*$/i, ''));
    const uniqueSlug = ensureUniqueSlug(`${slugBase}-switch`, 'rl', existingSlugs);
    existingIds.add(id);

    return {
      isNew,
      row: {
        id,
        title: cleanTitle.slice(0, 100),
        slug: uniqueSlug,
        cover_url: featuredCover,
        banner_url: featuredCover,
        short_description: `${cleanTitle} para Nintendo Switch (NSP/XCI) via RomsLab${isAdult ? ' (Adulto +18)' : ''}.`,
        description: `${cleanTitle} — dump completo para Nintendo Switch (compatível com console Atmosphere CFW e emuladores Ryujinx/Sudachi) com mirrors diretos verificados.`,
        genres,
        categories: ['Consoles', 'Nintendo Switch', 'RomsLab', 'Nintendo', ...(isAdult ? ['Adulto 18+'] : ['Lançamentos'])],
        release_year: pubDate.getFullYear() || 2026,
        release_date: createdIso.slice(0, 10),
        developer: 'Nintendo Switch Release',
        publisher: 'RomsLab',
        repacker: 'RomsLab',
        version: isAdult ? 'Switch NSP/XCI (+18)' : 'Switch NSP / XCI',
        repack_size: sizeLabel,
        original_size: sizeLabel,
        crack_status: 'DRM Free',
        crack_group: 'RomsLab Switch Scene',
        firmware: 'Atmosphere / Ryujinx / Sudachi',
        source_origin: 'RomsLab',
        has_pkg_format: false,
        has_pc_torrent: false,
        has_pt_br_audio: false,
        has_pt_br_subs: /pt-br|portuguese/i.test(contentHtml),
        download_links: downloadLinks,
        system_requirements: buildConsoleRequirements('Nintendo Switch', sizeLabel, 'Atmosphere / Ryujinx / Sudachi'),
        screenshots: [featuredCover],
        tags: ['RomsLab', 'Nintendo Switch', 'NSP', ...(isAdult ? ['Adulto 18+'] : [])],
        rating: 0,
        total_votes: 0,
        downloads_count: 0,
        views_count: 0,
        is_featured: false,
        is_trending: false,
        platform: 'Nintendo Switch',
        created_at: createdIso
      }
    };
  } catch {
    return null;
  }
}

async function syncRomsLabSwitch(opts: {
  supabase: any;
  existingIds: Set<string>;
  existingSlugs: Set<string>;
  oldestCursorIso: string | null;
  initialCountInDb: number;
  oldLimit: number;
}): Promise<SiteSyncStats> {
  const { supabase, existingIds, existingSlugs, oldestCursorIso, initialCountInDb, oldLimit } = opts;
  const rowsToInsert: any[] = [];
  let newAdded = 0;
  let oldAdded = 0;
  let totalAvailable = 6900;
  let archiveCompleted = false;

  try {
    const recentCandidates: Array<{ post: any; isNew: boolean }> = [];
    // 1) Novos lançamentos (página 1)
    if (initialCountInDb > 0) {
      const recentRes = await fetchJsonSafe('https://romslab.com/wp-json/wp/v2/posts?per_page=40&page=1&_embed=1');
      if (recentRes.ok && Array.isArray(recentRes.data)) {
        const wpTotal = Number(recentRes.headers.get('x-wp-total') || 0);
        if (wpTotal > 0) totalAvailable = wpTotal;
        for (const post of recentRes.data) {
          if (existingIds.has(`romslab-${post.id}`)) break;
          recentCandidates.push({ post, isNew: true });
        }
      }
    }

    // 2) Gradual backfill (100/dia via before=oldestCursorIso)
    if (oldLimit > 0) {
      let cursor = oldestCursorIso ? toWpIsoNoMs(oldestCursorIso) : null;
      for (let reqPage = 1; reqPage <= 3 && recentCandidates.filter(c => !c.isNew).length < oldLimit; reqPage++) {
        const url = cursor
          ? `https://romslab.com/wp-json/wp/v2/posts?per_page=100&before=${encodeURIComponent(cursor)}&_embed=1`
          : `https://romslab.com/wp-json/wp/v2/posts?per_page=100&page=${reqPage}&_embed=1`;
        const oldRes = await fetchJsonSafe(url);
        if (!oldRes.ok || !Array.isArray(oldRes.data) || oldRes.data.length === 0) {
          if (oldRes.status === 400) archiveCompleted = true;
          break;
        }
        const wpTotal = Number(oldRes.headers.get('x-wp-total') || 0);
        if (wpTotal > 0) totalAvailable = wpTotal;

        let oldestInBatch: string | null = null;
        for (const post of oldRes.data) {
          const postIso = toUtcIso(post);
          if (!oldestInBatch || new Date(postIso).getTime() < new Date(oldestInBatch).getTime()) {
            oldestInBatch = postIso;
          }
          if (recentCandidates.filter(c => !c.isNew).length >= oldLimit) continue;
          if (existingIds.has(`romslab-${post.id}`)) continue;
          recentCandidates.push({ post, isNew: false });
        }
        if (!oldestInBatch || oldestInBatch === cursor || oldRes.data.length < 100) break;
        cursor = toWpIsoNoMs(oldestInBatch);
      }
    }

    const batchSize = 15;
    for (let i = 0; i < recentCandidates.length; i += batchSize) {
      const batch = recentCandidates.slice(i, i + batchSize);
      const hydrated = await Promise.all(
        batch.map(item => hydrateRomsLabPost(item.post, item.isNew, existingIds, existingSlugs))
      );
      for (const built of hydrated) {
        if (!built) continue;
        rowsToInsert.push(built.row);
        if (built.isNew) newAdded++;
        else oldAdded++;
      }
    }
  } catch (err: any) {
    console.error('[RomsLab] Erro:', err?.message);
  }

  if (rowsToInsert.length > 0) {
    for (let i = 0; i < rowsToInsert.length; i += 25) {
      const batch = rowsToInsert.slice(i, i + 25);
      const { error } = await supabase.from('games').upsert(batch, { onConflict: 'id' });
      if (error) {
        for (const r of batch) await supabase.from('games').upsert(r, { onConflict: 'id' });
      }
    }
  }

  const totalNow = initialCountInDb + newAdded + oldAdded;
  return {
    site: 'romslab_switch',
    repacker: 'RomsLab',
    platform: 'Nintendo Switch',
    typeLabel: 'Switch NSP / XCI',
    newAdded,
    oldAdded,
    totalInDb: totalNow,
    totalAvailable,
    archiveCompleted: archiveCompleted || totalNow >= totalAvailable,
    oldestCursorUsed: oldestCursorIso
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
    const requestedConsoleLimit = Math.min(100, Math.max(0, Number(req.query?.console_old_limit ?? CONSOLE_OLD_GAMES_PER_SITE_PER_DAY)));
    const scope = String(req.query?.scope || 'all').toLowerCase();
    const isBackfillActive = Date.now() <= Date.parse(BACKFILL_DEADLINE_ISO);
    const isExtendedConsoleBackfillActive = Date.now() <= Date.parse(EXTENDED_CONSOLE_BACKFILL_DEADLINE_ISO);
    const oldLimit = (!isBackfillActive || req.query?.mode === 'new-only') ? 0 : requestedLimit;
    const consoleOldLimit = (!isBackfillActive || req.query?.mode === 'new-only') ? 0 : requestedConsoleLimit;
    const extendedConsoleOldLimit = (!isExtendedConsoleBackfillActive || req.query?.mode === 'new-only') ? 0 : requestedConsoleLimit;

    console.log(
      isBackfillActive
        ? `⏰ [CRON DIÁRIO] Ativo até 31/12/2026 (PC/MS-DOS +${oldLimit}/dia & hShop +${consoleOldLimit}/dia) e prorrogado até 01/02/2027 (NoPayStation, Internet Archive, CDRomance e RomsLab +${extendedConsoleOldLimit}/dia) + Todos os novos sempre.`
        : isExtendedConsoleBackfillActive
        ? `⏰ [CRON DIÁRIO] Prorrogação ativa até 01/02/2027 para NoPayStation, Internet Archive, CDRomance e RomsLab (+${extendedConsoleOldLimit}/dia) + Apenas novos nas demais fontes.`
        : `⏰ [CRON DIÁRIO] Período pós-01/02/2027: Buscando APENAS TODOS os lançamentos novos em todas as fontes.`
    );

    const existingIds = new Set<string>();
    const existingSlugs = new Set<string>();
    const countByBucket: Record<string, number> = {};
    const oldestByBucket: Record<string, string> = {};

    const classifyBucket = (row: any): string => {
      const id = String(row.id || '');
      const rep = String(row.repacker || '');
      const plat = String(row.platform || '').toLowerCase();
      const cats = Array.isArray(row.categories) ? row.categories.map((c: any) => String(c).toLowerCase()) : [];
      const ver = String(row.version || '').toLowerCase();

      if (isBlockedScraperSource(id) || isBlockedScraperSource(rep)) return 'blocked_legacy';

      if (rep === 'FitGirl Repack') {
        if (id.startsWith('fg-switch-') || plat.includes('switch') || cats.includes('nintendo switch') || cats.includes('switch')) {
          return 'fitgirl_switch';
        }
        return 'fitgirl_pc';
      }
      if (rep === 'DODI Repack') return 'dodi_pc';
      if (rep === 'Brother Game') {
        return cats.includes('ports nativos') || ver.includes('port') ? 'brothergame_ports' : 'brothergame_repacks';
      }
      if (rep === '4FNet') return '4fnet_pc';
      if (rep === 'IGG-Games') return 'igg_pc';
      if (rep === 'Repack-Igruha') {
        if (cats.includes('portable') || ver.includes('portable')) return 'igruha_portable';
        if (cats.includes('gog') || ver.includes('gog')) return 'igruha_gog';
        return 'igruha_repack';
      }
      if (rep === 'RepackLab') {
        return cats.includes('adulto 18+') || ver.includes('+18') ? 'repacklab_adult' : 'repacklab_normal';
      }
      if (rep === 'dos.games (MS-DOS)' || id.startsWith('dos-')) return 'dos_msdos';
      if (rep === 'NoPayStation' || id.startsWith('nps-')) return 'nopaystation';
      if (rep === 'hShop (3DS)' || id.startsWith('hshop-')) return 'hshop_3ds';
      if (rep === 'Internet Archive' || id.startsWith('ia-')) return 'archive_consoles';
      if (rep === 'CDRomance' || id.startsWith('cdr-')) return 'cdromance';
      if (rep === 'RomsLab' || id.startsWith('romslab-')) return 'romslab_switch';
      return rep || 'other';
    };

    const pageSize = 1000;
    let from = 0;
    while (true) {
      const { data, error } = await supabase
        .from('games')
        .select('id, slug, repacker, platform, categories, version, created_at')
        .range(from, from + pageSize - 1);

      if (error || !data || data.length === 0) break;
      for (const row of data) {
        if (row.id) existingIds.add(row.id);
        if (row.slug) existingSlugs.add(row.slug);

        const bucket = classifyBucket(row);
        countByBucket[bucket] = (countByBucket[bucket] || 0) + 1;
        if (row.created_at) {
          if (!oldestByBucket[bucket] || new Date(row.created_at).getTime() < new Date(oldestByBucket[bucket]).getTime()) {
            oldestByBucket[bucket] = row.created_at;
          }
        }
      }
      if (data.length < pageSize) break;
      from += pageSize;
    }

    const mergePairStats = (key: string, repacker: string, a: SiteSyncStats, b: SiteSyncStats, c?: SiteSyncStats): SiteSyncStats => ({
      site: key,
      repacker,
      newAdded: a.newAdded + b.newAdded + (c?.newAdded || 0),
      oldAdded: a.oldAdded + b.oldAdded + (c?.oldAdded || 0),
      totalInDb: a.totalInDb + b.totalInDb + (c?.totalInDb || 0),
      totalAvailable: a.totalAvailable + b.totalAvailable + (c?.totalAvailable || 0),
      archiveCompleted: a.archiveCompleted && b.archiveCompleted && (c ? c.archiveCompleted : true),
      oldestCursorUsed: a.oldestCursorUsed || b.oldestCursorUsed || c?.oldestCursorUsed || null
    });

    const emptyStats = (site: string, repacker: string): SiteSyncStats => ({
      site, repacker, newAdded: 0, oldAdded: 0, totalInDb: countByBucket[site] || 0, totalAvailable: 0, archiveCompleted: false, oldestCursorUsed: null
    });

    const runPcGroup = scope !== 'consoles';
    const runConsoleGroup = scope !== 'pc';

    const [
      fgPcStats,
      fgSwitchStats,
      dodiStats,
      bgPortsStats,
      bgRepacksStats,
      fourFStats,
      iggStats,
      repackLabNormalStats,
      repackLabAdultStats
    ] = runPcGroup
      ? await Promise.all([
          syncSiteNewPlusDailyBackfill({
            supabase,
            siteKey: 'fitgirl_pc',
            repackerName: 'FitGirl Repack',
            platformLabel: 'PC',
            typeLabel: 'Repacks PC',
            slugSuffix: 'fg',
            apiBase: 'https://fitgirl-repacks.site/wp-json/wp/v2/posts',
            extraQuery: '&categories_exclude=41,42,43,330',
            useEmbed: false,
            parser: parseFitGirlPost,
            existingIds,
            existingSlugs,
            oldestCursorIso: oldestByBucket['fitgirl_pc'] || null,
            initialCountInDb: countByBucket['fitgirl_pc'] || 0,
            oldLimit
          }),
          syncSiteNewPlusDailyBackfill({
            supabase,
            siteKey: 'fitgirl_switch',
            repackerName: 'FitGirl Repack',
            platformLabel: 'Nintendo Switch',
            typeLabel: 'Switch Emulated',
            slugSuffix: 'fg-switch',
            apiBase: 'https://fitgirl-repacks.site/wp-json/wp/v2/posts',
            extraQuery: '&categories=43',
            useEmbed: false,
            parser: parseFitGirlSwitchPost,
            existingIds,
            existingSlugs,
            oldestCursorIso: oldestByBucket['fitgirl_switch'] || null,
            initialCountInDb: countByBucket['fitgirl_switch'] || 0,
            oldLimit
          }),
          syncSiteNewPlusDailyBackfill({
            supabase,
            siteKey: 'dodi',
            repackerName: 'DODI Repack',
            platformLabel: 'PC',
            typeLabel: 'Repacks PC',
            slugSuffix: 'dodi',
            apiBase: 'https://dodi-repacks.site/wp-json/wp/v2/posts',
            useEmbed: true,
            parser: parseDodiPost,
            existingIds,
            existingSlugs,
            oldestCursorIso: oldestByBucket['dodi_pc'] || null,
            initialCountInDb: countByBucket['dodi_pc'] || 0,
            oldLimit
          }),
          syncBrotherGameNewPlusDailyBackfill({
            supabase,
            modeType: 'ports',
            existingIds,
            existingSlugs,
            oldestCursorIso: oldestByBucket['brothergame_ports'] || null,
            initialCountInDb: countByBucket['brothergame_ports'] || 0,
            oldLimit
          }),
          syncBrotherGameNewPlusDailyBackfill({
            supabase,
            modeType: 'repacks',
            existingIds,
            existingSlugs,
            oldestCursorIso: oldestByBucket['brothergame_repacks'] || null,
            initialCountInDb: countByBucket['brothergame_repacks'] || 0,
            oldLimit
          }),
          syncSiteNewPlusDailyBackfill({
            supabase,
            siteKey: '4fnet',
            repackerName: '4FNet',
            platformLabel: 'PC',
            typeLabel: 'Links Diretos PC',
            slugSuffix: '4fnet',
            apiBase: 'https://www.4fnet.org/wp-json/wp/v2/posts',
            useEmbed: true,
            parser: parseFourFNetPost,
            existingIds,
            existingSlugs,
            oldestCursorIso: oldestByBucket['4fnet_pc'] || null,
            initialCountInDb: countByBucket['4fnet_pc'] || 0,
            oldLimit
          }),
          syncIggGamesNewPlusDailyBackfill({
            supabase,
            existingIds,
            existingSlugs,
            oldestCursorIso: oldestByBucket['igg_pc'] || null,
            initialCountInDb: countByBucket['igg_pc'] || 0,
            oldLimit
          }),
          syncRepackLabTypeNewPlusDailyBackfill({
            supabase,
            modeType: 'normal',
            existingIds,
            existingSlugs,
            oldestCursorIso: oldestByBucket['repacklab_normal'] || null,
            initialCountInDb: countByBucket['repacklab_normal'] || 0,
            oldLimit
          }),
          syncRepackLabTypeNewPlusDailyBackfill({
            supabase,
            modeType: 'adult',
            existingIds,
            existingSlugs,
            oldestCursorIso: oldestByBucket['repacklab_adult'] || null,
            initialCountInDb: countByBucket['repacklab_adult'] || 0,
            oldLimit
          })
        ])
      : [
          emptyStats('fitgirl_pc', 'FitGirl Repack'),
          emptyStats('fitgirl_switch', 'FitGirl Repack'),
          emptyStats('dodi_pc', 'DODI Repack'),
          emptyStats('brothergame_ports', 'Brother Game'),
          emptyStats('brothergame_repacks', 'Brother Game'),
          emptyStats('4fnet_pc', '4FNet'),
          emptyStats('igg_pc', 'IGG-Games'),
          emptyStats('repacklab_normal', 'RepackLab'),
          emptyStats('repacklab_adult', 'RepackLab')
        ];

    const [
      igruhaRepackStats,
      igruhaPortableStats,
      igruhaGogStats,
      dosStats
    ] = runPcGroup
      ? await Promise.all([
          syncRepackIgruhaTypeNewPlusBackfill({
            supabase,
            typeKey: 'repack',
            existingIds,
            existingSlugs,
            initialCountInDb: countByBucket['igruha_repack'] || 0,
            oldLimit
          }),
          syncRepackIgruhaTypeNewPlusBackfill({
            supabase,
            typeKey: 'portable',
            existingIds,
            existingSlugs,
            initialCountInDb: countByBucket['igruha_portable'] || 0,
            oldLimit
          }),
          syncRepackIgruhaTypeNewPlusBackfill({
            supabase,
            typeKey: 'gog',
            existingIds,
            existingSlugs,
            initialCountInDb: countByBucket['igruha_gog'] || 0,
            oldLimit
          }),
          syncDosGamesNewPlusDailyBackfill({
            supabase,
            existingIds,
            existingSlugs,
            initialCountInDb: countByBucket['dos_msdos'] || 0,
            oldLimit
          })
        ])
      : [
          emptyStats('igruha_repack', 'Repack-Igruha'),
          emptyStats('igruha_portable', 'Repack-Igruha'),
          emptyStats('igruha_gog', 'Repack-Igruha'),
          emptyStats('dos_msdos', 'dos.games (MS-DOS)')
        ];

    // 3. Executar os 5 Repositórios de Consoles (+100 antigos/dia por site: hShop até 31/12/2026; NoPayStation, Internet Archive, CDRomance e RomsLab prorrogados até 01/02/2027 + novos sempre)
    const [
      npsStats,
      hshopStats,
      archiveStats,
      cdromanceStats,
      romslabStats
    ] = runConsoleGroup
      ? await Promise.all([
          syncNoPayStationConsole({
            supabase,
            existingIds,
            existingSlugs,
            initialCountInDb: countByBucket['nopaystation'] || 0,
            oldLimit: extendedConsoleOldLimit
          }),
          syncHShop3ds({
            supabase,
            existingIds,
            existingSlugs,
            initialCountInDb: countByBucket['hshop_3ds'] || 0,
            oldLimit: consoleOldLimit
          }),
          syncInternetArchiveConsoles({
            supabase,
            existingIds,
            existingSlugs,
            initialCountInDb: countByBucket['archive_consoles'] || 0,
            oldLimit: extendedConsoleOldLimit
          }),
          syncCdRomanceDatabase({
            supabase,
            existingIds,
            existingSlugs,
            initialCountInDb: countByBucket['cdromance'] || 0,
            oldLimit: extendedConsoleOldLimit
          }),
          syncRomsLabSwitch({
            supabase,
            existingIds,
            existingSlugs,
            oldestCursorIso: oldestByBucket['romslab_switch'] || null,
            initialCountInDb: countByBucket['romslab_switch'] || 0,
            oldLimit: extendedConsoleOldLimit
          })
        ])
      : [
          emptyStats('nopaystation', 'NoPayStation'),
          emptyStats('hshop_3ds', 'hShop (3DS)'),
          emptyStats('archive_consoles', 'Internet Archive'),
          emptyStats('cdromance', 'CDRomance'),
          emptyStats('romslab_switch', 'RomsLab')
        ];

    const allBuckets = [
      fgPcStats,
      fgSwitchStats,
      dodiStats,
      bgPortsStats,
      bgRepacksStats,
      fourFStats,
      iggStats,
      igruhaRepackStats,
      igruhaPortableStats,
      igruhaGogStats,
      repackLabNormalStats,
      repackLabAdultStats,
      dosStats,
      npsStats,
      hshopStats,
      archiveStats,
      cdromanceStats,
      romslabStats
    ];

    const processedCount = allBuckets.reduce((sum, s) => sum + s.newAdded + s.oldAdded, 0);
    const totalOldAdded = allBuckets.reduce((sum, s) => sum + s.oldAdded, 0);
    const totalNewAdded = allBuckets.reduce((sum, s) => sum + s.newAdded, 0);

    const fgCombined = mergePairStats('fitgirl', 'FitGirl Repack', fgPcStats, fgSwitchStats);
    const bgCombined = mergePairStats('brothergame', 'Brother Game', bgPortsStats, bgRepacksStats);
    const igruhaCombined = mergePairStats('repack-igruha', 'Repack-Igruha', igruhaRepackStats, igruhaPortableStats, igruhaGogStats);
    const repackLabCombined = mergePairStats('repacklab', 'RepackLab', repackLabNormalStats, repackLabAdultStats);

    return res.status(200).json({
      success: true,
      backfillActive: isBackfillActive,
      extendedConsoleBackfillActive: isExtendedConsoleBackfillActive,
      backfillEndsAt: BACKFILL_DEADLINE_ISO,
      extendedConsoleBackfillEndsAt: EXTENDED_CONSOLE_BACKFILL_DEADLINE_ISO,
      message: isBackfillActive
        ? `Regra diária executada: ${totalNewAdded} novos + ${totalOldAdded} antigos (PC/MS-DOS ${oldLimit}/dia e hShop ${consoleOldLimit}/dia até 31/12/2026; NoPayStation, Internet Archive, CDRomance e RomsLab ${extendedConsoleOldLimit}/dia prorrogados até 01/02/2027).`
        : isExtendedConsoleBackfillActive
        ? `Prorrogação até 01/02/2027 executada: ${totalNewAdded} novos + ${totalOldAdded} antigos em NoPayStation, Internet Archive, CDRomance e RomsLab (${extendedConsoleOldLimit}/dia cada). Demais portais em modo apenas novos.`
        : `Regra pós-01/02/2027 executada: busca automática apenas de TODOS os jogos novos (${totalNewAdded} adicionados em todas as plataformas).`,
      processed: processedCount,
      oldLimitPerSite: oldLimit,
      consoleOldLimitPerSite: consoleOldLimit,
      extendedConsoleOldLimitPerSite: extendedConsoleOldLimit,
      bucketsCount: allBuckets.length,
      summary: {
        fitgirl: fgCombined,
        dodi: dodiStats,
        brothergame: bgCombined,
        fourFNet: fourFStats,
        iggGames: iggStats,
        repackIgruha: igruhaCombined,
        repackLab: repackLabCombined,
        dosGames: dosStats,
        noPayStation: npsStats,
        hShop: hshopStats,
        internetArchive: archiveStats,
        cdRomance: cdromanceStats,
        romsLab: romslabStats,
        brotherGameAdded: bgCombined.newAdded + bgCombined.oldAdded,
        breakdown: {
          fitgirlPc: fgPcStats,
          fitgirlSwitch: fgSwitchStats,
          dodiPc: dodiStats,
          brothergamePorts: bgPortsStats,
          brothergameRepacks: bgRepacksStats,
          fourFNetPc: fourFStats,
          iggGamesPc: iggStats,
          igruhaRepack: igruhaRepackStats,
          igruhaPortable: igruhaPortableStats,
          igruhaGog: igruhaGogStats,
          repackLabNormal: repackLabNormalStats,
          repackLabAdult: repackLabAdultStats,
          dosGames: dosStats,
          noPayStation: npsStats,
          hShop: hshopStats,
          internetArchive: archiveStats,
          cdRomance: cdromanceStats,
          romsLab: romslabStats
        }
      },
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    console.error('Erro no cron-sync:', error);
    return res.status(500).json({ error: error.message || 'Falha na execução do cron' });
  }
}
