import os
import zipfile

os.makedirs('public', exist_ok=True)
exclude_dirs = {'.git', 'node_modules', 'dist', '.cache', '__pycache__', 'public'}
exclude_files = {'vortex-games.zip', 'msdos-update.zip', 'bun.lock'}

with zipfile.ZipFile('public/vortex-games.zip', 'w', zipfile.ZIP_DEFLATED) as zipf:
    for root, dirs, files in os.walk('.'):
        dirs[:] = [d for d in dirs if d not in exclude_dirs and not d.startswith('.')]
        for f in files:
            if f in exclude_files or f.endswith('.pyc'):
                continue
            filepath = os.path.join(root, f)
            arcname = os.path.relpath(filepath, '.')
            zipf.write(filepath, arcname)

    # Incluir arquivos estáticos públicos essenciais (exceto zips e capturas)
    for pub_file in ('public/robots.txt', 'public/sitemap.xml'):
        if os.path.isfile(pub_file):
            zipf.write(pub_file, pub_file)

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

print('Updated public/vortex-games.zip, size:', os.path.getsize('public/vortex-games.zip'))
print('Updated public/msdos-update.zip, size:', os.path.getsize('public/msdos-update.zip'))
