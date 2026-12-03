# Third-Party Notices

KatenjoJS itself (`@katenjojs/core`) is licensed under the [MIT License](LICENSE) and contains no
third-party code.

The prebuilt platform packages `@katenjojs/tk-<os>-<cpu>` redistribute the third-party software
listed below. The full license texts ship inside every platform package in its `licenses/`
directory. If you redistribute an application that includes one of these packages (or a copy of
its `tk/` folder), include this file and the `licenses/` directory with it.

All components are built unmodified from their official upstream sources by
[`scripts/build-tk.sh`](scripts/build-tk.sh) in GitHub Actions, and published with npm provenance.

## Components in every platform package

| Component | Version | License | License file | Source |
|---|---|---|---|---|
| Tcl | 9.0.2 | Tcl/Tk License (BSD-style, SPDX: `TCL`) | `licenses/tcl.license.terms` | https://github.com/tcltk/tcl (tag `core-9-0-2`) |
| Tk | 9.0.2 | Tcl/Tk License (BSD-style, SPDX: `TCL`) | `licenses/tk.license.terms` | https://github.com/tcltk/tk (tag `core-9-0-2`) |
| LibTomMath (bundled with Tcl) | as shipped with Tcl 9.0.2 | The LibTom License (public domain dedication, SPDX: `Unlicense`) | `licenses/libtommath.LICENSE` | https://github.com/libtom/libtommath |

## Additional components in `@katenjojs/tk-win32-x64`

| Component | File | License | License file | Source |
|---|---|---|---|---|
| zlib 1.3.1 (prebuilt copy from Tcl's `compat/zlib`) | `tk/bin/zlib1.dll` | zlib License (SPDX: `Zlib`) | `licenses/zlib.LICENSE` | https://zlib.net |
| GCC runtime library (MinGW-w64, via MSYS2) | `tk/bin/libgcc_s_seh-1.dll` | GPL-3.0-or-later **with GCC Runtime Library Exception 3.1** | `licenses/mingw-gcc-libs/` | https://gcc.gnu.org, https://packages.msys2.org |
| winpthreads (MinGW-w64, via MSYS2) | `tk/bin/libwinpthread-1.dll` | MIT-style permissive license (see license file) | `licenses/mingw-winpthreads/` | https://www.mingw-w64.org, https://packages.msys2.org |

`tk/bin/libtommath.dll` is the LibTomMath library listed above.

The GCC Runtime Library Exception allows the runtime DLL to be redistributed together with
programs compiled by GCC under terms of your choice; it does not place GPL obligations on
KatenjoJS or on applications built with it.

## System libraries used but not redistributed

These are loaded from the operating system at runtime and are **not** included in any package:

- **Linux:** X11 (libX11, libXext, libXss), Xft, fontconfig, FreeType, zlib, glibc.
- **macOS:** Apple system frameworks (Cocoa, Carbon, CoreGraphics, …) and the system zlib.
- **Windows:** standard Windows system DLLs.

## Tcl/Tk license (summary)

Tcl and Tk are copyrighted by the Regents of the University of California, Sun Microsystems,
Inc., Scriptics Corporation, ActiveState Corporation, Apple Inc. and other parties. They may be
used, copied, modified, distributed and licensed for any purpose, commercial or not, provided that
existing copyright notices are retained in all copies and the license text is included verbatim
in any distribution. There is no fee and no requirement to release your own source code. The
software is provided "as is", without warranty. The authoritative text is in
`licenses/tcl.license.terms` and `licenses/tk.license.terms`.
