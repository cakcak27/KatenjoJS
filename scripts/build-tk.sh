#!/usr/bin/env bash
# Build a relocatable Tcl/Tk 9 into npm/tk-<os>-<cpu>/tk
# Usage: scripts/build-tk.sh <os> <cpu>      (os: linux | darwin | win32)
# Windows: run inside MSYS2 MINGW64 shell (needs: make zip mingw-w64-x86_64-gcc).
# Linux needs patchelf; the smoke test needs xvfb-run.
set -euo pipefail

OS="$1"; CPU="$2"
VER="${TCLTK_VERSION:-9.0.2}"
TAG="core-${VER//./-}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PKG="$ROOT/npm/tk-$OS-$CPU"
OUT="$PKG/tk"
WORK="$(mktemp -d)"
JOBS="$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 4)"

rm -rf "$OUT"; mkdir -p "$OUT"
git clone -q --depth 1 --branch "$TAG" https://github.com/tcltk/tcl.git "$WORK/tcl"
git clone -q --depth 1 --branch "$TAG" https://github.com/tcltk/tk.git  "$WORK/tk"

# --disable-zipfs: Tcl 9 otherwise appends its script library as a zip to the end of the
# shared library. install_name_tool (macOS) and patchelf (Linux) cannot safely rewrite such
# files, and Tk's zip step needs an extra `zip`/minizip tool on Windows. Plain lib/tcl9.0 and
# lib/tk9.0 directories are found relative to the executable, so the folder stays relocatable.
COMMON=(--prefix="$OUT" --disable-zipfs)

case "$OS" in
  linux)
    (cd "$WORK/tcl/unix" && ./configure "${COMMON[@]}" && make -j"$JOBS" && make install)
    (cd "$WORK/tk/unix"  && ./configure "${COMMON[@]}" --with-tcl="$OUT/lib" && make -j"$JOBS" && make install)
    # Replace the absolute build-prefix rpath with paths relative to each binary.
    # `make install` leaves binaries/libraries read-only (mode 555), so make them writable first.
    chmod u+w "$OUT"/bin/* "$OUT"/lib/*.so
    patchelf --set-rpath '$ORIGIN/../lib' "$OUT/bin/wish9.0" "$OUT/bin/tclsh9.0"
    for so in "$OUT"/lib/*.so; do patchelf --set-rpath '$ORIGIN' "$so"; done
    ;;
  darwin)
    (cd "$WORK/tcl/unix" && ./configure "${COMMON[@]}" && make -j"$JOBS" && make install)
    (cd "$WORK/tk/unix"  && ./configure "${COMMON[@]}" --with-tcl="$OUT/lib" --enable-aqua && make -j"$JOBS" && make install)
    # Make dylib references relative to the executable so the folder is relocatable.
    # `make install` leaves binaries/libraries read-only (mode 555), so make them writable first.
    chmod u+w "$OUT"/bin/* "$OUT"/lib/*.dylib
    for f in "$OUT"/bin/wish9.0 "$OUT"/bin/tclsh9.0 "$OUT"/lib/*.dylib; do
      for dep in $(otool -L "$f" | awk '{print $1}' | grep "^$OUT/lib/" || true); do
        install_name_tool -change "$dep" "@executable_path/../lib/$(basename "$dep")" "$f"
      done
    done
    for d in "$OUT"/lib/*.dylib; do install_name_tool -id "@rpath/$(basename "$d")" "$d"; done
    codesign --force --sign - "$OUT"/lib/*.dylib "$OUT"/bin/wish9.0 "$OUT"/bin/tclsh9.0
    ;;
  win32)
    (cd "$WORK/tcl/win" && ./configure "${COMMON[@]}" --enable-64bit && make -j"$JOBS" && make install)
    (cd "$WORK/tk/win"  && ./configure "${COMMON[@]}" --enable-64bit --with-tcl="$WORK/tcl/win" && make -j"$JOBS" && make install)
    # MinGW runtime DLLs next to wish90.exe so it runs outside MSYS2.
    for dll in libgcc_s_seh-1.dll libwinpthread-1.dll; do
      if [ -f "/mingw64/bin/$dll" ]; then cp "/mingw64/bin/$dll" "$OUT/bin/"; fi
    done
    ;;
  *) echo "unknown os $OS"; exit 1 ;;
esac

# Trim what an app never needs at runtime.
rm -rf "$OUT/include" "$OUT/share/man" "$OUT"/lib/pkgconfig "$OUT"/lib/*.a "$OUT"/lib/*Config.sh \
       "$OUT"/lib/tk9.0/demos

# --- Third-party license texts (see THIRD_PARTY_NOTICES.md / OPEN_SOURCE_POLICY.md) ---------
# Every redistributed component must ship its license text. Fail the build rather than publish
# a package with a missing notice.
LIC="$PKG/licenses"
rm -rf "$LIC" "$PKG/LICENSE.tcltk"; mkdir -p "$LIC"
cp "$WORK/tcl/license.terms"     "$LIC/tcl.license.terms"
cp "$WORK/tk/license.terms"      "$LIC/tk.license.terms"
cp "$WORK/tcl/libtommath/LICENSE" "$LIC/libtommath.LICENSE"   # compiled into / shipped with Tcl
cp "$ROOT/THIRD_PARTY_NOTICES.md" "$PKG/THIRD_PARTY_NOTICES.md"

if [ "$OS" = win32 ]; then
  # zlib1.dll is the prebuilt copy from Tcl's source tree (compat/zlib).
  cp "$WORK/tcl/compat/zlib/LICENSE" "$LIC/zlib.LICENSE"

  # Licenses of the MinGW runtime DLLs, taken from the MSYS2 packages that provided them.
  copy_msys_license() {   # <dest-dir> <candidate MSYS2 license dir names...>
    local dest="$1"; shift
    for n in "$@"; do
      if [ -d "/mingw64/share/licenses/$n" ]; then
        mkdir -p "$LIC/$dest"; cp -r "/mingw64/share/licenses/$n/." "$LIC/$dest/"; return 0
      fi
    done
    echo "License directory for $dest not found (tried: $*). Available:" >&2
    ls /mingw64/share/licenses >&2
    exit 1
  }
  if [ -f "$OUT/bin/libgcc_s_seh-1.dll" ]; then
    copy_msys_license mingw-gcc-libs gcc-libs gcc
  fi
  if [ -f "$OUT/bin/libwinpthread-1.dll" ]; then
    copy_msys_license mingw-winpthreads libwinpthread winpthreads libwinpthread-git winpthreads-git
  fi
fi
echo "Bundled license files:"; find "$LIC" -type f | sed "s#^$PKG/##"

# Smoke test from a relocated copy, so a leftover absolute path to the build prefix would fail.
RELOC="$WORK/relocated"
mv "$OUT" "$RELOC"
WISH=""
for c in "$RELOC/bin/wish9.0" "$RELOC/bin/wish90.exe"; do
  if [ -f "$c" ]; then WISH="$c"; break; fi
done
if [ -z "$WISH" ]; then echo "wish not found in $RELOC/bin:"; ls -la "$RELOC/bin"; exit 1; fi
echo 'puts "Tk [package require Tk] | tcl_library [info library] | tk_library $tk_library"; exit' > "$WORK/v.tcl"
if [ "$OS" = linux ]; then xvfb-run -a "$WISH" "$WORK/v.tcl"; else "$WISH" "$WORK/v.tcl"; fi
mv "$RELOC" "$OUT"
du -sh "$OUT"
