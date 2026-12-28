import { createClient } from '@supabase/supabase-js';

interface VercelRequest {
  method?: string;
  query: Record<string, string | string[] | undefined>;
  body?: any;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  setHeader: (name: string, value: string) => void;
  json: (data: any) => void;
  send?: (body: any) => void;
  end: (chunk?: any) => void;
}

const DEFAULT_SUPABASE_URL = 'https://vcegxjfqmufdmyrhufan.supabase.co';
const DEFAULT_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZjZWd4amZxbXVmZG15cmh1ZmFuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEzMjgzOTAsImV4cCI6MjEwNjkwNDM5MH0.t-QVE78O6Clb4KKo8hhb1iXnIxXqhnxZgIoMK3D6Tdw';

const BOT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) VortexGamesBot/1.0';
const MAX_ROM_BYTES = 160 * 1024 * 1024; // 160 MB safety cap for browser RAM emulation
const ALLOWED_ROM_EXT = /\.(?:zip|7z|sfc|smc|nes|fds|gba|gb|gbc|z64|n64|v64|md|bin|gen|sms|gg|pce|nds|chd|iso|cue|pbp)$/i;
const RETRO_PLATFORMS_FILTER = new Set([
  'SNES',
  'NES',
  'GBA',
  'GB',
  'GBC',
  'N64',
  'NDS',
  'Mega Drive',
  'Master System',
  'Game Gear',
  'PC Engine',
  'PS1',
  'MS-DOS'
]);

function getQueryParam(req: VercelRequest, key: string): string {
  const val = req.query?.[key];
  if (Array.isArray(val)) return String(val[0] || '');
  return typeof val === 'string' ? val : '';
}

function getSupabaseClient() {
  const url =
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    DEFAULT_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    DEFAULT_ANON_KEY;
  return createClient(url, key);
}

function isAllowedArchiveUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host !== 'archive.org' && !host.endsWith('.archive.org')) return null;
    if (!parsed.pathname.startsWith('/download/') && !parsed.pathname.includes('/items/')) {
      return null;
    }
    if (!ALLOWED_ROM_EXT.test(parsed.pathname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function sanitizeText(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function parseScorePayload(row: any) {
  let meta: any = {};
  try {
    meta = JSON.parse(row.content || '{}');
  } catch {
    meta = {};
  }
  const score = Math.max(0, Number(meta.score ?? row.likes ?? 0) || 0);
  const durationSeconds = Math.max(0, Number(meta.durationSeconds || 0) || 0);
  const sessionsCount = Math.max(1, Number(meta.sessionsCount || 1) || 1);
  return {
    id: String(row.id),
    gameId: String(row.game_id),
    gameTitle: sanitizeText(meta.gameTitle || '', 100),
    playerName: sanitizeText(row.author_name || 'Jogador', 32) || 'Jogador',
    playerAvatar: sanitizeText(row.author_avatar || '', 260),
    score,
    durationSeconds,
    sessionsCount,
    platform: sanitizeText(meta.platform || 'Retrô', 24),
    note: sanitizeText(meta.note || '', 80),
    createdAt: row.created_at || new Date().toISOString()
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const action = getQueryParam(req, 'action').trim().toLowerCase();

  // --------------------------------------------------------------------------
  // 0) BUSCA AUTOMÁTICA DE ROM NO-INTRO NO ARCHIVE.ORG PARA JOGOS JÁ DO CATÁLOGO
  // --------------------------------------------------------------------------
  if (action === 'resolve-rom') {
    if (req.method !== 'GET') {
      return res.status(405).json({ error: 'Método não permitido.' });
    }

    const rawTitle = sanitizeText(getQueryParam(req, 'title'), 140);
    const rawPlatform = sanitizeText(getQueryParam(req, 'platform'), 40).toLowerCase();
    if (!rawTitle) {
      return res.status(400).json({ error: 'Título obrigatório.' });
    }

    const collectionMap: Array<{ rx: RegExp; identifier: string }> = [
      { rx: /\b(snes|super nintendo|super famicom)\b/i, identifier: 'ef_nintendo_snes_no-intro_2024-04-20' },
      { rx: /\b(mega drive|megadrive|genesis)\b/i, identifier: 'ef_mega_genesis_no-intro_2024-04-21' },
      { rx: /\b(gba|game boy advance)\b/i, identifier: 'ef_gba_no-intro_2024-02-21' },
      { rx: /\b(n64|nintendo 64)\b/i, identifier: 'ef_nintendo_64_no-intro_2024-02-10' },
      { rx: /\b(nes|nintendo entertainment|famicom)\b/i, identifier: 'ef_nintendo_entertainment_-system_-no-intro_2024-04-23' },
      { rx: /\b(gbc|game boy color|game boy|gb)\b/i, identifier: 'ef_Nintendo_Gameboy_No-Intro_2024-04-23' },
      { rx: /\b(master system|sms)\b/i, identifier: 'ef_sms_No-Intro_2024-03-08' },
      { rx: /\b(game gear)\b/i, identifier: 'ef_sega_game_gear_no-intro_2024-02-21' },
      { rx: /\b(pc engine|turbografx)\b/i, identifier: 'ef_pce_No-Intro_2024' }
    ];

    const matchedCol = collectionMap.find(c => c.rx.test(rawPlatform));
    if (!matchedCol) {
      return res.status(200).json({ found: false, reason: 'Plataforma sem coleção automática online.' });
    }

    try {
      const globalAny = globalThis as any;
      if (!globalAny.__vortexArchiveNoIntroCache) {
        globalAny.__vortexArchiveNoIntroCache = new Map<string, { at: number; items: Array<{ name: string; clean: string; norm: string; size: number }> }>();
      }
      const cache: Map<string, { at: number; items: Array<{ name: string; clean: string; norm: string; size: number }> }> =
        globalAny.__vortexArchiveNoIntroCache;

      const normalizeTitle = (s: string) =>
        s
          .replace(/\.(?:zip|7z|sfc|smc|gba|gb|gbc|z64|n64|nes|md|gen|sms|gg|pce)$/i, '')
          .replace(/\([^)]*\)/g, ' ')
          .replace(/\[[^\]]*\]/g, ' ')
          .replace(/,?\s*the\b/gi, ' ')
          .replace(/\b(?:pt-?br|traducao|tradução|english translation|v\d+(?:\.\d+)?|final|redux|uncensored|improvement|edition|collection)\b/gi, ' ')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, ' ')
          .trim();

      let entry = cache.get(matchedCol.identifier);
      if (!entry || Date.now() - entry.at > 60 * 60 * 1000) {
        const metaRes = await fetch(`https://archive.org/metadata/${matchedCol.identifier}/files`, {
          headers: { 'User-Agent': BOT_UA },
          signal: AbortSignal.timeout(15000)
        });
        if (!metaRes.ok) {
          return res.status(200).json({ found: false });
        }
        const metaJson: any = await metaRes.json();
        const items = (Array.isArray(metaJson?.result) ? metaJson.result : [])
          .filter((f: any) => {
            const name = String(f?.name || '');
            if (!/\.zip$/i.test(name)) return false;
            if (/\((?:Beta|Proto|Sample|Demo|Pirate|Unl|Program|BIOS|Test)\)/i.test(name)) return false;
            return Number(f?.size || 0) >= 8 * 1024;
          })
          .map((f: any) => {
            const name = String(f.name);
            const clean = name.replace(/\.zip$/i, '').replace(/\s*\([^)]*\)/g, '').trim();
            return {
              name,
              clean,
              norm: normalizeTitle(name),
              size: Number(f.size || 0)
            };
          });
        entry = { at: Date.now(), items };
        cache.set(matchedCol.identifier, entry);
      }

      const targetNorm = normalizeTitle(rawTitle);
      const targetTokens = targetNorm.split(' ').filter(t => t.length >= 2);
      let best: { item: (typeof entry.items)[number]; score: number } | null = null;

      for (const item of entry.items) {
        if (!item.norm) continue;
        let score = 0;
        if (item.norm === targetNorm) {
          score = 1000;
        } else if (item.norm.startsWith(targetNorm) || targetNorm.startsWith(item.norm)) {
          score = 450;
        } else if (targetTokens.length > 0) {
          const itemTokens = new Set(item.norm.split(' '));
          let hits = 0;
          for (const tk of targetTokens) {
            if (itemTokens.has(tk)) hits++;
          }
          if (hits === targetTokens.length) {
            score = 300 + hits * 10;
          } else if (targetTokens.length >= 2 && hits >= Math.ceil(targetTokens.length * 0.75)) {
            score = hits * 45;
          }
        }
        if (score > 0) {
          if (/\(USA/i.test(item.name)) score += 35;
          else if (/\(World/i.test(item.name)) score += 25;
          else if (/\(Brazil/i.test(item.name)) score += 20;
          else if (/\(Europe/i.test(item.name)) score += 10;

          if (!best || score > best.score) {
            best = { item, score };
          }
        }
      }

      if (!best || best.score < 120) {
        return res.status(200).json({ found: false });
      }

      const dlUrl = `https://archive.org/download/${matchedCol.identifier}/${best.item.name.split('/').map(encodeURIComponent).join('/')}`;
      const sizeBytes = best.item.size;
      const sizeLabel = sizeBytes < 1048576 ? `${Math.max(1, Math.round(sizeBytes / 1024))} KB` : `${(sizeBytes / 1048576).toFixed(1)} MB`;

      res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      return res.status(200).json({
        found: true,
        url: dlUrl,
        proxyUrl: `/api/retro-games?action=rom&url=${encodeURIComponent(dlUrl)}`,
        fileName: best.item.name,
        matchedTitle: best.item.clean,
        sizeLabel
      });
    } catch {
      return res.status(200).json({ found: false });
    }
  }

  // --------------------------------------------------------------------------
  // 1) STREAM / CHUNKED PROXY DE ROMs DO INTERNET ARCHIVE (SEM CORS / SEM 4.5MB LIMIT)
  // --------------------------------------------------------------------------
  if (action === 'rom') {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return res.status(405).json({ error: 'Método não permitido.' });
    }

    const rawUrl = getQueryParam(req, 'url').trim();
    const targetUrl = isAllowedArchiveUrl(rawUrl);
    if (!targetUrl) {
      return res.status(400).json({ error: 'URL de ROM inválida ou fora da lista confiável (Archive.org).' });
    }

    try {
      const startParam = getQueryParam(req, 'start').trim();
      const endParam = getQueryParam(req, 'end').trim();
      const rawRangeHeader = Array.isArray(req.headers.range) ? req.headers.range[0] : req.headers.range;

      let rangeHeader: string | undefined;
      if (startParam !== '' && endParam !== '' && /^\d+$/.test(startParam) && /^\d+$/.test(endParam)) {
        const s = Number(startParam);
        const e = Number(endParam);
        if (s >= 0 && e >= s && (e - s + 1) <= 4 * 1024 * 1024) {
          rangeHeader = `bytes=${s}-${e}`;
        }
      } else if (rawRangeHeader && /^bytes=\d+-\d+$/.test(rawRangeHeader.trim())) {
        rangeHeader = rawRangeHeader.trim();
      }

      const fetchHeaders: Record<string, string> = {
        'User-Agent': BOT_UA
      };
      if (rangeHeader && req.method !== 'HEAD') {
        fetchHeaders.Range = rangeHeader;
      }

      const upstream = await fetch(targetUrl.toString(), {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        headers: fetchHeaders,
        redirect: 'follow',
        signal: AbortSignal.timeout(30000)
      });

      // Validate redirect destination stays on archive.org
      if (upstream.url) {
        try {
          const finalParsed = new URL(upstream.url);
          const finalHost = finalParsed.hostname.toLowerCase();
          if (finalParsed.protocol !== 'https:' || (finalHost !== 'archive.org' && !finalHost.endsWith('.archive.org'))) {
            return res.status(502).json({ error: 'Redirecionamento externo não permitido.' });
          }
        } catch {
          return res.status(502).json({ error: 'URL final inválida.' });
        }
      }

      if (!upstream.ok && upstream.status !== 206) {
        return res.status(upstream.status === 404 ? 404 : 502).json({
          error: `Arquivo de ROM indisponível no momento (HTTP ${upstream.status}).`
        });
      }

      const contentLengthHeader = upstream.headers.get('content-length');
      const declaredSize = contentLengthHeader ? Number(contentLengthHeader) : 0;
      if (!rangeHeader && declaredSize > MAX_ROM_BYTES) {
        return res.status(413).json({
          error: 'ROM excede o limite de 160 MB suportado para execução direta no navegador.'
        });
      }

      const isZip = targetUrl.pathname.toLowerCase().endsWith('.zip');
      res.setHeader('Content-Type', rangeHeader ? 'application/octet-stream' : (isZip ? 'application/zip' : 'application/octet-stream'));
      res.setHeader('Accept-Ranges', 'bytes');
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) {
        res.setHeader('Content-Range', contentRange);
      }
      if (contentLengthHeader) {
        res.setHeader('Content-Length', contentLengthHeader);
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');

      if (req.method === 'HEAD') {
        return res.status(upstream.status === 206 ? 206 : 200).end();
      }

      const arrayBuffer = await upstream.arrayBuffer();
      if (!rangeHeader && arrayBuffer.byteLength > MAX_ROM_BYTES) {
        return res.status(413).json({ error: 'ROM excede o limite máximo suportado.' });
      }
      const buffer = Buffer.from(arrayBuffer);

      res.status(upstream.status === 206 ? 206 : 200);
      if (typeof res.send === 'function') {
        return res.send(buffer);
      }
      return res.end(buffer);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao carregar ROM do Internet Archive' });
    }
  }

  // --------------------------------------------------------------------------
  // 2) RANKING DE QUEM JOGOU (POR JOGO E HALL DA FAMA GLOBAL)
  // --------------------------------------------------------------------------
  if (action === 'ranking') {
    if (req.method !== 'GET') {
      return res.status(405).json({ error: 'Método não permitido.' });
    }

    const gameId = sanitizeText(getQueryParam(req, 'gameId'), 100);
    const supabase = getSupabaseClient();

    try {
      let scoreQuery = supabase
        .from('comments')
        .select('id, game_id, author_name, author_avatar, author_role, content, likes, created_at')
        .eq('author_role', 'retro_score')
        .order('likes', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(gameId ? 100 : 400);

      if (gameId) {
        scoreQuery = scoreQuery.eq('game_id', gameId);
      }

      const [scoresRes, mostPlayedRes] = await Promise.all([
        scoreQuery,
        supabase
          .from('games')
          .select('id, title, slug, cover_url, categories, release_date, downloads_count, views_count')
          .contains('categories', ['Retrô & Clássicos'])
          .order('downloads_count', { ascending: false })
          .limit(30)
      ]);

      const rawParsedEntries = (scoresRes.data || []).map(parseScorePayload);

      // Deduplicate by (gameId, playerName) keeping best score / most complete session record
      const dedupedByGamePlayer = new Map<string, ReturnType<typeof parseScorePayload>>();
      for (const entry of rawParsedEntries) {
        const dedupeKey = `${entry.gameId}::${entry.playerName.toLowerCase()}`;
        const existing = dedupedByGamePlayer.get(dedupeKey);
        if (!existing) {
          dedupedByGamePlayer.set(dedupeKey, entry);
          continue;
        }
        const isBetter =
          entry.score > existing.score ||
          (entry.score === existing.score && entry.durationSeconds > existing.durationSeconds) ||
          (entry.score === existing.score && entry.durationSeconds === existing.durationSeconds && entry.sessionsCount > existing.sessionsCount) ||
          (entry.score === existing.score && entry.durationSeconds === existing.durationSeconds && entry.sessionsCount === existing.sessionsCount && entry.createdAt > existing.createdAt);

        const merged = isBetter
          ? {
              ...entry,
              durationSeconds: Math.max(entry.durationSeconds, existing.durationSeconds),
              sessionsCount: Math.max(entry.sessionsCount, existing.sessionsCount),
              playerAvatar: entry.playerAvatar || existing.playerAvatar,
              note: entry.note || existing.note
            }
          : {
              ...existing,
              durationSeconds: Math.max(entry.durationSeconds, existing.durationSeconds),
              sessionsCount: Math.max(entry.sessionsCount, existing.sessionsCount),
              playerAvatar: existing.playerAvatar || entry.playerAvatar,
              note: existing.note || entry.note
            };

        dedupedByGamePlayer.set(dedupeKey, merged);
      }

      const parsedEntries = [...dedupedByGamePlayer.values()].sort(
        (a, b) =>
          (b.score - a.score) ||
          (b.durationSeconds - a.durationSeconds) ||
          (b.sessionsCount - a.sessionsCount) ||
          (b.createdAt > a.createdAt ? 1 : -1)
      );

      // Aggregate Hall of Fame per player
      const playerMap = new Map<string, {
        playerName: string;
        playerAvatar: string;
        totalScore: number;
        totalDurationSeconds: number;
        totalSessions: number;
        gamesPlayed: Set<string>;
        bestNote: string;
        lastPlayedAt: string;
      }>();

      for (const item of parsedEntries) {
        const key = item.playerName.toLowerCase();
        const current = playerMap.get(key) || {
          playerName: item.playerName,
          playerAvatar: item.playerAvatar,
          totalScore: 0,
          totalDurationSeconds: 0,
          totalSessions: 0,
          gamesPlayed: new Set<string>(),
          bestNote: item.note,
          lastPlayedAt: item.createdAt
        };
        current.totalScore += item.score;
        current.totalDurationSeconds += item.durationSeconds;
        current.totalSessions += item.sessionsCount;
        current.gamesPlayed.add(item.gameId);
        if (!current.playerAvatar && item.playerAvatar) current.playerAvatar = item.playerAvatar;
        if (!current.bestNote && item.note) current.bestNote = item.note;
        if (item.createdAt > current.lastPlayedAt) current.lastPlayedAt = item.createdAt;
        playerMap.set(key, current);
      }

      const topPlayers = [...playerMap.values()]
        .map(p => ({
          playerName: p.playerName,
          playerAvatar: p.playerAvatar,
          totalScore: p.totalScore,
          totalDurationSeconds: p.totalDurationSeconds,
          totalSessions: p.totalSessions,
          uniqueGamesCount: p.gamesPlayed.size,
          bestNote: p.bestNote,
          lastPlayedAt: p.lastPlayedAt
        }))
        .sort((a, b) => (b.totalScore - a.totalScore) || (b.totalDurationSeconds - a.totalDurationSeconds) || (b.totalSessions - a.totalSessions))
        .slice(0, 25);

      const mostPlayedGames = (mostPlayedRes.data || [])
        .filter((g: any) => {
          const plat = sanitizeText(g.release_date || '', 30);
          return RETRO_PLATFORMS_FILTER.has(plat) || (Array.isArray(g.categories) && g.categories.some((c: string) => RETRO_PLATFORMS_FILTER.has(c)));
        })
        .slice(0, 15)
        .map((g: any) => ({
          id: g.id,
          title: g.title,
          slug: g.slug,
          coverUrl: g.cover_url,
          platform: g.release_date || 'Retrô',
          playsCount: Number(g.downloads_count || 0),
          viewsCount: Number(g.views_count || 0)
        }));

      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({
        gameScores: parsedEntries.slice(0, 30),
        topPlayers,
        mostPlayedGames
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao carregar ranking retrô' });
    }
  }

  // --------------------------------------------------------------------------
  // 3) REGISTRAR SESSÃO / RECORD NO RANKING (SUPABASE PERSISTENTE)
  // --------------------------------------------------------------------------
  if (action === 'submit-score' || action === 'record-session') {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Método não permitido.' });
    }

    const body = typeof req.body === 'object' && req.body ? req.body : {};
    const gameId = sanitizeText(body.gameId, 100);
    const gameTitle = sanitizeText(body.gameTitle, 100);
    const playerName = sanitizeText(body.playerName || 'Visitante', 32) || 'Visitante';
    const playerAvatar = sanitizeText(body.playerAvatar, 260);
    const platform = sanitizeText(body.platform || 'Retrô', 24);
    const note = sanitizeText(body.note, 80);
    const rawScore = Number(body.score);
    const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(999999999, Math.round(rawScore))) : 0;
    const rawDuration = Number(body.durationSeconds);
    const durationSeconds = Number.isFinite(rawDuration) ? Math.max(0, Math.min(86400, Math.round(rawDuration))) : 0;
    const isNewSession = Boolean(body.isNewSession);

    if (!gameId || !/^[a-zA-Z0-9._-]+$/.test(gameId)) {
      return res.status(400).json({ error: 'ID de jogo inválido.' });
    }

    const supabase = getSupabaseClient();

    try {
      const { data: existingGame } = await supabase
        .from('games')
        .select('id, downloads_count')
        .eq('id', gameId)
        .maybeSingle();

      if (!existingGame) {
        return res.status(404).json({ error: 'Jogo não encontrado no catálogo.' });
      }

      if (isNewSession) {
        await supabase
          .from('games')
          .update({ downloads_count: Number(existingGame.downloads_count || 0) + 1 })
          .eq('id', gameId);
      }

      // Look for existing score records for this player + game so we keep the cleanest best entry
      const { data: existingScoreRows } = await supabase
        .from('comments')
        .select('id, content, likes, author_avatar, created_at')
        .eq('game_id', gameId)
        .eq('author_role', 'retro_score')
        .eq('author_name', playerName)
        .order('likes', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(20);

      const rowsList = Array.isArray(existingScoreRows) ? existingScoreRows : [];
      const existingRow = rowsList.length > 0 ? rowsList[0] : null;

      let bestScore = score;
      let totalDuration = durationSeconds;
      let nextSessions = 1;
      let resolvedPlatform = platform || 'Retrô';
      let resolvedGameTitle = gameTitle;
      let resolvedNote = note;
      let resolvedAvatar = playerAvatar || null;

      if (existingRow) {
        let prevMaxScore = 0;
        let prevMaxDuration = 0;
        let prevMaxSessions = 1;
        let prevPlatform = '';
        let prevGameTitle = '';
        let prevNote = '';
        let prevAvatar = '';

        for (const r of rowsList) {
          let meta: any = {};
          try {
            meta = JSON.parse(r.content || '{}');
          } catch {
            meta = {};
          }
          prevMaxScore = Math.max(prevMaxScore, Number(meta.score ?? r.likes ?? 0) || 0);
          prevMaxDuration = Math.max(prevMaxDuration, Number(meta.durationSeconds || 0) || 0);
          prevMaxSessions = Math.max(prevMaxSessions, Number(meta.sessionsCount || 1) || 1);
          if (!prevPlatform && meta.platform) prevPlatform = String(meta.platform);
          if (!prevGameTitle && meta.gameTitle) prevGameTitle = String(meta.gameTitle);
          if (!prevNote && meta.note) prevNote = String(meta.note);
          if (!prevAvatar && r.author_avatar) prevAvatar = String(r.author_avatar);
        }

        bestScore = Math.max(prevMaxScore, score);
        totalDuration = prevMaxDuration + durationSeconds;
        nextSessions = isNewSession ? prevMaxSessions + 1 : prevMaxSessions;
        resolvedPlatform = platform || prevPlatform || 'Retrô';
        resolvedGameTitle = gameTitle || prevGameTitle || '';
        resolvedNote = note || prevNote || '';
        resolvedAvatar = playerAvatar || prevAvatar || null;

        const nextPayload = JSON.stringify({
          score: bestScore,
          durationSeconds: totalDuration,
          sessionsCount: nextSessions,
          platform: resolvedPlatform,
          gameTitle: resolvedGameTitle,
          note: resolvedNote
        });

        const { data: updated, error: updateErr } = await supabase
          .from('comments')
          .update({
            likes: bestScore,
            content: nextPayload,
            author_avatar: resolvedAvatar
          })
          .eq('id', existingRow.id)
          .select('*')
          .maybeSingle();

        if (!updateErr && updated) {
          return res.status(200).json({
            success: true,
            entry: parseScorePayload(updated)
          });
        }
        // If RLS blocks anonymous UPDATE (0 rows returned), fall through cleanly to INSERT
      }

      const contentPayload = JSON.stringify({
        score: bestScore,
        durationSeconds: totalDuration,
        sessionsCount: nextSessions,
        platform: resolvedPlatform,
        gameTitle: resolvedGameTitle,
        note: resolvedNote
      });

      const { data: inserted, error: insertErr } = await supabase
        .from('comments')
        .insert({
          game_id: gameId,
          author_name: playerName,
          author_avatar: resolvedAvatar,
          author_role: 'retro_score',
          content: contentPayload,
          rating: 5,
          likes: bestScore,
          verified_download: true,
          replies: []
        })
        .select('*')
        .maybeSingle();

      if (insertErr) {
        return res.status(500).json({ error: insertErr.message });
      }

      const fallbackRow = {
        id: `retro-${Date.now()}`,
        game_id: gameId,
        author_name: playerName,
        author_avatar: resolvedAvatar,
        content: contentPayload,
        likes: bestScore,
        created_at: new Date().toISOString()
      };

      return res.status(200).json({
        success: true,
        entry: parseScorePayload(inserted || fallbackRow)
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao salvar pontuação no ranking' });
    }
  }

  return res.status(400).json({ error: 'Ação inválida.' });
}
