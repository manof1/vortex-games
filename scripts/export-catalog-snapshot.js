/**
 * scripts/export-catalog-snapshot.js
 * Exporta um snapshot estático ultracompacto do catálogo Supabase para
 * public/catalog-snapshot.json (pode ser servido via CDN estática / GitHub Pages / jsDelivr,
 * zerando as invocações Serverless na Vercel e o egress por visitante no Supabase).
 *
 * Uso:
 *   node scripts/export-catalog-snapshot.js
 *   node scripts/export-catalog-snapshot.js --out=public/catalog-snapshot.json
 */

import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://vcegxjfqmufdmyrhufan.supabase.co';
const DEFAULT_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZjZWd4amZxbXVmZG15cmh1ZmFuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEzMjgzOTAsImV4cCI6MjEwNjkwNDM5MH0.t-QVE78O6Clb4KKo8hhb1iXnIxXqhnxZgIoMK3D6Tdw';

const SLIM_COLUMNS = [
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

function compactSlimLinks(rawLinks, repackSize) {
  if (!Array.isArray(rawLinks)) return [];
  const out = [];
  const seen = new Set();
  for (const link of rawLinks) {
    if (!link || typeof link !== 'object') continue;
    const rawUrl = String(link.url || '');
    const low = rawUrl.toLowerCase();
    const labelLow = String(link.label || '').toLowerCase();
    const hostLow = String(link.hostName || '').toLowerCase();
    if (
      low.includes('riotpixels.com') ||
      labelLow.includes('riotpixels') ||
      hostLow.includes('riotpixels') ||
      low.includes('thezukostore') ||
      low.includes('zukostore') ||
      labelLow.includes('thezukostore') ||
      labelLow.includes('zukostore') ||
      hostLow.includes('thezukostore') ||
      hostLow.includes('zukostore')
    ) {
      continue;
    }
    const isArchiveRom = low.includes('archive.org/download/') || low.includes('archive.org/items/');
    const key = `${link.type || ''}|${link.format || ''}|${link.platform || ''}|${isArchiveRom ? low : ''}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const compact = {};
    if (link.type) compact.type = link.type;
    if (link.format) compact.format = link.format;
    if (link.platform) compact.platform = link.platform;
    if (link.size && link.size !== repackSize) compact.size = link.size;
    if (link.isPtBrAudio) compact.isPtBrAudio = true;
    if (link.language && String(link.language).toLowerCase().includes('dublado')) {
      compact.language = link.language;
    }
    if (isArchiveRom) compact.url = rawUrl;
    out.push(compact);
    if (out.length >= 3) break;
  }
  return out;
}

function compactRow(row) {
  const out = { id: row.id, title: row.title, slug: row.slug };
  if (row.cover_url) out.cover_url = row.cover_url;
  if (Array.isArray(row.genres) && row.genres.length > 0) out.genres = row.genres;
  if (Array.isArray(row.categories) && row.categories.length > 0) out.categories = row.categories;
  if (row.release_year) out.release_year = row.release_year;
  if (row.repacker) out.repacker = row.repacker;
  if (row.version) out.version = row.version;
  if (row.repack_size) out.repack_size = row.repack_size;
  if (row.crack_group) out.crack_group = row.crack_group;
  if (row.title_id) out.title_id = row.title_id;
  if (row.source_origin) out.source_origin = row.source_origin;
  if (row.has_pkg_format) out.has_pkg_format = true;
  if (row.has_pc_torrent) out.has_pc_torrent = true;
  if (row.has_pt_br_audio) out.has_pt_br_audio = true;
  if (row.has_pt_br_subs) out.has_pt_br_subs = true;
  if (Array.isArray(row.tags) && row.tags.length > 0) out.tags = row.tags;
  if (Array.isArray(row.languages) && row.languages.length > 0) out.languages = row.languages;
  if (Number(row.rating) > 0) out.rating = Number(row.rating);
  if (Number(row.total_votes) > 0) out.total_votes = Number(row.total_votes);
  if (Number(row.downloads_count) > 0) out.downloads_count = Number(row.downloads_count);
  if (Number(row.views_count) > 0) out.views_count = Number(row.views_count);
  if (row.is_featured) out.is_featured = true;
  if (row.is_trending) out.is_trending = true;
  if (row.created_at) out.created_at = row.created_at;
  if (row.platform) out.platform = row.platform;
  const links = compactSlimLinks(row.download_links, row.repack_size);
  if (links.length > 0) out.download_links = links;
  return out;
}

async function main() {
  const outArg = process.argv.find(a => a.startsWith('--out='));
  const outPath = path.resolve(outArg ? outArg.slice(6) : 'public/catalog-snapshot.json');

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    DEFAULT_ANON_KEY;

  const supabase = createClient(supabaseUrl, supabaseKey);
  const pageSize = 1000;
  let offset = 0;
  const allRows = [];

  while (true) {
    const { data, error } = await supabase
      .from('games')
      .select(SLIM_COLUMNS)
      .order('created_at', { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (error) {
      throw new Error(`Falha ao exportar página offset=${offset}: ${error.message}`);
    }
    if (!data || data.length === 0) break;

    for (const row of data) {
      if (/^zuko-(ps[1-5]|psp|vita)-/i.test(String(row?.id || ''))) continue;
      allRows.push(compactRow(row));
    }
    console.log(`Exportados ${allRows.length} jogos...`);
    if (data.length < pageSize) break;
    offset += pageSize;
  }

  const newestCreatedAt = allRows.reduce((max, g) => {
    const cur = g.created_at || '';
    return cur > max ? cur : max;
  }, '');

  const payload = JSON.stringify({
    generatedAt: new Date().toISOString(),
    newestCreatedAt,
    totalCount: allRows.length,
    games: allRows
  });

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, payload, 'utf8');
  const gzBytes = zlib.gzipSync(Buffer.from(payload)).length;
  console.log(
    `Snapshot salvo em ${outPath}: ${allRows.length} jogos | ${(payload.length / 1024 / 1024).toFixed(2)} MB bruto | ${(gzBytes / 1024 / 1024).toFixed(2)} MB gzip`
  );
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
