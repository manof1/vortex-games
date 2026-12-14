import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Save,
  FolderOpen,
  Download,
  Upload,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  Trophy,
  X,
  Gamepad2,
  Clock,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Send
} from 'lucide-react';
import { Game } from '../types';
import { useGame } from '../context/GameContext';
import {
  RetroPlayableInfo,
  RetroScoreEntry,
  SavedRetroStateMeta,
  fetchRomAsBlobUrl,
  fetchRetroRanking,
  formatPlayDuration,
  getRetroSaveMeta,
  loadRetroStateFromBrowser,
  resolveRetroRomOnline,
  saveRetroStateToBrowser,
  submitRetroPlayData
} from '../services/retroPlayerService';

interface RetroGamesPlayerProps {
  game: Game;
  playInfo: RetroPlayableInfo;
  onClose: () => void;
  onRankingUpdated?: () => void;
}

function buildEmulatorSrcDoc(opts: {
  core: string;
  gameName: string;
  blobUrl: string;
}): string {
  const safeCore = JSON.stringify(opts.core);
  const safeName = JSON.stringify(opts.gameName);
  const safeUrl = JSON.stringify(opts.blobUrl);

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <style>
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: #020617;
      overflow: hidden;
      font-family: system-ui, sans-serif;
    }
    #ejs-game {
      width: 100%;
      height: 100%;
    }
  </style>
</head>
<body>
  <div id="ejs-game"></div>
  <script>
    window.EJS_player = '#ejs-game';
    window.EJS_core = ${safeCore};
    window.EJS_gameName = ${safeName};
    window.EJS_gameUrl = ${safeUrl};
    window.EJS_pathtodata = 'https://cdn.emulatorjs.org/stable/data/';
    window.EJS_startOnLoaded = true;
    window.EJS_language = 'pt-BR';
    window.EJS_color = '#7c3aed';
    window.EJS_AdUrl = '';
    window.EJS_onGameStart = function() {
      try {
        window.parent.postMessage({ type: 'vortex_retro_started' }, '*');
      } catch (e) {}
    };
  </script>
  <script src="https://cdn.emulatorjs.org/stable/data/loader.js"></script>
</body>
</html>`;
}

export const RetroGamesPlayer: React.FC<RetroGamesPlayerProps> = ({
  game,
  playInfo,
  onClose,
  onRankingUpdated
}) => {
  const { userProfile, isLoggedIn } = useGame();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const romInputRef = useRef<HTMLInputElement>(null);

  const [downloadProgress, setDownloadProgress] = useState<{ loaded: number; total: number }>({
    loaded: 0,
    total: 0
  });
  const [resolvedInfo, setResolvedInfo] = useState<{ sizeLabel: string; note?: string }>({
    sizeLabel: playInfo.sizeLabel
  });
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [emulatorReady, setEmulatorReady] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [savedMeta, setSavedMeta] = useState<SavedRetroStateMeta | null>(null);

  // Playtime & Ranking
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const lastSubmittedSecondsRef = useRef(0);
  const sessionRecordedRef = useRef(false);

  const [scores, setScores] = useState<RetroScoreEntry[]>([]);
  const [loadingScores, setLoadingScores] = useState(true);
  const [playerName, setPlayerName] = useState(() =>
    isLoggedIn && userProfile?.name ? userProfile.name : 'Jogador Retrô'
  );
  const [scoreInput, setScoreInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [submittingScore, setSubmittingScore] = useState(false);

  useEffect(() => {
    if (isLoggedIn && userProfile?.name) {
      setPlayerName(userProfile.name);
    }
  }, [isLoggedIn, userProfile?.name]);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setStatusNotice({ type, text });
    setTimeout(() => {
      setStatusNotice(prev => (prev?.text === text ? null : prev));
    }, 3500);
  };

  // Load saved state info & existing game ranking
  useEffect(() => {
    let cancelled = false;
    getRetroSaveMeta(game.id).then(meta => {
      if (!cancelled) setSavedMeta(meta);
    });

    setLoadingScores(true);
    fetchRetroRanking(game.id)
      .then(res => {
        if (!cancelled) setScores(res.gameScores);
      })
      .finally(() => {
        if (!cancelled) setLoadingScores(false);
      });

    return () => {
      cancelled = true;
    };
  }, [game.id]);

  // Fetch ROM into a clean same-origin Blob URL (resolving existing catalog titles automatically)
  useEffect(() => {
    let cancelled = false;
    let createdUrl: string | null = null;

    setBlobUrl(null);
    setLoadError(null);
    setEmulatorReady(false);
    setIsPaused(false);
    setElapsedSeconds(0);
    setResolvedInfo({ sizeLabel: playInfo.sizeLabel });
    lastSubmittedSecondsRef.current = 0;
    sessionRecordedRef.current = false;

    const startLoad = async () => {
      try {
        let targetProxyUrl = playInfo.proxyUrl;
        if (!targetProxyUrl || playInfo.mode === 'lookup') {
          const resolved = await resolveRetroRomOnline(game.title, playInfo.platformLabel);
          if (cancelled) return;
          if (!resolved.found || !resolved.proxyUrl) {
            setLoadError(
              'Este título usa um pacote/hack personalizado que não possui ROM automática no Internet Archive. Você pode baixar o arquivo abaixo ou carregar sua ROM (.zip/.sfc/.gba/.nes/.n64/.md) direto do seu PC para jogar aqui com Save e Ranking!'
            );
            return;
          }
          targetProxyUrl = resolved.proxyUrl;
          setResolvedInfo({
            sizeLabel: resolved.sizeLabel || playInfo.sizeLabel,
            note: resolved.fileName
          });
        }

        const res = await fetchRomAsBlobUrl(targetProxyUrl, (loaded, total) => {
          if (!cancelled) setDownloadProgress({ loaded, total });
        });
        if (cancelled) {
          URL.revokeObjectURL(res.blobUrl);
          return;
        }
        createdUrl = res.blobUrl;
        setBlobUrl(res.blobUrl);
      } catch (err: any) {
        if (!cancelled) {
          setLoadError(err?.message || 'Não foi possível carregar a ROM deste jogo.');
        }
      }
    };

    startLoad();

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [playInfo.proxyUrl, playInfo.mode, playInfo.platformLabel, playInfo.sizeLabel, game.id, game.title]);

  const handleLocalRomSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const url = URL.createObjectURL(new Blob([buf], { type: 'application/octet-stream' }));
      setLoadError(null);
      setEmulatorReady(false);
      setResolvedInfo({ sizeLabel: `${(buf.byteLength / 1048576).toFixed(2)} MB`, note: file.name });
      setBlobUrl(prev => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } catch {
      showNotice('error', 'Não foi possível ler o arquivo de ROM selecionado.');
    }
  };

  // Listen for EmulatorJS start event from iframe
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'vortex_retro_started') {
        setEmulatorReady(true);
        setIsPaused(false);
        if (!sessionRecordedRef.current) {
          sessionRecordedRef.current = true;
          submitRetroPlayData({
            gameId: game.id,
            gameTitle: game.title,
            playerName: playerName.trim() || 'Visitante',
            playerAvatar: isLoggedIn ? userProfile?.avatar : undefined,
            platform: playInfo.platformLabel,
            score: 0,
            durationSeconds: 0,
            isNewSession: true
          }).then(res => {
            if (res.success && res.entry) {
              fetchRetroRanking(game.id).then(r => setScores(r.gameScores));
              onRankingUpdated?.();
            }
          });
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [game.id, game.title, playInfo.platformLabel, playerName, isLoggedIn, userProfile?.avatar]);

  // Active play timer (ticks while emulator started & unpaused)
  useEffect(() => {
    if (!emulatorReady || isPaused) return;
    const id = window.setInterval(() => {
      setElapsedSeconds(prev => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [emulatorReady, isPaused]);

  // Flush played seconds on unmount
  const elapsedRef = useRef(0);
  elapsedRef.current = elapsedSeconds;
  useEffect(() => {
    return () => {
      const unsent = elapsedRef.current - lastSubmittedSecondsRef.current;
      if (unsent >= 5 && sessionRecordedRef.current) {
        submitRetroPlayData({
          gameId: game.id,
          gameTitle: game.title,
          playerName: playerName.trim() || 'Visitante',
          playerAvatar: isLoggedIn ? userProfile?.avatar : undefined,
          platform: playInfo.platformLabel,
          score: 0,
          durationSeconds: unsent,
          isNewSession: false
        }).catch(() => {});
      }
    };
  }, [game.id, game.title, playInfo.platformLabel]);

  // Track fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const srcDocHtml = useMemo(() => {
    if (!blobUrl) return '';
    return buildEmulatorSrcDoc({
      core: playInfo.core,
      gameName: game.title,
      blobUrl
    });
  }, [blobUrl, playInfo.core, game.title]);

  const getEmulatorInstance = (): any => {
    try {
      return (iframeRef.current?.contentWindow as any)?.EJS_emulator || null;
    } catch {
      return null;
    }
  };

  const handleTogglePause = () => {
    const emu = getEmulatorInstance();
    if (!emu || typeof emu.togglePlaying !== 'function') {
      showNotice('error', 'Aguarde o jogo iniciar para pausar.');
      return;
    }
    emu.togglePlaying();
    const nextPaused = Boolean(emu.paused);
    setIsPaused(nextPaused);
    showNotice('success', nextPaused ? 'Jogo pausado.' : 'Jogo retomado.');
  };

  const handleRestart = () => {
    const emu = getEmulatorInstance();
    if (!emu?.gameManager?.restart) {
      showNotice('error', 'Aguarde o emulador carregar para reiniciar.');
      return;
    }
    emu.gameManager.restart();
    if (emu.paused && typeof emu.play === 'function') {
      emu.play();
    }
    setIsPaused(false);
    showNotice('success', 'Console reiniciado.');
  };

  const handleToggleMute = () => {
    const emu = getEmulatorInstance();
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (emu && typeof emu.setVolume === 'function') {
      emu.setVolume(nextMuted ? 0 : 1);
    }
  };

  const handleSaveState = async () => {
    const emu = getEmulatorInstance();
    if (!emu?.gameManager?.getState) {
      showNotice('error', 'Inicie o jogo antes de salvar o estado.');
      return;
    }
    try {
      const stateBytes = emu.gameManager.getState();
      if (!(stateBytes instanceof Uint8Array) || stateBytes.byteLength === 0) {
        throw new Error('Estado inválido.');
      }
      const meta = await saveRetroStateToBrowser({
        gameId: game.id,
        gameTitle: game.title,
        platform: playInfo.platformLabel,
        stateBytes
      });
      setSavedMeta(meta);
      showNotice('success', 'Save State salvo neste navegador!');
    } catch (err: any) {
      showNotice('error', err?.message || 'Não foi possível salvar agora.');
    }
  };

  const handleLoadState = async () => {
    const emu = getEmulatorInstance();
    if (!emu?.gameManager?.loadState) {
      showNotice('error', 'Inicie o jogo antes de carregar o save.');
      return;
    }
    const loaded = await loadRetroStateFromBrowser(game.id);
    if (!loaded) {
      showNotice('error', 'Nenhum Save State salvo encontrado para este jogo.');
      return;
    }
    emu.gameManager.loadState(loaded.stateBytes);
    setIsPaused(false);
    showNotice('success', 'Progresso carregado exatamente de onde você parou!');
  };

  const handleExportStateFile = () => {
    const emu = getEmulatorInstance();
    if (!emu?.gameManager?.getState) {
      showNotice('error', 'Inicie o jogo para exportar o arquivo de save.');
      return;
    }
    try {
      const stateBytes: Uint8Array = emu.gameManager.getState();
      const blob = new Blob([stateBytes.slice().buffer], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${game.slug || game.id}.state`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showNotice('success', 'Arquivo .state baixado para seu dispositivo!');
    } catch {
      showNotice('error', 'Falha ao exportar save.');
    }
  };

  const handleImportStateFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const emu = getEmulatorInstance();
    if (!emu?.gameManager?.loadState) {
      showNotice('error', 'Aguarde o jogo iniciar para importar um save.');
      return;
    }
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      emu.gameManager.loadState(buf);
      await saveRetroStateToBrowser({
        gameId: game.id,
        gameTitle: game.title,
        platform: playInfo.platformLabel,
        stateBytes: buf
      }).then(setSavedMeta);
      showNotice('success', 'Arquivo de save carregado!');
    } catch {
      showNotice('error', 'Arquivo .state incompatível.');
    }
  };

  const handleToggleFullscreen = async () => {
    if (!wrapperRef.current) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await wrapperRef.current.requestFullscreen();
      }
    } catch {
      // ignore
    }
  };

  const handleSubmitScore = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericScore = Number(scoreInput.replace(/[^\d]/g, ''));
    if (!Number.isFinite(numericScore) || numericScore <= 0) {
      showNotice('error', 'Informe uma pontuação maior que zero.');
      return;
    }

    setSubmittingScore(true);
    const unsentSeconds = Math.max(0, elapsedSeconds - lastSubmittedSecondsRef.current);
    const res = await submitRetroPlayData({
      gameId: game.id,
      gameTitle: game.title,
      playerName: playerName.trim() || 'Visitante',
      playerAvatar: isLoggedIn ? userProfile?.avatar : undefined,
      platform: playInfo.platformLabel,
      score: numericScore,
      durationSeconds: unsentSeconds,
      note: noteInput.trim(),
      isNewSession: !sessionRecordedRef.current
    });

    if (res.success) {
      sessionRecordedRef.current = true;
      lastSubmittedSecondsRef.current = elapsedSeconds;
      setScoreInput('');
      setNoteInput('');
      const refreshed = await fetchRetroRanking(game.id);
      setScores(refreshed.gameScores);
      onRankingUpdated?.();
      showNotice('success', 'Recorde registrado no Ranking!');
    } else {
      showNotice('error', res.error || 'Erro ao registrar pontuação.');
    }
    setSubmittingScore(false);
  };

  const pct =
    downloadProgress.total > 0
      ? Math.min(100, Math.round((downloadProgress.loaded / downloadProgress.total) * 100))
      : 0;

  return (
    <div
      ref={wrapperRef}
      className="rounded-2xl bg-slate-950 border border-slate-800 shadow-2xl overflow-hidden flex flex-col"
    >
      {/* 1. BARRA SUPERIOR DO PLAYER (CONTROLES REAIS) */}
      <div className="px-4 py-3 bg-slate-900/95 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-purple-600/20 border border-purple-500/40 flex items-center justify-center shrink-0">
            <Gamepad2 className="w-4 h-4 text-purple-300" />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-bold text-white truncate">{game.title}</h4>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>{playInfo.platformLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-300">
                <Clock className="w-3 h-3 text-purple-400" />
                {formatPlayDuration(elapsedSeconds)}
              </span>
              {isPaused && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-400 font-semibold">Pausado</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Botões de Ação */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleTogglePause}
            disabled={!emulatorReady}
            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white border border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isPaused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
            <span>{isPaused ? 'Retomar' : 'Pausar'}</span>
          </button>

          <button
            type="button"
            onClick={handleSaveState}
            disabled={!emulatorReady}
            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            title="Salvar ponto atual no navegador"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Salvar</span>
          </button>

          <button
            type="button"
            onClick={handleLoadState}
            disabled={!emulatorReady || !savedMeta}
            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            title={savedMeta ? `Carregar save de ${new Date(savedMeta.updatedAt).toLocaleString('pt-BR')}` : 'Nenhum save salvo ainda'}
          >
            <FolderOpen className="w-3.5 h-3.5 text-cyan-400" />
            <span>Carregar</span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            disabled={!emulatorReady}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
            title="Reiniciar console"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            disabled={!emulatorReady}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
            title={isMuted ? 'Ativar áudio' : 'Silenciar áudio'}
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={handleExportStateFile}
            disabled={!emulatorReady}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
            title="Exportar arquivo de save (.state)"
          >
            <Download className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={!emulatorReady}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
            title="Importar arquivo de save (.state)"
          >
            <Upload className="w-4 h-4" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".state,.sav,.srm"
            onChange={handleImportStateFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
            title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 transition-colors cursor-pointer"
            title="Fechar emulador"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Feedback Banner (Save / Pause / Error) */}
      {statusNotice && (
        <div
          className={`px-4 py-2 text-xs font-semibold flex items-center gap-2 border-b ${
            statusNotice.type === 'success'
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
              : 'bg-rose-500/10 text-rose-300 border-rose-500/25'
          }`}
        >
          {statusNotice.type === 'success' ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{statusNotice.text}</span>
        </div>
      )}

      {/* 2. TELA DO EMULADOR + RANKING LATERAL */}
      <div className="grid grid-cols-1 lg:grid-cols-3 bg-slate-950">
        {/* Área do Canvas / Iframe */}
        <div className="lg:col-span-2 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-800">
          <div className="relative w-full aspect-[4/3] min-h-[360px] bg-black flex items-center justify-center">
            {loadError ? (
              <div className="p-6 text-center space-y-3 max-w-md">
                <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
                <p className="text-sm font-bold text-white">ROM não encontrada automaticamente online</p>
                <p className="text-xs text-slate-400 leading-relaxed">{loadError}</p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => romInputRef.current?.click()}
                    className="px-4 py-2 rounded-lg text-xs font-black bg-purple-600 hover:bg-purple-500 text-white cursor-pointer flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Carregar ROM do PC</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                  >
                    Fechar Player
                  </button>
                </div>
                <input
                  ref={romInputRef}
                  type="file"
                  accept=".zip,.7z,.sfc,.smc,.gba,.gb,.gbc,.z64,.n64,.nes,.md,.bin,.gen,.sms,.gg,.pce,.nds"
                  onChange={handleLocalRomSelected}
                  className="hidden"
                />
              </div>
            ) : !blobUrl ? (
              <div className="p-6 text-center space-y-3 w-full max-w-sm">
                <RefreshCw className="w-7 h-7 text-purple-400 animate-spin mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-white">
                    Carregando cartucho ({resolvedInfo.sizeLabel})...
                  </p>
                  <p className="text-xs text-slate-400 font-mono tabular-nums">
                    {downloadProgress.total > 0
                      ? `${(downloadProgress.loaded / (1024 * 1024)).toFixed(2)} MB / ${(downloadProgress.total / (1024 * 1024)).toFixed(2)} MB (${pct}%)`
                      : 'Conectando ao acervo Internet Archive...'}
                  </p>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-purple-600 transition-all duration-150"
                    style={{ width: `${Math.max(8, pct)}%` }}
                  />
                </div>
              </div>
            ) : (
              <iframe
                ref={iframeRef}
                title={`Emulador ${game.title}`}
                srcDoc={srcDocHtml}
                allow="autoplay; fullscreen; gamepad"
                className="w-full h-full border-0 bg-black"
              />
            )}
          </div>

          {/* Controles + Info de Save */}
          <div className="px-4 py-2.5 bg-slate-900/70 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>{playInfo.controlsHint}</span>
            {savedMeta && (
              <span className="text-emerald-400 font-medium">
                Save local salvo ({new Date(savedMeta.updatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })})
              </span>
            )}
          </div>
        </div>

        {/* 3. PAINEL DE RANKING DE QUEM JOGOU + REGISTRAR PONTUAÇÃO */}
        <div className="flex flex-col bg-slate-900/40 max-h-[540px]">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              <h5 className="text-xs font-bold text-white">Ranking de Quem Jogou</h5>
            </div>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              {scores.length} {scores.length === 1 ? 'registro' : 'registros'}
            </span>
          </div>

          {/* Formulário rápido para registrar pontuação / fase */}
          <form onSubmit={handleSubmitScore} className="p-3.5 border-b border-slate-800 space-y-2.5">
            <p className="text-xs text-slate-300 font-medium">
              Registre sua pontuação ou conquista neste clássico:
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={playerName}
                onChange={e => setPlayerName(e.target.value)}
                maxLength={32}
                placeholder="Seu apelido"
                className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-purple-500"
              />
              <input
                type="text"
                inputMode="numeric"
                value={scoreInput}
                onChange={e => setScoreInput(e.target.value)}
                placeholder="Pontuação (ex: 48500)"
                className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white font-mono tabular-nums focus:outline-none focus:border-purple-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={noteInput}
                onChange={e => setNoteInput(e.target.value)}
                maxLength={80}
                placeholder="Nota opcional (ex: Zerado sem perder vida)"
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-purple-500"
              />
              <button
                type="submit"
                disabled={submittingScore}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submittingScore ? 'Salvando...' : 'Registrar'}</span>
              </button>
            </div>
          </form>

          {/* Lista de Recordes */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
            {loadingScores ? (
              <div className="p-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Carregando placar...</span>
              </div>
            ) : scores.length === 0 ? (
              <div className="p-6 text-center space-y-1">
                <p className="text-xs font-semibold text-slate-300">Nenhuma pontuação registrada ainda.</p>
                <p className="text-xs text-slate-500">Jogue acima e inaugure o 1º lugar deste jogo.</p>
              </div>
            ) : (
              scores.map((entry, idx) => (
                <div key={entry.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-6 text-center font-mono tabular-nums font-bold shrink-0 ${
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
                      <p className="font-semibold text-white truncate">{entry.playerName}</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {entry.note
                          ? `${entry.note} · ${formatPlayDuration(entry.durationSeconds)}`
                          : `${formatPlayDuration(entry.durationSeconds)} jogados · ${entry.sessionsCount}x`}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono tabular-nums font-bold text-amber-300">
                      {entry.score > 0 ? entry.score.toLocaleString('pt-BR') : 'Jogou'}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
