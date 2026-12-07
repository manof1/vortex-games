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
for pub_file in ('public/robots.txt', 'public/sitemap.xml'):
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

msdos_files = [
    'index.html',
    'vite.config.ts',
    'vercel.json',
    'package.json',
    'api/dos-games.ts',
    'api/cron-sync.ts',
    'api/games.ts',
    'api/sitemap.ts',
    'scripts/sync-daily-backfill.js',
    'scripts/sync-dos-games.js',
    'src/types/index.ts',
    'src/services/dosGamesService.ts',
    'src/services/supabaseClient.ts',
    'src/services/urlRoutingService.ts',
    'src/services/autoSyncService.ts',
    'src/services/supabaseSchemaService.ts',
    'src/services/sourceScannerService.ts',
    'src/data/mockGames.ts',
    'src/data/thematicLists.ts',
    'src/context/GameContext.tsx',
    'src/utils/zipBrowserReader.ts',
    'src/utils/linkFilters.ts',
    'src/utils/imageUtils.ts',
    'src/utils/ratingUtils.ts',
    'src/utils/magnetUtils.ts',
    'src/components/FilterBar.tsx',
    'src/components/Header.tsx',
    'src/components/Footer.tsx',
    'src/components/HeroBanner.tsx',
    'src/components/SidebarBanners.tsx',
    'src/components/GameCard.tsx',
    'src/components/GameDetailModal.tsx',
    'src/components/DosGamesPlayer.tsx',
    'src/components/AdminPanelModal.tsx',
    'src/components/PkgTestLabModal.tsx',
    'src/components/GitHubUpdateTab.tsx',
    'src/components/UserMenuModal.tsx',
    'src/components/ConsoleAutomationHubTab.tsx',
    'src/components/SourceScannerModal.tsx',
    'src/App.tsx',
]

with zipfile.ZipFile('public/msdos-update.zip', 'w', zipfile.ZIP_DEFLATED) as mzip:
    for path in msdos_files:
        if os.path.isfile(path):
            mzip.write(path, path)

print(f'Updated public/vortex-games.zip ({len(all_project_files)} files), size: {os.path.getsize("public/vortex-games.zip")}')
print(f'Updated public/vortex-games-parte1.zip ({len(part1_files)} files), size: {os.path.getsize("public/vortex-games-parte1.zip")}')
print(f'Updated public/vortex-games-parte2.zip ({len(part2_files)} files), size: {os.path.getsize("public/vortex-games-parte2.zip")}')
print(f'Updated public/msdos-update.zip ({len(msdos_files)} files), size: {os.path.getsize("public/msdos-update.zip")}')
