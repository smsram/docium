import type { ToolDefinition } from './types';
import type { ToolCatalogEntry } from './catalog';
import {
  listGitHubRepositories,
  listGitHubRepoFiles,
  readGitHubFile,
  searchGitHubCode,
} from '@/lib/integrations/githubClient';
import {
  listGoogleDriveFiles,
  readGoogleDriveFile,
} from '@/lib/integrations/googleDriveClient';

export const githubListReposTool: ToolDefinition = {
  name: 'github_list_repos',
  label: 'List GitHub Repositories',
  description:
    'List repositories accessible via the user’s connected GitHub account (Metadata: Read-only). Use optional query to filter by name, description, or language.',
  activityLabel: 'Listing GitHub repositories',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'Optional filter text for repository name or description.' },
      limit: { type: 'number', description: 'Maximum repositories to return (default 30, max 100).' },
    },
  },
  execute: async (args, context) => {
    if (!context.enabledIntegrations?.github) {
      return {
        success: false,
        error: 'GitHub integration is disabled or not connected in Attach / Settings → Integrations.',
        activitySummary: 'GitHub unavailable',
      };
    }
    try {
      const repos = await listGitHubRepositories({
        query: typeof args.query === 'string' ? args.query : undefined,
        limit: typeof args.limit === 'number' ? args.limit : undefined,
      });
      return {
        success: true,
        data: { count: repos.length, repositories: repos },
        activitySummary: `Found ${repos.length} GitHub repos`,
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to list GitHub repositories',
        activitySummary: 'GitHub error',
      };
    }
  },
};

export const githubListFilesTool: ToolDefinition = {
  name: 'github_list_files',
  label: 'List GitHub Repository Files',
  description:
    'Browse files and directories inside a connected GitHub repository (Contents: Read-only, Metadata: Read-only). Pass repo as "owner/repo" (or separate owner & repo).',
  activityLabel: 'Browsing GitHub repository files',
  parameters: {
    type: 'object',
    properties: {
      repo: { type: 'string', description: 'Repository in "owner/repo" format (or repo name when owner is provided).' },
      owner: { type: 'string', description: 'Optional repository owner if repo omits "owner/".' },
      path: { type: 'string', description: 'Optional subfolder path inside the repo (empty for root).' },
      ref: { type: 'string', description: 'Optional branch, tag, or commit SHA (defaults to default branch).' },
      recursive: { type: 'boolean', description: 'Set true to return a flat recursive file tree up to 500 entries.' },
    },
    required: ['repo'],
  },
  execute: async (args, context) => {
    if (!context.enabledIntegrations?.github) {
      return {
        success: false,
        error: 'GitHub integration is disabled or not connected in Attach / Settings → Integrations.',
        activitySummary: 'GitHub unavailable',
      };
    }
    try {
      const res = await listGitHubRepoFiles({
        owner: typeof args.owner === 'string' ? args.owner : undefined,
        repo: String(args.repo || ''),
        path: typeof args.path === 'string' ? args.path : undefined,
        ref: typeof args.ref === 'string' ? args.ref : undefined,
        recursive: Boolean(args.recursive),
      });
      return {
        success: true,
        data: res,
        activitySummary: `Listed ${res.entries.length} entries in ${res.repository}`,
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to list GitHub repository files',
        activitySummary: 'GitHub error',
      };
    }
  },
};

export const githubReadFileTool: ToolDefinition = {
  name: 'github_read_file',
  label: 'Read GitHub File',
  description:
    'Read the text or extracted document content of a file from a connected GitHub repository (Contents: Read-only). Supports startLine/endLine slicing for large files.',
  activityLabel: 'Reading file from GitHub',
  parameters: {
    type: 'object',
    properties: {
      repo: { type: 'string', description: 'Repository in "owner/repo" format.' },
      owner: { type: 'string', description: 'Optional repository owner.' },
      path: { type: 'string', description: 'Exact file path in the repository (e.g. "README.md" or "src/app/page.tsx").' },
      ref: { type: 'string', description: 'Optional branch, tag, or commit SHA.' },
      startLine: { type: 'number', description: '1-based start line (default 1).' },
      endLine: { type: 'number', description: '1-based end line (default startLine + 349).' },
    },
    required: ['repo', 'path'],
  },
  execute: async (args, context) => {
    if (!context.enabledIntegrations?.github) {
      return {
        success: false,
        error: 'GitHub integration is disabled or not connected in Attach / Settings → Integrations.',
        activitySummary: 'GitHub unavailable',
      };
    }
    try {
      const res = await readGitHubFile({
        owner: typeof args.owner === 'string' ? args.owner : undefined,
        repo: String(args.repo || ''),
        path: String(args.path || ''),
        ref: typeof args.ref === 'string' ? args.ref : undefined,
        startLine: typeof args.startLine === 'number' ? args.startLine : undefined,
        endLine: typeof args.endLine === 'number' ? args.endLine : undefined,
      });
      return {
        success: true,
        data: res,
        activitySummary: `Read ${res.path} (${res.startLine}-${res.endLine}/${res.totalLines})`,
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to read GitHub file',
        activitySummary: 'GitHub error',
      };
    }
  },
};

export const githubSearchCodeTool: ToolDefinition = {
  name: 'github_search_code',
  label: 'Search GitHub Code',
  description:
    'Search code or file paths across connected GitHub repositories (or scoped to a specific "owner/repo").',
  activityLabel: 'Searching GitHub repository',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'Code or filename search query.' },
      repo: { type: 'string', description: 'Optional repository in "owner/repo" format to scope search.' },
      owner: { type: 'string', description: 'Optional repository owner.' },
      limit: { type: 'number', description: 'Maximum results (default 15, max 30).' },
    },
    required: ['query'],
  },
  execute: async (args, context) => {
    if (!context.enabledIntegrations?.github) {
      return {
        success: false,
        error: 'GitHub integration is disabled or not connected in Attach / Settings → Integrations.',
        activitySummary: 'GitHub unavailable',
      };
    }
    try {
      const res = await searchGitHubCode({
        query: String(args.query || ''),
        owner: typeof args.owner === 'string' ? args.owner : undefined,
        repo: typeof args.repo === 'string' ? args.repo : undefined,
        limit: typeof args.limit === 'number' ? args.limit : undefined,
      });
      return {
        success: true,
        data: res,
        activitySummary: `Found ${res.items.length} GitHub matches`,
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to search GitHub',
        activitySummary: 'GitHub error',
      };
    }
  },
};

export const gdriveListFilesTool: ToolDefinition = {
  name: 'gdrive_list_files',
  label: 'List Google Drive Files',
  description:
    'Search or list files and folders in the user’s connected Google Drive (drive.readonly scope). Filter by text query, folderId, or type (docs, sheets, slides, pdf, folder, all).',
  activityLabel: 'Listing Google Drive files',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'Optional filename or full-text search query.' },
      folderId: { type: 'string', description: 'Optional parent folder ID to list children of a specific folder.' },
      mimeFilter: {
        type: 'string',
        enum: ['all', 'docs', 'sheets', 'slides', 'pdf', 'folder'],
        description: 'Optional file type filter.',
      },
      pageSize: { type: 'number', description: 'Number of results to return (default 25, max 100).' },
      pageToken: { type: 'string', description: 'Pagination token from previous call.' },
    },
  },
  execute: async (args, context) => {
    if (!context.enabledIntegrations?.gdrive) {
      return {
        success: false,
        error: 'Google Drive integration is disabled or not connected in Attach / Settings → Integrations.',
        activitySummary: 'Google Drive unavailable',
      };
    }
    try {
      const res = await listGoogleDriveFiles({
        query: typeof args.query === 'string' ? args.query : undefined,
        folderId: typeof args.folderId === 'string' ? args.folderId : undefined,
        mimeFilter: typeof args.mimeFilter === 'string' ? (args.mimeFilter as any) : undefined,
        pageSize: typeof args.pageSize === 'number' ? args.pageSize : undefined,
        pageToken: typeof args.pageToken === 'string' ? args.pageToken : undefined,
      });
      return {
        success: true,
        data: { count: res.files.length, ...res },
        activitySummary: `Found ${res.files.length} Google Drive items`,
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to list Google Drive files',
        activitySummary: 'Google Drive error',
      };
    }
  },
};

export const gdriveReadFileTool: ToolDefinition = {
  name: 'gdrive_read_file',
  label: 'Read Google Drive File',
  description:
    'Read text/structured contents from a file in the user’s connected Google Drive (drive.readonly). Supports Google Docs, Sheets (CSV), Slides, PDFs, Word DOCX, Excel XLSX, PowerPoint PPTX, TXT, CSV, JSON, and Markdown.',
  activityLabel: 'Reading Google Drive file',
  parameters: {
    type: 'object',
    properties: {
      fileId: { type: 'string', description: 'Google Drive file ID returned by gdrive_list_files.' },
      offset: { type: 'number', description: 'Character offset for reading large files (default 0).' },
      maxChars: { type: 'number', description: 'Max characters to return (default 28000, max 40000).' },
    },
    required: ['fileId'],
  },
  execute: async (args, context) => {
    if (!context.enabledIntegrations?.gdrive) {
      return {
        success: false,
        error: 'Google Drive integration is disabled or not connected in Attach / Settings → Integrations.',
        activitySummary: 'Google Drive unavailable',
      };
    }
    try {
      const res = await readGoogleDriveFile({
        fileId: String(args.fileId || ''),
        offset: typeof args.offset === 'number' ? args.offset : undefined,
        maxChars: typeof args.maxChars === 'number' ? args.maxChars : undefined,
      });
      return {
        success: true,
        data: res,
        activitySummary: `Read "${res.name}" from Google Drive`,
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to read Google Drive file',
        activitySummary: 'Google Drive error',
      };
    }
  },
};

export const integrationTools: ToolDefinition[] = [
  githubListReposTool,
  githubListFilesTool,
  githubReadFileTool,
  githubSearchCodeTool,
  gdriveListFilesTool,
  gdriveReadFileTool,
];

export const INTEGRATION_CATALOG_TOOLS: ToolCatalogEntry[] = integrationTools.map((t) => ({
  id: t.name,
  name: t.name,
  label: t.label,
  description: t.description,
  category: 'source_reading',
  workspace: ['universal', 'chat', 'doc', 'sheet', 'slide'],
  risk: 'read_only',
  availability: 'implemented',
  keywords: t.name.startsWith('github')
    ? ['github', 'repo', 'repository', 'code', 'readme', 'file']
    : ['google drive', 'gdrive', 'drive', 'cloud', 'doc', 'sheet', 'pdf'],
  parameters: t.parameters,
  execute: t.execute,
}));
