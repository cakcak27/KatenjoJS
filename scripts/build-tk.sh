#!/usr/bin/env bash
# Build a relocatable Tcl/Tk 9 into npm/tk-<os>-<cpu>/tk
# Usage: scripts/build-tk.sh <os> <cpu>      (os: linux | darwin | win32)
# Windows: run inside MSYS2 MINGW64 shell.
set -euo pipefail

OS="$1"; CPU="$2"
VER="${TCLTK_VERSION:-9.0.2}"
TAG="core-${VER//./-}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/npm/tk-$OS-$CPU/tk"
WORK="$(mktemp -d)"
JOBS="$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 4)"

rm -rf "$OUT"; mkdir -p "$OUT"
git clone -q --depth 1 --branch "$TAG" https://github.com/tcltk/tcl.git "$WORK/tcl"
git clone -q --depth 1 --branch "$TAG" https://github.com/tcltk/tk.git  "$WORK/tk"

case "$OS" in
  linux)
    export LDFLAGS='-Wl,-rpath,$ORIGIN/../lib'
    (cd "$WORK/tcl/unix" && ./configure --prefix="$OUT" && make -j"$JOBS" && make install)
    (cd "$WORK/tk/unix"  && ./configure --prefix="$OUT" --with-tcl="$OUT/lib" && make -j"$JOBS" && make install)
    ;;
  darwin)
    (cd "$WORK/tcl/unix" && ./configure --prefix="$OUT" && make -j"$JOBS" && make install)
    (cd "$WORK/tk/unix"  && ./configure --prefix="$OUT" --with-tcl="$OUT/lib" --enable-aqua && make -j"$JOBS" && make install)
    # Make dylib references relative to the executable so the folder is relocatable.
    for f in "$OUT"/bin/wish9.0 "$OUT"/lib/*.dylib; do
      for dep in $(otool -L "$f" | awk '{print $1}' | grep "^$OUT/lib/" || true); do
        install_name_tool -change "$dep" "@executable_path/../lib/$(basename "$dep")" "$f"
      done
    done
    for d in "$OUT"/lib/*.dylib; do install_name_tool -id "@rpath/$(basename "$d")" "$d"; done
    codesign --force --sign - "$OUT"/lib/*.dylib "$OUT"/bin/wish9.0
    ;;
  win32)
    (cd "$WORK/tcl/win" && ./configure --prefix="$OUT" --enable-64bit && make -j"$JOBS" && make install)
    (cd "$WORK/tk/win"  && ./configure --prefix="$OUT" --enable-64bit --with-tcl="$WORK/tcl/win" && make -j"$JOBS" && make install)
    # MinGW runtime DLLs next to wish90.exe so it runs outside MSYS2.
    for dll in libgcc_s_seh-1.dll libwinpthread-1.dll; do
      [ -f "/mingw64/bin/$dll" ] && cp "/mingw64/bin/$dll" "$OUT/bin/" || true
    done
    ;;
  *) echo "unknown os $OS"; exit 1 ;;
esac

# Trim what an app never needs at runtime.
rm -rf "$OUT/include" "$OUT/share/man" "$OUT"/lib/pkgconfig "$OUT"/lib/*.a "$OUT"/lib/*Config.sh
cp "$WORK/tk/license.terms" "$ROOT/npm/tk-$OS-$CPU/LICENSE.tcltk"

# Smoke test: must report Tk 9.x
WISH="$(ls "$OUT"/bin/wish9* "$OUT"/bin/wish90*.exe 2>/dev/null | head -1)"
echo 'puts [package require Tk]; exit' > "$WORK/v.tcl"
if [ "$OS" = linux ]; then xvfb-run -a "$WISH" "$WORK/v.tcl"; else "$WISH" "$WORK/v.tcl"; fi
du -sh "$OUT"
