# Contributing to Docium

Thank you for helping improve Docium!

## Development Setup

```bash
git clone https://github.com/docium/docium.git
cd docium
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. In development inside a git checkout, canonical SQLite data (`docium.sqlite`), binary assets (`assets/`), and encrypted secrets (`secrets.enc.json`) live under `.docium_storage/`.

## Project Structure

- `src/lib/core/` — Canonical storage engine (`node:sqlite` WAL DB, DPAPI/AES secret isolation, origin security).
- `src/app/api/workspace/state` — Atomic backend API used by the browser UI.
- `src/mcp/docium-mcp-server.ts` — Model Context Protocol stdio server for external AI agents.
- `src/cli/docium-cli.ts` — Command-line client (`npm run cli -- status`).
- `launcher/` — Lightweight zero-race server wrapper (`4747` $\rightarrow$ `4748–4797`) and native Windows launcher.
- `installer/docium.iss` — Inno Setup Windows desktop installer definition.

## Before Opening a Pull Request

1. Run TypeScript checks and production standalone build:
   ```bash
   npx tsc --noEmit
   npm run build
   ```
2. Verify no personal API keys, `.docium_storage/` files, or `.env*` files are staged.
3. Keep functions modular, preserve existing docstrings, and describe how you tested your change.

