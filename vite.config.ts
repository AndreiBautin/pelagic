import { defineConfig, type ViteDevServer } from 'vite';
import worker from './src/server/worker';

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
          const chunks: Uint8Array[] = [];
          for await (const chunk of req as AsyncIterable<Uint8Array>)
            chunks.push(chunk);
          let length = 0;
          for (const chunk of chunks) length += chunk.length;
          const body = new Uint8Array(length);
          let offset = 0;
          for (const chunk of chunks) {
            body.set(chunk, offset);
            offset += chunk.length;
          }
          const request = new Request(`http://127.0.0.1:4392${url}`, {
            method: message.method ?? 'GET',
            headers: {
              'content-type': String(message.headers['content-type'] ?? ''),
            },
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
