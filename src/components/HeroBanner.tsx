import React, { useState, useEffect, useMemo } from 'react';
import { 
  Star, 
  HardDrive, 
  ShieldCheck, 
  Sparkles, 
  ArrowRight,
  Flame,
  ChevronLeft,
  ChevronRight,
  Bot,
  ExternalLink
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { useLanguage } from '../context/LanguageContext';
import { Game } from '../types';
import { getCriticScores, getMetacriticBadgeColor, getOpenCriticTierColor } from '../utils/ratingUtils';
import { getGameCover, getGameBanner, handleImageError } from '../utils/imageUtils';

export const HeroBanner: React.FC = () => {
  const { games, setActiveGame } = useGame();
  const { t } = useLanguage();

  // Pick top 6 spotlight releases (prioritizing new automated releases and trending games)
  const spotlightGames = useMemo(() => {
    if (!games || games.length === 0) return [];
    
    // Automated games (FitGirl & DODI bot)
    const automated = games.filter(g => g.id.startsWith('fg-') || g.id.startsWith('dodi-'));
    // Other featured games
    const others = games.filter(g => !g.id.startsWith('fg-') && !g.id.startsWith('dodi-') && (g.isFeatured || g.isTrending));
    
    const combined = [...automated, ...others];
    // Take the top 6 distinct games
    const seen = new Set<string>();
    const unique: Game[] = [];
    for (const g of combined) {
      if (!seen.has(g.id)) {
        seen.add(g.id);
        unique.push(g);
      }
      if (unique.length >= 6) break;
    }
    
    return unique.length > 0 ? unique : games.slice(0, 5);
  }, [games]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Auto-advance slide every 7 seconds
  useEffect(() => {
    if (spotlightGames.length <= 1 || isPaused) return;

    const timer = setInterval(() => {
      setCurrentIndex(prev => (prev + 1) % spotlightGames.length);
    }, 7000);

    return () => clearInterval(timer);
  }, [spotlightGames.length, isPaused]);

  if (spotlightGames.length === 0) return null;

  const current = spotlightGames[currentIndex] || spotlightGames[0];
  const heroCritic = getCriticScores(current);
  const heroMetaBadge = getMetacriticBadgeColor(heroCritic.metacritic);
  const heroOpenBadge = getOpenCriticTierColor(heroCritic.opencriticTier);

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex(prev => (prev === 0 ? spotlightGames.length - 1 : prev - 1));
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex(prev => (prev + 1) % spotlightGames.length);
  };

  const scrollToCatalog = (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = document.getElementById('catalogo-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const isBotGame = current.id.startsWith('fg-') || current.id.startsWith('dodi-');
  const isFitGirl = current.id.startsWith('fg-') || current.repackInfo.repacker.toLowerCase().includes('fitgirl');
  const isDodi = current.id.startsWith('dodi-') || current.repackInfo.repacker.toLowerCase().includes('dodi');

  return (
    <div 
      className="relative w-full mb-6 overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-950 shadow-xl group/hero"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* Full-bleed game artwork underneath, fading from dark left to brighter/clearer right */}
      <img
        src={getGameBanner(current)}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        onError={(e) => handleImageError(e, current)}
        className="absolute inset-0 w-full h-full object-cover object-center scale-105 transition-all duration-700"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-slate-950/15" />
      <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-950/75 to-transparent" />

      {/* Hero content: Image on Left, Text on Right */}
      <div className="relative z-10 w-full p-4 sm:p-5 lg:p-6 flex flex-col md:flex-row items-center gap-5 lg:gap-7">
        
        {/* Left Column: Poster + Carousel Controls */}
        <div className="relative flex flex-col items-center shrink-0">
          <div 
            onClick={() => setActiveGame(current)}
            className="relative group cursor-pointer w-36 sm:w-44 lg:w-48 aspect-[3/4] rounded-xl overflow-hidden border border-cyan-500/40 shadow-xl shadow-black/60 group-hover:border-cyan-400 transition-all duration-300 transform group-hover:scale-[1.02] bg-slate-950"
          >
            <img 
              src={getGameCover(current)} 
              alt={current.title} 
              referrerPolicy="no-referrer"
              onError={(e) => handleImageError(e, current)}
              className="w-full h-full object-cover" 
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent opacity-80" />
            <div className="absolute bottom-2 left-2 right-2 px-2.5 py-1.5 bg-slate-950/85 backdrop-blur-md rounded-lg border border-slate-800/90">
              <p className="text-[10px] font-bold text-cyan-300 uppercase tracking-wider truncate">{current.developer || 'Repack Verificado'}</p>
              <p className="text-[11px] text-slate-200 font-semibold truncate">{current.repackInfo.version}</p>
            </div>
          </div>

          {/* Carousel Slide Indicators & Arrows */}
          <div className="flex items-center gap-1.5 mt-2.5 z-20">
            <button
              onClick={handlePrev}
              className="p-1.5 rounded-lg bg-slate-900/90 hover:bg-cyan-500 hover:text-slate-950 text-slate-300 border border-slate-800 transition-all cursor-pointer"
              title="Jogo Anterior"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-1.5 px-1.5">
              {spotlightGames.map((g, idx) => (
                <button
                  key={g.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentIndex(idx);
                  }}
                  className={`transition-all rounded-full cursor-pointer ${
                    currentIndex === idx 
                      ? 'w-5 h-1.5 bg-cyan-400 shadow-sm shadow-cyan-400' 
                      : 'w-1.5 h-1.5 bg-slate-700 hover:bg-slate-500'
                  }`}
                  title={g.title}
                />
              ))}
            </div>

            <button
              onClick={handleNext}
              className="p-1.5 rounded-lg bg-slate-900/90 hover:bg-cyan-500 hover:text-slate-950 text-slate-300 border border-slate-800 transition-all cursor-pointer"
              title="Próximo Jogo"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right Column: Game Info */}
        <div className="flex-1 min-w-0 space-y-2.5 sm:space-y-3">
          
          {/* Badge row */}
          <div className="flex flex-wrap items-center gap-2">
            {isBotGame ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-black uppercase tracking-wider bg-cyan-500 text-slate-950 border border-cyan-400">
                <Bot className="w-3.5 h-3.5" /> {t('hero.botIndexed', 'Auto-Bot Indexado')}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider bg-rose-500/20 text-rose-400 border border-rose-500/30">
                <Flame className="w-3.5 h-3.5" /> {t('hero.weekHighlight', 'Destaque da Semana')}
              </span>
            )}

            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${
              isFitGirl 
                ? 'bg-pink-500/20 text-pink-300 border-pink-500/40' 
                : isDodi 
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' 
                : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
            }`}>
              <Sparkles className="w-3 h-3" /> {current.repackInfo.repacker}
            </span>

            {/* PT-BR badge: Dublado vs Legendado */}
            {current.hasPtBrAudio ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-emerald-500 text-slate-950 border border-emerald-400" title="Jogo com Dublagem e Áudio em Português do Brasil">
                <span>🇧🇷</span> {t('hero.dubbed', 'Dublado PT-BR')}
              </span>
            ) : (current.hasPtBrSubs || current.languages?.some(l => l.toLowerCase().includes('português'))) ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-cyan-950 text-cyan-300 border border-cyan-700/80" title="Jogo com Legendas e Menus em Português do Brasil">
                <span>🇧🇷</span> {t('hero.subtitled', 'Legendado PT-BR')}
              </span>
            ) : null}

            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              <ShieldCheck className="w-3.5 h-3.5" /> {current.repackInfo.crackStatus || t('hero.cracked', 'Crackeado')}
            </span>
          </div>

          {/* Title */}
          <h1 className="text-xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white font-display drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)] leading-tight text-balance">
            {current.title}
          </h1>

          {/* Description */}
          <p className="text-xs sm:text-sm text-slate-100 line-clamp-2 leading-relaxed max-w-2xl drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
            {current.shortDescription || current.description}
          </p>

          {/* Metadata row */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-300 pt-0.5">
            {/* Metacritic Official Metascore */}
            <a 
              href={heroCritic.metacriticUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 bg-slate-900/90 px-2.5 py-1 rounded-lg border border-slate-700/80 hover:border-emerald-500/80 text-white font-bold transition-all group/meta"
              title={`Metascore Oficial: ${heroCritic.metacritic}/100 (${heroCritic.metacriticVerdict}) • Clique para ver críticas no Metacritic`}
            >
              <span className={`w-5 h-5 rounded flex items-center justify-center text-xs font-black font-mono ${heroMetaBadge.bg} ${heroMetaBadge.text}`}>
                {heroCritic.metacritic}
              </span>
              <span className="text-xs text-slate-200">Metacritic</span>
              <ExternalLink className="w-2.5 h-2.5 text-slate-400 group-hover/meta:text-emerald-400" />
            </a>

            {/* OpenCritic Score */}
            <a 
              href={heroCritic.opencriticUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex items-center gap-1.5 bg-slate-900/90 px-2.5 py-1 rounded-lg border hover:border-cyan-400/80 transition-all font-bold group/oc ${heroOpenBadge.border}`}
              title={`OpenCritic: ${heroCritic.opencritic}/100 (${heroCritic.opencriticTier}) • ${heroCritic.opencriticRecommendPercent}% Recomendam • Ver no OpenCritic`}
            >
              <span className="text-[10px] text-slate-400 uppercase font-bold">OpenCritic</span>
              <span className={`text-xs font-mono font-black ${heroOpenBadge.text}`}>{heroCritic.opencritic}</span>
              <ExternalLink className="w-2.5 h-2.5 text-slate-400 group-hover/oc:text-cyan-400" />
            </a>

            {/* User Rating */}
            {current.totalVotes > 0 ? (
              <div className="flex items-center gap-1.5 text-amber-400 font-bold bg-slate-900/80 px-2.5 py-1 rounded-lg border border-slate-800">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                <span>{current.rating.toFixed(1)}</span>
                <span className="text-slate-400 font-normal">
                  ({current.totalVotes})
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-slate-400 bg-slate-900/80 px-2.5 py-1 rounded-lg border border-slate-800 text-xs">
                <Star className="w-3.5 h-3.5 text-slate-600" />
                <span>{t('hero.noVotes', 'Sem avaliações')}</span>
              </div>
            )}

            {/* Repack Size */}
            <div className="flex items-center gap-1.5 bg-slate-900/80 px-2.5 py-1 rounded-lg border border-slate-800">
              <HardDrive className="w-3.5 h-3.5 text-cyan-400" />
              <span>{t('hero.repack', 'Repack:')} <strong className="text-white">{current.repackInfo.repackSize}</strong></span>
            </div>

            {/* Disponibilidade */}
            <div className="flex items-center gap-1.5 bg-slate-900/80 px-2.5 py-1 rounded-lg border border-slate-800 text-cyan-400 font-semibold">
              <span>{current.platform || 'PC & Consoles'}</span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={() => {
                window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                setActiveGame(current);
              }}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-black text-xs sm:text-sm bg-gradient-to-r from-cyan-500 via-cyan-400 to-blue-500 hover:from-cyan-400 hover:to-blue-400 text-slate-950 shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/35 transform hover:-translate-y-0.5 transition-all cursor-pointer"
            >
              <span>{t('hero.viewDetails', 'Acessar Ficha do Jogo & Downloads')}</span>
              <ArrowRight className="w-4 h-4 stroke-[2.5]" />
            </button>

            <button
              onClick={scrollToCatalog}
              className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <span>{t('hero.viewInCatalog', 'Ver no Catálogo ↓')}</span>
            </button>
          </div>

        </div>

      </div>
    </div>
  );
};
