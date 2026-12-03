// Generates npm/tk-<os>-<cpu>/{package.json,index.cjs} and syncs
// optionalDependencies in packages/core/package.json (version comes from there too).
// Binaries themselves are placed in npm/tk-<os>-<cpu>/tk/ by CI (scripts/build-tk.sh).
//
//   node scripts/gen-platform-packages.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PLATFORMS, TCLTK_VERSION, pkgDir, pkgName } from './platforms.mjs';

const root = path.resolve(import.meta.dirname, '..');
const corePkgPath = path.join(root, 'packages', 'core', 'package.json');
const corePkg = JSON.parse(readFileSync(corePkgPath, 'utf8'));

corePkg.optionalDependencies = {};

for (const p of PLATFORMS) {
  const dir = path.join(root, pkgDir(p));
  mkdirSync(path.join(dir, 'tk'), { recursive: true });

  writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
    name: pkgName(p),
    version: corePkg.version,
    description: `Prebuilt Tcl/Tk ${TCLTK_VERSION} for KatenjoJS (${p.os}-${p.cpu})`,
    license: 'TCL',
    os: [p.os],
    cpu: [p.cpu],
    main: 'index.cjs',
    files: ['index.cjs', 'tk/', 'licenses/', 'THIRD_PARTY_NOTICES.md'],
    tcltkVersion: TCLTK_VERSION,
    repository: { ...corePkg.repository, directory: pkgDir(p) },
  }, null, 2) + '\n');

  writeFileSync(path.join(dir, 'index.cjs'), `const path = require('node:path');
module.exports = {
  tcltkVersion: ${JSON.stringify(TCLTK_VERSION)},
  home: path.join(__dirname, 'tk'),
  wish: path.join(__dirname, 'tk', ${JSON.stringify(p.wish)}),
};
`);

  corePkg.optionalDependencies[pkgName(p)] = corePkg.version;
}

writeFileSync(corePkgPath, JSON.stringify(corePkg, null, 2) + '\n');
console.log(`Generated ${PLATFORMS.length} platform packages (v${corePkg.version}).`);
