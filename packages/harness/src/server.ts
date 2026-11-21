import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Variant } from './variants.ts';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
};

export interface AppServer {
  urlFor(variant: Variant): string;
  close(): Promise<void>;
}

/** Serves every variant's built app under /<variant-id>/ on one local port. */
export async function startServer(variants: Variant[]): Promise<AppServer> {
  for (const v of variants) {
    if (!fs.existsSync(path.join(v.distDir, 'index.html'))) {
      throw new Error(`Variant "${v.id}" is not built (${v.distDir}). Run \`npm run build\` first.`);
    }
  }
  const byId = new Map(variants.map((v) => [v.id, v]));

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const [, id, ...rest] = url.pathname.split('/');
    const variant = byId.get(id ?? '');
    if (!variant) {
      res.writeHead(404).end('Unknown variant');
      return;
    }
    const rel = rest.join('/') || 'index.html';
    const file = path.normalize(path.join(variant.distDir, rel));
    if (!file.startsWith(variant.distDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404).end('Not found');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  return {
    urlFor: (v) => `http://127.0.0.1:${port}/${v.id}/`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
