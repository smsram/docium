import { getIntegrationSecret } from '@/lib/core/secretsStore';
import {
  getOptionalClientSecret,
  GOOGLE_DRIVE_OAUTH_CONFIG,
  parseStoredIntegrationCredential,
  saveStoredIntegrationCredential,
  StoredIntegrationCredential,
} from './oauthConfig';
import { parseUploadedFile } from '@/lib/ai/ingestion/parser';

export interface GoogleDriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  isFolder: boolean;
  sizeBytes?: number;
  modifiedTime?: string;
  webViewLink?: string;
  parents?: string[];
}

const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';
const GOOGLE_SHEET_MIME = 'application/vnd.google-apps.spreadsheet';
const GOOGLE_SLIDE_MIME = 'application/vnd.google-apps.presentation';
const GOOGLE_DRAWING_MIME = 'application/vnd.google-apps.drawing';
const GOOGLE_FOLDER_MIME = 'application/vnd.google-apps.folder';

async function refreshGoogleTokenIfNeeded(
  cred: StoredIntegrationCredential
): Promise<StoredIntegrationCredential> {
  if (!cred.expiresAt || Date.now() < cred.expiresAt - 45_000) {
    return cred;
  }

  const clientSecret = getOptionalClientSecret('gdrive');
  if (!cred.refreshToken || !clientSecret) {
    throw new Error(
      'Google Drive authorization has expired. Please click Connect on Google Drive in Settings → Integrations to re-authorize.'
    );
  }

  const res = await fetch(GOOGLE_DRIVE_OAUTH_CONFIG.tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: GOOGLE_DRIVE_OAUTH_CONFIG.clientId,
      client_secret: clientSecret,
      refresh_token: cred.refreshToken,
      grant_type: 'refresh_token',
    }).toString(),
  });
  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !json.access_token) {
    throw new Error(
      `Google Drive session refresh failed (${json.error_description || json.error || res.status}). Please reconnect Google Drive in Settings → Integrations.`
    );
  }

  const updated: StoredIntegrationCredential = {
    ...cred,
    accessToken: json.access_token,
    expiresAt: json.expires_in ? Date.now() + json.expires_in * 1000 : Date.now() + 3500 * 1000,
    updatedAt: new Date().toISOString(),
  };
  saveStoredIntegrationCredential('gdrive', updated);
  return updated;
}

async function resolveGoogleDriveToken(): Promise<string> {
  const raw = getIntegrationSecret('gdrive');
  const parsed = parseStoredIntegrationCredential(raw);
  if (!parsed?.accessToken) {
    throw new Error(
      'Google Drive is not connected. Please connect your Google account in Settings → Integrations.'
    );
  }
  const fresh = await refreshGoogleTokenIfNeeded(parsed);
  return fresh.accessToken;
}

async function driveFetch(pathOrUrl: string): Promise<Response> {
  const token = await resolveGoogleDriveToken();
  const url = pathOrUrl.startsWith('http')
    ? pathOrUrl
    : `${GOOGLE_DRIVE_OAUTH_CONFIG.apiBaseUrl}${pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`}`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (res.status === 401) {
    throw new Error(
      'Google Drive token is expired or invalid. Please reconnect Google Drive in Settings → Integrations.'
    );
  }
  return res;
}

function escapeDriveQueryLiteral(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export async function listGoogleDriveFiles(options?: {
  query?: string;
  folderId?: string;
  mimeFilter?: 'all' | 'docs' | 'sheets' | 'slides' | 'pdf' | 'folder';
  pageSize?: number;
  pageToken?: string;
}): Promise<{ files: GoogleDriveFileSummary[]; nextPageToken?: string }> {
  const pageSize = Math.min(Math.max(1, options?.pageSize || 25), 100);
  const clauses: string[] = ['trashed = false'];

  if (options?.folderId?.trim()) {
    clauses.push(`'${escapeDriveQueryLiteral(options.folderId.trim())}' in parents`);
  }

  if (options?.mimeFilter && options.mimeFilter !== 'all') {
    switch (options.mimeFilter) {
      case 'docs':
        clauses.push(`(mimeType = '${GOOGLE_DOC_MIME}' or mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')`);
        break;
      case 'sheets':
        clauses.push(`(mimeType = '${GOOGLE_SHEET_MIME}' or mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' or mimeType = 'text/csv')`);
        break;
      case 'slides':
        clauses.push(`(mimeType = '${GOOGLE_SLIDE_MIME}' or mimeType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation')`);
        break;
      case 'pdf':
        clauses.push(`mimeType = 'application/pdf'`);
        break;
      case 'folder':
        clauses.push(`mimeType = '${GOOGLE_FOLDER_MIME}'`);
        break;
    }
  }

  if (options?.query?.trim()) {
    const escaped = escapeDriveQueryLiteral(options.query.trim());
    clauses.push(`(name contains '${escaped}' or fullText contains '${escaped}')`);
  }

  const url = new URL(`${GOOGLE_DRIVE_OAUTH_CONFIG.apiBaseUrl}/files`);
  url.searchParams.set('q', clauses.join(' and '));
  url.searchParams.set('pageSize', String(pageSize));
  url.searchParams.set('orderBy', 'modifiedTime desc');
  url.searchParams.set('supportsAllDrives', 'true');
  url.searchParams.set('includeItemsFromAllDrives', 'true');
  url.searchParams.set(
    'fields',
    'nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink,parents)'
  );
  if (options?.pageToken?.trim()) {
    url.searchParams.set('pageToken', options.pageToken.trim());
  }

  const res = await driveFetch(url.toString());
  if (!res.ok) {
    const txt = await res.text().catch(() => res.statusText);
    throw new Error(`Google Drive file listing failed (${res.status}): ${txt.slice(0, 220)}`);
  }

  const json = (await res.json()) as {
    nextPageToken?: string;
    files?: Array<{
      id: string;
      name: string;
      mimeType: string;
      size?: string;
      modifiedTime?: string;
      webViewLink?: string;
      parents?: string[];
    }>;
  };

  const files: GoogleDriveFileSummary[] = (json.files || []).map((f) => ({
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    isFolder: f.mimeType === GOOGLE_FOLDER_MIME,
    sizeBytes: f.size ? Number(f.size) : undefined,
    modifiedTime: f.modifiedTime,
    webViewLink: f.webViewLink,
    parents: f.parents,
  }));

  return {
    files,
    ...(json.nextPageToken ? { nextPageToken: json.nextPageToken } : {}),
  };
}

function extensionForMime(name: string, mimeType: string): string {
  if (name.includes('.')) return name;
  switch (mimeType) {
    case 'application/pdf':
      return `${name}.pdf`;
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      return `${name}.docx`;
    case 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
      return `${name}.xlsx`;
    case 'application/vnd.openxmlformats-officedocument.presentationml.presentation':
      return `${name}.pptx`;
    case 'text/csv':
      return `${name}.csv`;
    case 'application/json':
      return `${name}.json`;
    case 'text/markdown':
      return `${name}.md`;
    default:
      return `${name}.txt`;
  }
}

export async function readGoogleDriveFile(options: {
  fileId: string;
  offset?: number;
  maxChars?: number;
}): Promise<{
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
  totalChars: number;
  offset: number;
  returnedChars: number;
  truncated: boolean;
  content: string;
}> {
  const fileId = (options.fileId || '').trim();
  if (!fileId) {
    throw new Error('fileId is required for gdrive_read_file.');
  }

  const metaRes = await driveFetch(
    `/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,modifiedTime,webViewLink&supportsAllDrives=true`
  );
  if (!metaRes.ok) {
    const txt = await metaRes.text().catch(() => metaRes.statusText);
    throw new Error(`Failed reading Google Drive file metadata (${metaRes.status}): ${txt.slice(0, 220)}`);
  }

  const meta = (await metaRes.json()) as {
    id: string;
    name: string;
    mimeType: string;
    size?: string;
    modifiedTime?: string;
    webViewLink?: string;
  };

  if (meta.mimeType === GOOGLE_FOLDER_MIME) {
    throw new Error(`"${meta.name}" is a Google Drive folder. Call gdrive_list_files with folderId="${meta.id}".`);
  }

  let fullText = '';

  if (meta.mimeType === GOOGLE_DOC_MIME || meta.mimeType === GOOGLE_SLIDE_MIME) {
    const expRes = await driveFetch(
      `/files/${encodeURIComponent(fileId)}/export?mimeType=text/plain`
    );
    if (!expRes.ok) {
      const txt = await expRes.text().catch(() => expRes.statusText);
      throw new Error(`Failed exporting Google Workspace file "${meta.name}" (${expRes.status}): ${txt.slice(0, 200)}`);
    }
    fullText = await expRes.text();
  } else if (meta.mimeType === GOOGLE_SHEET_MIME) {
    const expRes = await driveFetch(
      `/files/${encodeURIComponent(fileId)}/export?mimeType=text/csv`
    );
    if (!expRes.ok) {
      const txt = await expRes.text().catch(() => expRes.statusText);
      throw new Error(`Failed exporting Google Sheet "${meta.name}" (${expRes.status}): ${txt.slice(0, 200)}`);
    }
    fullText = await expRes.text();
  } else if (meta.mimeType === GOOGLE_DRAWING_MIME) {
    const expRes = await driveFetch(
      `/files/${encodeURIComponent(fileId)}/export?mimeType=image/svg+xml`
    );
    fullText = expRes.ok ? await expRes.text() : `Google Drawing "${meta.name}"`;
  } else {
    const sizeBytes = meta.size ? Number(meta.size) : 0;
    const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024;
    if (sizeBytes > MAX_DOWNLOAD_BYTES) {
      throw new Error(
        `File "${meta.name}" is ${(sizeBytes / (1024 * 1024)).toFixed(1)} MB, which exceeds the 25 MB direct read limit.`
      );
    }
    const mediaRes = await driveFetch(
      `/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`
    );
    if (!mediaRes.ok) {
      const txt = await mediaRes.text().catch(() => mediaRes.statusText);
      throw new Error(`Failed downloading "${meta.name}" (${mediaRes.status}): ${txt.slice(0, 200)}`);
    }
    const rawBuf = Buffer.from(await mediaRes.arrayBuffer());
    const parsedName = extensionForMime(meta.name, meta.mimeType);
    const parsed = await parseUploadedFile(
      {
        name: parsedName,
        type: meta.mimeType || 'application/octet-stream',
        size: rawBuf.length,
        arrayBuffer: async () =>
          rawBuf.buffer.slice(rawBuf.byteOffset, rawBuf.byteOffset + rawBuf.byteLength) as ArrayBuffer,
      },
      `gd-${fileId}`
    );
    fullText = parsed.extractedText;
  }

  const totalChars = fullText.length;
  const offset = Math.max(0, options.offset || 0);
  const maxChars = Math.min(Math.max(500, options.maxChars || 28_000), 40_000);
  const slice = fullText.slice(offset, offset + maxChars);
  const truncated = offset + slice.length < totalChars;

  return {
    id: meta.id,
    name: meta.name,
    mimeType: meta.mimeType,
    modifiedTime: meta.modifiedTime,
    webViewLink: meta.webViewLink,
    totalChars,
    offset,
    returnedChars: slice.length,
    truncated,
    content: slice,
  };
}
