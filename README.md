<p align="center">
  <img src="public/docium.svg" alt="Docium Logo" width="96" height="96" />
</p>

<h1 align="center">Docium</h1>

<p align="center">
  <strong>Open-Source, Local-First AI Productivity Workspace for Docs, Sheets, Slides &amp; Research</strong>
</p>

<p align="center">
  <a href="#demo">Demo</a> •
  <a href="#desktop-app-windows-macos--linux">Desktop App</a> •
  <a href="#features--capabilities">Features</a> •
  <a href="#supported-ai-providers">AI Providers</a> •
  <a href="#architecture--security">Architecture</a> •
  <a href="#quick-start-developers">Developers</a> •
  <a href="#mcp-server--cli-integration">MCP &amp; CLI</a> •
  <a href="#docker-self-hosting">Docker</a> •
  <a href="#license">License</a>
</p>

---

## Overview

**Docium** is a 100% open-source, Bring Your Own Key (BYOK) productivity suite that unifies paginated **Documents**, Excel-compatible **Spreadsheets**, motion-first **Presentations**, and an autonomous **AI Chat &amp; Agent** workspace — all backed by canonical local SQLite storage (`node:sqlite`), encrypted credential storage, read-only **GitHub** and **Google Drive** integrations, an external **MCP Server**, and a **CLI**.

### <a id="demo"></a>60-Second Showcase

<p align="center">
  <video src="docs/media/docium-demo.mp4" controls width="100%"></video>
</p>

<p align="center">
  <a href="docs/media/docium-demo.mp4"><strong>Watch the 60-second Docium launch walkthrough (MP4)</strong></a>
</p>

---

## Desktop App (Windows, macOS & Linux)

Download the latest packaged build directly from [GitHub Releases](https://github.com/smsram/docium/releases/latest):

| Platform | Direct Download | Notes |
| --- | --- | --- |
| **Windows (Installer)** | [`Docium-Setup-Windows-x64.exe`](https://github.com/smsram/docium/releases/latest/download/Docium-Setup-Windows-x64.exe) | Installs **Docium** and **Stop Docium** in Start Menu &amp; Desktop |
| **Windows (Portable)** | [`Docium-Portable-Windows-x64.zip`](https://github.com/smsram/docium/releases/latest/download/Docium-Portable-Windows-x64.zip) | Extract and run `Docium.exe` |
| **macOS (Apple Silicon)** | [`Docium-macOS-arm64.zip`](https://github.com/smsram/docium/releases/latest/download/Docium-macOS-arm64.zip) | Unzip and drag `Docium.app` to Applications |
| **macOS (Intel)** | [`Docium-macOS-x64.zip`](https://github.com/smsram/docium/releases/latest/download/Docium-macOS-x64.zip) | Unzip and drag `Docium.app` to Applications |
| **Linux (x64)** | [`Docium-Linux-x64.tar.gz`](https://github.com/smsram/docium/releases/latest/download/Docium-Linux-x64.tar.gz) | Extract and run `./docium.sh` (or `./install-desktop.sh`) |

> Note: Direct download links point to the latest `v*` release on `smsram/docium`.

- Bundled portable Node.js 22 + Next.js standalone runtime (no pre-installed Node.js required).
- Launches silently in the background on `http://127.0.0.1:4747` (automatic fallback `4748–4797` if occupied) and opens directly in your default browser.
- Stores all workspaces, chats, settings, uploaded assets, and encrypted API keys locally in your OS AppData / Application Support / config directory (`DOCIUM_STORAGE_DIR` can override this).

To build the desktop installer locally from source on Windows:
```powershell
.\scripts\build-desktop.ps1
```
Or create Start Menu shortcuts pointing straight to your local clone:
```powershell
.\scripts\create-startmenu-shortcut.ps1
```

---

## Features & Capabilities

### 1. Paginated Documents (`/docs`)
- **Rich Text & Multi-Column Layout**: Tiptap v3 editor supporting 1–3 columns, A4 / Letter / Legal page sizes, portrait &amp; landscape orientation, custom margins, page colors, and decorative page borders.
- **Technical & Visual Blocks**: Native support for **KaTeX** math equations, **Mermaid** diagrams, nested tables, task lists, callouts, headers &amp; footers, page numbers, watermarks, and inline images.
- **AI Co-Editing & Undo Safety**: AI edits run with section search, structured batching, and chronological + AI-batch undo/redo history.
- **Export**: Export documents cleanly to **DOCX** (`.docx`), **PDF** (`.pdf`), **HTML**, and **Markdown** (`.md`).

### 2. Interactive Spreadsheets (`/sheets`)
- **Excel-Compatible Formula Engine**: Supports 300+ spreadsheet functions (`=SUM`, `=XLOOKUP`, `=INDEX`, `=MATCH`, `=IF`, financial/statistical formulas, and cross-sheet references).
- **Multi-Tab Workbooks**: Create and manage multiple sheets per workbook with cell formatting, alignment, number formats, and column/row resizing.
- **Embedded Data Visualizations**: Render interactive **ECharts** graphs (bar, line, area, pie/donut, scatter, radar) alongside tables inside your workbook.
- **Import & Export**: Native **`.xlsx`** and **`.csv`** import/export plus print-ready layouts.

### 3. Motion-First Presentations (`/slides`)
- **Visual Slide Canvas**: Design `16:9`, `4:3`, and `16:10` decks with rich typography, shapes, cards, tables, charts, image sliders, and rotating radial wheels.
- **Cross-Slide Morph & Animations**: Smooth FLIP **Morph** transitions across matching elements between slides, plus per-element entrance animations and stagger delays.
- **Presenter Mode**: Fullscreen presentation view with laser pointer, hover-reveal bottom-left controls, keyboard/mouse navigation, and **Auto-Play** mode that advances through element animations and slides automatically.
- **Export**: Export decks to native **PowerPoint (`.pptx`)**, **PDF (`.pdf`)**, and standalone **HTML**.

### 4. AI Chat, Artifacts & Autonomous Agent (`/chat` & Sidecar)
- **Workspace-Aware Agent**: Multi-step tool-calling agent with dynamic tool discovery (`search_tool_catalog`, `load_tool_definitions`) that can inspect, create, edit, and format Documents, Spreadsheets, and Presentations directly.
- **Multimodal File & URL Ingestion**:
  - Attach **PDF**, **DOCX**, **XLSX**, **PPTX**, **CSV**, **TXT**, **Markdown**, images, or public web URLs.
  - Built-in PDF page rendering and slide/image visual inspection so vision-capable models can read charts, layouts, and scanned pages.
- **Live Web Research & Image Generation**:
  - Toggle **Internet Search** per prompt using Brave Search, Tavily, Serper, SerpApi, Exa AI, Jina Search, or self-hosted SearXNG.
  - Generate custom illustrations and visuals inline using Google Imagen 3, OpenAI Images, Black Forest Labs (FLUX), Cloudflare Workers AI, Stability AI, fal.ai, Replicate, or Together AI.
- **Interactive Chat Artifacts**: Render ECharts data visualizations, Mermaid diagrams, and web/image previews inside the conversation interface.

### 5. Read-Only Integrations (`/settings/integrations`)
Connect external platforms in **Settings → Integrations** and toggle them per prompt from the **Attach** menu in Home or AI Chat (automatically **ON** when connected):
- **GitHub** *(Contents: Read-only, Metadata: Read-only)*:
  - Authenticate via browser **Device Flow** (or fine-grained read-only Personal Access Token).
  - Agent tools: `github_list_repos`, `github_list_files`, `github_read_file`, `github_search_code`.
- **Google Drive** *(Scope: `drive.readonly`)*:
  - Authenticate via browser Google OAuth (`localhost:4747` and `localhost:3000` supported; supports optional local `GOOGLE_CLIENT_SECRET` for offline refresh tokens without storing secrets in the repository).
  - Agent tools: `gdrive_list_files`, `gdrive_read_file` (exports Google Docs/Sheets/Slides and parses uploaded PDF/Office/text files).

### 6. Curated Templates, Collections & Workspace UX
- **18 Curated Templates (`/templates`)**: 5 Document layouts, 5 Spreadsheet workbooks (including chart-driven models), and 8 Presentation decks with live auto-scrolling previews and hover slide playback.
- **Workspace Organization**: Collections on the Home screen, Quick Starters, **All Files / Docs / Sheets / Slides** views, **Trash** with restore (`/trash`), global command palette (`⌘K` / `Ctrl+K`), and Light/Dark theme customization (`/settings/appearance`).

---

## Supported AI Providers

Configure one or many providers in **Settings → AI Providers** (with support for multi-key rotation and local models):

- **LLMs & Vision**: OpenAI, Anthropic (Claude), Google Gemini, Groq, OpenRouter, Mistral, xAI (Grok), Fireworks AI, Together AI, GitHub Models, NVIDIA NIM, Cloudflare Workers AI, Hugging Face, **Ollama** (local), and **Custom OpenAI-Compatible** endpoints (vLLM, LM Studio, LocalAI).
- **Web Search**: Brave Search, Tavily, Serper (Google Search), SerpApi, Exa AI, Jina Search, SearXNG (self-hosted).
- **Image Generation**: Google AI Studio (Imagen 3), OpenAI Images (GPT Image / DALL-E), Black Forest Labs (FLUX), Cloudflare Workers AI (FLUX), Stability AI, fal.ai, Replicate, Together AI.

---

## Architecture & Security

- **Stack**: Next.js 16 (`output: "standalone"`), React 19, TypeScript, Tailwind CSS 4, Zustand.
- **Canonical Storage Core (`src/lib/core/`)**: Built-in Node `node:sqlite` WAL database (`docium.sqlite`) + binary `assets/` store + encrypted `secretsStore`, shared across the web UI (`/api/workspace/state`), MCP server, and CLI.
- **Encrypted BYOK Credentials**: API keys and OAuth tokens are encrypted via Win32 **DPAPI** (`CurrentUser` scope on Windows) or **AES-256-GCM** (`0600` key on macOS/Linux) outside workspace documents.
- **Zero Repo Secrets**: Only public OAuth client IDs live in code; client secrets are never committed and stay strictly local.
- **Loopback Security**: Desktop runtime binds strictly to `127.0.0.1` and enforces host & origin/CSRF verification on mutating routes.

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

## MCP Server & CLI Integration

Visit **Settings → MCP Server** inside Docium to copy a ready-to-use `mcp_config.json` with your exact local paths for Antigravity, Claude Desktop, Cursor, or VS Code.

### Available MCP Tools (`npm run mcp`)
- **Runtime**: `get_docium_status`, `ensure_docium_server`
- **Workspace**: `list_workspace_items`, `get_workspace_item`, `delete_workspace_item`
- **Documents / Sheets / Slides**: `create_document`, `update_document`, `create_spreadsheet`, `update_spreadsheet`, `create_presentation`, `update_presentation`
- **Export**: `export_item`

### CLI Usage (`npm run cli`)
```bash
npm run cli -- status
npm run cli -- list doc
npm run cli -- get <item-id>
npm run cli -- create-doc "Architecture Spec"
npm run cli -- export <item-id> --format pdf --out ./output.pdf
npm run cli -- backup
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
