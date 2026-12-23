import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

function devApiPlugin() {
  return {
    name: 'dev-api-middleware',
    configureServer(server: any) {
      server.middlewares.use(async (req: any, res: any, next: any) => {
        const url = new URL(req.url, 'http://localhost:3000');
        if (url.pathname === '/api/cheats') {
          try {
            const cheatsHandler = (await import('./api/cheats.ts')).default;
            const query = Object.fromEntries(url.searchParams.entries());
            let body: any = {};
            if (req.method === 'POST') {
              const buffers: any[] = [];
              for await (const chunk of req) {
                buffers.push(chunk);
              }
              const data = Buffer.concat(buffers).toString();
              try { body = JSON.parse(data); } catch {}
            }

            const vercelReq = {
              method: req.method,
              query,
              body,
              headers: req.headers
            };

            const vercelRes = {
              status(code: number) {
                res.statusCode = code;
                return this;
              },
              setHeader(name: string, value: string) {
                res.setHeader(name, value);
                return this;
              },
              json(data: any) {
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(data));
              },
              end() {
                res.end();
              }
            };

            await cheatsHandler(vercelReq, vercelRes);
            return;
          } catch (err: any) {
            console.error('Error in dev /api/cheats middleware:', err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err.message }));
            return;
          }
        }

        if (url.pathname === '/api/scan-source') {
          try {
            const scanHandler = (await import('./api/scan-source.ts')).default;
            const query = Object.fromEntries(url.searchParams.entries());
            let body: any = {};
            if (req.method === 'POST') {
              const buffers: any[] = [];
              for await (const chunk of req) {
                buffers.push(chunk);
              }
              const data = Buffer.concat(buffers).toString();
              try { body = JSON.parse(data); } catch {}
            }

            const vercelReq = {
              method: req.method,
              query,
              body,
              headers: req.headers
            };

            const vercelRes = {
              status(code: number) {
                res.statusCode = code;
                return this;
              },
              setHeader(name: string, value: string) {
                res.setHeader(name, value);
                return this;
              },
              json(data: any) {
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(data));
              },
              end() {
                res.end();
              }
            };

            await scanHandler(vercelReq, vercelRes);
            return;
          } catch (err: any) {
            console.error('Error in dev /api/scan-source middleware:', err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err.message }));
            return;
          }
        }
        if (url.pathname === '/api/cron-sync') {
          try {
            const cronHandler = (await import('./api/cron-sync.ts')).default;
            const query = Object.fromEntries(url.searchParams.entries());
            const vercelReq = {
              method: req.method,
              query,
              body: {},
              headers: req.headers
            };
            const vercelRes = {
              status(code: number) {
                res.statusCode = code;
                return this;
              },
              setHeader(name: string, value: string) {
                res.setHeader(name, value);
                return this;
              },
              json(data: any) {
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(data));
              },
              end() {
                res.end();
              }
            };
            await cronHandler(vercelReq, vercelRes);
            return;
          } catch (err: any) {
            console.error('Error in dev /api/cron-sync middleware:', err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err.message }));
            return;
          }
        }
        if (url.pathname === '/api/games') {
          try {
            const gamesHandler = (await import('./api/games.ts')).default;
            const query = Object.fromEntries(url.searchParams.entries());
            const vercelReq = {
              method: req.method,
              query,
              headers: req.headers
            };
            const vercelRes = {
              status(code: number) {
                res.statusCode = code;
                return this;
              },
              setHeader(name: string, value: string) {
                res.setHeader(name, value);
                return this;
              },
              json(data: any) {
                if (!res.getHeader('Content-Type')) {
                  res.setHeader('Content-Type', 'application/json');
                }
                res.end(JSON.stringify(data));
              },
              end() {
                res.end();
              }
            };
            await gamesHandler(vercelReq, vercelRes);
            return;
          } catch (err: any) {
            console.error('Error in dev /api/games middleware:', err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err.message }));
            return;
          }
        }
        if (url.pathname === '/api/dos-games') {
          try {
            const dosHandler = (await import('./api/dos-games.ts')).default;
            const query = Object.fromEntries(url.searchParams.entries());
            const vercelReq = {
              method: req.method,
              query,
              headers: req.headers
            };
            const vercelRes = {
              status(code: number) {
                res.statusCode = code;
                return this;
              },
              setHeader(name: string, value: string) {
                res.setHeader(name, value);
                return this;
              },
              json(data: any) {
                if (!res.getHeader('Content-Type')) {
                  res.setHeader('Content-Type', 'application/json');
                }
                res.end(JSON.stringify(data));
              },
              send(body: any) {
                res.end(body);
              },
              end(chunk?: any) {
                res.end(chunk);
              }
            };
            await dosHandler(vercelReq, vercelRes);
            return;
          } catch (err: any) {
            console.error('Error in dev /api/dos-games middleware:', err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err.message }));
            return;
          }
        }
        if (url.pathname === '/api/igruha') {
          try {
            const igruhaHandler = (await import('./api/igruha.ts')).default;
            const query = Object.fromEntries(url.searchParams.entries());
            const vercelReq = {
              method: req.method,
              query,
              headers: req.headers
            };
            const vercelRes = {
              status(code: number) {
                res.statusCode = code;
                return this;
              },
              setHeader(name: string, value: string) {
                res.setHeader(name, value);
                return this;
              },
              json(data: any) {
                if (!res.getHeader('Content-Type')) {
                  res.setHeader('Content-Type', 'application/json');
                }
                res.end(JSON.stringify(data));
              },
              end(chunk?: any) {
                res.end(chunk);
              }
            };
            await igruhaHandler(vercelReq, vercelRes);
            return;
          } catch (err: any) {
            console.error('Error in dev /api/igruha middleware:', err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err.message }));
            return;
          }
        }
        if (url.pathname === '/api/repacklab') {
          try {
            const rlHandler = (await import('./api/repacklab.ts')).default;
            const query = Object.fromEntries(url.searchParams.entries());
            const vercelReq = {
              method: req.method,
              query,
              headers: req.headers
            };
            const vercelRes = {
              status(code: number) {
                res.statusCode = code;
                return this;
              },
              setHeader(name: string, value: string) {
                res.setHeader(name, value);
                return this;
              },
              json(data: any) {
                if (!res.getHeader('Content-Type')) {
                  res.setHeader('Content-Type', 'application/json');
                }
                res.end(JSON.stringify(data));
              },
              end(chunk?: any) {
                res.end(chunk);
              }
            };
            await rlHandler(vercelReq, vercelRes);
            return;
          } catch (err: any) {
            console.error('Error in dev /api/repacklab middleware:', err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err.message }));
            return;
          }
        }
        if (url.pathname === '/api/retro-games') {
          try {
            const retroHandler = (await import('./api/retro-games.ts')).default;
            const query = Object.fromEntries(url.searchParams.entries());
            let body: any = {};
            if (req.method === 'POST') {
              const buffers: any[] = [];
              for await (const chunk of req) {
                buffers.push(chunk);
              }
              const data = Buffer.concat(buffers).toString();
              try { body = JSON.parse(data); } catch {}
            }
            const vercelReq = {
              method: req.method,
              query,
              body,
              headers: req.headers
            };
            const vercelRes = {
              status(code: number) {
                res.statusCode = code;
                return this;
              },
              setHeader(name: string, value: string) {
                res.setHeader(name, value);
                return this;
              },
              json(data: any) {
                if (!res.getHeader('Content-Type')) {
                  res.setHeader('Content-Type', 'application/json');
                }
                res.end(JSON.stringify(data));
              },
              send(bodyData: any) {
                res.end(bodyData);
              },
              end(chunk?: any) {
                res.end(chunk);
              }
            };
            await retroHandler(vercelReq, vercelRes);
            return;
          } catch (err: any) {
            console.error('Error in dev /api/retro-games middleware:', err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err.message }));
            return;
          }
        }
        if (url.pathname === '/api/upcoming-releases') {
          try {
            const upcomingHandler = (await import('./api/upcoming-releases.ts')).default;
            const query = Object.fromEntries(url.searchParams.entries());
            const vercelReq = {
              method: req.method,
              query,
              headers: req.headers
            };
            const vercelRes = {
              status(code: number) {
                res.statusCode = code;
                return this;
              },
              setHeader(name: string, value: string) {
                res.setHeader(name, value);
                return this;
              },
              json(data: any) {
                if (!res.getHeader('Content-Type')) {
                  res.setHeader('Content-Type', 'application/json');
                }
                res.end(JSON.stringify(data));
              },
              end(chunk?: any) {
                res.end(chunk);
              }
            };
            await upcomingHandler(vercelReq, vercelRes);
            return;
          } catch (err: any) {
            console.error('Error in dev /api/upcoming-releases middleware:', err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err.message }));
            return;
          }
        }
        if (url.pathname === '/api/igdb' || url.pathname === '/api/nexus') {
          try {
            const modPath = url.pathname === '/api/igdb' ? './api/igdb.ts' : './api/nexus.ts';
            const apiHandler = (await import(modPath)).default;
            const query = Object.fromEntries(url.searchParams.entries());
            let body: any = {};
            if (req.method === 'POST') {
              const buffers: any[] = [];
              for await (const chunk of req) {
                buffers.push(chunk);
              }
              const data = Buffer.concat(buffers).toString();
              try { body = JSON.parse(data); } catch {}
            }
            const vercelReq = { method: req.method, query, body, headers: req.headers };
            const vercelRes = {
              status(code: number) { res.statusCode = code; return this; },
              setHeader(name: string, value: string) { res.setHeader(name, value); return this; },
              json(data: any) {
                if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(data));
              },
              end() { res.end(); }
            };
            await apiHandler(vercelReq, vercelRes);
            return;
          } catch (err: any) {
            console.error(`Error in dev ${url.pathname} middleware:`, err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err.message }));
            return;
          }
        }
        if (url.pathname === '/api/sitemap' || url.pathname === '/sitemap.xml') {
          try {
            const sitemapHandler = (await import('./api/sitemap.ts')).default;
            const query = Object.fromEntries(url.searchParams.entries());
            const vercelReq = { method: req.method, query, headers: req.headers };
            const vercelRes = {
              status(code: number) { res.statusCode = code; return this; },
              setHeader(name: string, value: string) { res.setHeader(name, value); return this; },
              send(bodyData: string) { res.end(bodyData); },
              end() { res.end(); }
            };
            await sitemapHandler(vercelReq, vercelRes);
            return;
          } catch (err: any) {
            console.error('Error in dev /api/sitemap middleware:', err);
            res.statusCode = 500;
            res.end(err.message);
            return;
          }
        }
        next();
      });
    }
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), devApiPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
