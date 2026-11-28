import { readFile } from 'node:fs/promises';

const site = await import('../dist/server/index.js');
const api = await import('../dist-server/worker.js');
const fetchSite = site.default.fetch;
const fetchApi = api.default.fetch;
const failures = [];
const expect = (ok, message) => {
  if (!ok) failures.push(message);
};

const page = await fetchSite(new Request('https://pelagic.local/'));
expect(page.status === 200, `GET / status ${page.status}`);
expect(
  page.headers.get('content-type') === 'text/html; charset=utf-8',
  'index mime',
);
expect(page.headers.get('cache-control') === 'no-cache', 'index cache');
const html = await page.text();
const unverified = await fetchSite(
  new Request('https://pelagic.local/verification.json'),
);
expect(
  unverified.status === 503,
  'ordinary build does not claim a verified release',
);
expect((await unverified.json()).passed === false, 'unverified receipt');
expect(
  unverified.headers.get('cache-control') === 'no-store',
  'receipt no-store',
);
expect(html.includes('id="ocean"'), 'index is the Pelagic page');
const script = html.match(/\.\/assets\/[^"]+\.js/)?.[0]?.slice(1);
const style = html.match(/\.\/assets\/[^"]+\.css/)?.[0]?.slice(1);
expect(Boolean(script && style), 'hashed assets referenced');

const asset = await fetchSite(new Request(`https://pelagic.local${script}`));
expect(asset.status === 200, 'hashed script status');
expect(
  asset.headers.get('content-type') === 'text/javascript; charset=utf-8',
  'script mime',
);
expect(
  asset.headers.get('cache-control') === 'public, max-age=31536000, immutable',
  'script cache',
);
const etag = asset.headers.get('etag');
const cached = await fetchSite(
  new Request(`https://pelagic.local${script}`, {
    headers: { 'if-none-match': etag ?? '' },
  }),
);
expect(cached.status === 304, `asset revalidation ${cached.status}`);

const css = await fetchSite(new Request(`https://pelagic.local${style}`));
expect(
  css.headers.get('content-type') === 'text/css; charset=utf-8',
  'css mime',
);
const icon = await fetchSite(new Request('https://pelagic.local/favicon.svg'));
expect(icon.status === 200, 'favicon status');
expect(icon.headers.get('content-type') === 'image/svg+xml', 'favicon mime');

const head = await fetchSite(
  new Request('https://pelagic.local/', { method: 'HEAD' }),
);
expect(head.status === 200, `HEAD / ${head.status}`);
expect((await head.text()) === '', 'HEAD has no body');
const missing = await fetchSite(
  new Request('https://pelagic.local/assets/missing.js'),
);
expect(missing.status === 404, `missing asset ${missing.status}`);
const posted = await fetchSite(
  new Request('https://pelagic.local/', { method: 'POST' }),
);
expect(posted.status === 405, `POST page ${posted.status}`);

const health = await fetchSite(new Request('https://pelagic.local/api/health'));
expect(health.status === 200, `health ${health.status}`);
expect(health.headers.get('cache-control') === 'no-store', 'api no-store');
const healthBody = await health.json();
expect(healthBody.service === 'pelagic-swim', 'health service');
const wrong = await fetchSite(
  new Request('https://pelagic.local/api/swim', { method: 'GET' }),
);
expect(wrong.status === 404, `GET swim ${wrong.status}`);

const animal = (species, x, y, z) => ({
  species,
  x,
  y,
  z,
  hx: 0,
  hy: 0,
  hz: 1,
  bank: 0,
  speed: 0,
  action: 100,
});
const swim = await fetchSite(
  new Request('https://pelagic.local/api/swim', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      seq: 1,
      steps: [0.05],
      input: {
        select: 'manta',
        release: false,
        yaw: 0,
        pitch: 0,
        forward: 1,
        strafe: 0,
        vertical: 0,
        action: false,
      },
      state: {
        time: 1,
        revision: 0,
        phase: 0.02,
        heightPhase: 0.4,
        centerX: 0,
        centerY: 0,
        centerZ: 0,
        controlled: null,
        blend: 0,
        freed: false,
        fired: null,
        animals: [
          animal('jellyfish', 0, 0.6, 0),
          animal('manta', 5, 0.5, 0),
          animal('hammerhead', -5, 0.2, 1),
        ],
      },
    }),
  }),
);
expect(swim.status === 200, `POST swim ${swim.status}`);
expect(swim.headers.get('cache-control') === 'no-store', 'swim no-store');
const swam = await swim.json();
expect(swam.ok === true && swam.state.controlled === 'manta', 'swim stepped');

const pure = await fetchApi(new Request('https://pelagic.local/api/health'));
expect(pure.status === 200, 'standalone api health');

const manifest = JSON.parse(
  await readFile('dist/.openai/hosting.json', 'utf8'),
);
const source = JSON.parse(await readFile('.openai/hosting.json', 'utf8'));
expect(
  manifest.project_id === 'appgprj_6b071b3e9eb4819193b3812db6f08626',
  'site id',
);
expect(!('static' in manifest) && !('static' in source), 'static omitted');
expect(JSON.stringify(manifest) === JSON.stringify(source), 'manifest copy');

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.info('Worker artifact routes, MIME, and swim POST passed.');
