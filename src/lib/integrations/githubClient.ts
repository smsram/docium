import { getIntegrationSecret } from '@/lib/core/secretsStore';
import {
  getOptionalClientSecret,
  GITHUB_OAUTH_CONFIG,
  parseStoredIntegrationCredential,
  saveStoredIntegrationCredential,
  StoredIntegrationCredential,
} from './oauthConfig';
import { parseUploadedFile } from '@/lib/ai/ingestion/parser';

export interface GitHubRepoSummary {
  fullName: string;
  owner: string;
  name: string;
  description: string;
  private: boolean;
  defaultBranch: string;
  language: string | null;
  updatedAt: string;
  htmlUrl: string;
}

export interface GitHubFileEntry {
  name: string;
  path: string;
  type: 'file' | 'dir' | 'submodule' | 'symlink';
  size: number;
  sha: string;
  htmlUrl?: string;
}

async function refreshGitHubTokenIfNeeded(
  cred: StoredIntegrationCredential
): Promise<StoredIntegrationCredential> {
  if (!cred.expiresAt || Date.now() < cred.expiresAt - 30_000) {
    return cred;
  }
  const clientSecret = getOptionalClientSecret('github');
  if (!cred.refreshToken || !clientSecret) {
    return cred;
  }

  const res = await fetch(GITHUB_OAUTH_CONFIG.accessTokenUrl, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'Docium-Workspace',
    },
    body: new URLSearchParams({
      client_id: GITHUB_OAUTH_CONFIG.clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
      refresh_token: cred.refreshToken,
    }).toString(),
  });
  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (res.ok && json.access_token) {
    const updated: StoredIntegrationCredential = {
      ...cred,
      accessToken: json.access_token,
      refreshToken: json.refresh_token || cred.refreshToken,
      expiresAt: json.expires_in ? Date.now() + json.expires_in * 1000 : cred.expiresAt,
      updatedAt: new Date().toISOString(),
    };
    saveStoredIntegrationCredential('github', updated);
    return updated;
  }
  return cred;
}

async function resolveGitHubAccessToken(): Promise<{
  token: string;
  cred: StoredIntegrationCredential;
}> {
  const raw = getIntegrationSecret('github');
  const parsed = parseStoredIntegrationCredential(raw);
  if (!parsed?.accessToken) {
    throw new Error(
      'GitHub is not connected. Please connect your GitHub account in Settings → Integrations.'
    );
  }
  const fresh = await refreshGitHubTokenIfNeeded(parsed);
  return { token: fresh.accessToken, cred: fresh };
}

async function githubFetch(pathOrUrl: string): Promise<Response> {
  const { token } = await resolveGitHubAccessToken();
  const url = pathOrUrl.startsWith('http')
    ? pathOrUrl
    : `${GITHUB_OAUTH_CONFIG.apiBaseUrl}${pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`}`;

  const res = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'Docium-Workspace',
    },
  });

  if (res.status === 401) {
    throw new Error(
      'GitHub session expired or revoked. Please reconnect GitHub in Settings → Integrations.'
    );
  }
  return res;
}

export function resolveOwnerRepo(
  ownerInput?: string,
  repoInput?: string
): { owner: string; repo: string; fullName: string } {
  const rawRepo = (repoInput || '').trim();
  const rawOwner = (ownerInput || '').trim();

  if (rawRepo.includes('/')) {
    const clean = rawRepo
      .replace(/^https?:\/\/github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/^\/+|\/+$/g, '');
    const parts = clean.split('/');
    if (parts.length >= 2 && parts[0] && parts[1]) {
      return { owner: parts[0], repo: parts[1], fullName: `${parts[0]}/${parts[1]}` };
    }
  }
  if (rawOwner && rawRepo) {
    return { owner: rawOwner, repo: rawRepo, fullName: `${rawOwner}/${rawRepo}` };
  }

  // Fallback to defaultRepo or accountLabel if user configured "owner/repo"
  const cred = parseStoredIntegrationCredential(getIntegrationSecret('github'));
  const fallback = (cred?.defaultRepo || cred?.accountLabel || '').trim();
  if (fallback.includes('/')) {
    const [o, r] = fallback.split('/');
    if (o && r) return { owner: o.trim(), repo: r.trim(), fullName: `${o.trim()}/${r.trim()}` };
  }

  throw new Error(
    'Please specify repository as "owner/repo" (or separate owner and repo parameters). Call github_list_repos first if you need exact repository names.'
  );
}

export async function listGitHubRepositories(options?: {
  query?: string;
  limit?: number;
}): Promise<GitHubRepoSummary[]> {
  const limit = Math.min(Math.max(1, options?.limit || 30), 100);
  const query = (options?.query || '').trim().toLowerCase();
  const map = new Map<string, GitHubRepoSummary>();

  const pushRepo = (r: Record<string, unknown>) => {
    const fullName = String(r.full_name || '');
    if (!fullName || map.has(fullName)) return;
    const ownerObj = (r.owner as Record<string, unknown> | undefined) || {};
    map.set(fullName, {
      fullName,
      owner: String(ownerObj.login || fullName.split('/')[0] || ''),
      name: String(r.name || fullName.split('/')[1] || ''),
      description: String(r.description || ''),
      private: Boolean(r.private),
      defaultBranch: String(r.default_branch || 'main'),
      language: typeof r.language === 'string' ? r.language : null,
      updatedAt: String(r.updated_at || ''),
      htmlUrl: String(r.html_url || ''),
    });
  };

  // 1. User-accessible repositories (covers PAT & broad OAuth grants)
  try {
    const res = await githubFetch(
      `/user/repos?sort=updated&direction=desc&per_page=${Math.min(100, limit)}&affiliation=owner,collaborator,organization_member`
    );
    if (res.ok) {
      const list = (await res.json()) as Array<Record<string, unknown>>;
      if (Array.isArray(list)) list.forEach(pushRepo);
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('reconnect')) throw err;
  }

  // 2. GitHub App user-installation repositories (critical when user installed GitHub App on selected repos)
  try {
    const instRes = await githubFetch('/user/installations?per_page=30');
    if (instRes.ok) {
      const instJson = (await instRes.json()) as { installations?: Array<{ id: number }> };
      const installations = Array.isArray(instJson.installations) ? instJson.installations : [];
      for (const inst of installations.slice(0, 10)) {
        const rRes = await githubFetch(
          `/user/installations/${inst.id}/repositories?per_page=${Math.min(100, limit)}`
        );
        if (rRes.ok) {
          const rJson = (await rRes.json()) as { repositories?: Array<Record<string, unknown>> };
          if (Array.isArray(rJson.repositories)) {
            rJson.repositories.forEach(pushRepo);
          }
        }
      }
    }
  } catch {
    // non-fatal if installations endpoint not applicable to PAT
  }

  let results = Array.from(map.values());
  if (query) {
    results = results.filter(
      (r) =>
        r.fullName.toLowerCase().includes(query) ||
        r.description.toLowerCase().includes(query) ||
        (r.language && r.language.toLowerCase().includes(query))
    );
  }
  results.sort((a, b) => Date.parse(b.updatedAt || '0') - Date.parse(a.updatedAt || '0'));
  return results.slice(0, limit);
}

export async function listGitHubRepoFiles(options: {
  owner?: string;
  repo: string;
  path?: string;
  ref?: string;
  recursive?: boolean;
  limit?: number;
}): Promise<{ repository: string; ref: string; path: string; entries: GitHubFileEntry[]; truncated?: boolean }> {
  const { owner, repo, fullName } = resolveOwnerRepo(options.owner, options.repo);
  const cleanPath = (options.path || '').replace(/^\/+|\/+$/g, '');
  const limit = Math.min(Math.max(1, options.limit || 200), 500);

  let targetRef = (options.ref || '').trim();
  if (!targetRef) {
    const metaRes = await githubFetch(`/repos/${owner}/${repo}`);
    if (!metaRes.ok) {
      const txt = await metaRes.text().catch(() => metaRes.statusText);
      throw new Error(`Failed reading repository "${fullName}" (${metaRes.status}): ${txt.slice(0, 200)}`);
    }
    const meta = (await metaRes.json()) as { default_branch?: string };
    targetRef = meta.default_branch || 'main';
  }

  if (options.recursive) {
    const treeRes = await githubFetch(
      `/repos/${owner}/${repo}/git/trees/${encodeURIComponent(targetRef)}?recursive=1`
    );
    if (treeRes.ok) {
      const treeJson = (await treeRes.json()) as {
        tree?: Array<{ path: string; type: string; size?: number; sha: string }>;
        truncated?: boolean;
      };
      const prefix = cleanPath ? `${cleanPath}/` : '';
      const filtered = (treeJson.tree || [])
        .filter((item) => !prefix || item.path.startsWith(prefix))
        .slice(0, limit)
        .map<GitHubFileEntry>((item) => ({
          name: item.path.split('/').pop() || item.path,
          path: item.path,
          type: item.type === 'tree' ? 'dir' : 'file',
          size: item.size || 0,
          sha: item.sha,
        }));
      return {
        repository: fullName,
        ref: targetRef,
        path: cleanPath || '/',
        entries: filtered,
        truncated: Boolean(treeJson.truncated) || (treeJson.tree?.length || 0) > limit,
      };
    }
  }

  const encodedPath = cleanPath
    ? cleanPath.split('/').map((seg) => encodeURIComponent(seg)).join('/')
    : '';
  const url = `/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(targetRef)}`;
  const res = await githubFetch(url);
  if (!res.ok) {
    const txt = await res.text().catch(() => res.statusText);
    throw new Error(`Failed listing "${fullName}/${cleanPath}" (${res.status}): ${txt.slice(0, 200)}`);
  }

  const json = (await res.json()) as
    | Array<Record<string, unknown>>
    | Record<string, unknown>;
  const rawList = Array.isArray(json) ? json : [json];
  const entries: GitHubFileEntry[] = rawList.slice(0, limit).map((item) => ({
    name: String(item.name || ''),
    path: String(item.path || ''),
    type: (item.type === 'dir' ? 'dir' : item.type === 'symlink' ? 'symlink' : item.type === 'submodule' ? 'submodule' : 'file'),
    size: Number(item.size || 0),
    sha: String(item.sha || ''),
    htmlUrl: typeof item.html_url === 'string' ? item.html_url : undefined,
  }));

  return {
    repository: fullName,
    ref: targetRef,
    path: cleanPath || '/',
    entries,
  };
}

export async function readGitHubFile(options: {
  owner?: string;
  repo: string;
  path: string;
  ref?: string;
  startLine?: number;
  endLine?: number;
}): Promise<{
  repository: string;
  path: string;
  ref: string;
  size: number;
  sha: string;
  totalLines: number;
  startLine: number;
  endLine: number;
  content: string;
  truncated: boolean;
}> {
  const { owner, repo, fullName } = resolveOwnerRepo(options.owner, options.repo);
  const cleanPath = (options.path || '').replace(/^\/+/, '');
  if (!cleanPath) {
    throw new Error('File path is required for github_read_file.');
  }

  const encodedPath = cleanPath.split('/').map((seg) => encodeURIComponent(seg)).join('/');
  const queryRef = options.ref?.trim() ? `?ref=${encodeURIComponent(options.ref.trim())}` : '';
  const res = await githubFetch(`/repos/${owner}/${repo}/contents/${encodedPath}${queryRef}`);
  if (!res.ok) {
    const txt = await res.text().catch(() => res.statusText);
    throw new Error(`Failed reading "${fullName}/${cleanPath}" (${res.status}): ${txt.slice(0, 200)}`);
  }

  const item = (await res.json()) as {
    type?: string;
    name?: string;
    path?: string;
    size?: number;
    sha?: string;
    encoding?: string;
    content?: string;
    download_url?: string;
  };

  if (Array.isArray(item) || item.type === 'dir') {
    throw new Error(`"${cleanPath}" is a directory. Use github_list_files instead.`);
  }

  let rawBuffer: Buffer;
  if (item.encoding === 'base64' && typeof item.content === 'string') {
    rawBuffer = Buffer.from(item.content.replace(/\n/g, ''), 'base64');
  } else if (item.download_url) {
    const dl = await githubFetch(item.download_url);
    if (!dl.ok) {
      throw new Error(`Failed downloading raw content for "${cleanPath}" (${dl.status})`);
    }
    rawBuffer = Buffer.from(await dl.arrayBuffer());
  } else {
    throw new Error(`No readable content returned for "${cleanPath}".`);
  }

  const ext = cleanPath.split('.').pop()?.toLowerCase() || '';
  const isRichBinary = ['pdf', 'docx', 'doc', 'xlsx', 'xlsm', 'xls', 'ods', 'pptx', 'ppsx', 'odp', 'odt', 'rtf'].includes(ext);

  let fullText: string;
  if (isRichBinary) {
    const parsed = await parseUploadedFile(
      {
        name: item.name || cleanPath.split('/').pop() || 'file',
        type: 'application/octet-stream',
        size: rawBuffer.length,
        arrayBuffer: async () =>
          rawBuffer.buffer.slice(rawBuffer.byteOffset, rawBuffer.byteOffset + rawBuffer.byteLength) as ArrayBuffer,
      },
      `gh-${repo}`
    );
    fullText = parsed.extractedText;
  } else {
    fullText = rawBuffer.toString('utf8');
  }

  const allLines = fullText.split('\n');
  const totalLines = allLines.length;
  const startLine = Math.max(1, options.startLine || 1);
  const defaultSpan = 350;
  const endLine = Math.min(totalLines, options.endLine || startLine + defaultSpan - 1);
  let slice = allLines.slice(startLine - 1, endLine).join('\n');
  let truncated = endLine < totalLines;
  const MAX_CHARS = 32_000;
  if (slice.length > MAX_CHARS) {
    slice = slice.slice(0, MAX_CHARS);
    truncated = true;
  }

  return {
    repository: fullName,
    path: item.path || cleanPath,
    ref: options.ref?.trim() || 'default',
    size: Number(item.size ?? rawBuffer.length),
    sha: item.sha || '',
    totalLines,
    startLine,
    endLine,
    content: slice,
    truncated,
  };
}

export async function searchGitHubCode(options: {
  query: string;
  owner?: string;
  repo?: string;
  limit?: number;
}): Promise<{
  query: string;
  items: Array<{ repository: string; path: string; name: string; htmlUrl: string; matches?: string[] }>;
  note?: string;
}> {
  const q = (options.query || '').trim();
  if (!q) throw new Error('Search query is required.');
  const limit = Math.min(Math.max(1, options.limit || 15), 30);

  let qualified = q;
  let scopedFullName = '';
  if (options.repo || options.owner) {
    const resolved = resolveOwnerRepo(options.owner, options.repo);
    scopedFullName = resolved.fullName;
    qualified = `${q} repo:${resolved.fullName}`;
  }

  const res = await githubFetch(
    `/search/code?q=${encodeURIComponent(qualified)}&per_page=${limit}`,
  );

  if (res.ok) {
    const json = (await res.json()) as {
      items?: Array<{
        name: string;
        path: string;
        html_url: string;
        repository?: { full_name?: string };
      }>;
    };
    const items = (json.items || []).slice(0, limit).map((it) => ({
      repository: it.repository?.full_name || scopedFullName || '',
      path: it.path,
      name: it.name,
      htmlUrl: it.html_url,
    }));
    return { query: qualified, items };
  }

  // Fallback to recursive path match when scoped to a repo and GitHub code search returns 403/422
  if (scopedFullName) {
    const tree = await listGitHubRepoFiles({
      repo: scopedFullName,
      recursive: true,
      limit: 500,
    });
    const lowerQ = q.toLowerCase();
    const matched = tree.entries
      .filter((e) => e.type === 'file' && e.path.toLowerCase().includes(lowerQ))
      .slice(0, limit)
      .map((e) => ({
        repository: scopedFullName,
        path: e.path,
        name: e.name,
        htmlUrl: `https://github.com/${scopedFullName}/blob/${tree.ref}/${e.path}`,
      }));
    return {
      query: qualified,
      items: matched,
      note: 'Fallback filename search applied across repository tree.',
    };
  }

  const txt = await res.text().catch(() => res.statusText);
  throw new Error(`GitHub code search failed (${res.status}): ${txt.slice(0, 200)}`);
}
