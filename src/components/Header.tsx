import React, { useState, useEffect, useRef } from 'react';
import { 
  Gamepad2, 
  Search, 
  User, 
  Layers, 
  Clock, 
  Trash2, 
  Sparkles, 
  MessageSquarePlus, 
  Flame, 
  X,
  Trophy,
  ChevronDown,
  Cpu,
  Wrench,
  Play
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { useLanguage } from '../context/LanguageContext';
import { updateBrowserUrlForHome } from '../services/urlRoutingService';

export const TOP_OPTIONS = [
  {
    key: 'top_rating' as const,
    label: 'Mais Bem Avaliados (Geral)',
    icon: '⭐',
    description: 'Maior nota e pontuação agregada da comunidade'
  },
  {
    key: 'top_critic' as const,
    label: 'Melhores Notas da Crítica (Metascore)',
    icon: '🎖️',
    description: 'Maiores notas da imprensa no Metacritic & OpenCritic'
  },
  {
    key: 'top_user' as const,
    label: 'Melhores Notas dos Usuários',
    icon: '👥',
    description: 'Melhores notas avaliadas pelos usuários do portal'
  },
  {
    key: 'top_views' as const,
    label: 'Os Mais Acessados',
    icon: '🔥',
    description: 'Recordistas em acessos e buscas'
  },
  {
    key: 'top_downloads' as const,
    label: 'Os Mais Baixados',
    icon: '📥',
    description: 'Campeões absolutos de downloads e torrents'
  }
];

const POPULAR_SEARCHES = [
  'Resident Evil 4',
  'God of War',
  'Cyberpunk 2077',
  'GTA V',
  'FitGirl Repack',
  'Dublado PT-BR'
];

export const Header: React.FC = () => {
  const { 
    filters, 
    setFilters, 
    setActiveGame,
    setIsLibraryOpen, 
    setIsUserMenuOpen,
    userProfile,
    isLoggedIn,
    setIsAuthModalOpen,
    isGameRequestOpen,
    setIsGameRequestOpen,
    openCreatorLab,
    isCreator,
    isCanIRunItOpen,
    setIsCanIRunItOpen,
    openCanIRunIt,
    isUtilitiesOpen,
    setIsUtilitiesOpen,
    openUtilities,
    setIsRetroRankingOpen,
    activeThematicListId,
    setActiveThematicListId
  } = useGame();
  const { t } = useLanguage();

  const handleGoHome = (e?: React.MouseEvent) => {
    // Preserva atalho de nova aba (Ctrl+Clique, Cmd+Clique ou Clique com botão do meio)
    if (e && (e.metaKey || e.ctrlKey || e.button === 1)) {
      return;
    }
    if (e) {
      e.preventDefault();
    }
    // Fecha quaisquer modais ou visões ativas
    setActiveGame(null);
    setIsLibraryOpen(false);
    setIsUserMenuOpen(false);
    setIsCanIRunItOpen(false);
    setIsUtilitiesOpen(false);
    setIsGameRequestOpen(false);
    setIsTopMenuOpen(false);
    setIsCatalogMenuOpen(false);
    setIsRetroPlayMenuOpen(false);
    setIsSearchFocused(false);
    setActiveThematicListId(null);
    setLocalSearch('');

    // Restaura filtros padrões para exibir o catálogo completo
    setFilters({
      search: '',
      genre: 'Todos',
      category: 'Todos',
      year: 'Todos',
      repacker: 'Todos',
      sizeRange: 'Todos',
      sortBy: 'latest',
      minRating: 0,
      onlyPtBr: false,
      formatFilter: 'all',
      yearRange: 'all',
      platform: 'all'
    });

    // Atualiza a URL do navegador para / (remove /game/ ou ?list=) e restaura metadados SEO
    updateBrowserUrlForHome();

    // Rola suavemente até o topo da página inicial
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const [localSearch, setLocalSearch] = useState(filters.search);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('vortex_recent_searches');
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return ['Resident Evil', 'God of War', 'Cyberpunk', 'Silent Hill'];
  });

  const [isTopMenuOpen, setIsTopMenuOpen] = useState(false);
  const [isCatalogMenuOpen, setIsCatalogMenuOpen] = useState(false);
  const [isRetroPlayMenuOpen, setIsRetroPlayMenuOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const topDropdownRef = useRef<HTMLDivElement>(null);
  const catalogDropdownRef = useRef<HTMLDivElement>(null);
  const retroPlayDropdownRef = useRef<HTMLDivElement>(null);

  // Sync recent searches to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('vortex_recent_searches', JSON.stringify(recentSearches));
    } catch {
      // ignore
    }
  }, [recentSearches]);

  // Close search dropdown and TOP menu on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchFocused(false);
      }
      if (topDropdownRef.current && !topDropdownRef.current.contains(e.target as Node)) {
        setIsTopMenuOpen(false);
      }
      if (catalogDropdownRef.current && !catalogDropdownRef.current.contains(e.target as Node)) {
        setIsCatalogMenuOpen(false);
      }
      if (retroPlayDropdownRef.current && !retroPlayDropdownRef.current.contains(e.target as Node)) {
        setIsRetroPlayMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectTop = (sortKey: typeof TOP_OPTIONS[number]['key']) => {
    setActiveGame(null);
    setIsLibraryOpen(false);
    setIsUserMenuOpen(false);
    setIsCanIRunItOpen(false);
    setIsUtilitiesOpen(false);
    setIsGameRequestOpen(false);
    setIsTopMenuOpen(false);
    setActiveThematicListId(null);
    setLocalSearch('');
    setFilters(prev => ({
      ...prev,
      sortBy: sortKey,
      search: '',
      category: 'Todos',
      genre: 'Todos'
    }));
    const el = document.getElementById('catalogo-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const addSearchToHistory = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches(prev => {
      const filtered = prev.filter(s => s.toLowerCase() !== clean.toLowerCase());
      return [clean, ...filtered].slice(0, 8);
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveGame(null);
    setIsLibraryOpen(false);
    setIsUserMenuOpen(false);
    setIsCanIRunItOpen(false);
    setIsUtilitiesOpen(false);
    setIsGameRequestOpen(false);
    setIsSearchFocused(false);
    if (localSearch.trim()) {
      addSearchToHistory(localSearch);
    }
    setFilters(prev => ({ ...prev, search: localSearch }));
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setLocalSearch(val);
    setActiveGame(null);
    setIsLibraryOpen(false);
    setIsUserMenuOpen(false);
    setIsCanIRunItOpen(false);
    setIsUtilitiesOpen(false);
    setIsGameRequestOpen(false);
    setFilters(prev => ({ ...prev, search: val }));
  };

  const handleSelectRecentSearch = (term: string) => {
    setLocalSearch(term);
    addSearchToHistory(term);
    setActiveGame(null);
    setIsLibraryOpen(false);
    setIsUserMenuOpen(false);
    setIsCanIRunItOpen(false);
    setIsUtilitiesOpen(false);
    setIsGameRequestOpen(false);
    setIsSearchFocused(false);
    setFilters(prev => ({ ...prev, search: term }));
  };

  const handleDeleteRecentItem = (e: React.MouseEvent, term: string) => {
    e.stopPropagation();
    setRecentSearches(prev => prev.filter(s => s !== term));
  };

  const handleClearRecentSearches = (e: React.MouseEvent) => {
    e.stopPropagation();
    setRecentSearches([]);
  };

  return (
    <header className="sticky top-0 z-40 w-full backdrop-blur-xl bg-white/95 dark:bg-slate-950/85 border-b border-slate-200 dark:border-slate-800/80 transition-colors shadow-sm">
      <div className="w-full max-w-[1720px] mx-auto px-3 sm:px-5 lg:px-6">
        <div className="flex items-center justify-between min-h-[88px] py-2 gap-3 sm:gap-4">
          
          {/* Logo & Brand */}
          <div className="flex items-center gap-3">
            <a 
              href="/"
              onClick={handleGoHome}
              className="flex items-center gap-3 cursor-pointer group"
              title="BOX161 TORRENT - Página Inicial (Torrents • Repacks • IGDB)"
            >
              <div className="relative flex items-center justify-center w-11 h-11 rounded-xl bg-gradient-to-br from-blue-500 via-blue-600 to-indigo-700 p-0.5 shadow-lg shadow-blue-500/20 group-hover:shadow-blue-500/40 transition-all duration-300">
                <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center">
                  <Gamepad2 className="w-6 h-6 text-blue-400 group-hover:scale-110 transition-transform duration-300" />
                </div>
              </div>
              <div>
                <span className="inline-flex items-center gap-1.5 text-xl sm:text-2xl font-black tracking-wider font-display leading-none">
                  <span className="text-blue-600 dark:text-blue-500">BOX161</span>
                  <span className="px-2 py-0.5 rounded-md bg-white text-black border border-slate-300 dark:border-transparent shadow-sm text-[0.86em] tracking-widest">
                    TORRENT
                  </span>
                </span>
                <span className="block text-[10px] uppercase font-bold tracking-widest text-blue-600 dark:text-blue-400/85 mt-1">
                  Torrents • Repacks • IGDB
                </span>
              </div>
            </a>
          </div>

          {/* Search bar with Recent Search History Dropdown */}
          <div ref={searchContainerRef} className="flex-1 max-w-sm lg:max-w-md xl:max-w-lg mx-2 hidden md:block relative">
            <form onSubmit={handleSearchSubmit}>
              <div className="relative">
                <input
                  type="text"
                  value={localSearch}
                  onFocus={() => setIsSearchFocused(true)}
                  onChange={handleSearchChange}
                  placeholder={t('header.searchPlaceholder', 'Buscar por título, gênero (ex: RPG, Terror) ou repacker...')}
                  className="w-full pl-11 pr-10 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-900/90 border border-slate-300 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 transition-all"
                />
                <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                {localSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setLocalSearch('');
                      setFilters(prev => ({ ...prev, search: '' }));
                    }}
                    className="absolute right-3 top-3 text-xs text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  >
                    ✕
                  </button>
                )}
              </div>
            </form>

            {/* Dropdown de Histórico de Busca Recente */}
            {isSearchFocused && (
              <div className="absolute left-0 right-0 top-full mt-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-3 z-50 animate-fadeIn">
                {recentSearches.length > 0 && (
                  <div className="mb-3">
                    <div className="flex items-center justify-between px-2 py-1 mb-1.5">
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-cyan-500" />
                        {t('header.searchHistory', 'Buscas Recentes')}
                      </span>
                      <button
                        type="button"
                        onClick={handleClearRecentSearches}
                        className="text-[10px] text-rose-500 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        {t('header.clearHistory', 'Limpar histórico')}
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {recentSearches.map(term => (
                        <div
                          key={term}
                          onClick={() => handleSelectRecentSearch(term)}
                          className="group flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-cyan-500/15 hover:text-cyan-600 dark:hover:text-cyan-400 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-all cursor-pointer border border-transparent hover:border-cyan-500/30"
                        >
                          <span>{term}</span>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteRecentItem(e, term)}
                            className="text-slate-400 hover:text-rose-500 ml-0.5 p-0.5"
                            title="Remover do histórico"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Popular searches suggestions */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block px-2 mb-1.5 flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-orange-500" />
                    {t('header.popularSearches', 'Mais Buscados')}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {POPULAR_SEARCHES.map(pop => (
                      <button
                        key={pop}
                        type="button"
                        onClick={() => handleSelectRecentSearch(pop)}
                        className="px-2.5 py-1 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-cyan-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer border border-slate-200/60 dark:border-slate-800/60"
                      >
                        {pop}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            
            {/* BOTÃO TOP (RANKING DOS MELHORES JOGOS) */}
            <div ref={topDropdownRef} className="relative">
              <button
                type="button"
                onClick={() => setIsTopMenuOpen(prev => !prev)}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer shadow-sm whitespace-nowrap shrink-0 ${
                  filters.sortBy.startsWith('top_')
                    ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 shadow-amber-500/30 ring-2 ring-amber-400 font-extrabold'
                    : 'bg-gradient-to-r from-amber-500/15 via-yellow-500/10 to-amber-500/15 hover:from-amber-500/25 hover:to-yellow-500/25 text-amber-500 dark:text-amber-400 border border-amber-500/30 hover:border-amber-500/50'
                }`}
                title="TOP Rankings: Mais Bem Avaliados, Melhores Notas da Crítica, Melhores Notas dos Usuários, Mais Acessados e Mais Baixados"
              >
                <Trophy className="w-4 h-4 fill-amber-400 text-amber-500" />
                <span className="tracking-wide">TOP</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isTopMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Dropdown com as 5 Categorias TOP solicitadas pelo usuário */}
              {isTopMenuOpen && (
                <div className="absolute right-0 sm:left-0 sm:right-auto top-full mt-2 w-72 sm:w-80 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-2.5 z-50 animate-fadeIn">
                  <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 mb-1">
                    <div className="flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-amber-500 fill-amber-400" />
                      <span className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                        TOP Rankings BOX161
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Explore os recordistas e melhores jogos do acervo:
                    </p>
                  </div>

                  <div className="space-y-1">
                    {TOP_OPTIONS.map(opt => {
                      const isActive = filters.sortBy === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => handleSelectTop(opt.key)}
                          className={`w-full flex items-start gap-2.5 p-2 rounded-xl text-left transition-all cursor-pointer ${
                            isActive
                              ? 'bg-amber-500/20 border border-amber-500/40 text-amber-600 dark:text-amber-300 font-bold'
                              : 'hover:bg-slate-100 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span className="text-lg shrink-0 w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                            {opt.icon}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-black text-slate-900 dark:text-white">
                                {opt.label}
                              </span>
                              {isActive && (
                                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500 text-slate-950">
                                  ATIVO
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">
                              {opt.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        setIsTopMenuOpen(false);
                        setIsRetroRankingOpen(true);
                      }}
                      className="w-full flex items-start gap-2.5 p-2 mt-1 border-t border-slate-100 dark:border-slate-800 rounded-xl text-left transition-all cursor-pointer hover:bg-purple-500/10"
                    >
                      <span className="text-lg shrink-0 w-7 h-7 rounded-lg bg-purple-500/15 flex items-center justify-center">
                        🕹️
                      </span>
                      <div className="flex-1 min-w-0">
                        <span className="text-xs font-black text-purple-600 dark:text-purple-400 block">
                          Ranking Retrô Online (Hall da Fama)
                        </span>
                        <p className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">
                          Recordistas e jogos retrô mais jogados no navegador
                        </p>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* BOTÃO JOGAR ONLINE (PLAYER RETRÔ NATIVO + RANKING) */}
            <div className="relative" ref={retroPlayDropdownRef}>
              <button
                type="button"
                onClick={() => {
                  setIsRetroPlayMenuOpen(prev => !prev);
                  setIsTopMenuOpen(false);
                  setIsCatalogMenuOpen(false);
                }}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer border whitespace-nowrap shrink-0 shadow-sm ${
                  filters.category === 'JogarOnline'
                    ? 'bg-purple-600 text-white border-purple-400 shadow-purple-600/30 ring-2 ring-purple-400/50'
                    : 'text-purple-600 dark:text-purple-300 bg-purple-500/15 hover:bg-purple-500/25 border-purple-500/35 hover:border-purple-400'
                }`}
                title="Player Retrô Online no Navegador (SNES, Mega Drive, N64, GBA, NES, MS-DOS) com Save State e Ranking"
              >
                <Play className={`w-3.5 h-3.5 ${filters.category === 'JogarOnline' ? 'fill-white text-white' : 'fill-purple-400 text-purple-400'}`} />
                <span>Jogar Online</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isRetroPlayMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {isRetroPlayMenuOpen && (
                <div className="absolute right-0 sm:left-0 sm:right-auto mt-2 w-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-2 z-50 animate-fadeIn">
                  <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800/80 mb-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-purple-500 block">
                      Player Retrô Online Nativo
                    </span>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Jogue direto no navegador com Save State, Pause e Ranking:
                    </p>
                  </div>

                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveGame(null);
                        setIsLibraryOpen(false);
                        setIsUserMenuOpen(false);
                        setIsCanIRunItOpen(false);
                        setIsUtilitiesOpen(false);
                        setIsGameRequestOpen(false);
                        setActiveThematicListId(null);
                        setIsRetroPlayMenuOpen(false);
                        setFilters(prev => ({
                          ...prev,
                          category: 'JogarOnline',
                          platform: 'online',
                          platformConsole: 'all',
                          search: ''
                        }));
                        document.getElementById('catalogo-section')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="w-full flex items-center gap-2.5 p-2 rounded-xl text-left hover:bg-purple-500/10 transition-all text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      <span className="w-7 h-7 rounded-lg bg-purple-500/20 text-purple-400 flex items-center justify-center text-sm shrink-0">
                        🕹️
                      </span>
                      <div className="flex-1 min-w-0">
                        <span className="font-black text-slate-900 dark:text-white block">Ver Jogos Retrô Online</span>
                        <p className="text-[10px] text-slate-400 truncate">SNES, N64, GBA, Mega Drive, NES, GB, DOS</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsRetroPlayMenuOpen(false);
                        setIsRetroRankingOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 p-2 rounded-xl text-left hover:bg-amber-500/10 transition-all text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      <span className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center text-sm shrink-0">
                        🏆
                      </span>
                      <div className="flex-1 min-w-0">
                        <span className="font-black text-slate-900 dark:text-white block">Ranking & Hall da Fama</span>
                        <p className="text-[10px] text-slate-400 truncate">Pontuações e clássicos mais jogados</p>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* BOTÃO CATÁLOGO COM MENU DROPDOWN (TODOS + PLAYSTATION, NINTENDO, RETRÔ & CLÁSSICOS) */}
            <div className="relative" ref={catalogDropdownRef}>
              <button
                type="button"
                onClick={() => {
                  setIsCatalogMenuOpen(prev => !prev);
                  setIsTopMenuOpen(false);
                  setIsRetroPlayMenuOpen(false);
                }}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer border whitespace-nowrap shrink-0 ${
                  filters.platform && filters.platform !== 'all' && filters.platform !== 'online'
                    ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-md shadow-cyan-500/25 ring-1 ring-cyan-300'
                    : 'text-slate-700 dark:text-slate-200 hover:text-cyan-600 dark:hover:text-cyan-400 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-800'
                }`}
                title="Acessar o Catálogo Completo ou filtrar por PlayStation, Nintendo e Retrô"
              >
                <Layers className={`w-4 h-4 ${filters.platform && filters.platform !== 'all' && filters.platform !== 'online' ? 'text-slate-950' : 'text-cyan-500'}`} />
                <span>{t('header.catalog', 'Catálogo')}</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isCatalogMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {isCatalogMenuOpen && (
                <div className="absolute right-0 sm:left-0 sm:right-auto mt-2 w-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-2 z-50 animate-fadeIn">
                  <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800/80 mb-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-cyan-500 block">
                      Catálogo & Plataformas
                    </span>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Escolha ver todo o acervo ou filtrar por plataforma:
                    </p>
                  </div>

                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveGame(null);
                        setIsLibraryOpen(false);
                        setIsUserMenuOpen(false);
                        setIsCanIRunItOpen(false);
                        setIsUtilitiesOpen(false);
                        setIsGameRequestOpen(false);
                        setActiveThematicListId(null);
                        setIsCatalogMenuOpen(false);
                        setFilters(prev => ({
                          ...prev,
                          search: '',
                          category: 'Todos',
                          genre: 'Todos',
                          yearRange: 'all',
                          platform: 'all',
                          platformConsole: 'all'
                        }));
                        document.getElementById('catalogo-section')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="w-full flex items-center gap-2.5 p-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-all text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      <span className="w-7 h-7 rounded-lg bg-cyan-500/15 text-cyan-400 flex items-center justify-center text-xs font-black shrink-0">
                        🌐
                      </span>
                      <div className="flex-1 min-w-0">
                        <span className="font-black text-slate-900 dark:text-white block">Todos os Jogos</span>
                        <p className="text-[10px] text-slate-400 truncate">Catálogo completo (PC, Consoles e Retrô)</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveGame(null);
                        setIsLibraryOpen(false);
                        setIsUserMenuOpen(false);
                        setIsCanIRunItOpen(false);
                        setIsUtilitiesOpen(false);
                        setIsGameRequestOpen(false);
                        setActiveThematicListId(null);
                        setIsCatalogMenuOpen(false);
                        setFilters(prev => ({ ...prev, category: 'Todos', platform: 'playstation', platformConsole: 'all', search: '' }));
                        document.getElementById('catalogo-section')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="w-full flex items-center gap-2.5 p-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-all text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      <span className="w-7 h-7 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center text-xs font-black shrink-0">
                        PS
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="font-black text-slate-900 dark:text-white">PlayStation</span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-400 font-mono">PS4/PS3/PS2/PS1</span>
                        </div>
                        <p className="text-[10px] text-slate-400 truncate">Pacotes PKG diretos & ISOs limpas</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveGame(null);
                        setIsLibraryOpen(false);
                        setIsUserMenuOpen(false);
                        setIsCanIRunItOpen(false);
                        setIsUtilitiesOpen(false);
                        setIsGameRequestOpen(false);
                        setActiveThematicListId(null);
                        setIsCatalogMenuOpen(false);
                        setFilters(prev => ({ ...prev, category: 'Todos', platform: 'nintendo', platformConsole: 'all', search: '' }));
                        document.getElementById('catalogo-section')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="w-full flex items-center gap-2.5 p-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-all text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      <span className="w-7 h-7 rounded-lg bg-red-500/15 text-red-400 flex items-center justify-center text-xs font-black shrink-0">
                        N
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="font-black text-slate-900 dark:text-white">Nintendo</span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-red-500/20 text-red-400 font-mono">Switch/N64/SNES</span>
                        </div>
                        <p className="text-[10px] text-slate-400 truncate">Arquivos NSP, XCI e ROMs para jogar</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveGame(null);
                        setIsLibraryOpen(false);
                        setIsUserMenuOpen(false);
                        setIsCanIRunItOpen(false);
                        setIsUtilitiesOpen(false);
                        setIsGameRequestOpen(false);
                        setActiveThematicListId(null);
                        setIsCatalogMenuOpen(false);
                        setFilters(prev => ({ ...prev, category: 'Todos', platform: 'retro', platformConsole: 'all', search: '' }));
                        document.getElementById('catalogo-section')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="w-full flex items-center gap-2.5 p-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-all text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      <span className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center text-xs font-black shrink-0">
                        👾
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="font-black text-slate-900 dark:text-white">Retrô & Clássicos</span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-400 font-mono">Mega/DOS/DC</span>
                        </div>
                        <p className="text-[10px] text-slate-400 truncate">Mega Drive, Master System, Dreamcast & DOS</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveGame(null);
                        setIsLibraryOpen(false);
                        setIsUserMenuOpen(false);
                        setIsCanIRunItOpen(false);
                        setIsUtilitiesOpen(false);
                        setIsGameRequestOpen(false);
                        setActiveThematicListId(null);
                        setIsCatalogMenuOpen(false);
                        setFilters(prev => ({ ...prev, category: 'Todos', search: '' }));
                        window.dispatchEvent(new CustomEvent('vortex:open-release-calendar'));
                        setTimeout(() => {
                          document.getElementById('calendario-lancamentos')?.scrollIntoView({ behavior: 'smooth' });
                        }, 60);
                      }}
                      className="w-full flex items-center gap-2.5 p-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-all text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer border-t border-slate-100 dark:border-slate-800 pt-2.5 mt-1"
                    >
                      <span className="w-7 h-7 rounded-lg bg-cyan-500/15 text-cyan-400 flex items-center justify-center text-xs font-black shrink-0">
                        📅
                      </span>
                      <div className="flex-1 min-w-0">
                        <span className="font-black text-slate-900 dark:text-white block">Calendário de Lançamentos</span>
                        <p className="text-[10px] text-slate-400 truncate">Próximos jogos de PC e Consoles (automático)</p>
                      </div>
                    </button>

                    {isCreator && (
                      <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => {
                            setIsCatalogMenuOpen(false);
                            openCreatorLab();
                          }}
                          className="w-full flex items-center gap-2 p-2 rounded-xl text-left bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 text-xs font-bold transition-all cursor-pointer border border-purple-500/30"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                          <div className="flex-1 min-w-0">
                            <span className="font-black text-purple-300">Laboratório & Testes PKG</span>
                            <p className="text-[10px] text-purple-400/80 truncate">Ambiente de publicação do Criador</p>
                          </div>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* BOTÃO MEU PC RODA? (CAN YOU RUN IT) */}
            <button
              onClick={() => openCanIRunIt()}
              className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer shadow-sm border whitespace-nowrap shrink-0 ${
                isCanIRunItOpen
                  ? 'bg-cyan-500 text-slate-950 border-cyan-400 ring-2 ring-cyan-400/40'
                  : 'text-cyan-600 dark:text-cyan-400 hover:text-cyan-700 dark:hover:text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 border-cyan-500/30 hover:border-cyan-500/50'
              }`}
              title="Testar se o seu computador roda qualquer jogo da biblioteca em 1 clique"
            >
              <Cpu className={`w-4 h-4 stroke-[2.5] ${isCanIRunItOpen ? 'text-slate-950' : 'text-cyan-400'}`} />
              <span className="hidden md:inline">Meu PC Roda?</span>
              <span className="md:hidden">PC Roda?</span>
            </button>

            {/* BOTÃO UTILITÁRIOS ESSENCIAIS */}
            <button
              onClick={openUtilities}
              className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer shadow-sm border whitespace-nowrap shrink-0 ${
                isUtilitiesOpen
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400 ring-2 ring-emerald-400/40'
                  : 'text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30 hover:border-emerald-500/50'
              }`}
              title="Baixar Utilitários Essenciais: Visual C++, DirectX, qBittorrent e Drivers"
            >
              <Wrench className={`w-4 h-4 stroke-[2.5] ${isUtilitiesOpen ? 'text-slate-950' : 'text-emerald-400'}`} />
              <span className="hidden lg:inline">Utilitários</span>
            </button>

            {/* SEÇÃO PEDIR UM JOGO */}
            <button
              onClick={() => setIsGameRequestOpen(true)}
              className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer border whitespace-nowrap shrink-0 ${
                isGameRequestOpen
                  ? 'bg-indigo-500 text-white border-indigo-400 ring-2 ring-indigo-400/40 shadow-sm'
                  : 'text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-white bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 border-indigo-200 dark:border-indigo-800/50'
              }`}
              title="Pedir um jogo que ainda não está no site"
            >
              <MessageSquarePlus className={`w-4 h-4 ${isGameRequestOpen ? 'text-white' : 'text-indigo-500'}`} />
              <span className="hidden sm:inline">{t('header.requestGame', 'Pedir Jogo')}</span>
            </button>

            {/* Dados do Cadastrado OU Botão Entrar/Cadastrar */}
            {isLoggedIn ? (
              <button
                onClick={() => {
                  setActiveGame(null);
                  setIsLibraryOpen(false);
                  setIsUserMenuOpen(true);
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-800/80 text-slate-900 dark:text-slate-100 transition-all group cursor-pointer shadow-sm whitespace-nowrap shrink-0"
                title="Menu do Usuário: Perfil, Minha Biblioteca e Configurações"
              >
                <div className="relative">
                  <img 
                    src={userProfile.avatar} 
                    alt={userProfile.name} 
                    className="w-7 h-7 rounded-lg bg-cyan-950 border border-cyan-400 object-cover group-hover:scale-105 transition-transform" 
                  />
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-emerald-400 rounded-full border border-white dark:border-slate-950" />
                </div>
                <div className="flex flex-col text-left hidden sm:flex">
                  <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white group-hover:text-cyan-400 transition-colors leading-tight">
                    {userProfile.name.split(' ')[0]}
                  </span>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold leading-tight flex items-center gap-0.5">
                    <span>✓</span> VIP
                  </span>
                </div>
              </button>
            ) : (
              <button
                onClick={() => setIsAuthModalOpen(true)}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-black text-xs sm:text-sm shadow-md shadow-cyan-500/20 transition-all cursor-pointer transform hover:scale-[1.02] whitespace-nowrap shrink-0"
                title="Cadastre-se ou Entre para liberar downloads em alta velocidade"
              >
                <User className="w-4 h-4 stroke-[2.5]" />
                <span>{t('header.signIn', 'Entrar / Cadastrar')}</span>
              </button>
            )}

            {/* Botão de Acesso ao Laboratório do Criador (Exclusivo manof1@gmail.com / Criador) */}
            {isCreator && (
              <button
                type="button"
                onClick={() => openCreatorLab('catalog')}
                className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-purple-300 hover:text-white bg-purple-500/15 hover:bg-purple-600/30 border border-purple-500/40 hover:border-purple-400 transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
                title="Ambiente de Testes PKG & Consoles (Criador)"
              >
                <Gamepad2 className="w-4 h-4 text-purple-400" />
                <span>Criador</span>
              </button>
            )}
          </div>

        </div>

        {/* Mobile Search with Recent history */}
        <div className="pb-3 md:hidden">
          <form onSubmit={handleSearchSubmit}>
            <div className="relative">
              <input
                type="text"
                value={localSearch}
                onChange={handleSearchChange}
                placeholder={t('header.searchPlaceholder', 'Buscar jogos, gêneros ou repacker...')}
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-500"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
            </div>
          </form>
        </div>

      </div>
    </header>
  );
};
