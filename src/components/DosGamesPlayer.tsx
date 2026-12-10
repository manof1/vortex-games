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
import {
  composeJsdosBlob,
  downloadDosZipWithChunkFallback
} from '../utils/jsdosComposer';

interface DosPlayInfo {
  slug: string;
  mode: 'jsdos' | 'compose-jsdos';
  jsdosPath: string | null;
  jsdosEndpoint: string | null;
  zipEndpoint: string;
  confEndpoint: string;
  controlsEndpoint?: string | null;
  bundleSizeBytes?: number | null;
  runtimeKind?: string;
  backend?: string;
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
    __vortexOrigFetch?: typeof window.fetch;
    __vortexEmuWasmCache?: Map<string, Promise<ArrayBuffer>>;
  }
}

const JSDOS_CSS_URL = '/api/dos-games?action=emu&file=js-dos.css';
const JSDOS_JS_URL = '/api/dos-games?action=emu&file=js-dos.js';
const JSDOS_EMULATORS_PREFIX = '/api/dos-games?action=emu&file=emulators/';
const JSDOS_CSS_STYLE_ID = 'vortex-jsdos-v8-css';
const JSDOS_JS_SCRIPT_ID = 'vortex-jsdos-v8-js';
const JSDOS_SCOPE_CLASS = 'vortex-dos-scope';
const EMU_WASM_SINGLE_LIMIT = 3 * 1024 * 1024;
const EMU_WASM_CHUNK_SIZE = 2560 * 1024;

function installEmuWasmChunkFetch(): void {
  if (typeof window === 'undefined' || window.__vortexOrigFetch) return;
  const origFetch = window.fetch.bind(window);
  window.__vortexOrigFetch = origFetch;
  if (!window.__vortexEmuWasmCache) {
    window.__vortexEmuWasmCache = new Map<string, Promise<ArrayBuffer>>();
  }

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();

    if (method === 'GET' && rawUrl.includes('/api/dos-games')) {
      let parsed: URL | null = null;
      try {
        parsed = new URL(rawUrl, window.location.origin);
      } catch {
        parsed = null;
      }

      const action = parsed?.searchParams.get('action');
      const file = parsed?.searchParams.get('file') || '';
      const hasRangeParams = parsed?.searchParams.has('start') || parsed?.searchParams.has('end');

      if (parsed && action === 'emu' && file.endsWith('.wasm') && !hasRangeParams) {
        const cache = window.__vortexEmuWasmCache!;
        let bufPromise = cache.get(file);

        if (!bufPromise) {
          const baseTarget = parsed.toString();
          bufPromise = (async () => {
            const headRes = await origFetch(baseTarget, { method: 'HEAD' });
            const totalBytes = Number(headRes.headers.get('content-length') || 0);

            if (headRes.ok && totalBytes > EMU_WASM_SINGLE_LIMIT) {
              const ranges: Array<{ start: number; end: number }> = [];
              for (let s = 0; s < totalBytes; s += EMU_WASM_CHUNK_SIZE) {
                ranges.push({
                  start: s,
                  end: Math.min(totalBytes - 1, s + EMU_WASM_CHUNK_SIZE - 1)
                });
              }
              const merged = new Uint8Array(totalBytes);
              let nextIdx = 0;
              const workers = Math.min(3, ranges.length);
              const runWorker = async () => {
                while (nextIdx < ranges.length) {
                  const r = ranges[nextIdx++];
                  const sliceRes = await origFetch(`${baseTarget}&start=${r.start}&end=${r.end}`);
                  if (!sliceRes.ok) {
                    throw new Error(`HTTP ${sliceRes.status} ao baixar WebAssembly (${file})`);
                  }
                  const part = new Uint8Array(await sliceRes.arrayBuffer());
                  merged.set(part, r.start);
                }
              };
              await Promise.all(Array.from({ length: workers }, () => runWorker()));
              return merged.buffer;
            }

            const directRes = await origFetch(baseTarget);
            if (!directRes.ok) {
              throw new Error(`HTTP ${directRes.status} ao baixar WebAssembly (${file})`);
            }
            return await directRes.arrayBuffer();
          })().catch(err => {
            cache.delete(file);
            throw err;
          });

          cache.set(file, bufPromise);
        }

        const buffer = await bufPromise;
        return new Response(buffer.slice(0), {
          status: 200,
          headers: {
            'Content-Type': 'application/wasm',
            'Content-Length': String(buffer.byteLength)
          }
        });
      }
    }

    return origFetch(input, init);
  };
}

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
      const res = await fetch(JSDOS_CSS_URL, { signal: AbortSignal.timeout(12000) });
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

function loadJsDosScript(): Promise<void> {
  if (typeof window.Dos === 'function') {
    return Promise.resolve();
  }

  if (window.__vortexJsDosPromise) {
    return window.__vortexJsDosPromise;
  }

  window.__vortexJsDosPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.getElementById(JSDOS_JS_SCRIPT_ID) as HTMLScriptElement | null;
    if (existingScript) {
      existingScript.remove();
    }

    let settled = false;
    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      window.__vortexJsDosPromise = undefined;
      reject(new Error('Tempo esgotado ao baixar motor js-dos v8 (CDN). Tente novamente.'));
    }, 20000);

    const script = document.createElement('script');
    script.id = JSDOS_JS_SCRIPT_ID;
    script.src = JSDOS_JS_URL;
    script.async = true;
    script.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      if (typeof window.Dos === 'function') {
        resolve();
      } else {
        window.__vortexJsDosPromise = undefined;
        reject(new Error('Motor js-dos carregou sem inicializar window.Dos.'));
      }
    };
    script.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      window.__vortexJsDosPromise = undefined;
      reject(new Error('Não foi possível baixar o motor MS-DOS (js-dos v8).'));
    };
    document.head.appendChild(script);
  });

  return window.__vortexJsDosPromise;
}

async function loadJsDosRuntime(): Promise<void> {
  if (typeof window === 'undefined') {
    throw new Error('Emulador disponível apenas no navegador.');
  }
  installEmuWasmChunkFetch();
  await Promise.all([ensureScopedJsDosCss(), loadJsDosScript()]);
}

function formatMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
  const blobUrlRef = useRef<string | null>(null);

  const [statusMessage, setStatusMessage] = useState<string>('Preparando emulador MS-DOS...');
  const [downloadPercent, setDownloadPercent] = useState<number | null>(null);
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
    const abortController = new AbortController();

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
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
      if (dosContainerRef.current) {
        dosContainerRef.current.innerHTML = '';
        dosContainerRef.current.className = 'w-full h-full';
      }
    };

    const bootEmulator = async () => {
      setIsLoading(true);
      setErrorMessage(null);
      setDownloadPercent(null);
      setStatusMessage('Carregando motor DOSBox (WebAssembly)...');

      await cleanupInstance();
      if (cancelled) return;

      try {
        const [, playInfoRes] = await Promise.all([
          loadJsDosRuntime(),
          fetch(`/api/dos-games?action=play-info&slug=${encodeURIComponent(slug)}`, {
            signal: abortController.signal
          })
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

        const origin = window.location.origin;
        const selectedBackend = playInfo.backend || 'dosboxX';
        let bundleUrlToBoot = '';

        if (playInfo.mode === 'jsdos' && playInfo.jsdosEndpoint) {
          setStatusMessage('Conectando pacote original (.jsdos) do jogo...');
          bundleUrlToBoot = `${origin}${playInfo.jsdosEndpoint}&origin=${encodeURIComponent(origin)}`;
        } else {
          setStatusMessage('Baixando arquivos originais do jogo (.zip)...');

          const controlsPromise = playInfo.controlsEndpoint
            ? fetch(playInfo.controlsEndpoint, { signal: abortController.signal })
                .then(r => (r.ok ? r.json() : null))
                .catch(() => null)
            : Promise.resolve(null);

          const confPromise = fetch(
            `${playInfo.confEndpoint}&origin=${encodeURIComponent(origin)}`,
            { signal: abortController.signal }
          ).then(r =>
            r.ok
              ? r.text()
              : '[dosbox]\nmachine=svga_s3\nmemsize=16\n\n[autoexec]\n@echo off\nmount c .\nc:\n'
          );

          const zipPromise = downloadDosZipWithChunkFallback(
            playInfo.zipEndpoint,
            playInfo.bundleSizeBytes ?? null,
            progress => {
              if (cancelled) return;
              setDownloadPercent(progress.percent);
              if (progress.totalBytes > 0) {
                setStatusMessage(
                  `Baixando pacote original do jogo... ${progress.percent}% (${formatMb(progress.loadedBytes)} / ${formatMb(progress.totalBytes)})`
                );
              }
            },
            abortController.signal
          );

          const [zipBytes, confText, controlsData] = await Promise.all([
            zipPromise,
            confPromise,
            controlsPromise
          ]);

          if (cancelled) return;

          setDownloadPercent(null);
          setStatusMessage('Montando pacote original (.jsdos)...');

          const sockdriveProxyPrefix = `${origin}/api/dos-games?action=sockdrive&slug=${encodeURIComponent(slug)}&subpath=`;
          const jsdosBlob = composeJsdosBlob({
            zipBytes,
            dosboxConf: confText,
            controls: controlsData,
            backend: selectedBackend,
            sockdriveProxyPrefix
          });

          bundleUrlToBoot = URL.createObjectURL(jsdosBlob);
          blobUrlRef.current = bundleUrlToBoot;
        }

        if (cancelled) return;

        setStatusMessage('Iniciando DOSBox no formato original...');
        dosInstanceRef.current = window.Dos(mountEl, {
          url: bundleUrlToBoot,
          pathPrefix: JSDOS_EMULATORS_PREFIX,
          backend: selectedBackend,
          kiosk: false,
          thinSidebar: false,
          autoStart: true,
          autoSave: false,
          workerThread: true,
          offscreenCanvas: true,
          renderAspect: 'AsIs',
          imageRendering: 'pixelated',
          theme: 'dark',
          noCloud: true,
          confirmLeave: false,
          onEvent: (event: string, arg: any) => {
            if (cancelled) return;
            if (event === 'emu-error' || event === 'bnd-error' || event === 'error') {
              const detail = typeof arg === 'string' ? arg : arg?.message;
              setErrorMessage(detail || 'Erro interno ao executar o emulador DOSBox.');
              setIsLoading(false);
            }
          }
        });

        // O js-dos v8 renderiza sua própria barra/tela nativa dentro do mountEl assim que é montado
        setIsLoading(false);
      } catch (err: any) {
        if (cancelled || abortController.signal.aborted) return;
        setIsLoading(false);
        setDownloadPercent(null);
        setErrorMessage(err?.message || 'Erro ao iniciar o emulador MS-DOS dentro do site.');
      }
    };

    void bootEmulator();

    return () => {
      cancelled = true;
      abortController.abort();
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
                MS-DOS • FORMATO ORIGINAL (.JSDOS)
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

      {/* Emulator Canvas Area (CSS do js-dos isolado em .vortex-dos-scope ao redor do contêiner jsdos-rso) */}
      <div
        className={`relative w-full bg-black overflow-hidden ${
          isFullscreen ? 'flex-1 min-h-0' : 'h-[480px] sm:h-[580px] lg:h-[640px]'
        }`}
      >
        {isLoading && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-slate-950/95 text-center px-6">
            <RefreshCw className="w-8 h-8 text-amber-400 animate-spin" />
            <div className="space-y-2 w-full max-w-sm">
              <p className="text-sm font-bold text-white">{statusMessage}</p>
              {downloadPercent !== null && (
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden border border-slate-700">
                  <div
                    className="h-full bg-amber-400 transition-all duration-200"
                    style={{ width: `${Math.max(4, Math.min(100, downloadPercent))}%` }}
                  />
                </div>
              )}
              <p className="text-xs text-slate-400">
                Jogos maiores com áudio/CD podem levar alguns segundos para montar o pacote .jsdos original.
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

        <div className={`${JSDOS_SCOPE_CLASS} w-full h-full`}>
          <div ref={dosContainerRef} className="w-full h-full" />
        </div>
      </div>
    </div>
  );
};
