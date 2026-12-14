import React, { useEffect, useState } from 'react';
import { Trophy, Gamepad2, Clock, X, RefreshCw, Play, Medal } from 'lucide-react';
import { useGame } from '../context/GameContext';
import {
  RetroMostPlayedGame,
  RetroTopPlayer,
  fetchRetroRanking,
  formatPlayDuration
} from '../services/retroPlayerService';
import { findGameBySlug } from '../services/urlRoutingService';

interface RetroRankingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const RetroRankingModal: React.FC<RetroRankingModalProps> = ({ isOpen, onClose }) => {
  const { games, setActiveGame } = useGame();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'players' | 'games'>('players');
  const [topPlayers, setTopPlayers] = useState<RetroTopPlayer[]>([]);
  const [mostPlayed, setMostPlayed] = useState<RetroMostPlayedGame[]>([]);

  const loadRanking = async () => {
    setLoading(true);
    const data = await fetchRetroRanking();
    setTopPlayers(data.topPlayers);
    setMostPlayed(data.mostPlayedGames);
    setLoading(false);
  };

  useEffect(() => {
    if (isOpen) {
      loadRanking();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleOpenGame = (item: RetroMostPlayedGame) => {
    const matched = games.find(g => g.id === item.id) || findGameBySlug(games, item.slug);
    if (matched) {
      setActiveGame(matched);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl bg-slate-950 border border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Ranking Retrô Online</h3>
              <p className="text-xs text-slate-400">
                Recordes registrados por quem jogou direto no navegador e clássicos mais populares
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadRanking}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
              title="Atualizar ranking"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
              title="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-5 py-2.5 bg-slate-900/60 border-b border-slate-800 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('players')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'players'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Medal className="w-3.5 h-3.5" />
            <span>Hall da Fama (Jogadores)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('games')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'games'
                ? 'bg-purple-600 text-white'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            <span>Clássicos Mais Jogados</span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
              <RefreshCw className="w-4 h-4 animate-spin text-purple-400" />
              <span>Carregando classificação...</span>
            </div>
          ) : activeTab === 'players' ? (
            topPlayers.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Trophy className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-sm font-semibold text-slate-300">Ainda não há recordes registrados.</p>
                <p className="text-xs text-slate-500">
                  Abra qualquer jogo retrô (SNES, N64, GBA, Mega Drive ou NES), clique em Jogar Online e registre sua pontuação.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl overflow-hidden bg-slate-900/30">
                {topPlayers.map((player, idx) => (
                  <div key={player.playerName} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 text-center font-mono tabular-nums font-bold text-sm shrink-0 ${
                          idx === 0
                            ? 'text-amber-400'
                            : idx === 1
                            ? 'text-slate-200'
                            : idx === 2
                            ? 'text-amber-600'
                            : 'text-slate-500'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{player.playerName}</p>
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                          <span>{player.uniqueGamesCount} jogos</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Clock className="w-3 h-3 text-purple-400" />
                            {formatPlayDuration(player.totalDurationSeconds)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{player.totalSessions} partidas</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-sm font-mono tabular-nums font-bold text-amber-300">
                        {player.totalScore.toLocaleString('pt-BR')} pts
                      </p>
                      {player.bestNote && (
                        <p className="text-[11px] text-slate-400 truncate max-w-[160px]">{player.bestNote}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : mostPlayed.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Nenhum jogo retrô encontrado ainda.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {mostPlayed.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono tabular-nums text-xs font-bold text-slate-400 w-5 shrink-0">
                      #{idx + 1}
                    </span>
                    <img
                      src={item.coverUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-11 h-14 rounded-lg object-cover bg-slate-950 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{item.title}</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {item.platform} · {item.playsCount.toLocaleString('pt-BR')} partidas
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenGame(item)}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                  >
                    <Play className="w-3 h-3 fill-white" />
                    <span>Jogar</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
