/**
 * scripts/sync-igruha.js
 * Importador em lote (CLI) do catálogo oficial Repack-Igruha (https://repack-igruha.net/en/)
 * diretamente para a tabela 'games' no Supabase, com conversão automática .torrent -> magnet:.
 *
 * Uso:
 *   node scripts/sync-igruha.js                 (importa páginas 1..5 de todos os repacks)
 *   node scripts/sync-igruha.js --start=1 --pages=10 --type=all
 *   node scripts/sync-igruha.js --type=igruha --pages=5
 *   node scripts/sync-igruha.js --type=portable --pages=5
 *   node scripts/sync-igruha.js --type=gog --pages=5
 */

import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://vcegxjfqmufdmyrhufan.supabase.co';
const DEFAULT_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZjZWd4amZxbXVmZG15cmh1ZmFuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEzMjgzOTAsImV4cCI6MjEwNjkwNDM5MH0.t-QVE78O6Clb4KKo8hhb1iXnIxXqhnxZgIoMK3D6Tdw';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || DEFAULT_ANON_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const BOT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const DEFAULT_TRACKERS = [
  'udp://tracker.opentrackr.org:1337/announce',
  'udp://open.stealth.si:80/announce',
  'udp://tracker.torrent.eu.org:451/announce',
  'udp://tracker.bittor.pw:1337/announce',
  'udp://public.popcorn-tracker.org:6969/announce',
  'udp://tracker.dler.org:6969/announce',
  'udp://exodus.desync.com:6969/announce',
  'http://tracker.openbittorrent.com:80/announce'
];

function decodeHtml(html) {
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
    .replace(/\s+/g, ' ')
    .trim();
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function ensureUniqueSlug(base, existingSlugs) {
  const clean = slugify(base) || `igruha-${Date.now()}`;
  let candidate = clean;
  let counter = 2;
  while (existingSlugs.has(candidate)) {
    candidate = `${clean}-${counter++}`;
  }
  existingSlugs.add(candidate);
  return candidate;
}

function formatBytesSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'N/A';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(gb >= 10 ? 1 : 2)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${Math.max(1, Math.round(mb))} MB`;
}

function decodeBencode(buf, offset = 0) {
  if (offset >= buf.length) throw new Error('EOF in bencode');
  const ch = buf[offset];
  if (ch === 100) {
    const obj = {};
    let pos = offset + 1;
    let infoStart = -1;
    let infoEnd = -1;
    while (pos < buf.length && buf[pos] !== 101) {
      const kRes = decodeBencode(buf, pos);
      const key = Buffer.isBuffer(kRes.val) ? kRes.val.toString('utf8') : String(kRes.val);
      pos = kRes.next;
      if (key === 'info') infoStart = pos;
      const vRes = decodeBencode(buf, pos);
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
    const arr = [];
    let pos = offset + 1;
    while (pos < buf.length && buf[pos] !== 101) {
      const res = decodeBencode(buf, pos);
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

function buildMagnetFromTorrentBuffer(buf, fallbackTitle) {
  try {
    if (!buf || buf.length < 32 || buf[0] !== 100) return null;
    const parsed = decodeBencode(buf, 0);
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

    const trackers = new Set(DEFAULT_TRACKERS);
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
      torrentSize: formatBytesSize(totalBytes)
    };
  } catch {
    return null;
  }
}

function normalizeEnUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim(), 'https://repack-igruha.net');
    if (u.hostname !== 'repack-igruha.net' && u.hostname !== 'www.repack-igruha.net') return null;
    const cleanPath = u.pathname.startsWith('/en/') ? u.pathname : `/en${u.pathname.startsWith('/') ? '' : '/'}${u.pathname}`;
    if (!/^\/en\/(\d+)-([a-z0-9-]+)\.html$/i.test(cleanPath)) return null;
    return `https://repack-igruha.net${cleanPath}`;
  } catch {
    return null;
  }
}

function isAdultContent(text) {
  const lower = String(text || '').toLowerCase();
  return (
    lower.includes('/jeroticheskie/') ||
    /\b(hentai|eroge|erotic|porn|nsfw|xxx|adult only|18\+|эротика|хентай)\b/i.test(lower)
  );
}

function mapGenres(raw) {
  const lower = String(raw || '').toLowerCase();
  const list = [];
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

function parseCatalogHtml(html) {
  const cards = [];
  const seen = new Set();
  const linkRegex = /<a[^>]+href="(https:\/\/repack-igruha\.net\/(?:en\/)?(\d+-[a-z0-9-]+)\.html)"[^>]*>([\s\S]{0,900}?)<\/a>/gi;
  for (const m of html.matchAll(linkRegex)) {
    const enUrl = normalizeEnUrl(m[1]);
    if (!enUrl || seen.has(enUrl)) continue;
    const idMatch = enUrl.match(/\/en\/(\d+)-/i);
    if (!idMatch?.[1]) continue;
    seen.add(enUrl);
    cards.push({ postId: idMatch[1], url: enUrl });
  }
  return cards;
}

async function hydratePostRow(enUrl, existingIds, existingSlugs) {
  const idMatch = enUrl.match(/\/en\/(\d+)-([a-z0-9-]+)\.html$/i);
  if (!idMatch) return { status: 'invalid' };
  const postId = idMatch[1];
  const baseSlug = slugify(idMatch[2] || postId);
  const gameId = `igruha-${postId}`;
  if (existingIds.has(gameId)) return { status: 'exists' };

  const res = await fetch(enUrl, {
    headers: { 'User-Agent': BOT_UA, 'Accept-Language': 'en-US,en;q=0.9' },
    signal: AbortSignal.timeout(10000)
  });
  if (!res.ok) return { status: 'http_error' };
  const html = await res.text();
  const speedbarBlock = html.match(/class="speedbar"[\s\S]{0,600}/i)?.[0] || '';
  const genreLine = html.match(/Genre:\s*[^<\n]+/i)?.[0] || '';
  const metaDescPre = html.match(/<meta[^>]+name="description"[^>]+content="([^"]+)"/i)?.[1] || '';
  const h1Raw = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '';
  if (isAdultContent(`${speedbarBlock} ${genreLine} ${metaDescPre} ${h1Raw}`)) return { status: 'filtered' };

  const title = decodeHtml(h1Raw.replace(/<[^>]+>/g, ' '))
    .replace(/\b(download|free|torrent|repack)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!title) return { status: 'no_title' };

  const dlMatch = html.match(/index\.php\?do=download&(?:amp;)?id=(\d+)/i);
  if (!dlMatch?.[1]) return { status: 'no_dl' };
  const torrentFileUrl = `https://repack-igruha.net/index.php?do=download&id=${dlMatch[1]}`;

  const torRes = await fetch(torrentFileUrl, {
    headers: { 'User-Agent': BOT_UA, Referer: enUrl },
    signal: AbortSignal.timeout(10000)
  });
  if (!torRes.ok) return { status: 'dl_error' };
  const ctype = (torRes.headers.get('content-type') || '').toLowerCase();
  const torBuf = Buffer.from(await torRes.arrayBuffer());
  if (!ctype.includes('bittorrent') && torBuf[0] !== 100) return { status: 'unreleased' };

  const magnetInfo = buildMagnetFromTorrentBuffer(torBuf, title);
  if (!magnetInfo) return { status: 'bad_torrent' };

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
  const genres = mapGenres(decodeHtml(html.match(/Genre:\s*([^<\n]+)/i)?.[1] || 'Action, Adventure'));
  const developer = decodeHtml(html.match(/Developer:\s*([^<\n]+)/i)?.[1] || 'PC Game Studio').slice(0, 60);
  const publisher = decodeHtml(html.match(/Publisher:\s*([^<\n]+)/i)?.[1] || developer).slice(0, 60);

  const razmerRaw = decodeHtml(html.match(/<div class="razmerep">([\s\S]*?)<\/div>/i)?.[1] || '');
  const pageSizeMatch = razmerRaw.match(/Size:\s*([0-9.,]+\s*(?:GB|MB))/i);
  const sizeLabel = pageSizeMatch?.[1]?.toUpperCase() || magnetInfo.torrentSize;

  const inferredType =
    /\/gog\/|\bgog\b/i.test(`${speedbarBlock} ${razmerRaw}`)
      ? 'gog'
      : /\/bez-ustanovki\/|\bportable\b/i.test(`${speedbarBlock} ${razmerRaw}`)
      ? 'portable'
      : 'repack';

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

  const uniqueSlug = ensureUniqueSlug(`${baseSlug}-igruha`, existingSlugs);
  existingIds.add(gameId);

  const description =
    (cleanFullText.length >= 40 ? cleanFullText.slice(0, 520) : '') ||
    metaDesc ||
    `${title} — versão ${typeLabelMap[inferredType]} para PC disponível via Repack-Igruha com link Magnet e arquivo .torrent direto.`;

  return {
    status: 'ok',
    row: {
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
      version: repackMode.slice(0, 60) || typeLabelMap[inferredType],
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
      created_at: new Date().toISOString()
    }
  };
}

function getArg(name, fallback) {
  const found = process.argv.find(a => a.startsWith(`--${name}=`));
  return found ? found.split('=')[1] : fallback;
}

async function main() {
  const startPage = Math.max(1, Number(getArg('start', '1')) || 1);
  const pagesCount = Math.max(1, Number(getArg('pages', '5')) || 5);
  const filterType = String(getArg('type', 'all'));

  console.log(`🧲 Iniciando importador Repack-Igruha (tipo=${filterType}, páginas=${startPage}..${startPage + pagesCount - 1})...`);

  const existingIds = new Set();
  const existingSlugs = new Set();
  let igruhaBefore = 0;
  let from = 0;
  while (true) {
    const { data, error } = await supabase.from('games').select('id, slug, repacker').range(from, from + 999);
    if (error) {
      console.error('❌ Erro ao consultar Supabase:', error.message);
      process.exit(1);
    }
    if (!data || data.length === 0) break;
    for (const row of data) {
      if (row.id) existingIds.add(row.id);
      if (row.slug) existingSlugs.add(row.slug);
      if (row.repacker === 'Repack-Igruha') igruhaBefore++;
    }
    if (data.length < 1000) break;
    from += 1000;
  }

  console.log(`📊 Já existem ${igruhaBefore} jogos do Repack-Igruha no banco (${existingIds.size} no total).`);

  let totalImported = 0;
  let totalSkipped = 0;

  for (let p = startPage; p < startPage + pagesCount; p++) {
    let pageUrl = p === 1 ? 'https://repack-igruha.net/en/' : `https://repack-igruha.net/en/page/${p}/`;
    if (filterType === 'igruha' || filterType === 'repack') {
      pageUrl = p === 1 ? 'https://repack-igruha.net/en/repack-ot-igruha/' : `https://repack-igruha.net/en/repack-ot-igruha/page/${p}/`;
    } else if (filterType === 'portable') {
      pageUrl = p === 1 ? 'https://repack-igruha.net/en/bez-ustanovki/' : `https://repack-igruha.net/en/bez-ustanovki/page/${p}/`;
    } else if (filterType === 'gog') {
      pageUrl = p === 1 ? 'https://repack-igruha.net/en/gog/' : `https://repack-igruha.net/en/gog/page/${p}/`;
    }

    console.log(`\n📄 Lendo página ${p}: ${pageUrl}`);
    const res = await fetch(pageUrl, {
      headers: { 'User-Agent': BOT_UA, 'Accept-Language': 'en-US,en;q=0.9' },
      signal: AbortSignal.timeout(12000)
    });
    if (!res.ok) {
      console.warn(`⚠️ HTTP ${res.status} na página ${p}, pulando.`);
      continue;
    }

    const html = await res.text();
    const cards = parseCatalogHtml(html);
    if (cards.length === 0) {
      console.log('🏁 Nenhum card encontrado nesta página, encerrando.');
      break;
    }

    const batchRows = [];
    for (const card of cards) {
      if (existingIds.has(`igruha-${card.postId}`)) {
        totalSkipped++;
        continue;
      }
      const result = await hydratePostRow(card.url, existingIds, existingSlugs).catch(() => ({ status: 'error' }));
      if (result.status === 'ok' && result.row) {
        batchRows.push(result.row);
        console.log(`  ✅ ${result.row.title} (${result.row.repack_size})`);
      } else {
        totalSkipped++;
      }
      await new Promise(r => setTimeout(r, 120));
    }

    if (batchRows.length > 0) {
      const { error } = await supabase.from('games').upsert(batchRows, { onConflict: 'id' });
      if (error) {
        console.error(`  ❌ Erro ao salvar lote da página ${p}:`, error.message);
      } else {
        totalImported += batchRows.length;
        console.log(`  💾 Salvos ${batchRows.length} jogos no Supabase.`);
      }
    }
  }

  console.log(`\n🎉 Finalizado! Novos importados: ${totalImported} | Ignorados/Já existentes: ${totalSkipped}.`);
}

if (process.argv[1] && process.argv[1].endsWith('sync-igruha.js')) {
  main();
}
