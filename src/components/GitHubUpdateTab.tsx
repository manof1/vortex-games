import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  FolderArchive,
  FileCode2,
  Search,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Sparkles,
  FolderOpen
} from 'lucide-react';
import {
  ZipFileEntry,
  parseZipDirectory,
  extractZipEntryBytes,
  triggerFileDownload
} from '../utils/zipBrowserReader';

const MSDOS_KEY_PATHS = new Set([
  'README.md',
  'supabase/schema.sql',
  'api/dos-games.ts',
  'api/retro-games.ts',
  'api/igruha.ts',
  'api/repacklab.ts',
  'api/cron-sync.ts',
  'api/games.ts',
  'api/upcoming-releases.ts',
  'api/sitemap.ts',
  'api/igdb.ts',
  'api/nexus.ts',
  'scripts/sync-daily-backfill.js',
  'scripts/sync-dos-games.js',
  'scripts/sync-igruha.js',
  'scripts/sync-repacklab.js',
  'scripts/export-catalog-snapshot.js',
  'scripts/create-zip.py',
  'src/services/dosGamesService.ts',
  'src/services/retroPlayerService.ts',
  'src/services/igruhaService.ts',
  'src/services/repackLabService.ts',
  'src/services/supabaseClient.ts',
  'src/services/urlRoutingService.ts',
  'src/services/autoSyncService.ts',
  'src/services/supabaseSchemaService.ts',
  'src/services/sourceScannerService.ts',
  'src/services/pkgScraperService.ts',
  'src/services/consoleAutoPostService.ts',
  'src/services/zukoTapochekService.ts',
  'src/data/mockGames.ts',
  'src/data/igruhaPresets.ts',
  'src/data/repackLabPresets.ts',
  'src/data/thematicLists.ts',
  'src/data/pkgTestLabGames.ts',
  'src/data/supabasePresets.ts',
  'src/data/zukoTapochekPresets.ts',
  'src/components/AuthModal.tsx',
  'src/components/CreatorAuthModal.tsx',
  'src/components/FilterBar.tsx',
  'src/components/Header.tsx',
  'src/components/Footer.tsx',
  'src/components/HeroBanner.tsx',
  'src/components/SidebarBanners.tsx',
  'src/components/GameCard.tsx',
  'src/components/GameDetailModal.tsx',
  'src/components/GameRequestModal.tsx',
  'src/components/DosGamesPlayer.tsx',
  'src/components/RetroGamesPlayer.tsx',
  'src/components/RetroRankingModal.tsx',
  'src/components/AdminPanelModal.tsx',
  'src/components/PkgTestLabModal.tsx',
  'src/components/GitHubUpdateTab.tsx',
  'src/components/UserMenuModal.tsx',
  'src/components/UserLibraryView.tsx',
  'src/components/ConsoleAutomationHubTab.tsx',
  'src/components/SourceScannerModal.tsx',
  'src/components/ReleaseCalendarSection.tsx',
  'src/i18n/translations.ts',
  'src/context/GameContext.tsx',
  'src/types/index.ts',
  'src/App.tsx',
  'src/utils/adultUtils.ts',
  'src/utils/zipBrowserReader.ts',
  'src/utils/jsdosComposer.ts',
  'src/utils/linkFilters.ts',
  'src/utils/imageUtils.ts',
  'src/utils/ratingUtils.ts',
  'src/utils/magnetUtils.ts',
  'vercel.json',
  'package.json',
  'vite.config.ts',
  'index.html',
  'public/covers/psp.svg',
  'public/covers/psvita.svg',
  'public/covers/wii.svg',
  'public/covers/dreamcast.svg'
]);

type FolderFilter = 'all' | 'msdos' | 'api' | 'components' | 'services_data' | 'root_scripts';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const GitHubUpdateTab: React.FC = () => {
  const [zipBuffer, setZipBuffer] = useState<ArrayBuffer | null>(null);
  const [entries, setEntries] = useState<ZipFileEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [folderFilter, setFolderFilter] = useState<FolderFilter>('msdos');
  const [downloadingFile, setDownloadingFile] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const loadZipIndex = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`/vortex-games.zip?t=${Date.now()}`, { cache: 'no-store' });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || contentType.includes('text/html')) {
        throw new Error('Os arquivos ZIP são gerados e baixados direto pelo Ambiente de Teste no Google AI Studio.');
      }
      const buffer = await res.arrayBuffer();
      const parsed = parseZipDirectory(buffer);
      setZipBuffer(buffer);
      setEntries(parsed);
    } catch (err: any) {
      setLoadError(err?.message || 'Não foi possível carregar a lista de arquivos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadZipIndex();
  }, []);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter(entry => {
      if (folderFilter === 'msdos' && !MSDOS_KEY_PATHS.has(entry.name)) return false;
      if (folderFilter === 'api' && !entry.name.startsWith('api/')) return false;
      if (folderFilter === 'components' && !entry.name.startsWith('src/components/')) return false;
      if (
        folderFilter === 'services_data' &&
        !entry.name.startsWith('src/services/') &&
        !entry.name.startsWith('src/data/') &&
        !entry.name.startsWith('src/context/') &&
        !entry.name.startsWith('src/utils/')
      ) {
        return false;
      }
      if (
        folderFilter === 'root_scripts' &&
        (entry.name.startsWith('src/') || entry.name.startsWith('api/'))
      ) {
        return false;
      }
      if (q && !entry.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [entries, folderFilter, searchQuery]);

  const handleDownloadSingleFile = async (entry: ZipFileEntry) => {
    if (!zipBuffer) return;
    setDownloadingFile(entry.name);
    setFeedbackMsg(null);
    try {
      const bytes = await extractZipEntryBytes(zipBuffer, entry);
      const justFileName = entry.name.split('/').pop() || entry.name;
      triggerFileDownload(bytes, justFileName);
      setFeedbackMsg(`Arquivo "${justFileName}" baixado! Coloque na pasta "${entry.name.includes('/') ? entry.name.slice(0, entry.name.lastIndexOf('/')) : 'raiz'}" do GitHub.`);
    } catch (err: any) {
      setLoadError(err?.message || 'Falha ao extrair arquivo individual.');
    } finally {
      setDownloadingFile(null);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-6 animate-fadeIn">
      {/* Banner Principal */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-950/60 via-slate-900 to-cyan-950/60 border-2 border-emerald-500/40 space-y-4 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-emerald-400 text-slate-950">
                CENTRAL DE ATUALIZAÇÃO GITHUB
              </span>
              <span className="text-xs text-emerald-300 font-mono">
                BOX161 TORRENT • {entries.length || 96} arquivos prontos
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white font-display">
              Todos os Arquivos do Site para Atualizar o GitHub & Vercel
            </h2>
            <p className="text-xs text-slate-300 max-w-3xl leading-relaxed">
              Aqui ficam os pacotes ZIP já divididos dentro do limite do GitHub (<strong>máx. 100 arquivos e 25 MB por envio web</strong>) — incluindo os <strong>5 Repositórios de Consoles (+100/dia)</strong>, <strong>MS-DOS</strong> e a <strong>Regra Diária</strong>.
            </p>
          </div>

          <a
            href="https://github.com/manof1/vortex-games"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition-all shrink-0 self-start lg:self-center"
          >
            <span>Abrir GitHub</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* 2 Botões Principais de Download */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <a
            href="/msdos-update.zip"
            download="box161-atualizacao.zip"
            className="flex items-center justify-between gap-3 p-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-lg shadow-amber-500/20 transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-slate-950/15">
                <Sparkles className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div>
                <div className="text-sm font-black">Baixar Pacote de Atualização (.zip)</div>
                <div className="text-[11px] font-bold opacity-85">
                  {MSDOS_KEY_PATHS.size} arquivos atualizados (5 Consoles + Bloqueio Zuko + MS-DOS) • Dentro do limite de 100 arquivos
                </div>
              </div>
            </div>
            <Download className="w-5 h-5 shrink-0 group-hover:translate-y-0.5 transition-transform" />
          </a>

          <a
            href="/vortex-games.zip"
            download="vortex-games.zip"
            className="flex items-center justify-between gap-3 p-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 shadow-lg shadow-cyan-500/20 transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-slate-950/15">
                <FolderArchive className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div>
                <div className="text-sm font-black">Baixar Projeto Completo (vortex-games.zip)</div>
                <div className="text-[11px] font-bold opacity-85">
                  Todos os {entries.length || 101} arquivos do sistema completo
                </div>
              </div>
            </div>
            <Download className="w-5 h-5 shrink-0 group-hover:translate-y-0.5 transition-transform" />
          </a>
        </div>

        {/* 2 Partes Divididas (para enviar no GitHub sem passar do limite de 100 arquivos) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <a
            href="/vortex-games-parte1.zip"
            download="vortex-games-parte1.zip"
            className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100 border border-emerald-500/40 transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-300">
                <FolderArchive className="w-4 h-4 stroke-[2.5]" />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-black text-white">Projeto Dividido — Parte 1 de 2 (.zip)</div>
                <div className="text-[11px] text-emerald-200/85">
                  {entries.length ? Math.ceil(entries.length / 2) : 51} arquivos • Envie primeiro no GitHub
                </div>
              </div>
            </div>
            <Download className="w-4 h-4 text-emerald-300 shrink-0 group-hover:translate-y-0.5 transition-transform" />
          </a>

          <a
            href="/vortex-games-parte2.zip"
            download="vortex-games-parte2.zip"
            className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100 border border-emerald-500/40 transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-300">
                <FolderArchive className="w-4 h-4 stroke-[2.5]" />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-black text-white">Projeto Dividido — Parte 2 de 2 (.zip)</div>
                <div className="text-[11px] text-emerald-200/85">
                  {entries.length ? Math.floor(entries.length / 2) : 50} arquivos • Envie em seguida no GitHub
                </div>
              </div>
            </div>
            <Download className="w-4 h-4 text-emerald-300 shrink-0 group-hover:translate-y-0.5 transition-transform" />
          </a>
        </div>
      </div>

      {/* Aviso importante sobre porque o MS-DOS pode não ter aparecido */}
      <div className="p-4 sm:p-5 rounded-2xl bg-amber-950/25 border border-amber-500/35 space-y-2.5">
        <div className="flex items-center gap-2 text-amber-300 font-bold text-xs sm:text-sm">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Por que o MS-DOS não apareceu quando você enviou antes? (Leia antes de enviar!)</span>
        </div>
        <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-300 leading-relaxed">
          <li>
            <strong className="text-white">Extraia o ZIP primeiro:</strong> Clique com o botão direito no arquivo baixado e clique em <strong>"Extrair Tudo"</strong>. Nunca envie o arquivo <code>.zip</code> fechado para o GitHub.
          </li>
          <li>
            <strong className="text-white">NÃO arraste a pasta inteira de fora:</strong> Se você arrastar a pasta <code>vortex-games</code> ou <code>box161-atualizacao</code> fechada para o GitHub, ele cria uma subpasta errada e o site continua antigo. <strong>Abra a pasta extraída</strong>, entre dentro dela, selecione o que está dentro (<code>api</code>, <code>src</code>, <code>index.html</code>...) e arraste para a tela inicial do seu repositório no GitHub.
          </li>
          <li>
            <strong className="text-white">Use o Pacote de Atualização (.zip) ou Parte 1 + Parte 2:</strong> O pacote completo passa de 100 arquivos ({entries.length || 112} no total) e o GitHub Web limita a <strong>100 arquivos por envio</strong>. Já os arquivos <strong>Pacote de Atualização ({MSDOS_KEY_PATHS.size} arquivos)</strong> ou <strong>Parte 1 ({entries.length ? Math.ceil(entries.length / 2) : 56}) + Parte 2 ({entries.length ? Math.floor(entries.length / 2) : 56})</strong> ficam bem abaixo desse limite e têm menos de 1 MB cada!
          </li>
        </ol>
      </div>

      {feedbackMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {loadError && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs flex items-center justify-between gap-2">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadZipIndex}
            className="px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 font-bold cursor-pointer"
          >
            Tentar Novamente
          </button>
        </div>
      )}

      {/* Explorador Individual de Arquivos */}
      <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-cyan-400" />
              <span>Lista Completa de Arquivos ({filteredEntries.length} exibidos)</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Quer atualizar só 1 ou 2 arquivos específicos no GitHub? Clique em <strong>Baixar</strong> em qualquer linha abaixo.
            </p>
          </div>

          <button
            type="button"
            onClick={loadZipIndex}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar Lista</span>
          </button>
        </div>

        {/* Filtros de Pasta + Busca */}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'msdos' as const, label: '👾 Arquivos MS-DOS & BOX161' },
              { id: 'all' as const, label: `📁 Todos (${entries.length})` },
              { id: 'api' as const, label: '⚡ api/' },
              { id: 'components' as const, label: '🧩 src/components/' },
              { id: 'services_data' as const, label: '🗄️ services & data' },
              { id: 'root_scripts' as const, label: '⚙️ Raiz & scripts' }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFolderFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  folderFilter === tab.id
                    ? 'bg-cyan-500 text-slate-950 shadow-sm'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative md:ml-auto md:w-72">
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Filtrar arquivo (ex: FilterBar, dos)..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
          </div>
        </div>

        {/* Tabela de Arquivos */}
        {loading ? (
          <div className="py-10 text-center text-xs text-slate-400">
            Carregando lista completa dos arquivos do projeto...
          </div>
        ) : (
          <div className="max-h-[420px] overflow-y-auto rounded-xl border border-slate-800 divide-y divide-slate-800/80 bg-slate-950/80">
            {filteredEntries.map(entry => {
              const isMsDosFile = MSDOS_KEY_PATHS.has(entry.name);
              return (
                <div
                  key={entry.name}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-900/80 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileCode2 className={`w-4 h-4 shrink-0 ${isMsDosFile ? 'text-amber-400' : 'text-cyan-400'}`} />
                    <span className="text-xs font-mono text-slate-200 truncate">{entry.name}</span>
                    {isMsDosFile && (
                      <span className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-bold shrink-0">
                        MS-DOS / Atualizado
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[11px] font-mono text-slate-500">
                      {formatBytes(entry.uncompressedSize)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDownloadSingleFile(entry)}
                      disabled={downloadingFile === entry.name}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-cyan-500 text-cyan-300 hover:text-slate-950 text-[11px] font-bold transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3 h-3" />
                      <span>{downloadingFile === entry.name ? 'Baixando...' : 'Baixar'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
            {filteredEntries.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-500">
                Nenhum arquivo encontrado com esse filtro.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
