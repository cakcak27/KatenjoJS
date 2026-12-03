// Single source of truth for the prebuilt Tk platform packages.
export const TCLTK_VERSION = '9.0.2';

export const PLATFORMS = [
  { os: 'win32', cpu: 'x64', wish: 'bin/wish90.exe' },
  { os: 'linux', cpu: 'x64', wish: 'bin/wish9.0' },
  { os: 'linux', cpu: 'arm64', wish: 'bin/wish9.0' },
  { os: 'darwin', cpu: 'x64', wish: 'bin/wish9.0' },
  { os: 'darwin', cpu: 'arm64', wish: 'bin/wish9.0' },
];

export const pkgName = ({ os, cpu }) => `@katenjojs/tk-${os}-${cpu}`;
export const pkgDir = ({ os, cpu }) => `npm/tk-${os}-${cpu}`;
