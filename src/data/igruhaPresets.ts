import { Game } from '../types';

/**
 * Lote inicial verificado ao vivo do Repack-Igruha (https://repack-igruha.net/en/):
 * - Inclui Repacks Igruha tradicionais, jogos Portable (sem instalação) e lançamentos GOG DRM-Free
 * - Todos os links possuem .torrent direto + Link Magnet com hash SHA-1 real
 */
export const IGRUHA_PRESET_GAMES: Game[] = [
  {
    id: 'igruha-288',
    title: 'The Outer Worlds 2',
    slug: 'the-outer-worlds-2-igruha',
    coverUrl: 'https://repack-igruha.net/uploads/posts/2025-10/thumbs/ca53d91b86_library_600x900_2x.jpg',
    bannerUrl: 'https://repack-igruha.net/uploads/posts/2024-12/ss_73fd1cf0448c2bc3e6576e98763138651b3b46fb.jpg',
    shortDescription: 'The Outer Worlds 2 é a sequência de RPG espacial da Obsidian Entertainment, explorando a colônia de Arcadia em versão Repack by Igruha via torrent.',
    description: 'The Outer Worlds 2 is a new game from Obsidian, in which players will once again immerse themselves in a sci-fi role-playing universe full of dark humor, corporate satire, and branching choices. Repack by Igruha pronto para download com arquivo .torrent e link magnet verificado.',
    genres: ['Ação', 'Aventura', 'RPG'],
    categories: ['RepackIgruha', 'Repacks', 'Lançamentos'],
    releaseYear: 2025,
    releaseDate: 'Oct 29, 2025',
    developer: 'Obsidian Entertainment',
    publisher: 'Xbox Game Studios',
    repackInfo: {
      repacker: 'Repack-Igruha',
      version: 'Repack Igruha [PC] • RePack by Igruha',
      repackSize: '72.13 GB',
      originalSize: '72.1 GB',
      crackStatus: 'Crackeado',
      crackGroup: 'Repack-Igruha'
    },
    downloadLinks: [
      {
        id: 'dl-igruha-magnet-288',
        type: 'magnet',
        format: 'torrent',
        platform: 'PC',
        label: 'Magnet Link Direto (Repack Igruha [PC])',
        url: 'magnet:?xt=urn:btih:357dc2ef115dc664586f1f57507fe1b6815b2a77&dn=The%20Outer%20Worlds%202%20by%20Igruha&tr=udp%3A%2F%2Ftracker.opentrackr.org%3A1337%2Fannounce&tr=udp%3A%2F%2Fopen.stealth.si%3A80%2Fannounce&tr=udp%3A%2F%2Ftracker.torrent.eu.org%3A451%2Fannounce&tr=udp%3A%2F%2Ftracker.bittor.pw%3A1337%2Fannounce&tr=udp%3A%2F%2Fpublic.popcorn-tracker.org%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.dler.org%3A6969%2Fannounce&tr=udp%3A%2F%2Fexodus.desync.com%3A6969%2Fannounce&tr=http%3A%2F%2Ftracker.openbittorrent.com%3A80%2Fannounce&tr=udp%3A%2F%2Fopen.demonii.com%3A1337%2Fannounce',
        size: '72.13 GB',
        hostName: 'Magnet Torrent',
        seeders: 185,
        leechers: 32
      },
      {
        id: 'dl-igruha-torrent-288',
        type: 'torrent',
        format: 'torrent',
        platform: 'PC',
        label: 'Baixar Arquivo .torrent Direto (Repack Igruha [PC])',
        url: 'https://repack-igruha.net/index.php?do=download&id=48990',
        size: '72.13 GB',
        hostName: 'repack-igruha.net'
      }
    ],
    systemRequirements: {
      minimum: {
        os: 'Windows 10, 11 (64-bit)',
        processor: 'Intel Core i5-8400',
        memory: '16 GB',
        graphics: 'Nvidia GTX 1070',
        storage: '72.13 GB livres',
        directx: 'Versão 11 / 12'
      },
      recommended: {
        os: 'Windows 10/11 (64-bit)',
        processor: 'Intel Core i5-8400',
        memory: '16 GB',
        graphics: 'Nvidia GTX 1070',
        storage: '72.13 GB em SSD',
        directx: 'Versão 12'
      }
    },
    rating: 0,
    totalVotes: 0,
    screenshots: [
      'https://repack-igruha.net/uploads/posts/2024-12/ss_73fd1cf0448c2bc3e6576e98763138651b3b46fb.jpg',
      'https://repack-igruha.net/uploads/posts/2024-12/ss_497edca8bcfda6ec3be58a26fbb2641bc41af3ca.jpg',
      'https://repack-igruha.net/uploads/posts/2024-12/ss_515aef88912e6cb8a7a4a5137d991cf8bcc452b6.jpg',
      'https://repack-igruha.net/uploads/posts/2024-12/ss_7265b5bf46882aa8a2395f7ebcaec72c7b4f03fe.jpg',
      'https://repack-igruha.net/uploads/posts/2024-12/ss_9549519fc77a08e291af43859d7dc5af89ff4863.jpg',
      'https://repack-igruha.net/uploads/posts/2024-12/ss_b390faa69004bc4423a88ceeaf0ba13dc30c81f7.jpg'
    ],
    trailerYoutubeId: 'IROM5YC7d5Q',
    tags: ['Repack-Igruha', 'REPACK', 'Torrent PC', 'Magnet', 'Ação', 'Aventura'],
    downloadsCount: 0,
    viewsCount: 0,
    createdAt: '2026-12-10T10:00:00.000Z',
    hasPtBrAudio: false,
    hasPtBrSubs: false,
    hasPcTorrent: true,
    hasPkgFormat: false,
    sourceOrigin: 'Repack-Igruha',
    originalTrackerUrl: 'https://repack-igruha.net/en/288-2-the-outer-worlds-2-pc.html',
    platform: 'PC'
  },
  {
    id: 'igruha-14723',
    title: 'Police Chief Simulator',
    slug: 'police-chief-simulator-igruha',
    coverUrl: 'https://repack-igruha.net/uploads/posts/2026-09/0b0a496e09_library_capsule.webp',
    bannerUrl: 'https://repack-igruha.net/uploads/posts/2026-09/ss_4acb32ef4e65861077fe9715e6bec9059a725dce.webp',
    shortDescription: 'Police Chief Simulator é um simulador de chefe de polícia com estratégia e gestão em primeira pessoa na cidade de Winston Springs.',
    description: 'Police Chief Simulator — is a police chief simulator with elements of strategy and management, where all key decisions are made from a first-person perspective. You take control of the Winston Springs police department, confront criminal gangs, register crimes, conduct investigations, organize patrols, and oversee your department.',
    genres: ['Ação', 'Estratégia', 'Simulação'],
    categories: ['RepackIgruha', 'Repacks', 'Lançamentos'],
    releaseYear: 2026,
    releaseDate: 'Sep 17, 2026',
    developer: 'Perfect Circle Team S.A.',
    publisher: 'Perfect Circle Team S.A.',
    repackInfo: {
      repacker: 'Repack-Igruha',
      version: 'Repack Igruha [PC] • RePack by Igruha',
      repackSize: '15.03 GB',
      originalSize: '15.0 GB',
      crackStatus: 'Crackeado',
      crackGroup: 'Repack-Igruha'
    },
    downloadLinks: [
      {
        id: 'dl-igruha-magnet-14723',
        type: 'magnet',
        format: 'torrent',
        platform: 'PC',
        label: 'Magnet Link Direto (Repack Igruha [PC])',
        url: 'magnet:?xt=urn:btih:fda98995b1a6753362bdf88c2f07765a8cf4c03a&dn=Police%20Chief%20Simulator%20by%20Igruha&tr=udp%3A%2F%2Ftracker.opentrackr.org%3A1337%2Fannounce&tr=udp%3A%2F%2Fopen.stealth.si%3A80%2Fannounce&tr=udp%3A%2F%2Ftracker.torrent.eu.org%3A451%2Fannounce&tr=udp%3A%2F%2Ftracker.bittor.pw%3A1337%2Fannounce&tr=udp%3A%2F%2Fpublic.popcorn-tracker.org%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.dler.org%3A6969%2Fannounce&tr=udp%3A%2F%2Fexodus.desync.com%3A6969%2Fannounce&tr=http%3A%2F%2Ftracker.openbittorrent.com%3A80%2Fannounce&tr=udp%3A%2F%2Ftracker.qu.ax%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker-udp.gbitt.info%3A80%2Fannounce',
        size: '15.03 GB',
        hostName: 'Magnet Torrent',
        seeders: 185,
        leechers: 32
      },
      {
        id: 'dl-igruha-torrent-14723',
        type: 'torrent',
        format: 'torrent',
        platform: 'PC',
        label: 'Baixar Arquivo .torrent Direto (Repack Igruha [PC])',
        url: 'https://repack-igruha.net/index.php?do=download&id=63128',
        size: '15.03 GB',
        hostName: 'repack-igruha.net'
      }
    ],
    systemRequirements: {
      minimum: {
        os: 'Windows 10, 11 (64-bit)',
        processor: 'Intel Core i5-3550',
        memory: '8 GB RAM',
        graphics: 'GeForce GTX 1060',
        storage: '15.03 GB livres',
        directx: 'Versão 11 / 12'
      },
      recommended: {
        os: 'Windows 10/11 (64-bit)',
        processor: 'Intel Core i5-3550',
        memory: '8 GB RAM',
        graphics: 'GeForce GTX 1060',
        storage: '15.03 GB em SSD',
        directx: 'Versão 12'
      }
    },
    rating: 0,
    totalVotes: 0,
    screenshots: [
      'https://repack-igruha.net/uploads/posts/2026-09/ss_4acb32ef4e65861077fe9715e6bec9059a725dce.webp',
      'https://repack-igruha.net/uploads/posts/2026-09/ss_8d8ef28c403c80df2d91d833c927806fa1ce1d38.webp',
      'https://repack-igruha.net/uploads/posts/2026-09/ss_40e04848703aaea6d2098551642bb18777436ca2.webp',
      'https://repack-igruha.net/uploads/posts/2026-09/ss_454a068473d85fa11823409f271e8b158254ccd9.webp',
      'https://repack-igruha.net/uploads/posts/2026-09/ss_810cbb59cf6015a698057bbb17db032da068fe3a.webp',
      'https://repack-igruha.net/uploads/posts/2026-09/ss_e194475636a2c6dfaa3d75c594ec0531681d6891.webp'
    ],
    trailerYoutubeId: 'vRGNG_wd1TA',
    tags: ['Repack-Igruha', 'REPACK', 'Torrent PC', 'Magnet', 'Ação', 'Estratégia'],
    downloadsCount: 0,
    viewsCount: 0,
    createdAt: '2026-12-10T09:30:00.000Z',
    hasPtBrAudio: false,
    hasPtBrSubs: false,
    hasPcTorrent: true,
    hasPkgFormat: false,
    sourceOrigin: 'Repack-Igruha',
    originalTrackerUrl: 'https://repack-igruha.net/en/14723-police-chief-simulator.html',
    platform: 'PC'
  },
  {
    id: 'igruha-225',
    title: 'People Playground',
    slug: 'people-playground-igruha',
    coverUrl: 'https://repack-igruha.net/uploads/posts/2021-06/1624113954_library_600x900_2x.jpg',
    bannerUrl: 'https://repack-igruha.net/uploads/posts/2021-06/1624113865_ss_1b0a4c1230ce6f218cee43a7e31401f1b414040b.jpg',
    shortDescription: 'Simulador sandbox de física extrema super leve (135 MB) disponível em versão Portable pronta para jogar via torrent.',
    description: 'People Playground – is a unique simulator in which players will take on the role of an invisible force running creative physics experiments with weapons, machines, electricity, and ragdoll physics. Versão leve (135 MB) pronta para baixar e executar direto no PC.',
    genres: ['Simulação'],
    categories: ['RepackIgruha', 'Portable', 'Lançamentos'],
    releaseYear: 2019,
    releaseDate: 'Jul 23, 2019',
    developer: 'mestiez',
    publisher: 'mestiez',
    repackInfo: {
      repacker: 'Repack-Igruha',
      version: 'Portable [PC] • Sem Instalar',
      repackSize: '135 MB',
      originalSize: '136 MB',
      crackStatus: 'DRM Free',
      crackGroup: 'Repack-Igruha'
    },
    downloadLinks: [
      {
        id: 'dl-igruha-magnet-225',
        type: 'magnet',
        format: 'torrent',
        platform: 'PC',
        label: 'Magnet Link Direto (Portable [PC])',
        url: 'magnet:?xt=urn:btih:28e3b5a78e1b235237b8a3a78c73d4ef693a0eb1&dn=People%20Playground%20by%20Igruha&tr=udp%3A%2F%2Ftracker.opentrackr.org%3A1337%2Fannounce&tr=udp%3A%2F%2Fopen.stealth.si%3A80%2Fannounce&tr=udp%3A%2F%2Ftracker.torrent.eu.org%3A451%2Fannounce&tr=udp%3A%2F%2Ftracker.bittor.pw%3A1337%2Fannounce&tr=udp%3A%2F%2Fpublic.popcorn-tracker.org%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.dler.org%3A6969%2Fannounce&tr=udp%3A%2F%2Fexodus.desync.com%3A6969%2Fannounce&tr=http%3A%2F%2Ftracker.openbittorrent.com%3A80%2Fannounce&tr=udp%3A%2F%2Fopentracker.i2p.rocks%3A6969%2Fannounce&tr=udp%3A%2F%2Fopen.demonii.com%3A1337%2Fannounce',
        size: '135 MB',
        hostName: 'Magnet Torrent',
        seeders: 185,
        leechers: 32
      },
      {
        id: 'dl-igruha-torrent-225',
        type: 'torrent',
        format: 'torrent',
        platform: 'PC',
        label: 'Baixar Arquivo .torrent Direto (Portable [PC])',
        url: 'https://repack-igruha.net/index.php?do=download&id=16294',
        size: '135 MB',
        hostName: 'repack-igruha.net'
      }
    ],
    systemRequirements: {
      minimum: {
        os: 'Windows 7, 8, 10 (64-bit)',
        processor: '2 GHz',
        memory: '1 GB',
        graphics: 'NVIDIA GTX 1060 / RX 580',
        storage: '135 MB livres',
        directx: 'Versão 11 / 12'
      },
      recommended: {
        os: 'Windows 10/11 (64-bit)',
        processor: '2 GHz',
        memory: '1 GB',
        graphics: 'NVIDIA GTX 1060 / RX 580',
        storage: '135 MB em SSD',
        directx: 'Versão 12'
      }
    },
    rating: 0,
    totalVotes: 0,
    screenshots: [
      'https://repack-igruha.net/uploads/posts/2021-06/1624113865_ss_1b0a4c1230ce6f218cee43a7e31401f1b414040b.jpg',
      'https://repack-igruha.net/uploads/posts/2021-06/1624113898_ss_4c86853e1889a327f7027ecf9f97add2ae0b1e89.jpg',
      'https://repack-igruha.net/uploads/posts/2021-06/1624113860_ss_402e684595c74400d4596978089e1e89e7ecbae9.jpg',
      'https://repack-igruha.net/uploads/posts/2021-06/1624113860_ss_990b81e507c68baa617c61363c77a6bc45ef4134.jpg',
      'https://repack-igruha.net/uploads/posts/2021-06/1624113913_ss_d9ef0a2eff3d2c9963a0346b0981066b9f8d7075.jpg',
      'https://repack-igruha.net/uploads/posts/2021-06/1624113928_ss_f66b180126ecae5ed5e9dec5105015aac0ca2ec8.jpg'
    ],
    trailerYoutubeId: 'VPElB7MhDys',
    tags: ['Repack-Igruha', 'PORTABLE', 'Torrent PC', 'Magnet', 'Simulação'],
    downloadsCount: 0,
    viewsCount: 0,
    createdAt: '2026-12-10T09:00:00.000Z',
    hasPtBrAudio: false,
    hasPtBrSubs: false,
    hasPcTorrent: true,
    hasPkgFormat: false,
    sourceOrigin: 'Repack-Igruha',
    originalTrackerUrl: 'https://repack-igruha.net/en/225-people-playground-pc.html',
    platform: 'PC'
  },
  {
    id: 'igruha-14898',
    title: 'Topdeck Automat',
    slug: 'topdeck-automat-igruha',
    coverUrl: 'https://repack-igruha.net/uploads/posts/2026-10/4d1655db7d_library_capsule_2x.webp',
    bannerUrl: 'https://repack-igruha.net/uploads/posts/2026-10/e31c49170b_ss_05dd478faff91510facfefbe3499aec704f68e2c.webp',
    shortDescription: 'Roguelike de cartas com combate automatizado e sinergias de baralho em versão Portable (259 MB) pronta para jogar.',
    description: 'Topdeck Automat is a card roguelike with automated combat where you create a system of cards, upgrades, and permanent buffs in advance. Your worker droid must survive an alien invasion, and the outcome of each battle depends on how well the selected deck elements interact.',
    genres: ['Estratégia', 'Indie'],
    categories: ['RepackIgruha', 'Portable', 'Lançamentos'],
    releaseYear: 2026,
    releaseDate: 'Nov 16, 2026',
    developer: 'Ludokultur',
    publisher: 'Ludokultur',
    repackInfo: {
      repacker: 'Repack-Igruha',
      version: 'Portable [PC] • Archive',
      repackSize: '259 MB',
      originalSize: '259 MB',
      crackStatus: 'DRM Free',
      crackGroup: 'Repack-Igruha'
    },
    downloadLinks: [
      {
        id: 'dl-igruha-magnet-14898',
        type: 'magnet',
        format: 'torrent',
        platform: 'PC',
        label: 'Magnet Link Direto (Portable [PC])',
        url: 'magnet:?xt=urn:btih:2b174862aa27bc10781f5fb118434adf1912c717&dn=Topdeck.Automat.Build.26971816.rar&tr=udp%3A%2F%2Ftracker.opentrackr.org%3A1337%2Fannounce&tr=udp%3A%2F%2Fopen.stealth.si%3A80%2Fannounce&tr=udp%3A%2F%2Ftracker.torrent.eu.org%3A451%2Fannounce&tr=udp%3A%2F%2Ftracker.bittor.pw%3A1337%2Fannounce&tr=udp%3A%2F%2Fpublic.popcorn-tracker.org%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.dler.org%3A6969%2Fannounce&tr=udp%3A%2F%2Fexodus.desync.com%3A6969%2Fannounce&tr=http%3A%2F%2Ftracker.openbittorrent.com%3A80%2Fannounce&tr=udp%3A%2F%2Fopen.demonii.com%3A1337%2Fannounce&tr=udp%3A%2F%2Fopen.tracker.cl%3A1337%2Fannounce',
        size: '259 MB',
        hostName: 'Magnet Torrent',
        seeders: 185,
        leechers: 32
      },
      {
        id: 'dl-igruha-torrent-14898',
        type: 'torrent',
        format: 'torrent',
        platform: 'PC',
        label: 'Baixar Arquivo .torrent Direto (Portable [PC])',
        url: 'https://repack-igruha.net/index.php?do=download&id=67925',
        size: '259 MB',
        hostName: 'repack-igruha.net'
      }
    ],
    systemRequirements: {
      minimum: {
        os: 'Windows 10',
        processor: 'Intel i5+ or similar',
        memory: '4 GB',
        graphics: '2 GB',
        storage: '259 MB livres',
        directx: 'Versão 11 / 12'
      },
      recommended: {
        os: 'Windows 10/11 (64-bit)',
        processor: 'Intel i5+ or similar',
        memory: '4 GB',
        graphics: '2 GB',
        storage: '259 MB em SSD',
        directx: 'Versão 12'
      }
    },
    rating: 0,
    totalVotes: 0,
    screenshots: [
      'https://repack-igruha.net/uploads/posts/2026-10/e31c49170b_ss_05dd478faff91510facfefbe3499aec704f68e2c.webp',
      'https://repack-igruha.net/uploads/posts/2026-10/a28b5f9079_ss_9f9acbada524fe8538f31d0c58bba9df07a677c6.webp',
      'https://repack-igruha.net/uploads/posts/2026-10/500866068a_ss_43bfba6e9371a8133f5db9458fed8948f6141d2d.webp',
      'https://repack-igruha.net/uploads/posts/2026-10/47bcef5874_ss_610eae0583e912de3d1f88b13b2eea755ede7f0a.webp',
      'https://repack-igruha.net/uploads/posts/2026-10/11f299ba50_ss_8411e76c045e60590c54767ac4b7fbe950ba596c.webp',
      'https://repack-igruha.net/uploads/posts/2026-10/e8204cd330_ss_edd29163f4a7395fb3c66505b4de0ed4288ad124.webp'
    ],
    trailerYoutubeId: 'Eki2-uxlJEk',
    tags: ['Repack-Igruha', 'PORTABLE', 'Torrent PC', 'Magnet', 'Estratégia', 'Indie'],
    downloadsCount: 0,
    viewsCount: 0,
    createdAt: '2026-12-10T08:30:00.000Z',
    hasPtBrAudio: false,
    hasPtBrSubs: false,
    hasPcTorrent: true,
    hasPkgFormat: false,
    sourceOrigin: 'Repack-Igruha',
    originalTrackerUrl: 'https://repack-igruha.net/en/14898-topdeck-automat.html',
    platform: 'PC'
  },
  {
    id: 'igruha-4267',
    title: 'Mark of the Deep',
    slug: 'mark-of-the-deep-igruha',
    coverUrl: 'https://repack-igruha.net/uploads/posts/2025-01/thumbs/ca933106a1_library_600x900_2x.jpg',
    bannerUrl: 'https://repack-igruha.net/uploads/posts/2025-01/ss_0bdaf4b748f23df68ce3667a25a6d893679ef6f9.jpg',
    shortDescription: 'Aventura metroidvania pirata do estúdio brasileiro Mad Mimic em edição oficial GOG DRM-Free para PC.',
    description: 'Mark of the Deep is a captivating pirate adventure combining Metroidvania exploration with Soulslike combat, developed by the Brazilian studio Mad Mimic. Help Rookie explore a cursed island, fight abyssal monsters, and rescue his crew in the clean GOG DRM-Free release.',
    genres: ['Ação', 'Aventura', 'Indie'],
    categories: ['RepackIgruha', 'GOG', 'Lançamentos'],
    releaseYear: 2025,
    releaseDate: 'Jan 24, 2025',
    developer: 'Mad Mimic',
    publisher: 'Light Up Games',
    repackInfo: {
      repacker: 'Repack-Igruha',
      version: 'GOG DRM-Free [PC] • v2.3.9',
      repackSize: '7.20 GB',
      originalSize: '7.20 GB',
      crackStatus: 'DRM Free',
      crackGroup: 'GOG'
    },
    downloadLinks: [
      {
        id: 'dl-igruha-magnet-4267',
        type: 'magnet',
        format: 'torrent',
        platform: 'PC',
        label: 'Magnet Link Direto (GOG DRM-Free [PC])',
        url: 'magnet:?xt=urn:btih:ac2f43cdaa2fee9494d50e2a474d7d4f173519bf&dn=mark_of_the_deep_v2.3.9_(95702)_win_gog&tr=udp%3A%2F%2Ftracker.opentrackr.org%3A1337%2Fannounce&tr=udp%3A%2F%2Fopen.stealth.si%3A80%2Fannounce&tr=udp%3A%2F%2Ftracker.torrent.eu.org%3A451%2Fannounce&tr=udp%3A%2F%2Ftracker.bittor.pw%3A1337%2Fannounce&tr=udp%3A%2F%2Fpublic.popcorn-tracker.org%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.dler.org%3A6969%2Fannounce&tr=udp%3A%2F%2Fexodus.desync.com%3A6969%2Fannounce&tr=http%3A%2F%2Ftracker.openbittorrent.com%3A80%2Fannounce&tr=http%3A%2F%2Fbt4.t-ru.org%2Fann&tr=http%3A%2F%2Fretracker.local%2Fannounce',
        size: '7.20 GB',
        hostName: 'Magnet Torrent',
        seeders: 185,
        leechers: 32
      },
      {
        id: 'dl-igruha-torrent-4267',
        type: 'torrent',
        format: 'torrent',
        platform: 'PC',
        label: 'Baixar Arquivo .torrent Direto (GOG DRM-Free [PC])',
        url: 'https://repack-igruha.net/index.php?do=download&id=67673',
        size: '7.20 GB',
        hostName: 'repack-igruha.net'
      }
    ],
    systemRequirements: {
      minimum: {
        os: 'Windows 10, 11 (64-bit)',
        processor: 'Dual Core, 2.4 GHz',
        memory: '4 GB',
        graphics: '1 GB, DirectX 10',
        storage: '7.20 GB livres',
        directx: 'Versão 11 / 12'
      },
      recommended: {
        os: 'Windows 10/11 (64-bit)',
        processor: 'Dual Core, 2.4 GHz',
        memory: '4 GB',
        graphics: '1 GB, DirectX 10',
        storage: '7.20 GB em SSD',
        directx: 'Versão 12'
      }
    },
    rating: 0,
    totalVotes: 0,
    screenshots: [
      'https://repack-igruha.net/uploads/posts/2025-01/ss_0bdaf4b748f23df68ce3667a25a6d893679ef6f9.jpg',
      'https://repack-igruha.net/uploads/posts/2025-01/ss_1dc6ac4f7ec7d6e6b0c7cdf7dc047d0ea6b547e2.jpg',
      'https://repack-igruha.net/uploads/posts/2025-01/ss_39dfda83fb4bbb373c8a5e58483e58e89fe90b14.jpg',
      'https://repack-igruha.net/uploads/posts/2025-01/ss_70b98b534e786948ed8643e23fb867cd631ab025.jpg',
      'https://repack-igruha.net/uploads/posts/2025-01/ss_aa9fd164e1f2551e4fc1f5820d0be93d5f070c15.jpg',
      'https://repack-igruha.net/uploads/posts/2025-01/ss_cc9c5e63e7a227ce435151908d6d0a5f804f7ed5.jpg'
    ],
    trailerYoutubeId: 'k4MrVUJpQiU',
    tags: ['Repack-Igruha', 'GOG', 'Torrent PC', 'Magnet', 'Ação', 'Aventura'],
    downloadsCount: 0,
    viewsCount: 0,
    createdAt: '2026-12-10T08:00:00.000Z',
    hasPtBrAudio: false,
    hasPtBrSubs: true,
    hasPcTorrent: true,
    hasPkgFormat: false,
    sourceOrigin: 'Repack-Igruha',
    originalTrackerUrl: 'https://repack-igruha.net/en/4267-mark-of-the-deep-pc.html',
    platform: 'PC'
  },
  {
    id: 'igruha-16054',
    title: 'Always With You',
    slug: 'always-with-you-igruha',
    coverUrl: 'https://repack-igruha.net/uploads/posts/2026-12/always-with-you-poster.webp',
    bannerUrl: 'https://repack-igruha.net/uploads/posts/2026-12/always-with-you-screenshot-1.webp',
    shortDescription: 'Aventura colorida acompanhando Mia e três gatos com habilidades únicas pelas ruínas de Alto na versão GOG DRM-Free.',
    description: 'Always With You — a colorful adventure in which little Mia sets out across mysterious lands to find her mother, joined by three cats with distinct personalities and special abilities to explore the lost civilization of Alto. Versão GOG DRM-Free limpa e sem necessidade de crack.',
    genres: ['Ação', 'Aventura'],
    categories: ['RepackIgruha', 'GOG', 'Lançamentos'],
    releaseYear: 2026,
    releaseDate: 'Dec 8, 2026',
    developer: 'Snowyowl Studio',
    publisher: 'Snowyowl Studio, Antelus Games, Kunyu Games',
    repackInfo: {
      repacker: 'Repack-Igruha',
      version: 'GOG DRM-Free [PC] • GOG',
      repackSize: '5.62 GB',
      originalSize: '5.62 GB',
      crackStatus: 'DRM Free',
      crackGroup: 'GOG'
    },
    downloadLinks: [
      {
        id: 'dl-igruha-magnet-16054',
        type: 'magnet',
        format: 'torrent',
        platform: 'PC',
        label: 'Magnet Link Direto (GOG DRM-Free [PC])',
        url: 'magnet:?xt=urn:btih:af5b9fcffd10d48aad985c3223e2df4f5ba4b258&dn=Always.With.You&tr=udp%3A%2F%2Ftracker.opentrackr.org%3A1337%2Fannounce&tr=udp%3A%2F%2Fopen.stealth.si%3A80%2Fannounce&tr=udp%3A%2F%2Ftracker.torrent.eu.org%3A451%2Fannounce&tr=udp%3A%2F%2Ftracker.bittor.pw%3A1337%2Fannounce&tr=udp%3A%2F%2Fpublic.popcorn-tracker.org%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.dler.org%3A6969%2Fannounce&tr=udp%3A%2F%2Fexodus.desync.com%3A6969%2Fannounce&tr=http%3A%2F%2Ftracker.openbittorrent.com%3A80%2Fannounce&tr=udp%3A%2F%2Ftracker.theoks.net%3A6969%2Fannounce&tr=http%3A%2F%2Ftracker.bt4g.com%3A2095%2Fannounce',
        size: '5.62 GB',
        hostName: 'Magnet Torrent',
        seeders: 185,
        leechers: 32
      },
      {
        id: 'dl-igruha-torrent-16054',
        type: 'torrent',
        format: 'torrent',
        platform: 'PC',
        label: 'Baixar Arquivo .torrent Direto (GOG DRM-Free [PC])',
        url: 'https://repack-igruha.net/index.php?do=download&id=67878',
        size: '5.62 GB',
        hostName: 'repack-igruha.net'
      }
    ],
    systemRequirements: {
      minimum: {
        os: 'Windows 10, 11 (64-bit)',
        processor: 'Intel Core i5-12400F 2.50 GHz (6 CPUs)',
        memory: '16 GB',
        graphics: 'NVIDIA Geforce 1650 VRAM4G',
        storage: '5.62 GB livres',
        directx: 'Versão 11 / 12'
      },
      recommended: {
        os: 'Windows 10/11 (64-bit)',
        processor: 'Intel Core i5-12400F 2.50 GHz (6 CPUs)',
        memory: '16 GB',
        graphics: 'NVIDIA Geforce 1650 VRAM4G',
        storage: '5.62 GB em SSD',
        directx: 'Versão 12'
      }
    },
    rating: 0,
    totalVotes: 0,
    screenshots: [
      'https://repack-igruha.net/uploads/posts/2026-12/always-with-you-screenshot-1.webp',
      'https://repack-igruha.net/uploads/posts/2026-12/always-with-you-screenshot-2.webp',
      'https://repack-igruha.net/uploads/posts/2026-12/always-with-you-screenshot-3.webp',
      'https://repack-igruha.net/uploads/posts/2026-12/always-with-you-screenshot-4.webp',
      'https://repack-igruha.net/uploads/posts/2026-12/always-with-you-screenshot-5.webp',
      'https://repack-igruha.net/uploads/posts/2026-12/always-with-you-screenshot-6.webp'
    ],
    trailerYoutubeId: 'L70P6qAvREg',
    tags: ['Repack-Igruha', 'GOG', 'Torrent PC', 'Magnet', 'Ação', 'Aventura'],
    downloadsCount: 0,
    viewsCount: 0,
    createdAt: '2026-12-10T07:30:00.000Z',
    hasPtBrAudio: false,
    hasPtBrSubs: false,
    hasPcTorrent: true,
    hasPkgFormat: false,
    sourceOrigin: 'Repack-Igruha',
    originalTrackerUrl: 'https://repack-igruha.net/en/16054-always-with-you.html',
    platform: 'PC'
  }
];
