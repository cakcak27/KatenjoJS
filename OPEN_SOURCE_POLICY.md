# Open Source Policy

This document explains how KatenjoJS is licensed, how it handles the third-party software it
redistributes (mainly Tcl/Tk), and what you need to do when you ship an application built with it.

## 1. Project license

- All code in this repository written for KatenjoJS (the `@katenjojs/core` package, examples,
  scripts and CI configuration) is licensed under the [MIT License](LICENSE).
- Contributions are accepted under the same MIT License. By opening a pull request you confirm
  that you have the right to submit the code under that license.

## 2. Third-party software we redistribute

KatenjoJS does not embed Tcl/Tk source code in `@katenjojs/core`. It talks to a separate `wish`
process. Prebuilt Tcl/Tk binaries are distributed in separate per-platform packages
(`@katenjojs/tk-<os>-<cpu>`). The full list of components, versions and licenses is in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

We follow these rules for every redistributed component:

1. **Permissive licenses only.** Components we ship must use a permissive license (for example
   Tcl/Tk, BSD, MIT, zlib, Unlicense/public domain). Copyleft code (GPL, LGPL, AGPL, MPL, …) is
   not redistributed. The only exception is a compiler runtime that is covered by a linking
   exception that removes copyleft obligations (for example the GCC Runtime Library Exception
   for `libgcc_s_seh-1.dll` on Windows).
2. **Unmodified upstream sources.** Tcl and Tk are built from official upstream release tags
   (`core-<version>` on github.com/tcltk). If we ever need to patch them, the patch lives in
   this repository and the change is listed in `THIRD_PARTY_NOTICES.md`.
3. **Reproducible, public builds.** Binaries are built only in GitHub Actions
   ([`.github/workflows/build-tk.yml`](.github/workflows/build-tk.yml) and
   [`scripts/build-tk.sh`](scripts/build-tk.sh)), never on a developer machine, and are published
   to npm with provenance so anyone can verify which commit and workflow produced them.
4. **License texts always ship with the binaries.** Every platform package contains
   `THIRD_PARTY_NOTICES.md` and a `licenses/` directory with the full license text of every
   component inside it. The build fails if a required license file cannot be found.
5. **Copyright notices are preserved.** We never remove or alter copyright notices from
   third-party files.
6. **Upgrades are reviewed.** When a component is added or upgraded, its license is checked again
   and `THIRD_PARTY_NOTICES.md` is updated in the same change.

## 3. Using KatenjoJS in your application

You may use KatenjoJS and the bundled Tcl/Tk in open source and closed source, free and
commercial applications. Neither license requires you to publish your application's source code
or pay any fee.

If you **distribute** your application together with Tcl/Tk (for example an installer, a zip
file, or a folder that contains `node_modules/@katenjojs/tk-*` or a copy of its `tk/` directory):

- Include `THIRD_PARTY_NOTICES.md` and the `licenses/` directory from the platform package, for
  example in an "Open Source Licenses" or "About" screen, or as files next to your executable.
- Include the KatenjoJS `LICENSE` (MIT) as well.
- Do not imply that the Tcl/Tk authors or the KatenjoJS authors endorse your product.

If you only use KatenjoJS during development or on your own machines, no extra steps are needed.

## 4. Trademarks

"Tcl" and "Tk" are names of the Tcl/Tk project. KatenjoJS is an independent project and is not
affiliated with or endorsed by the Tcl Core Team.

## 5. Reporting a problem

If you think a license notice is missing or wrong, please open an issue at
https://github.com/cakcak27/KatenjoJS/issues. License compliance issues are treated as bugs and
fixed in the next release.
