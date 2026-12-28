import React, { useMemo, useEffect, useState } from 'react';
import { GameProvider, useGame } from './context/GameContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { Header } from './components/Header';
import { HeroBanner } from './components/HeroBanner';
import { FilterBar } from './components/FilterBar';
import { GameCard } from './components/GameCard';
import { GameDetailModal } from './components/GameDetailModal';
import { UserLibraryView } from './components/UserLibraryView';
import { UserMenuModal } from './components/UserMenuModal';
import { AuthModal } from './components/AuthModal';
import { GameRequestModal } from './components/GameRequestModal';
import { PkgTestLabModal } from './components/PkgTestLabModal';
import { CreatorAuthModal } from './components/CreatorAuthModal';
import { SidebarBanners } from './components/SidebarBanners';
import { Pagination } from './components/Pagination';
import { Footer } from './components/Footer';
import { CanIRunItModal } from './components/CanIRunItModal';
import { GamerUtilitiesModal } from './components/GamerUtilitiesModal';
import { ThematicListsBar } from './components/ThematicListsBar';
import { RetroRankingModal } from './components/RetroRankingModal';
import { ReleaseCalendarSection } from './components/ReleaseCalendarSection';
import { THEMATIC_LISTS, findThematicListBySlug } from './data/thematicLists';
import { SearchX, Sparkles, Flame, Trophy, X, Star, Medal, Users, Eye, Download } from 'lucide-react';
import { TOP_OPTIONS } from './components/Header';
import { getCriticScores, getOverallRatingScore } from './utils/ratingUtils';
import { isAdultGame } from './utils/adultUtils';
import { detectRetroPlayableInfo } from './services/retroPlayerService';
import { 
  parseCurrentRoute, 
  findGameBySlug, 
  updateBrowserUrlForGame, 
  updateBrowserUrlForHome, 
  resetDefaultSeoMetadata, 
  updateGameSeoMetadata,
  getGamePath
} from './services/urlRoutingService';

const MainContent: React.FC = () => {
  const { 
    games, 
    filters, 
    setFilters,
    activeGame, 
    setActiveGame, 
    openGameWithTab,
    activeGameInitialTab,
    isLibraryOpen, 
    setIsLibraryOpen,
    isUserMenuOpen, 
    setIsUserMenuOpen,
    isAuthModalOpen,
    setIsAuthModalOpen,
    authModalMode,
    isGameRequestOpen,
    setIsGameRequestOpen,
    isPkgLabOpen,
    setIsPkgLabOpen,
    isCreatorAuthOpen,
    setIsCreatorAuthOpen,
    isCanIRunItOpen,
    setIsCanIRunItOpen,
    canIRunItGame,
    isUtilitiesOpen,
    setIsUtilitiesOpen,
    isRetroRankingOpen,
    setIsRetroRankingOpen,
    activeThematicListId,
    setActiveThematicListId
  } = useGame();
  const { t } = useLanguage();

  // Scroll to top and synchronize URL whenever a game is opened
  useEffect(() => {
    if (activeGame) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;

      const expectedPath = getGamePath(activeGame, activeGameInitialTab || 'downloads');
      if (window.location.pathname !== expectedPath) {
        updateBrowserUrlForGame(activeGame, activeGameInitialTab || 'downloads', false);
      }
    }
  }, [activeGame, activeGameInitialTab]);

  // Deep linking ao carregar a página (ex: /game/star-fox ou /game/god-of-war/instructions ou /library ou ?list=dublados-ptbr)
  useEffect(() => {
    const route = parseCurrentRoute();
    if (route.type === 'game' && route.gameSlug) {
      const found = findGameBySlug(games, route.gameSlug);
      if (found) {
        openGameWithTab(found, route.tab || 'downloads');
        updateBrowserUrlForGame(found, route.tab || 'downloads', true);
      }
    } else if (route.type === 'library') {
      setIsLibraryOpen(true);
    } else if (route.type === 'category' && route.category) {
      setFilters(prev => ({ ...prev, category: route.category! }));
    }

    // Suporte a coleções temáticas via URL (?list=slug)
    const searchParams = new URLSearchParams(window.location.search);
    const listSlug = searchParams.get('list');
    if (listSlug) {
      const matched = findThematicListBySlug(listSlug);
      if (matched) {
        setActiveThematicListId(matched.id);
      }
    }
  }, [games.length, setActiveThematicListId]);

  // Navegação natural pelo histórico do navegador (Botão Voltar / Avançar do celular e desktop)
  useEffect(() => {
    const handlePopState = () => {
      const route = parseCurrentRoute();
      if (route.type === 'game' && route.gameSlug) {
        const found = findGameBySlug(games, route.gameSlug);
        if (found) {
          openGameWithTab(found, route.tab || 'downloads');
          updateGameSeoMetadata(found, route.tab || 'downloads');
        }
      } else if (route.type === 'library') {
        setActiveGame(null);
        setIsLibraryOpen(true);
        resetDefaultSeoMetadata();
      } else {
        // Voltou para a home / catálogo
        setActiveGame(null);
        setIsLibraryOpen(false);
        setIsUserMenuOpen(false);
        setIsCanIRunItOpen(false);
        setIsUtilitiesOpen(false);
        setIsGameRequestOpen(false);
        resetDefaultSeoMetadata();

        const searchParams = new URLSearchParams(window.location.search);
        const listSlug = searchParams.get('list');
        if (listSlug) {
          const matched = findThematicListBySlug(listSlug);
          if (matched) setActiveThematicListId(matched.id);
        } else {
          setActiveThematicListId(null);
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [games, openGameWithTab, setActiveGame, setIsLibraryOpen, setActiveThematicListId]);

  const handleCloseGameDetail = () => {
    setActiveGame(null);
    updateBrowserUrlForHome();
  };

  // Filter & sort games
  const filteredGames = useMemo(() => {
    const searchQuery = filters.search ? filters.search.trim().toLowerCase() : '';
    const activeThematicList = activeThematicListId
      ? THEMATIC_LISTS.find(l => l.id === activeThematicListId)
      : null;

    return games
      .filter(game => {
        // Thematic Collections Filter (Listas Temáticas Compartilháveis)
        if (activeThematicList && !activeThematicList.filterFn(game)) return false;

        // Search filter
        if (searchQuery) {
          const matchTitle = game.title.toLowerCase().includes(searchQuery);
          const matchGenre = game.genres.some(g => g.toLowerCase().includes(searchQuery));
          const matchRepacker = game.repackInfo.repacker.toLowerCase().includes(searchQuery);
          const matchTags = game.tags.some(t => t.toLowerCase().includes(searchQuery));
          if (!matchTitle && !matchGenre && !matchRepacker && !matchTags) return false;
        }

        // Hide Adult +18 if requested
        if (filters.hideAdult && isAdultGame(game)) {
          return false;
        }

        // Category filter
        if (filters.category !== 'Todos') {
          if (filters.category === 'PortsNativos') {
            const t = game.title.toLowerCase();
            const isPort = game.genres?.some(g => g.toLowerCase().includes('port')) ||
              game.categories?.some(c => c.toLowerCase().includes('brothergame')) ||
              game.tags?.some(tag => tag.toLowerCase().includes('port nativo')) ||
              t.includes('port nativo') ||
              t.includes('port pc') ||
              game.id.startsWith('bg-');
            if (!isPort) return false;
          } else if (filters.category === 'FitGirl') {
            if (!game.repackInfo.repacker.toLowerCase().includes('fitgirl') && !game.id.startsWith('fg-')) return false;
          } else if (filters.category === 'DODI') {
            if (!game.repackInfo.repacker.toLowerCase().includes('dodi') && !game.id.startsWith('dodi-')) return false;
          } else if (filters.category === 'BrotherGame') {
            if (!game.repackInfo.repacker.toLowerCase().includes('brother') && !game.id.startsWith('bg-') && !game.categories.includes('BrotherGame')) return false;
          } else if (filters.category === '4FNet') {
            if (!game.repackInfo.repacker.toLowerCase().includes('4fnet') && !game.id.startsWith('4fnet-') && !game.categories.includes('4FNet') && game.sourceOrigin !== '4FNet') return false;
          } else if (filters.category === 'IggGames') {
            if (!game.repackInfo.repacker.toLowerCase().includes('igg-games') && !game.id.startsWith('igg-') && !game.categories.includes('IGG-Games') && game.sourceOrigin !== 'IGG-Games') return false;
          } else if (filters.category === 'RepackIgruha') {
            if (!game.repackInfo.repacker.toLowerCase().includes('igruha') && !game.id.startsWith('igruha-') && !game.categories.includes('RepackIgruha') && game.sourceOrigin !== 'Repack-Igruha') return false;
          } else if (filters.category === 'IgruhaPortable') {
            const isPortable =
              (game.categories || []).some(c => c.toLowerCase() === 'portable') ||
              (game.tags || []).some(tag => tag.toLowerCase() === 'portable') ||
              (game.repackInfo?.version || '').toLowerCase().includes('portable');
            if (!isPortable) return false;
          } else if (filters.category === 'IgruhaGOG') {
            const isGog =
              (game.categories || []).some(c => c.toLowerCase() === 'gog') ||
              (game.tags || []).some(tag => tag.toLowerCase() === 'gog') ||
              (game.repackInfo?.crackGroup || '').toLowerCase() === 'gog' ||
              (game.repackInfo?.version || '').toLowerCase().includes('gog');
            if (!isGog) return false;
          } else if (filters.category === 'RepackLab') {
            if (!game.repackInfo.repacker.toLowerCase().includes('repacklab') && !game.id.startsWith('repacklab-') && !game.categories.includes('RepackLab') && game.sourceOrigin !== 'RepackLab') return false;
          } else if (filters.category === 'NoPayStation') {
            if (!game.repackInfo.repacker.toLowerCase().includes('nopaystation') && !game.id.startsWith('nps-') && !game.categories.includes('NoPayStation') && game.sourceOrigin !== 'NoPayStation') return false;
          } else if (filters.category === 'hShop') {
            if (!game.repackInfo.repacker.toLowerCase().includes('hshop') && !game.id.startsWith('hshop-') && !game.categories.includes('hShop') && game.sourceOrigin !== 'hShop') return false;
          } else if (filters.category === 'InternetArchive') {
            if (!game.repackInfo.repacker.toLowerCase().includes('internet archive') && !game.id.startsWith('ia-') && !game.categories.includes('Internet Archive') && game.sourceOrigin !== 'InternetArchive') return false;
          } else if (filters.category === 'CDRomance') {
            if (!game.repackInfo.repacker.toLowerCase().includes('cdromance') && !game.id.startsWith('cdr-') && !game.categories.includes('CDRomance') && game.sourceOrigin !== 'CDRomance') return false;
          } else if (filters.category === 'RomsLab') {
            if (!game.repackInfo.repacker.toLowerCase().includes('romslab') && !game.id.startsWith('romslab-') && !game.categories.includes('RomsLab') && game.sourceOrigin !== 'RomsLab') return false;
          } else if (filters.category === 'Adulto18') {
            if (!isAdultGame(game)) return false;
          } else if (filters.category === 'DosGames') {
            if (!game.repackInfo.repacker.toLowerCase().includes('dos.games') && !game.id.startsWith('dos-') && !game.categories.includes('DosGames') && game.sourceOrigin !== 'DosGames' && (game.platform || '').toLowerCase() !== 'ms-dos') return false;
          } else if (filters.category === 'JogarOnline') {
            const isOnlineDos =
              game.sourceOrigin === 'DosGames' ||
              game.id.startsWith('dos-') ||
              (game.platform || '').toLowerCase() === 'ms-dos';
            const isOnlineRetro = Boolean(detectRetroPlayableInfo(game));
            if (!isOnlineDos && !isOnlineRetro) return false;
          } else if (filters.category === 'Lançamentos') {
            if (!game.categories.includes('Lançamentos') && game.releaseYear < 2024 && !game.id.startsWith('fg-') && !game.id.startsWith('dodi-') && !game.id.startsWith('bg-') && !game.id.startsWith('4fnet-') && !game.id.startsWith('igg-') && !game.id.startsWith('igruha-') && !game.id.startsWith('repacklab-') && !game.id.startsWith('romslab-')) return false;
          } else if (filters.category === 'Mais Populares') {
            if (!game.isTrending && game.rating < 4.8) return false;
          } else if (filters.category === 'AAA') {
            if (!game.categories.includes('AAA')) return false;
          } else if (filters.category === 'Repacks Leves') {
            if (parseFloat(game.repackInfo.repackSize) > 20) return false;
          } else if (filters.category === 'Indiezinhos') {
            if (!game.categories.includes('Indiezinhos') && !game.genres.includes('Indie')) return false;
          }
        }

        // Genre filter
        if (filters.genre !== 'Todos') {
          if (!game.genres.some(g => g.toLowerCase() === filters.genre.toLowerCase())) return false;
        }

        // Only PT-BR Dubbed / Subtitled filter
        if (filters.onlyPtBr) {
          const isPtBr = game.hasPtBrAudio || game.hasPtBrSubs || game.languages?.some(l => l.toLowerCase().includes('português'));
          if (!isPtBr) return false;
        }

        // Platform filter (PC vs PlayStation vs Nintendo vs Retrô + Console específico)
        if (filters.platform && filters.platform !== 'all') {
          const plat = filters.platform;
          const sub = (filters.platformConsole || 'all').toLowerCase();
          const links = game.downloadLinks || [];
          const gamePlat = (game.platform || '').toLowerCase();
          const categories = (game.categories || []).map(c => c.toLowerCase());
          const isConsoleOrigin = ['NoPayStation', 'hShop', 'InternetArchive', 'CDRomance', 'RomsLab'].includes(game.sourceOrigin || '');
          const consolePlatformTokens = ['ps1', 'ps2', 'ps3', 'ps4', 'ps5', 'psp', 'vita', 'playstation', 'switch', '3ds', 'gamecube', 'wii', 'dreamcast', 'mega drive', 'megadrive', 'master system', 'game gear', 'pc engine', 'n64', 'gba', 'gbc', 'gb', 'snes', 'nes', 'nds', 'xbox', 'console'];

          const matchesPsConsole = (target: string) => {
            if (target === 'ps1') return gamePlat === 'ps1' || gamePlat === 'psx' || categories.includes('ps1') || links.some(l => l.platform === 'PS1');
            if (target === 'ps2') return gamePlat === 'ps2' || categories.includes('ps2') || links.some(l => l.platform === 'PS2');
            if (target === 'ps3') return gamePlat === 'ps3' || categories.includes('ps3') || links.some(l => l.platform === 'PS3');
            if (target === 'ps4') return gamePlat === 'ps4' || gamePlat === 'ps5' || categories.some(c => c === 'ps4' || c === 'ps5') || links.some(l => l.platform === 'PS4' || l.platform === 'PS5');
            if (target === 'psp') return gamePlat === 'psp' || categories.includes('psp') || links.some(l => l.platform === 'PSP');
            if (target === 'psvita') return gamePlat.includes('vita') || categories.some(c => c.includes('vita')) || links.some(l => l.platform === 'PS Vita');
            return false;
          };

          const matchesNinConsole = (target: string) => {
            if (target === 'switch') return gamePlat.includes('switch') || categories.some(c => c.includes('switch')) || links.some(l => ['Switch', 'Nintendo Switch'].includes(l.platform || ''));
            if (target === '3ds') return gamePlat.includes('3ds') || categories.some(c => c.includes('3ds')) || links.some(l => l.platform === 'Nintendo 3DS');
            if (target === 'wii') return /\bwii\b/.test(gamePlat) || categories.includes('wii') || links.some(l => l.platform === 'Wii');
            if (target === 'gamecube') return gamePlat.includes('gamecube') || categories.includes('gamecube') || links.some(l => l.platform === 'GameCube');
            if (target === 'n64') return gamePlat.includes('n64') || categories.includes('n64') || links.some(l => l.platform === 'N64');
            if (target === 'nds') return /\bnds\b/.test(gamePlat) || categories.includes('nds') || links.some(l => l.platform === 'NDS');
            if (target === 'gba') return gamePlat.includes('gba') || categories.includes('gba') || links.some(l => l.platform === 'GBA');
            if (target === 'gb') return /\b(gb|gbc|game boy)\b/.test(gamePlat) && !gamePlat.includes('gba') && !gamePlat.includes('advance') || categories.some(c => c === 'gb' || c === 'gbc') || links.some(l => l.platform === 'GB' || l.platform === 'GBC');
            if (target === 'snes') return gamePlat.includes('snes') || categories.includes('snes') || links.some(l => l.platform === 'SNES');
            if (target === 'nes') return /\bnes\b/.test(gamePlat) || categories.includes('nes') || links.some(l => l.platform === 'NES');
            return false;
          };

          const isAnyPs = Boolean(game.hasPkgFormat) || gamePlat.includes('ps') || gamePlat.includes('playstation') || gamePlat.includes('vita') || categories.some(c => c.includes('playstation') || /^ps[1-5p]/i.test(c) || c.includes('vita')) || links.some(l => ['PS1', 'PS2', 'PS3', 'PS4', 'PS5', 'PSP', 'PS Vita'].includes(l.platform || ''));
          const isAnyNin = gamePlat.includes('nintendo') || gamePlat.includes('switch') || gamePlat.includes('3ds') || gamePlat.includes('gamecube') || /\bwii\b/.test(gamePlat) || gamePlat.includes('n64') || gamePlat.includes('gba') || /\b(gb|gbc)\b/.test(gamePlat) || gamePlat.includes('snes') || /\b(nes|nds)\b/.test(gamePlat) || categories.some(c => c.includes('nintendo') || ['switch', '3ds', 'nintendo 3ds', 'gamecube', 'wii', 'n64', 'gba', 'gb', 'gbc', 'snes', 'nes', 'nds'].includes(c)) || links.some(l => ['Switch', 'Nintendo Switch', 'Nintendo 3DS', 'N64', 'GBA', 'GB', 'GBC', 'SNES', 'NES', 'NDS', 'GameCube', 'Wii'].includes(l.platform || ''));

          if (plat === 'pc') {
            const hasPc = game.hasPcTorrent || gamePlat.includes('pc') || gamePlat.includes('windows') || links.some(l => l.platform === 'PC' || l.type === 'magnet');
            if (!hasPc) return false;
          } else if (plat === 'consoles') {
            const isConsoleGame =
              isConsoleOrigin ||
              game.hasPkgFormat ||
              categories.some(c => c === 'console' || c === 'consoles' || consolePlatformTokens.some(tok => c.includes(tok))) ||
              consolePlatformTokens.some(tok => gamePlat.includes(tok)) ||
              links.some(l =>
                l.type === 'pkg' ||
                ['pkg', 'iso', 'rom', 'bin/cue', 'nsp', 'xci', 'nsz', 'cia', 'chd', 'rvz', 'cdi', 'wad'].includes((l.format || '').toLowerCase()) ||
                consolePlatformTokens.some(tok => (l.platform || '').toLowerCase().includes(tok))
              );
            if (!isConsoleGame) return false;
          } else if (plat === 'playstation') {
            if (!isAnyPs) return false;
            if (sub !== 'all' && !matchesPsConsole(sub)) return false;
          } else if (plat === 'nintendo') {
            if (!isAnyNin) return false;
            if (sub !== 'all' && !matchesNinConsole(sub)) return false;
          } else if (plat === 'online') {
            const isOnlineDos =
              game.sourceOrigin === 'DosGames' ||
              game.id.startsWith('dos-') ||
              gamePlat === 'ms-dos';
            const retroInfo = detectRetroPlayableInfo(game);
            if (!isOnlineDos && !retroInfo) return false;

            if (sub !== 'all') {
              if (sub === 'msdos') {
                if (!isOnlineDos) return false;
              } else if (sub === 'snes') {
                if (retroInfo?.core !== 'snes') return false;
              } else if (sub === 'megadrive') {
                if (retroInfo?.core !== 'segaMD') return false;
              } else if (sub === 'gba') {
                if (retroInfo?.core !== 'gba') return false;
              } else if (sub === 'n64') {
                if (retroInfo?.core !== 'n64') return false;
              } else if (sub === 'nes') {
                if (retroInfo?.core !== 'nes') return false;
              } else if (sub === 'gb') {
                if (retroInfo?.core !== 'gb') return false;
              } else if (sub === 'mastersystem') {
                if (retroInfo?.core !== 'segaMS' && retroInfo?.core !== 'segaGG') return false;
              } else if (sub === 'pce') {
                if (retroInfo?.core !== 'pce') return false;
              } else if (sub === 'nds') {
                if (retroInfo?.core !== 'nds') return false;
              } else if (sub === 'ps1') {
                if (retroInfo?.core !== 'psx') return false;
              }
            }
          } else if (plat === 'retro') {
            if (isAnyPs || isAnyNin) return false;
            if (sub === 'megadrive') {
              if (!gamePlat.includes('mega drive') && !gamePlat.includes('megadrive') && !categories.includes('mega drive') && !links.some(l => l.platform === 'Mega Drive')) return false;
            } else if (sub === 'mastersystem') {
              if (!gamePlat.includes('master system') && !gamePlat.includes('game gear') && !categories.some(c => c === 'master system' || c === 'game gear')) return false;
            } else if (sub === 'pce') {
              if (!gamePlat.includes('pc engine') && !categories.includes('pc engine')) return false;
            } else if (sub === 'dreamcast') {
              if (!gamePlat.includes('dreamcast') && !categories.includes('dreamcast') && !links.some(l => l.platform === 'Dreamcast')) return false;
            } else if (sub === 'msdos') {
              if (!gamePlat.includes('dos') && game.sourceOrigin !== 'DosGames' && !links.some(l => l.platform === 'MS-DOS')) return false;
            } else if (sub === 'emulador') {
              if (!gamePlat.includes('emulador') && gamePlat !== 'xbox' && !categories.includes('emulador')) return false;
            } else {
              const isOtherRetro =
                game.sourceOrigin === 'DosGames' ||
                gamePlat.includes('dreamcast') ||
                gamePlat.includes('mega drive') ||
                gamePlat.includes('master system') ||
                gamePlat.includes('game gear') ||
                gamePlat.includes('pc engine') ||
                gamePlat.includes('dos') ||
                gamePlat.includes('emulador') ||
                gamePlat.includes('xbox') ||
                (game.releaseYear < 2010 && !gamePlat.includes('pc'));
              if (!isOtherRetro) return false;
            }
          }
        }

        // Format filter (Torrent PC vs PKG Console vs ISO/ROM vs MS-DOS)
        if (filters.formatFilter && filters.formatFilter !== 'all') {
          const links = game.downloadLinks || [];
          if (filters.formatFilter === 'pkg' && !game.hasPkgFormat && !links.some(l => l.type === 'pkg' || l.format === 'pkg')) return false;
          if (filters.formatFilter === 'torrent' && !game.hasPcTorrent && !links.some(l => l.type === 'torrent' || l.type === 'magnet')) return false;
          if (filters.formatFilter === 'iso_rom' && !links.some(l => ['iso', 'rom', 'bin', 'bin/cue', 'nsp', 'xci', 'nsz', 'cia', 'chd', 'rvz', 'cdi', 'wad'].includes((l.format || '').toLowerCase()))) return false;
          if (filters.formatFilter === 'dos' && game.sourceOrigin !== 'DosGames' && (game.platform || '').toLowerCase() !== 'ms-dos' && !links.some(l => l.format === 'dos_play' || l.format === 'dos_zip' || l.platform === 'MS-DOS')) return false;
        }

        // Repacker / Source Tracker filter
        if (filters.repacker !== 'Todos') {
          const matchRepacker = game.repackInfo.repacker.toLowerCase().includes(filters.repacker.toLowerCase());
          const matchOrigin = game.sourceOrigin?.toLowerCase().includes(filters.repacker.toLowerCase());
          const matchTags = game.tags.some(t => t.toLowerCase().includes(filters.repacker.toLowerCase()));
          if (!matchRepacker && !matchOrigin && !matchTags) return false;
        }

        // Year Range filter (Faixa de Ano)
        if (filters.yearRange && filters.yearRange !== 'all') {
          if (filters.yearRange === '2024-2026' && (game.releaseYear < 2024 || game.releaseYear > 2026)) return false;
          if (filters.yearRange === '2020-2023' && (game.releaseYear < 2020 || game.releaseYear > 2023)) return false;
          if (filters.yearRange === '2015-2019' && (game.releaseYear < 2015 || game.releaseYear > 2019)) return false;
          if (filters.yearRange === 'retro' && game.releaseYear >= 2015) return false;
        }

        return true;
      })
      .sort((a, b) => {
        switch (filters.sortBy) {
          case 'latest':
            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
          case 'popular':
          case 'top_views': {
            const viewsDiff = (b.viewsCount || 0) - (a.viewsCount || 0);
            if (viewsDiff !== 0) return viewsDiff;
            const dlDiff = (b.downloadsCount || 0) - (a.downloadsCount || 0);
            if (dlDiff !== 0) return dlDiff;
            return getCriticScores(b).metacritic - getCriticScores(a).metacritic;
          }
          case 'rating':
          case 'top_rating': {
            const scoreDiff = getOverallRatingScore(b) - getOverallRatingScore(a);
            if (Math.abs(scoreDiff) > 0.001) return scoreDiff;
            const votesDiff = (b.totalVotes || 0) - (a.totalVotes || 0);
            if (votesDiff !== 0) return votesDiff;
            const metaDiff = getCriticScores(b).metacritic - getCriticScores(a).metacritic;
            if (metaDiff !== 0) return metaDiff;
            return (b.viewsCount || 0) - (a.viewsCount || 0);
          }
          case 'top_critic': {
            const bCritic = getCriticScores(b);
            const aCritic = getCriticScores(a);
            if (bCritic.metacritic !== aCritic.metacritic) return bCritic.metacritic - aCritic.metacritic;
            if (bCritic.opencritic !== aCritic.opencritic) return bCritic.opencritic - aCritic.opencritic;
            if (bCritic.metacriticUser !== aCritic.metacriticUser) return bCritic.metacriticUser - aCritic.metacriticUser;
            return (b.viewsCount || 0) - (a.viewsCount || 0);
          }
          case 'top_user': {
            const bHasVotes = (b.totalVotes || 0) > 0 && (b.rating || 0) > 0;
            const aHasVotes = (a.totalVotes || 0) > 0 && (a.rating || 0) > 0;
            if (bHasVotes !== aHasVotes) return bHasVotes ? 1 : -1;
            if ((b.rating || 0) !== (a.rating || 0)) return (b.rating || 0) - (a.rating || 0);
            if ((b.totalVotes || 0) !== (a.totalVotes || 0)) return (b.totalVotes || 0) - (a.totalVotes || 0);
            return (b.viewsCount || 0) - (a.viewsCount || 0);
          }
          case 'downloads':
          case 'top_downloads': {
            const dlDiff = (b.downloadsCount || 0) - (a.downloadsCount || 0);
            if (dlDiff !== 0) return dlDiff;
            const viewsDiff = (b.viewsCount || 0) - (a.viewsCount || 0);
            if (viewsDiff !== 0) return viewsDiff;
            return getCriticScores(b).metacritic - getCriticScores(a).metacritic;
          }
          case 'sizeAsc':
            return parseFloat(a.repackInfo.repackSize) - parseFloat(b.repackInfo.repackSize);
          case 'sizeDesc':
            return parseFloat(b.repackInfo.repackSize) - parseFloat(a.repackInfo.repackSize);
          default:
            return 0;
        }
      });
  }, [games, filters, activeThematicListId]);

  // Sistema de Paginação: 10 linhas de 4 jogos = 40 jogos por página
  const GAMES_PER_PAGE = 40;
  const [currentPage, setCurrentPage] = useState(1);

  // Reseta para a página 1 ao alterar qualquer filtro de busca/categoria/ordem
  useEffect(() => {
    setCurrentPage(1);
  }, [filters]);

  const totalPages = Math.ceil(filteredGames.length / GAMES_PER_PAGE) || 1;
  const activePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (activePage - 1) * GAMES_PER_PAGE;
  const endIndex = Math.min(startIndex + GAMES_PER_PAGE, filteredGames.length);

  const paginatedGames = useMemo(() => {
    return filteredGames.slice(startIndex, endIndex);
  }, [filteredGames, startIndex, endIndex]);

  const handlePageChange = (newPage: number) => {
    setCurrentPage(newPage);
    const target = document.getElementById('catalogo-section');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 350, behavior: 'smooth' });
    }
  };

  const showHero = !filters.search && (filters.category === 'Todos' || filters.category === 'Lançamentos' || filters.category === 'JogarOnline');

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 dark:bg-[#070b14] dark:text-slate-100 flex flex-col selection:bg-cyan-500 selection:text-slate-950 transition-colors duration-300">
      {/* Header - Tradicional & Sempre Visível */}
      <Header />

      {/* Main Content Area */}
      <main className="relative flex-1 w-full xl:min-h-[1324px]">
        {/* Banners Laterais Discretos (2x 160x600 por lado - Sem Pop-up) */}
        <SidebarBanners />
        {activeGame ? (
          <GameDetailModal game={activeGame} onClose={handleCloseGameDetail} />
        ) : isCanIRunItOpen ? (
          <CanIRunItModal
            isOpen={isCanIRunItOpen}
            onClose={() => setIsCanIRunItOpen(false)}
            games={games}
            initialGame={canIRunItGame}
            onSelectGame={(g) => {
              setIsCanIRunItOpen(false);
              openGameWithTab(g, 'downloads');
            }}
          />
        ) : isUtilitiesOpen ? (
          <GamerUtilitiesModal
            isOpen={isUtilitiesOpen}
            onClose={() => setIsUtilitiesOpen(false)}
          />
        ) : isGameRequestOpen ? (
          <GameRequestModal
            isOpen={isGameRequestOpen}
            onClose={() => setIsGameRequestOpen(false)}
          />
        ) : isLibraryOpen ? (
          <UserLibraryView onClose={() => setIsLibraryOpen(false)} />
        ) : isUserMenuOpen ? (
          <UserMenuModal onClose={() => setIsUserMenuOpen(false)} />
        ) : (
          <div className="w-full max-w-[1720px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-[174px] pt-6">
            {/* Hero Spotlight (Shown on Homepage & Lançamentos) */}
            {showHero && <HeroBanner />}

            {/* Calendário de Lançamentos Automático (Centro) */}
            {showHero && <ReleaseCalendarSection />}

            {/* Anchor for smooth scrolling */}
            <div id="catalogo-section" className="scroll-mt-24" />

            {/* Advanced Filter Bar */}
            <FilterBar />

            {/* Listas Temáticas Compartilháveis */}
            <ThematicListsBar
              activeListId={activeThematicListId}
              onSelectList={setActiveThematicListId}
              gamesCount={filteredGames.length}
            />

            {/* TOP Rankings Spotlight Banner (Quando qualquer modo TOP estiver ativado) */}
            {filters.sortBy.startsWith('top_') && (() => {
              const activeTop = TOP_OPTIONS.find(o => o.key === filters.sortBy) || TOP_OPTIONS[0];
              return (
                <div className="mb-6 p-4 sm:p-6 rounded-3xl bg-gradient-to-r from-amber-500/15 via-white dark:via-slate-900 to-yellow-500/10 border-2 border-amber-500/40 shadow-xl shadow-amber-500/10 space-y-4 animate-fadeIn">
                  <div className="flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-yellow-500 flex items-center justify-center text-slate-950 font-black shadow-lg shadow-amber-500/30">
                        <Trophy className="w-6 h-6 fill-slate-950 stroke-[2.5]" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-amber-500 text-slate-950">
                            RANKING OFICIAL
                          </span>
                          <span className="text-xs text-amber-400 font-bold">
                            {filteredGames.length} Jogos Ranqueados
                          </span>
                        </div>
                        <h3 className="text-lg sm:text-2xl font-black text-white font-display flex items-center gap-2 mt-0.5">
                          <span>{activeTop.icon}</span>
                          <span>{activeTop.label}</span>
                        </h3>
                        <p className="text-xs text-slate-300">
                          {activeTop.description}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setFilters(prev => ({ ...prev, sortBy: 'latest' }))}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border border-slate-700"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Voltar à Ordem Padrão</span>
                    </button>
                  </div>

                  {/* Quick Switcher Tabs para alternar entre os 5 TOPs com 1 clique */}
                  <div className="pt-2 border-t border-amber-500/20 flex items-center gap-2 overflow-x-auto scrollbar-none pb-1">
                    <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider shrink-0 mr-1">
                      Alternar Critério:
                    </span>
                    {TOP_OPTIONS.map(opt => {
                      const isCur = filters.sortBy === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setFilters(prev => ({ ...prev, sortBy: opt.key }))}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                            isCur
                              ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/30 ring-1 ring-amber-300'
                              : 'bg-slate-900/80 hover:bg-slate-800 text-slate-300 border border-slate-800'
                          }`}
                        >
                          <span>{opt.icon}</span>
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Section Header */}
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-300 dark:border-slate-800/80">
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white font-display flex items-center gap-2">
                  {filters.sortBy.startsWith('top_') ? (
                    <>
                      <Trophy className="w-6 h-6 text-amber-500 fill-amber-400" />
                      <span>TOP Rankings: {TOP_OPTIONS.find(o => o.key === filters.sortBy)?.label}</span>
                    </>
                  ) : filters.search ? (
                    <span>{t('catalog.resultsFor', 'Resultados para')} "{filters.search}"</span>
                  ) : filters.category !== 'Todos' ? (
                    <span>{filters.category}</span>
                  ) : filters.genre !== 'Todos' ? (
                    <span>Jogos de {filters.genre}</span>
                  ) : (
                    <>
                      <Flame className="w-5 h-5 text-cyan-500" />
                      <span>{t('catalog.title', 'Catálogo de Torrents')}</span>
                    </>
                  )}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-400 border border-cyan-300 dark:border-cyan-800/40">
                  {filteredGames.length} {t('catalog.games', 'jogos')}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="hidden lg:flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span>{t('catalog.p2pVerified', 'Torrent P2P com Seeds Testados')}</span>
                </div>
              </div>
            </div>

            {/* Games Grid */}
            {filteredGames.length === 0 ? (
              <div className="p-16 text-center rounded-3xl bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 my-8">
                <SearchX className="w-16 h-16 text-slate-400 dark:text-slate-600 mx-auto" />
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t('catalog.noGamesFound', 'Nenhum jogo encontrado com esses filtros')}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                  {t('catalog.noGamesDesc', 'Tente pesquisar por outro título, escolher outro gênero ou limpar os filtros de busca para navegar em todos os jogos disponíveis.')}
                </p>
                <button
                  onClick={() => {
                    setActiveGame(null);
                    setIsLibraryOpen(false);
                    setIsUserMenuOpen(false);
                    setFilters(prev => ({ ...prev, search: '', genre: 'Todos', category: 'Todos', repacker: 'Todos', sortBy: 'popular' }));
                  }}
                  className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-all cursor-pointer shadow-md"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{t('catalog.resetFilters', 'Limpar Filtros e Ver Catálogo Completo')}</span>
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 gap-4 sm:gap-6 pb-6">
                  {paginatedGames.map((game, index) => (
                    <GameCard 
                      key={game.id} 
                      game={game} 
                      rank={filters.sortBy.startsWith('top_') ? startIndex + index + 1 : undefined}
                    />
                  ))}
                </div>

                {/* Paginação do Catálogo (40 jogos por página = 10 linhas de 4) */}
                <Pagination
                  currentPage={activePage}
                  totalPages={totalPages}
                  totalItems={filteredGames.length}
                  itemsPerPage={GAMES_PER_PAGE}
                  onPageChange={handlePageChange}
                />
              </>
            )}
          </div>
        )}
      </main>

      {/* Footer */}
      <Footer />

      {/* Member Auth Modal (Login / Register) */}
      {isAuthModalOpen && (
        <AuthModal onClose={() => setIsAuthModalOpen(false)} initialMode={authModalMode} />
      )}

      {/* Laboratório de Testes PKG Exclusivo para o Criador (manof1@gmail.com) */}
      <PkgTestLabModal
        isOpen={isPkgLabOpen}
        onClose={() => setIsPkgLabOpen(false)}
      />

      {/* Modal de Confirmação de Acesso do Criador */}
      <CreatorAuthModal
        isOpen={isCreatorAuthOpen}
        onClose={() => setIsCreatorAuthOpen(false)}
        onSuccess={() => {
          setIsCreatorAuthOpen(false);
          setIsPkgLabOpen(true);
        }}
      />

      {/* Ranking Retrô Online (Hall da Fama & Mais Jogados) */}
      <RetroRankingModal
        isOpen={isRetroRankingOpen}
        onClose={() => setIsRetroRankingOpen(false)}
      />
    </div>
  );
};

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('Erro inesperado capturado pela UI:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#070b14] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900/90 p-6 text-center space-y-4 shadow-2xl">
            <h2 className="text-lg font-black text-white">Algo inesperado aconteceu</h2>
            <p className="text-xs text-slate-400">
              Houve uma falha pontual ao renderizar esta seção. Recarregue a página para continuar navegando no catálogo.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs cursor-pointer transition-colors"
            >
              Recarregar Portal
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <LanguageProvider>
        <GameProvider>
          <MainContent />
        </GameProvider>
      </LanguageProvider>
    </AppErrorBoundary>
  );
}
