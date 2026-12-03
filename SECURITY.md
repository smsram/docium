# Security Policy

## Local-First Security Architecture

- **Loopback Isolation**: Desktop installations bind exclusively to `127.0.0.1` (`4747–4797`) and reject external host headers and cross-site `Origin` mutations (`verifyLocalApiRequest`).
- **Credential Isolation**: AI provider API keys and integration tokens are never written to plaintext workspace SQLite/JSON files or returned by search/MCP tools. On Windows they are encrypted using Win32 DPAPI (`CurrentUser` scope) inside `secrets.enc.json`; on macOS/Linux they use AES-256-GCM with a `0600` key file.
- **Data Ownership**: All workspace items, chats, settings, and assets stay strictly on your local filesystem under `%LOCALAPPDATA%\Docium\data` (or `DOCIUM_STORAGE_DIR`).

## Reporting a Vulnerability

Please do **not** open a public GitHub issue for security vulnerabilities. Report vulnerabilities privately via GitHub Security Advisories or maintainer email with steps to reproduce.

