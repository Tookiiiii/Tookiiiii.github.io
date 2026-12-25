import fs from 'node:fs';
import path from 'node:path';

const MIME_MAP = {
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.pf_meta': 'application/octet-stream',
  '.pf_index': 'application/octet-stream',
  '.pf_fragment': 'application/octet-stream',
  '.pf_filter': 'application/octet-stream',
  '.wasm': 'application/wasm',
};

/**
 * Dev-only Vite middleware to serve prebuilt Pagefind assets from
 * .vercel/output/static/pagefind (or dist/client/pagefind) at /pagefind/*.
 */
export function pagefindDevVitePlugin() {
  return {
    name: 'senrizan-pagefind-dev',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) return next();
        const urlPath = req.url.split('?')[0].split('#')[0];
        if (!urlPath.startsWith('/pagefind/')) return next();

        let rel = '';
        try {
          rel = decodeURIComponent(urlPath.slice('/pagefind/'.length));
        } catch {
          res.statusCode = 400;
          res.end('Bad Request');
          return;
        }
        if (!rel || rel.includes('\0')) return next();

        const root = process.cwd();
        const bases = [
          path.resolve(root, '.vercel', 'output', 'static', 'pagefind'),
          path.resolve(root, 'dist', 'client', 'pagefind'),
        ];

        for (const baseDir of bases) {
          const target = path.resolve(baseDir, rel);
          if (!target.startsWith(baseDir + path.sep)) {
            res.statusCode = 403;
            res.end('Forbidden');
            return;
          }
          if (fs.existsSync(target) && fs.statSync(target).isFile()) {
            const ext = path.extname(target).toLowerCase();
            res.setHeader('Content-Type', MIME_MAP[ext] || 'application/octet-stream');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            fs.createReadStream(target).pipe(res);
            return;
          }
        }

        next();
      });
    },
  };
}
