/**
 * DOCIUM Disk-Backed Workspace Store
 *
 * Mirrors workspace items (documents, sheets, slides, pdfs) on disk at
 * `.docium_storage/workspace/items.json` so external agents (via MCP) and the
 * Next.js server can create, read, edit, and export documents even when the
 * browser UI is not open.
 */

import fs from 'node:fs';
import path from 'node:path';
import type {
  DocumentItem,
  PdfItem,
  PresentationItem,
  SpreadsheetItem,
} from '@/lib/types';

export interface DiskWorkspaceSnapshot {
  version: number;
  updatedAt: string;
  deletedIds: Record<string, string>;
  documents: DocumentItem[];
  sheets: SpreadsheetItem[];
  slides: PresentationItem[];
  pdfs: PdfItem[];
}

function getWorkspaceStorageDir(): string {
  const customDir = process.env.DOCIUM_STORAGE_DIR;
  if (customDir) return path.resolve(customDir, 'workspace');
  return path.resolve(process.cwd(), '.docium_storage', 'workspace');
}

function getWorkspaceFilePath(): string {
  return path.join(/*turbopackIgnore: true*/ getWorkspaceStorageDir(), 'items.json');
}

export function createEmptyDiskSnapshot(): DiskWorkspaceSnapshot {
  return {
    version: 1,
    updatedAt: new Date(0).toISOString(),
    deletedIds: {},
    documents: [],
    sheets: [],
    slides: [],
    pdfs: [],
  };
}

export function readDiskWorkspace(): DiskWorkspaceSnapshot {
  const filePath = getWorkspaceFilePath();
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
      return createEmptyDiskSnapshot();
    }
    const raw = fs.readFileSync(/*turbopackIgnore: true*/ filePath, 'utf8');
    if (!raw.trim()) return createEmptyDiskSnapshot();
    const parsed = JSON.parse(raw) as Partial<DiskWorkspaceSnapshot>;
    return {
      version: parsed.version || 1,
      updatedAt: parsed.updatedAt || new Date(0).toISOString(),
      deletedIds: parsed.deletedIds && typeof parsed.deletedIds === 'object' ? parsed.deletedIds : {},
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
      sheets: Array.isArray(parsed.sheets) ? parsed.sheets : [],
      slides: Array.isArray(parsed.slides) ? parsed.slides : [],
      pdfs: Array.isArray(parsed.pdfs) ? parsed.pdfs : [],
    };
  } catch (err) {
    console.warn('[DOCIUM Disk Store] Failed reading workspace snapshot:', err);
    return createEmptyDiskSnapshot();
  }
}

export function writeDiskWorkspace(snapshot: DiskWorkspaceSnapshot): DiskWorkspaceSnapshot {
  const dir = getWorkspaceStorageDir();
  if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
    fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
  }
  const normalized: DiskWorkspaceSnapshot = {
    version: 1,
    updatedAt: snapshot.updatedAt || new Date().toISOString(),
    deletedIds: snapshot.deletedIds || {},
    documents: snapshot.documents || [],
    sheets: snapshot.sheets || [],
    slides: snapshot.slides || [],
    pdfs: snapshot.pdfs || [],
  };
  const filePath = getWorkspaceFilePath();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(/*turbopackIgnore: true*/ tmpPath, JSON.stringify(normalized, null, 2), 'utf8');
  fs.renameSync(/*turbopackIgnore: true*/ tmpPath, /*turbopackIgnore: true*/ filePath);
  return normalized;
}

function toMs(iso?: string): number {
  if (!iso) return 0;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
}

function mergeCollectionByUpdatedAt<T extends { id: string; updatedAt?: string }>(
  primary: T[],
  incoming: T[],
  deletedIds: Record<string, string>
): T[] {
  const map = new Map<string, T>();
  for (const item of primary) {
    if (!item?.id) continue;
    const delMs = toMs(deletedIds[item.id]);
    if (delMs > toMs(item.updatedAt)) continue;
    map.set(item.id, item);
  }
  for (const item of incoming) {
    if (!item?.id) continue;
    const delMs = toMs(deletedIds[item.id]);
    const incMs = toMs(item.updatedAt);
    if (delMs > incMs) continue;
    const existing = map.get(item.id);
    if (!existing || incMs >= toMs(existing.updatedAt)) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values()).sort((a, b) => toMs(b.updatedAt) - toMs(a.updatedAt));
}

export function mergeDiskSnapshots(
  current: DiskWorkspaceSnapshot,
  incoming: Partial<DiskWorkspaceSnapshot>
): DiskWorkspaceSnapshot {
  const deletedIds: Record<string, string> = { ...(current.deletedIds || {}) };
  if (incoming.deletedIds) {
    for (const [id, ts] of Object.entries(incoming.deletedIds)) {
      if (toMs(ts) >= toMs(deletedIds[id])) {
        deletedIds[id] = ts;
      }
    }
  }

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    deletedIds,
    documents: mergeCollectionByUpdatedAt(
      current.documents,
      Array.isArray(incoming.documents) ? incoming.documents : [],
      deletedIds
    ),
    sheets: mergeCollectionByUpdatedAt(
      current.sheets,
      Array.isArray(incoming.sheets) ? incoming.sheets : [],
      deletedIds
    ),
    slides: mergeCollectionByUpdatedAt(
      current.slides,
      Array.isArray(incoming.slides) ? incoming.slides : [],
      deletedIds
    ),
    pdfs: mergeCollectionByUpdatedAt(
      current.pdfs,
      Array.isArray(incoming.pdfs) ? incoming.pdfs : [],
      deletedIds
    ),
  };
}

export function findDiskItemById(id: string): DocumentItem | SpreadsheetItem | PresentationItem | PdfItem | null {
  const snap = readDiskWorkspace();
  return (
    snap.documents.find((d) => d.id === id) ||
    snap.sheets.find((s) => s.id === id) ||
    snap.slides.find((s) => s.id === id) ||
    snap.pdfs.find((p) => p.id === id) ||
    null
  );
}

export function upsertDiskItem(
  item: DocumentItem | SpreadsheetItem | PresentationItem | PdfItem
): DiskWorkspaceSnapshot {
  const snap = readDiskWorkspace();
  const nextDeleted = { ...snap.deletedIds };
  delete nextDeleted[item.id];
  const nowItem = { ...item, updatedAt: item.updatedAt || new Date().toISOString() };

  const filterOut = <T extends { id: string }>(arr: T[]) => arr.filter((x) => x.id !== item.id);

  const next: DiskWorkspaceSnapshot = {
    ...snap,
    updatedAt: new Date().toISOString(),
    deletedIds: nextDeleted,
    documents: nowItem.type === 'doc' ? [nowItem as DocumentItem, ...filterOut(snap.documents)] : filterOut(snap.documents),
    sheets: nowItem.type === 'sheet' ? [nowItem as SpreadsheetItem, ...filterOut(snap.sheets)] : filterOut(snap.sheets),
    slides: nowItem.type === 'slide' ? [nowItem as PresentationItem, ...filterOut(snap.slides)] : filterOut(snap.slides),
    pdfs: nowItem.type === 'pdf' ? [nowItem as PdfItem, ...filterOut(snap.pdfs)] : filterOut(snap.pdfs),
  };

  return writeDiskWorkspace(next);
}

export function deleteDiskItem(id: string, permanent = false): DiskWorkspaceSnapshot {
  const snap = readDiskWorkspace();
  const now = new Date().toISOString();
  if (permanent) {
    return writeDiskWorkspace({
      ...snap,
      updatedAt: now,
      deletedIds: { ...snap.deletedIds, [id]: now },
      documents: snap.documents.filter((d) => d.id !== id),
      sheets: snap.sheets.filter((s) => s.id !== id),
      slides: snap.slides.filter((s) => s.id !== id),
      pdfs: snap.pdfs.filter((p) => p.id !== id),
    });
  }
  const markTrashed = <T extends { id: string; trashed?: boolean; updatedAt?: string }>(arr: T[]): T[] =>
    arr.map((x) => (x.id === id ? { ...x, trashed: true, updatedAt: now } : x));

  return writeDiskWorkspace({
    ...snap,
    updatedAt: now,
    documents: markTrashed(snap.documents),
    sheets: markTrashed(snap.sheets),
    slides: markTrashed(snap.slides),
    pdfs: markTrashed(snap.pdfs),
  });
}
