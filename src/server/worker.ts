import { parseSwimBatch, runSwimBatch, SWIM_LIMITS } from '../simulation/swim';

const json = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });

/** Reads at most `max` bytes, then cancels. Does not buffer an unbounded body. */
export async function readBoundedBytes(
  body: ReadableStream<Uint8Array> | null,
  max: number,
): Promise<Uint8Array | 'too-large' | 'read-error'> {
  if (!body) return new Uint8Array();
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total <= max) {
      const piece = await reader.read();
      if (piece.done) break;
      const value = piece.value;
      if (!value || value.byteLength === 0) continue;
      if (total + value.byteLength > max) {
        await reader.cancel();
        return 'too-large';
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } catch {
    try {
      await reader.cancel();
    } catch {
      /* The caller already failed the read. */
    }
    return 'read-error';
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) return false;
    } catch {
      return false;
    }
  }
  const site = request.headers.get('sec-fetch-site');
  return site !== 'cross-site';
}

function jsonMedia(request: Request): boolean {
  const type = request.headers.get('content-type') ?? '';
  return type.toLowerCase().startsWith('application/json');
}

/**
 * Stateless swim worker. The browser keeps the last valid snapshot.
 * This handler only accepts a bounded batch and returns the stepped state.
 */
export const fetch: (request: Request) => Promise<Response> | Response = async (
  request,
) => {
  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    return json({ ok: false, error: 'malformed' }, 400);
  }
  if (!sameOrigin(request)) return json({ ok: false, error: 'origin' }, 403);
  if (url.pathname === '/api/health' && request.method === 'GET') {
    return json({ ok: true, service: 'pelagic-swim' }, 200);
  }
  if (url.pathname !== '/api/swim' || request.method !== 'POST') {
    return json({ ok: false, error: 'not-found' }, 404);
  }
  if (!jsonMedia(request)) return json({ ok: false, error: 'media' }, 415);
  const bytes = await readBoundedBytes(request.body, SWIM_LIMITS.maxBody);
  if (bytes === 'too-large')
    return json({ ok: false, error: 'too-large' }, 413);
  if (bytes === 'read-error') return json({ ok: false, error: 'read' }, 400);
  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return json({ ok: false, error: 'malformed' }, 400);
  }
  const batch = parseSwimBatch(payload);
  if (!batch) return json({ ok: false, error: 'rejected' }, 400);
  const state = runSwimBatch(batch);
  return json({ ok: true, seq: batch.seq, state }, 200);
};

export default { fetch };
