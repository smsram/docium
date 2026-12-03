<p align="center">
  <img src="public/docium.svg" alt="Docium Logo" width="96" height="96" />
</p>

<h1 align="center">Docium</h1>

<p align="center">
  <strong>Open-Source, Local-First AI Productivity Workspace for Docs, Sheets &amp; Slides</strong>
</p>

<p align="center">
  <a href="#desktop-app-windows">Desktop App</a> •
  <a href="#features">Features</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#quick-start-developers">Developers</a> •
  <a href="#mcp--cli-integration">MCP &amp; CLI</a> •
  <a href="#docker-self-hosting">Docker</a> •
  <a href="#license">License</a>
</p>

---

## Overview

**Docium** is a 100% open-source, Bring Your Own Key (BYOK) productivity suite combining paginated **Documents**, Excel-compatible **Spreadsheets**, motion-first **Presentations**, and an interactive **PDF Studio** backed by canonical local SQLite storage and an external **MCP Server**.

---

## Desktop App (Windows, macOS & Linux)

Download the latest packaged build directly from [GitHub Releases](https://github.com/smsram/docium/releases/latest):

| Platform | Direct Download | Notes |
| --- | --- | --- |
| **Windows (Installer)** | [`Docium-Setup-Windows-x64.exe`](https://github.com/smsram/docium/releases/latest/download/Docium-Setup-Windows-x64.exe) | Installs **Docium** and **Stop Docium** in Start Menu & Desktop |
| **Windows (Portable)** | [`Docium-Portable-Windows-x64.zip`](https://github.com/smsram/docium/releases/latest/download/Docium-Portable-Windows-x64.zip) | Extract and run `Docium.exe` |
| **macOS (Apple Silicon)** | [`Docium-macOS-arm64.zip`](https://github.com/smsram/docium/releases/latest/download/Docium-macOS-arm64.zip) | Unzip and drag `Docium.app` to Applications |
| **macOS (Intel)** | [`Docium-macOS-x64.zip`](https://github.com/smsram/docium/releases/latest/download/Docium-macOS-x64.zip) | Unzip and drag `Docium.app` to Applications |
| **Linux (x64)** | [`Docium-Linux-x64.tar.gz`](https://github.com/smsram/docium/releases/latest/download/Docium-Linux-x64.tar.gz) | Extract and run `./docium.sh` (or `./install-desktop.sh`) |

> Note: Direct download links activate as soon as a `v*` release tag (e.g. `v0.1.0`) is pushed to `smsram/docium`.

- Bundled portable Node.js 22 + Next.js standalone runtime (no pre-installed Node.js needed).
- Launches silently in the background on `http://127.0.0.1:4747` (automatic fallback `4748–4797` if occupied) and opens directly in your default browser.
- Stores all workspaces, chats, settings, assets, and encrypted API keys cleanly in your local AppData / Application Support / config folder.

To build the desktop installer locally from source:
```powershell
.\scripts\build-desktop.ps1
```
Or create Start Menu shortcuts pointing straight to your local clone:
```powershell
.\scripts\create-startmenu-shortcut.ps1
```

---

## Features

- **Paginated Documents**: Multi-column (1–3 columns) A4/Letter canvas powered by Tiptap v3, headers/footers, watermarks, custom borders, chronological + AI-batch undo/redo, and DOCX/PDF/HTML/Markdown export.
- **Interactive Spreadsheets**: 300+ Excel-compatible formula functions (`=SUM`, `=XLOOKUP`, `=IF`, `=INDEX`, `=MATCH`), multi-tab workbooks, charts, and native `.xlsx`/`.csv` export.
- **Presentations**: Cross-slide Morph transitions (FLIP), rotating wheels, image sliders, charts, presenter mode with laser pointer, and native `.pptx`/`.pdf`/`.html` export.
- **Curated Templates & Hover Live Preview**: Rich multi-style Docs, Sheets, and Slides with live auto-scrolling previews and animated slide playback on hover.
- **MCP & CLI Control**: Create, edit, and export documents headlessly via stdio MCP or `npm run cli`.
- **Encrypted BYOK Credentials**: Provider API keys are encrypted via Win32 DPAPI (`CurrentUser` scope on Windows) or AES-256-GCM (`0600` key on macOS/Linux) outside workspace files.

---

## Architecture

- **Frontend**: Next.js 16 (`output: "standalone"`), React 19, TypeScript, Tailwind CSS 4, Zustand.
- **Canonical Storage Core (`src/lib/core/`)**: Built-in Node `node:sqlite` WAL database (`docium.sqlite`) + binary `assets/` store + DPAPI `secretsStore`, shared across the browser UI (`/api/workspace/state`), MCP server, and CLI.
- **Loopback Security**: Desktop server binds strictly to `127.0.0.1` and enforces host & origin/CSRF verification on mutating routes.

---

## Quick Start (Developers)

### Prerequisites
- **Node.js 22+** (LTS with built-in `node:sqlite`)

### Run Locally
```bash
git clone https://github.com/smsram/docium.git
cd docium
npm install
npm run dev
```
Open `http://localhost:3000`. Configure BYOK keys or Ollama in **Settings → AI Providers**.

---

## MCP & CLI Integration

Visit **Settings → MCP Server** inside Docium to copy a pre-populated `mcp_config.json` with your exact local project paths for Antigravity, Claude Desktop, Cursor, or VS Code, or run the CLI directly:

```bash
npm run cli -- status
npm run cli -- list doc
npm run cli -- export <item-id> --format pdf --out ./output.pdf
```

---

## Docker Self-Hosting

```bash
docker compose up -d
```
Mounts persistent volume `docium_data` to `/data/docium` (`DOCIUM_STORAGE_DIR`) and exposes Docium at `http://localhost:4747`.

---

## License

Docium is open-source software licensed under the [MIT License](LICENSE). See [SECURITY.md](SECURITY.md) and [CONTRIBUTING.md](CONTRIBUTING.md).
