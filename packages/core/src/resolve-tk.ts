import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);

interface BundledTk {
  tcltkVersion: string;
  home: string;
  wish: string;
}

/** Name of the prebuilt Tk package for this machine, e.g. @katenjojs/tk-win32-x64 */
export function bundledPackageName(
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
): string {
  return `@katenjojs/tk-${platform}-${arch}`;
}

/** Path to the bundled wish binary, or null if the platform package is not installed. */
export function bundledWish(): string | null {
  try {
    const pkg = require(bundledPackageName()) as BundledTk;
    return pkg?.wish && existsSync(pkg.wish) ? pkg.wish : null;
  } catch {
    return null;
  }
}

/** System binaries, newest naming first. Windows Tcl 9 ships wish90.exe. */
export function systemWishCandidates(platform: NodeJS.Platform = process.platform): string[] {
  return platform === 'win32'
    ? ['wish90', 'wish90t', 'wish9.0', 'wish']
    : ['wish9.0', 'wish9', 'wish'];
}

/**
 * Default install locations of Tcl/Tk 9 that are usually NOT on PATH, filtered to those that exist.
 * Windows: Magicsplat installs per-user to %LOCALAPPDATA%\Apps\Tcl90 and machine-wide to
 * %ProgramFiles%\Tcl90. Without this, Git for Windows' wish 8.6 on PATH would shadow them.
 */
export function knownWishPaths(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  exists: (p: string) => boolean = existsSync,
): string[] {
  if (platform !== 'win32') return [];
  const p = path.win32;
  const dirs = [
    env.LOCALAPPDATA && p.join(env.LOCALAPPDATA, 'Apps', 'Tcl90'),
    env.ProgramFiles && p.join(env.ProgramFiles, 'Tcl90'),
    'C:\\Tcl90',
    'C:\\Tcl',
  ].filter((d): d is string => !!d);
  return dirs.map((d) => p.join(d, 'bin', 'wish90.exe')).filter((f) => exists(f));
}

/**
 * Resolution order:
 *   1. explicit option / KATENJO_WISH
 *   2. bundled @katenjojs/tk-<platform>-<arch>   (installed automatically by npm)
 *   3. known install locations (Windows: Magicsplat Tcl90 dirs)
 *   4. system wish on PATH (wish9.0, wish90, ...)
 */
export function wishCandidates(explicit?: string | null): string[] {
  if (explicit) return [explicit];
  if (process.env.KATENJO_WISH) return [process.env.KATENJO_WISH];
  const list: string[] = [];
  const bundled = bundledWish();
  if (bundled) list.push(bundled);
  if (process.env.KATENJO_NO_SYSTEM_TK !== '1') {
    list.push(...knownWishPaths(), ...systemWishCandidates());
  }
  return list;
}

export function tkInstallHint(): string {
  const example = process.platform === 'win32'
    ? '%LOCALAPPDATA%\\Apps\\Tcl90\\bin\\wish90.exe'
    : '/usr/local/bin/wish9.0';
  return [
    `Bundled Tk package "${bundledPackageName()}" is not installed.`,
    '  - Run "npm install" again without --omit=optional, or',
    `  - Install Tcl/Tk 9 manually and set KATENJO_WISH=${example}`,
  ].join('\n');
}
