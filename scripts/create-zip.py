import os
import zipfile

os.makedirs('public', exist_ok=True)
exclude_dirs = {'.git', 'node_modules', 'dist', '.cache', '__pycache__', 'public'}
exclude_files = {
    'vortex-games.zip',
    'vortex-games-parte1.zip',
    'vortex-games-parte2.zip',
    'msdos-update.zip',
    'bun.lock',
}

all_project_files = []
for root, dirs, files in os.walk('.'):
    dirs[:] = sorted(d for d in dirs if d not in exclude_dirs and not d.startswith('.'))
    for f in sorted(files):
        if f in exclude_files or f.endswith('.pyc'):
            continue
        filepath = os.path.join(root, f)
        arcname = os.path.relpath(filepath, '.')
        all_project_files.append((filepath, arcname))

# Incluir arquivos estáticos públicos essenciais (exceto zips e capturas)
for pub_file in (
    'public/robots.txt',
    'public/sitemap.xml',
    'public/covers/psp.svg',
    'public/covers/psvita.svg',
    'public/covers/wii.svg',
    'public/covers/dreamcast.svg',
):
    if os.path.isfile(pub_file):
        all_project_files.append((pub_file, pub_file))

all_project_files.sort(key=lambda item: item[1])

with zipfile.ZipFile('public/vortex-games.zip', 'w', zipfile.ZIP_DEFLATED) as zipf:
    for filepath, arcname in all_project_files:
        zipf.write(filepath, arcname)

mid = (len(all_project_files) + 1) // 2
part1_files = all_project_files[:mid]
part2_files = all_project_files[mid:]

with zipfile.ZipFile('public/vortex-games-parte1.zip', 'w', zipfile.ZIP_DEFLATED) as z1:
    for filepath, arcname in part1_files:
        z1.write(filepath, arcname)

with zipfile.ZipFile('public/vortex-games-parte2.zip', 'w', zipfile.ZIP_DEFLATED) as z2:
    for filepath, arcname in part2_files:
        z2.write(filepath, arcname)

# Pacote de atualização rápida (mantendo sempre <= 90 arquivos para respeitar o limite de 100 arquivos por upload no GitHub Web)
msdos_files = [
    'README.md',
    'index.html',
    'vite.config.ts',
    'vercel.json',
    'package.json',
    'supabase/schema.sql',
    'api/dos-games.ts',
    'api/retro-games.ts',
    'api/igruha.ts',
    'api/repacklab.ts',
    'api/cron-sync.ts',
    'api/games.ts',
    'api/upcoming-releases.ts',
    'api/sitemap.ts',
    'api/igdb.ts',
    'api/nexus.ts',
    'scripts/sync-daily-backfill.js',
    'scripts/sync-dos-games.js',
    'scripts/sync-igruha.js',
    'scripts/sync-repacklab.js',
    'scripts/export-catalog-snapshot.js',
    'scripts/create-zip.py',
    'src/types/index.ts',
    'src/services/dosGamesService.ts',
    'src/services/retroPlayerService.ts',
    'src/services/igruhaService.ts',
    'src/services/repackLabService.ts',
    'src/services/supabaseClient.ts',
    'src/services/urlRoutingService.ts',
    'src/services/autoSyncService.ts',
    'src/services/supabaseSchemaService.ts',
    'src/services/sourceScannerService.ts',
    'src/services/pkgScraperService.ts',
    'src/services/consoleAutoPostService.ts',
    'src/services/zukoTapochekService.ts',
    'src/data/mockGames.ts',
    'src/data/igruhaPresets.ts',
    'src/data/repackLabPresets.ts',
    'src/data/thematicLists.ts',
    'src/data/pkgTestLabGames.ts',
    'src/data/supabasePresets.ts',
    'src/data/zukoTapochekPresets.ts',
    'src/i18n/translations.ts',
    'src/context/GameContext.tsx',
    'src/utils/adultUtils.ts',
    'src/utils/zipBrowserReader.ts',
    'src/utils/jsdosComposer.ts',
    'src/utils/linkFilters.ts',
    'src/utils/imageUtils.ts',
    'src/utils/ratingUtils.ts',
    'src/utils/magnetUtils.ts',
    'src/components/AuthModal.tsx',
    'src/components/CreatorAuthModal.tsx',
    'src/components/FilterBar.tsx',
    'src/components/Header.tsx',
    'src/components/Footer.tsx',
    'src/components/HeroBanner.tsx',
    'src/components/SidebarBanners.tsx',
    'src/components/GameCard.tsx',
    'src/components/GameDetailModal.tsx',
    'src/components/GameRequestModal.tsx',
    'src/components/DosGamesPlayer.tsx',
    'src/components/RetroGamesPlayer.tsx',
    'src/components/RetroRankingModal.tsx',
    'src/components/AdminPanelModal.tsx',
    'src/components/PkgTestLabModal.tsx',
    'src/components/GitHubUpdateTab.tsx',
    'src/components/UserMenuModal.tsx',
    'src/components/UserLibraryView.tsx',
    'src/components/ConsoleAutomationHubTab.tsx',
    'src/components/SourceScannerModal.tsx',
    'src/components/ReleaseCalendarSection.tsx',
    'src/App.tsx',
    'public/covers/psp.svg',
    'public/covers/psvita.svg',
    'public/covers/wii.svg',
    'public/covers/dreamcast.svg',
]

existing_update_files = [p for p in msdos_files if os.path.isfile(p)]
if len(existing_update_files) > 95:
    raise RuntimeError(f'Pacote de atualização ultrapassou o limite seguro do GitHub Web (100 arquivos): {len(existing_update_files)}')

with zipfile.ZipFile('public/msdos-update.zip', 'w', zipfile.ZIP_DEFLATED) as mzip:
    for path in existing_update_files:
        mzip.write(path, path)

# Garantir que nenhum arquivo individual exceda o limite de 25 MB do upload web do GitHub
oversized = [p for _, p in all_project_files if os.path.isfile(p) and os.path.getsize(p) > 24 * 1024 * 1024]
if oversized:
    raise RuntimeError(f'Arquivos acima do limite de 25 MB do GitHub Web: {oversized}')

print(f'Updated public/vortex-games.zip ({len(all_project_files)} files), size: {os.path.getsize("public/vortex-games.zip")}')
print(f'Updated public/vortex-games-parte1.zip ({len(part1_files)} files), size: {os.path.getsize("public/vortex-games-parte1.zip")}')
print(f'Updated public/vortex-games-parte2.zip ({len(part2_files)} files), size: {os.path.getsize("public/vortex-games-parte2.zip")}')
print(f'Updated public/msdos-update.zip ({len(existing_update_files)} files), size: {os.path.getsize("public/msdos-update.zip")}')
