#!/usr/bin/env node
/**
 * DOCIUM CLI
 *
 * Uses the exact same canonical Core Storage operations (`workspaceCore.ts`)
 * as the browser UI and MCP server so scripts and automation stay 100% unified.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { DocumentItem } from '@/lib/types';
import {
  createFullBackupFile,
  deleteItem,
  getDiskWorkspaceSnapshot,
  getItemById,
  listItems,
  upsertItem,
} from '@/lib/core/workspaceCore';
import { getSqliteDbPath, getStorageRootDir } from '@/lib/core/storagePaths';
import { evaluateWorkbook } from '@/lib/sheets/formulaEngine';
import { exportWorkbookToXlsx } from '@/lib/sheets/xlsxCodec';
import { exportPresentationToPptx } from '@/lib/slides/pptxCodec';
import {
  markdownToSimpleHtml,
  renderDocxBase64ViaHeadlessBrowser,
  renderItemPdfViaHeadlessBrowser,
} from '@/mcp/docium-mcp-helpers';

function getFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return undefined;
}

async function main() {
  const [, , cmd, ...args] = process.argv;

  switch (cmd) {
    case 'status': {
      const snap = getDiskWorkspaceSnapshot();
      console.log(
        JSON.stringify(
          {
            ok: true,
            storageRoot: getStorageRootDir(),
            databasePath: getSqliteDbPath(),
            revision: snap.revision,
            counts: {
              documents: snap.documents.filter((d) => !d.trashed).length,
              sheets: snap.sheets.filter((s) => !s.trashed).length,
              slides: snap.slides.filter((s) => !s.trashed).length,
              pdfs: snap.pdfs.filter((p) => !p.trashed).length,
            },
          },
          null,
          2
        )
      );
      break;
    }

    case 'list': {
      const typeArg = (args[0] as 'all' | 'doc' | 'sheet' | 'slide' | 'pdf') || 'all';
      const items = listItems({ type: typeArg });
      console.log(
        JSON.stringify(
          items.map((it) => ({
            id: it.id,
            type: it.type,
            title: it.title,
            updatedAt: it.updatedAt,
          })),
          null,
          2
        )
      );
      break;
    }

    case 'get': {
      const id = args[0];
      if (!id) throw new Error('Usage: docium get <itemId>');
      const item = getItemById(id);
      if (!item) throw new Error(`Item not found: ${id}`);
      console.log(JSON.stringify(item, null, 2));
      break;
    }

    case 'create-doc': {
      const title = getFlag(args, '--title') || 'Untitled Document';
      const md = getFlag(args, '--md');
      const htmlArg = getFlag(args, '--html');
      const html = htmlArg || (md ? markdownToSimpleHtml(md) : '<p></p>');
      const now = new Date().toISOString();
      const doc: DocumentItem = {
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'doc',
        title,
        content: html,
        createdAt: now,
        updatedAt: now,
        starred: false,
        trashed: false,
        owner: { name: 'Docium CLI', email: 'cli@docium.local', avatar: '' },
        tags: ['CLI'],
        size: `${Math.max(1, Math.round(html.length / 1024))} KB`,
        pageSize: 'A4',
        orientation: 'portrait',
        margins: 'normal',
        columns: 1,
        showPageNumbers: true,
      };
      const saved = upsertItem(doc);
      console.log(JSON.stringify({ ok: true, id: saved.item.id, revision: saved.revision }, null, 2));
      break;
    }

    case 'delete': {
      const id = args[0];
      if (!id) throw new Error('Usage: docium delete <itemId> [--permanent]');
      const permanent = args.includes('--permanent');
      const snap = deleteItem(id, permanent);
      console.log(JSON.stringify({ ok: true, revision: snap.revision }, null, 2));
      break;
    }

    case 'backup': {
      const outPath = createFullBackupFile();
      console.log(JSON.stringify({ ok: true, backupFile: outPath }, null, 2));
      break;
    }

    case 'export': {
      const id = args[0];
      const format = (getFlag(args, '--format') || 'pdf').toLowerCase();
      const out = getFlag(args, '--out') || path.resolve(process.cwd(), `${id}.${format}`);
      if (!id) throw new Error('Usage: docium export <itemId> --format pdf|docx|pptx|xlsx --out <path>');
      const item = getItemById(id);
      if (!item) throw new Error(`Item not found: ${id}`);
      fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });

      if (format === 'pptx' && item.type === 'slide') {
        const blob = await exportPresentationToPptx(item);
        fs.writeFileSync(out, Buffer.from(await blob.arrayBuffer()));
      } else if (format === 'xlsx' && item.type === 'sheet') {
        const evalMap = evaluateWorkbook({ sheets: item.sheets, activeSheetId: item.activeSheetId });
        const blob = await exportWorkbookToXlsx(item, evalMap);
        fs.writeFileSync(out, Buffer.from(await blob.arrayBuffer()));
      } else if (format === 'docx' && item.type === 'doc') {
        await renderDocxBase64ViaHeadlessBrowser({ itemId: id, outputPath: out });
      } else if (format === 'pdf') {
        await renderItemPdfViaHeadlessBrowser({ itemId: id, outputPath: out });
      } else {
        throw new Error(`Unsupported export combination: ${item.type} -> ${format}`);
      }
      console.log(JSON.stringify({ ok: true, outputPath: path.resolve(out) }, null, 2));
      break;
    }

    default:
      console.log('Docium CLI — Commands: status | list [type] | get <id> | create-doc --title ... | delete <id> | backup | export <id> --format <fmt> --out <file>');
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
