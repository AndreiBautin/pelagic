import { parseSwimBatch, runSwimBatch, SWIM_LIMITS } from '../simulation/swim';

const json = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });

/**
 * Stateless swim worker. The browser keeps the last valid snapshot.
 * This handler only accepts a bounded batch and returns the stepped state.
 */
export const fetch: (request: Request) => Promise<Response> | Response = async (
  request,
) => {
  const url = new URL(request.url);
  if (url.pathname === '/api/health' && request.method === 'GET') {
    return json({ ok: true, service: 'pelagic-swim' }, 200);
  }
  if (url.pathname !== '/api/swim' || request.method !== 'POST') {
    return json({ ok: false, error: 'not-found' }, 404);
  }
  const raw = await request.text();
  if (raw.length > SWIM_LIMITS.maxBody) {
    return json({ ok: false, error: 'too-large' }, 413);
  }
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return json({ ok: false, error: 'malformed' }, 400);
  }
  const batch = parseSwimBatch(payload);
  if (!batch) return json({ ok: false, error: 'rejected' }, 400);
  const state = runSwimBatch(batch);
  return json({ ok: true, seq: batch.seq, state }, 200);
};

export default { fetch };
