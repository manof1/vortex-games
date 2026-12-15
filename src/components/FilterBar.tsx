import React, { useState, useRef, useEffect } from 'react';
import { SlidersHorizontal, ArrowUpDown, X, Globe, Layers, EyeOff, Eye, ChevronDown, Check } from 'lucide-react';
import { useGame } from '../context/GameContext';
import { useLanguage } from '../context/LanguageContext';

export const FilterBar: React.FC = () => {
  const { filters, setFilters, isAdultVerified, adultGateReason, adultBlurEnabled, setAdultBlurEnabled, openAuthModal } = useGame();
  const { t, language, setLanguage, supportedLanguages } = useLanguage();
  const [openBrandMenu, setOpenBrandMenu] = useState<'playstation' | 'nintendo' | 'retro' | 'online' | null>(null);
  const platformRowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openBrandMenu) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (platformRowRef.current?.contains(target)) return;
      setOpenBrandMenu(null);
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenBrandMenu(null);
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [openBrandMenu]);

  const CATEGORIES = [
    { id: 'Todos', label: t('filter.allGames', 'Todos os Jogos') },
    { id: 'JogarOnline', label: '🕹️ Jogar Online (No Navegador)' },
    { id: 'PortsNativos', label: '🕹️ Ports PC (Sem Emulador)' },
    { id: 'FitGirl', label: `🌸 ${t('filter.fitgirl', 'FitGirl Repacks')}` },
    { id: 'DODI', label: `⚡ ${t('filter.dodi', 'DODI Repacks')}` },
    { id: 'BrotherGame', label: '🎮 Brother Game (Ports & PT-BR)' },
    { id: '4FNet', label: '🌐 4FNet (Links Diretos)' },
    { id: 'IggGames', label: '🕹️ IGG-Games (MegaUp Direto)' },
    { id: 'RepackIgruha', label: '🧲 Repack-Igruha (Torrents)' },
    { id: 'IgruhaPortable', label: '🎒 Portable (Sem Instalar)' },
    { id: 'IgruhaGOG', label: '💿 GOG DRM-Free (Torrents)' },
    { id: 'RepackLab', label: '🧪 RepackLab (Pré-Instalados / +18)' },
    { id: 'NoPayStation', label: '🎮 NoPayStation (PS1/PS3/PSP/Vita PKG)' },
    { id: 'hShop', label: '📱 hShop (Nintendo 3DS .CIA)' },
    { id: 'InternetArchive', label: '🏛️ Internet Archive (ISO/CHD/RVZ)' },
    { id: 'CDRomance', label: '🌐 CDRomance (Traduções & Hacks)' },
    { id: 'RomsLab', label: '🕹️ RomsLab (Switch NSP/XCI)' },
    { id: 'Adulto18', label: '🔞 Conteúdo Adulto (+18)' },
    { id: 'DosGames', label: '👾 MS-DOS (dos.games)' },
    { id: 'Lançamentos', label: `🔥 ${t('filter.launches', 'Lançamentos')}` },
    { id: 'Mais Populares', label: `⭐ ${t('filter.popular', 'Mais Populares')}` },
    { id: 'AAA', label: `💎 ${t('filter.aaa', 'Superproduções (AAA)')}` },
    { id: 'Repacks Leves', label: `⚡ ${t('filter.lightweight', 'Repacks Leves')}` }
  ];

  const handleCategoryClick = (catId: string) => {
    setFilters(prev => ({
      ...prev,
      category: catId,
      platform:
        catId === 'JogarOnline'
          ? 'online'
          : prev.platform === 'online'
          ? 'all'
          : prev.platform,
      platformConsole:
        catId === 'JogarOnline' || prev.platform === 'online'
          ? 'all'
          : prev.platformConsole
    }));
  };

  const handleSortChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setFilters(prev => ({ ...prev, sortBy: e.target.value as any }));
  };

  const handleRepackerChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setFilters(prev => ({ ...prev, repacker: e.target.value }));
  };

  const hasActiveFilters = 
    filters.genre !== 'Todos' || 
    filters.category !== 'Todos' || 
    filters.repacker !== 'Todos' || 
    filters.search !== '' ||
    filters.onlyPtBr ||
    Boolean(filters.hideAdult) ||
    (filters.platform && filters.platform !== 'all') ||
    (filters.platformConsole && filters.platformConsole !== 'all') ||
    (filters.formatFilter && filters.formatFilter !== 'all');

  const clearFilters = () => {
    setOpenBrandMenu(null);
    setFilters(prev => ({
      ...prev,
      genre: 'Todos',
      category: 'Todos',
      repacker: 'Todos',
      search: '',
      yearRange: 'all',
      platform: 'all',
      platformConsole: 'all',
      onlyPtBr: false,
      hideAdult: false,
      sortBy: 'latest'
    }));
  };

  const BRAND_CONSOLES: Record<'playstation' | 'nintendo' | 'retro' | 'online', Array<{ id: string; label: string }>> = {
    playstation: [
      { id: 'all', label: 'Todos' },
      { id: 'ps1', label: 'PlayStation' },
      { id: 'ps2', label: 'PlayStation 2' },
      { id: 'ps3', label: 'PlayStation 3' },
      { id: 'ps4', label: 'PlayStation 4' },
      { id: 'psp', label: 'PSP' },
      { id: 'psvita', label: 'PS Vita' },
    ],
    nintendo: [
      { id: 'all', label: 'Todos' },
      { id: 'nes', label: 'NES (Nintendinho)' },
      { id: 'snes', label: 'SNES' },
      { id: 'n64', label: 'N64' },
      { id: 'gamecube', label: 'GameCube' },
      { id: 'wii', label: 'Wii' },
      { id: 'gb', label: 'Game Boy / GBC' },
      { id: 'gba', label: 'GBA' },
      { id: 'nds', label: 'Nintendo DS' },
      { id: '3ds', label: '3DS' },
      { id: 'switch', label: 'Switch' },
    ],
    retro: [
      { id: 'all', label: 'Todos' },
      { id: 'megadrive', label: 'Sega Mega Drive' },
      { id: 'mastersystem', label: 'Master System / Game Gear' },
      { id: 'dreamcast', label: 'Sega Dreamcast' },
      { id: 'pce', label: 'PC Engine' },
      { id: 'msdos', label: 'MS-DOS (Online)' },
      { id: 'emulador', label: 'Outros Clássicos / Emulador' },
    ],
    online: [
      { id: 'all', label: 'Todos Online' },
      { id: 'snes', label: 'Super Nintendo (SNES)' },
      { id: 'megadrive', label: 'Sega Mega Drive' },
      { id: 'gba', label: 'GBA (Game Boy Advance)' },
      { id: 'n64', label: 'Nintendo 64 (N64)' },
      { id: 'nes', label: 'NES (Nintendinho)' },
      { id: 'gb', label: 'Game Boy / GBC' },
      { id: 'mastersystem', label: 'Master System / Game Gear' },
      { id: 'pce', label: 'PC Engine' },
      { id: 'nds', label: 'Nintendo DS (NDS)' },
      { id: 'ps1', label: 'PlayStation 1 (PS1)' },
      { id: 'msdos', label: 'MS-DOS (PC Clássico)' },
    ],
  };

  const PLATFORMS = [
    { id: 'all' as const, label: 'Todas as Plataformas', icon: '🌐', hasMenu: false },
    { id: 'pc' as const, label: 'PC Windows (Torrents)', icon: '🖥️', hasMenu: false },
    { id: 'playstation' as const, label: 'PlayStation', icon: '🎮', hasMenu: true },
    { id: 'nintendo' as const, label: 'Nintendo', icon: '🍄', hasMenu: true },
    { id: 'retro' as const, label: 'Retrô & Clássicos', icon: '👾', hasMenu: true },
    { id: 'online' as const, label: 'Jogar Online', icon: '🕹️', hasMenu: true },
  ];

  const getActiveConsoleSuffix = (brandId: 'playstation' | 'nintendo' | 'retro' | 'online') => {
    const effectivePlatform = filters.platform === 'online' || filters.category === 'JogarOnline' ? 'online' : (filters.platform || 'all');
    if (effectivePlatform !== brandId) return '';
    const subId = filters.platformConsole || 'all';
    if (subId === 'all') return '';
    const match = BRAND_CONSOLES[brandId].find(c => c.id === subId);
    return match ? ` • ${match.label}` : '';
  };

  return (
    <div className="w-full space-y-3 mb-6 bg-white dark:bg-slate-900/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-800/80 shadow-sm transition-colors">
      
      {/* 1. SELETOR DE PLATAFORMAS (PC VS CONSOLES COM DROPDOWN FLUTUANTE) */}
      <div
        ref={platformRowRef}
        className="flex flex-wrap items-center gap-1.5 py-1 pb-2.5 border-b border-slate-200 dark:border-slate-800/80"
      >
        <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 mr-1 shrink-0">
          Plataforma:
        </span>
        {PLATFORMS.map(p => {
          const isSelected =
            p.id === 'online'
              ? (filters.platform === 'online' || filters.category === 'JogarOnline')
              : (filters.platform || 'all') === p.id && filters.category !== 'JogarOnline';
          const isMenuOpen = p.hasMenu && openBrandMenu === p.id;
          const suffix = p.hasMenu ? getActiveConsoleSuffix(p.id as 'playstation' | 'nintendo' | 'retro' | 'online') : '';

          if (!p.hasMenu) {
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setOpenBrandMenu(null);
                  setFilters(prev => ({
                    ...prev,
                    platform: p.id,
                    platformConsole: 'all',
                    category: prev.category === 'JogarOnline' ? 'Todos' : prev.category
                  }));
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all duration-200 cursor-pointer flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-purple-600 text-white shadow-md shadow-purple-600/25 ring-1 ring-purple-400'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <span>{p.icon}</span>
                <span>{p.label}</span>
              </button>
            );
          }

          const brandId = p.id as 'playstation' | 'nintendo' | 'retro' | 'online';
          return (
            <div key={p.id} className="relative">
              <button
                type="button"
                aria-expanded={isMenuOpen}
                aria-haspopup="listbox"
                onClick={() => {
                  setOpenBrandMenu(prev => (prev === brandId ? null : brandId));
                  if (brandId === 'online') {
                    if (filters.platform !== 'online' || filters.category !== 'JogarOnline') {
                      setFilters(prev => ({
                        ...prev,
                        platform: 'online',
                        platformConsole: 'all',
                        category: 'JogarOnline'
                      }));
                    }
                  } else if ((filters.platform || 'all') !== brandId || filters.category === 'JogarOnline') {
                    setFilters(prev => ({
                      ...prev,
                      platform: brandId,
                      platformConsole: 'all',
                      category: prev.category === 'JogarOnline' ? 'Todos' : prev.category
                    }));
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all duration-200 cursor-pointer flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-purple-600 text-white shadow-md shadow-purple-600/25 ring-1 ring-purple-400'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <span>{p.icon}</span>
                <span>{p.label}{suffix}</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {isMenuOpen && (
                <div
                  role="listbox"
                  className="absolute left-0 top-full mt-1.5 z-50 w-60 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/90 shadow-xl shadow-slate-950/20 dark:shadow-black/60 py-1.5 overflow-hidden animate-fadeIn"
                >
                  <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-purple-600 dark:text-purple-400">
                      {brandId === 'playstation'
                        ? 'Consoles PlayStation'
                        : brandId === 'nintendo'
                        ? 'Consoles Nintendo'
                        : brandId === 'online'
                        ? 'Consoles Jogáveis Online'
                        : 'Sistemas Retrô'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpenBrandMenu(null)}
                      className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                      title="Fechar lista"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto py-1">
                    {BRAND_CONSOLES[brandId].map(item => {
                      const activePlat =
                        filters.platform === 'online' || filters.category === 'JogarOnline'
                          ? 'online'
                          : (filters.platform || 'all');
                      const isActiveConsole =
                        activePlat === brandId &&
                        (filters.platformConsole || 'all') === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="option"
                          aria-selected={isActiveConsole}
                          onClick={() => {
                            setFilters(prev => ({
                              ...prev,
                              platform: brandId,
                              platformConsole: item.id,
                              category:
                                brandId === 'online'
                                  ? 'JogarOnline'
                                  : prev.category === 'JogarOnline'
                                  ? 'Todos'
                                  : prev.category
                            }));
                            setOpenBrandMenu(null);
                          }}
                          className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isActiveConsole
                              ? 'bg-purple-600 text-white'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-purple-50 dark:hover:bg-slate-800/90'
                          }`}
                        >
                          <span>{item.label}</span>
                          {isActiveConsole && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Adult Content & Clear Quick Filters */}
        <div className="flex items-center gap-1.5 ml-auto shrink-0 flex-wrap">

          {(() => {
            const isAdultShowing = isAdultVerified && !filters.hideAdult && !adultBlurEnabled;
            const handleAdultToggle = () => {
              if (!isAdultVerified) {
                setFilters(prev => ({ ...prev, hideAdult: true }));
                setAdultBlurEnabled(true);
                if (adultGateReason === 'not_logged_in') {
                  openAuthModal('register', '🔞 Conteúdo +18: cadastre-se ou faça login informando sua data de nascimento (maior de 18 anos) para liberar.');
                } else if (adultGateReason === 'missing_birthdate') {
                  openAuthModal('login', '🔞 Informe sua data de nascimento no perfil para confirmar que é maior de 18 anos.');
                } else {
                  openAuthModal('login', '🔞 Conteúdo +18 bloqueado: permitido apenas para usuários verificados maiores de 18 anos.');
                }
                return;
              }
              if (isAdultShowing) {
                setFilters(prev => ({ ...prev, hideAdult: true }));
                setAdultBlurEnabled(true);
              } else {
                setFilters(prev => ({ ...prev, hideAdult: false }));
                setAdultBlurEnabled(false);
              }
            };

            return (
              <button
                type="button"
                onClick={handleAdultToggle}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 border whitespace-nowrap shadow-sm ${
                  isAdultShowing
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400'
                    : 'bg-rose-600 hover:bg-rose-500 text-white border-rose-400'
                }`}
                title={
                  isAdultShowing
                    ? 'Conteúdo +18 liberado para maior de 18 anos. Clique para bloquear e ocultar'
                    : isAdultVerified
                    ? 'Conteúdo +18 bloqueado/oculto. Clique para exibir (18+)'
                    : 'Conteúdo +18 bloqueado. Clique para verificar maioridade (18+)'
                }
              >
                {isAdultShowing ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                <span>{isAdultShowing ? '+18 Desbloqueado' : 'Ocultar +18'}</span>
              </button>
            );
          })()}

          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="flex items-center gap-1 text-xs text-rose-500 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-300 transition-colors py-1 px-1 font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>{t('filter.clearFilters', 'Limpar')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Dropdown controls for categories, sorting, filters & language (single row on desktop) */}
      <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 pt-0.5 text-xs overflow-x-auto scrollbar-none">

        {/* Seletor de Categoria (Todos os Jogos, Ports PC, FitGirl, DODI, MS-DOS, etc.) */}
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border whitespace-nowrap shrink-0 transition-all ${
            filters.category !== 'Todos'
              ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-md shadow-cyan-500/20 font-bold'
              : 'bg-cyan-500/10 dark:bg-cyan-500/15 text-cyan-800 dark:text-cyan-200 border-cyan-400/50 dark:border-cyan-500/40'
          }`}
        >
          <Layers className={`w-3.5 h-3.5 shrink-0 ${filters.category !== 'Todos' ? 'text-slate-950' : 'text-cyan-600 dark:text-cyan-400'}`} />
          <select
            value={filters.category}
            onChange={e => handleCategoryClick(e.target.value)}
            aria-label="Selecionar categoria de jogos"
            className={`bg-transparent font-bold focus:outline-none cursor-pointer max-w-[165px] ${
              filters.category !== 'Todos'
                ? 'text-slate-950'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {CATEGORIES.map(cat => (
              <option
                key={cat.id}
                value={cat.id}
                className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold"
              >
                {cat.label}
              </option>
            ))}
          </select>
        </div>

        {/* Format selector (Torrent vs PKG) */}
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-950/60 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-800 whitespace-nowrap shrink-0">
          <span className="text-slate-500 dark:text-slate-400 font-medium">{t('filter.format', 'Formato:')}</span>
          <select
            value={filters.formatFilter || 'all'}
            onChange={e => setFilters(prev => ({ ...prev, formatFilter: e.target.value as any }))}
            className="bg-transparent text-slate-800 dark:text-slate-200 font-semibold focus:outline-none cursor-pointer max-w-[145px]"
          >
            <option value="all" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">{t('filter.allFormats', 'Todos os Formatos')}</option>
            <option value="torrent" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">💻 {t('filter.torrentPc', 'Torrent PC (.torrent / magnet)')}</option>
            <option value="pkg" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">🎮 {t('filter.pkgConsole', 'Arquivo PKG (PlayStation)')}</option>
            <option value="iso_rom" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">🕹️ Arquivos ISO / ROM</option>
            <option value="dos" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">👾 MS-DOS Online / .ZIP</option>
          </select>
        </div>

        {/* Seletor de Idioma para o Sistema */}
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-950/60 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-800 whitespace-nowrap shrink-0">
          <Globe className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-400 shrink-0" />
          <span className="text-slate-500 dark:text-slate-400 font-medium">
            {t('header.language', 'Idioma')}:
          </span>
          <select
            value={language}
            onChange={e => setLanguage(e.target.value as any)}
            className="bg-transparent text-slate-800 dark:text-slate-200 font-semibold focus:outline-none cursor-pointer max-w-[135px]"
          >
            {supportedLanguages.map(opt => (
              <option 
                key={opt.code} 
                value={opt.code} 
                className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              >
                {opt.flag} {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Repacker selector */}
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-950/60 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-800 whitespace-nowrap shrink-0">
          <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-400 shrink-0" />
          <span className="text-slate-500 dark:text-slate-400 font-medium">{t('filter.sourceGroup', 'Origem / Grupo:')}</span>
          <select
            value={filters.repacker}
            onChange={handleRepackerChange}
            className="bg-transparent text-slate-800 dark:text-slate-200 font-semibold focus:outline-none cursor-pointer max-w-[135px]"
          >
            <option value="Todos" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">{t('filter.allGroups', 'Todos os Grupos')}</option>
            <option value="FitGirl Repack" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">FitGirl Repack</option>
            <option value="Tapochek" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Tapochek.net Tracker</option>
            <option value="DODI Repack" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">DODI Repack</option>
            <option value="Brother Game" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Brother Game</option>
            <option value="4FNet" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">4FNet (Links Diretos)</option>
            <option value="IGG-Games" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">IGG-Games (MegaUp.net)</option>
            <option value="Repack-Igruha" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Repack-Igruha (Torrents)</option>
            <option value="RepackLab" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">RepackLab (Pré-Instalados)</option>
            <option value="NoPayStation" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">NoPayStation (PSN PKG)</option>
            <option value="hShop" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">hShop (Nintendo 3DS)</option>
            <option value="Internet Archive" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Internet Archive (Redump/ISO)</option>
            <option value="CDRomance" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">CDRomance (Traduções/Hacks)</option>
            <option value="RomsLab" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">RomsLab (Switch NSP/XCI)</option>
            <option value="dos.games" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">dos.games (MS-DOS Online)</option>
            <option value="ElAmigos" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">ElAmigos</option>
          </select>
        </div>

        {/* Sort order */}
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-950/60 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-800 whitespace-nowrap shrink-0 xl:ml-auto">
          <ArrowUpDown className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-400 shrink-0" />
          <span className="text-slate-500 dark:text-slate-400 font-medium">{t('filter.sortBy', 'Ordenar por:')}</span>
          <select
            value={filters.sortBy}
            onChange={handleSortChange}
            className="bg-transparent text-slate-800 dark:text-slate-200 font-semibold focus:outline-none cursor-pointer max-w-[145px]"
          >
            <option value="latest" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">{t('filter.sortLatest', 'Mais Recentes')}</option>
            <option value="popular" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">{t('filter.sortPopular', 'Mais Vistos')}</option>
            <option value="top_rating" className="bg-white dark:bg-slate-900 text-amber-500 dark:text-amber-400 font-bold">⭐ TOP: Mais Bem Avaliados (Geral)</option>
            <option value="top_critic" className="bg-white dark:bg-slate-900 text-amber-500 dark:text-amber-400 font-bold">🎖️ TOP: Melhores Notas da Crítica</option>
            <option value="top_user" className="bg-white dark:bg-slate-900 text-amber-500 dark:text-amber-400 font-bold">👥 TOP: Melhores Notas dos Usuários</option>
            <option value="top_views" className="bg-white dark:bg-slate-900 text-amber-500 dark:text-amber-400 font-bold">🔥 TOP: Os Mais Acessados</option>
            <option value="top_downloads" className="bg-white dark:bg-slate-900 text-amber-500 dark:text-amber-400 font-bold">📥 TOP: Os Mais Baixados</option>
            <option value="rating" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">{t('filter.sortRating', 'Melhor Avaliados (Notas)')}</option>
            <option value="downloads" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">{t('filter.sortDownloads', 'Mais Baixados')}</option>
            <option value="sizeAsc" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">{t('filter.sortSizeAsc', 'Menor Tamanho (Leves)')}</option>
            <option value="sizeDesc" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">{t('filter.sortSizeDesc', 'Maior Tamanho')}</option>
          </select>
        </div>

      </div>

    </div>
  );
};
