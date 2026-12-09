import { Game } from '../types';

export interface IgruhaBrowseItem {
  postId: string;
  url: string;
  title: string;
  coverUrl: string;
  sizeLabel: string;
  year?: string;
}

export async function browseIgruhaCatalog(options?: {
  page?: number;
  type?: 'all' | 'igruha' | 'portable' | 'gog';
}): Promise<{ page: number; totalPages: number; items: IgruhaBrowseItem[] }> {
  const page = options?.page || 1;
  const type = options?.type || 'all';
  const res = await fetch(
    `/api/igruha?action=browse&page=${page}&type=${encodeURIComponent(type)}`
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Falha ao listar catálogo Repack-Igruha (HTTP ${res.status})`);
  }
  return res.json();
}

export async function searchIgruhaLive(query: string): Promise<IgruhaBrowseItem[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const res = await fetch(`/api/igruha?action=search&q=${encodeURIComponent(clean)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Falha ao buscar no Repack-Igruha (HTTP ${res.status})`);
  }
  const json = await res.json();
  return Array.isArray(json?.items) ? json.items : [];
}

export async function importIgruhaGameFromUrl(url: string): Promise<Game> {
  const res = await fetch(`/api/igruha?action=import&url=${encodeURIComponent(url)}`);
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.game) {
    throw new Error(json?.error || `Falha ao importar jogo do Repack-Igruha (HTTP ${res.status})`);
  }
  return json.game as Game;
}
