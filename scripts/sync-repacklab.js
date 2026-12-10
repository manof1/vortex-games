import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://vcegxjfqmufdmyrhufan.supabase.co';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZjZWd4amZxbXVmZG15cmh1ZmFuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEzMjgzOTAsImV4cCI6MjEwNjkwNDM5MH0.t-QVE78O6Clb4KKo8hhb1iXnIxXqhnxZgIoMK3D6Tdw';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const BOT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) VortexGamesBot/1.0';
const REPACKLAB_ORIGIN = 'https://repacklab.com';
const ADULT_CAT_ID = 66;
const EXCLUDED_CATS = '88,89';

function decodeHtml(html = '') {
  return String(html)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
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

function makeSlug(text = '') {
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function mapGenres(rawText = '', isAdult = false) {
  const mapped = [];
  const low = rawText.toLowerCase();
  if (low.includes('action') || low.includes('ação')) mapped.push('Ação');
  if (low.includes('adventure') || low.includes('aventura')) mapped.push('Aventura');
  if (low.includes('rpg') || low.includes('role-playing')) mapped.push('RPG');
  if (low.includes('strategy') || low.includes('puzzle')) mapped.push('Estratégia');
  if (low.includes('simulat')) mapped.push('Simulação');
  if (low.includes('indie')) mapped.push('Indie');
  if (low.includes('horror')) mapped.push('Terror');
  if (low.includes('visual novel') || low.includes('anime')) mapped.push('Visual Novel');
  if (isAdult && !mapped.includes('Adulto 18+')) mapped.push('Adulto 18+');
  if (mapped.length === 0) mapped.push(isAdult ? 'Adulto 18+' : 'Ação', 'PC Pré-Instalado');
  return Array.from(new Set(mapped)).slice(0, 4);
}

async function hydrateWpPost(wpPost) {
  const postId = Number(wpPost?.id || 0);
  const postUrl = String(wpPost?.link || '').trim();
  if (!postId || !postUrl) return null;

  const pageRes = await fetch(postUrl, { headers: { 'User-Agent': BOT_UA } }).catch(() => null);
  const fullHtml = pageRes && pageRes.ok ? await pageRes.text() : '';
  const contentHtml = String(wpPost?.content?.rendered || fullHtml);

  const cats = Array.isArray(wpPost?.categories) ? wpPost.categories : [];
  if (cats.includes(88) || cats.includes(89)) return null;

  const isAdult =
    cats.includes(ADULT_CAT_ID) ||
    /\b(?:adult\s+release|nsfw|hentai|porn|18\+)\b/i.test(decodeHtml(wpPost?.title?.rendered || '') + ' ' + decodeHtml(wpPost?.excerpt?.rendered || ''));

  const title = decodeHtml(wpPost?.title?.rendered || '')
    .replace(/\s+(?:PC\s+)?Free\s+Download$/i, '')
    .trim();
  if (!title) return null;

  const storageField = contentHtml.match(/<strong>\s*Storage:\s*<\/strong>\s*([^<\n]+)/i)?.[1] || '';
  const sizeNum =
    storageField.match(/(\d+(?:[.,]\d+)?\s*(?:GB|MB))/i)?.[1] ||
    contentHtml.match(/(?:File\s*Size|Size|Storage)\s*:\s*[^<\d]{0,18}(\d+(?:[.,]\d+)?\s*(?:GB|MB))/i)?.[1];
  const sizeLabel = sizeNum ? sizeNum.replace(',', '.').replace(/\s+/g, ' ').trim().toUpperCase() : '4.0 GB';

  const btnsMatch = fullHtml.match(/<div\s+class="btns">([\s\S]*?)<\/div>/i)?.[1] || '';
  const seenUrls = new Set();
  const downloadLinks = [];
  for (const m of btnsMatch.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const rawUrl = String(m[1] || '').trim();
    const rawLabel = decodeHtml(m[2] || '');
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

  const genres = mapGenres(genreRaw, isAdult);
  const categories = isAdult ? ['RepackLab', 'Adulto 18+'] : ['RepackLab', 'Lançamentos'];
  const tags = isAdult
    ? ['RepackLab', 'Adulto 18+', 'Pré-Instalado', ...genres.slice(0, 2)]
    : ['RepackLab', 'Pré-Instalado', 'PC Direto', ...genres.slice(0, 2)];

  const baseSlug = makeSlug(String(wpPost.slug || title).replace(/-free-download$/i, ''));
  return {
    id: `repacklab-${postId}`,
    title: title.slice(0, 100),
    slug: `${baseSlug || `repacklab-${postId}`}-repacklab`,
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
    created_at: wpPost.date ? new Date(wpPost.date).toISOString() : new Date().toISOString()
  };
}

async function main() {
  const startPageArg = process.argv.find(a => a.startsWith('--start-page='));
  const pagesArg = process.argv.find(a => a.startsWith('--pages='));
  const filterArg = process.argv.find(a => a.startsWith('--filter='));

  const startPage = startPageArg ? Math.max(1, Number(startPageArg.split('=')[1])) : 1;
  const maxPages = pagesArg ? Math.max(1, Number(pagesArg.split('=')[1])) : 5;
  const filter = filterArg ? filterArg.split('=')[1] : 'all';

  console.log(`🚀 [RepackLab Sync] Iniciando importação em lotes (páginas ${startPage}..${startPage + maxPages - 1}, filtro="${filter}")...`);
  let totalImported = 0;

  for (let p = startPage; p < startPage + maxPages; p++) {
    const qs = new URLSearchParams({ page: String(p), per_page: '20', _embed: '1' });
    if (filter === 'games') {
      qs.set('categories_exclude', `${ADULT_CAT_ID},${EXCLUDED_CATS}`);
    } else if (filter === 'adult') {
      qs.set('categories', String(ADULT_CAT_ID));
    } else {
      qs.set('categories_exclude', EXCLUDED_CATS);
    }

    const res = await fetch(`${REPACKLAB_ORIGIN}/wp-json/wp/v2/posts?${qs.toString()}`, {
      headers: { 'User-Agent': BOT_UA }
    });
    if (!res.ok) {
      console.log(`⚠️ Página ${p} retornou HTTP ${res.status}. Encerrando.`);
      break;
    }

    const posts = await res.json();
    if (!Array.isArray(posts) || posts.length === 0) {
      console.log(`🏁 Página ${p} vazia. Fim do catálogo.`);
      break;
    }

    const batch = [];
    for (const post of posts) {
      const row = await hydrateWpPost(post).catch(() => null);
      if (row) batch.push(row);
    }

    if (batch.length > 0) {
      const { error } = await supabase.from('games').upsert(batch, { onConflict: 'id' });
      if (error) {
        console.error(`❌ Erro Supabase na página ${p}:`, error.message);
      } else {
        totalImported += batch.length;
        console.log(`✅ Página ${p}: ${batch.length} jogos salvos no Supabase (Total até agora: ${totalImported}).`);
      }
    }
  }

  console.log(`🎉 Sincronização RepackLab finalizada! Total processado: ${totalImported} jogos.`);
}

main().catch(err => {
  console.error('Erro fatal no sync-repacklab:', err);
  process.exit(1);
});
