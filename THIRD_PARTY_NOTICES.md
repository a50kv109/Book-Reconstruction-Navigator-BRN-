# Third-Party Notices and Dependency Licenses

**Book Reconstruction Navigator (BRN)** itself is licensed under the **Apache License, Version 2.0** (see [`LICENSE`](LICENSE)).  
Third-party libraries, bundled fonts, desktop wrapper runtimes, and external system CLI tools keep their own respective licenses listed below.

---

## 1. Runtime npm Dependencies (`node_modules` inspected in workspace)

| Package | Version | License | Role in BRN |
| --- | --- | --- | --- |
| `express` | `4.22.3` | `MIT` | Local loopback HTTP API and static asset server |
| `multer` | `2.5.0` | `MIT` | Multipart PDF / `.bpkg` upload handling in memory |
| `pdfjs-dist` | `6.5.438` | `Apache-2.0` | PDF text, font, outline, and image extraction |
| `pdfkit` | `0.21.0` | `MIT` | Deterministic synthetic mechanics reference PDF generation |
| `dotenv` | `17.4.2` | `BSD-2-Clause` | Optional `.env` environment loading |
| `react` / `react-dom` | `19.3.1` | `MIT` | Desktop UI rendering (compiled into `dist/`) |
| `lucide-react` | `0.546.0` | `ISC` | UI vector icons (compiled into `dist/`) |
| `@google/genai` | `2.32.0` | `Apache-2.0` | Reserved M2 AI adapter (disabled by default) |

## 2. Bundled Fonts

| Font Package | Version | License | Obligation Summary |
| --- | --- | --- | --- |
| `@fontsource/literata` | `6.0.0` | **SIL Open Font License 1.1 (`OFL-1.1`)** | Bundled WOFF2 offline reading fonts in `dist/assets/`. Must preserve OFL notice; font files alone cannot be sold standalone. |

## 3. Build & Development Tooling (`devDependencies` / build-time only)

| Package | Version | License |
| --- | --- | --- |
| `vite` | `8.4.6` | `MIT` |
| `tailwindcss` / `@tailwindcss/vite` | `4.3.5` | `MIT` |
| `typescript` | `7.1.2` | `Apache-2.0` |
| `tsx` | `4.23.16` | `MIT` |
| `esbuild` | `0.25.12` | `MIT` |
| `autoprefixer` | `10.7.1` | `MIT` |
| `@vitejs/plugin-react` | `6.1.1` | `MIT` |
| `@types/*` | various | `MIT` |

## 4. Desktop Shell & Packaging Components (Linux Distribution)

| Component | License | Packaging Note |
| --- | --- | --- |
| **Electron** (selected desktop shell) | `MIT` (wrapping Chromium `BSD-3-Clause`, Node.js `MIT`, V8 `BSD-3-Clause`, FFmpeg/ICU/etc. notices in Chromium `LICENSES.chromium.html`) | When building full Electron `.deb` or `.AppImage` releases via `electron-builder`, Electron's `LICENSE` and `LICENSES.chromium.html` are automatically included alongside the binary. |
| `electron-builder` | `MIT` | Build-time packager only; not shipped inside the app. |
| `appimagetool` / `AppImageKit` | `MIT` | Runtime AppImage Type 2 header & squashfs mounting (`libfuse2` on host). |
| **Tauri** *(evaluated alternative, not selected)* | `Apache-2.0` OR `MIT` (with WebKitGTK `LGPL-2.1`/`BSD` system library) | Documented in comparison only; not bundled. |

## 5. External System / Scaffolded Tools (NOT statically linked into BRN)

| Tool | License | Relationship to BRN |
| --- | --- | --- |
| **Node.js (`v22.24.0`+)** | `MIT` (with built-in SQLite in `Public Domain`) | Executes `dist-server/server.mjs` (`node:sqlite` FTS5). |
| **Ghostscript (`gs` `9.55.0`)** | `AGPL-3.0-or-later` | Installed via OS package (`Depends: ghostscript` in `.deb`) and invoked purely as an external CLI subprocess (`execFileSync('gs', ...)`) for optional 100 DPI page PNG previews. **Not compiled or bundled into BRN source/binaries.** |
| **PyMuPDF (`fitz`)** in `backend/` | `AGPL-3.0` | Present only in scaffolded non-active `backend/` directory; **not executed or distributed** in the Node/Electron desktop package. |
| **OCRmyPDF (`MPL-2.0`) + Tesseract (`Apache-2.0`)** | `MPL-2.0` / `Apache-2.0` | Planned optional external CLI OCR adapter (`M1.4-B`); not bundled in base BRN distribution. |
