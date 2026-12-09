import React, { useMemo, useState } from 'react';
import { X, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

const VERCEL_AD_IFRAME_DOC = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <base target="_blank">
  <style>
    * { box-sizing: border-box; }
    body, html {
      margin: 0;
      padding: 0;
      width: 160px;
      height: 600px;
      overflow: hidden;
      display: flex;
      justify-content: center;
      align-items: center;
      background: transparent;
      font-family: sans-serif;
    }
  </style>
</head>
<body>
  <script type="text/javascript">
    atOptions = {
      'key' : '3255af1a278f28d25015424fd6d0c3bc',
      'format' : 'iframe',
      'height' : 600,
      'width' : 160,
      'params' : {}
    };
  </script>
  <script type="text/javascript" src="https://www.highrevenueformat.com/3255af1a278f28d25015424fd6d0c3bc/invoke.js"></script>
</body>
</html>`;

const BLOGSPOT_AD_IFRAME_DOC = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <base target="_blank">
  <style>
    * { box-sizing: border-box; }
    body, html {
      margin: 0;
      padding: 0;
      width: 160px;
      height: 600px;
      overflow: hidden;
      display: flex;
      justify-content: center;
      align-items: center;
      background: transparent;
      font-family: sans-serif;
    }
  </style>
</head>
<body>
  <script data-cfasync="false" src="https://bauval.org/14/2522d11bee385a762f367748eaec5012"></script>
</body>
</html>`;

const SECONDARY_AD_IFRAME_DOC = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <base target="_blank">
  <style>
    * { box-sizing: border-box; }
    body, html {
      margin: 0;
      padding: 0;
      width: 160px;
      height: 600px;
      overflow: hidden;
      display: flex;
      justify-content: center;
      align-items: center;
      background: transparent;
      font-family: sans-serif;
    }
  </style>
</head>
<body>
  <script>
    atOptions = {
      'key' : 'a74bef41b368aea4a4e9a3b074a47825',
      'format' : 'iframe',
      'height' : 600,
      'width' : 160,
      'params' : {}
    };
  </script>
  <script data-cfasync="false" src="https://bauval.org/22/a74bef41b368aea4a4e9a3b074a47825"></script>
</body>
</html>`;

function isBlogspotHost(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase();
  return clean === 'box161torrent.blogspot.com' || clean.endsWith('.blogspot.com');
}

function detectBlogspotMirror(): boolean {
  if (typeof window === 'undefined') return false;

  try {
    const params = new URLSearchParams(window.location.search);
    const siteParam = (params.get('site') || params.get('origem') || '').trim().toLowerCase();
    if (siteParam === 'blogspot') return true;
    if (siteParam === 'vercel') return false;

    if (isBlogspotHost(window.location.hostname)) return true;

    const ancestors = window.location.ancestorOrigins;
    if (ancestors && ancestors.length > 0) {
      for (let i = 0; i < ancestors.length; i++) {
        try {
          if (isBlogspotHost(new URL(ancestors[i]).hostname)) return true;
        } catch {
          // ignore malformed origin
        }
      }
    }

    if (document.referrer) {
      try {
        if (isBlogspotHost(new URL(document.referrer).hostname)) return true;
      } catch {
        // ignore malformed referrer
      }
    }
  } catch {
    // ignore browser access errors
  }

  return false;
}

interface AdSlotCardProps {
  title: string;
  ariaLabel: string;
  srcDoc: string;
  accentClass: string;
  adLabel: string;
  closeLabel: string;
  sticky?: boolean;
  onClose: () => void;
}

const AdSlotCard: React.FC<AdSlotCardProps> = ({
  title,
  ariaLabel,
  srcDoc,
  accentClass,
  adLabel,
  closeLabel,
  sticky = false,
  onClose,
}) => (
  <aside
    className={`pointer-events-auto flex flex-col w-[162px] h-[630px] shrink-0 rounded-2xl overflow-hidden bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 shadow-xl backdrop-blur-md transition-all animate-fadeIn ${
      sticky ? 'sticky top-28' : ''
    }`}
    aria-label={ariaLabel}
  >
    {/* Header discreto com aviso e botão fechar */}
    <div className="flex items-center justify-between px-2.5 py-1 bg-slate-100 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 text-[10px] text-slate-500 dark:text-slate-400 font-bold shrink-0">
      <span className="flex items-center gap-1">
        <ShieldCheck className={`w-3 h-3 ${accentClass}`} />
        {adLabel}
      </span>
      <button
        onClick={onClose}
        className="hover:text-rose-500 p-0.5 rounded transition-colors cursor-pointer"
        title={closeLabel}
      >
        <X className="w-3 h-3" />
      </button>
    </div>

    {/* ÁREA DO ANÚNCIO (160x600 exatos dentro da borda de 1px) */}
    <div className="relative w-[160px] h-[600px] flex items-center justify-center bg-slate-950/90 overflow-hidden">
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none select-none z-0">
        <span className="text-[10px] uppercase tracking-widest font-bold text-slate-500">Espaço Parceiro</span>
        <span className="text-xs font-bold text-slate-400 mt-1">BOX161 TORRENT</span>
      </div>
      <iframe
        title={title}
        srcDoc={srcDoc}
        width="160"
        height="600"
        className="relative z-10 border-0 overflow-hidden"
        scrolling="no"
        loading="lazy"
        sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-popups-to-escape-sandbox"
      />
    </div>
  </aside>
);

export const SidebarBanners: React.FC = () => {
  const [showLeftTop, setShowLeftTop] = useState(true);
  const [showLeftBottom, setShowLeftBottom] = useState(true);
  const [showRightTop, setShowRightTop] = useState(true);
  const [showRightBottom, setShowRightBottom] = useState(true);
  const { t } = useLanguage();

  const isBlogspot = useMemo(() => detectBlogspotMirror(), []);
  const topAdIframeDoc = isBlogspot ? BLOGSPOT_AD_IFRAME_DOC : VERCEL_AD_IFRAME_DOC;
  const adLabel = t('banner.ad', 'Anúncio');
  const closeLabel = t('banner.close', 'Ocultar este anúncio');

  return (
    <>
      {/* TRILHO LATERAL ESQUERDO (2x Skyscraper 160x600) */}
      {(showLeftTop || showLeftBottom) && (
        <div className="absolute left-1 top-6 bottom-6 z-30 hidden xl:flex flex-col gap-4 w-[162px] pointer-events-none">
          {showLeftTop && (
            <AdSlotCard
              title="Adsterra Ad Left Top"
              ariaLabel="Espaço de Publicidade Lateral Esquerda Superior"
              srcDoc={topAdIframeDoc}
              accentClass="text-cyan-500"
              adLabel={adLabel}
              closeLabel={closeLabel}
              onClose={() => setShowLeftTop(false)}
            />
          )}
          {showLeftBottom && (
            <AdSlotCard
              title="Partner Ad Left Bottom"
              ariaLabel="Espaço de Publicidade Lateral Esquerda Inferior"
              srcDoc={SECONDARY_AD_IFRAME_DOC}
              accentClass="text-cyan-500"
              adLabel={adLabel}
              closeLabel={closeLabel}
              sticky
              onClose={() => setShowLeftBottom(false)}
            />
          )}
        </div>
      )}

      {/* TRILHO LATERAL DIREITO (2x Skyscraper 160x600) */}
      {(showRightTop || showRightBottom) && (
        <div className="absolute right-1 top-6 bottom-6 z-30 hidden xl:flex flex-col gap-4 w-[162px] pointer-events-none">
          {showRightTop && (
            <AdSlotCard
              title="Adsterra Ad Right Top"
              ariaLabel="Espaço de Publicidade Lateral Direita Superior"
              srcDoc={topAdIframeDoc}
              accentClass="text-indigo-500"
              adLabel={adLabel}
              closeLabel={closeLabel}
              onClose={() => setShowRightTop(false)}
            />
          )}
          {showRightBottom && (
            <AdSlotCard
              title="Partner Ad Right Bottom"
              ariaLabel="Espaço de Publicidade Lateral Direita Inferior"
              srcDoc={SECONDARY_AD_IFRAME_DOC}
              accentClass="text-indigo-500"
              adLabel={adLabel}
              closeLabel={closeLabel}
              sticky
              onClose={() => setShowRightBottom(false)}
            />
          )}
        </div>
      )}
    </>
  );
};
