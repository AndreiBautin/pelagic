import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
if (git('status', '--porcelain'))
  throw new Error('Commit reviewed source before preparing a deployment.');
const commit = git('rev-parse', 'HEAD');
const result = spawnSync(
  process.platform === 'win32' ? 'npm.cmd' : 'npm',
  ['run', 'verify'],
  { stdio: 'inherit', shell: process.platform === 'win32' },
);
if (result.status !== 0)
  throw new Error('Verification failed; no release receipt.');
if (git('rev-parse', 'HEAD') !== commit || git('status', '--porcelain'))
  throw new Error(
    'Source changed during verification; commit and verify again.',
  );
const files = {};
function digest(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    const relative = full.replaceAll('\\', '/');
    // The receipt cannot hash itself; every executable and client asset is covered.
    if (
      relative === 'dist/server/provenance.js' ||
      relative === 'dist/verification.json'
    )
      continue;
    if (entry.isDirectory()) digest(full);
    else
      files[relative] = createHash('sha256')
        .update(readFileSync(full))
        .digest('hex');
  }
}
digest('dist');
const receipt = JSON.stringify(
  { commit, gate: 'npm run verify', passed: true, files },
  null,
  2,
);
writeFileSync('dist/verification.json', receipt + '\n');
writeFileSync('dist/server/provenance.js', `export default ${receipt};\n`);
process.stdout.write(`Deployment gate passed for ${commit}.\n`);
