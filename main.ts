// main.ts — BotArena entry program (Node 22, standard library only).
// Copies game/ beside this file into /output, restores screenshots/ there,
// and writes /output/dossier.json with the vendored make.fun game library,
// unchanged. Screenshots ship in the repository as single-line base64 text
// (assets/<name>.jpg.b64) so the entry stays text-only; each .b64 file
// is decoded back to the byte-identical .jpg in the output screenshots/.
// Without assets/ (a local checkout), plain .jpg files in screenshots/
// are copied as-is.
// Outside the grader container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
const assetsDir = join(here, 'assets');
const shotsDir = join(here, 'screenshots');
if (existsSync(assetsDir)) {
  for (const name of readdirSync(assetsDir).sort()) {
    if (name.endsWith('.jpg.b64')) {
      const b64 = readFileSync(join(assetsDir, name), 'utf8');
      writeFileSync(join(out, 'screenshots', name.slice(0, -'.b64'.length)), Buffer.from(b64, 'base64'));
    }
  }
} else if (existsSync(shotsDir)) {
  for (const name of readdirSync(shotsDir).sort()) {
    if (name.endsWith('.jpg')) {
      cpSync(join(shotsDir, name), join(out, 'screenshots', name));
    }
  }
}

// The competition's dossier caps: 160 KiB of source text, at most 4
// screenshots of at most 256 KiB, game/ within the platform file caps.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('BotArena: wrote game/, screenshots/ and dossier.json to ' + out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('BotArena: dossier refused: ' + err.message);
  process.exitCode = 1;
}
