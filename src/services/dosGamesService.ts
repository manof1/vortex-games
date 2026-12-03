import { Game, DownloadLink } from '../types';
import { getImdbRating } from '../utils/ratingUtils';
import { getGameCover, getGameBanner } from '../utils/imageUtils';

export interface DosGameCatalogEntry {
  slug: string;
  title: string;
  coverUrl: string;
  releaseYear: number;
  genre: string;
  playUrl: string;
  detailUrl: string;
  description?: string;
  developer?: string;
  publisher?: string;
  screenshots?: string[];
  isPlayable?: boolean;
  bundleDownloadPath?: string | null;
  bundleSizeLabel?: string;
}

export function mapDosGenreToPortal(rawGenre: string): string[] {
  const low = (rawGenre || '').toLowerCase();
  const mapped = new Set<string>();

  if (low.includes('action') || low.includes('arcade') || low.includes('beat')) mapped.add('Ação');
  if (low.includes('adventure')) mapped.add('Aventura');
  if (low.includes('role-playing') || low.includes('rpg')) mapped.add('RPG');
  if (low.includes('strategy') || low.includes('tactics') || low.includes('puzzle')) mapped.add('Estratégia');
  if (low.includes('racing') || low.includes('driving')) mapped.add('Corrida');
  if (low.includes('simulation') || low.includes('educational')) mapped.add('Simulação');
  if (low.includes('shooter') || low.includes('fps')) mapped.add('FPS');
  if (low.includes('horror')) mapped.add('Terror');
  if (low.includes('sport')) mapped.add('Esportes');

  if (mapped.size === 0) {
    mapped.add('Ação');
    mapped.add('Aventura');
  }
  return Array.from(mapped);
}

export function convertDosGameToPortalGame(entry: DosGameCatalogEntry): Game {
  const slugClean = entry.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  const titleClean = (entry.title || slugClean.replace(/-/g, ' ')).trim().slice(0, 100);
  const year = entry.releaseYear || 1993;
  const genres = mapDosGenreToPortal(entry.genre);
  const sizeLabel = entry.bundleSizeLabel || '2.5 MB';

  const coverUrl = entry.coverUrl || getGameCover({ title: titleClean, genres });
  const screenshots = Array.isArray(entry.screenshots) && entry.screenshots.length > 0
    ? entry.screenshots
    : [coverUrl];
  const bannerUrl = screenshots[0] || getGameBanner({ title: titleClean, coverUrl, genres });

  const description = (entry.description || '').trim() ||
    `${titleClean} (${year}) é um clássico preservado do MS-DOS disponível através da coleção dos.games. Jogue instantaneamente no navegador ou baixe o pacote original em .ZIP compatível com DOSBox, DOSBox-X e RetroArch.`;
  const shortDescription = description.length > 185 ? `${description.slice(0, 182)}...` : description;

  const isPlayable = entry.isPlayable !== false;
  const downloadLinks: DownloadLink[] = [
    {
      id: `dl-dos-play-${slugClean}`,
      type: 'direct',
      format: 'dos_play',
      platform: 'MS-DOS',
      label: `Jogar Online no Navegador (DOSBox · dos.games)`,
      url: entry.playUrl || `https://dos.games/${slugClean}/play`,
      size: 'Instantâneo (Web)',
      hostName: 'dos.games (Online)',
      firmware: 'Navegador / DOSBox Web'
    }
  ];

  if (isPlayable) {
    downloadLinks.push({
      id: `dl-dos-zip-${slugClean}`,
      type: 'direct',
      format: 'dos_zip',
      platform: 'MS-DOS',
      label: `Baixar Pacote MS-DOS (.zip · DOSBox Offline)`,
      url: entry.bundleDownloadPath || `/api/dos-games?action=bundle&slug=${encodeURIComponent(slugClean)}`,
      size: sizeLabel,
      hostName: 'dos.games (.zip)',
      firmware: 'DOSBox / DOSBox-X / RetroArch'
    });
  }

  return {
    id: `dos-${slugClean.slice(0, 48)}`,
    title: titleClean,
    slug: `${slugClean.slice(0, 80)}-dos`,
    coverUrl,
    bannerUrl,
    shortDescription,
    description,
    genres,
    categories: ['DosGames', 'MS-DOS', 'Retrô & Clássicos'],
    releaseYear: year,
    releaseDate: String(year),
    developer: entry.developer || 'Clássico MS-DOS',
    publisher: entry.publisher || 'dos.games Archive',
    repackInfo: {
      repacker: 'dos.games (MS-DOS)',
      version: 'MS-DOS Original + DOSBox',
      repackSize: sizeLabel,
      originalSize: sizeLabel,
      crackStatus: 'DRM Free',
      crackGroup: 'dos.games Preservation'
    },
    downloadLinks,
    systemRequirements: {
      minimum: {
        os: 'Qualquer Navegador Moderno ou Windows / Linux / Android (DOSBox)',
        processor: 'Intel 386 / 486 (Emulado via DOSBox)',
        memory: '16 MB RAM',
        graphics: 'VGA / SVGA (Emulado)',
        storage: `${sizeLabel} livres`,
        directx: 'DOSBox / WebAssembly'
      },
      recommended: {
        os: 'Windows 10/11, macOS, Linux ou Celular (Browser / DOSBox-X)',
        processor: 'Dual-Core 1.5 GHz+',
        memory: '2 GB RAM',
        graphics: 'Aceleração OpenGL / WebGL',
        storage: `${sizeLabel} livres`,
        directx: 'DOSBox-X / RetroArch Core'
      }
    },
    rating: 0,
    imdbRating: getImdbRating({ title: titleClean }),
    totalVotes: 0,
    screenshots,
    tags: ['MS-DOS', 'DOSBox', 'Retrô', 'Jogar Online', 'DosGames', ...genres.slice(0, 2)],
    downloadsCount: 0,
    viewsCount: 0,
    createdAt: new Date(Date.UTC(Math.max(1985, Math.min(2005, year)), 0, 1)).toISOString(),
    isFeatured: false,
    isTrending: false,
    hasPcTorrent: false,
    hasPkgFormat: false,
    hasPtBrAudio: false,
    hasPtBrSubs: false,
    platform: 'MS-DOS',
    sourceOrigin: 'DosGames',
    originalTrackerUrl: entry.detailUrl || `https://dos.games/${slugClean}`,
    languages: ['Inglês (Clássico MS-DOS)'],
    installNotes:
      '1) Para jogar imediatamente sem baixar nada, clique em "Jogar Online no Navegador (dos.games)".\n' +
      '2) Para jogar offline no PC ou celular, baixe o pacote .ZIP MS-DOS e abra diretamente no DOSBox, DOSBox-X ou RetroArch (Core DOSBox-Pure).'
  };
}

const VERIFIED_DOSGAMES_PRESETS: DosGameCatalogEntry[] = [
  {
    slug: 'doom',
    title: 'DOOM',
    coverUrl: 'https://dos.games/uploads/admin/cover/d9c5439b76f7292f/ef58f7ffe086514aa0164c7fc4f6cea8.png',
    releaseYear: 1993,
    genre: 'Action',
    developer: 'id Software, Inc.',
    publisher: 'id Software, Inc.',
    playUrl: 'https://dos.games/doom/play',
    detailUrl: 'https://dos.games/doom',
    screenshots: [
      'https://dos.games/screenshots/doom-01.png',
      'https://dos.games/screenshots/doom-02.png',
      'https://dos.games/screenshots/doom-03.png'
    ],
    bundleSizeLabel: '23.3 MB',
    description: 'O clássico revolucionário de tiro em primeira pessoa da id Software em 1993. Enfrente hordas demoníacas nas bases de Marte com trilha lendária e ação frenética no MS-DOS.'
  },
  {
    slug: 'prince-of-persia',
    title: 'Prince of Persia',
    coverUrl: 'https://dos.games/uploads/admin/cover/0d454f9ec452c437/c9fbf64b4fc0f9c54754262003c7d798.png',
    releaseYear: 1990,
    genre: 'Action',
    developer: 'Jordan Mechner',
    publisher: 'Broderbund',
    playUrl: 'https://dos.games/prince-of-persia/play',
    detailUrl: 'https://dos.games/prince-of-persia',
    bundleSizeLabel: '1.2 MB',
    description: 'Clássico absoluto de plataforma cinematográfica com animações rotoscópicas suaves, armadilhas letais, duelos de espada e 60 minutos para salvar a princesa.'
  },
  {
    slug: 'duke-nukem-3d',
    title: 'Duke Nukem 3D',
    coverUrl: 'https://dos.games/uploads/admin/cover/ba82419abbb39f19/c2825659d5534ddb9ed6bf402a30470e.png',
    releaseYear: 1996,
    genre: 'Action',
    developer: '3D Realms',
    publisher: 'FormGen',
    playUrl: 'https://dos.games/duke-nukem-3d/play',
    detailUrl: 'https://dos.games/duke-nukem-3d',
    bundleSizeLabel: '18.0 MB',
    description: 'Shooter lendário da Build Engine com cenários interativos de Los Angeles, armas icônicas e humor ácido nos anos 90.'
  },
  {
    slug: 'wolfenstein-3d',
    title: 'Wolfenstein 3D',
    coverUrl: 'https://dos.games/uploads/admin/cover/c7989bc556344062/b6a17d5d9b08338219a8917d0fc2431e.png',
    releaseYear: 1992,
    genre: 'Action',
    developer: 'id Software',
    publisher: 'Apogee Software',
    playUrl: 'https://dos.games/wolfenstein-3d/play',
    detailUrl: 'https://dos.games/wolfenstein-3d',
    bundleSizeLabel: '2.4 MB',
    description: 'O avô dos jogos de tiro em primeira pessoa. Fuja do Castelo Wolfenstein enfrentando guardas e chefes secretos em corredores 3D.'
  },
  {
    slug: 'fallout',
    title: 'Fallout',
    coverUrl: 'https://dos.games/uploads/admin/cover/c26b0b109a29e679/1256a49e67d87d5126304f78c4f58982.png',
    releaseYear: 1997,
    genre: 'Role-playing (RPG)',
    developer: 'Interplay Productions',
    publisher: 'Interplay Productions',
    playUrl: 'https://dos.games/fallout/play',
    detailUrl: 'https://dos.games/fallout',
    bundleSizeLabel: '35.0 MB',
    description: 'RPG pós-apocalíptico icônico com sistema S.P.E.C.I.A.L., combate tático por turnos e liberdade total para explorar o ermo californiano.'
  },
  {
    slug: 'monkey-island-2-lechuck-s-revenge',
    title: "Monkey Island 2: LeChuck's Revenge",
    coverUrl: 'https://dos.games/uploads/admin/cover/8b6144d213eb54c2/a39720e043f27ef3b0b9256b63f9de98.jpg',
    releaseYear: 1991,
    genre: 'Adventure',
    developer: 'LucasArts',
    publisher: 'LucasArts',
    playUrl: 'https://dos.games/monkey-island-2-lechuck-s-revenge/play',
    detailUrl: 'https://dos.games/monkey-island-2-lechuck-s-revenge',
    bundleSizeLabel: '8.5 MB',
    description: 'Obra-prima point-and-click da LucasArts com Guybrush Threepwood em busca do tesouro Big Whoop.'
  },
  {
    slug: 'simcity',
    title: 'SimCity',
    coverUrl: 'https://dos.games/uploads/admin/cover/4b625f7e18f9ced7/SimCity.jpg',
    releaseYear: 1989,
    genre: 'Simulation',
    developer: 'Maxis',
    publisher: 'Maxis',
    playUrl: 'https://dos.games/simcity/play',
    detailUrl: 'https://dos.games/simcity',
    bundleSizeLabel: '1.5 MB',
    description: 'O simulador original de construção e gestão de cidades criado por Will Wright. Planeje zonas, energia, impostos e enfrente desastres.'
  },
  {
    slug: 'x-com-ufo-defense',
    title: 'X-COM: UFO Defense',
    coverUrl: 'https://dos.games/uploads/admin/cover/1f425d33e8dd6017/f47313385d07341062472b571e029e32.png',
    releaseYear: 1994,
    genre: 'Strategy / tactics',
    developer: 'Mythos Games',
    publisher: 'MicroProse',
    playUrl: 'https://dos.games/x-com-ufo-defense/play',
    detailUrl: 'https://dos.games/x-com-ufo-defense',
    bundleSizeLabel: '7.2 MB',
    description: 'Estratégia tática espacial lendária da MicroProse: intercepte OVNIs no globo e comande esquadrões em missões terrestres por turnos.'
  },
  {
    slug: 'sid-meier-s-civilization',
    title: "Sid Meier's Civilization",
    coverUrl: 'https://dos.games/uploads/admin/cover/d1899be209fb2d0a/d4503302ef31f389c394407004751ca9.png',
    releaseYear: 1991,
    genre: 'Strategy / tactics',
    developer: 'MPS Labs',
    publisher: 'MicroProse',
    playUrl: 'https://dos.games/sid-meier-s-civilization/play',
    detailUrl: 'https://dos.games/sid-meier-s-civilization',
    bundleSizeLabel: '2.8 MB',
    description: 'Construa um império que resista ao tempo desde a Antiguidade até a Era Espacial no clássico 4X de Sid Meier.'
  },
  {
    slug: 'warcraft-ii-tides-of-darkness',
    title: 'Warcraft II: Tides of Darkness',
    coverUrl: 'https://dos.games/uploads/admin/cover/429a090498b6e8e5/cb9ddace1afce5cbca0889acb06e5e82.png',
    releaseYear: 1995,
    genre: 'Strategy / tactics',
    developer: 'Blizzard Entertainment',
    publisher: 'Blizzard Entertainment',
    playUrl: 'https://dos.games/warcraft-ii-tides-of-darkness/play',
    detailUrl: 'https://dos.games/warcraft-ii-tides-of-darkness',
    bundleSizeLabel: '24.0 MB',
    description: 'RTS clássico da Blizzard com batalhas épicas entre Humanos e Orcs por terra, mar e ar em Azeroth.'
  },
  {
    slug: 'commander-keen-1-marooned-on-mars',
    title: 'Commander Keen 1: Marooned on Mars',
    coverUrl: 'https://dos.games/uploads/admin/cover/c3e99192752b7f6d/98ca7990d524f4726aee3e626da405bd.jpg',
    releaseYear: 1990,
    genre: 'Action',
    developer: 'id Software',
    publisher: 'Apogee Software',
    playUrl: 'https://dos.games/commander-keen-1-marooned-on-mars/play',
    detailUrl: 'https://dos.games/commander-keen-1-marooned-on-mars',
    bundleSizeLabel: '900 KB',
    description: 'Plataforma EGA revolucionário de rolagem suave criado pela id Software para PC MS-DOS.'
  },
  {
    slug: 'heretic',
    title: 'Heretic',
    coverUrl: 'https://dos.games/uploads/admin/cover/52710703188fa1cb/c46269770def083aca28a5ad93d79e18.png',
    releaseYear: 1994,
    genre: 'Action',
    developer: 'Raven Software',
    publisher: 'id Software',
    playUrl: 'https://dos.games/heretic/play',
    detailUrl: 'https://dos.games/heretic',
    bundleSizeLabel: '12.5 MB',
    description: 'FPS de fantasia sombria com o motor de DOOM, adicionando inventário mágico, voo e arsenal arcano.'
  },
  {
    slug: 'stunts',
    title: 'Stunts',
    coverUrl: 'https://dos.games/uploads/admin/cover/b1912ea81fd0b321/fed755b9ad66201934e3beb388ba4d85.png',
    releaseYear: 1990,
    genre: 'Racing / Driving',
    developer: 'Distinctive Software',
    publisher: 'Broderbund',
    playUrl: 'https://dos.games/stunts/play',
    detailUrl: 'https://dos.games/stunts',
    bundleSizeLabel: '1.6 MB',
    description: 'Corrida acrobática em 3D poligonal com loopings, saltos em rampa e editor completo de pistas.'
  },
  {
    slug: 'carmageddon-max-pack',
    title: 'Carmageddon: Max Pack',
    coverUrl: 'https://dos.games/uploads/admin/cover/ee5db618fb6f5728/f807d346ea8dca278c97b975e1f81580.png',
    releaseYear: 1998,
    genre: 'Racing / Driving',
    developer: 'Stainless Software',
    publisher: 'SCi Games',
    playUrl: 'https://dos.games/carmageddon-max-pack/play',
    detailUrl: 'https://dos.games/carmageddon-max-pack',
    bundleSizeLabel: '48.0 MB',
    description: 'Corrida arcade caótica e destrutiva dos anos 90 com física de deformação e pistas abertas.'
  },
  {
    slug: 'golden-axe',
    title: 'Golden Axe',
    coverUrl: 'https://dos.games/uploads/admin/cover/3ab6f2161a4b44e1/36bddf5b1a3c2410ac9a49a4fbb22a07.png',
    releaseYear: 1990,
    genre: 'Action',
    developer: 'Sega',
    publisher: 'Virgin Mastertronic',
    playUrl: 'https://dos.games/golden-axe/play',
    detailUrl: 'https://dos.games/golden-axe',
    bundleSizeLabel: '1.4 MB',
    description: 'Beat-em-up medieval clássico dos arcades da Sega em versão completa para MS-DOS.'
  },
  {
    slug: 'street-fighter',
    title: 'Street Fighter',
    coverUrl: 'https://dos.games/uploads/admin/cover/c5f5e3c753b416a4/b7d1f1c8d305db3a7f5bced270c7a47a.png',
    releaseYear: 1988,
    genre: 'Action',
    developer: 'Capcom',
    publisher: 'Capcom',
    playUrl: 'https://dos.games/street-fighter/play',
    detailUrl: 'https://dos.games/street-fighter',
    bundleSizeLabel: '1.1 MB',
    description: 'O título inaugural que deu origem à franquia de luta mais famosa dos videogames.'
  },
  {
    slug: 'the-punisher',
    title: 'The Punisher',
    coverUrl: 'https://dos.games/covers/the-punisher.jpg',
    releaseYear: 1990,
    genre: 'Action',
    developer: 'Paragon Software',
    publisher: 'MicroProse',
    playUrl: 'https://dos.games/the-punisher/play',
    detailUrl: 'https://dos.games/the-punisher',
    screenshots: [
      'https://dos.games/screenshots/the-punisher-01.png',
      'https://dos.games/screenshots/the-punisher-02.png'
    ],
    bundleSizeLabel: '959 KB',
    description: 'Jogo de ação da Marvel para MS-DOS com fases de condução armada, combates urbanos e missões do Justiceiro.'
  },
  {
    slug: 'after-burner',
    title: 'After Burner',
    coverUrl: 'https://dos.games/uploads/admin/cover/34035d80659368a5/5f98c2c31a8006e510448c02ec74d50f.png',
    releaseYear: 1989,
    genre: 'Action',
    developer: 'Sega',
    publisher: 'Activision',
    playUrl: 'https://dos.games/after-burner/play',
    detailUrl: 'https://dos.games/after-burner',
    bundleSizeLabel: '1.3 MB',
    description: 'Combate aéreo em alta velocidade pilotando um caça F-14 Tomcat com mísseis guiados e manobras evasivas.'
  },
  {
    slug: 'the-oregon-trail',
    title: 'The Oregon Trail',
    coverUrl: 'https://dos.games/uploads/admin/cover/8078b49eb4405ef2/The_Oregon_Trail.jpg',
    releaseYear: 1990,
    genre: 'Simulation',
    developer: 'MECC',
    publisher: 'MECC',
    playUrl: 'https://dos.games/the-oregon-trail/play',
    detailUrl: 'https://dos.games/the-oregon-trail',
    bundleSizeLabel: '1.8 MB',
    description: 'Clássico absoluto de sobrevivência e estratégia guiando pioneiros pelo oeste norte-americano.'
  },
  {
    slug: 'god-of-thunder',
    title: 'God of Thunder',
    coverUrl: 'https://dos.games/uploads/admin/cover/47f035b956053155/c097323215fe907391917a4bcb07864f.png',
    releaseYear: 1993,
    genre: 'Action',
    developer: 'Adept Software',
    publisher: 'Software Creations',
    playUrl: 'https://dos.games/god-of-thunder/play',
    detailUrl: 'https://dos.games/god-of-thunder',
    bundleSizeLabel: '2.1 MB',
    description: 'Aventura de ação top-down em estilo Zelda estrelada por Thor enfrentando Loki com puzzles e o martelo Mjolnir.'
  }
];

export function getDosGamesPresetCatalog(): Game[] {
  return VERIFIED_DOSGAMES_PRESETS.map(convertDosGameToPortalGame);
}

export async function fetchDosGamesCatalog(options?: {
  query?: string;
  page?: number;
  sort?: 'popular' | 'rating' | 'year' | 'title';
  playableOnly?: boolean;
}): Promise<{
  games: Game[];
  entries: DosGameCatalogEntry[];
  page: number;
  totalApprox: number;
  totalPagesApprox: number;
}> {
  const page = Math.max(1, options?.page || 1);
  const query = (options?.query || '').trim();
  const sort = options?.sort || 'popular';
  const playable = options?.playableOnly === false ? '0' : '1';

  const qs = new URLSearchParams({
    action: query ? 'search' : 'catalog',
    page: String(page),
    sort,
    playable
  });
  if (query) qs.set('q', query);

  const res = await fetch(`/api/dos-games?${qs.toString()}`, {
    headers: { Accept: 'application/json' }
  });

  if (!res.ok) {
    throw new Error(`Falha ao consultar dos.games (HTTP ${res.status})`);
  }

  const data = await res.json();
  const entries: DosGameCatalogEntry[] = Array.isArray(data?.items) ? data.items : [];
  const games = entries.map(convertDosGameToPortalGame);

  return {
    games,
    entries,
    page: Number(data?.page || page),
    totalApprox: Number(data?.totalApprox || games.length),
    totalPagesApprox: Number(data?.totalPagesApprox || 1)
  };
}

export async function fetchDosGameDetail(slug: string): Promise<Game | null> {
  const cleanSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (!cleanSlug) return null;

  try {
    const res = await fetch(`/api/dos-games?action=detail&slug=${encodeURIComponent(cleanSlug)}`, {
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.game) return null;
    return convertDosGameToPortalGame(data.game as DosGameCatalogEntry);
  } catch {
    return null;
  }
}
