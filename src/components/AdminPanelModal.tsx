import React, { useState } from 'react';
import { 
  X, 
  Sparkles, 
  Plus, 
  Trash2, 
  Edit3, 
  Search, 
  Download, 
  Save, 
  RefreshCw, 
  ShieldCheck, 
  Database, 
  Layers, 
  Sliders, 
  CheckCircle2, 
  ExternalLink,
  HardDrive,
  Copy,
  Check,
  Flame,
  Rss,
  Clock,
  Play,
  Terminal,
  FileCode,
  CheckCheck,
  Gamepad2,
  Disc,
  Volume2,
  FileArchive,
  Upload,
  AlertTriangle,
  Info,
  Globe,
  FileText,
  Zap,
  Lock
} from 'lucide-react';
import { Game, IgdbSearchResult } from '../types';
import { useGame } from '../context/GameContext';
import { searchIgdbGames, convertIgdbResultToGame } from '../services/igdbService';
import { getFitGirlPresetCatalog, parseFitGirlRssXml, FITGIRL_SUPABASE_SYNC_SCRIPT } from '../services/fitgirlService';
import { getBrotherGamePresetCatalog, parseBrotherGameRssXml, fetchBrotherGameLiveFeed, BROTHERGAME_RSS_URL } from '../services/brotherGameService';
import { getFourFNetPresetCatalog, fetchFourFNetLivePosts } from '../services/fourFNetService';
import { getDosGamesPresetCatalog, fetchDosGamesCatalog, fetchDosGameDetail } from '../services/dosGamesService';
import { browseIgruhaCatalog, searchIgruhaLive, importIgruhaGameFromUrl, IgruhaBrowseItem } from '../services/igruhaService';
import { browseRepackLabCatalog, searchRepackLabLive, importRepackLabGame, RepackLabBrowseItem } from '../services/repackLabService';
import { IGRUHA_PRESET_GAMES } from '../data/igruhaPresets';
import { GITHUB_ACTIONS_WORKFLOW_YAML, VERCEL_CRON_JSON } from '../services/autoSyncService';
import { ZUKO_TAPOCHEK_PRESETS } from '../data/zukoTapochekPresets';
import { createZukoTapochekGame, ZUKO_TAPOCHEK_SUPABASE_SCRIPT } from '../services/zukoTapochekService';
import { ROMSPURE_DLPS_PRESETS, ROMSPURE_DLPS_SUPABASE_SCRIPT } from '../data/romspureDlpsPresets';
import { pullGameDataFromSources } from '../services/pkgScraperService';
import { normalizeTitleForComparison } from '../data/playstationGameMedia';
import { SUPABASE_SCHEMA_SQL } from '../services/supabaseSchemaService';
import { SUPABASE_URL, SUPABASE_ANON_KEY, testSupabaseConnection, upsertGameToSupabase } from '../services/supabaseClient';
import { getGameCover, handleImageError } from '../utils/imageUtils';
import { ConsoleAutomationHubTab } from './ConsoleAutomationHubTab';

interface AdminPanelModalProps {
  onClose: () => void;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({ onClose }) => {
  const { 
    games, 
    comments, 
    addGame, 
    updateGame, 
    deleteGame, 
    deleteComment, 
    exportDatabaseJson, 
    importDatabaseJson,
    resetDatabaseToDefault,
    autoSyncConfig,
    syncLogs,
    toggleAutoSync,
    triggerManualSync,
    hydrateGameById
  } = useGame();

  const [activeTab, setActiveTab] = useState<'igdb' | 'fitgirl' | 'brothergame' | '4fnet' | 'igruha' | 'repacklab' | 'dosgames' | 'zukotapochek' | 'romspuredlps' | 'autoconsole' | 'manage' | 'comments' | 'backup'>('igdb');

  // Brother Game Tab states
  const [brotherGameRssText, setBrotherGameRssText] = useState('');
  const [brotherGameImportedCount, setBrotherGameImportedCount] = useState<number | null>(null);
  const [isFetchingBrotherGameLive, setIsFetchingBrotherGameLive] = useState(false);
  const [brotherGameLiveResult, setBrotherGameLiveResult] = useState<Game[] | null>(null);
  const [brotherGameLiveError, setBrotherGameLiveError] = useState<string | null>(null);

  // 4FNet Tab states
  const [fourFNetSearch, setFourFNetSearch] = useState('');
  const [fourFNetPage, setFourFNetPage] = useState(1);
  const [fourFNetTotalPosts, setFourFNetTotalPosts] = useState<number>(2743);
  const [fourFNetTotalPages, setFourFNetTotalPages] = useState<number>(1);
  const [isFetchingFourFNet, setIsFetchingFourFNet] = useState(false);
  const [fourFNetLiveResult, setFourFNetLiveResult] = useState<Game[] | null>(null);
  const [fourFNetError, setFourFNetError] = useState<string | null>(null);
  const [fourFNetImportedCount, setFourFNetImportedCount] = useState<number | null>(null);

  // MS-DOS (dos.games) Tab states
  const [dosSearch, setDosSearch] = useState('');
  const [dosPage, setDosPage] = useState(1);
  const [dosTotalApprox, setDosTotalApprox] = useState<number>(1666);
  const [dosTotalPagesApprox, setDosTotalPagesApprox] = useState<number>(28);
  const [isFetchingDos, setIsFetchingDos] = useState(false);
  const [dosLiveResult, setDosLiveResult] = useState<Game[] | null>(null);
  const [dosError, setDosError] = useState<string | null>(null);
  const [dosImportedCount, setDosImportedCount] = useState<number | null>(null);
  const [isImportingDosId, setIsImportingDosId] = useState<string | null>(null);

  // Repack-Igruha Hub Tab states
  const [igruhaSearch, setIgruhaSearch] = useState('');
  const [igruhaPage, setIgruhaPage] = useState(1);
  const [igruhaTotalPages, setIgruhaTotalPages] = useState(353);
  const [igruhaFilterType, setIgruhaFilterType] = useState<'all' | 'igruha' | 'portable' | 'gog'>('all');
  const [igruhaItems, setIgruhaItems] = useState<IgruhaBrowseItem[] | null>(null);
  const [isFetchingIgruha, setIsFetchingIgruha] = useState(false);
  const [igruhaError, setIgruhaError] = useState<string | null>(null);
  const [importingIgruhaUrl, setImportingIgruhaUrl] = useState<string | null>(null);
  const [igruhaImportedCount, setIgruhaImportedCount] = useState<number | null>(null);
  const [igruhaDirectUrl, setIgruhaDirectUrl] = useState('');

  // RepackLab Hub Tab states
  const [repackLabSearch, setRepackLabSearch] = useState('');
  const [repackLabPage, setRepackLabPage] = useState(1);
  const [repackLabTotalPages, setRepackLabTotalPages] = useState(1000);
  const [repackLabTotalPosts, setRepackLabTotalPosts] = useState(20962);
  const [repackLabFilter, setRepackLabFilter] = useState<'all' | 'games' | 'adult'>('all');
  const [repackLabItems, setRepackLabItems] = useState<RepackLabBrowseItem[] | null>(null);
  const [isFetchingRepackLab, setIsFetchingRepackLab] = useState(false);
  const [repackLabError, setRepackLabError] = useState<string | null>(null);
  const [importingRepackLabId, setImportingRepackLabId] = useState<number | null>(null);
  const [repackLabImportedCount, setRepackLabImportedCount] = useState<number | null>(null);

  // RomsPure & DLPSGame Tab states
  const [romspurePlatformFilter, setRomspurePlatformFilter] = useState<'ALL' | 'PS1' | 'PS2' | 'PS3' | 'PS4' | 'PSP' | 'Switch' | 'N64' | 'GBA'>('ALL');
  const [romspureSearch, setRomspureSearch] = useState('');
  const [romspureImportedCount, setRomspureImportedCount] = useState<number | null>(null);
  const [copiedRomspureScript, setCopiedRomspureScript] = useState(false);
  const [singleImportSuccess, setSingleImportSuccess] = useState<string | null>(null);
  const [customConsoleUrl, setCustomConsoleUrl] = useState('');
  const [isPullingConsoleUrl, setIsPullingConsoleUrl] = useState(false);
  const [consolePullResult, setConsolePullResult] = useState<Game | null>(null);
  const [consolePullError, setConsolePullError] = useState<string | null>(null);

  // IGDB Search state
  const [igdbQuery, setIgdbQuery] = useState('');
  const [isSearchingIgdb, setIsSearchingIgdb] = useState(false);
  const [igdbResults, setIgdbResults] = useState<IgdbSearchResult[]>([]);
  const [selectedIgdb, setSelectedIgdb] = useState<IgdbSearchResult | null>(null);

  // FitGirl Tab states
  const [fitgirlRssText, setFitgirlRssText] = useState('');
  const [importedCount, setImportedCount] = useState<number | null>(null);
  const [copiedSyncScript, setCopiedSyncScript] = useState(false);
  const [copiedGithubYaml, setCopiedGithubYaml] = useState(false);
  const [copiedVercelCron, setCopiedVercelCron] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [isSyncingNow, setIsSyncingNow] = useState(false);
  const [isRunningDailyBackfill, setIsRunningDailyBackfill] = useState(false);
  const [isRunningConsoleBackfill, setIsRunningConsoleBackfill] = useState(false);
  const [dailyBackfillReport, setDailyBackfillReport] = useState<any | null>(null);
  const [dailyBackfillError, setDailyBackfillError] = useState<string | null>(null);

  // TheZukoStore & Tapochek Tab states
  const [zukoTitle, setZukoTitle] = useState('');
  const [zukoTitleId, setZukoTitleId] = useState('CUSA-');
  const [zukoFirmware, setZukoFirmware] = useState('FW 5.05 - 11.00');
  const [zukoPkgUrl, setZukoPkgUrl] = useState('');
  const [zukoTorrentUrl, setZukoTorrentUrl] = useState('');
  const [zukoPatchPtBrUrl, setZukoPatchPtBrUrl] = useState('');
  const [zukoHasAudio, setZukoHasAudio] = useState(true);
  const [zukoHasSubs, setZukoHasSubs] = useState(true);
  const [zukoSize, setZukoSize] = useState('42.0 GB');
  const [zukoGenre, setZukoGenre] = useState('Ação');
  const [zukoCoverUrl, setZukoCoverUrl] = useState('');
  const [zukoImportedCount, setZukoImportedCount] = useState<number | null>(null);
  const [copiedZukoScript, setCopiedZukoScript] = useState(false);

  // Form state for publishing game
  const [repacker, setRepacker] = useState('FitGirl Repack');
  const [repackSize, setRepackSize] = useState('45.0 GB');
  const [crackStatus, setCrackStatus] = useState<'Crackeado' | 'DRM Free' | 'Emulação Steam' | 'Bypass'>('Crackeado');
  const [magnetUrl, setMagnetUrl] = useState('');
  const [pkgUrl, setPkgUrl] = useState('');
  const [titleId, setTitleId] = useState('');
  const [isPtBr, setIsPtBr] = useState(true);
  const [sourceOrigin, setSourceOrigin] = useState<'Tapochek.net' | 'FitGirl' | 'Scene' | '4FNet' | 'BrotherGame'>('Tapochek.net');
  const [publishedSuccess, setPublishedSuccess] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [copiedRlsSql, setCopiedRlsSql] = useState(false);
  const [copiedVarName, setCopiedVarName] = useState<string | null>(null);
  const [supabaseTestStatus, setSupabaseTestStatus] = useState<{ testing: boolean; checked: boolean; success: boolean; message: string; count?: number }>({
    testing: false,
    checked: false,
    success: false,
    message: ''
  });

  const handleTestSupabase = async () => {
    setSupabaseTestStatus({ testing: true, checked: false, success: false, message: '' });
    const result = await testSupabaseConnection();
    setSupabaseTestStatus({
      testing: false,
      checked: true,
      success: result.success,
      message: result.message,
      count: result.count
    });
  };

  const [syncingAllToSupabase, setSyncingAllToSupabase] = useState(false);
  const [syncAllSupabaseResult, setSyncAllSupabaseResult] = useState<{ success: boolean; message: string } | null>(null);

  const handleSyncAllToSupabase = async () => {
    setSyncingAllToSupabase(true);
    setSyncAllSupabaseResult(null);
    let count = 0;
    let lastError = '';
    for (const game of games) {
      const res = await upsertGameToSupabase(game);
      if (res.success) {
        count++;
      } else {
        lastError = res.error || 'Erro RLS';
      }
    }
    setSyncingAllToSupabase(false);
    if (count > 0 && !lastError) {
      setSyncAllSupabaseResult({
        success: true,
        message: `${count} jogos enviados com sucesso para o Supabase!`
      });
      handleTestSupabase();
    } else if (count > 0 && lastError) {
      setSyncAllSupabaseResult({
        success: true,
        message: `${count}/${games.length} jogos enviados. Último aviso: ${lastError}`
      });
      handleTestSupabase();
    } else {
      setSyncAllSupabaseResult({
        success: false,
        message: `Falha ao enviar: ${lastError}. Execute o comando SQL de liberação RLS no Supabase primeiro!`
      });
    }
  };

  // Search existing posts
  const [postSearch, setPostSearch] = useState('');

  // Editing existing game modal state
  const [editingGame, setEditingGame] = useState<Game | null>(null);
  const [editNotification, setEditNotification] = useState<string | null>(null);

  // Search IGDB API
  const handleSearchIgdb = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!igdbQuery.trim()) return;

    setIsSearchingIgdb(true);
    try {
      const results = await searchIgdbGames(igdbQuery);
      setIgdbResults(results);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSearchingIgdb(false);
    }
  };

  // Select an IGDB game to prepare publish
  const handleSelectIgdb = (item: IgdbSearchResult) => {
    setSelectedIgdb(item);
    // Auto-generate suggested magnet link
    setMagnetUrl(`magnet:?xt=urn:btih:${Math.random().toString(36).substring(2, 15)}${Math.random().toString(36).substring(2, 15)}&dn=${encodeURIComponent(item.name + '-' + repacker)}&tr=udp%3A%2F%2Ftracker.opentrackr.org%3A1337%2Fannounce`);
  };

  // Publish game to store
  const handlePublishGame = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIgdb) return;

    const newGame = convertIgdbResultToGame(
      selectedIgdb,
      magnetUrl,
      repacker,
      repackSize,
      crackStatus
    );

    newGame.hasPtBrAudio = isPtBr;
    newGame.hasPtBrSubs = isPtBr;
    newGame.sourceOrigin = sourceOrigin;
    if (titleId.trim()) newGame.titleId = titleId.trim();

    if ([pkgUrl, magnetUrl].some(u => /thezukostore|zukostore/i.test(u || ''))) {
      alert('Fonte TheZukoStore bloqueada permanentemente por excesso de anúncios.');
      return;
    }

    if (pkgUrl.trim()) {
      newGame.hasPkgFormat = true;
      newGame.downloadLinks.push({
        id: `dl-pkg-${Date.now()}`,
        type: 'pkg',
        format: 'pkg',
        platform: 'PS4',
        label: `Arquivo PKG Console (${titleId || 'CUSA'} - ${sourceOrigin})`,
        url: pkgUrl.trim(),
        size: repackSize,
        titleId: titleId.trim() || 'CUSA-PKG',
        firmware: 'FW 5.05 - 11.00',
        isPtBrAudio: isPtBr,
        isPtBrSubs: isPtBr,
        hostName: sourceOrigin
      });
    }

    addGame(newGame);
    setPublishedSuccess(true);
    setSelectedIgdb(null);
    setIgdbQuery('');
    setIgdbResults([]);
    setPkgUrl('');
    setTitleId('');

    setTimeout(() => {
      setPublishedSuccess(false);
      setActiveTab('manage');
    }, 1500);
  };

  // Puxar jogo diretamente de link do RomsPure.cc ou DLPSGame.com
  const handlePullFromConsoleUrl = async () => {
    if (!customConsoleUrl.trim()) return;
    setIsPullingConsoleUrl(true);
    setConsolePullError(null);
    setConsolePullResult(null);

    try {
      const raw = customConsoleUrl.trim();
      let defaultPlat = 'PS1';
      if (raw.includes('sony-playstation-2') || raw.includes('-ps2-')) defaultPlat = 'PS2';
      else if (raw.includes('sony-playstation-3') || raw.includes('-ps3-')) defaultPlat = 'PS3';
      else if (raw.includes('sony-playstation-4') || raw.includes('-ps4-')) defaultPlat = 'PS4';
      else if (raw.includes('sony-playstation-portable') || raw.includes('-psp-')) defaultPlat = 'PSP';
      else if (raw.includes('sony-playstation-vita') || raw.includes('-psvita-')) defaultPlat = 'PS Vita';
      else if (raw.includes('nintendo-switch') || raw.includes('-switch-')) defaultPlat = 'Switch';
      else if (raw.includes('nintendo-64') || raw.includes('-n64-')) defaultPlat = 'N64';
      else if (raw.includes('gameboy-advance') || raw.includes('-gba-')) defaultPlat = 'GBA';

      // 1. Verificar se já existe nos presets ricos
      const existingPreset = ROMSPURE_DLPS_PRESETS.find(p => 
        (p.sourceUrl && raw.toLowerCase().includes(p.sourceUrl.toLowerCase())) || 
        raw.toLowerCase().includes(p.slug.toLowerCase())
      );
      if (existingPreset) {
        setConsolePullResult(existingPreset);
        setIsPullingConsoleUrl(false);
        return;
      }

      // 2. Extrair informações inteligentes e mídia ao vivo
      const scraped = await pullGameDataFromSources(raw, defaultPlat);
      if (!scraped || !scraped.title) {
        throw new Error('Não foi possível identificar o título do jogo a partir desta URL. Verifique o link e tente novamente.');
      }

      const isRomsPure = raw.includes('romspure.cc');
      const isDlps = raw.includes('dlpsgame.com');
      const sourceWeb = isRomsPure ? 'RomsPure' : isDlps ? 'DLPSGame' : 'Consoles Hub';
      const cleanSlug = scraped.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const finalId = `${cleanSlug}-${scraped.platform.toLowerCase()}-${sourceWeb.toLowerCase()}`;

      const newGame: Game = {
        id: finalId,
        title: scraped.title,
        slug: `${cleanSlug}-${scraped.platform.toLowerCase()}-rom`,
        coverUrl: scraped.coverUrl || 'https://raw.githubusercontent.com/libretro-thumbnails/Sony_-_PlayStation/master/Named_Boxarts/Castlevania%20-%20Symphony%20of%20the%20Night%20(USA).png',
        bannerUrl: scraped.bannerUrl || scraped.coverUrl,
        shortDescription: `Edição preservada do clássico ${scraped.title} para ${scraped.platform}. Dumps e arquivos verificados via ${sourceWeb}. Formato: ${scraped.format || 'ISO/ROM'}, tamanho estimado de ${scraped.fileSize || '1.2 GB'}.`,
        description: scraped.description || `Mergulhe no universo de ${scraped.title} no console ${scraped.platform}. Jogo testado para rodar em emuladores modernos (PCSX2, DuckStation, RetroArch, PPSSPP) ou consoles desbloqueados.`,
        genres: ['Ação', 'Aventura', 'Console Clássico'],
        categories: [scraped.platform, 'Preservação de Consoles', sourceWeb],
        releaseYear: typeof scraped.releaseYear === 'number' ? scraped.releaseYear : parseInt(String(scraped.releaseYear || '2005')),
        releaseDate: scraped.releaseDate || (scraped.releaseYear ? `01/01/${scraped.releaseYear}` : '01/01/2005'),
        developer: scraped.developer || 'Estúdio Oficial',
        publisher: scraped.publisher || 'Distribuidora Oficial',
        rating: 0,
        totalVotes: 0,
        repackInfo: {
          repacker: `${sourceWeb} Preservation Archive`,
          version: `v1.0 (${scraped.region || 'NTSC-U'})`,
          repackSize: scraped.fileSize || '1.2 GB',
          originalSize: scraped.fileSize || '1.2 GB',
          crackStatus: 'DRM Free',
          crackGroup: `${scraped.platform} Scene`
        },
        downloadLinks: [
          {
            id: `dl-${finalId}-1`,
            type: scraped.format === 'PKG' ? 'pkg' : 'direct',
            format: (scraped.format?.toLowerCase() as any) || 'iso',
            platform: scraped.platform as any,
            label: `Download Direto (${sourceWeb} - ${scraped.fileSize || '1.2 GB'})`,
            url: raw,
            size: scraped.fileSize || '1.2 GB',
            titleId: scraped.titleId,
            firmware: scraped.firmware || `${scraped.platform} Emulador / CFW`,
            isPtBrSubs: true,
            hostName: `${sourceWeb}.cc`
          }
        ],
        screenshots: scraped.screenshots?.length ? scraped.screenshots : [scraped.coverUrl],
        systemRequirements: {
          minimum: { os: `${scraped.platform} ou Emulador`, processor: 'Dual Core 2.5GHz', memory: '4 GB RAM', graphics: 'DirectX 11', storage: '4 GB', directx: '11' },
          recommended: { os: `${scraped.platform} ou Emulador`, processor: 'Quad Core 3.5GHz', memory: '8 GB RAM', graphics: 'DirectX 12', storage: '8 GB', directx: '12' }
        },
        tags: [scraped.platform, scraped.format || 'ISO', sourceWeb, 'Console', 'BOX161 TORRENT'],
        downloadsCount: 0,
        viewsCount: 0,
        createdAt: new Date().toISOString(),
        hasPtBrSubs: true,
        hasPkgFormat: scraped.format === 'PKG',
        hasPcTorrent: false
      };

      setConsolePullResult(newGame);
    } catch (err: any) {
      setConsolePullError(err?.message || 'Falha ao processar link do jogo.');
    } finally {
      setIsPullingConsoleUrl(false);
    }
  };

  // Start editing game (hydrate full details if loaded as catalog summary)
  const handleStartEditing = async (game: Game) => {
    setEditNotification(null);
    setEditingGame({ ...game });
    if (game._isSummary) {
      const full = await hydrateGameById(game.id);
      if (full) {
        setEditingGame({ ...full });
      }
    }
  };

  // Handle Editing Game submit
  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGame || editingGame._isSummary) return;
    updateGame({ ...editingGame, _isSummary: false });
    setEditingGame(null);
  };

  // Brother Game Actions
  const handleImportBrotherGamePresets = () => {
    const presets = getBrotherGamePresetCatalog();
    let count = 0;
    presets.forEach(presetGame => {
      if (!games.some(g => g.id === presetGame.id || g.title.toLowerCase() === presetGame.title.toLowerCase())) {
        addGame(presetGame);
        count++;
      }
    });
    setBrotherGameImportedCount(count);
  };

  const handleFetchBrotherGameLive = async () => {
    setIsFetchingBrotherGameLive(true);
    setBrotherGameLiveError(null);
    try {
      const fetched = await fetchBrotherGameLiveFeed();
      if (fetched && fetched.length > 0) {
        setBrotherGameLiveResult(fetched);
      } else {
        setBrotherGameLiveError('Nenhum jogo retornado no feed da Brother Game.');
      }
    } catch (e: any) {
      setBrotherGameLiveError(e?.message || 'Falha ao buscar feed ao vivo da Brother Game.');
    } finally {
      setIsFetchingBrotherGameLive(false);
    }
  };

  const handleImportFetchedBrotherGames = () => {
    if (!brotherGameLiveResult || brotherGameLiveResult.length === 0) return;
    let count = 0;
    brotherGameLiveResult.forEach(game => {
      if (!games.some(g => g.id === game.id || g.title.toLowerCase() === game.title.toLowerCase())) {
        addGame(game);
        count++;
      }
    });
    setBrotherGameImportedCount(count);
  };

  const handleParseManualBrotherGameRss = () => {
    if (!brotherGameRssText.trim()) return;
    const parsed = parseBrotherGameRssXml(brotherGameRssText);
    if (parsed.length === 0) {
      alert('Nenhum item válido encontrado no XML da Brother Game.');
      return;
    }
    let count = 0;
    parsed.forEach(game => {
      if (!games.some(g => g.id === game.id || g.title.toLowerCase() === game.title.toLowerCase())) {
        addGame(game);
        count++;
      }
    });
    setBrotherGameImportedCount(count);
  };

  const handleRunDailyBackfillRule = async () => {
    setIsRunningDailyBackfill(true);
    setDailyBackfillError(null);
    try {
      const res = await fetch('/api/cron-sync?old_limit=10&console_old_limit=100');
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || `Erro HTTP ${res.status}`);
      }
      setDailyBackfillReport(data);
    } catch (e: any) {
      setDailyBackfillError(e?.message || 'Falha ao executar regra diária.');
    } finally {
      setIsRunningDailyBackfill(false);
    }
  };

  const handleRunConsoleBackfillRule = async () => {
    setIsRunningConsoleBackfill(true);
    setDailyBackfillError(null);
    try {
      const res = await fetch('/api/cron-sync?scope=consoles&console_old_limit=100');
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || `Erro HTTP ${res.status}`);
      }
      setDailyBackfillReport(data);
    } catch (e: any) {
      setDailyBackfillError(e?.message || 'Falha ao sincronizar os 5 repositórios de consoles.');
    } finally {
      setIsRunningConsoleBackfill(false);
    }
  };

  // 4FNet Actions
  const handleImportFourFNetPresets = () => {
    const presets = getFourFNetPresetCatalog();
    let count = 0;
    presets.forEach(presetGame => {
      if (!games.some(g => g.id === presetGame.id || g.slug === presetGame.slug)) {
        addGame(presetGame);
        count++;
      }
    });
    setFourFNetImportedCount(count);
  };

  const handleFetchFourFNetLive = async (targetPage = fourFNetPage) => {
    setIsFetchingFourFNet(true);
    setFourFNetError(null);
    setFourFNetImportedCount(null);
    try {
      const result = await fetchFourFNetLivePosts({
        page: targetPage,
        perPage: 24,
        search: fourFNetSearch
      });
      setFourFNetPage(targetPage);
      setFourFNetTotalPosts(result.totalPosts);
      setFourFNetTotalPages(result.totalPages);
      if (result.games.length > 0) {
        setFourFNetLiveResult(result.games);
      } else {
        setFourFNetLiveResult([]);
        setFourFNetError('Nenhum jogo encontrado no acervo 4FNet para esta busca.');
      }
    } catch (e: any) {
      setFourFNetError(e?.message || 'Falha ao consultar a API ao vivo da 4FNet.');
    } finally {
      setIsFetchingFourFNet(false);
    }
  };

  const handleImportAllFetchedFourFNet = () => {
    if (!fourFNetLiveResult || fourFNetLiveResult.length === 0) return;
    let count = 0;
    fourFNetLiveResult.forEach(game => {
      if (!games.some(g => g.id === game.id || g.slug === game.slug)) {
        addGame(game);
        count++;
      }
    });
    setFourFNetImportedCount(count);
  };

  const handleImportSingleFourFNet = (game: Game) => {
    if (!games.some(g => g.id === game.id || g.slug === game.slug)) {
      addGame(game);
      setFourFNetImportedCount(prev => (prev || 0) + 1);
    }
  };

  // MS-DOS (dos.games) Actions
  const handleImportDosPresets = () => {
    const presets = getDosGamesPresetCatalog();
    let count = 0;
    presets.forEach(presetGame => {
      if (!games.some(g => g.id === presetGame.id || g.slug === presetGame.slug)) {
        addGame(presetGame);
        count++;
      }
    });
    setDosImportedCount(count);
  };

  const handleFetchDosLive = async (targetPage = dosPage) => {
    setIsFetchingDos(true);
    setDosError(null);
    setDosImportedCount(null);
    try {
      const result = await fetchDosGamesCatalog({
        page: targetPage,
        query: dosSearch,
        sort: 'popular',
        playableOnly: true
      });
      setDosPage(result.page);
      setDosTotalApprox(result.totalApprox);
      setDosTotalPagesApprox(result.totalPagesApprox);
      if (result.games.length > 0) {
        setDosLiveResult(result.games);
      } else {
        setDosLiveResult([]);
        setDosError('Nenhum clássico MS-DOS encontrado no dos.games para esta busca.');
      }
    } catch (e: any) {
      setDosError(e?.message || 'Falha ao consultar catálogo do dos.games.');
    } finally {
      setIsFetchingDos(false);
    }
  };

  const handleImportSingleDos = async (game: Game) => {
    if (games.some(g => g.id === game.id || g.slug === game.slug)) return;
    setIsImportingDosId(game.id);
    try {
      const rawSlug = game.id.replace(/^dos-/, '');
      const hydrated = await fetchDosGameDetail(rawSlug);
      addGame(hydrated || game);
      setDosImportedCount(prev => (prev || 0) + 1);
    } finally {
      setIsImportingDosId(null);
    }
  };

  const handleImportAllFetchedDos = async () => {
    if (!dosLiveResult || dosLiveResult.length === 0) return;
    setIsFetchingDos(true);
    let count = 0;
    try {
      const pending = dosLiveResult.filter(g => !games.some(ex => ex.id === g.id || ex.slug === g.slug));
      for (const item of pending) {
        const rawSlug = item.id.replace(/^dos-/, '');
        const hydrated = await fetchDosGameDetail(rawSlug).catch(() => null);
        addGame(hydrated || item);
        count++;
      }
      setDosImportedCount(count);
    } finally {
      setIsFetchingDos(false);
    }
  };

  // Repack-Igruha Actions
  const handleFetchIgruhaLive = async (
    targetPage = igruhaPage,
    overrideType: 'all' | 'igruha' | 'portable' | 'gog' = igruhaFilterType
  ) => {
    setIsFetchingIgruha(true);
    setIgruhaError(null);
    setIgruhaImportedCount(null);
    try {
      const cleanQ = igruhaSearch.trim();
      if (cleanQ.length >= 2) {
        const items = await searchIgruhaLive(cleanQ);
        setIgruhaPage(1);
        setIgruhaTotalPages(1);
        setIgruhaItems(items);
        if (items.length === 0) {
          setIgruhaError('Nenhum jogo encontrado no Repack-Igruha para esta busca.');
        }
      } else {
        const res = await browseIgruhaCatalog({ page: targetPage, type: overrideType });
        setIgruhaPage(res.page);
        setIgruhaTotalPages(res.totalPages || 1);
        setIgruhaItems(res.items || []);
        if (!res.items || res.items.length === 0) {
          setIgruhaError('Nenhum título retornado nesta página do Repack-Igruha.');
        }
      }
    } catch (e: any) {
      setIgruhaError(e?.message || 'Falha ao consultar o catálogo do Repack-Igruha.');
    } finally {
      setIsFetchingIgruha(false);
    }
  };

  const handleImportSingleIgruha = async (item: IgruhaBrowseItem) => {
    const gameId = `igruha-${item.postId}`;
    if (games.some(g => g.id === gameId)) return;
    setImportingIgruhaUrl(item.url);
    setIgruhaError(null);
    try {
      const hydrated = await importIgruhaGameFromUrl(item.url);
      if (!games.some(g => g.id === hydrated.id || g.slug === hydrated.slug)) {
        addGame(hydrated);
        setIgruhaImportedCount(prev => (prev || 0) + 1);
      }
    } catch (e: any) {
      setIgruhaError(e?.message || `Não foi possível importar "${item.title}".`);
    } finally {
      setImportingIgruhaUrl(null);
    }
  };

  const handleImportAllIgruhaPage = async () => {
    if (!igruhaItems || igruhaItems.length === 0) return;
    setIsFetchingIgruha(true);
    setIgruhaError(null);
    let count = 0;
    try {
      const pending = igruhaItems.filter(it => !games.some(g => g.id === `igruha-${it.postId}`));
      for (const item of pending) {
        try {
          setImportingIgruhaUrl(item.url);
          const hydrated = await importIgruhaGameFromUrl(item.url);
          if (!games.some(g => g.id === hydrated.id || g.slug === hydrated.slug)) {
            addGame(hydrated);
            count++;
          }
        } catch {
          // Ignora automaticamente títulos +18 ou pré-lançamento sem .torrent real
        }
      }
      setIgruhaImportedCount(count);
    } finally {
      setImportingIgruhaUrl(null);
      setIsFetchingIgruha(false);
    }
  };

  const handleImportIgruhaPresets = () => {
    let count = 0;
    IGRUHA_PRESET_GAMES.forEach(presetGame => {
      if (!games.some(g => g.id === presetGame.id || g.slug === presetGame.slug)) {
        addGame(presetGame);
        count++;
      }
    });
    setIgruhaError(null);
    setIgruhaImportedCount(count);
  };

  const handleImportIgruhaByDirectUrl = async () => {
    const cleanUrl = igruhaDirectUrl.trim();
    if (!cleanUrl) return;
    if (!cleanUrl.includes('repack-igruha.net')) {
      setIgruhaError('Cole uma URL válida de jogo do Repack-Igruha (ex: https://repack-igruha.net/en/...html).');
      return;
    }
    setImportingIgruhaUrl(cleanUrl);
    setIgruhaError(null);
    try {
      const hydrated = await importIgruhaGameFromUrl(cleanUrl);
      if (games.some(g => g.id === hydrated.id || g.slug === hydrated.slug)) {
        updateGame(hydrated);
      } else {
        addGame(hydrated);
      }
      setIgruhaImportedCount(prev => (prev || 0) + 1);
      setIgruhaDirectUrl('');
    } catch (e: any) {
      setIgruhaError(e?.message || 'Não foi possível importar esta URL do Repack-Igruha.');
    } finally {
      setImportingIgruhaUrl(null);
    }
  };

  // RepackLab Actions
  const handleFetchRepackLabLive = async (
    targetPage = repackLabPage,
    overrideFilter: 'all' | 'games' | 'adult' = repackLabFilter
  ) => {
    setIsFetchingRepackLab(true);
    setRepackLabError(null);
    setRepackLabImportedCount(null);
    try {
      const cleanQ = repackLabSearch.trim();
      if (cleanQ.length >= 2) {
        const items = await searchRepackLabLive(cleanQ, overrideFilter);
        setRepackLabPage(1);
        setRepackLabTotalPages(1);
        setRepackLabItems(items);
        if (items.length === 0) {
          setRepackLabError('Nenhum jogo encontrado no RepackLab para esta busca.');
        }
      } else {
        const res = await browseRepackLabCatalog({ page: targetPage, filter: overrideFilter });
        setRepackLabPage(res.page || targetPage);
        setRepackLabTotalPages(res.totalPages || 1);
        setRepackLabTotalPosts(res.total || 20962);
        setRepackLabItems(res.items || []);
        if (!res.items || res.items.length === 0) {
          setRepackLabError('Nenhum título retornado nesta página do RepackLab.');
        }
      }
    } catch (e: any) {
      setRepackLabError(e?.message || 'Falha ao consultar o catálogo do RepackLab.');
    } finally {
      setIsFetchingRepackLab(false);
    }
  };

  const handleImportSingleRepackLab = async (item: RepackLabBrowseItem) => {
    const gameId = `repacklab-${item.postId}`;
    if (games.some(g => g.id === gameId)) return;
    setImportingRepackLabId(item.postId);
    setRepackLabError(null);
    try {
      const hydrated = await importRepackLabGame(item.postId);
      if (!games.some(g => g.id === hydrated.id || g.slug === hydrated.slug)) {
        addGame(hydrated);
        setRepackLabImportedCount(prev => (prev || 0) + 1);
      }
    } catch (e: any) {
      setRepackLabError(e?.message || `Não foi possível importar "${item.title}".`);
    } finally {
      setImportingRepackLabId(null);
    }
  };

  const handleImportAllRepackLabPage = async () => {
    if (!repackLabItems || repackLabItems.length === 0) return;
    setIsFetchingRepackLab(true);
    setRepackLabError(null);
    let count = 0;
    try {
      const pending = repackLabItems.filter(it => !games.some(g => g.id === `repacklab-${it.postId}`));
      for (const item of pending) {
        try {
          setImportingRepackLabId(item.postId);
          const hydrated = await importRepackLabGame(item.postId);
          if (!games.some(g => g.id === hydrated.id || g.slug === hydrated.slug)) {
            addGame(hydrated);
            count++;
          }
        } catch {
          // Pula posts sem links diretos válidos
        }
      }
      setRepackLabImportedCount(count);
    } finally {
      setImportingRepackLabId(null);
      setIsFetchingRepackLab(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/85 backdrop-blur-md flex justify-center items-start p-2 sm:p-4 md:p-6 animate-fadeIn">
      <div 
        className="relative w-full max-w-5xl my-6 rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-slate-950">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-black text-white font-display">Painel de Controle Administrativo</h2>
              <p className="text-xs text-slate-400">
                Gerencie postagens, links torrent, puxe dados da IGDB e modere a comunidade
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="px-6 py-3 border-b border-slate-800 bg-slate-900/60 flex items-center gap-2 overflow-x-auto text-xs">
          <button
            onClick={() => setActiveTab('igdb')}
            className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-2 transition-all ${
              activeTab === 'igdb'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Puxar Dados da IGDB</span>
          </button>

          <button
            onClick={() => setActiveTab('fitgirl')}
            className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-2 transition-all ${
              activeTab === 'fitgirl'
                ? 'bg-pink-500 text-slate-950 shadow-md shadow-pink-500/20'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Flame className="w-4 h-4" />
            <span>FitGirl Repacks Hub</span>
          </button>

          <button
            onClick={() => setActiveTab('brothergame')}
            className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-2 transition-all ${
              activeTab === 'brothergame'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Gamepad2 className="w-4 h-4 text-blue-400" />
            <span>Brother Game Hub (Ports & PT-BR)</span>
          </button>

          <button
            onClick={() => setActiveTab('4fnet')}
            className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-2 transition-all shrink-0 ${
              activeTab === '4fnet'
                ? 'bg-orange-500 text-slate-950 shadow-md shadow-orange-500/30'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Globe className="w-4 h-4 text-orange-400" />
            <span>4FNet Hub (2.700+ Jogos)</span>
          </button>

          <button
            onClick={() => setActiveTab('igruha')}
            className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-2 transition-all shrink-0 ${
              activeTab === 'igruha'
                ? 'bg-teal-500 text-slate-950 shadow-md shadow-teal-500/30'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Download className="w-4 h-4 text-teal-400" />
            <span>Repack-Igruha Hub (8.400+ PC)</span>
          </button>

          <button
            onClick={() => setActiveTab('repacklab')}
            className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-2 transition-all shrink-0 ${
              activeTab === 'repacklab'
                ? 'bg-fuchsia-500 text-slate-950 shadow-md shadow-fuchsia-500/30'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Lock className="w-4 h-4 text-fuchsia-400" />
            <span>RepackLab Hub (20.900+ PC / +18)</span>
          </button>

          <button
            onClick={() => setActiveTab('dosgames')}
            className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-2 transition-all shrink-0 ${
              activeTab === 'dosgames'
                ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-400/30'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Terminal className="w-4 h-4 text-amber-400" />
            <span>MS-DOS Hub (dos.games)</span>
          </button>

          <button
            onClick={() => setActiveTab('zukotapochek')}
            className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-2 transition-all ${
              activeTab === 'zukotapochek'
                ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Gamepad2 className="w-4 h-4 text-purple-400" />
            <span>Tapochek & Console Hub</span>
          </button>

          <button
            onClick={() => setActiveTab('romspuredlps')}
            className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-2 transition-all ${
              activeTab === 'romspuredlps'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Disc className="w-4 h-4 text-emerald-400" />
            <span>Consoles (RomsPure & DLPS)</span>
          </button>

          <button
            onClick={() => setActiveTab('autoconsole')}
            className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-2 transition-all ${
              activeTab === 'autoconsole'
                ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 text-slate-950 shadow-md shadow-emerald-500/30'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Zap className="w-4 h-4 text-amber-400 fill-current" />
            <span>Automação Consoles (5 Fontes)</span>
            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-emerald-400 text-slate-950">
              NOVO
            </span>
          </button>

          <button
            onClick={() => setActiveTab('manage')}
            className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-2 transition-all ${
              activeTab === 'manage'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Gerenciar Postagens ({games.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('comments')}
            className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-2 transition-all ${
              activeTab === 'comments'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Moderar Comentários ({comments.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('backup')}
            className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-2 transition-all ${
              activeTab === 'backup'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Database className="w-4 h-4" />
            <span>Publicar no Vercel & Supabase (Guia do Zero)</span>
          </button>
        </div>

        {/* Tab Contents */}
        <div className="p-6">
          
          {/* TAB 1: IGDB SEARCH & AUTO-PUBLISH */}
          {activeTab === 'igdb' && (
            <div className="space-y-6">
              
              <div className="bg-slate-950/60 p-5 rounded-2xl border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-cyan-400" />
                      Integração Automática com IGDB API
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Digite o nome de qualquer jogo. O sistema busca capa, sinopse, desenvolvedora, capturas e requisitos de PC automaticamente.
                    </p>
                  </div>
                </div>

                {/* Search input */}
                <form onSubmit={handleSearchIgdb} className="flex gap-2 pt-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={igdbQuery}
                      onChange={e => setIgdbQuery(e.target.value)}
                      placeholder="Ex: Silent Hill 2, GTA VI, Lies of P, The Witcher 3, Dragon's Dogma 2..."
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                    />
                    <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  </div>

                  <button
                    type="submit"
                    disabled={isSearchingIgdb || !igdbQuery.trim()}
                    className="px-5 py-2.5 rounded-xl font-bold text-xs bg-cyan-500 hover:bg-cyan-400 text-slate-950 disabled:opacity-50 transition-all flex items-center gap-2"
                  >
                    {isSearchingIgdb ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    <span>Buscar na IGDB</span>
                  </button>
                </form>

                {/* Quick tags to test */}
                <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-400 pt-1">
                  <span>Exemplos rápidos:</span>
                  {['Silent Hill 2 Remake', 'Grand Theft Auto VI', 'Lies of P', 'Helldivers 2'].map(tag => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        setIgdbQuery(tag);
                        searchIgdbGames(tag).then(res => setIgdbResults(res));
                      }}
                      className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 font-medium"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>

              {/* IGDB Search Results */}
              {igdbResults.length > 0 && !selectedIgdb && (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Resultados Encontrados na IGDB ({igdbResults.length}):
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {igdbResults.map(item => (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 flex gap-3.5 hover:border-cyan-500/50 transition-all"
                      >
                        <img
                          src={item.coverUrl}
                          alt={item.name}
                          className="w-20 h-28 object-cover rounded-xl border border-slate-800 shrink-0"
                        />

                        <div className="flex-1 space-y-1.5 overflow-hidden flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between text-[11px] text-slate-400">
                              <span>{item.releaseYear}</span>
                              <span className="text-amber-400 font-bold">★ {item.rating}</span>
                            </div>
                            <h5 className="text-sm font-bold text-white truncate font-display">{item.name}</h5>
                            <p className="text-[11px] text-slate-400 line-clamp-2">{item.summary}</p>
                          </div>

                          <button
                            onClick={() => handleSelectIgdb(item)}
                            className="w-full py-1.5 rounded-lg text-xs font-bold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-all flex items-center justify-center gap-1.5"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Puxar Dados & Configurar Torrent</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Configure Selected Game Form */}
              {selectedIgdb && (
                <form onSubmit={handlePublishGame} className="p-5 rounded-2xl bg-slate-950/90 border-2 border-cyan-500/40 space-y-5 animate-fadeIn">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-3">
                      <img src={selectedIgdb.coverUrl} alt={selectedIgdb.name} className="w-10 h-14 object-cover rounded-lg border border-slate-800" />
                      <div>
                        <h4 className="text-base font-bold text-white font-display">{selectedIgdb.name}</h4>
                        <p className="text-xs text-emerald-400">✓ Dados da IGDB carregados com sucesso!</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedIgdb(null)}
                      className="text-xs text-slate-400 hover:text-white"
                    >
                      Cancelar
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {/* Repacker */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">Repacker / Grupo:</label>
                      <select
                        value={repacker}
                        onChange={e => setRepacker(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-500"
                      >
                        <option value="FitGirl Repack">FitGirl Repack</option>
                        <option value="DODI Repack">DODI Repack</option>
                        <option value="Brother Game">Brother Game</option>
                        <option value="4FNet">4FNet (Links Diretos)</option>
                        <option value="Repack-Igruha">Repack-Igruha (Torrents)</option>
                        <option value="ElAmigos">ElAmigos</option>
                        <option value="Razor1911">Razor1911</option>
                        <option value="RUNE Release">RUNE Release</option>
                      </select>
                    </div>

                    {/* Repack Size */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">Tamanho do Torrent:</label>
                      <input
                        type="text"
                        value={repackSize}
                        onChange={e => setRepackSize(e.target.value)}
                        placeholder="Ex: 48.5 GB"
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-500"
                        required
                      />
                    </div>

                    {/* Crack Status */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">Status do Crack:</label>
                      <select
                        value={crackStatus}
                        onChange={e => setCrackStatus(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-500"
                      >
                        <option value="Crackeado">Crackeado</option>
                        <option value="DRM Free">DRM Free (GOG)</option>
                        <option value="Emulação Steam">Emulação Steam</option>
                        <option value="Bypass">Bypass</option>
                      </select>
                    </div>
                  </div>

                  {/* Magnet URL (PC) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Link Magnet do Torrent (PC):</label>
                    <input
                      type="text"
                      value={magnetUrl}
                      onChange={e => setMagnetUrl(e.target.value)}
                      placeholder="magnet:?xt=urn:btih:..."
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
                      required
                    />
                  </div>

                  {/* Dual Download Option: Arquivo PKG & Dados Originais */}
                  <div className="p-4 rounded-xl bg-purple-950/20 border border-purple-500/30 space-y-3">
                    <span className="text-xs font-bold text-purple-300 uppercase tracking-wide flex items-center gap-1.5">
                      <Gamepad2 className="w-3.5 h-3.5" />
                      Opção de Download PKG & Metadados Originais (Tapochek / Console Scene)
                    </span>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">Fonte Original da Release:</label>
                        <select
                          value={sourceOrigin}
                          onChange={e => setSourceOrigin(e.target.value as any)}
                          className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-purple-500"
                        >
                          <option value="Tapochek.net">Tapochek.net (Scene Tracker)</option>
                          <option value="FitGirl">FitGirl Repack</option>
                          <option value="4FNet">4FNet.org</option>
                          <option value="Repack-Igruha">Repack-Igruha</option>
                          <option value="BrotherGame">Brother Game</option>
                          <option value="Scene">Scene Group Release</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">PlayStation Title ID (opcional):</label>
                        <input
                          type="text"
                          value={titleId}
                          onChange={e => setTitleId(e.target.value)}
                          placeholder="Ex: CUSA-34388, BLES-01807"
                          className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-purple-300 font-mono focus:outline-none focus:border-purple-500"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">Localização PT-BR:</label>
                        <label className="flex items-center gap-2 mt-1.5 cursor-pointer text-xs text-slate-200">
                          <input
                            type="checkbox"
                            checked={isPtBr}
                            onChange={e => setIsPtBr(e.target.checked)}
                            className="w-4 h-4 rounded text-emerald-500 bg-slate-900 border-slate-700"
                          />
                          <span>🇧🇷 Inclui Dublagem / Legendas PT-BR</span>
                        </label>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">Link do Arquivo PKG (opcional - cria botão distinto de PKG):</label>
                      <input
                        type="text"
                        value={pkgUrl}
                        onChange={e => setPkgUrl(e.target.value)}
                        placeholder="https://dlpsgame.com/... ou link direto do arquivo .pkg"
                        className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setSelectedIgdb(null)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white"
                    >
                      Voltar
                    </button>

                    <button
                      type="submit"
                      className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-xs bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-lg shadow-cyan-500/20"
                    >
                      <Save className="w-4 h-4" />
                      <span>Publicar Jogo no Portal BOX161</span>
                    </button>
                  </div>
                </form>
              )}

              {publishedSuccess && (
                <div className="p-4 rounded-xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fadeIn">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Jogo publicado com sucesso no catálogo e notificação enviada aos usuários!</span>
                </div>
              )}

            </div>
          )}

          {/* TAB: FITGIRL REPACKS HUB */}
          {activeTab === 'fitgirl' && (
            <div className="space-y-6">
              
              {/* Live Daemon / Cron Controller Header */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-pink-950/60 via-purple-950/40 to-slate-950/80 border-2 border-pink-500/40 space-y-4 shadow-xl">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="flex h-3 w-3 relative">
                        {autoSyncConfig.enabled ? (
                          <>
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                          </>
                        ) : (
                          <span className="relative inline-flex rounded-full h-3 w-3 bg-slate-500"></span>
                        )}
                      </span>
                      <span className="text-xs font-bold uppercase tracking-wider text-pink-300">
                        {autoSyncConfig.enabled ? 'Sincronizador Horário Ativo (Cron Ligado)' : 'Sincronizador Pausado'}
                      </span>
                    </div>

                    <h3 className="text-lg font-black text-white font-display mt-1">
                      Robô de Importação Automática da FitGirl
                    </h3>
                    <p className="text-xs text-slate-300 max-w-xl">
                      Monitora o feed oficial a cada 60 minutos. Sempre que a FitGirl publica um novo repack, ele é indexado, magnetizado e publicado no portal com notificação automática aos usuários.
                    </p>
                  </div>

                  {/* Actions & Switch */}
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      onClick={toggleAutoSync}
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
                        autoSyncConfig.enabled
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                          : 'bg-slate-800 text-slate-300 border border-slate-700 hover:text-white'
                      }`}
                    >
                      <Clock className="w-4 h-4" />
                      <span>{autoSyncConfig.enabled ? 'Pausar Sincronização' : 'Ativar Sincronização (60 min)'}</span>
                    </button>

                    <button
                      onClick={() => {
                        setIsSyncingNow(true);
                        setTimeout(() => {
                          const res = triggerManualSync();
                          setSyncFeedback(res.message);
                          setIsSyncingNow(false);
                          setTimeout(() => setSyncFeedback(null), 4000);
                        }, 600);
                      }}
                      disabled={isSyncingNow}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-pink-500 hover:bg-pink-400 text-slate-950 flex items-center gap-2 shadow-lg shadow-pink-500/20 disabled:opacity-50 transition-all"
                    >
                      <Play className={`w-3.5 h-3.5 ${isSyncingNow ? 'animate-spin' : ''}`} />
                      <span>{isSyncingNow ? 'Verificando Feed...' : 'Executar Checagem Agora'}</span>
                    </button>
                  </div>
                </div>

                {/* Feedback message */}
                {syncFeedback && (
                  <div className="p-3 rounded-xl bg-slate-900/90 border border-pink-500/40 text-pink-300 text-xs font-bold flex items-center gap-2 animate-fadeIn">
                    <CheckCheck className="w-4 h-4 text-emerald-400" />
                    <span>{syncFeedback}</span>
                  </div>
                )}

                {/* Live Console Terminal Logs */}
                <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-400 border-b border-slate-800 pb-1.5">
                    <span className="flex items-center gap-1.5 font-mono text-cyan-400">
                      <Terminal className="w-3.5 h-3.5" />
                      Console de Execução do Daemon (Tempo Real)
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {syncLogs.length} eventos registrados
                    </span>
                  </div>

                  <div className="font-mono text-[11px] space-y-1 max-h-28 overflow-y-auto scrollbar-thin">
                    {syncLogs.slice(0, 5).map(log => (
                      <div key={log.id} className="flex items-center gap-2">
                        <span className="text-slate-500">[{log.timestamp}]</span>
                        <span className={
                          log.type === 'success' ? 'text-emerald-400 font-bold' :
                          log.type === 'warning' ? 'text-amber-400' :
                          log.type === 'error' ? 'text-rose-400' : 'text-slate-300'
                        }>
                          {log.message}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Daily Backfill Rule Card: Novos + 10 Antigos/Dia PC & MS-DOS + 100 Antigos/Dia em 5 Portais de Consoles */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-cyan-950/60 via-slate-900 to-emerald-950/50 border-2 border-cyan-500/40 space-y-4 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-cyan-500 text-slate-950">
                        REGRA DIÁRIA POR PLATAFORMA & TIPO • 18 CATEGORIAS
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        +10/dia PC até 31/12/2026 • +100/dia Consoles (prorrogado até 01/02/2027 em 4 portais) • Novos sempre
                      </span>
                    </div>
                    <h4 className="text-base font-black text-white font-display">
                      Todos os Lançamentos Novos Sempre + Backfill Gradual (PC • Switch • +18 • MS-DOS • 5 Portais de Consoles)
                    </h4>
                    <p className="text-xs text-slate-300 max-w-3xl leading-relaxed">
                      Todos os dias às 00:00 UTC, o robô envia <strong>10 antigos/dia das 13 categorias PC/Switch/MS-DOS</strong> e <strong>100/dia do hShop (3DS)</strong> até <strong>31/12/2026</strong>, e <strong>100 jogos/dia até 01/02/2027</strong> nos 4 maiores portais (<strong>NoPayStation</strong> PS3/Vita/PSP/PS1, <strong>Internet Archive</strong> 12 coleções Retrô/ISO, <strong>CDRomance</strong> Traduções/Hacks e <strong>RomsLab</strong> Switch NSP/XCI com blur +18) + <strong>todos os novos sempre</strong>. Após as datas limites, puxa apenas lançamentos novos em todas as categorias.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                    <button
                      onClick={handleRunConsoleBackfillRule}
                      disabled={isRunningConsoleBackfill || isRunningDailyBackfill}
                      className="px-4 py-2.5 rounded-xl font-black text-xs bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-slate-950 shadow-lg shadow-indigo-500/25 flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-4 h-4 ${isRunningConsoleBackfill ? 'animate-spin' : ''}`} />
                      <span>{isRunningConsoleBackfill ? 'Importando Consoles...' : 'Sincronizar 5 Consoles (+100/site)'}</span>
                    </button>

                    <button
                      onClick={handleRunDailyBackfillRule}
                      disabled={isRunningDailyBackfill || isRunningConsoleBackfill}
                      className="px-4 py-2.5 rounded-xl font-black text-xs bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 shadow-lg shadow-cyan-500/25 flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-4 h-4 ${isRunningDailyBackfill ? 'animate-spin' : ''}`} />
                      <span>{isRunningDailyBackfill ? 'Executando Lote Diário...' : 'Rodar Regra Diária Completa'}</span>
                    </button>
                  </div>
                </div>

                {dailyBackfillError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{dailyBackfillError}</span>
                  </div>
                )}

                {dailyBackfillReport?.summary && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                    {(dailyBackfillReport.summary.breakdown
                      ? [
                          { label: 'NoPayStation • PS3/Vita/PSP/PS1 PKG', stats: dailyBackfillReport.summary.breakdown.noPayStation, color: 'text-indigo-300 border-indigo-500/40' },
                          { label: 'hShop • Nintendo 3DS (.CIA)', stats: dailyBackfillReport.summary.breakdown.hShop, color: 'text-red-300 border-red-500/40' },
                          { label: 'Internet Archive • PS1/PS2/GC/DC/Wii', stats: dailyBackfillReport.summary.breakdown.internetArchive, color: 'text-amber-300 border-amber-500/40' },
                          { label: 'CDRomance • Retrô & Traduções', stats: dailyBackfillReport.summary.breakdown.cdRomance, color: 'text-purple-300 border-purple-500/40' },
                          { label: 'RomsLab • Switch NSP/XCI (+18 Blur)', stats: dailyBackfillReport.summary.breakdown.romsLab, color: 'text-rose-300 border-rose-500/40' },
                          { label: 'FitGirl • PC Repacks', stats: dailyBackfillReport.summary.breakdown.fitgirlPc, color: 'text-pink-300 border-pink-500/30' },
                          { label: 'FitGirl • Nintendo Switch', stats: dailyBackfillReport.summary.breakdown.fitgirlSwitch, color: 'text-red-300 border-red-500/30' },
                          { label: 'DODI • PC Repacks', stats: dailyBackfillReport.summary.breakdown.dodiPc, color: 'text-emerald-300 border-emerald-500/30' },
                          { label: 'Brother Game • Ports Nativos', stats: dailyBackfillReport.summary.breakdown.brothergamePorts, color: 'text-sky-300 border-sky-500/30' },
                          { label: 'Brother Game • Repacks/PT-BR', stats: dailyBackfillReport.summary.breakdown.brothergameRepacks, color: 'text-blue-300 border-blue-500/30' },
                          { label: '4FNet • PC Direto', stats: dailyBackfillReport.summary.breakdown.fourFNetPc, color: 'text-orange-300 border-orange-500/30' },
                          { label: 'IGG-Games • PC (Sem +18)', stats: dailyBackfillReport.summary.breakdown.iggGamesPc, color: 'text-violet-300 border-violet-500/30' },
                          { label: 'Igruha • Repacks PC', stats: dailyBackfillReport.summary.breakdown.igruhaRepack, color: 'text-teal-300 border-teal-500/30' },
                          { label: 'Igruha • Portable (Sem Instalar)', stats: dailyBackfillReport.summary.breakdown.igruhaPortable, color: 'text-cyan-300 border-cyan-500/30' },
                          { label: 'Igruha • GOG DRM-Free', stats: dailyBackfillReport.summary.breakdown.igruhaGog, color: 'text-emerald-200 border-emerald-400/30' },
                          { label: 'RepackLab • PC Normal', stats: dailyBackfillReport.summary.breakdown.repackLabNormal, color: 'text-fuchsia-300 border-fuchsia-500/30' },
                          { label: 'RepackLab • Adulto (+18 Blur)', stats: dailyBackfillReport.summary.breakdown.repackLabAdult, color: 'text-rose-300 border-rose-500/30' },
                          { label: 'dos.games • MS-DOS Original', stats: dailyBackfillReport.summary.breakdown.dosGames, color: 'text-amber-300 border-amber-400/30' }
                        ]
                      : [
                          { label: 'NoPayStation (PS3/Vita/PSP/PS1)', stats: dailyBackfillReport.summary.noPayStation, color: 'text-indigo-300 border-indigo-500/40' },
                          { label: 'hShop (Nintendo 3DS)', stats: dailyBackfillReport.summary.hShop, color: 'text-red-300 border-red-500/40' },
                          { label: 'Internet Archive (Consoles)', stats: dailyBackfillReport.summary.internetArchive, color: 'text-amber-300 border-amber-500/40' },
                          { label: 'CDRomance (Traduções/Hacks)', stats: dailyBackfillReport.summary.cdRomance, color: 'text-purple-300 border-purple-500/40' },
                          { label: 'RomsLab (Switch NSP/XCI)', stats: dailyBackfillReport.summary.romsLab, color: 'text-rose-300 border-rose-500/40' },
                          { label: 'FitGirl Repack', stats: dailyBackfillReport.summary.fitgirl, color: 'text-pink-300 border-pink-500/30' },
                          { label: 'DODI Repack', stats: dailyBackfillReport.summary.dodi, color: 'text-emerald-300 border-emerald-500/30' },
                          { label: 'Brother Game', stats: dailyBackfillReport.summary.brothergame, color: 'text-blue-300 border-blue-500/30' },
                          { label: '4FNet Archive', stats: dailyBackfillReport.summary.fourFNet, color: 'text-orange-300 border-orange-500/30' },
                          { label: 'IGG-Games (MegaUp)', stats: dailyBackfillReport.summary.iggGames, color: 'text-violet-300 border-violet-500/30' },
                          { label: 'Repack-Igruha (Torrents)', stats: dailyBackfillReport.summary.repackIgruha, color: 'text-teal-300 border-teal-500/30' },
                          { label: 'RepackLab (Pré-Instalados)', stats: dailyBackfillReport.summary.repackLab, color: 'text-fuchsia-300 border-fuchsia-500/30' },
                          { label: 'dos.games (MS-DOS)', stats: dailyBackfillReport.summary.dosGames, color: 'text-amber-300 border-amber-400/30' }
                        ]
                    ).map(item => (
                      <div key={item.label} className={`p-3 rounded-xl bg-slate-950/80 border ${item.color} space-y-1`}>
                        <div className="text-xs font-black">{item.label}</div>
                        <div className="text-[11px] text-slate-300">
                          Novos: <strong className="text-white">+{item.stats?.newAdded || 0}</strong> • Antigos: <strong className="text-cyan-300">+{item.stats?.oldAdded || 0}</strong>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          No catálogo: {item.stats?.totalInDb || 0} / {item.stats?.totalAvailable || '?'}
                          {item.stats?.archiveCompleted ? ' (100% Completo!)' : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Automation in Production: GitHub Actions & Vercel Cron */}
              <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-4">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-cyan-400" />
                  <h4 className="text-sm font-bold text-white">
                    Como Rodar 100% no Servidor (Sem Precisar do Navegador Aberto)
                  </h4>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Para que o portal execute a regra diária automaticamente mesmo com seu computador desligado, o Vercel Cron já vem pré-configurado no arquivo <code className="text-emerald-300">vercel.json</code> e você também pode usar o GitHub Actions:
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* GitHub Actions Card */}
                  <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        <FileCode className="w-4 h-4 text-indigo-400" />
                        Opção 1: GitHub Actions Cron
                      </span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(GITHUB_ACTIONS_WORKFLOW_YAML);
                          setCopiedGithubYaml(true);
                          setTimeout(() => setCopiedGithubYaml(false), 2000);
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1 transition-all"
                      >
                        {copiedGithubYaml ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedGithubYaml ? 'Copiado!' : 'Copiar YAML'}</span>
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Crie o arquivo <code className="text-indigo-300 bg-slate-950 px-1 py-0.5 rounded">.github/workflows/sync.yml</code> no seu repositório. O GitHub roda diariamente sem custos.
                    </p>
                    <pre className="p-2.5 rounded-lg bg-slate-950 text-[10px] text-indigo-300 font-mono overflow-x-auto max-h-32">
                      {GITHUB_ACTIONS_WORKFLOW_YAML}
                    </pre>
                  </div>

                  {/* Vercel Cron Card */}
                  <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-emerald-400" />
                        Opção 2: Vercel Cron Job (Ativo)
                      </span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(VERCEL_CRON_JSON);
                          setCopiedVercelCron(true);
                          setTimeout(() => setCopiedVercelCron(false), 2000);
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1 transition-all"
                      >
                        {copiedVercelCron ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedVercelCron ? 'Copiado!' : 'Copiar vercel.json'}</span>
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Já configurado em <code className="text-emerald-300 bg-slate-950 px-1 py-0.5 rounded">vercel.json</code>. A Vercel executa a regra diária (todos os novos sempre + 10 antigos por plataforma e tipo até 31/12/2026) automaticamente todo dia à 00:00 UTC.
                    </p>
                    <pre className="p-2.5 rounded-lg bg-slate-950 text-[10px] text-emerald-300 font-mono overflow-x-auto max-h-32">
                      {VERCEL_CRON_JSON}
                    </pre>
                  </div>
                </div>
              </div>

              {/* Action 1: 1-Click Import Preset FitGirl Games */}
              <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-pink-400" />
                      Importação Rápida de Clássicos FitGirl (1-Clique)
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Adicione agora grandes títulos já empacotados (*Spider-Man Remastered, Ghost of Tsushima, Hogwarts Legacy, Sekiro, Hades II*) com dados de compressão e magnets testados.
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      const presets = getFitGirlPresetCatalog();
                      let added = 0;
                      presets.forEach(preset => {
                        if (!games.some(g => g.id === preset.id)) {
                          addGame(preset);
                          added++;
                        }
                      });
                      setImportedCount(added);
                      setTimeout(() => setImportedCount(null), 3000);
                    }}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs bg-pink-600 hover:bg-pink-500 text-white shadow-lg shadow-pink-900/40 transition-all shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    <span>Importar Lançamentos FitGirl</span>
                  </button>
                </div>

                {importedCount !== null && (
                  <div className="p-3 rounded-xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fadeIn">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{importedCount} novos jogos da FitGirl foram adicionados com sucesso ao seu catálogo!</span>
                  </div>
                )}
              </div>

              {/* Action 2: RSS Feed XML Parser */}
              <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-3">
                <div className="flex items-center gap-2">
                  <Rss className="w-4 h-4 text-amber-400" />
                  <h4 className="text-sm font-bold text-white">
                    Importador Manual de Feed RSS XML
                  </h4>
                </div>
                <p className="text-xs text-slate-400">
                  Você também pode colar diretamente o XML obtido em <code className="text-amber-300 font-mono text-xs">https://fitgirl-repacks.site/feed/</code>:
                </p>

                <textarea
                  value={fitgirlRssText}
                  onChange={e => setFitgirlRssText(e.target.value)}
                  rows={3}
                  placeholder="Cole aqui o XML do feed..."
                  className="w-full p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 font-mono focus:outline-none focus:border-pink-500"
                />

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setFitgirlRssText(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0">
<channel>
<item>
<title>Black Myth: Wukong – v1.0.8 + Bonus OST</title>
<link>https://fitgirl-repacks.site/black-myth-wukong/</link>
<pubDate>Mon, 26 Aug 2024 12:00:00 +0000</pubDate>
<description><![CDATA[Repack Size: <strong>88.5 GB</strong> Original Size: <strong>128.0 GB</strong> <a href="magnet:?xt=urn:btih:8821948192847192847192847192847192847192&dn=Black.Myth.Wukong-FitGirl">Magnet Link</a>]]></description>
</item>
<item>
<title>Final Fantasy XVI: Complete Edition</title>
<link>https://fitgirl-repacks.site/final-fantasy-xvi/</link>
<pubDate>Tue, 17 Sep 2024 14:00:00 +0000</pubDate>
<description><![CDATA[Repack Size: <strong>92.1 GB</strong> Original Size: <strong>150.0 GB</strong> <a href="magnet:?xt=urn:btih:9920194810293847102938471029384710293847&dn=FFXVI-FitGirl">Magnet Link</a>]]></description>
</item>
</channel>
</rss>`);
                    }}
                    className="text-xs text-pink-400 hover:text-pink-300 font-medium"
                  >
                    Carregar Exemplo de XML
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!fitgirlRssText.trim()) return;
                      const parsed = parseFitGirlRssXml(fitgirlRssText);
                      if (parsed.length > 0) {
                        parsed.forEach(g => addGame(g));
                        alert(`Sucesso! ${parsed.length} jogos foram processados e adicionados ao catálogo!`);
                        setFitgirlRssText('');
                        setActiveTab('manage');
                      } else {
                        alert('Nenhum item válido encontrado no XML informado.');
                      }
                    }}
                    disabled={!fitgirlRssText.trim()}
                    className="px-4 py-2 rounded-xl font-bold text-xs bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-50 transition-all flex items-center gap-1.5"
                  >
                    <Rss className="w-3.5 h-3.5" />
                    <span>Processar XML</span>
                  </button>
                </div>
              </div>

            </div>
          )}

          {/* TAB: BROTHER GAME HUB (https://www.brothergame.org/) */}
          {activeTab === 'brothergame' && (
            <div className="space-y-6">
              
              {/* Header Box */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-blue-950/70 via-slate-900 to-indigo-950/60 border-2 border-blue-500/40 space-y-3 shadow-xl">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-blue-500 text-white shadow-sm">
                        PORTAL BRASILEIRO OFICIAL
                      </span>
                      <span className="text-xs text-blue-300 font-mono flex items-center gap-1">
                        <Globe className="w-3.5 h-3.5" /> brothergame.org
                      </span>
                    </div>

                    <h3 className="text-lg font-black text-white font-display">
                      Brother Game Hub: Ports Nativos para PC & Traduções PT-BR
                    </h3>
                    <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                      Integração oficial com a comunidade <strong>Brother Game</strong> (<a href="https://www.brothergame.org" target="_blank" rel="noopener noreferrer" className="text-cyan-400 hover:underline">brothergame.org</a>). Especializada em ports nativos de jogos clássicos e consoles para Windows (sem emuladores, 60/120 FPS), jogos 100% dublados/legendados em PT-BR e lançamentos otimizados.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <a
                      href="https://www.brothergame.org/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600/30 hover:bg-blue-600/50 text-blue-200 border border-blue-500/40 flex items-center gap-1.5 transition-all"
                    >
                      <span>Visitar Site Oficial</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </div>

              {/* Action 1: 1-Click Import Preset Games */}
              <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-blue-400" />
                      Importação Rápida de Clássicos & Ports da Brother Game (1-Clique)
                    </h4>
                    <p className="text-xs text-slate-400">
                      Adiciona instantaneamente ao portal os grandes sucessos da Brother Game: Star Fox PC Port, Zelda Ocarina of Time 2026, Bayonetta 3 PT-BR, God of War HD PC, Super Mario Odyssey e Gran Turismo 4.
                    </p>
                  </div>

                  <button
                    onClick={handleImportBrotherGamePresets}
                    className="px-4 py-2.5 rounded-xl font-black text-xs bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-lg shadow-blue-600/30 transition-all flex items-center gap-2 shrink-0 cursor-pointer"
                  >
                    <Download className="w-4 h-4 stroke-[2.5]" />
                    <span>Importar Lançamentos Brother Game</span>
                  </button>
                </div>

                {brotherGameImportedCount !== null && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-fadeIn">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{brotherGameImportedCount} novos jogos da Brother Game foram adicionados com sucesso ao seu catálogo!</span>
                  </div>
                )}
              </div>

              {/* Action 2: Live Feed Sync (https://www.brothergame.org/blog-feed.xml) */}
              <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Rss className="w-4 h-4 text-amber-400" />
                      Leitor de Feed ao Vivo do Brother Game (RSS Automático)
                    </h4>
                    <p className="text-xs text-slate-400">
                      Consulta em tempo real o arquivo oficial <code className="text-cyan-400">blog-feed.xml</code> da Brother Game para capturar os lançamentos mais recentes de hoje.
                    </p>
                  </div>

                  <button
                    onClick={handleFetchBrotherGameLive}
                    disabled={isFetchingBrotherGameLive}
                    className="px-4 py-2.5 rounded-xl font-black text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all flex items-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {isFetchingBrotherGameLive ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
                        <span>Consultando Feed...</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-4 h-4 text-blue-400" />
                        <span>Buscar no Feed Oficial</span>
                      </>
                    )}
                  </button>
                </div>

                {brotherGameLiveError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{brotherGameLiveError}</span>
                  </div>
                )}

                {brotherGameLiveResult && brotherGameLiveResult.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white">
                        {brotherGameLiveResult.length} Lançamentos Encontrados no Feed da Brother Game:
                      </span>
                      <button
                        onClick={handleImportFetchedBrotherGames}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                        <span>Adicionar Todos ao Catálogo ({brotherGameLiveResult.length})</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-72 overflow-y-auto pr-1">
                      {brotherGameLiveResult.map(game => (
                        <div key={game.id} className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-3">
                          <img
                            src={game.coverUrl}
                            alt={game.title}
                            className="w-12 h-14 object-cover rounded-lg shrink-0 bg-slate-950"
                            onError={e => handleImageError(e, game)}
                          />
                          <div className="overflow-hidden flex-1 min-w-0">
                            <h5 className="text-xs font-bold text-white truncate">{game.title}</h5>
                            <p className="text-[10px] text-slate-400 truncate">{game.shortDescription}</p>
                            <span className="text-[9px] text-blue-400 font-semibold">{game.releaseDate} • {game.repackInfo?.repacker}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Action 3: Manual RSS Feed Parser */}
              <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-4">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-cyan-400" />
                  Importador Manual de XML do Brother Game
                </h4>
                <p className="text-xs text-slate-400">
                  Se preferir, copie o código XML diretamente de <a href="https://www.brothergame.org/blog-feed.xml" target="_blank" rel="noopener noreferrer" className="text-cyan-400 hover:underline">brothergame.org/blog-feed.xml</a> e cole abaixo para importar:
                </p>

                <textarea
                  value={brotherGameRssText}
                  onChange={e => setBrotherGameRssText(e.target.value)}
                  placeholder="Cole aqui o XML completo do feed (contendo as tags <rss> e <item>)..."
                  rows={4}
                  className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 font-mono placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />

                <div className="flex justify-end">
                  <button
                    onClick={handleParseManualBrotherGameRss}
                    disabled={!brotherGameRssText.trim()}
                    className="px-4 py-2 rounded-xl font-bold text-xs bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <Rss className="w-3.5 h-3.5" />
                    <span>Processar XML</span>
                  </button>
                </div>
              </div>

            </div>
          )}

          {/* TAB: 4FNET HUB (https://www.4fnet.org/) */}
          {activeTab === '4fnet' && (
            <div className="space-y-6">
              {/* Header Box */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-orange-950/70 via-slate-900 to-amber-950/60 border-2 border-orange-500/40 space-y-3 shadow-xl">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-orange-500 text-slate-950 shadow-sm">
                        REST API AO VIVO • {fourFNetTotalPosts.toLocaleString('pt-BR')}+ JOGOS
                      </span>
                      <span className="text-xs text-orange-300 font-mono flex items-center gap-1">
                        <Globe className="w-3.5 h-3.5" /> 4fnet.org
                      </span>
                    </div>

                    <h3 className="text-lg font-black text-white font-display">
                      4FNet Archive: Acervo Completo com Mirrors Diretos
                    </h3>
                    <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                      Integração oficial com o acervo da <strong>4FNet</strong> (<a href="https://www.4fnet.org" target="_blank" rel="noopener noreferrer" className="text-orange-400 hover:underline">4fnet.org</a>). Extrai automaticamente jogos completos para PC com 4 servidores de download direto (MegaUp, PixelDrain, Akirabox e FileKeeper), requisitos de sistema, trailers e capas originais.
                    </p>
                  </div>

                  <a
                    href="https://www.4fnet.org/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-orange-600/30 hover:bg-orange-600/50 text-orange-200 border border-orange-500/40 flex items-center gap-1.5 transition-all shrink-0"
                  >
                    <span>Visitar 4FNet</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* Action 1: Quick Preset Import */}
              <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-orange-400" />
                      Importação Rápida da Coleção 4FNet (1-Clique)
                    </h4>
                    <p className="text-xs text-slate-400">
                      Garante no catálogo os 24 lançamentos mais recentes curados da 4FNet com links MegaUp, PixelDrain, Akirabox e FileKeeper já verificados.
                    </p>
                  </div>

                  <button
                    onClick={handleImportFourFNetPresets}
                    className="px-4 py-2.5 rounded-xl font-black text-xs bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-slate-950 shadow-lg shadow-orange-600/30 transition-all flex items-center gap-2 shrink-0 cursor-pointer"
                  >
                    <Download className="w-4 h-4 stroke-[2.5]" />
                    <span>Importar Lançamentos 4FNet</span>
                  </button>
                </div>

                {fourFNetImportedCount !== null && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-fadeIn">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{fourFNetImportedCount} jogo(s) da 4FNet foram adicionados com sucesso ao seu catálogo!</span>
                  </div>
                )}
              </div>

              {/* Action 2: Live Search & Browse across all 2,743+ 4FNet games */}
              <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-4">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <Search className="w-4 h-4 text-orange-400" />
                    Pesquisar e Puxar Jogos Direto do Acervo 4FNet (2.743+ Títulos)
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Busque qualquer título postado no site oficial da 4FNet (deixe em branco para listar os mais recentes) e importe para o BOX161 TORRENT e Supabase em 1 clique.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={fourFNetSearch}
                    onChange={e => setFourFNetSearch(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') handleFetchFourFNetLive(1);
                    }}
                    placeholder="Ex: Magicka, Dark Souls, Need for Speed, Assassin's Creed..."
                    className="flex-1 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-orange-500"
                  />
                  <button
                    onClick={() => handleFetchFourFNetLive(1)}
                    disabled={isFetchingFourFNet}
                    className="px-5 py-2.5 rounded-xl font-black text-xs bg-orange-500 hover:bg-orange-400 text-slate-950 transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {isFetchingFourFNet ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Consultando 4FNet...</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-4 h-4" />
                        <span>Buscar na 4FNet</span>
                      </>
                    )}
                  </button>
                </div>

                {fourFNetError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{fourFNetError}</span>
                  </div>
                )}

                {fourFNetLiveResult && fourFNetLiveResult.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">
                        Página {fourFNetPage} de {fourFNetTotalPages} ({fourFNetTotalPosts.toLocaleString('pt-BR')} jogos no total)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleFetchFourFNetLive(Math.max(1, fourFNetPage - 1))}
                          disabled={fourFNetPage <= 1 || isFetchingFourFNet}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
                        >
                          Anterior
                        </button>
                        <button
                          onClick={() => handleFetchFourFNetLive(Math.min(fourFNetTotalPages, fourFNetPage + 1))}
                          disabled={fourFNetPage >= fourFNetTotalPages || isFetchingFourFNet}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
                        >
                          Próxima
                        </button>
                        <button
                          onClick={handleImportAllFetchedFourFNet}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all cursor-pointer flex items-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                          <span>Importar Página ({fourFNetLiveResult.length})</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-1">
                      {fourFNetLiveResult.map(game => {
                        const alreadyAdded = games.some(g => g.id === game.id || g.slug === game.slug);
                        return (
                          <div key={game.id} className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-3">
                            <img
                              src={game.coverUrl}
                              alt={game.title}
                              referrerPolicy="no-referrer"
                              className="w-12 h-14 object-cover rounded-lg shrink-0 bg-slate-950"
                              onError={e => handleImageError(e, game)}
                            />
                            <div className="overflow-hidden flex-1 min-w-0">
                              <h5 className="text-xs font-bold text-white truncate">{game.title}</h5>
                              <p className="text-[10px] text-slate-400 truncate">
                                {game.repackInfo.repackSize} • {game.downloadLinks.length} mirror(s) direto(s)
                              </p>
                              <span className="text-[9px] text-orange-400 font-semibold">{game.releaseDate} • {game.genres.slice(0, 2).join(', ')}</span>
                            </div>
                            <button
                              onClick={() => handleImportSingleFourFNet(game)}
                              disabled={alreadyAdded}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 transition-all ${
                                alreadyAdded
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 cursor-default'
                                  : 'bg-orange-500 hover:bg-orange-400 text-slate-950 cursor-pointer'
                              }`}
                            >
                              {alreadyAdded ? 'No Site' : 'Importar'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: REPACK-IGRUHA HUB (https://repack-igruha.net/en/) */}
          {activeTab === 'igruha' && (
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-gradient-to-r from-teal-950/70 via-slate-900 to-emerald-950/60 border-2 border-teal-500/40 space-y-3 shadow-xl">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-teal-400 text-slate-950 shadow-sm">
                        TORRENT + MAGNET AUTOMÁTICO • 8.400+ JOGOS
                      </span>
                      <span className="text-xs text-teal-300 font-mono flex items-center gap-1">
                        <Globe className="w-3.5 h-3.5" /> repack-igruha.net
                      </span>
                    </div>

                    <h3 className="text-lg font-black text-white font-display">
                      Repack-Igruha Hub: Repacks, Portable & GOG com Magnet Link Direto
                    </h3>
                    <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                      Integração completa com <a href="https://repack-igruha.net/en/" target="_blank" rel="noopener noreferrer" className="text-teal-300 hover:underline font-bold">repack-igruha.net</a>. Ao importar, o servidor baixa o <strong>.torrent</strong> original, calcula o hash SHA-1 para gerar automaticamente o <strong>Link Magnet</strong> limpo, filtra títulos +18/pré-venda e extrai capas 600x900, screenshots limpas, trailer e requisitos.
                    </p>
                    <p className="text-[11px] text-teal-200/80 flex items-center gap-1.5 pt-0.5">
                      <Clock className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                      <span>Regra diária ativa: 10 antigos/dia por categoria (Repacks, Portable e GOG = 30/dia até 31/12/2026) + todos os lançamentos novos.</span>
                    </p>
                  </div>

                  <a
                    href="https://repack-igruha.net/en/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-teal-500/20 hover:bg-teal-500/35 text-teal-200 border border-teal-400/40 flex items-center gap-1.5 transition-all shrink-0"
                  >
                    <span>Visitar Repack-Igruha</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* Action 1: 1-Click Curated Presets + Direct URL Import */}
              <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-teal-400" />
                      Importação Rápida Repack-Igruha (1-Clique)
                    </h4>
                    <p className="text-xs text-slate-400">
                      Adiciona ou garante os destaques verificados de Repacks Igruha, Portable (sem instalar) e GOG DRM-Free já com Magnet + .torrent real.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleImportIgruhaPresets}
                    className="px-4 py-2.5 rounded-xl font-black text-xs bg-gradient-to-r from-teal-400 to-emerald-400 hover:from-teal-300 hover:to-emerald-300 text-slate-950 shadow-lg shadow-teal-600/30 transition-all flex items-center gap-2 shrink-0 cursor-pointer"
                  >
                    <Download className="w-4 h-4 stroke-[2.5]" />
                    <span>Importar Lançamentos Repack-Igruha</span>
                  </button>
                </div>

                <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={igruhaDirectUrl}
                    onChange={e => setIgruhaDirectUrl(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') handleImportIgruhaByDirectUrl();
                    }}
                    placeholder="Colar URL direta do jogo (ex: https://repack-igruha.net/en/4267-mark-of-the-deep-pc.html)..."
                    className="flex-1 px-4 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-teal-400"
                  />
                  <button
                    type="button"
                    onClick={handleImportIgruhaByDirectUrl}
                    disabled={!igruhaDirectUrl.trim() || Boolean(importingIgruhaUrl)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-teal-500/20 hover:bg-teal-500/35 text-teal-200 border border-teal-400/40 transition-all flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{importingIgruhaUrl === igruhaDirectUrl.trim() && igruhaDirectUrl.trim() ? 'Importando URL...' : 'Importar Link Direto'}</span>
                  </button>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Search className="w-4 h-4 text-teal-400" />
                      Explorar e Importar ao Vivo do Acervo Repack-Igruha
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Escolha a categoria ou pesquise por nome (ex: Elden Ring, Cyberpunk, Doom, Stalker) e importe com magnet automático em 1 clique.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'all' as const, label: 'Todos' },
                      { id: 'igruha' as const, label: 'Repacks Igruha' },
                      { id: 'portable' as const, label: 'Portable' },
                      { id: 'gog' as const, label: 'GOG DRM-Free' }
                    ].map(f => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setIgruhaFilterType(f.id);
                          setIgruhaSearch('');
                          handleFetchIgruhaLive(1, f.id);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                          igruhaFilterType === f.id && !igruhaSearch.trim()
                            ? 'bg-teal-500 text-slate-950'
                            : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={igruhaSearch}
                    onChange={e => setIgruhaSearch(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') handleFetchIgruhaLive(1);
                    }}
                    placeholder="Buscar jogo no Repack-Igruha (ou deixe vazio para listar a página atual)..."
                    className="flex-1 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-teal-400"
                  />
                  <button
                    type="button"
                    onClick={() => handleFetchIgruhaLive(1)}
                    disabled={isFetchingIgruha}
                    className="px-5 py-2.5 rounded-xl font-black text-xs bg-teal-400 hover:bg-teal-300 text-slate-950 transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {isFetchingIgruha ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Consultando...</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-4 h-4" />
                        <span>Buscar / Listar</span>
                      </>
                    )}
                  </button>
                </div>

                {igruhaImportedCount !== null && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-fadeIn">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{igruhaImportedCount} jogo(s) do Repack-Igruha importado(s) com Link Magnet e arquivo .torrent!</span>
                  </div>
                )}

                {igruhaError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{igruhaError}</span>
                  </div>
                )}

                {igruhaItems && igruhaItems.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">
                        {igruhaSearch.trim().length >= 2
                          ? `${igruhaItems.length} resultado(s) encontrados`
                          : `Página ${igruhaPage} de ${igruhaTotalPages}`}
                      </span>
                      <div className="flex items-center gap-2">
                        {igruhaSearch.trim().length < 2 && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleFetchIgruhaLive(Math.max(1, igruhaPage - 1))}
                              disabled={igruhaPage <= 1 || isFetchingIgruha}
                              className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
                            >
                              Anterior
                            </button>
                            <button
                              type="button"
                              onClick={() => handleFetchIgruhaLive(Math.min(igruhaTotalPages, igruhaPage + 1))}
                              disabled={igruhaPage >= igruhaTotalPages || isFetchingIgruha}
                              className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
                            >
                              Próxima
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={handleImportAllIgruhaPage}
                          disabled={isFetchingIgruha}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                          <span>Importar Página ({igruhaItems.length})</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-1">
                      {igruhaItems.map(item => {
                        const alreadyAdded = games.some(g => g.id === `igruha-${item.postId}`);
                        const isImportingThis = importingIgruhaUrl === item.url;
                        return (
                          <div key={item.url} className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-3">
                            <img
                              src={item.coverUrl || 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=400&q=80'}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="w-12 h-14 object-cover rounded-lg shrink-0 bg-slate-950"
                            />
                            <div className="overflow-hidden flex-1 min-w-0">
                              <h5 className="text-xs font-bold text-white truncate">{item.title}</h5>
                              <p className="text-[10px] text-slate-400 truncate">
                                {item.sizeLabel || 'Repack PC'} {item.year ? `• ${item.year}` : ''}
                              </p>
                              <span className="text-[9px] text-teal-300 font-semibold">Magnet Automático + .torrent</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleImportSingleIgruha(item)}
                              disabled={alreadyAdded || isImportingThis || isFetchingIgruha}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 transition-all ${
                                alreadyAdded
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 cursor-default'
                                  : 'bg-teal-400 hover:bg-teal-300 text-slate-950 cursor-pointer disabled:opacity-50'
                              }`}
                            >
                              {alreadyAdded ? 'No Site' : isImportingThis ? 'Gerando Magnet...' : 'Importar'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: REPACKLAB HUB (https://repacklab.com/) */}
          {activeTab === 'repacklab' && (
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-gradient-to-r from-fuchsia-950/70 via-slate-900 to-rose-950/50 border-2 border-fuchsia-500/40 space-y-3 shadow-xl">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-fuchsia-400 text-slate-950 shadow-sm">
                        PRÉ-INSTALADOS + PROTEÇÃO +18 AUTOMÁTICA • {repackLabTotalPosts.toLocaleString('pt-BR')} TÍTULOS
                      </span>
                      <span className="text-xs text-fuchsia-300 font-mono flex items-center gap-1">
                        <Globe className="w-3.5 h-3.5" /> repacklab.com
                      </span>
                    </div>

                    <h3 className="text-lg font-black text-white font-display">
                      RepackLab Hub: Jogos Pré-Instalados & Catálogo Adulto (+18 Borrado)
                    </h3>
                    <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                      Integração via API REST do <a href="https://repacklab.com/" target="_blank" rel="noopener noreferrer" className="text-fuchsia-300 hover:underline font-bold">repacklab.com</a> com extração automática de links diretos (DataNodes, FileKeeper, GoFile) e marcação automática <strong>Adulto 18+</strong> — exibindo capa borrada e bloqueio rígido para visitantes ou menores de 18 anos.
                    </p>
                  </div>

                  <a
                    href="https://repacklab.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-fuchsia-500/20 hover:bg-fuchsia-500/35 text-fuchsia-200 border border-fuchsia-400/40 flex items-center gap-1.5 transition-all shrink-0"
                  >
                    <span>Visitar RepackLab</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Search className="w-4 h-4 text-fuchsia-400" />
                      Explorar e Importar ao Vivo do Acervo RepackLab
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Filtre entre jogos normais ou títulos +18 e importe gradualmente ou em lote para o seu Supabase.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'all' as const, label: 'Todos (~20.900)' },
                      { id: 'games' as const, label: 'Somente Normais (~12.600)' },
                      { id: 'adult' as const, label: '🔞 Somente Adulto +18 (~8.300)' }
                    ].map(f => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setRepackLabFilter(f.id);
                          setRepackLabSearch('');
                          handleFetchRepackLabLive(1, f.id);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                          repackLabFilter === f.id && !repackLabSearch.trim()
                            ? 'bg-fuchsia-500 text-slate-950'
                            : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={repackLabSearch}
                    onChange={e => setRepackLabSearch(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') handleFetchRepackLabLive(1);
                    }}
                    placeholder="Buscar jogo no RepackLab (ou deixe vazio para navegar página por página)..."
                    className="flex-1 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-fuchsia-400"
                  />
                  <button
                    type="button"
                    onClick={() => handleFetchRepackLabLive(1)}
                    disabled={isFetchingRepackLab}
                    className="px-5 py-2.5 rounded-xl font-black text-xs bg-fuchsia-400 hover:bg-fuchsia-300 text-slate-950 transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {isFetchingRepackLab ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Consultando...</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-4 h-4" />
                        <span>Buscar / Listar</span>
                      </>
                    )}
                  </button>
                </div>

                {repackLabImportedCount !== null && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-fadeIn">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{repackLabImportedCount} jogo(s) do RepackLab importado(s) com links diretos e marcação +18 automática!</span>
                  </div>
                )}

                {repackLabError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{repackLabError}</span>
                  </div>
                )}

                {repackLabItems && repackLabItems.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">
                        {repackLabSearch.trim().length >= 2
                          ? `${repackLabItems.length} resultado(s) encontrados`
                          : `Página ${repackLabPage} de ${repackLabTotalPages}`}
                      </span>
                      <div className="flex items-center gap-2">
                        {repackLabSearch.trim().length < 2 && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleFetchRepackLabLive(Math.max(1, repackLabPage - 1))}
                              disabled={repackLabPage <= 1 || isFetchingRepackLab}
                              className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
                            >
                              Anterior
                            </button>
                            <button
                              type="button"
                              onClick={() => handleFetchRepackLabLive(Math.min(repackLabTotalPages, repackLabPage + 1))}
                              disabled={repackLabPage >= repackLabTotalPages || isFetchingRepackLab}
                              className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
                            >
                              Próxima
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={handleImportAllRepackLabPage}
                          disabled={isFetchingRepackLab}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                          <span>Importar Página ({repackLabItems.length})</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-1">
                      {repackLabItems.map(item => {
                        const alreadyAdded = games.some(g => g.id === `repacklab-${item.postId}`);
                        const isImportingThis = importingRepackLabId === item.postId;
                        return (
                          <div key={item.postId} className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-3">
                            <div className="relative w-12 h-14 rounded-lg overflow-hidden shrink-0 bg-slate-950">
                              <img
                                src={item.coverUrl || 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=400&q=80'}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                className={`w-full h-full object-cover ${item.isAdult ? 'blur-md brightness-50' : ''}`}
                              />
                              {item.isAdult && (
                                <span className="absolute inset-0 flex items-center justify-center text-[9px] font-black text-white bg-rose-950/50">
                                  🔞 +18
                                </span>
                              )}
                            </div>
                            <div className="overflow-hidden flex-1 min-w-0">
                              <h5 className="text-xs font-bold text-white truncate">{item.title}</h5>
                              <p className="text-[10px] text-slate-400 truncate">
                                {item.sizeLabel || 'Pré-Instalado PC'} {item.isAdult ? '• Adulto +18' : '• Livre'}
                              </p>
                              <span className="text-[9px] text-fuchsia-300 font-semibold">
                                {item.isAdult ? 'Protegido com Blur +18 automático' : 'Download Direto Pré-Instalado'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleImportSingleRepackLab(item)}
                              disabled={alreadyAdded || isImportingThis || isFetchingRepackLab}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 transition-all ${
                                alreadyAdded
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 cursor-default'
                                  : 'bg-fuchsia-400 hover:bg-fuchsia-300 text-slate-950 cursor-pointer disabled:opacity-50'
                              }`}
                            >
                              {alreadyAdded ? 'No Site' : isImportingThis ? 'Importando...' : 'Importar'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: MS-DOS HUB (https://dos.games/) */}
          {activeTab === 'dosgames' && (
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-gradient-to-r from-amber-950/70 via-slate-900 to-orange-950/60 border-2 border-amber-400/40 space-y-3 shadow-xl">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-amber-400 text-slate-950 shadow-sm">
                        MS-DOS ONLINE + .ZIP • 1.666+ JOGÁVEIS
                      </span>
                      <span className="text-xs text-amber-300 font-mono flex items-center gap-1">
                        <Globe className="w-3.5 h-3.5" /> dos.games
                      </span>
                    </div>

                    <h3 className="text-lg font-black text-white font-display">
                      MS-DOS Archive (dos.games): Clássicos Direto no Navegador & DOSBox
                    </h3>
                    <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                      Integração com o acervo <a href="https://dos.games/" target="_blank" rel="noopener noreferrer" className="text-amber-300 hover:underline font-bold">dos.games</a> (mais de 7.300 títulos preservados e <strong>2.398+ jogáveis no navegador</strong>). Cada jogo importado oferece botão <strong>Jogar Online</strong> + download seguro do pacote <strong>.ZIP para DOSBox</strong>, e na <strong>Regra Diária</strong> o <strong>dos.games</strong> segue ativo sem data limite até conclusão total do catálogo.
                    </p>
                  </div>

                  <a
                    href="https://dos.games/catalog?playable=1"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-500/20 hover:bg-amber-500/40 text-amber-200 border border-amber-400/40 flex items-center gap-1.5 transition-all shrink-0"
                  >
                    <span>Visitar dos.games</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* Action 1: 1-Click Curated MS-DOS Classics */}
              <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      Pacote Clássicos MS-DOS Essenciais (20 Títulos Verificados)
                    </h4>
                    <p className="text-xs text-slate-400">
                      Adiciona em 1 clique DOOM, Prince of Persia, Duke Nukem 3D, Wolfenstein 3D, Fallout, SimCity, Monkey Island 2, X-COM, Civilization, Warcraft II e mais.
                    </p>
                  </div>

                  <button
                    onClick={handleImportDosPresets}
                    className="px-4 py-2.5 rounded-xl font-black text-xs bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 shadow-lg shadow-amber-500/30 transition-all flex items-center gap-2 shrink-0 cursor-pointer"
                  >
                    <Download className="w-4 h-4 stroke-[2.5]" />
                    <span>Importar Pacote Clássicos (20)</span>
                  </button>
                </div>

                {dosImportedCount !== null && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-fadeIn">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{dosImportedCount} clássico(s) MS-DOS adicionado(s) ao catálogo e sincronizados!</span>
                  </div>
                )}
              </div>

              {/* Action 2: Live Catalog Browser & Search */}
              <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-4">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <Search className="w-4 h-4 text-amber-400" />
                    Explorar e Importar ao Vivo do Acervo dos.games
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Busque qualquer título clássico MS-DOS (ou deixe vazio para listar os mais populares — 60 jogos por página).
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={dosSearch}
                    onChange={e => setDosSearch(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') handleFetchDosLive(1);
                    }}
                    placeholder="Ex: doom, dune, lemmings, aladdin, street fighter, quake..."
                    className="flex-1 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    onClick={() => handleFetchDosLive(1)}
                    disabled={isFetchingDos}
                    className="px-5 py-2.5 rounded-xl font-black text-xs bg-amber-400 hover:bg-amber-300 text-slate-950 transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {isFetchingDos ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Consultando dos.games...</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-4 h-4" />
                        <span>Buscar / Listar</span>
                      </>
                    )}
                  </button>
                </div>

                {dosError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{dosError}</span>
                  </div>
                )}

                {dosLiveResult && dosLiveResult.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">
                        Página {dosPage} de ~{dosTotalPagesApprox} ({dosTotalApprox.toLocaleString('pt-BR')} jogos jogáveis)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleFetchDosLive(Math.max(1, dosPage - 1))}
                          disabled={dosPage <= 1 || isFetchingDos}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
                        >
                          Anterior
                        </button>
                        <button
                          onClick={() => handleFetchDosLive(dosPage + 1)}
                          disabled={dosPage >= dosTotalPagesApprox || isFetchingDos}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
                        >
                          Próxima
                        </button>
                        <button
                          onClick={handleImportAllFetchedDos}
                          disabled={isFetchingDos}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                          <span>Importar Página ({dosLiveResult.length})</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-1">
                      {dosLiveResult.map(game => {
                        const alreadyAdded = games.some(g => g.id === game.id || g.slug === game.slug);
                        const isImportingThis = isImportingDosId === game.id;
                        return (
                          <div key={game.id} className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-3">
                            <img
                              src={game.coverUrl}
                              alt={game.title}
                              referrerPolicy="no-referrer"
                              className="w-12 h-14 object-cover rounded-lg shrink-0 bg-slate-950"
                              onError={e => handleImageError(e, game)}
                            />
                            <div className="overflow-hidden flex-1 min-w-0">
                              <h5 className="text-xs font-bold text-white truncate">{game.title}</h5>
                              <p className="text-[10px] text-slate-400 truncate">
                                MS-DOS • {game.releaseYear} • {game.genres.slice(0, 2).join(', ')}
                              </p>
                              <span className="text-[9px] text-amber-300 font-semibold">Jogar Online + .ZIP DOSBox</span>
                            </div>
                            <button
                              onClick={() => handleImportSingleDos(game)}
                              disabled={alreadyAdded || isImportingThis}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 transition-all ${
                                alreadyAdded
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 cursor-default'
                                  : 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer disabled:opacity-50'
                              }`}
                            >
                              {alreadyAdded ? 'No Site' : isImportingThis ? 'Baixando info...' : 'Importar'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: TAPOCHEK & CONSOLE SCENE HUB */}
          {activeTab === 'zukotapochek' && (
            <div className="space-y-6">
              
              {/* Header Box */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-purple-950/70 via-slate-900 to-indigo-950/60 border-2 border-purple-500/40 space-y-3 shadow-xl">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-purple-500 text-slate-950">
                        CONSOLE & SCENE INTEGRATION
                      </span>
                      <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-emerald-500 text-slate-950 flex items-center gap-1">
                        <span>🇧🇷</span> 100% PT-BR
                      </span>
                    </div>

                    <h3 className="text-xl font-black text-white font-display">
                      Tapochek.net (Torrent) & Console Scene (PKG) Hub
                    </h3>
                    <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                      Gerencie lançamentos com <strong>dados originais</strong> da release. Quando o jogo tiver 
                      versão de console (PKG) e versão de computador (Torrent), o portal exibe <strong>botões distintos</strong> para cada formato, além do destaque imediato quando possuir dublagem ou textos em Português do Brasil (PT-BR).
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-slate-950/80 border border-purple-500/30 text-center shrink-0">
                    <span className="block text-[10px] text-slate-400 font-mono">DADOS ORIGINAIS</span>
                    <span className="text-lg font-black text-purple-300 font-display">CUSA & Torrents</span>
                  </div>
                </div>

                {/* Architecture Highlights */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <span className="font-bold text-purple-300 flex items-center gap-1.5 mb-1">
                      <Gamepad2 className="w-3.5 h-3.5" /> 1. Console Scene (PKG/ISO)
                    </span>
                    <p className="text-slate-400 text-[11px]">
                      Arquivos instaláveis para PlayStation (PS3, PS4, PS5) categorizados por Title ID (CUSA-XXXXX) e versão do Firmware via fontes limpas.
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <span className="font-bold text-cyan-300 flex items-center gap-1.5 mb-1">
                      <Download className="w-3.5 h-3.5" /> 2. Tapochek.net (Torrent)
                    </span>
                    <p className="text-slate-400 text-[11px]">
                      Tracker BitTorrent de alta velocidade especializado em jogos de PC e emuladores completos pré-configurados (ShadPS4 / RPCS3).
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <span className="font-bold text-emerald-300 flex items-center gap-1.5 mb-1">
                      <Volume2 className="w-3.5 h-3.5" /> 3. Dublagem / Legendas PT-BR
                    </span>
                    <p className="text-slate-400 text-[11px]">
                      Detecção automática com botões exclusivos para pacotes de áudio, dubladores oficiais e traduções da comunidade.
                    </p>
                  </div>
                </div>
              </div>

              {/* ACTION 1: 1-Click Import Preset Collection */}
              <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-purple-400" />
                      Importar Coleção Pronta Tapochek & PlayStation Scene (1-Clique)
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Adicione agora ao catálogo títulos consagrados com Torrent PC + Dublagem PT-BR: 
                      <em> The Last of Us Part I, Ghost of Tsushima, Uncharted 4, Horizon Forbidden West</em>.
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      let added = 0;
                      ZUKO_TAPOCHEK_PRESETS.forEach(preset => {
                        if (!games.some(g => g.id === preset.id)) {
                          addGame(preset);
                          added++;
                        }
                      });
                      setZukoImportedCount(added);
                      setTimeout(() => setZukoImportedCount(null), 3000);
                    }}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-900/40 transition-all shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    <span>Importar Coleção Tapochek & Scene</span>
                  </button>
                </div>

                {zukoImportedCount !== null && (
                  <div className="p-3 rounded-xl bg-purple-950/80 border border-purple-500/40 text-purple-300 text-xs font-bold flex items-center gap-2 animate-fadeIn">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {zukoImportedCount > 0 
                        ? `${zukoImportedCount} novos jogos adicionados com sucesso ao portal!`
                        : 'Todos os títulos desta coleção já constam no catálogo.'}
                    </span>
                  </div>
                )}
              </div>

              {/* ACTION 2: Manual Dual-Format Publisher Form */}
              <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-4">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-emerald-400" />
                  Publicar Novo Jogo com Dados Originais (Torrent + PKG + PT-BR)
                </h4>
                <p className="text-xs text-slate-400">
                  Preencha os campos abaixo para criar um post contendo botões distintos para cada formato e destaque de áudio PT-BR:
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!zukoTitle.trim()) {
                      alert('Informe o título do jogo.');
                      return;
                    }

                    if ([zukoPkgUrl, zukoTorrentUrl, zukoPatchPtBrUrl, zukoCoverUrl].some(u => /thezukostore|zukostore/i.test(u || ''))) {
                      alert('Fonte TheZukoStore foi bloqueada permanentemente por excesso de anúncios.');
                      return;
                    }

                    const newGame = createZukoTapochekGame({
                      title: zukoTitle.trim(),
                      titleId: zukoTitleId.trim() || undefined,
                      firmware: zukoFirmware.trim() || undefined,
                      size: zukoSize.trim() || '40.0 GB',
                      pkgUrl: zukoPkgUrl.trim() || undefined,
                      torrentUrl: zukoTorrentUrl.trim() || undefined,
                      patchPtBrUrl: zukoPatchPtBrUrl.trim() || undefined,
                      hasPtBrAudio: zukoHasAudio,
                      hasPtBrSubs: zukoHasSubs,
                      genres: [zukoGenre],
                      coverUrl: zukoCoverUrl.trim() || undefined,
                      sourceOrigin: zukoTorrentUrl ? 'Tapochek.net' : 'Multi-Tracker'
                    });

                    addGame(newGame);
                    alert(`Jogo "${newGame.title}" publicado com sucesso com botões separados para Torrent e PKG!`);
                    
                    // Reset form
                    setZukoTitle('');
                    setZukoPkgUrl('');
                    setZukoTorrentUrl('');
                    setZukoPatchPtBrUrl('');
                    setZukoTitleId('CUSA-');
                    setActiveTab('manage');
                  }}
                  className="space-y-4 pt-2"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-[11px] font-bold text-slate-300">Título do Jogo *</label>
                      <input
                        type="text"
                        value={zukoTitle}
                        onChange={e => setZukoTitle(e.target.value)}
                        placeholder="Ex: The Last of Us Part II Remastered"
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                        required
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">Gênero Principal</label>
                      <select
                        value={zukoGenre}
                        onChange={e => setZukoGenre(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-purple-500"
                      >
                        <option value="Ação">Ação</option>
                        <option value="Aventura">Aventura</option>
                        <option value="RPG">RPG</option>
                        <option value="Mundo Aberto">Mundo Aberto</option>
                        <option value="Terror">Terror</option>
                        <option value="Soulslike">Soulslike</option>
                        <option value="Tiro / FPS">Tiro / FPS</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">PlayStation Title ID (CUSA / BLUS)</label>
                      <input
                        type="text"
                        value={zukoTitleId}
                        onChange={e => setZukoTitleId(e.target.value)}
                        placeholder="Ex: CUSA-30477"
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-purple-300 font-mono focus:outline-none focus:border-purple-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">Firmware Compatível</label>
                      <input
                        type="text"
                        value={zukoFirmware}
                        onChange={e => setZukoFirmware(e.target.value)}
                        placeholder="Ex: FW 5.05 - 11.00"
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">Tamanho da Release</label>
                      <input
                        type="text"
                        value={zukoSize}
                        onChange={e => setZukoSize(e.target.value)}
                        placeholder="Ex: 68.5 GB"
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  </div>

                  {/* Distinct Links Section */}
                  <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                    <span className="text-xs font-bold text-white uppercase tracking-wider block">
                      Links para os Botões Distintos de Download:
                    </span>

                    <div className="space-y-3">
                      <div>
                        <label className="text-[11px] font-bold text-cyan-400 flex items-center gap-1.5 mb-1">
                          <Download className="w-3.5 h-3.5" /> Botão 1: Torrent Magnet / Link (Tapochek.net)
                        </label>
                        <input
                          type="text"
                          value={zukoTorrentUrl}
                          onChange={e => setZukoTorrentUrl(e.target.value)}
                          placeholder="magnet:?xt=urn:btih:... ou https://tapochek.net/..."
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-cyan-300 placeholder-slate-600 focus:outline-none focus:border-cyan-500"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-purple-400 flex items-center gap-1.5 mb-1">
                          <FileArchive className="w-3.5 h-3.5" /> Botão 2: Arquivo PKG Console (DLPSGame / Direto)
                        </label>
                        <input
                          type="text"
                          value={zukoPkgUrl}
                          onChange={e => setZukoPkgUrl(e.target.value)}
                          placeholder="https://dlpsgame.com/... ou link direto .pkg"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-purple-300 placeholder-slate-600 focus:outline-none focus:border-purple-500"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-emerald-400 flex items-center gap-1.5 mb-1">
                          <Volume2 className="w-3.5 h-3.5" /> Botão 3: Pacote / Patch de Dublagem PT-BR
                        </label>
                        <input
                          type="text"
                          value={zukoPatchPtBrUrl}
                          onChange={e => setZukoPatchPtBrUrl(e.target.value)}
                          placeholder="https://dlpsgame.com/... ou link direto do patch PT-BR"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-emerald-300 placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* PT-BR Localisation Toggles */}
                  <div className="flex flex-wrap items-center gap-6 p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs">
                    <span className="font-bold text-slate-300 flex items-center gap-1.5">
                      <span>🇧🇷</span> Localização PT-BR:
                    </span>

                    <label className="flex items-center gap-2 cursor-pointer font-semibold text-emerald-300">
                      <input
                        type="checkbox"
                        checked={zukoHasAudio}
                        onChange={e => setZukoHasAudio(e.target.checked)}
                        className="rounded border-slate-700 text-emerald-500 focus:ring-0"
                      />
                      <span>Dublado em Português do Brasil (Vozes)</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer font-semibold text-emerald-300">
                      <input
                        type="checkbox"
                        checked={zukoHasSubs}
                        onChange={e => setZukoHasSubs(e.target.checked)}
                        className="rounded border-slate-700 text-emerald-500 focus:ring-0"
                      />
                      <span>Legendas e Menus em PT-BR</span>
                    </label>
                  </div>

                  {/* Submit Button */}
                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-xs bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-lg shadow-purple-900/40"
                    >
                      <Save className="w-4 h-4" />
                      <span>Publicar Jogo com Botões Distintos</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* ACTION 3: Node.js Automation & Supabase Sync Script */}
              <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Terminal className="w-4 h-4 text-purple-400" />
                      Script Node.js para Indexar Console Scene & Tapochek no Supabase
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Estrutura pronta para capturar os dados originais e alimentar automaticamente o banco relacional.
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(ZUKO_TAPOCHEK_SUPABASE_SCRIPT);
                      setCopiedZukoScript(true);
                      setTimeout(() => setCopiedZukoScript(false), 2000);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white transition-all shrink-0"
                  >
                    {copiedZukoScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedZukoScript ? 'Copiado!' : 'Copiar Script'}</span>
                  </button>
                </div>

                <pre className="p-4 rounded-xl bg-slate-900 text-purple-300 font-mono text-[11px] overflow-x-auto max-h-60 border border-slate-800">
                  {ZUKO_TAPOCHEK_SUPABASE_SCRIPT}
                </pre>
              </div>

            </div>
          )}

          {/* TAB: ROMSPURE & DLPSGAME CONSOLES HUB */}
          {activeTab === 'romspuredlps' && (
            <div className="space-y-6">
              {/* Header Box */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-950/80 via-slate-900 to-teal-950/70 border-2 border-emerald-500/40 space-y-3 shadow-xl">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-emerald-500 text-slate-950">
                        ROMSPURE.CC & DLPSGAME.COM
                      </span>
                      <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-cyan-500 text-slate-950">
                        PS1 • PS2 • PS3 • PS4 • PSP • SWITCH
                      </span>
                      <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-amber-500 text-slate-950">
                        ISO • PKG • ROM • NSP
                      </span>
                    </div>

                    <h3 className="text-xl font-black text-white font-display">
                      Preservação de Consoles: RomsPure & DLPSGame Hub
                    </h3>
                    <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                      Catálogo especializado de <strong>ROMs, ISOs e pacotes PKG</strong> para consoles clássicos e modernos.
                      O <strong>RomsPure.cc</strong> é referência mundial em dumps limpos de ROMs/ISOs para emuladores e consoles físicos, 
                      enquanto o <strong>DLPSGame.com</strong> é a principal fonte de pacotes PKG, ISOs e backports testados para a comunidade PlayStation.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2 shrink-0 w-full sm:w-auto">
                    <button
                      onClick={() => {
                        let count = 0;
                        ROMSPURE_DLPS_PRESETS.forEach(item => {
                          const exists = games.some(g => g.id === item.id || g.title.toLowerCase() === item.title.toLowerCase());
                          if (!exists) {
                            addGame(item);
                            count++;
                          }
                        });
                        setRomspureImportedCount(count);
                        setTimeout(() => setRomspureImportedCount(null), 5000);
                      }}
                      className="px-4 py-2.5 rounded-xl font-black text-xs bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-slate-950" />
                      <span>Importar Todos ({ROMSPURE_DLPS_PRESETS.length} Jogos)</span>
                    </button>

                    {romspureImportedCount !== null && (
                      <div className="p-2 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-[11px] text-emerald-300 font-bold text-center animate-fadeIn">
                        ✓ {romspureImportedCount} novos jogos importados com sucesso!
                      </div>
                    )}
                    {singleImportSuccess && (
                      <div className="p-2 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-[11px] text-emerald-300 font-bold text-center animate-fadeIn">
                        ✓ {singleImportSuccess}
                      </div>
                    )}
                  </div>
                </div>

                {/* Architecture Highlights */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <span className="font-bold text-emerald-300 flex items-center gap-1.5 mb-1">
                      <Disc className="w-3.5 h-3.5" /> 1. RomsPure.cc (ROMs & ISOs Limpas)
                    </span>
                    <p className="text-slate-400 text-[11px]">
                      Imagens ISO de PlayStation 1, PS2, PSP e Nintendo Switch prontas para gravação, flash carts (OPL, DuckStation, PCSX2, PPSSPP, Ryujinx).
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <span className="font-bold text-teal-300 flex items-center gap-1.5 mb-1">
                      <Gamepad2 className="w-3.5 h-3.5" /> 2. DLPSGame.com (PKGs & Console Scene)
                    </span>
                    <p className="text-slate-400 text-[11px]">
                      Arquivos PKG oficiais e FPKG para PS4 e PS3 com identificadores Title ID (CUSA-XXXXX, BCUS-XXXXX) e compatibilidade com firmware HEN/CFW.
                    </p>
                  </div>
                </div>
              </div>

              {/* Interactive Scraper Bar for Any RomsPure or DLPSGame URL */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    Puxar Jogo por Link do RomsPure.cc ou DLPSGame.com
                  </span>
                  <span className="text-[10px] text-slate-400 hidden sm:inline">
                    Insira qualquer URL de jogo desses sites para extrair capa, formato e cadastrar
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch gap-2">
                  <input
                    type="url"
                    value={customConsoleUrl}
                    onChange={e => setCustomConsoleUrl(e.target.value)}
                    placeholder="Ex: https://romspure.cc/roms/sony-playstation/castlevania-symphony-of-the-night/ ou https://dlpsgame.com/..."
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handlePullFromConsoleUrl();
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={isPullingConsoleUrl || !customConsoleUrl.trim()}
                    onClick={handlePullFromConsoleUrl}
                    className="px-4 py-2 rounded-xl font-bold text-xs bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0"
                  >
                    {isPullingConsoleUrl ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Puxando dados...</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        <span>Puxar Dados do Link</span>
                      </>
                    )}
                  </button>
                </div>

                {consolePullError && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                    {consolePullError}
                  </div>
                )}

                {consolePullResult && (
                  <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-500/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-fadeIn">
                    <div className="flex items-center gap-3">
                      <img
                        src={consolePullResult.coverUrl}
                        alt={consolePullResult.title}
                        referrerPolicy="no-referrer"
                        className="w-14 h-18 object-cover rounded-lg border border-slate-700 shadow shrink-0"
                        onError={e => handleImageError(e, consolePullResult)}
                      />
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-500 text-slate-950">
                            {consolePullResult.categories?.[0] || 'Console'}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-slate-800 text-slate-300">
                            {consolePullResult.downloadLinks?.[0]?.format?.toUpperCase() || 'ROM'}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {consolePullResult.downloadLinks?.[0]?.size || '1.5 GB'}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-white">{consolePullResult.title}</h4>
                        <p className="text-[11px] text-slate-400 line-clamp-1">{consolePullResult.shortDescription}</p>
                      </div>
                    </div>

                    {(() => {
                      const matchingExistingGame = games.find(g => 
                        g.id === consolePullResult.id || 
                        normalizeTitleForComparison(g.title) === normalizeTitleForComparison(consolePullResult.title)
                      );

                      if (matchingExistingGame) {
                        return (
                          <div className="flex flex-col gap-2 w-full sm:w-auto">
                            <div className="text-[11px] text-amber-300 font-bold bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg">
                              ⚡ Este jogo já existe no catálogo: <strong>{matchingExistingGame.title}</strong>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => {
                                  const updatedLinks = [...matchingExistingGame.downloadLinks];
                                  consolePullResult.downloadLinks.forEach(newLink => {
                                    if (!updatedLinks.some(l => l.url === newLink.url || (l.titleId && l.titleId === newLink.titleId))) {
                                      updatedLinks.push(newLink);
                                    }
                                  });
                                  const mergedGame: Game = {
                                    ...matchingExistingGame,
                                    downloadLinks: updatedLinks,
                                    categories: Array.from(new Set([...matchingExistingGame.categories, ...(consolePullResult.categories || [])])),
                                    tags: Array.from(new Set([...(matchingExistingGame.tags || []), ...(consolePullResult.tags || [])]))
                                  };
                                  updateGame(mergedGame);
                                  setSingleImportSuccess(`Versão ${consolePullResult.downloadLinks[0]?.platform || 'Console'} anexada ao perfil unificado de "${matchingExistingGame.title}"!`);
                                  setConsolePullResult(null);
                                  setCustomConsoleUrl('');
                                  setTimeout(() => setSingleImportSuccess(null), 5000);
                                }}
                                className="px-3.5 py-2 rounded-xl text-xs font-black bg-cyan-500 hover:bg-cyan-400 text-slate-950 flex items-center justify-center gap-1.5 shadow-md shadow-cyan-500/20 cursor-pointer"
                                title="Anexar arquivos ao jogo existente sem duplicar"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Anexar ao Perfil Canônico ({matchingExistingGame.title})</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  addGame(consolePullResult);
                                  setSingleImportSuccess(`"${consolePullResult.title}" cadastrado como título separado!`);
                                  setConsolePullResult(null);
                                  setCustomConsoleUrl('');
                                  setTimeout(() => setSingleImportSuccess(null), 4000);
                                }}
                                className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                              >
                                Criar Novo
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={() => {
                              addGame(consolePullResult);
                              setSingleImportSuccess(`"${consolePullResult.title}" cadastrado com sucesso no banco de dados!`);
                              setConsolePullResult(null);
                              setCustomConsoleUrl('');
                              setTimeout(() => setSingleImportSuccess(null), 4000);
                            }}
                            className="flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center gap-1.5 shadow-md shadow-emerald-500/20 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Cadastrar no Banco</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConsolePullResult(null)}
                            className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                          >
                            Limpar
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              {/* Filters and Search Bar */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={romspureSearch}
                      onChange={e => setRomspureSearch(e.target.value)}
                      placeholder="Filtrar por nome do jogo, franquia ou Title ID (ex: Castlevania, God of War, SLUS-00067...)"
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto text-[11px] font-bold">
                    {(['ALL', 'PS1', 'PS2', 'PS3', 'PS4', 'PSP', 'Switch', 'N64', 'GBA'] as const).map(plat => (
                      <button
                        key={plat}
                        type="button"
                        onClick={() => setRomspurePlatformFilter(plat)}
                        className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                          romspurePlatformFilter === plat
                            ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                            : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                        }`}
                      >
                        {plat === 'ALL' ? 'Todos os Consoles' : plat}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Games Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {ROMSPURE_DLPS_PRESETS
                  .filter(item => {
                    const matchesPlat = romspurePlatformFilter === 'ALL' || item.consolePlatform === romspurePlatformFilter;
                    const matchesSearch = !romspureSearch.trim() || 
                      item.title.toLowerCase().includes(romspureSearch.toLowerCase()) ||
                      item.slug.toLowerCase().includes(romspureSearch.toLowerCase()) ||
                      item.downloadLinks.some(dl => dl.titleId?.toLowerCase().includes(romspureSearch.toLowerCase()));
                    return matchesPlat && matchesSearch;
                  })
                  .map(item => {
                    const isAlreadyImported = games.some(g => g.id === item.id || g.title.toLowerCase() === item.title.toLowerCase());
                    const primaryLink = item.downloadLinks[0];

                    return (
                      <div
                        key={item.id}
                        className="p-4 rounded-2xl bg-slate-950 border border-slate-800/90 hover:border-emerald-500/40 transition-all space-y-3 shadow-md flex flex-col justify-between"
                      >
                        <div className="flex items-start gap-3.5">
                          <img
                            src={item.coverUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            onError={(e) => handleImageError(e, item)}
                            className="w-16 h-22 object-cover rounded-xl border border-slate-800 shrink-0 shadow"
                          />

                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                {item.consolePlatform}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                                {item.romFormat}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-slate-800 text-slate-300">
                                {item.sourceWebsite}
                              </span>
                              {primaryLink?.titleId && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-slate-900 text-slate-400 border border-slate-800">
                                  {primaryLink.titleId}
                                </span>
                              )}
                            </div>

                            <h4 className="font-bold text-sm text-white truncate font-display">
                              {item.title}
                            </h4>
                            <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                              {item.shortDescription}
                            </p>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-900 flex items-center justify-between gap-2 text-xs">
                          <div className="text-[10px] text-slate-400">
                            <span>Tamanho: <strong className="text-white font-mono">{primaryLink?.size || item.repackInfo.repackSize}</strong></span>
                            <span className="mx-1.5">•</span>
                            <span>{item.genres.slice(0, 2).join(', ')}</span>
                          </div>

                          <div className="flex items-center gap-2">
                            <a
                              href={item.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white transition-all"
                              title="Abrir no site oficial"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>

                            <button
                              type="button"
                              onClick={() => {
                                addGame(item);
                                setSingleImportSuccess(`"${item.title}" importado com sucesso!`);
                                setTimeout(() => setSingleImportSuccess(null), 3000);
                              }}
                              className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                                isAlreadyImported
                                  ? 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-sm shadow-emerald-500/20'
                              }`}
                            >
                              {isAlreadyImported ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                              <span>{isAlreadyImported ? 'Reimportar' : 'Importar Jogo'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>

              {/* Supabase SQL Script Box */}
              <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-white flex items-center gap-2">
                      <Database className="w-4 h-4 text-emerald-400" />
                      Script SQL para Supabase (RomsPure & DLPSGame)
                    </span>
                    <p className="text-[11px] text-slate-400">
                      Execute este script no SQL Editor do seu Supabase para persistir todos os jogos de consoles no banco na nuvem.
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(ROMSPURE_DLPS_SUPABASE_SCRIPT);
                      setCopiedRomspureScript(true);
                      setTimeout(() => setCopiedRomspureScript(false), 2000);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-all shrink-0 cursor-pointer"
                  >
                    {copiedRomspureScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedRomspureScript ? 'Copiado!' : 'Copiar Script SQL'}</span>
                  </button>
                </div>

                <pre className="p-4 rounded-xl bg-slate-900 text-emerald-300 font-mono text-[11px] overflow-x-auto max-h-56 border border-slate-800">
                  {ROMSPURE_DLPS_SUPABASE_SCRIPT}
                </pre>
              </div>
            </div>
          )}

          {/* TAB AUTOCONSOLE: CENTRAL DE AUTOMAÇÃO DE CONSOLES (5 FONTES) */}
          {activeTab === 'autoconsole' && (
            <ConsoleAutomationHubTab
              onAddGame={addGame}
              existingGames={games}
            />
          )}

          {/* TAB 2: MANAGE POSTS */}
          {activeTab === 'manage' && (
            <div className="space-y-4">
              
              <div className="flex items-center justify-between gap-4">
                <input
                  type="text"
                  value={postSearch}
                  onChange={e => setPostSearch(e.target.value)}
                  placeholder="Filtrar postagens publicadas..."
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white w-72 focus:outline-none focus:border-cyan-500"
                />

                <span className="text-xs text-slate-400">
                  Total: <strong className="text-white">{games.length}</strong> jogos cadastrados
                </span>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950/50">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-900 text-slate-400 uppercase font-mono text-[10px] border-b border-slate-800">
                    <tr>
                      <th className="p-3">Capa / Jogo</th>
                      <th className="p-3">Repacker</th>
                      <th className="p-3">Tamanho</th>
                      <th className="p-3">Downloads</th>
                      <th className="p-3">Seeds</th>
                      <th className="p-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {games
                      .filter(g => g.title.toLowerCase().includes(postSearch.toLowerCase()))
                      .map(game => (
                        <tr key={game.id} className="hover:bg-slate-900/40 transition-colors">
                          <td className="p-3 flex items-center gap-3">
                            <img 
                              src={getGameCover(game)} 
                              alt={game.title} 
                              referrerPolicy="no-referrer"
                              onError={(e) => handleImageError(e, game)}
                              className="w-8 h-11 object-cover rounded border border-slate-800" 
                            />
                            <div>
                              <p className="font-bold text-white truncate max-w-xs">{game.title}</p>
                              <p className="text-[10px] text-slate-400">{game.releaseYear} • {game.developer}</p>
                            </div>
                          </td>
                          <td className="p-3 font-semibold text-cyan-300">{game.repackInfo.repacker}</td>
                          <td className="p-3 font-mono">{game.repackInfo.repackSize}</td>
                          <td className="p-3 font-mono text-slate-300">{game.downloadsCount.toLocaleString()}</td>
                          <td className="p-3 text-emerald-400 font-bold">+{game.downloadLinks[0]?.seeders || 2000}</td>
                          <td className="p-3 text-right space-x-1">
                            <button
                              onClick={() => handleStartEditing(game)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-cyan-500 hover:text-slate-950 text-slate-300 transition-all cursor-pointer"
                              title="Editar Jogo e Notas de Instalação"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => deleteGame(game.id)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-rose-400 hover:text-white transition-all cursor-pointer"
                              title="Excluir Postagem"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              {/* Editing Game Modal overlay */}
              {editingGame && (
                <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-fadeIn">
                  <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
                    {/* Header */}
                    <div className="px-6 py-4 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <img
                          src={getGameCover(editingGame)}
                          alt={editingGame.title}
                          referrerPolicy="no-referrer"
                          onError={(e) => handleImageError(e, editingGame)}
                          className="w-10 h-14 object-cover rounded-lg border border-slate-800"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] px-2 py-0.5 rounded font-bold uppercase bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                              {editingGame.categories?.[0] || 'Jogo de Computador'}
                            </span>
                            <span className="text-[10px] text-slate-400">{editingGame.repackInfo?.repacker || 'PC'}</span>
                          </div>
                          <h4 className="text-base font-bold text-white font-display truncate max-w-md">
                            Editar: {editingGame.title}
                          </h4>
                        </div>
                      </div>

                      <button
                        onClick={() => setEditingGame(null)}
                        className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-all cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Notification Toast */}
                    {editNotification && (
                      <div className="mx-6 mt-3 p-3 rounded-xl bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 text-xs font-semibold flex items-center justify-between">
                        <span>{editNotification}</span>
                        <button
                          type="button"
                          onClick={() => setEditNotification(null)}
                          className="text-cyan-400 hover:text-white ml-2"
                        >
                          ✕
                        </button>
                      </div>
                    )}

                    {/* Modal Body */}
                    <div className="p-6 overflow-y-auto space-y-4 flex-1">
                      <div className="space-y-4 text-xs">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-slate-400 mb-1 font-semibold">Título do Jogo:</label>
                              <input
                                type="text"
                                value={editingGame.title}
                                onChange={e => setEditingGame({ ...editingGame, title: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-500"
                              />
                            </div>

                            <div>
                              <label className="block text-slate-400 mb-1 font-semibold">Tamanho Repack / Download:</label>
                              <input
                                type="text"
                                value={editingGame.repackInfo.repackSize}
                                onChange={e => setEditingGame({
                                  ...editingGame,
                                  repackInfo: { ...editingGame.repackInfo, repackSize: e.target.value }
                                })}
                                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-500"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-slate-400 mb-1 font-semibold">Repacker / Grupo:</label>
                              <input
                                type="text"
                                value={editingGame.repackInfo.repacker}
                                onChange={e => setEditingGame({
                                  ...editingGame,
                                  repackInfo: { ...editingGame.repackInfo, repacker: e.target.value }
                                })}
                                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-500"
                              />
                            </div>

                            <div>
                              <label className="block text-slate-400 mb-1 font-semibold">Ano de Lançamento:</label>
                              <input
                                type="number"
                                value={editingGame.releaseYear}
                                onChange={e => setEditingGame({
                                  ...editingGame,
                                  releaseYear: parseInt(e.target.value) || 2024
                                })}
                                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-500"
                              />
                            </div>

                            <div>
                              <label className="block text-slate-400 mb-1 font-semibold">Desenvolvedora:</label>
                              <input
                                type="text"
                                value={editingGame.developer}
                                onChange={e => setEditingGame({ ...editingGame, developer: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-500"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-slate-400 mb-1 font-semibold">Sinopse / Descrição:</label>
                            <textarea
                              rows={3}
                              value={editingGame.description}
                              onChange={e => setEditingGame({ ...editingGame, description: e.target.value })}
                              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-500 leading-relaxed"
                            />
                          </div>

                          <div>
                            <label className="block text-slate-400 mb-1 font-semibold">Link Magnet Principal (PC):</label>
                            <input
                              type="text"
                              value={editingGame.downloadLinks[0]?.url || ''}
                              onChange={e => {
                                const newLinks = [...editingGame.downloadLinks];
                                if (newLinks[0]) {
                                  newLinks[0].url = e.target.value;
                                } else {
                                  newLinks.push({
                                    id: `dl-${Date.now()}`,
                                    type: 'magnet',
                                    format: 'torrent',
                                    platform: 'PC',
                                    label: 'Download Magnet Torrent PC',
                                    url: e.target.value,
                                    size: editingGame.repackInfo?.repackSize || '45 GB'
                                  });
                                }
                                setEditingGame({ ...editingGame, downloadLinks: newLinks });
                              }}
                              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono focus:outline-none focus:border-cyan-500"
                            />
                          </div>

                          <div className="flex items-center gap-4 pt-1">
                            <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                              <input
                                type="checkbox"
                                checked={editingGame.hasPtBrAudio}
                                onChange={e => setEditingGame({ ...editingGame, hasPtBrAudio: e.target.checked })}
                                className="w-4 h-4 rounded text-cyan-500 bg-slate-950 border-slate-700"
                              />
                              <span>Dublado em Português (PT-BR)</span>
                            </label>

                            <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                              <input
                                type="checkbox"
                                checked={editingGame.hasPtBrSubs}
                                onChange={e => setEditingGame({ ...editingGame, hasPtBrSubs: e.target.checked })}
                                className="w-4 h-4 rounded text-cyan-500 bg-slate-950 border-slate-700"
                              />
                              <span>Legendas em Português (PT-BR)</span>
                            </label>
                          </div>
                            <div>
                              <label className="block text-slate-400 mb-1 font-semibold">Notas de Instalação & Dicas Específicas (opcional):</label>
                              <textarea
                                rows={3}
                                value={editingGame.installNotes || ''}
                                onChange={e => setEditingGame({ ...editingGame, installNotes: e.target.value })}
                                placeholder="Ex: Descompacte todas as partes na mesma pasta, execute como administrador e aplique a tradução PT-BR na pasta raiz..."
                                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-amber-500 leading-relaxed"
                              />
                            </div>
                          </div>
                    </div>

                    {/* Footer */}
                    <div className="px-6 py-4 bg-slate-950/80 border-t border-slate-800 flex justify-between items-center">
                      <span className="text-[11px] text-slate-400">
                        {editingGame.repackInfo?.repacker || 'PC'} • {editingGame.repackInfo?.repackSize}
                      </span>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingGame(null)}
                          className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:text-white transition-all cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveEdit}
                          disabled={Boolean(editingGame._isSummary)}
                          className="px-5 py-2 rounded-xl text-xs font-bold bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 disabled:cursor-wait text-slate-950 transition-all cursor-pointer shadow-lg shadow-cyan-500/20"
                        >
                          {editingGame._isSummary ? 'Carregando detalhes...' : 'Salvar Alterações'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

            </div>
          )}

          {/* TAB 3: MODERATE COMMENTS */}
          {activeTab === 'comments' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Comentários e Avaliações dos Usuários ({comments.length})
                </h4>
              </div>

              <div className="space-y-3">
                {comments.map(c => {
                  const game = games.find(g => g.id === c.gameId);
                  return (
                    <div key={c.id} className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white text-xs">{c.authorName}</span>
                          <span className="text-[10px] text-cyan-400 font-medium">no jogo: {game?.title || c.gameId}</span>
                          <span className="text-[10px] text-slate-500">• {c.createdAt}</span>
                        </div>
                        <p className="text-xs text-slate-300">{c.content}</p>
                      </div>

                      <button
                        onClick={() => deleteComment(c.id)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-rose-400 hover:text-white transition-all shrink-0"
                        title="Deletar Comentário"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: BACKUP & SUPABASE / DEPLOY VERCEL TUTORIAL */}
          {activeTab === 'backup' && (
            <div className="space-y-6">
              
              {/* Header Banner */}
              <div className="p-6 rounded-2xl bg-gradient-to-r from-cyan-950/60 via-slate-900 to-indigo-950/60 border border-cyan-800/40 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-cyan-500 text-slate-950">
                    Tutorial Completo do Zero
                  </span>
                  <span className="text-xs text-cyan-300 font-semibold">100% pelo Navegador • Sem Terminal</span>
                </div>
                <h3 className="text-lg font-black text-white font-display">
                  Como Publicar seu Portal no GitHub, Supabase e Vercel (Gratuito)
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">
                  Se você travou ou é iniciante, fique tranquilo! Siga as 4 etapas abaixo em ordem cronológica. Você não precisa instalar nada de tela preta e não precisa digitar comandos no terminal: faremos tudo clicando com o mouse!
                </p>
              </div>

              {/* ETAPA 0: DE ONDE TIRO OS ARQUIVOS? */}
              <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 font-black flex items-center justify-center text-sm shrink-0 border border-amber-500/30">
                    0
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Download className="w-4 h-4 text-amber-400" />
                      De onde tiro os arquivos? (Baixar o projeto do Google AI Studio)
                    </h4>
                    <p className="text-xs text-slate-400">
                      Você está construindo o projeto dentro do navegador. Para enviá-lo ao GitHub, primeiro precisamos baixar uma cópia para o seu computador.
                    </p>
                  </div>
                </div>

                <div className="bg-slate-900/90 rounded-xl p-4 border border-slate-800 space-y-3 text-xs text-slate-300">
                  <div className="p-3 bg-amber-950/30 border border-amber-800/40 rounded-xl flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <p className="font-bold text-white text-xs">Opção Imediata (1 Clique):</p>
                      <p className="text-[11px] text-slate-400">Baixe o arquivo ZIP com todo o código do site pronto para enviar ao GitHub.</p>
                    </div>
                    <a
                      href="/vortex-games.zip"
                      download="vortex-games.zip"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs bg-amber-500 hover:bg-amber-400 text-slate-950 transition-all shadow-md shadow-amber-500/20 shrink-0"
                    >
                      <Download className="w-4 h-4" />
                      <span>Baixar vortex-games.zip</span>
                    </a>
                  </div>

                  <ol className="list-decimal list-inside space-y-2 leading-relaxed">
                    <li>
                      <strong className="text-white">Baixar o código:</strong> Clique no botão amarelo acima para baixar o <code className="text-amber-400 font-bold">vortex-games.zip</code> ou use o menu do <span className="text-cyan-400 font-semibold">Google AI Studio</span> no canto superior da tela (ícone de Download / Export). O arquivo irá para a sua pasta <em>Downloads</em>.
                    </li>
                    <li>
                      <strong className="text-white">Extrair o arquivo:</strong> Vá na pasta <em>Downloads</em> do seu computador, clique com o <strong>botão direito do mouse</strong> no arquivo ZIP baixado e clique em <strong>"Extrair Tudo"</strong> (no Windows) ou dê dois cliques (no Mac).
                    </li>
                    <li>
                      <strong className="text-white">Pronto:</strong> Agora você tem uma pasta comum no seu computador contendo todos os arquivos do site (como <code className="text-cyan-300 bg-slate-950 px-1 py-0.5 rounded">src</code>, <code className="text-cyan-300 bg-slate-950 px-1 py-0.5 rounded">package.json</code>, etc.). Guarde essa pasta!
                    </li>
                  </ol>
                </div>
              </div>

              {/* ETAPA 1: GITHUB (ENVIO PELO NAVEGADOR) */}
              <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 font-black flex items-center justify-center text-sm shrink-0 border border-cyan-500/30">
                    1
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <FileCode className="w-4 h-4 text-cyan-400" />
                      Enviar os arquivos para o GitHub (100% pelo Navegador com o Mouse)
                    </h4>
                    <p className="text-xs text-slate-400">
                      O GitHub é onde seus arquivos ficarão guardados na nuvem com segurança.
                    </p>
                  </div>
                </div>

                <div className="bg-slate-900/90 rounded-xl p-4 border border-slate-800 space-y-3 text-xs text-slate-300">
                  <ol className="list-decimal list-inside space-y-2 leading-relaxed">
                    <li>
                      Acesse <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="text-cyan-400 underline font-semibold">github.com</a> e crie uma conta gratuita (ou faça login se já tiver).
                    </li>
                    <li>
                      No canto superior direito, clique no botão verde <strong>"New"</strong> (ou no símbolo <strong>+</strong> &rarr; <strong>New repository</strong>).
                    </li>
                    <li>
                      Em <strong>Repository name</strong>, digite: <code className="text-emerald-400 bg-slate-950 px-1.5 py-0.5 rounded font-mono font-bold">vortex-games</code>.
                    </li>
                    <li>
                      Deixe marcado como <strong>Public</strong>.
                    </li>
                    <li>
                      <strong className="text-amber-300">Ponto Chave:</strong> Marque a caixinha <strong className="text-white font-bold">"Add a README file"</strong>. <em>(Isso é fundamental, pois faz o GitHub abrir o botão de upload de arquivos imediatamente!)</em>
                    </li>
                    <li>
                      Role até o final da página e clique no botão verde <strong>"Create repository"</strong>.
                    </li>
                    <li>
                      Agora, dentro da página do seu repositório, clique no botão <strong>"Add file"</strong> (fica perto do botão verde 'Code') e selecione <strong>"Upload files"</strong>.
                    </li>
                    <li>
                      Abra a pasta do projeto que você descompactou no seu computador no Passo 0. Selecione todos os arquivos e pastas de dentro dela e <strong>arraste com o mouse para dentro do quadrado na página do GitHub</strong>.
                    </li>
                    <li>
                      Espere o envio terminar (você verá a listinha de arquivos carregando). Depois, clique no botão verde no rodapé: <strong>"Commit changes"</strong>.
                    </li>
                  </ol>
                  <div className="flex items-center gap-2 p-3 bg-emerald-950/40 border border-emerald-800/50 rounded-lg text-emerald-300 text-[11px]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Pronto! Todos os arquivos do projeto agora estão salvos no seu GitHub.</span>
                  </div>
                </div>
              </div>

              {/* ETAPA 2: SUPABASE (BANCO DE DADOS GRATUITO) */}
              <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 font-black flex items-center justify-center text-sm shrink-0 border border-emerald-500/30">
                    2
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Database className="w-4 h-4 text-emerald-400" />
                      Criar o Banco de Dados no Supabase & Rodar o Script SQL
                    </h4>
                    <p className="text-xs text-slate-400">
                      O Supabase armazena seus jogos, downloads, avaliações e comentários com PostgreSQL em nuvem.
                    </p>
                  </div>
                </div>

                <div className="bg-slate-900/90 rounded-xl p-4 border border-slate-800 space-y-3 text-xs text-slate-300">
                  {/* Status Banner do Supabase Conectado */}
                  <div className="p-3.5 bg-emerald-950/40 border border-emerald-500/40 rounded-xl space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                        <strong className="text-emerald-300 text-xs">Supabase Configurado & Detectado:</strong>
                      </div>
                      <button
                        onClick={handleTestSupabase}
                        disabled={supabaseTestStatus.testing}
                        className="px-3 py-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-lg text-[11px] transition-all flex items-center gap-1.5 shadow-md shadow-emerald-500/20"
                      >
                        {supabaseTestStatus.testing ? 'Testando...' : 'Testar Conexão Agora'}
                      </button>
                    </div>

                    <div className="font-mono text-[11px] text-emerald-200 bg-slate-950/80 px-2.5 py-1 rounded border border-emerald-900/50 break-all select-all">
                      {SUPABASE_URL}
                    </div>

                    {supabaseTestStatus.checked && (
                      <div className={`p-2 rounded-lg text-[11px] font-medium flex items-center gap-2 ${
                        supabaseTestStatus.success ? 'bg-emerald-900/60 text-emerald-200 border border-emerald-700/50' : 'bg-red-950/60 text-red-200 border border-red-800/50'
                      }`}>
                        {supabaseTestStatus.success ? <Check className="w-4 h-4 text-emerald-400 shrink-0" /> : <X className="w-4 h-4 text-red-400 shrink-0" />}
                        <span>{supabaseTestStatus.message} {supabaseTestStatus.count !== undefined && `(${supabaseTestStatus.count} jogos encontrados)`}</span>
                      </div>
                    )}
                  </div>

                  <ol className="list-decimal list-inside space-y-2 leading-relaxed">
                    <li>
                      Acesse <a href="https://supabase.com" target="_blank" rel="noopener noreferrer" className="text-emerald-400 underline font-semibold">supabase.com</a> e acesse o seu projeto criado.
                    </li>
                    <li>
                      No menu lateral esquerdo do Supabase, clique no ícone <strong>"SQL Editor"</strong> (o ícone com <code className="text-cyan-300">&gt;_</code>).
                    </li>
                    <li>
                      Clique no botão <strong>"New query"</strong>.
                    </li>
                    <li>
                      Copie o script SQL completo clicando no botão abaixo:
                    </li>
                  </ol>

                  {/* Botão de Copiar SQL */}
                  <div className="pt-1 pb-2">
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(SUPABASE_SCHEMA_SQL);
                        setCopiedSql(true);
                        setTimeout(() => setCopiedSql(false), 3000);
                      }}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all shadow-lg shadow-emerald-500/20"
                    >
                      {copiedSql ? (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Script SQL Copiado para a Área de Transferência!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          <span>Copiar Script SQL Completo do Supabase</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Dica de Liberação de Escrita (RLS) e Correção de Erros */}
                  <div className="p-3.5 bg-slate-950 rounded-xl border border-cyan-500/30 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-bold text-cyan-300 text-xs">Comando SQL Rápido (Corrige erro release_date e RLS Policy):</span>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Rode isto no SQL Editor do Supabase se der erro de coluna faltando ou política já existente.
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          const quickSql = `-- 1. Garante que a coluna release_date exista
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS release_date TEXT;

-- 2. Atualiza a política de leitura
DROP POLICY IF EXISTS "Jogos públicos para leitura anônima" ON public.games;
CREATE POLICY "Jogos públicos para leitura anônima" ON public.games FOR SELECT TO public USING (true);

-- 3. Atualiza a política de escrita/inserção
DROP POLICY IF EXISTS "Admin pode inserir e atualizar jogos" ON public.games;
CREATE POLICY "Admin pode inserir e atualizar jogos" ON public.games FOR ALL TO public USING (true) WITH CHECK (true);`;
                          navigator.clipboard.writeText(quickSql);
                          setCopiedRlsSql(true);
                          setTimeout(() => setCopiedRlsSql(false), 2500);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 text-[11px] font-bold transition-all flex items-center gap-1.5 shrink-0"
                      >
                        {copiedRlsSql ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedRlsSql ? 'SQL Copiado!' : 'Copiar SQL de Correção'}</span>
                      </button>
                    </div>

                    <pre className="text-[10px] font-mono text-cyan-200/90 bg-slate-900/90 p-2.5 rounded-lg border border-slate-800 overflow-x-auto whitespace-pre">
{`ALTER TABLE public.games ADD COLUMN IF NOT EXISTS release_date TEXT;
DROP POLICY IF EXISTS "Jogos públicos para leitura anônima" ON public.games;
CREATE POLICY "Jogos públicos para leitura anônima" ON public.games FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Admin pode inserir e atualizar jogos" ON public.games;
CREATE POLICY "Admin pode inserir e atualizar jogos" ON public.games FOR ALL TO public USING (true) WITH CHECK (true);`}
                    </pre>

                    {/* Botão de Enviar Catálogo Completo para o Supabase */}
                    <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <div className="text-xs font-bold text-white">Enviar Catálogo Local para o Supabase:</div>
                        <div className="text-[11px] text-slate-400">Faz upload direto de todos os {games.length} jogos para o banco em nuvem.</div>
                      </div>
                      <button
                        onClick={handleSyncAllToSupabase}
                        disabled={syncingAllToSupabase}
                        className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs transition-all shadow-md shadow-purple-600/30 flex items-center gap-2 disabled:opacity-50"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{syncingAllToSupabase ? 'Enviando Jogos...' : `Enviar Todos os ${games.length} Jogos para Supabase`}</span>
                      </button>
                    </div>

                    {syncAllSupabaseResult && (
                      <div className={`p-2.5 rounded-lg text-xs font-medium flex items-center gap-2 ${
                        syncAllSupabaseResult.success ? 'bg-emerald-950/80 text-emerald-200 border border-emerald-700/60' : 'bg-amber-950/80 text-amber-200 border border-amber-700/60'
                      }`}>
                        {syncAllSupabaseResult.success ? <Check className="w-4 h-4 text-emerald-400 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />}
                        <span>{syncAllSupabaseResult.message}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* ETAPA 3: VERCEL (PUBLICAR NA INTERNET) */}
              <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-400 font-black flex items-center justify-center text-sm shrink-0 border border-purple-500/30">
                    3
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Play className="w-4 h-4 text-purple-400" />
                      Publicar na Vercel (Seu Portal no ar com link público .vercel.app)
                    </h4>
                    <p className="text-xs text-slate-400">
                      A Vercel hospeda seu site de graça na nuvem global de alta velocidade com HTTPS.
                    </p>
                  </div>
                </div>

                <div className="bg-slate-900/90 rounded-xl p-4 border border-slate-800 space-y-3 text-xs text-slate-300">
                  <ol className="list-decimal list-inside space-y-2 leading-relaxed">
                    <li>
                      Acesse <a href="https://vercel.com" target="_blank" rel="noopener noreferrer" className="text-purple-400 underline font-semibold">vercel.com</a> e clique em <strong>"Sign Up"</strong> (ou Log in com seu GitHub).
                    </li>
                    <li>
                      No painel da Vercel, clique no botão <strong>"Add New..."</strong> &rarr; <strong>"Project"</strong>.
                    </li>
                    <li>
                      Você verá seu repositório <strong className="text-white">vortex-games</strong> listado. Clique no botão azul <strong>"Import"</strong> ao lado dele.
                    </li>
                    <li>
                      Na tela de configuração, abra a seção <strong>"Environment Variables"</strong> e adicione as 2 variáveis com as suas chaves prontas abaixo:
                    </li>
                  </ol>

                  {/* Card com os valores exatos e botões de copiar */}
                  <div className="p-3.5 bg-slate-950 rounded-xl border border-slate-800 space-y-3 font-mono text-xs">
                    {/* Variável 1 */}
                    <div className="space-y-1 bg-slate-900/60 p-2.5 rounded-lg border border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400 text-[11px]">Nome da Variável 1:</span>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText('VITE_SUPABASE_URL');
                            setCopiedVarName('name1');
                            setTimeout(() => setCopiedVarName(null), 2000);
                          }}
                          className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[10px] font-bold transition-all flex items-center gap-1"
                        >
                          {copiedVarName === 'name1' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedVarName === 'name1' ? 'Copiado!' : 'Copiar Nome'}</span>
                        </button>
                      </div>
                      <div className="text-cyan-400 font-bold select-all text-xs">VITE_SUPABASE_URL</div>

                      <div className="pt-1.5 flex items-center justify-between gap-2 border-t border-slate-800/60">
                        <span className="text-slate-400 text-[11px]">Valor:</span>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(SUPABASE_URL);
                            setCopiedVarName('val1');
                            setTimeout(() => setCopiedVarName(null), 2000);
                          }}
                          className="px-2 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 text-[10px] font-bold transition-all flex items-center gap-1"
                        >
                          {copiedVarName === 'val1' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedVarName === 'val1' ? 'Copiado!' : 'Copiar Valor'}</span>
                        </button>
                      </div>
                      <div className="text-slate-200 select-all text-[11px] break-all bg-slate-950 px-2 py-1 rounded">
                        {SUPABASE_URL}
                      </div>
                    </div>

                    {/* Variável 2 */}
                    <div className="space-y-1 bg-slate-900/60 p-2.5 rounded-lg border border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400 text-[11px]">Nome da Variável 2:</span>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText('VITE_SUPABASE_ANON_KEY');
                            setCopiedVarName('name2');
                            setTimeout(() => setCopiedVarName(null), 2000);
                          }}
                          className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[10px] font-bold transition-all flex items-center gap-1"
                        >
                          {copiedVarName === 'name2' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedVarName === 'name2' ? 'Copiado!' : 'Copiar Nome'}</span>
                        </button>
                      </div>
                      <div className="text-cyan-400 font-bold select-all text-xs">VITE_SUPABASE_ANON_KEY</div>

                      <div className="pt-1.5 flex items-center justify-between gap-2 border-t border-slate-800/60">
                        <span className="text-slate-400 text-[11px]">Valor:</span>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(SUPABASE_ANON_KEY);
                            setCopiedVarName('val2');
                            setTimeout(() => setCopiedVarName(null), 2000);
                          }}
                          className="px-2 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 text-[10px] font-bold transition-all flex items-center gap-1"
                        >
                          {copiedVarName === 'val2' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedVarName === 'val2' ? 'Copiado!' : 'Copiar Valor'}</span>
                        </button>
                      </div>
                      <div className="text-slate-200 select-all text-[10px] break-all bg-slate-950 px-2 py-1 rounded max-h-16 overflow-y-auto">
                        {SUPABASE_ANON_KEY}
                      </div>
                    </div>
                  </div>

                  <ol start={5} className="list-decimal list-inside space-y-2 leading-relaxed">
                    <li>
                      Clique no botão azul <strong>"Deploy"</strong> no rodapé da página!
                    </li>
                    <li>
                      Aguarde cerca de 1 a 2 minutos. A Vercel compilará seu site e mostrará uma tela comemorativa com o link público definitivo (ex: <code className="text-purple-300 font-bold">https://vortex-games.vercel.app</code>).
                    </li>
                    <li>
                      <strong>Pronto!</strong> Seu portal de jogos está 100% online, com banco de dados conectado e links funcionando em qualquer computador ou celular.
                    </li>
                  </ol>
                </div>
              </div>

              {/* ETAPA 4: AUTOMAÇÃO */}
              <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 font-black flex items-center justify-center text-sm shrink-0 border border-cyan-500/30">
                    4
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Clock className="w-4 h-4 text-cyan-400" />
                      Como Funciona a Automação a Cada Hora?
                    </h4>
                    <p className="text-xs text-slate-400">
                      O arquivo <code className="text-cyan-400">vercel.json</code> já está configurado no projeto com um <strong>Cron Job</strong> que roda a cada hora (<code className="text-amber-400">0 * * * *</code>) e chama a rota <code className="text-cyan-400">/api/cron-sync</code> para buscar novos jogos automaticamente, sem que você precise fazer nada!
                    </p>
                  </div>
                </div>
              </div>

              {/* SEÇÃO ORIGINAL DE BACKUP / RESTAURAÇÃO */}
              <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-3">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Database className="w-4 h-4 text-cyan-400" />
                  Backup e Exportação dos Dados Locais (JSON)
                </h4>
                <p className="text-xs text-slate-400">
                  Você pode exportar todo o catálogo de jogos, avaliações, links magnet e comentários em formato JSON para restaurar a qualquer momento.
                </p>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    onClick={() => {
                      const json = exportDatabaseJson();
                      const blob = new Blob([json], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `vortex-games-backup-${new Date().toISOString().split('T')[0]}.json`;
                      a.click();
                    }}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-all"
                  >
                    <Download className="w-4 h-4" />
                    <span>Baixar Backup Completo (JSON)</span>
                  </button>

                  <button
                    onClick={() => {
                      if (confirm('Deseja realmente restaurar o catálogo padrão de jogos?')) {
                        resetDatabaseToDefault();
                      }
                    }}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-rose-400 transition-all"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Restaurar Catálogo Padrão</span>
                  </button>
                </div>
              </div>

            </div>
          )}

        </div>

      </div>
    </div>
  );
};
