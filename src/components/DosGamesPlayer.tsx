import React, { useEffect, useRef, useState } from 'react';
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

interface DosInstance {
  stop?: () => Promise<void>;
  setFullScreen?: (full: boolean) => void;
}

declare global {
  interface Window {
    Dos?: (element: HTMLElement, options?: Record<string, any>) => DosInstance;
    __vortexJsDosPromise?: Promise<void>;
    __vortexJsDosScopedCss?: string;
  }
}

const JSDOS_CSS_URL = 'https://v8.js-dos.com/latest/js-dos.css';
const JSDOS_JS_URL = 'https://v8.js-dos.com/latest/js-dos.js';
const JSDOS_EMULATORS_PREFIX = 'https://v8.js-dos.com/latest/emulators/';
const JSDOS_CSS_STYLE_ID = 'vortex-jsdos-v8-css';
const JSDOS_SCOPE_CLASS = 'vortex-dos-scope';

let activePlayerMounts = 0;

/**
 * Isola todas as regras do js-dos.css dentro de `.vortex-dos-scope` para que
 * o Tailwind v3 / DaisyUI embutido no js-dos não sobrescreva o layout do site
 * nem oculte as propagandas laterais (`hidden xl:flex`).
 */
function scopeCss(css: string, scope: string): string {
  let out = '';
  let i = 0;
  const n = css.length;

  const skipComment = () => {
    const end = css.indexOf('*/', i + 2);
    i = end === -1 ? n : end + 2;
  };

  const readBalanced = (): string => {
    let depth = 1;
    const start = i;
    while (i < n && depth > 0) {
      const ch = css[i];
      if (ch === '/' && css[i + 1] === '*') {
        skipComment();
        continue;
      }
      if (ch === '"' || ch === "'") {
        const q = ch;
        i++;
        while (i < n && css[i] !== q) {
          if (css[i] === '\\') i++;
          i++;
        }
        i++;
        continue;
      }
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      i++;
    }
    return css.slice(start, i - 1);
  };

  const scopeSelectorList = (selStr: string): string => {
    const parts: string[] = [];
    let cur = '';
    let paren = 0;
    let brack = 0;
    for (let k = 0; k < selStr.length; k++) {
      const c = selStr[k];
      if (c === '(') paren++;
      else if (c === ')') paren--;
      else if (c === '[') brack++;
      else if (c === ']') brack--;
      if (c === ',' && paren === 0 && brack === 0) {
        parts.push(cur);
        cur = '';
      } else {
        cur += c;
      }
    }
    if (cur) parts.push(cur);

    return parts
      .map(raw => {
        const s = raw.trim();
        if (!s) return '';
        if (/^(html|body|:root|:host)$/i.test(s)) return scope;
        if (/^(html|body|:root|:host)(?=[\s.:#[>+~])/i.test(s)) {
          return s.replace(/^(html|body|:root|:host)/i, scope);
        }
        return `${scope} ${s}`;
      })
      .filter(Boolean)
      .join(',');
  };

  while (i < n) {
    if (css[i] === '/' && css[i + 1] === '*') {
      skipComment();
      continue;
    }
    if (/\s/.test(css[i])) {
      i++;
      continue;
    }
    const start = i;
    while (i < n && css[i] !== '{' && css[i] !== ';') {
      if (css[i] === '/' && css[i + 1] === '*') {
        skipComment();
        continue;
      }
      if (css[i] === '"' || css[i] === "'") {
        const q = css[i++];
        while (i < n && css[i] !== q) {
          if (css[i] === '\\') i++;
          i++;
        }
      }
      i++;
    }
    if (i >= n) break;
    const header = css.slice(start, i).trim();
    if (css[i] === ';') {
      out += `${header};`;
      i++;
      continue;
    }
    i++; // pula '{'
    const body = readBalanced();
    if (header.startsWith('@')) {
      if (/^@(media|supports|layer|container)\b/i.test(header)) {
        out += `${header}{${scopeCss(body, scope)}}`;
      } else {
        out += `${header}{${body}}`;
      }
    } else {
      out += `${scopeSelectorList(header)}{${body}}`;
    }
  }

  return out;
}

async function ensureScopedJsDosCss(): Promise<void> {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(JSDOS_CSS_STYLE_ID);
  if (existing && existing.tagName === 'STYLE') return;
  if (existing) existing.remove();

  try {
    if (!window.__vortexJsDosScopedCss) {
      const res = await fetch(JSDOS_CSS_URL);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rawCss = await res.text();
      window.__vortexJsDosScopedCss = scopeCss(rawCss, `.${JSDOS_SCOPE_CLASS}`);
    }
    if (activePlayerMounts <= 0) return;
    if (!document.getElementById(JSDOS_CSS_STYLE_ID)) {
      const style = document.createElement('style');
      style.id = JSDOS_CSS_STYLE_ID;
      style.textContent = window.__vortexJsDosScopedCss;
      document.head.appendChild(style);
    }
  } catch {
    // Fallback raro caso o fetch do CSS falhe: carrega o link normalmente e remove ao fechar o player
    if (activePlayerMounts <= 0) return;
    if (!document.getElementById(JSDOS_CSS_STYLE_ID)) {
      const link = document.createElement('link');
      link.id = JSDOS_CSS_STYLE_ID;
      link.rel = 'stylesheet';
      link.href = JSDOS_CSS_URL;
      document.head.appendChild(link);
    }
  }
}

function removeJsDosCss(): void {
  if (typeof document === 'undefined') return;
  const el = document.getElementById(JSDOS_CSS_STYLE_ID);
  if (el) el.remove();
}

function loadJsDosRuntime(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Emulador disponível apenas no navegador.'));
  }

  const cssPromise = ensureScopedJsDosCss();

  if (typeof window.Dos === 'function') {
    return cssPromise;
  }

  if (!window.__vortexJsDosPromise) {
    window.__vortexJsDosPromise = new Promise<void>((resolve, reject) => {
      const existingScript = document.getElementById('vortex-jsdos-v8-js') as HTMLScriptElement | null;
      if (existingScript) {
        if (typeof window.Dos === 'function') {
          resolve();
          return;
        }
        existingScript.addEventListener('load', () => resolve(), { once: true });
        existingScript.addEventListener(
          'error',
          () => {
            window.__vortexJsDosPromise = undefined;
            reject(new Error('Falha ao carregar motor js-dos v8.'));
          },
          { once: true }
        );
        return;
      }

      const script = document.createElement('script');
      script.id = 'vortex-jsdos-v8-js';
      script.src = JSDOS_JS_URL;
      script.async = true;
      script.onload = () => {
        if (typeof window.Dos === 'function') {
          resolve();
        } else {
          window.__vortexJsDosPromise = undefined;
          reject(new Error('Motor js-dos carregou sem inicializar window.Dos.'));
        }
      };
      script.onerror = () => {
        window.__vortexJsDosPromise = undefined;
        reject(new Error('Não foi possível baixar o emulador MS-DOS (js-dos).'));
      };
      document.head.appendChild(script);
    });
  }

  return Promise.all([cssPromise, window.__vortexJsDosPromise]).then(() => undefined);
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
  const dosContainerRef = useRef<HTMLDivElement | null>(null);
  const dosInstanceRef = useRef<DosInstance | null>(null);

  const [statusMessage, setStatusMessage] = useState<string>('Preparando emulador MS-DOS...');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [resolvedExternalUrl, setResolvedExternalUrl] = useState<string>(
    externalPlayUrl || `https://dos.games/${slug}/play`
  );
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  // Controla ciclo de vida do CSS do js-dos para nunca deixar resquícios ao sair do jogo
  useEffect(() => {
    activePlayerMounts++;
    return () => {
      activePlayerMounts = Math.max(0, activePlayerMounts - 1);
      if (activePlayerMounts === 0) {
        removeJsDosCss();
      }
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const cleanupInstance = async () => {
      const current = dosInstanceRef.current;
      dosInstanceRef.current = null;
      if (current?.stop) {
        try {
          await current.stop();
        } catch {
          // ignore cleanup failures
        }
      }
      if (dosContainerRef.current) {
        dosContainerRef.current.innerHTML = '';
      }
    };

    const bootEmulator = async () => {
      setIsLoading(true);
      setErrorMessage(null);
      setStatusMessage('Carregando motor DOSBox (WebAssembly)...');

      await cleanupInstance();

      try {
        const [, playInfoRes] = await Promise.all([
          loadJsDosRuntime(),
          fetch(`/api/dos-games?action=play-info&slug=${encodeURIComponent(slug)}`)
        ]);

        if (cancelled) return;

        if (!playInfoRes.ok) {
          const errJson = await playInfoRes.json().catch(() => ({}));
          throw new Error(errJson?.error || `Falha ao preparar jogo MS-DOS (HTTP ${playInfoRes.status}).`);
        }

        const playInfo = (await playInfoRes.json()) as DosPlayInfo;
        if (playInfo.externalPlayUrl) {
          setResolvedExternalUrl(playInfo.externalPlayUrl);
        }

        const mountEl = dosContainerRef.current;
        if (!mountEl || typeof window.Dos !== 'function') {
          throw new Error('Contêiner do emulador não está pronto.');
        }

        if (playInfo.mode === 'jsdos' && playInfo.jsdosEndpoint) {
          setStatusMessage('Conectando pacote MS-DOS e iniciando DOSBox...');
          const origin = window.location.origin;
          const jsdosUrl = `${origin}${playInfo.jsdosEndpoint}&origin=${encodeURIComponent(origin)}`;

          if (cancelled) return;
          dosInstanceRef.current = window.Dos(mountEl, {
            url: jsdosUrl,
            autoStart: true,
            autoSave: false,
            theme: 'dark',
            thinSidebar: true,
            pathPrefix: JSDOS_EMULATORS_PREFIX
          });
          setIsLoading(false);
          return;
        }

        setStatusMessage('Baixando arquivos do jogo MS-DOS (.zip)...');
        const [confRes, zipRes] = await Promise.all([
          fetch(playInfo.confEndpoint),
          fetch(`${playInfo.zipEndpoint}&inline=1`)
        ]);

        if (cancelled) return;

        if (!zipRes.ok) {
          throw new Error('Não foi possível baixar os arquivos deste jogo MS-DOS para execução interna.');
        }

        const [confText, zipBuf] = await Promise.all([
          confRes.ok
            ? confRes.text()
            : Promise.resolve('[dosbox]\nmachine=svga_s3\nmemsize=16\n\n[autoexec]\n@echo off\nmount c .\nc:\n'),
          zipRes.arrayBuffer()
        ]);

        if (cancelled) return;

        setStatusMessage('Inicializando DOSBox no navegador...');
        dosInstanceRef.current = window.Dos(mountEl, {
          dosboxConf: confText,
          initFs: new Uint8Array(zipBuf),
          autoStart: true,
          autoSave: false,
          theme: 'dark',
          thinSidebar: true,
          pathPrefix: JSDOS_EMULATORS_PREFIX
        });
        setIsLoading(false);
      } catch (err: any) {
        if (cancelled) return;
        setIsLoading(false);
        setErrorMessage(err?.message || 'Erro ao iniciar o emulador MS-DOS dentro do site.');
      }
    };

    void bootEmulator();

    return () => {
      cancelled = true;
      void cleanupInstance();
    };
  }, [slug, reloadNonce]);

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
      dosInstanceRef.current?.setFullScreen?.(!isFullscreen);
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

      {/* Emulator Canvas Area (CSS do js-dos isolado em .vortex-dos-scope) */}
      <div
        className={`relative w-full bg-black overflow-hidden ${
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

        <div ref={dosContainerRef} className={`${JSDOS_SCOPE_CLASS} w-full h-full`} />
      </div>
    </div>
  );
};
