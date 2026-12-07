/**
 * scripts/sync-dos-games.js
 * Importador completo e retomável de TODOS os jogos jogáveis de MS-DOS do acervo dos.games
 * diretamente para a tabela 'games' no Supabase.
 *
 * Uso:
 *   node scripts/sync-dos-games.js              (rápido: importa todo o catálogo jogável de uma vez)
 *   node scripts/sync-dos-games.js --hydrate    (detalhado: também busca descrição/screenshots de cada jogo)
 */

import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://vcegxjfqmufdmyrhufan.supabase.co';
const DEFAULT_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZjZWd4amZxbXVmZG15cmh1ZmFuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEzMjgzOTAsImV4cCI6MjEwNjkwNDM5MH0.t-QVE78O6Clb4KKo8hhb1iXnIxXqhnxZgIoMK3D6Tdw';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || DEFAULT_ANON_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const BOT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) VortexGamesBot/1.0';
const FALLBACK_COVER = 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=800&q=80';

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

function ensureUniqueSlug(base, suffix, existingSlugs) {
  const clean = slugify(base) || `dos-game-${Date.now()}`;
  let candidate = clean;
  let counter = 2;
  while (existingSlugs.has(candidate)) {
    candidate = `${clean}-${suffix}-${counter++}`;
  }
  existingSlugs.add(candidate);
  return candidate;
}

function mapGenres(raw) {
  const text = String(raw || '').toLowerCase();
  const list = [];
  if (/action|ação|beat|platform|arcade|fight|shoot|shmup/.test(text)) list.push('Ação');
  if (/fps|first.?person|doom|quake|wolfenstein|duke/.test(text)) list.push('FPS');
  if (/rpg|role.?play|dungeon|quest|ultima|wizardry|might/.test(text)) list.push('RPG');
  if (/adventure|aventura|point|click|lucas|sierra|monkey|king/.test(text)) list.push('Aventura');
  if (/strategy|estrat[eé]gia|tactic|wargame|rts|civilization|sim|tycoon|management/.test(text)) list.push('Estratégia');
  if (/racing|corrida|rally|formula|f1|car|drive|moto|stunts/.test(text)) list.push('Corrida');
  if (/sport|esporte|soccer|football|fifa|basket|golf|tennis|boxing|hockey|baseball/.test(text)) list.push('Esportes');
  if (/horror|terror|blood|alone in the dark|zombie/.test(text)) list.push('Terror');
  if (/puzzle|board|card|chess|tetris|mahjong|trivia|educational/.test(text)) list.push('Puzzle');
  if (/simulat|flight|space|wing commander|mech|pinball/.test(text)) list.push('Simulação');
  if (list.length === 0) list.push('Ação');
  return [...new Set(list)].slice(0, 3);
}

function parseCatalogPage(html) {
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
      : FALLBACK_COVER;
    const metaRaw = decodeHtml(body.match(/font-mono tracking-tight[^>]*>([^<]+)</)?.[1] || '');
    const releaseYear = Number(metaRaw.match(/\b(19\d{2}|20\d{2})\b/)?.[1] || 1993);
    const genreRaw = metaRaw.split('·')[1]?.trim() || 'Action';
    cards.push({ rawSlug, title, coverUrl, releaseYear, genreRaw });
  }
  return cards;
}

async function fetchAllPlayableCards() {
  const allCards = [];
  const seenSlugs = new Set();
  const seenPageSignatures = new Set();
  const maxHardPages = 120;
  const concurrency = 6;
  let page = 1;
  let finished = false;

  while (!finished && page <= maxHardPages) {
    const batchPages = [];
    for (let i = 0; i < concurrency && page + i <= maxHardPages; i++) {
      batchPages.push(page + i);
    }

    const results = await Promise.all(
      batchPages.map(async p => {
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            const res = await fetch(`https://dos.games/catalog?playable=1&page=${p}`, {
              headers: { 'User-Agent': BOT_UA, Accept: 'text/html,application/xhtml+xml' },
              signal: AbortSignal.timeout(12000)
            });
            if (!res.ok) continue;
            const html = await res.text();
            return { p, cards: parseCatalogPage(html) };
          } catch {
            await new Promise(r => setTimeout(r, 300));
          }
        }
        return { p, cards: [] };
      })
    );

    results.sort((a, b) => a.p - b.p);
    for (const { p, cards } of results) {
      if (cards.length === 0) {
        finished = true;
        break;
      }
      const sig = `${cards[0].rawSlug}|${cards[cards.length - 1].rawSlug}|${cards.length}`;
      if (seenPageSignatures.has(sig)) {
        finished = true;
        break;
      }
      seenPageSignatures.add(sig);

      let addedThisPage = 0;
      for (const c of cards) {
        if (!seenSlugs.has(c.rawSlug)) {
          seenSlugs.add(c.rawSlug);
          allCards.push(c);
          addedThisPage++;
        }
      }
      if (cards.length < 60 || addedThisPage === 0) {
        finished = true;
        break;
      }
      if (p % 10 === 0) {
        console.log(`📄 Página ${p} lida — ${allCards.length} jogos únicos encontrados até agora...`);
      }
    }
    page += concurrency;
  }

  return allCards;
}

async function buildRow(card, existingIds, existingSlugs, hydrate) {
  const { rawSlug, title, coverUrl, releaseYear, genreRaw } = card;
  const gameId = `dos-${rawSlug.slice(0, 48)}`;
  let description = `${title} (${releaseYear}) — clássico MS-DOS preservado no acervo dos.games, pronto para jogar online no navegador ou baixar pacote .ZIP para DOSBox.`;
  let developer = 'Clássico MS-DOS';
  let publisher = 'dos.games Archive';
  let screenshots = [coverUrl];
  let sizeLabel = '2.5 MB';
  let playableZipOk = true;

  if (hydrate) {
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
  }

  const genres = mapGenres(`${title} ${genreRaw}`);
  const uniqueSlug = ensureUniqueSlug(`${rawSlug}-dos`, 'dos', existingSlugs);
  existingIds.add(gameId);

  const downloadLinks = [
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

  const createdAtIso = new Date(
    Date.UTC(Math.max(1985, Math.min(2005, releaseYear)), 0, 1)
  ).toISOString();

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

async function main() {
  const hydrate = process.argv.includes('--hydrate');
  console.log(`👾 Iniciando importação completa do dos.games (modo: ${hydrate ? 'detalhado' : 'rápido'})...`);

  const existingIds = new Set();
  const existingSlugs = new Set();
  let dosBefore = 0;
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from('games')
      .select('id, slug, repacker')
      .range(from, from + 999);
    if (error) {
      console.error('❌ Erro ao ler banco Supabase:', error.message);
      process.exit(1);
    }
    if (!data || data.length === 0) break;
    for (const row of data) {
      if (row.id) existingIds.add(row.id);
      if (row.slug) existingSlugs.add(row.slug);
      if (row.repacker === 'dos.games (MS-DOS)') dosBefore++;
    }
    if (data.length < 1000) break;
    from += 1000;
  }

  console.log(`📊 Já existentes no Supabase: ${dosBefore} jogos do dos.games (${existingIds.size} no total).`);
  const allCards = await fetchAllPlayableCards();
  console.log(`🎮 Total encontrado no catálogo jogável do dos.games: ${allCards.length} jogos.`);

  const missingCards = [];
  const batchIds = new Set(existingIds);
  for (const card of allCards) {
    const id = `dos-${card.rawSlug.slice(0, 48)}`;
    if (batchIds.has(id)) continue;
    batchIds.add(id);
    missingCards.push(card);
  }

  console.log(`➕ Faltando importar: ${missingCards.length} jogos.`);
  if (missingCards.length === 0) {
    console.log('✅ Catálogo jogável do dos.games já está 100% importado!');
    return;
  }

  const chunkSize = hydrate ? 20 : 100;
  let inserted = 0;
  let failed = 0;

  for (let i = 0; i < missingCards.length; i += chunkSize) {
    const slice = missingCards.slice(i, i + chunkSize);
    const rows = hydrate
      ? await Promise.all(slice.map(c => buildRow(c, existingIds, existingSlugs, true)))
      : await Promise.all(slice.map(c => buildRow(c, existingIds, existingSlugs, false)));

    const { error } = await supabase.from('games').upsert(rows, { onConflict: 'id' });
    if (error) {
      console.warn(`⚠️ Lote ${i + 1}-${i + rows.length} falhou (${error.message}), tentando individualmente...`);
      for (const row of rows) {
        const { error: singleErr } = await supabase.from('games').upsert(row, { onConflict: 'id' });
        if (singleErr) {
          failed++;
          if (failed <= 5) console.error(`   ❌ ${row.id}: ${singleErr.message}`);
        } else {
          inserted++;
        }
      }
    } else {
      inserted += rows.length;
    }

    if ((i + chunkSize) % 500 === 0 || i + chunkSize >= missingCards.length) {
      console.log(`⬆️ Progresso: ${Math.min(i + chunkSize, missingCards.length)}/${missingCards.length} (inseridos: ${inserted}, falhas: ${failed})`);
    }
  }

  const { count: dosAfter } = await supabase
    .from('games')
    .select('*', { count: 'exact', head: true })
    .eq('repacker', 'dos.games (MS-DOS)');

  console.log(`🎉 Concluído! Inseridos agora: ${inserted} | Falhas: ${failed} | Total dos.games no Supabase: ${dosAfter}`);
}

main().catch(err => {
  console.error('❌ Erro fatal:', err);
  process.exit(1);
});
