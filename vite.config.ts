import { defineConfig, type ViteDevServer } from 'vite';
import worker from './src/server/worker';
import { SWIM_LIMITS } from './src/simulation/swim';

/** Same-origin swim API on the pinned dev port. No second process. */
function swimApi() {
  return {
    name: 'pelagic-swim-api',
    configureServer(server: ViteDevServer) {
      server.middlewares.use((req, res, next) => {
        const message = req as {
          url?: string;
          method?: string;
          headers: { [key: string]: string | string[] | undefined };
        };
        const url = message.url ?? '';
        if (!url.startsWith('/api/')) {
          next();
          return;
        }
        void (async () => {
          const type = String(message.headers['content-type'] ?? '');
          if (
            message.method !== 'GET' &&
            message.method !== 'HEAD' &&
            !type.toLowerCase().startsWith('application/json')
          ) {
            res.statusCode = 415;
            res.setHeader('cache-control', 'no-store');
            res.end();
            return;
          }
          const chunks: Uint8Array[] = [];
          let total = 0;
          for await (const chunk of req as AsyncIterable<Uint8Array>) {
            const bytes =
              chunk instanceof Uint8Array ? chunk : new Uint8Array();
            if (bytes.byteLength === 0) continue;
            if (total + bytes.byteLength > SWIM_LIMITS.maxBody) {
              res.statusCode = 413;
              res.setHeader('content-type', 'application/json; charset=utf-8');
              res.setHeader('cache-control', 'no-store');
              res.end(JSON.stringify({ ok: false, error: 'too-large' }));
              return;
            }
            chunks.push(bytes);
            total += bytes.byteLength;
          }
          const body = new Uint8Array(total);
          let offset = 0;
          for (const chunk of chunks) {
            body.set(chunk, offset);
            offset += chunk.byteLength;
          }
          const headers = new Headers();
          if (type) headers.set('content-type', type);
          const origin = message.headers.origin;
          if (typeof origin === 'string') headers.set('origin', origin);
          const site = message.headers['sec-fetch-site'];
          if (typeof site === 'string') headers.set('sec-fetch-site', site);
          const request = new Request(`http://127.0.0.1:4392${url}`, {
            method: message.method ?? 'GET',
            headers,
            body:
              message.method === 'GET' || message.method === 'HEAD'
                ? null
                : body,
          });
          const response = await worker.fetch(request);
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(new Uint8Array(await response.arrayBuffer()));
        })();
      });
    },
  };
}

export default defineConfig(({ isSsrBuild }) => ({
  base: './',
  plugins: [swimApi()],
  server: { port: 4392, strictPort: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 650,
    rollupOptions: isSsrBuild
      ? {}
      : { output: { manualChunks: { three: ['three'] } } },
  },
}));
