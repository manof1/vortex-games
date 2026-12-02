import React from 'react';
import { Gamepad2, ShieldAlert, Heart, HardDrive, Sparkles, CheckCircle2, ShieldCheck, Cpu } from 'lucide-react';
import { useGame } from '../context/GameContext';
import { updateBrowserUrlForHome } from '../services/urlRoutingService';

export const Footer: React.FC = () => {
  const {
    setFilters,
    setActiveGame,
    setIsLibraryOpen,
    setIsUserMenuOpen,
    setIsCanIRunItOpen,
    setIsUtilitiesOpen,
    setIsGameRequestOpen,
    setActiveThematicListId
  } = useGame();

  const handleGoHome = (e?: React.MouseEvent) => {
    if (e && (e.metaKey || e.ctrlKey || e.button === 1)) {
      return;
    }
    if (e) {
      e.preventDefault();
    }
    setActiveGame(null);
    setIsLibraryOpen(false);
    setIsUserMenuOpen(false);
    setIsCanIRunItOpen(false);
    setIsUtilitiesOpen(false);
    setIsGameRequestOpen(false);
    setActiveThematicListId(null);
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
    updateBrowserUrlForHome();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="w-full mt-20 border-t border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-slate-950/80 backdrop-blur-md text-slate-600 dark:text-slate-400 text-xs transition-colors">
      <div className="w-full max-w-[1550px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          
          {/* Brand Col */}
          <div className="space-y-3 md:col-span-1">
            <a 
              href="/"
              onClick={handleGoHome}
              className="flex items-center gap-2.5 group cursor-pointer inline-flex"
              title="BOX161 TORRENT - Página Inicial"
            >
              <div className="w-8 h-8 rounded-lg bg-blue-600 group-hover:bg-blue-500 flex items-center justify-center text-white transition-colors">
                <Gamepad2 className="w-5 h-5" />
              </div>
              <span className="inline-flex items-center gap-1.5 text-lg font-black font-display tracking-wider">
                <span className="text-blue-600 dark:text-blue-500">BOX161</span>
                <span className="px-1.5 py-0.5 rounded-md bg-white text-black border border-slate-300 dark:border-transparent shadow-sm text-[0.86em] tracking-widest">
                  TORRENT
                </span>
              </span>
            </a>
            <p className="text-slate-600 dark:text-slate-400 text-xs leading-relaxed">
              O portal definitivo de arquivamento e indexação torrent de jogos para PC com repacks rápidos, avaliações da comunidade e integração IGDB.
            </p>
          </div>

          {/* Quick categories */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">Categorias</h4>
            <ul className="space-y-1.5 text-xs">
              <li>
                <button 
                  onClick={() => setFilters(prev => ({ ...prev, category: 'Lançamentos' }))}
                  className="hover:text-cyan-400 transition-colors"
                >
                  Lançamentos Recentes
                </button>
              </li>
              <li>
                <button 
                  onClick={() => setFilters(prev => ({ ...prev, category: 'Mais Populares' }))}
                  className="hover:text-cyan-400 transition-colors"
                >
                  Mais Populares & GOTY
                </button>
              </li>
              <li>
                <button 
                  onClick={() => setFilters(prev => ({ ...prev, category: 'Repacks Leves' }))}
                  className="hover:text-cyan-400 transition-colors"
                >
                  Repacks Super Leves
                </button>
              </li>
              <li>
                <button 
                  onClick={() => setFilters(prev => ({ ...prev, category: 'AAA' }))}
                  className="hover:text-cyan-400 transition-colors"
                >
                  Grandes Produções (AAA)
                </button>
              </li>
            </ul>
          </div>

          {/* Repack groups */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">Grupos & Repackers</h4>
            <ul className="space-y-1.5 text-xs">
              <li>
                <button 
                  onClick={() => setFilters(prev => ({ ...prev, repacker: 'FitGirl Repack' }))}
                  className="hover:text-cyan-400 transition-colors"
                >
                  FitGirl Repacks
                </button>
              </li>
              <li>
                <button 
                  onClick={() => setFilters(prev => ({ ...prev, repacker: 'DODI Repack' }))}
                  className="hover:text-cyan-400 transition-colors"
                >
                  DODI Repacks
                </button>
              </li>
              <li>
                <button 
                  onClick={() => setFilters(prev => ({ ...prev, repacker: 'ElAmigos' }))}
                  className="hover:text-cyan-400 transition-colors"
                >
                  ElAmigos Releases
                </button>
              </li>
            </ul>
          </div>

          {/* Resources & Status */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">Recursos & Status</h4>
            <ul className="space-y-1.5 text-xs">
              <li className="flex items-center gap-1.5 text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Trackers P2P: 100% Online</span>
              </li>
              <li className="flex items-center gap-1.5 text-slate-300">
                <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
                <span>Hashes Verificados SHA-256</span>
              </li>
              <li className="flex items-center gap-1.5 text-slate-300">
                <Cpu className="w-3.5 h-3.5 text-indigo-400" />
                <span>Instaladores Limpos & Testados</span>
              </li>
              <li>
                <span className="text-[11px] text-slate-500">Dual-Sources FitGirl & DODI Integrados</span>
              </li>
            </ul>
          </div>

        </div>

        {/* Legal DMCA Notice */}
        <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-900/90 border border-slate-300 dark:border-slate-800 text-[11px] text-black dark:text-slate-100 font-medium leading-relaxed space-y-1.5 shadow-sm">
          <p className="flex items-center gap-1.5 font-black text-black dark:text-white">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
            Aviso Legal e Notificação DMCA
          </p>
          <p className="text-black dark:text-slate-200 font-medium leading-relaxed">
            O BOX161 TORRENT funciona exclusivamente como um indexador e catálogo de metadados da cultura gamer via IGDB. Nenhum arquivo binário ou imagem de disco com direitos autorais está hospedado em nossos servidores. O compartilhamento de arquivos P2P (Peer-to-Peer) é de responsabilidade exclusiva dos usuários da rede BitTorrent. Recomendamos apoiar os desenvolvedores e criadores comprando os jogos oficiais na Steam, GOG ou Epic Games Store quando puder.
          </p>
        </div>

        {/* Copyright */}
        <div className="pt-4 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>© 2026 BOX161 TORRENT. Todos os direitos reservados aos respectivos estúdios.</p>
          <p className="flex items-center gap-1">
            Desenvolvido para máxima velocidade e experiência gamer.
          </p>
        </div>

      </div>
    </footer>
  );
};
