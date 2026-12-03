/**
 * DOCIUM Disk-Backed Workspace Store
 *
 * Thin compatibility facade delegating directly to the canonical SQLite Core
 * Storage API (`src/lib/core/workspaceCore.ts`) so existing MCP and API callers
 * share one authoritative, transactional, concurrency-safe backend.
 */

import type {
  DocumentItem,
  PdfItem,
  PresentationItem,
  SpreadsheetItem,
} from '@/lib/types';
import {
  deleteItem,
  getDiskWorkspaceSnapshot,
  getItemById,
  mergeExternalSnapshot,
  replaceAllDiskItems,
  upsertItem,
  type CoreWorkspaceSnapshot,
} from '@/lib/core/workspaceCore';

export type DiskWorkspaceSnapshot = CoreWorkspaceSnapshot;

export function createEmptyDiskSnapshot(): DiskWorkspaceSnapshot {
  return {
    version: 1,
    revision: 1,
    updatedAt: new Date(0).toISOString(),
    deletedIds: {},
    documents: [],
    sheets: [],
    slides: [],
    pdfs: [],
  };
}

export function readDiskWorkspace(): DiskWorkspaceSnapshot {
  return getDiskWorkspaceSnapshot();
}

export function writeDiskWorkspace(snapshot: Partial<DiskWorkspaceSnapshot>): DiskWorkspaceSnapshot {
  return replaceAllDiskItems(snapshot);
}

export function mergeDiskSnapshots(
  _current: DiskWorkspaceSnapshot,
  incoming: Partial<DiskWorkspaceSnapshot>
): DiskWorkspaceSnapshot {
  return mergeExternalSnapshot(incoming);
}

export function findDiskItemById(id: string): DocumentItem | SpreadsheetItem | PresentationItem | PdfItem | null {
  return getItemById(id);
}

export function upsertDiskItem(
  item: DocumentItem | SpreadsheetItem | PresentationItem | PdfItem
): DiskWorkspaceSnapshot {
  return upsertItem(item).snapshot;
}

export function deleteDiskItem(id: string, permanent = false): DiskWorkspaceSnapshot {
  return deleteItem(id, permanent);
}
