import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  X,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
  Gamepad2
} from 'lucide-react';

interface DosPlayInfo {
  slug: string;
  mode: 'jsdos' | 'zip';
  jsdosPath: string | null;
  jsdosEndpoint: string | null;
  zipEndpoint: string;
  confEndpoint: string;
  externalPlayUrl: string;
}

const JSDOS_CSS_URL = 'https://v8.js-dos.com/latest/js-dos.css';
const JSDOS_JS_URL = 'https://v8.js-dos.com/latest/js-dos.js';
const JSDOS_EMULATORS_PREFIX = 'https://v8.js-dos.com/latest/emulators/';

function safeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function buildIsolatedPlayerSrcDoc(playInfo: DosPlayInfo, origin: string): string {
  const safeOrigin = /^https?:\/\//i.test(origin) ? origin.replace(/\/+$/, '') : '';
  const jsdosUrl =
    playInfo.mode === 'jsdos' && playInfo.jsdosEndpoint
      ? `${safeOrigin}${playInfo.jsdosEndpoint}&origin=${encodeURIComponent(safeOrigin)}`
      : null;
  const confUrl = `${safeOrigin}${playInfo.confEndpoint}`;
  const zipUrl = `${safeOrigin}${playInfo.zipEndpoint}&inline=1`;

  const configJson = safeJsonForScript({
    mode: playInfo.mode,
    jsdosUrl,
    confUrl,
    zipUrl,
    emulatorsPrefix: JSDOS_EMULATORS_PREFIX
  });

  const baseTag = safeOrigin
    ? `<base href="${safeOrigin.replace(/"/g, '&quot;')}/">`
    : '';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  ${baseTag}
  <link rel="stylesheet" href="${JSDOS_CSS_URL}" crossorigin="anonymous">
  <style>
    html, body, #dos-root {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #000;
    }
  </style>
</head>
<body>
  <div id="dos-root"></div>
  <script src="${JSDOS_JS_URL}" crossorigin="anonymous"></script>
  <script>
    (function () {
      var cfg = ${configJson};
      var dosInstance = null;

      function notify(type, message) {
        try {
          window.parent.postMessage({ source: 'vortex-dos-player', type: type, message: message || '' }, '*');
        } catch (e) {}
      }

      window.addEventListener('beforeunload', function () {
        try {
          if (dosInstance && typeof dosInstance.stop === 'function') {
            dosInstance.stop();
          }
        } catch (e) {}
      });

      async function boot() {
        try {
          var mountEl = document.getElementById('dos-root');
          if (!mountEl || typeof window.Dos !== 'function') {
            throw new Error('Motor js-dos não foi inicializado corretamente.');
          }

          if (cfg.mode === 'jsdos' && cfg.jsdosUrl) {
            notify('status', 'Conectando pacote MS-DOS e iniciando DOSBox...');
            dosInstance = window.Dos(mountEl, {
              url: cfg.jsdosUrl,
              autoStart: true,
              autoSave: false,
              theme: 'dark',
              thinSidebar: true,
              pathPrefix: cfg.emulatorsPrefix
            });
            notify('ready');
            return;
          }

          notify('status', 'Baixando arquivos do jogo MS-DOS (.zip)...');
          var responses = await Promise.all([
            fetch(cfg.confUrl),
            fetch(cfg.zipUrl)
          ]);
          var confRes = responses[0];
          var zipRes = responses[1];

          if (!zipRes.ok) {
            throw new Error('Não foi possível baixar os arquivos deste jogo MS-DOS para execução interna.');
          }

          var confText = confRes.ok
            ? await confRes.text()
            : '[dosbox]\\nmachine=svga_s3\\nmemsize=16\\n\\n[autoexec]\\n@echo off\\nmount c .\\nc:\\n';
          var zipBuf = await zipRes.arrayBuffer();

          notify('status', 'Inicializando DOSBox no navegador...');
          dosInstance = window.Dos(mountEl, {
            dosboxConf: confText,
            initFs: new Uint8Array(zipBuf),
            autoStart: true,
            autoSave: false,
            theme: 'dark',
            thinSidebar: true,
            pathPrefix: cfg.emulatorsPrefix
          });
          notify('ready');
        } catch (err) {
          notify('error', (err && err.message) || 'Erro ao iniciar o emulador MS-DOS.');
        }
      }

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
      } else {
        boot();
      }
    })();
  </script>
</body>
</html>`;
}

interface DosGamesPlayerProps {
  slug: string;
  gameTitle: string;
  externalPlayUrl?: string;
  onClose: () => void;
}

export const DosGamesPlayer: React.FC<DosGamesPlayerProps> = ({
  slug,
  gameTitle,
  externalPlayUrl,
  onClose
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const [statusMessage, setStatusMessage] = useState<string>('Preparando emulador MS-DOS...');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [playInfo, setPlayInfo] = useState<DosPlayInfo | null>(null);
  const [resolvedExternalUrl, setResolvedExternalUrl] = useState<string>(
    externalPlayUrl || `https://dos.games/${slug}/play`
  );
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  // Remove qualquer CSS global legado do js-dos que pudesse conflitar com Tailwind / banners laterais
  useEffect(() => {
    const legacyCss = document.getElementById('vortex-jsdos-v8-css');
    if (legacyCss) {
      legacyCss.remove();
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Escuta status/ready/error enviados exclusivamente pelo iframe isolado do emulador
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const data = event.data;
      if (!data || data.source !== 'vortex-dos-player') return;

      if (data.type === 'status' && typeof data.message === 'string') {
        setStatusMessage(data.message);
      } else if (data.type === 'ready') {
        setIsLoading(false);
        setErrorMessage(null);
      } else if (data.type === 'error') {
        setIsLoading(false);
        setErrorMessage(
          typeof data.message === 'string' && data.message
            ? data.message
            : 'Erro ao iniciar o emulador MS-DOS dentro do site.'
        );
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Busca metadados do jogo no backend antes de montar o iframe isolado
  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setErrorMessage(null);
    setPlayInfo(null);
    setStatusMessage('Preparando emulador MS-DOS...');

    const fetchPlayInfo = async () => {
      try {
        const res = await fetch(`/api/dos-games?action=play-info&slug=${encodeURIComponent(slug)}`);
        if (cancelled) return;
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson?.error || `Falha ao preparar jogo MS-DOS (HTTP ${res.status}).`);
        }
        const info = (await res.json()) as DosPlayInfo;
        if (cancelled) return;
        if (info.externalPlayUrl) {
          setResolvedExternalUrl(info.externalPlayUrl);
        }
        setStatusMessage('Carregando motor DOSBox (WebAssembly)...');
        setPlayInfo(info);
      } catch (err: any) {
        if (cancelled) return;
        setIsLoading(false);
        setErrorMessage(err?.message || 'Erro ao iniciar o emulador MS-DOS dentro do site.');
      }
    };

    void fetchPlayInfo();
    return () => {
      cancelled = true;
    };
  }, [slug, reloadNonce]);

  const playerSrcDoc = useMemo(() => {
    if (!playInfo || typeof window === 'undefined') return null;
    return buildIsolatedPlayerSrcDoc(playInfo, window.location.origin);
  }, [playInfo]);

  const handleToggleFullscreen = async () => {
    const target = wrapperRef.current;
    if (!target) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await target.requestFullscreen();
      }
    } catch {
      // fallback ignorado caso navegador bloqueie fullscreen
    }
  };

  const handleClose = async () => {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // ignore
      }
    }
    onClose();
  };

  return (
    <div
      ref={wrapperRef}
      className="w-full rounded-2xl bg-slate-950 border-2 border-amber-400/60 shadow-2xl overflow-hidden animate-fadeIn flex flex-col"
    >
      {/* Top Player Control Bar */}
      <div className="px-4 py-3 bg-slate-900/95 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-1.5 rounded-lg bg-amber-400/20 border border-amber-400/40 text-amber-300 shrink-0">
            <Gamepad2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-black text-white truncate">
                {gameTitle}
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-amber-400 text-slate-950 shrink-0">
                MS-DOS • NO SITE
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              Clique na tela do jogo para capturar teclado/mouse • ESC libera o cursor
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setReloadNonce(n => n + 1)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition-all cursor-pointer"
            title="Reiniciar emulador"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reiniciar</span>
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 text-xs font-bold transition-all cursor-pointer"
            title={isFullscreen ? 'Sair da tela cheia' : 'Expandir em tela cheia'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Reduzir' : 'Tela Cheia'}</span>
          </button>

          <a
            href={resolvedExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-bold transition-all"
            title="Abrir em nova aba no dos.games"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden md:inline">dos.games</span>
          </a>

          <button
            type="button"
            onClick={handleClose}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/40 text-xs font-bold transition-all cursor-pointer"
            title="Fechar emulador"
          >
            <X className="w-3.5 h-3.5" />
            <span>Fechar</span>
          </button>
        </div>
      </div>

      {/* Emulator Canvas Area (100% isolado em iframe para o CSS do js-dos não alterar o site nem ocultar banners) */}
      <div
        className={`relative w-full bg-black ${
          isFullscreen ? 'flex-1 min-h-0' : 'h-[460px] sm:h-[560px] lg:h-[620px]'
        }`}
      >
        {isLoading && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-slate-950/95 text-center px-6">
            <RefreshCw className="w-8 h-8 text-amber-400 animate-spin" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-white">{statusMessage}</p>
              <p className="text-xs text-slate-400">
                Jogos maiores com áudio/CD podem levar alguns segundos para carregar os dados iniciais.
              </p>
            </div>
          </div>
        )}

        {errorMessage && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-slate-950/95 text-center px-6">
            <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-400">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div className="space-y-1 max-w-md">
              <p className="text-sm font-bold text-white">Não foi possível iniciar o emulador aqui dentro</p>
              <p className="text-xs text-slate-400">{errorMessage}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setReloadNonce(n => n + 1)}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer"
              >
                Tentar Novamente
              </button>
              <a
                href={resolvedExternalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 text-xs font-bold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir direto no dos.games</span>
              </a>
            </div>
          </div>
        )}

        {playerSrcDoc && (
          <iframe
            key={`${slug}-${reloadNonce}`}
            ref={iframeRef}
            title={`MS-DOS Player - ${gameTitle}`}
            srcDoc={playerSrcDoc}
            className="w-full h-full border-0 block bg-black"
            allow="autoplay; fullscreen; gamepad; pointer-lock"
            allowFullScreen
          />
        )}
      </div>
    </div>
  );
};
