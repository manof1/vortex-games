import { Game, DownloadLink } from '../types';
import { supabase } from './supabaseClient';

export type EmulatorJsCore =
  | 'snes'
  | 'nes'
  | 'gba'
  | 'gb'
  | 'n64'
  | 'nds'
  | 'segaMD'
  | 'segaMS'
  | 'segaGG'
  | 'pce'
  | 'psx';

export interface RetroPlayableInfo {
  playable: boolean;
  mode: 'direct' | 'lookup';
  core: EmulatorJsCore;
  platformLabel: string;
  romUrl: string;
  fileName: string;
  sizeLabel: string;
  proxyUrl: string;
  controlsHint: string;
}

export interface RetroScoreEntry {
  id: string;
  gameId: string;
  gameTitle: string;
  playerName: string;
  playerAvatar: string;
  score: number;
  durationSeconds: number;
  sessionsCount: number;
  platform: string;
  note: string;
  createdAt: string;
}

export interface RetroTopPlayer {
  playerName: string;
  playerAvatar: string;
  totalScore: number;
  totalDurationSeconds: number;
  totalSessions: number;
  uniqueGamesCount: number;
  bestNote: string;
  lastPlayedAt: string;
}

export interface RetroMostPlayedGame {
  id: string;
  title: string;
  slug: string;
  coverUrl: string;
  platform: string;
  playsCount: number;
  viewsCount: number;
}

export interface RetroRankingResponse {
  gameScores: RetroScoreEntry[];
  topPlayers: RetroTopPlayer[];
  mostPlayedGames: RetroMostPlayedGame[];
}

export interface SavedRetroStateMeta {
  gameId: string;
  gameTitle: string;
  platform: string;
  updatedAt: string;
  sizeBytes: number;
  screenshotDataUrl?: string;
}

const ARCHIVE_DIRECT_ROM_EXT = /\.(?:zip|7z|sfc|smc|nes|fds|gba|gb|gbc|z64|n64|v64|md|bin|gen|sms|gg|pce|nds|chd|iso|pbp)$/i;

function isArchiveDirectRomUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host !== 'archive.org' && !host.endsWith('.archive.org')) return false;
    if (!parsed.pathname.startsWith('/download/')) return false;
    return ARCHIVE_DIRECT_ROM_EXT.test(parsed.pathname);
  } catch {
    return false;
  }
}

function parseApproximateSizeMb(sizeLabel: string): number {
  const m = String(sizeLabel || '').match(/([\d.]+)\s*(kb|mb|gb)/i);
  if (!m) return 0;
  const val = Number(m[1]);
  if (!Number.isFinite(val)) return 0;
  const unit = m[2].toLowerCase();
  if (unit === 'kb') return val / 1024;
  if (unit === 'gb') return val * 1024;
  return val;
}

function mapPlatformToCore(rawPlatform: string, categories: string[]): {
  core: EmulatorJsCore;
  platformLabel: string;
  controlsHint: string;
} | null {
  const tokens = [rawPlatform, ...(categories || [])].join(' ').toLowerCase();

  if (/\b(snes|super nintendo|super famicom)\b/i.test(tokens)) {
    return {
      core: 'snes',
      platformLabel: 'Super Nintendo (SNES)',
      controlsHint: 'Setas: Direcional · Z/X/A/S: Botões B/A/Y/X · Q/W: L/R · Enter: Start · Shift: Select'
    };
  }
  if (/\b(gba|game boy advance)\b/i.test(tokens)) {
    return {
      core: 'gba',
      platformLabel: 'Game Boy Advance (GBA)',
      controlsHint: 'Setas: D-Pad · Z/X: B/A · Q/W: L/R · Enter: Start · Shift: Select'
    };
  }
  if (/\b(gbc|game boy color|game boy|gb)\b/i.test(tokens) && !/advance|3ds|nds/i.test(tokens)) {
    return {
      core: 'gb',
      platformLabel: tokens.includes('gbc') || tokens.includes('color') ? 'Game Boy Color' : 'Game Boy',
      controlsHint: 'Setas: D-Pad · Z/X: B/A · Enter: Start · Shift: Select'
    };
  }
  if (/\b(n64|nintendo 64)\b/i.test(tokens)) {
    return {
      core: 'n64',
      platformLabel: 'Nintendo 64 (N64)',
      controlsHint: 'Setas/Analógico · Z/X: A/B · I/J/K/L: C-Buttons · Enter: Start'
    };
  }
  if (/\b(nds|nintendo ds)\b/i.test(tokens) && !/3ds/i.test(tokens)) {
    return {
      core: 'nds',
      platformLabel: 'Nintendo DS (NDS)',
      controlsHint: 'Setas: D-Pad · Mouse: Tela Touch · Z/X/A/S: B/A/Y/X · Enter: Start'
    };
  }
  if (/\b(nes|nintendo entertainment|famicom)\b/i.test(tokens) && !/snes|super|genesis/i.test(tokens)) {
    return {
      core: 'nes',
      platformLabel: 'Nintendo (NES)',
      controlsHint: 'Setas: D-Pad · Z/X: B/A · Enter: Start · Shift: Select'
    };
  }
  if (/\b(mega drive|megadrive|genesis)\b/i.test(tokens)) {
    return {
      core: 'segaMD',
      platformLabel: 'Sega Mega Drive / Genesis',
      controlsHint: 'Setas: D-Pad · Z/X/C: A/B/C · Enter: Start'
    };
  }
  if (/\b(master system|sms)\b/i.test(tokens)) {
    return {
      core: 'segaMS',
      platformLabel: 'Sega Master System',
      controlsHint: 'Setas: D-Pad · Z/X: Botões 1/2 · Enter: Pause'
    };
  }
  if (/\b(game gear)\b/i.test(tokens)) {
    return {
      core: 'segaGG',
      platformLabel: 'Sega Game Gear',
      controlsHint: 'Setas: D-Pad · Z/X: 1/2 · Enter: Start'
    };
  }
  if (/\b(pc engine|turbografx)\b/i.test(tokens)) {
    return {
      core: 'pce',
      platformLabel: 'PC Engine / TurboGrafx-16',
      controlsHint: 'Setas: D-Pad · Z/X: II/I · Enter: Run · Shift: Select'
    };
  }
  if (/\b(ps1|psx|playstation 1)\b/i.test(tokens) && !/ps2|ps3|ps4|ps5|psp|vita/i.test(tokens)) {
    return {
      core: 'psx',
      platformLabel: 'PlayStation 1 (PS1)',
      controlsHint: 'Setas: D-Pad · Z/X/A/S: Cruz/Círculo/Quadrado/Triângulo · Enter: Start'
    };
  }

  return null;
}

const LOOKUP_CAPABLE_CORES = new Set<EmulatorJsCore>([
  'snes',
  'nes',
  'gba',
  'gb',
  'n64',
  'segaMD',
  'segaMS',
  'segaGG',
  'pce'
]);

export function detectRetroPlayableInfo(game: Game): RetroPlayableInfo | null {
  // MS-DOS uses the dedicated DosGamesPlayer
  if (
    game.sourceOrigin === 'DosGames' ||
    String(game.id || '').startsWith('dos-') ||
    (game.platform || '').toLowerCase() === 'ms-dos'
  ) {
    return null;
  }

  const coreInfo = mapPlatformToCore(game.platform || game.releaseDate || '', game.categories || []);
  if (!coreInfo) return null;

  const links: DownloadLink[] = Array.isArray(game.downloadLinks) ? game.downloadLinks : [];
  const candidate = links.find(l => isArchiveDirectRomUrl(String(l.url || '')));

  if (candidate) {
    const sizeMb = parseApproximateSizeMb(candidate.size || game.repackInfo?.repackSize || '');
    if (sizeMb > 160) return null;
    if (/\.rar$/i.test(candidate.url)) return null;

    const decodedFileName = decodeURIComponent(candidate.url.split('/').pop() || `${game.slug}.zip`);

    return {
      playable: true,
      mode: 'direct',
      core: coreInfo.core,
      platformLabel: coreInfo.platformLabel,
      romUrl: candidate.url,
      fileName: decodedFileName,
      sizeLabel: candidate.size || game.repackInfo?.repackSize || 'Leve',
      proxyUrl: `/api/retro-games?action=rom&url=${encodeURIComponent(candidate.url)}`,
      controlsHint: coreInfo.controlsHint
    };
  }

  // Jogos de consoles clássicos já existentes no catálogo (SNES, Mega Drive, GBA, N64, NES, GB, Master System, etc.)
  // podem ser jogados online buscando a ROM equivalente no Internet Archive ou carregando ROM local no player.
  if (LOOKUP_CAPABLE_CORES.has(coreInfo.core)) {
    return {
      playable: true,
      mode: 'lookup',
      core: coreInfo.core,
      platformLabel: coreInfo.platformLabel,
      romUrl: '',
      fileName: `${game.slug}.zip`,
      sizeLabel: game.repackInfo?.repackSize || 'ROM Web',
      proxyUrl: '',
      controlsHint: coreInfo.controlsHint
    };
  }

  return null;
}

export async function resolveRetroRomOnline(
  title: string,
  platform: string
): Promise<{ found: boolean; url?: string; proxyUrl?: string; fileName?: string; sizeLabel?: string }> {
  try {
    const res = await fetch(
      `/api/retro-games?action=resolve-rom&title=${encodeURIComponent(title)}&platform=${encodeURIComponent(platform)}`
    );
    if (!res.ok) return { found: false };
    return await res.json();
  } catch {
    return { found: false };
  }
}

export function formatPlayDuration(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) {
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export async function fetchRetroRanking(gameId?: string): Promise<RetroRankingResponse> {
  try {
    const qs = gameId ? `&gameId=${encodeURIComponent(gameId)}` : '';
    const res = await fetch(`/api/retro-games?action=ranking${qs}`);
    if (res.ok) {
      const data = await res.json();
      return {
        gameScores: Array.isArray(data.gameScores) ? data.gameScores : [],
        topPlayers: Array.isArray(data.topPlayers) ? data.topPlayers : [],
        mostPlayedGames: Array.isArray(data.mostPlayedGames) ? data.mostPlayedGames : []
      };
    }
  } catch {
    // Fallback direto via cliente Supabase caso dev/static
  }

  try {
    let q = supabase
      .from('comments')
      .select('id, game_id, author_name, author_avatar, author_role, content, likes, created_at')
      .eq('author_role', 'retro_score')
      .order('likes', { ascending: false })
      .limit(100);
    if (gameId) q = q.eq('game_id', gameId);
    const { data } = await q;
    const entries: RetroScoreEntry[] = (data || []).map((row: any) => {
      let meta: any = {};
      try { meta = JSON.parse(row.content || '{}'); } catch {}
      return {
        id: String(row.id),
        gameId: String(row.game_id),
        gameTitle: String(meta.gameTitle || ''),
        playerName: String(row.author_name || 'Jogador'),
        playerAvatar: String(row.author_avatar || ''),
        score: Number(meta.score ?? row.likes ?? 0) || 0,
        durationSeconds: Number(meta.durationSeconds || 0) || 0,
        sessionsCount: Number(meta.sessionsCount || 1) || 1,
        platform: String(meta.platform || 'Retrô'),
        note: String(meta.note || ''),
        createdAt: row.created_at || new Date().toISOString()
      };
    });
    return { gameScores: entries, topPlayers: [], mostPlayedGames: [] };
  } catch {
    return { gameScores: [], topPlayers: [], mostPlayedGames: [] };
  }
}

export async function submitRetroPlayData(payload: {
  gameId: string;
  gameTitle: string;
  playerName: string;
  playerAvatar?: string;
  platform: string;
  score: number;
  durationSeconds: number;
  note?: string;
  isNewSession?: boolean;
}): Promise<{ success: boolean; entry?: RetroScoreEntry; error?: string }> {
  try {
    const res = await fetch('/api/retro-games?action=submit-score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      return { success: true, entry: data.entry };
    }
    return { success: false, error: data.error || 'Não foi possível salvar no ranking.' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Erro de rede ao salvar ranking.' };
  }
}

// ----------------------------------------------------------------------------
// IndexedDB Persistence for Retro Save States (instant local browser saves)
// ----------------------------------------------------------------------------
const SAVE_DB_NAME = 'vortex_retro_saves_v1';
const SAVE_STORE_NAME = 'states';

function openSaveDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SAVE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SAVE_STORE_NAME)) {
        db.createObjectStore(SAVE_STORE_NAME, { keyPath: 'gameId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB indisponível'));
  });
}

export async function saveRetroStateToBrowser(params: {
  gameId: string;
  gameTitle: string;
  platform: string;
  stateBytes: Uint8Array;
  screenshotDataUrl?: string;
}): Promise<SavedRetroStateMeta> {
  const db = await openSaveDb();
  const record = {
    gameId: params.gameId,
    gameTitle: params.gameTitle,
    platform: params.platform,
    stateBytes: params.stateBytes.slice().buffer,
    sizeBytes: params.stateBytes.byteLength,
    screenshotDataUrl: params.screenshotDataUrl,
    updatedAt: new Date().toISOString()
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(SAVE_STORE_NAME, 'readwrite');
    tx.objectStore(SAVE_STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Erro ao gravar Save State'));
  });

  return {
    gameId: record.gameId,
    gameTitle: record.gameTitle,
    platform: record.platform,
    updatedAt: record.updatedAt,
    sizeBytes: record.sizeBytes,
    screenshotDataUrl: record.screenshotDataUrl
  };
}

export async function loadRetroStateFromBrowser(gameId: string): Promise<{
  meta: SavedRetroStateMeta;
  stateBytes: Uint8Array;
} | null> {
  try {
    const db = await openSaveDb();
    const record: any = await new Promise((resolve, reject) => {
      const tx = db.transaction(SAVE_STORE_NAME, 'readonly');
      const req = tx.objectStore(SAVE_STORE_NAME).get(gameId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    if (!record?.stateBytes) return null;
    return {
      meta: {
        gameId: record.gameId,
        gameTitle: record.gameTitle,
        platform: record.platform,
        updatedAt: record.updatedAt,
        sizeBytes: record.sizeBytes,
        screenshotDataUrl: record.screenshotDataUrl
      },
      stateBytes: new Uint8Array(record.stateBytes)
    };
  } catch {
    return null;
  }
}

export async function getRetroSaveMeta(gameId: string): Promise<SavedRetroStateMeta | null> {
  const loaded = await loadRetroStateFromBrowser(gameId);
  return loaded?.meta || null;
}

// ----------------------------------------------------------------------------
// Chunked ROM Fetcher (bypasses Vercel 4.5 MB single payload cap cleanly)
// ----------------------------------------------------------------------------
const ROM_SINGLE_FETCH_LIMIT = 3 * 1024 * 1024;
const ROM_CHUNK_SIZE = 2560 * 1024;

export async function fetchRomAsBlobUrl(
  proxyUrl: string,
  onProgress?: (loadedBytes: number, totalBytes: number) => void
): Promise<{ blobUrl: string; byteLength: number }> {
  const headRes = await fetch(proxyUrl, { method: 'HEAD' });
  const totalBytes = Number(headRes.headers.get('content-length') || 0);

  if (headRes.ok && totalBytes > ROM_SINGLE_FETCH_LIMIT) {
    const ranges: Array<{ start: number; end: number }> = [];
    for (let s = 0; s < totalBytes; s += ROM_CHUNK_SIZE) {
      ranges.push({
        start: s,
        end: Math.min(totalBytes - 1, s + ROM_CHUNK_SIZE - 1)
      });
    }

    const merged = new Uint8Array(totalBytes);
    let completedBytes = 0;
    let cursor = 0;
    const workers = Math.min(3, ranges.length);

    const runWorker = async () => {
      while (cursor < ranges.length) {
        const range = ranges[cursor++];
        const res = await fetch(`${proxyUrl}&start=${range.start}&end=${range.end}`);
        if (!res.ok) {
          throw new Error(`Falha ao baixar ROM (HTTP ${res.status})`);
        }
        const chunk = new Uint8Array(await res.arrayBuffer());
        merged.set(chunk, range.start);
        completedBytes += chunk.byteLength;
        onProgress?.(Math.min(completedBytes, totalBytes), totalBytes);
      }
    };

    await Promise.all(Array.from({ length: workers }, () => runWorker()));
    const blob = new Blob([merged], { type: 'application/octet-stream' });
    return { blobUrl: URL.createObjectURL(blob), byteLength: merged.byteLength };
  }

  const directRes = await fetch(proxyUrl);
  if (!directRes.ok) {
    throw new Error(`Falha ao baixar ROM (HTTP ${directRes.status})`);
  }
  const buf = await directRes.arrayBuffer();
  onProgress?.(buf.byteLength, totalBytes || buf.byteLength);
  const blob = new Blob([buf], { type: 'application/octet-stream' });
  return { blobUrl: URL.createObjectURL(blob), byteLength: buf.byteLength };
}
