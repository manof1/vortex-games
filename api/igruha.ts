import crypto from 'crypto';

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
    .replace(/&trade;/gi, '™')
    .replace(/&reg;/gi, '®')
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

function formatBytesSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'N/A';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(gb >= 10 ? 1 : 2)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${Math.max(1, Math.round(mb))} MB`;
}

function decodeBencode(buf: Buffer, offset = 0): { val: any; next: number; infoSlice: Buffer | null } {
  if (offset >= buf.length) throw new Error('EOF in bencode');
  const ch = buf[offset];
  if (ch === 100) {
    // 'd'
    const obj: Record<string, any> = {};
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
    // 'l'
    const arr: any[] = [];
    let pos = offset + 1;
    while (pos < buf.length && buf[pos] !== 101) {
      const res = decodeBencode(buf, pos);
      arr.push(res.val);
      pos = res.next;
    }
    return { val: arr, next: pos + 1, infoSlice: null };
  }
  if (ch === 105) {
    // 'i'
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

function buildMagnetFromTorrentBuffer(buf: Buffer, fallbackTitle: string): {
  magnetUrl: string;
  infoHash: string;
  torrentSize: string;
  torrentName: string;
} | null {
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
      for (const f of infoObj.files) {
        totalBytes += Number(f?.length || 0);
      }
    } else {
      totalBytes = Number(infoObj.length || 0);
    }

    const trackers = new Set<string>(DEFAULT_TRACKERS);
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
    const trParams = Array.from(trackers)
      .slice(0, 10)
      .map(t => `&tr=${encodeURIComponent(t)}`)
      .join('');

    return {
      magnetUrl: `magnet:?xt=urn:btih:${infoHash}&dn=${dn}${trParams}`,
      infoHash,
      torrentSize: formatBytesSize(totalBytes),
      torrentName
    };
  } catch {
    return null;
  }
}

async function fetchIgruhaWithRetry(url: string, headers: Record<string, string>, timeoutMs = 18000): Promise<Response> {
  const defaultHeaders: Record<string, string> = {
    'User-Agent': BOT_UA,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7',
    'Accept-Language': 'en-US,en;q=0.9',
    ...headers
  };
  let lastErr: any;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await fetch(url, {
        headers: defaultHeaders,
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch (err) {
      lastErr = err;
      if (attempt === 0) {
        await new Promise(r => setTimeout(r, 400));
      }
    }
  }
  throw lastErr || new Error('Falha de rede ao consultar Repack-Igruha.');
}

function isAdultIgruha(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('/jeroticheskie/') ||
    /\b(hentai|eroge|erotic|porn|nsfw|xxx|adult only|18\+|эротика|хентай)\b/i.test(lower)
  );
}

function mapIgruhaGenres(raw: string): string[] {
  const lower = raw.toLowerCase();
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

function normalizeEnIgruhaUrl(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim(), 'https://repack-igruha.net');
    if (u.hostname !== 'repack-igruha.net' && u.hostname !== 'www.repack-igruha.net') {
      return null;
    }
    const cleanPath = u.pathname.startsWith('/en/') ? u.pathname : `/en${u.pathname.startsWith('/') ? '' : '/'}${u.pathname}`;
    if (!/^\/en\/\d+-[a-z0-9-]+\.html$/i.test(cleanPath)) return null;
    return `https://repack-igruha.net${cleanPath}`;
  } catch {
    return null;
  }
}

function extractCleanIgruhaScreenshots(html: string): string[] {
  const ssBlock = html.match(/<div class="item-screenstop">([\s\S]*?)(?:<div class="sect|<div id="dle-comments|$)/i)?.[1] || '';
  if (ssBlock) {
    const highslide = [...ssBlock.matchAll(/<a[^>]+href="(https:\/\/repack-igruha\.net\/uploads\/posts\/[^"]+)"[^>]*class="highslide"/gi)]
      .map(m => m[1].replace(/\|--.*$/, '').trim())
      .filter(u => u && !u.includes('/thumbs/'));
    if (highslide.length > 0) {
      return [...new Set(highslide)].slice(0, 6);
    }
  }
  const fullArea = html.match(/<div class="full-text[^"]*">([\s\S]*?)<div class="sect__title sect__header sect--new"/i)?.[1] || '';
  return [...new Set(
    [...fullArea.matchAll(/https:\/\/repack-igruha\.net\/uploads\/posts\/[^"'\s<>|]+(?:screenshot|ss_)[^"'\s<>|]+/gi)]
      .map(m => m[0].replace(/\|--.*$/, '').trim())
      .filter(u => !u.includes('/thumbs/'))
  )].slice(0, 6);
}

function parseCatalogHtml(html: string) {
  const cards: Array<{
    postId: string;
    url: string;
    title: string;
    coverUrl: string;
    sizeLabel: string;
  }> = [];
  const seenUrls = new Set<string>();

  const linkImgRegex = /<a[^>]+href="(https:\/\/repack-igruha\.net\/(?:en\/)?(\d+-[a-z0-9-]+)\.html)"[^>]*>([\s\S]{0,900}?)<\/a>/gi;
  const metaMap = new Map<string, { title?: string; coverUrl?: string; sizeLabel?: string }>();

  for (const m of html.matchAll(linkImgRegex)) {
    const enUrl = normalizeEnIgruhaUrl(m[1]);
    const postKey = m[2];
    if (!enUrl || !postKey) continue;

    const body = m[3] || '';
    const existing = metaMap.get(enUrl) || {};

    const imgMatch =
      body.match(/(?:data-src|src)="((?:https:\/\/repack-igruha\.net)?\/uploads\/posts\/[^"]+)"/i);
    if (imgMatch?.[1] && !existing.coverUrl) {
      existing.coverUrl = imgMatch[1].startsWith('http')
        ? imgMatch[1]
        : `https://repack-igruha.net${imgMatch[1]}`;
    }

    const altMatch = body.match(/(?:alt|title)="([^"]+)"/i);
    const plainText = decodeHtml(body.replace(/<[^>]+>/g, ' '));
    const sizeMatch = plainText.match(/\b(\d+(?:[.,]\d+)?\s*(?:GB|MB))\b/i);

    if (sizeMatch?.[1] && !existing.sizeLabel) {
      existing.sizeLabel = sizeMatch[1].toUpperCase();
    } else if (altMatch?.[1] && !existing.title) {
      existing.title = decodeHtml(altMatch[1]);
    } else if (plainText && plainText.length >= 2 && !/^\d+(?:[.,]\d+)?\s*(?:GB|MB)$/i.test(plainText)) {
      if (!existing.title) existing.title = plainText;
    }

    metaMap.set(enUrl, existing);
  }

  for (const [enUrl, info] of metaMap.entries()) {
    if (seenUrls.has(enUrl) || !info.title || !info.coverUrl) continue;
    if (isAdultIgruha(`${enUrl} ${info.title}`)) continue;
    seenUrls.add(enUrl);
    const idMatch = enUrl.match(/\/en\/(\d+)-([a-z0-9-]+)\.html$/i);
    const postId = idMatch?.[1] || makeSlug(info.title);
    cards.push({
      postId,
      url: enUrl,
      title: info.title,
      coverUrl: info.coverUrl,
      sizeLabel: info.sizeLabel || 'N/A'
    });
  }

  const pageNums = [...html.matchAll(/\/page\/(\d+)\//g)].map(m => Number(m[1]));
  const totalPages = Math.max(1, ...pageNums);

  return { cards, totalPages };
}

async function fetchAndHydrateIgruhaDetail(rawUrl: string) {
  const enUrl = normalizeEnIgruhaUrl(rawUrl);
  if (!enUrl) {
    throw new Error('URL inválida do Repack-Igruha.');
  }

  const res = await fetchIgruhaWithRetry(enUrl, {}, 18000);
  if (!res.ok) {
    throw new Error(`Falha ao abrir página do jogo (HTTP ${res.status}).`);
  }
  const html = await res.text();

  const speedbarBlock = html.match(/class="speedbar"[\s\S]{0,600}/i)?.[0] || '';
  const genreLine = html.match(/Genre:\s*[^<\n]+/i)?.[0] || '';
  const metaDescPre = html.match(/<meta[^>]+name="description"[^>]+content="([^"]+)"/i)?.[1] || '';
  const h1Raw = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '';
  if (isAdultIgruha(`${speedbarBlock} ${genreLine} ${metaDescPre} ${h1Raw}`)) {
    throw new Error('Item ignorado (conteúdo adulto +18 filtrado automaticamente).');
  }

  const title = decodeHtml(h1Raw.replace(/<[^>]+>/g, ' '))
    .replace(/\b(download|free|torrent|repack)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!title) {
    throw new Error('Título do jogo não encontrado.');
  }

  const dlMatch = html.match(/index\.php\?do=download&(?:amp;)?id=(\d+)/i);
  if (!dlMatch?.[1]) {
    throw new Error('Nenhum link de download .torrent disponível para este título.');
  }
  const downloadId = dlMatch[1];
  const torrentFileUrl = `https://repack-igruha.net/index.php?do=download&id=${downloadId}`;

  const torRes = await fetchIgruhaWithRetry(torrentFileUrl, { Referer: enUrl, Accept: '*/*' }, 16000);
  if (!torRes.ok) {
    throw new Error(`Falha ao baixar .torrent (HTTP ${torRes.status}).`);
  }
  const ctype = (torRes.headers.get('content-type') || '').toLowerCase();
  const torBuf = Buffer.from(await torRes.arrayBuffer());
  if (!ctype.includes('bittorrent') && torBuf[0] !== 100) {
    throw new Error('Este título ainda não possui arquivo .torrent liberado (em breve / pré-lançamento).');
  }

  const magnetInfo = buildMagnetFromTorrentBuffer(torBuf, title);
  if (!magnetInfo) {
    throw new Error('Arquivo .torrent inválido ou corrompido.');
  }

  const ogImg = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i)?.[1] || '';
  const coverUrl = ogImg.startsWith('http')
    ? ogImg
    : ogImg.startsWith('/')
    ? `https://repack-igruha.net${ogImg}`
    : 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=800&q=80';

  const metaDesc = decodeHtml(
    html.match(/<meta[^>]+name="description"[^>]+content="([^"]+)"/i)?.[1] || ''
  );
  const fullTextBlock = html.match(/<div class="full-text[^"]*">([\s\S]*?)<\/div>/i)?.[1] || '';
  const cleanFullText = decodeHtml(fullTextBlock.replace(/<[^>]+>/g, ' '))
    .replace(/So,?\s*hurry up and download[^.]+TorrentIgruha\.?/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  const releaseMatch = html.match(/Release date:\s*([^<\n]+)/i);
  const releaseStr = decodeHtml(releaseMatch?.[1] || '');
  const yearMatch = releaseStr.match(/\b(19\d{2}|20\d{2})\b/);
  const releaseYear = Number(yearMatch?.[1] || new Date().getUTCFullYear());

  const genreMatch = html.match(/Genre:\s*([^<\n]+)/i);
  const genres = mapIgruhaGenres(decodeHtml(genreMatch?.[1] || 'Action, Adventure'));

  const devMatch = html.match(/Developer:\s*([^<\n]+)/i);
  const pubMatch = html.match(/Publisher:\s*([^<\n]+)/i);
  const developer = decodeHtml(devMatch?.[1] || 'PC Game Studio').slice(0, 60);
  const publisher = decodeHtml(pubMatch?.[1] || developer).slice(0, 60);

  const razmerRaw = decodeHtml(html.match(/<div class="razmerep">([\s\S]*?)<\/div>/i)?.[1] || '');
  const pageSizeMatch = razmerRaw.match(/Size:\s*([0-9.,]+\s*(?:GB|MB))/i);
  const sizeLabel = pageSizeMatch?.[1]?.toUpperCase() || magnetInfo.torrentSize;

  const inferredType: 'repack' | 'portable' | 'gog' =
    /\/gog\/|\bgog\b/i.test(`${speedbarBlock} ${razmerRaw}`)
      ? 'gog'
      : /\/bez-ustanovki\/|\b(portable|archive|folder|no installation|bez[\s-]?ustanovki)\b|без установки/i.test(`${speedbarBlock} ${razmerRaw}`)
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

  const shots = extractCleanIgruhaScreenshots(html);
  const trailerYoutubeId =
    html.match(/<div class="youtube"[^>]+id="([A-Za-z0-9_-]{8,15})"/i)?.[1] || undefined;

  const urlMatch = enUrl.match(/\/en\/(\d+)-([a-z0-9-]+)\.html$/i);
  const postId = urlMatch?.[1] || makeSlug(title);
  const baseSlug = makeSlug(urlMatch?.[2] || title);
  const gameId = `igruha-${postId}`;
  const gameSlug = `${baseSlug || gameId}-igruha`;

  const description =
    (cleanFullText.length >= 40 ? cleanFullText.slice(0, 520) : '') ||
    metaDesc ||
    `${title} — versão ${typeLabelMap[inferredType]} para PC disponível via Repack-Igruha com link Magnet e arquivo .torrent direto.`;

  return {
    id: gameId,
    title: title.slice(0, 100),
    slug: gameSlug,
    coverUrl,
    bannerUrl: shots[0] || coverUrl,
    shortDescription: description.slice(0, 180) + (description.length > 180 ? '...' : ''),
    description,
    genres,
    categories: typeCategoryMap[inferredType],
    releaseYear,
    releaseDate: releaseStr || String(releaseYear),
    developer,
    publisher,
    repackInfo: {
      repacker: 'Repack-Igruha',
      version: repackMode.slice(0, 60) || typeLabelMap[inferredType],
      repackSize: sizeLabel,
      originalSize: magnetInfo.torrentSize !== 'N/A' ? magnetInfo.torrentSize : sizeLabel,
      crackStatus: inferredType === 'gog' || inferredType === 'portable' ? 'DRM Free' : 'Crackeado',
      crackGroup: inferredType === 'gog' ? 'GOG' : 'Repack-Igruha'
    },
    downloadLinks: [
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
    systemRequirements: {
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
    rating: 0,
    totalVotes: 0,
    screenshots: shots.length > 0 ? shots : [coverUrl],
    trailerYoutubeId,
    tags: ['Repack-Igruha', inferredType.toUpperCase(), 'Torrent PC', 'Magnet', ...genres.slice(0, 2)],
    downloadsCount: 0,
    viewsCount: 0,
    createdAt: new Date().toISOString(),
    hasPtBrAudio: false,
    hasPtBrSubs: false,
    hasPcTorrent: true,
    hasPkgFormat: false,
    sourceOrigin: 'Repack-Igruha',
    originalTrackerUrl: enUrl,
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
      const searchUrl = `https://repack-igruha.net/engine/ajax/controller.php?mod=livesearch&q=${encodeURIComponent(q)}&en=1`;
      const sRes = await fetchIgruhaWithRetry(searchUrl, { Accept: 'application/json' }, 14000);
      if (!sRes.ok) {
        return res.status(502).json({ error: `Busca no Repack-Igruha retornou HTTP ${sRes.status}` });
      }
      const rawJson: any = await sRes.json();
      const rawItems = Array.isArray(rawJson?.items) ? rawJson.items : [];
      const items = rawItems
        .map((it: any) => {
          const enUrl = normalizeEnIgruhaUrl(String(it?.u || ''));
          if (!enUrl) return null;
          const decodedTitle = decodeHtml(String(it?.t || ''));
          if (isAdultIgruha(`${enUrl} ${decodedTitle}`)) return null;
          const idMatch = enUrl.match(/\/en\/(\d+)-/i);
          return {
            postId: idMatch?.[1] || makeSlug(decodedTitle),
            url: enUrl,
            title: decodedTitle,
            coverUrl: String(it?.p || ''),
            sizeLabel: String(it?.s || 'N/A'),
            year: it?.y ? String(it.y) : ''
          };
        })
        .filter(Boolean);

      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
      return res.status(200).json({ items });
    }

    if (action === 'import') {
      const targetUrl = String(req.query.url || '').trim();
      const game = await fetchAndHydrateIgruhaDetail(targetUrl);
      res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=3600, stale-while-revalidate=86400');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      return res.status(200).json({ game });
    }

    // Default: browse /en/ catalog pages
    const page = Math.max(1, Math.min(400, Number(req.query.page || 1) || 1));
    const filterType = String(req.query.type || 'all');
    let targetUrl = page === 1 ? 'https://repack-igruha.net/en/' : `https://repack-igruha.net/en/page/${page}/`;
    if (filterType === 'igruha' || filterType === 'repack') {
      targetUrl = page === 1
        ? 'https://repack-igruha.net/en/repack-ot-igruha/'
        : `https://repack-igruha.net/en/repack-ot-igruha/page/${page}/`;
    } else if (filterType === 'portable') {
      targetUrl = page === 1
        ? 'https://repack-igruha.net/en/bez-ustanovki/'
        : `https://repack-igruha.net/en/bez-ustanovki/page/${page}/`;
    } else if (filterType === 'gog') {
      targetUrl = page === 1
        ? 'https://repack-igruha.net/en/gog/'
        : `https://repack-igruha.net/en/gog/page/${page}/`;
    }

    const pRes = await fetchIgruhaWithRetry(targetUrl, {}, 18000);
    if (!pRes.ok) {
      return res.status(502).json({ error: `Erro ao consultar Repack-Igruha (HTTP ${pRes.status})` });
    }
    const html = await pRes.text();
    const { cards, totalPages } = parseCatalogHtml(html);

    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400');
    res.setHeader('CDN-Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
    return res.status(200).json({
      page,
      totalPages,
      items: cards
    });
  } catch (err: any) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(500).json({ error: err?.message || 'Erro interno no serviço Repack-Igruha.' });
  }
}
