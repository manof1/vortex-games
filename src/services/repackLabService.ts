import { Game } from '../types';

export interface RepackLabBrowseItem {
  postId: number;
  slug: string;
  url: string;
  title: string;
  coverUrl: string;
  date: string;
  isAdult: boolean;
  sizeLabel: string;
}

export async function browseRepackLabCatalog(options?: {
  page?: number;
  filter?: 'all' | 'games' | 'adult';
}): Promise<{ page: number; total: number; totalPages: number; items: RepackLabBrowseItem[] }> {
  const page = options?.page || 1;
  const filter = options?.filter || 'all';
  const res = await fetch(
    `/api/repacklab?action=browse&page=${page}&filter=${encodeURIComponent(filter)}`
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Falha ao listar catálogo RepackLab (HTTP ${res.status})`);
  }
  return res.json();
}

export async function searchRepackLabLive(
  query: string,
  filter: 'all' | 'games' | 'adult' = 'all'
): Promise<RepackLabBrowseItem[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const res = await fetch(
    `/api/repacklab?action=search&q=${encodeURIComponent(clean)}&filter=${encodeURIComponent(filter)}`
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Falha ao buscar no RepackLab (HTTP ${res.status})`);
  }
  const json = await res.json();
  return Array.isArray(json?.items) ? json.items : [];
}

export async function importRepackLabGame(idOrUrl: number | string): Promise<Game> {
  const param =
    typeof idOrUrl === 'number'
      ? `id=${idOrUrl}`
      : `url=${encodeURIComponent(String(idOrUrl))}`;
  const res = await fetch(`/api/repacklab?action=import&${param}`);
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.game) {
    throw new Error(json?.error || `Falha ao importar jogo do RepackLab (HTTP ${res.status})`);
  }
  return json.game as Game;
}
