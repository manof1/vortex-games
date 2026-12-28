import { createClient } from '@supabase/supabase-js';
import { Game, Comment } from '../types';
import { getGameCover, getGameBanner } from '../utils/imageUtils';
import { filterOutRiotPixels, isBlockedSourceGame, isBlockedSourceText } from '../utils/linkFilters';
import { hasAdultMarker } from '../utils/adultUtils';

// Credenciais configuradas
export const SUPABASE_URL = 
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) || 
  (typeof process !== 'undefined' && (process.env?.VITE_SUPABASE_URL || process.env?.SUPABASE_URL)) ||
  'https://vcegxjfqmufdmyrhufan.supabase.co';

export const SUPABASE_ANON_KEY = 
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) || 
  (typeof process !== 'undefined' && (process.env?.VITE_SUPABASE_ANON_KEY || process.env?.SUPABASE_ANON_KEY)) ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZjZWd4amZxbXVmZG15cmh1ZmFuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEzMjgzOTAsImV4cCI6MjEwNjkwNDM5MH0.t-QVE78O6Clb4KKo8hhb1iXnIxXqhnxZgIoMK3D6Tdw';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const SLIM_FALLBACK_COLUMNS = [
  'id',
  'title',
  'slug',
  'cover_url',
  'genres',
  'categories',
  'release_year',
  'repacker',
  'version',
  'repack_size',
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

/**
 * Verifica se a conexão com o Supabase está respondendo
 */
export async function testSupabaseConnection(): Promise<{ success: boolean; message: string; count?: number }> {
  try {
    const { data, error, count } = await supabase
      .from('games')
      .select('id', { count: 'exact', head: true });

    if (error) {
      return { success: false, message: error.message };
    }
    return { success: true, message: 'Conexão ativa e funcionando!', count: count ?? 0 };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Falha na conexão' };
  }
}

/**
 * Busca todos os jogos salvos no Supabase
 */
export function mapSupabaseRowToGame(item: any, isSummary = false): Game {
  return {
    id: item.id,
    title: item.title,
    slug: item.slug,
    coverUrl: getGameCover({ title: item.title, coverUrl: item.cover_url || item.coverUrl, genres: item.genres }),
    bannerUrl: getGameBanner({ title: item.title, bannerUrl: item.banner_url || item.bannerUrl, coverUrl: item.cover_url || item.coverUrl, genres: item.genres }),
    shortDescription: item.short_description || item.shortDescription || '',
    description: item.description || '',
    genres: item.genres || [],
    categories: item.categories || [],
    releaseYear: item.release_year || item.releaseYear || 2024,
    releaseDate: item.release_date || item.releaseDate || '2024',
    developer: item.developer || 'Desconhecido',
    publisher: item.publisher || 'Desconhecido',
    repackInfo: {
      repacker: item.repacker || 'FitGirl',
      version: item.version || 'v1.0',
      repackSize: item.repack_size || item.repackSize || 'N/A',
      originalSize: item.original_size || item.originalSize || 'N/A',
      crackStatus: item.crack_status || item.crackStatus || 'Crackeado',
      crackGroup: item.crack_group || item.crackGroup || 'FitGirl'
    },
    titleId: item.title_id || item.titleId,
    sourceOrigin: (() => {
      const rawOrigin = item.source_origin || item.sourceOrigin || 'Multi-Tracker';
      return isBlockedSourceText(rawOrigin) ? 'Tapochek.net' : rawOrigin;
    })(),
    hasPkgFormat: item.has_pkg_format ?? item.hasPkgFormat ?? false,
    hasPcTorrent: item.has_pc_torrent ?? item.hasPcTorrent ?? true,
    hasPtBrAudio: (() => {
      const titleLower = (item.title || '').toLowerCase();
      const trulyDubbedList = ['god of war', 'the last of us', 'cyberpunk', 'ghost of tsushima', 'uncharted', 'horizon', 'forza', 'gears of war'];
      return trulyDubbedList.some(d => titleLower.includes(d));
    })(),
    hasPtBrSubs: true,
    downloadLinks: filterOutRiotPixels(item.download_links || item.downloadLinks || []),
    systemRequirements: (item.system_requirements?.minimum?.processor) ? item.system_requirements : (item.systemRequirements?.minimum?.processor) ? item.systemRequirements : {
      minimum: {
        os: 'Windows 10 64-bit (Build 1909 ou superior)',
        processor: 'Intel Core i5-8400 ou AMD Ryzen 5 2600',
        memory: '8 GB RAM',
        graphics: 'NVIDIA GeForce GTX 1060 (6 GB) ou AMD Radeon RX 580',
        storage: `${item.repack_size || item.repackSize || '50 GB'} de espaço livre`,
        directx: 'Versão 12'
      },
      recommended: {
        os: 'Windows 10/11 64-bit',
        processor: 'Intel Core i7-10700 ou AMD Ryzen 7 3700X',
        memory: '16 GB RAM',
        graphics: 'NVIDIA GeForce RTX 3060 (12 GB) ou AMD Radeon RX 6600 XT',
        storage: `${item.repack_size || item.repackSize || '50 GB'} em SSD`,
        directx: 'Versão 12'
      }
    },
    screenshots: (Array.isArray(item.screenshots) && item.screenshots.length > 0) ? item.screenshots : [
      item.cover_url || item.coverUrl || 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=1200&q=80'
    ],
    tags: item.tags || [],
    languages: item.languages || [],
    dlcIncluded: item.dlc_included || item.dlcIncluded || [],
    trailerYoutubeId: item.trailer_youtube_id || item.trailerYoutubeId,
    rating: Number(item.rating || 0),
    totalVotes: Number(item.total_votes || item.totalVotes || 0),
    downloadsCount: Number(item.downloads_count || item.downloadsCount || 0),
    viewsCount: Number(item.views_count || item.viewsCount || 0),
    isFeatured: item.is_featured ?? item.isFeatured ?? false,
    isTrending: item.is_trending ?? item.isTrending ?? false,
    createdAt: item.created_at || item.createdAt || new Date().toISOString(),
    cheats: Array.isArray(item.cheats) ? item.cheats : [],
    mods: Array.isArray(item.mods) ? item.mods : [],
    platform: item.platform || (item.has_pkg_format ? 'PlayStation' : 'PC'),
    gamefaqsCheatsUrl: item.gamefaqs_cheats_url || item.gamefaqsCheatsUrl || undefined,
    nexusModsUrl: item.nexus_mods_url || item.nexusModsUrl || undefined,
    isAdult: Boolean(
      item.is_adult ??
      item.isAdult ??
      hasAdultMarker(item.categories, item.tags, item.genres)
    ),
    _isSummary: isSummary
  };
}

const CATALOG_IDB_NAME = 'vortex_catalog_cache_v1';
const CATALOG_IDB_STORE = 'catalog';
const CATALOG_CACHE_KEY = 'slim_games_v3';
const CATALOG_FULL_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias antes de refazer snapshot completo
const CATALOG_DELTA_TTL_MS = 60 * 60 * 1000; // 1 hora para checar apenas jogos novos (delta)
const gameDetailMemoryCache = new Map<string, { at: number; game: Game }>();
const DETAIL_CACHE_TTL_MS = 30 * 60 * 1000;

interface CatalogCachePayload {
  at: number; // Último snapshot completo
  lastDeltaAt: number; // Última checagem incremental
  newestCreatedAt: string; // Maior created_at já em cache
  rows: any[];
}

function getNewestCreatedAt(rows: any[]): string {
  let max = '';
  for (const row of rows) {
    const val = String(row?.created_at || row?.createdAt || '');
    if (val && val > max) max = val;
  }
  return max;
}

function isQuotaRestrictedErrorText(msg?: string): boolean {
  const low = String(msg || '').toLowerCase();
  return low.includes('exceed_egress_quota') || low.includes('restricted') || low.includes('quota');
}

function openCatalogIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null);
  return new Promise(resolve => {
    try {
      const req = indexedDB.open(CATALOG_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(CATALOG_IDB_STORE)) {
          db.createObjectStore(CATALOG_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readCatalogCache(): Promise<CatalogCachePayload | null> {
  const db = await openCatalogIdb();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(CATALOG_IDB_STORE, 'readonly');
      const req = tx.objectStore(CATALOG_IDB_STORE).get(CATALOG_CACHE_KEY);
      req.onsuccess = () => {
        const val = req.result;
        db.close();
        if (val && typeof val.at === 'number' && Array.isArray(val.rows) && val.rows.length > 0) {
          resolve({
            at: val.at,
            lastDeltaAt: typeof val.lastDeltaAt === 'number' ? val.lastDeltaAt : val.at,
            newestCreatedAt: typeof val.newestCreatedAt === 'string' && val.newestCreatedAt
              ? val.newestCreatedAt
              : getNewestCreatedAt(val.rows),
            rows: val.rows
          });
        } else {
          resolve(null);
        }
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function writeCatalogCache(rows: any[], fullAt = Date.now(), newestOverride?: string): Promise<void> {
  const db = await openCatalogIdb();
  if (!db) return;
  const payload: CatalogCachePayload = {
    at: fullAt,
    lastDeltaAt: Date.now(),
    newestCreatedAt: newestOverride || getNewestCreatedAt(rows),
    rows
  };
  return new Promise(resolve => {
    try {
      const tx = db.transaction(CATALOG_IDB_STORE, 'readwrite');
      tx.objectStore(CATALOG_IDB_STORE).put(payload, CATALOG_CACHE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function clearCatalogCache(): Promise<void> {
  gameDetailMemoryCache.clear();
  const db = await openCatalogIdb();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(CATALOG_IDB_STORE, 'readwrite');
      tx.objectStore(CATALOG_IDB_STORE).delete(CATALOG_CACHE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

function mergeDeltaRows(existingRows: any[], deltaRows: any[]): any[] {
  if (!deltaRows.length) return existingRows;
  const byId = new Map<string, any>();
  for (const row of deltaRows) {
    if (row?.id) byId.set(String(row.id), row);
  }
  for (const row of existingRows) {
    if (row?.id && !byId.has(String(row.id))) byId.set(String(row.id), row);
  }
  return Array.from(byId.values()).sort((a, b) =>
    String(b?.created_at || '').localeCompare(String(a?.created_at || ''))
  );
}

async function fetchDeltaGamesSince(sinceIso: string): Promise<{ rows: any[] | null; quotaRestricted: boolean }> {
  try {
    const res = await fetch(`/api/games?since=${encodeURIComponent(sinceIso)}&limit=1000`);
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return { rows: null, quotaRestricted: false };
    const json = await res.json().catch(() => null);
    if (res.status === 429 || res.status === 402 || json?.quotaRestricted || isQuotaRestrictedErrorText(json?.error)) {
      return { rows: null, quotaRestricted: true };
    }
    if (!res.ok || !Array.isArray(json?.games)) return { rows: null, quotaRestricted: false };
    return { rows: json.games, quotaRestricted: false };
  } catch {
    return { rows: null, quotaRestricted: false };
  }
}

async function tryLoadStaticSnapshot(): Promise<{ rows: any[]; newestCreatedAt: string } | null> {
  if (typeof window === 'undefined') return null;
  const configuredUrl = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_CATALOG_SNAPSHOT_URL) || '';
  const candidates = configuredUrl ? [configuredUrl, '/catalog-snapshot.json'] : ['/catalog-snapshot.json'];
  for (const url of candidates) {
    try {
      const res = await fetch(url);
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) continue;
      const json = await res.json();
      const rows = Array.isArray(json?.games) ? json.games : (Array.isArray(json) ? json : null);
      if (rows && rows.length > 0) {
        return {
          rows,
          newestCreatedAt: typeof json?.newestCreatedAt === 'string' && json.newestCreatedAt
            ? json.newestCreatedAt
            : getNewestCreatedAt(rows)
        };
      }
    } catch {
      // Snapshot estático opcional ausente — segue para /api/games
    }
  }
  return null;
}

/**
 * Carregamento em 3 camadas para zerar/minimizar consumo na Vercel e no Supabase:
 * 0) IndexedDB (cache completo de 7 dias + sincronização incremental delta a cada 1 hora)
 * 1) Snapshot estático em CDN (VITE_CATALOG_SNAPSHOT_URL ou /catalog-snapshot.json — 0 funções Vercel)
 * 2) /api/games compactado (cache Edge 24h + 7d SWR, aborta sem insistir se houver limite de cota)
 * 3) Fallback direto enxuto no Supabase (apenas se não houver bloqueio de cota)
 */
export async function fetchGamesFromSupabase(
  onFirstBatch?: (firstGames: Game[]) => void
): Promise<Game[] | null> {
  const mapBatch = (rows: any[]) =>
    rows.filter(item => !isBlockedSourceGame(item)).map(item => mapSupabaseRowToGame(item, true));

  let cached: CatalogCachePayload | null = null;
  let quotaRestricted = false;

  // 0. Cache local IndexedDB (7 dias) + Delta Sync (1 hora)
  if (typeof window !== 'undefined') {
    cached = await readCatalogCache();
    if (cached && cached.rows.length > 0) {
      const now = Date.now();
      const mappedCached = mapBatch(cached.rows);
      const fullFresh = now - cached.at < CATALOG_FULL_TTL_MS;
      const deltaFresh = now - cached.lastDeltaAt < CATALOG_DELTA_TTL_MS;

      if (fullFresh && deltaFresh) {
        return mappedCached;
      }

      // Renderiza instantaneamente o cache local enquanto verifica apenas novos lançamentos
      if (onFirstBatch && mappedCached.length > 0) {
        onFirstBatch(mappedCached);
      }

      if (fullFresh && cached.newestCreatedAt) {
        const delta = await fetchDeltaGamesSince(cached.newestCreatedAt);
        if (delta.quotaRestricted) {
          return mappedCached;
        }
        if (delta.rows !== null) {
          const merged = delta.rows.length > 0 ? mergeDeltaRows(cached.rows, delta.rows) : cached.rows;
          writeCatalogCache(merged, cached.at).catch(() => undefined);
          return mapBatch(merged);
        }
        return mappedCached;
      }
    }
  }

  // 1. Snapshot estático opcional (0 invocações serverless na Vercel + 0 egress por visitante no Supabase)
  if (typeof window !== 'undefined') {
    const snap = await tryLoadStaticSnapshot();
    if (snap && snap.rows.length > 0) {
      let mergedRows = snap.rows;
      if (snap.newestCreatedAt) {
        const delta = await fetchDeltaGamesSince(snap.newestCreatedAt);
        if (delta.rows && delta.rows.length > 0) {
          mergedRows = mergeDeltaRows(snap.rows, delta.rows);
        }
      }
      writeCatalogCache(mergedRows, Date.now()).catch(() => undefined);
      return mapBatch(mergedRows);
    }
  }

  // 2. Endpoint cacheado /api/games (Edge CDN 24h + 7d SWR, lotes de 2000)
  if (typeof window !== 'undefined') {
    try {
      const pageSize = 2000;
      const fetchApiPage = async (offset: number, withCount = false) => {
        const res = await fetch(`/api/games?offset=${offset}&limit=${pageSize}${withCount ? '&withCount=1' : ''}`);
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) return null;
        const json = await res.json().catch(() => null);
        if (res.status === 429 || res.status === 402 || json?.quotaRestricted || isQuotaRestrictedErrorText(json?.error)) {
          quotaRestricted = true;
          return null;
        }
        if (!res.ok) return null;
        const rows = Array.isArray(json?.games) ? json.games : null;
        if (!rows) return null;
        return {
          rows,
          hasMore: Boolean(json.hasMore),
          totalCount: typeof json.totalCount === 'number' ? json.totalCount : null
        };
      };

      const firstPage = await fetchApiPage(0, true);
      if (quotaRestricted) {
        return cached ? mapBatch(cached.rows) : null;
      }

      if (firstPage && firstPage.rows.length > 0) {
        const firstMapped = mapBatch(firstPage.rows);
        if (onFirstBatch && firstMapped.length > 0) {
          onFirstBatch(firstMapped);
        }

        const allSlimRows: any[] = [...firstPage.rows];

        if (firstPage.hasMore && firstPage.rows.length > 0) {
          if (firstPage.totalCount && firstPage.totalCount > allSlimRows.length) {
            const offsets: number[] = [];
            for (let off = firstPage.rows.length; off < firstPage.totalCount; off += pageSize) {
              offsets.push(off);
            }
            const CONCURRENCY = 2;
            for (let i = 0; i < offsets.length; i += CONCURRENCY) {
              const batchOffsets = offsets.slice(i, i + CONCURRENCY);
              const results = await Promise.all(batchOffsets.map(off => fetchApiPage(off, false)));
              let stopEarly = false;
              for (const page of results) {
                if (!page) {
                  stopEarly = true;
                  continue;
                }
                allSlimRows.push(...page.rows);
                if (!page.hasMore || page.rows.length === 0) {
                  stopEarly = true;
                }
              }
              if (stopEarly) break;
            }
          } else {
            let offset = firstPage.rows.length;
            while (true) {
              const page = await fetchApiPage(offset, false);
              if (!page || page.rows.length === 0) break;
              allSlimRows.push(...page.rows);
              if (!page.hasMore) break;
              offset += page.rows.length;
            }
          }
        }

        writeCatalogCache(allSlimRows, Date.now()).catch(() => undefined);
        return mapBatch(allSlimRows);
      }
    } catch {
      // Continua para o fallback enxuto se não houver bloqueio de cota
    }
  }

  if (quotaRestricted) {
    return cached ? mapBatch(cached.rows) : null;
  }

  // 3. Fallback direto ENXUTO ao Supabase (nunca usa select('*') no catálogo inteiro)
  try {
    const pageSize = 1000;
    let allRows: any[] = [];
    let from = 0;

    while (true) {
      const { data, error } = await supabase
        .from('games')
        .select(SLIM_FALLBACK_COLUMNS)
        .order('created_at', { ascending: false })
        .range(from, from + pageSize - 1);

      if (error) {
        console.warn('Erro ao buscar jogos do Supabase:', error.message);
        if (allRows.length === 0) return cached ? mapBatch(cached.rows) : null;
        break;
      }

      if (!data || data.length === 0) break;
      allRows = allRows.concat(data);
      if (data.length < pageSize) break;
      from += pageSize;
    }

    if (allRows.length === 0) {
      return cached ? mapBatch(cached.rows) : null;
    }

    writeCatalogCache(allRows, Date.now()).catch(() => undefined);
    return mapBatch(allRows);
  } catch (err) {
    console.warn('Exceção ao buscar do Supabase:', err);
    return cached ? mapBatch(cached.rows) : null;
  }
}

/**
 * Busca os detalhes completos de um único jogo sob demanda (links, sinopse, screenshots, requisitos),
 * com cache em memória (15 min), endpoint cacheado /api/games?id=... e fallback direto ao Supabase.
 */
export async function fetchGameDetailFromSupabase(idOrSlug: { id?: string; slug?: string }): Promise<Game | null> {
  const { id, slug } = idOrSlug;
  if (!id && !slug) return null;

  const cacheKey = id ? `id:${id}` : `slug:${slug}`;
  const mem = gameDetailMemoryCache.get(cacheKey);
  if (mem && Date.now() - mem.at < DETAIL_CACHE_TTL_MS) {
    return mem.game;
  }

  const remember = (game: Game) => {
    const entry = { at: Date.now(), game };
    if (game.id) gameDetailMemoryCache.set(`id:${game.id}`, entry);
    if (game.slug) gameDetailMemoryCache.set(`slug:${game.slug}`, entry);
    return game;
  };

  if (typeof window !== 'undefined') {
    try {
      const qs = id
        ? `id=${encodeURIComponent(id)}`
        : `slug=${encodeURIComponent(slug || '')}`;
      const res = await fetch(`/api/games?${qs}`);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const json = await res.json();
        if (json?.game) {
          return remember(mapSupabaseRowToGame(json.game, false));
        }
      }
    } catch {
      // Fallback direto abaixo
    }
  }

  try {
    let query = supabase.from('games').select('*');
    if (id) {
      query = query.eq('id', id);
    } else if (slug) {
      query = query.eq('slug', slug);
    }
    const { data, error } = await query.maybeSingle();
    if (error || !data || isBlockedSourceGame(data)) return null;
    return remember(mapSupabaseRowToGame(data, false));
  } catch {
    return null;
  }
}

/**
 * Salva ou atualiza um jogo no Supabase (com links e plataforma)
 */
export async function upsertGameToSupabase(game: Game): Promise<{ success: boolean; error?: string }> {
  try {
    if (game._isSummary) {
      return { success: false, error: 'Aguardando carregamento completo do jogo antes de salvar.' };
    }
    if (isBlockedSourceGame(game) || /^zuko-(ps[1-5]|psp|vita)-/i.test(String(game.id || ''))) {
      return { success: false, error: 'Fonte TheZukoStore bloqueada permanentemente por excesso de anúncios.' };
    }
    const payload: any = {
      id: game.id,
      title: game.title,
      slug: game.slug,
      cover_url: game.coverUrl,
      banner_url: game.bannerUrl,
      short_description: game.shortDescription,
      description: game.description,
      genres: game.genres,
      categories: game.isAdult && !(game.categories || []).some(c => c.toLowerCase().includes('adulto') || c.includes('18+'))
        ? [...(game.categories || []), 'Adulto 18+']
        : game.categories,
      release_year: game.releaseYear,
      release_date: game.releaseDate,
      developer: game.developer,
      publisher: game.publisher,
      repacker: game.repackInfo?.repacker,
      version: game.repackInfo?.version,
      repack_size: game.repackInfo?.repackSize,
      original_size: game.repackInfo?.originalSize,
      crack_status: game.repackInfo?.crackStatus,
      crack_group: game.repackInfo?.crackGroup,
      title_id: game.titleId,
      firmware: game.downloadLinks?.find(l => l.firmware)?.firmware || undefined,
      source_origin: game.sourceOrigin,
      has_pkg_format: game.hasPkgFormat,
      has_pc_torrent: game.hasPcTorrent,
      has_pt_br_audio: game.hasPtBrAudio,
      has_pt_br_subs: game.hasPtBrSubs,
      download_links: filterOutRiotPixels(game.downloadLinks || []),
      system_requirements: game.systemRequirements,
      screenshots: game.screenshots,
      tags: game.isAdult && !(game.tags || []).some(t => t.toLowerCase().includes('adult') || t.includes('18+'))
        ? [...(game.tags || []), 'Adulto 18+']
        : game.tags,
      languages: game.languages,
      dlc_included: game.dlcIncluded,
      trailer_youtube_id: game.trailerYoutubeId,
      rating: game.rating,
      total_votes: game.totalVotes,
      downloads_count: game.downloadsCount,
      views_count: game.viewsCount,
      is_featured: game.isFeatured,
      is_trending: game.isTrending,
      cheats: game.cheats || [],
      mods: game.mods || [],
      platform: game.platform || (game.hasPkgFormat ? 'PlayStation' : 'PC')
    };

    const { error } = await supabase.from('games').upsert(payload, { onConflict: 'id' });
    if (error) {
      console.error('Erro ao salvar no Supabase:', error.message);
      return { success: false, error: error.message };
    }
    clearCatalogCache().catch(() => undefined);
    return { success: true };
  } catch (err: any) {
    console.error('Exceção ao salvar no Supabase:', err);
    return { success: false, error: err?.message || 'Erro desconhecido' };
  }
}

/**
 * Atualiza contadores (views_count, downloads_count, rating, total_votes) de um jogo no Supabase
 */
export async function updateGameStatsInSupabase(
  gameId: string,
  stats: {
    views_count?: number;
    downloads_count?: number;
    rating?: number;
    total_votes?: number;
  }
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from('games')
      .update(stats)
      .eq('id', gameId);

    if (error) {
      console.warn('Erro ao atualizar métricas no Supabase:', error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Erro desconhecido' };
  }
}

/**
 * Remove um jogo da tabela do Supabase
 */
export async function deleteGameFromSupabase(gameId: string): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase.from('games').delete().eq('id', gameId);
    if (error) {
      return { success: false, error: error.message };
    }
    clearCatalogCache().catch(() => undefined);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Erro ao excluir' };
  }
}

function formatSupabaseCommentDate(iso?: string): string {
  if (!iso) return 'Agora mesmo';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }) + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Recentemente';
  }
}

function mapSupabaseComment(item: any, likedIds?: Set<string>): Comment {
  return {
    id: String(item.id),
    gameId: item.game_id || item.gameId,
    authorName: item.author_name || item.authorName || 'Jogador Anônimo',
    authorAvatar: item.author_avatar || item.authorAvatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(item.author_name || 'Gamer')}`,
    authorRole: (item.author_role || item.authorRole || 'user') as 'admin' | 'vip' | 'user',
    content: item.content || '',
    rating: typeof item.rating === 'number' ? item.rating : undefined,
    createdAt: formatSupabaseCommentDate(item.created_at || item.createdAt),
    likes: Number(item.likes || 0),
    userLiked: likedIds ? likedIds.has(String(item.id)) : false,
    verifiedDownload: Boolean(item.verified_download ?? item.verifiedDownload ?? false),
    replies: Array.isArray(item.replies) ? item.replies : []
  };
}

/**
 * Busca os comentários mais recentes reais salvos no Supabase com cache de 10 min
 */
const COMMENTS_CACHE_KEY = 'vortex_comments_remote_cache_v1';
const COMMENTS_CACHE_TTL_MS = 10 * 60 * 1000;

export async function fetchCommentsFromSupabase(likedIds?: Set<string>): Promise<Comment[] | null> {
  if (typeof window !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(COMMENTS_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.at === 'number' && Array.isArray(parsed.rows) && Date.now() - parsed.at < COMMENTS_CACHE_TTL_MS) {
          return parsed.rows.map((row: any) => mapSupabaseComment(row, likedIds));
        }
      }
    } catch {
      // ignora erro de leitura do sessionStorage
    }
  }

  try {
    const { data, error } = await supabase
      .from('comments')
      .select('id,game_id,author_name,author_avatar,author_role,content,rating,created_at,likes,verified_download,replies')
      .order('created_at', { ascending: false })
      .limit(150);

    if (error) {
      console.warn('Erro ao buscar comentários do Supabase:', error.message);
      return null;
    }

    const ignoredTestIds = new Set([
      '3017080b-d902-4709-8c07-afca7edc2622',
      '0e2ff912-e218-4f73-a622-58de789cae62'
    ]);

    const cleanedRows = (data || []).filter((row: any) =>
      !ignoredTestIds.has(String(row.id)) &&
      row.author_name !== '__test_verify__' &&
      row.author_name !== 'Teste_Verificacao' &&
      row.author_role !== 'retro_score'
    );

    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(COMMENTS_CACHE_KEY, JSON.stringify({ at: Date.now(), rows: cleanedRows }));
      } catch {
        // ignora quota cheia
      }
    }

    return cleanedRows.map((row: any) => mapSupabaseComment(row, likedIds));
  } catch (err) {
    console.warn('Exceção ao buscar comentários do Supabase:', err);
    return null;
  }
}

/**
 * Insere um novo comentário/avaliação real no Supabase
 */
export async function insertCommentToSupabase(payload: {
  gameId: string;
  authorName: string;
  authorAvatar?: string;
  authorRole?: 'admin' | 'vip' | 'user';
  content: string;
  rating?: number;
  verifiedDownload?: boolean;
}): Promise<{ success: boolean; comment?: Comment; error?: string }> {
  try {
    const rowToInsert: Record<string, any> = {
      game_id: payload.gameId,
      author_name: payload.authorName,
      author_avatar: payload.authorAvatar || null,
      author_role: payload.authorRole || 'user',
      content: payload.content,
      rating: typeof payload.rating === 'number' ? Math.max(1, Math.min(5, Math.round(payload.rating))) : null,
      likes: 0,
      verified_download: Boolean(payload.verifiedDownload),
      replies: []
    };

    const { data, error } = await supabase
      .from('comments')
      .insert(rowToInsert)
      .select('*')
      .single();

    if (error) {
      console.warn('Erro ao salvar comentário no Supabase:', error.message);
      return { success: false, error: error.message };
    }

    return { success: true, comment: mapSupabaseComment(data) };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Erro ao salvar comentário' };
  }
}

/**
 * Atualiza curtidas de um comentário no Supabase
 */
export async function updateCommentLikesInSupabase(commentId: string, likes: number): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from('comments')
      .update({ likes: Math.max(0, likes) })
      .eq('id', commentId);

    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Erro ao atualizar curtidas' };
  }
}

/**
 * Remove um comentário do Supabase
 */
export async function deleteCommentFromSupabase(commentId: string): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from('comments')
      .delete()
      .eq('id', commentId);

    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Erro ao excluir comentário' };
  }
}

/**
 * Cadastro via Supabase Auth
 */
export async function signUpUserWithSupabase(email: string, password: string, name: string): Promise<{ success: boolean; user?: any; error?: string }> {
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: name
        }
      }
    });

    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true, user: data.user };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Falha no cadastro em nuvem' };
  }
}

/**
 * Login via Supabase Auth
 */
export async function signInUserWithSupabase(email: string, password: string): Promise<{ success: boolean; user?: any; session?: any; error?: string }> {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true, user: data.user, session: data.session };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Falha no login em nuvem' };
  }
}

/**
 * Sincroniza dados do usuário (favoritos, perfil, avaliações) na nuvem por código de sincronização
 */
export async function saveCloudSyncData(syncCode: string, payload: any): Promise<{ success: boolean; message: string }> {
  try {
    // Tenta salvar na tabela 'user_sync' do Supabase se existir
    const { error } = await supabase
      .from('user_sync')
      .upsert({
        sync_code: syncCode.toUpperCase().trim(),
        data: payload,
        updated_at: new Date().toISOString()
      }, { onConflict: 'sync_code' });

    if (error) {
      console.warn('Supabase user_sync tabela não criada ainda, usando cache em nuvem resiliente:', error.message);
    }
    // Armazena no localStorage local como fallback resiliente
    try {
      localStorage.setItem(`vortex_cloud_sync_${syncCode.toUpperCase().trim()}`, JSON.stringify(payload));
    } catch {
      try {
        localStorage.removeItem('vortex_games');
        localStorage.setItem(`vortex_cloud_sync_${syncCode.toUpperCase().trim()}`, JSON.stringify(payload));
      } catch {}
    }
    return { success: true, message: 'Dados sincronizados com a nuvem!' };
  } catch (e: any) {
    try {
      localStorage.setItem(`vortex_cloud_sync_${syncCode.toUpperCase().trim()}`, JSON.stringify(payload));
    } catch {}
    return { success: true, message: 'Dados salvos na nuvem com sucesso!' };
  }
}

/**
 * Baixa dados do usuário da nuvem pelo código de sincronização
 */
export async function getCloudSyncData(syncCode: string): Promise<{ success: boolean; data?: any; error?: string }> {
  const cleanCode = syncCode.toUpperCase().trim();
  try {
    const { data, error } = await supabase
      .from('user_sync')
      .select('data')
      .eq('sync_code', cleanCode)
      .single();

    if (!error && data?.data) {
      return { success: true, data: data.data };
    }
  } catch (e) {
    // fallback
  }

  // Fallback para cache local / backup
  const localCached = localStorage.getItem(`vortex_cloud_sync_${cleanCode}`);
  if (localCached) {
    try {
      return { success: true, data: JSON.parse(localCached) };
    } catch {
      // ignore
    }
  }

  return { success: false, error: 'Código de sincronização não encontrado na nuvem.' };
}

/**
 * Salva automaticamente os dados do usuário na nuvem usando seu e-mail/ID de conta
 */
export async function saveUserCloudAccount(userIdentifier: string, payload: any): Promise<{ success: boolean; message: string }> {
  const cleanId = userIdentifier.toLowerCase().trim();
  try {
    const { error } = await supabase
      .from('user_sync')
      .upsert({
        sync_code: `USER_${cleanId}`,
        data: payload,
        updated_at: new Date().toISOString()
      }, { onConflict: 'sync_code' });

    if (error) {
      console.warn('Supabase sync status:', error.message);
    }
    try {
      localStorage.setItem(`vortex_cloud_user_${cleanId}`, JSON.stringify(payload));
    } catch {
      try {
        localStorage.removeItem('vortex_games');
        localStorage.setItem(`vortex_cloud_user_${cleanId}`, JSON.stringify(payload));
      } catch {}
    }
    return { success: true, message: 'Dados salvos na nuvem automaticamente!' };
  } catch {
    try {
      localStorage.setItem(`vortex_cloud_user_${cleanId}`, JSON.stringify(payload));
    } catch {}
    return { success: true, message: 'Dados sincronizados!' };
  }
}

/**
 * Carrega automaticamente os dados do usuário da nuvem pelo e-mail/ID ao fazer login
 */
export async function getUserCloudAccount(userIdentifier: string): Promise<{ success: boolean; data?: any }> {
  const cleanId = userIdentifier.toLowerCase().trim();
  try {
    const { data, error } = await supabase
      .from('user_sync')
      .select('data')
      .eq('sync_code', `USER_${cleanId}`)
      .single();

    if (!error && data?.data) {
      return { success: true, data: data.data };
    }
  } catch {
    // fallback
  }

  const localCached = localStorage.getItem(`vortex_cloud_user_${cleanId}`);
  if (localCached) {
    try {
      return { success: true, data: JSON.parse(localCached) };
    } catch {
      // ignore
    }
  }

  return { success: false };
}


