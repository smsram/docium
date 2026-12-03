import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  createDeferredWorkspaceStorage,
  getDeletedWorkspaceItems,
  recordDeletedWorkspaceItem,
  recordItemTypeHint,
  recordThemePreference,
} from './storage/safeStorage';
import {
  isSearchConfiguredInSettings,
  isImageGenConfiguredInSettings,
} from './ai/capabilityAvailability';
import {
  DocumentItem,
  SpreadsheetItem,
  PresentationItem,
  PdfItem,
  ProjectItem,
  ResearchSource,
  NotificationItem,
  AiChatMessage,
  PdfAnnotation,
  CellData,
  SlideElement,
  ProviderId,
  ProviderConfig,
  ModelOption,
  OutputFormat,
  AnyWorkspaceItem,
  ComposerDraft,
  WorkspaceConversation,
  EmbeddingConfig,
  SpecializedTaskModels,
  AiPanelState,
} from './types';
import { INITIAL_PROVIDER_CONFIGS, getChatVisionModels } from './ai/providers';
import { normalizeWorkspaceItem, normalizeWorkspaceItems } from './itemNormalization';
import { RICH_TEMPLATES } from './templatesCatalog';
import {
  SAMPLE_DOCUMENTS,
  SAMPLE_SHEETS,
  SAMPLE_SLIDES,
  SAMPLE_PDFS,
  SAMPLE_PROJECTS,
  SAMPLE_SOURCES,
  SAMPLE_NOTIFICATIONS,
} from './sampleData';

// Memoization caches for partialize so Zustand store mutations don't re-allocate source arrays on every update
const sanitizeSourcesCache = new WeakMap<ResearchSource[], ResearchSource[]>();
function sanitizeSourcesMemo(sourcesList: ResearchSource[] = []): ResearchSource[] {
  const cached = sanitizeSourcesCache.get(sourcesList);
  if (cached) return cached;
  let changed = false;
  const result = sourcesList.map((src) => {
    if (!src.extractedImages || src.extractedImages.length === 0) return src;
    let imgChanged = false;
    const mappedImages = src.extractedImages.map((img) => {
      if (img.url && img.url.startsWith('data:image/')) {
        imgChanged = true;
        return {
          id: img.id,
          caption: img.caption,
          page: img.page,
          url: `source-storage://${src.id}/${img.id}`,
        };
      }
      return img;
    });
    if (!imgChanged) return src;
    changed = true;
    return { ...src, extractedImages: mappedImages };
  });
  const finalVal = changed ? result : sourcesList;
  sanitizeSourcesCache.set(sourcesList, finalVal);
  return finalVal;
}

const sanitizedDocSourcesMapCache = new WeakMap<Record<string, ResearchSource[]>, Record<string, ResearchSource[]>>();
function sanitizeDocSourcesMapMemo(docSources?: Record<string, ResearchSource[]>): Record<string, ResearchSource[]> {
  if (!docSources) return {};
  const cached = sanitizedDocSourcesMapCache.get(docSources);
  if (cached) return cached;
  const out: Record<string, ResearchSource[]> = {};
  for (const docId of Object.keys(docSources)) {
    out[docId] = sanitizeSourcesMemo(docSources[docId]);
  }
  sanitizedDocSourcesMapCache.set(docSources, out);
  return out;
}

interface WorkspaceState {
  // Backend Canonical Storage Lifecycle
  _hasHydrated: boolean;
  backendStatus: 'initializing' | 'migrating' | 'ready' | 'error';
  backendError: string | null;
  backendRevision: number;

  // Data
  documents: DocumentItem[];
  sheets: SpreadsheetItem[];
  slides: PresentationItem[];
  pdfs: PdfItem[];
  projects: ProjectItem[];
  sources: ResearchSource[];
  notifications: NotificationItem[];
  aiMessages: AiChatMessage[];
  itemConversations: Record<string, AiChatMessage[]>;
  itemSources: Record<string, ResearchSource[]>;

  // Unified Multi-Conversation Workspace State
  documentConversations: Record<string, WorkspaceConversation[]>;
  generalConversations: WorkspaceConversation[];
  lastSelectedChatId: Record<string, string>;
  documentSources: Record<string, ResearchSource[]>;
  aiPanelState: Record<string, AiPanelState>;

  // Specialized Models, Cloudflare & Embedding Architecture
  embeddingConfig: EmbeddingConfig;
  specializedModels: SpecializedTaskModels;
  cloudflareConfig: {
    accountId: string;
    apiToken: string;
    selectedModel: string;
  };
  ollamaInstalledModels: {
    name: string;
    size: string;
    hasVision: boolean;
    hasTools: boolean;
  }[];

  // UI state
  sidebarCollapsed: boolean;
  theme: 'light' | 'dark' | 'system';
  activeTheme: 'light' | 'dark';
  commandPaletteOpen: boolean;
  outlinePanelOpen: boolean;
  aiPanelOpen: boolean;
  zoomLevel: number;
  activeModel: string;
  activePageSize: 'A4' | 'Letter' | 'Legal';
  activeOrientation: 'portrait' | 'landscape';
  activeMargins: 'normal' | 'narrow' | 'wide';

  // AI BYOK Providers & Usage Tracking
  providers: Record<ProviderId, ProviderConfig>;
  defaultProvider: ProviderId;
  tokensUsedTotal: number;

  // User & Settings
  userProfile: {
    name: string;
    email: string;
    avatar: string;
    title: string;
    bio: string;
  };
  apiKeys: {
    openai: string;
    anthropic: string;
    gemini: string;
    groq: string;
    ollamaUrl: string;
  };
  appearanceSettings: {
    fontFamily: 'geist' | 'inter' | 'system';
    compactMode: boolean;
    autoSaveInterval: number; // in seconds
  };
  generalSettings: {
    defaultFormat: 'doc' | 'sheet' | 'slide';
    defaultPageSize: 'A4' | 'Letter' | 'Legal';
    defaultOrientation: 'portrait' | 'landscape';
    spellCheckByDefault: boolean;
    currency: 'USD' | 'EUR' | 'GBP' | 'INR' | 'JPY';
  };
  integrations: Record<
    string,
    {
      connected: boolean;
      accountLabel?: string;
      workspaceUrl?: string;
      connectedAt?: string;
    }
  >;

  // Composer Draft State (Preserved across navigation & page reloads)
  composerDraft: ComposerDraft;

  // Actions - AI Providers & Integrations
  updateProviderConfig: (id: ProviderId, updates: Partial<ProviderConfig>) => void;
  setDefaultProvider: (id: ProviderId) => void;
  addProviderToConfigured: (id: ProviderId) => void;
  removeProviderFromConfigured: (id: ProviderId) => void;
  disconnectProvider: (id: ProviderId) => void;
  addCustomModel: (id: ProviderId, model: ModelOption) => void;
  setDiscoveredModels: (id: ProviderId, models: ModelOption[]) => void;
  addTokensUsed: (tokens: number) => void;
  testProviderConnection: (id: ProviderId) => Promise<{ success: boolean; message?: string; error?: string }>;

  // Actions - Composer Draft
  updateComposerDraft: (updates: Partial<ComposerDraft>) => void;
  resetComposerDraft: () => void;

  // Actions - UI
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setOutlinePanelOpen: (open: boolean) => void;
  setAiPanelOpen: (open: boolean) => void;
  setZoomLevel: (zoom: number) => void;
  setActivePageSize: (size: 'A4' | 'Letter' | 'Legal') => void;
  setActiveOrientation: (orient: 'portrait' | 'landscape') => void;
  setActiveMargins: (margins: 'normal' | 'narrow' | 'wide') => void;
  setActiveModel: (model: string) => void;

  // Actions - Documents
  createDocument: (type: 'doc' | 'sheet' | 'slide' | 'pdf' | 'project', title?: string, templateContent?: string) => string;
  createFromTemplate: (templateId: string) => string;
  updateDocument: (id: string, updates: Partial<DocumentItem>) => void;
  deleteDocument: (id: string, permanent?: boolean) => void;
  restoreDocument: (id: string) => void;
  toggleStar: (id: string) => void;

  // Actions - Sheets
  updateSpreadsheet: (sheetDocId: string, updates: Partial<import('./types').SpreadsheetItem>) => void;
  updateSheetCell: (sheetDocId: string, sheetId: string, cellCoord: string, cellData: Partial<CellData>) => void;
  updateSheetCells: (sheetDocId: string, sheetId: string, updates: Record<string, Partial<CellData> | null>) => void;
  updateSheetData: (sheetDocId: string, sheetId: string, updates: Partial<import('./types').SheetData>) => void;
  addSheetTab: (sheetDocId: string, name: string) => string;
  renameSheetTab: (sheetDocId: string, sheetId: string, name: string) => void;
  deleteSheetTab: (sheetDocId: string, sheetId: string) => void;
  duplicateSheetTab: (sheetDocId: string, sheetId: string) => void;
  reorderSheetTab: (sheetDocId: string, fromIdx: number, toIdx: number) => void;
  setSheetTabColor: (sheetDocId: string, sheetId: string, color?: string) => void;
  replaceWorkbookSheets: (sheetDocId: string, sheets: import('./types').SheetData[], activeSheetId?: string) => void;

  // Actions - Slides
  updateSlide: (slideDocId: string, updates: Partial<PresentationItem>) => void;
  updateSlideElement: (slideDocId: string, slideIndex: number, elementId: string, updates: Partial<SlideElement>) => void;
  addSlidePage: (slideDocId: string, page?: import('./types').SlidePage) => void;
  replacePresentationSlides: (slideDocId: string, slides: import('./types').SlidePage[]) => void;

  // Actions - PDFs
  addPdfAnnotation: (pdfDocId: string, annotation: Omit<PdfAnnotation, 'id' | 'createdAt'>) => void;
  removePdfAnnotation: (pdfDocId: string, annotationId: string) => void;

  // Actions - Sources
  addSource: (source: Omit<ResearchSource, 'id' | 'addedAt'>) => void;
  deleteSource: (id: string) => void;

  // Actions - AI Chat
  addAiMessage: (message: Omit<AiChatMessage, 'id' | 'timestamp'>) => void;
  clearAiMessages: () => void;

  // Actions - Per-Item Independent Project & AI Conversation
  getItemMessages: (itemId: string) => AiChatMessage[];
  addItemMessage: (itemId: string, message: Omit<AiChatMessage, 'id' | 'timestamp'>) => void;
  clearItemMessages: (itemId: string) => void;
  getItemSources: (itemId: string) => ResearchSource[];
  addItemSource: (itemId: string, source: Omit<ResearchSource, 'id' | 'addedAt'>) => void;
  removeItemSource: (itemId: string, sourceId: string) => void;

  // Actions - Unified Conversations & Document Intelligence
  ensureDocumentConversation: (documentId: string) => void;
  getConversationsForDocument: (documentId: string) => WorkspaceConversation[];
  getActiveConversation: (documentId: string) => WorkspaceConversation;
  setActiveConversation: (documentId: string, conversationId: string) => void;
  createNewDocumentConversation: (documentId: string, initialTitle?: string) => WorkspaceConversation;
  createNewGeneralConversation: (initialTitle?: string) => WorkspaceConversation;
  addMessageToConversation: (
    documentId: string,
    conversationId: string,
    message: Omit<AiChatMessage, 'id' | 'timestamp'> & { id?: string; timestamp?: string }
  ) => void;
  updateMessageInConversation: (
    documentId: string,
    conversationId: string,
    messageId: string,
    updates: Partial<AiChatMessage>
  ) => void;
  replaceAndTruncateFromMessage: (
    documentId: string,
    conversationId: string,
    messageId: string,
    newContent: string
  ) => AiChatMessage | null;
  truncateConversationFromMessage: (
    documentId: string,
    conversationId: string,
    messageId: string
  ) => void;
  removeMessageFromConversation: (
    documentId: string,
    conversationId: string,
    messageId: string
  ) => void;
  setConversationRunStatus: (
    documentId: string,
    conversationId: string,
    runStatus: 'idle' | 'preparing' | 'executing_tool' | 'generating' | 'completed' | 'cancelled' | 'failed'
  ) => void;
  clearConversationMessages: (documentId: string, conversationId: string) => void;
  setConversationModel: (
    documentId: string,
    conversationId: string,
    providerId: ProviderId,
    modelId: string
  ) => void;
  renameConversation: (documentId: string, conversationId: string, title: string) => void;
  deleteConversation: (documentId: string, conversationId: string) => void;
  setConversationScratchpad: (documentId: string, conversationId: string, scratchpad: string) => void;
  setConversationToolFlag: (
    documentId: string,
    conversationId: string,
    toolKey: 'internetSearch' | 'imageGeneration' | 'chartsAndData' | 'github' | 'gdrive',
    val: boolean
  ) => void;

  // Actions - Document Sources Management
  getDocumentSources: (documentId: string) => ResearchSource[];
  addDocumentSource: (documentId: string, source: Omit<ResearchSource, 'id' | 'addedAt'>) => void;
  updateDocumentSource: (documentId: string, sourceId: string, updates: Partial<ResearchSource>) => void;
  removeDocumentSource: (documentId: string, sourceId: string) => void;
  toggleSourceInContext: (documentId: string, sourceId: string, inContext: boolean) => void;

  // Actions - AI Panel Mode & State
  updateAiPanelState: (workspaceId: string, updates: Partial<AiPanelState>) => void;
  getAiPanelState: (workspaceId: string) => AiPanelState;

  // Actions - Specialized AI & Embeddings
  updateEmbeddingConfig: (updates: Partial<EmbeddingConfig>) => void;
  updateSpecializedModels: (updates: Partial<SpecializedTaskModels>) => void;
  updateCloudflareConfig: (updates: { accountId?: string; apiToken?: string; selectedModel?: string }) => void;
  setOllamaInstalledModels: (models: { name: string; size: string; hasVision: boolean; hasTools: boolean }[]) => void;
  getItemById: (id: string) => AnyWorkspaceItem | undefined;
  createFromPrompt: (
    prompt: string,
    format?: OutputFormat,
    attachments?: { name: string; size: string; type: string }[],
    urls?: string[],
    initialContent?: string
  ) => string;

  // Actions - Notifications
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // Actions - Settings
  updateUserProfile: (profile: Partial<WorkspaceState['userProfile']>) => void;
  updateApiKeys: (keys: Partial<WorkspaceState['apiKeys']>) => void;
  updateAppearanceSettings: (settings: Partial<WorkspaceState['appearanceSettings']>) => void;
  updateGeneralSettings: (settings: Partial<WorkspaceState['generalSettings']>) => void;
  updateIntegration: (
    id: string,
    updates: Partial<WorkspaceState['integrations'][string]>
  ) => void;
  disconnectIntegration: (id: string) => void;
  clearAllWorkspaceData: () => void;
  resetToSampleData: () => void;
}

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set, get) => ({
      _hasHydrated: false,
      backendStatus: 'initializing',
      backendError: null,
      backendRevision: 1,

      // Initial Data (clean library without mock files)
      documents: [],
      sheets: [],
      slides: [],
      pdfs: [],
      projects: [],
      sources: [],
      notifications: [],
      aiMessages: [
        {
          id: 'msg-init-1',
          role: 'assistant',
          content: 'Hello! I am your Docium intelligence partner. I can help synthesize research, formulate financial tables, draft architectural documents, or adjust your tone and phrasing. How can I assist you today?',
          timestamp: 'Just now',
        },
      ],
      itemConversations: {},
      itemSources: {},

      // Unified Multi-Conversation Workspace Initial Data
      documentConversations: {},

      generalConversations: [
        {
          id: 'conv-gen-1',
          title: 'General Assistant',
          category: 'general',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          messages: [
            {
              id: 'msg-init-1',
              role: 'assistant',
              content: 'Hello! I am your Docium intelligence partner. I can help synthesize research, formulate financial tables, draft architectural documents, or adjust your tone and phrasing. How can I assist you today?',
              timestamp: 'Just now',
            },
          ],
          sources: [],
          selectedTools: {
            internetSearch: false,
            imageSearch: false,
            imageGeneration: false,
            diagramsAndGraphs: true,
            documentOperations: false,
          },
        },
      ],

      lastSelectedChatId: {},

      documentSources: {},

      aiPanelState: {
        default: { mode: 'docked', preferredWidth: 380, isOpen: true },
      },

      embeddingConfig: {
        provider: 'local',
        model: 'multilingual-e5-small-quantized',
        dimensions: 384,
        localOnlyPrivacy: false,
        fallbackToLocal: true,
      },

      specializedModels: {
        mainAi: { providerId: 'anthropic', modelId: 'claude-sonnet-4-6' },
        vision: { providerId: 'ollama', modelId: 'qwen3-vl:2b' },
        embeddings: { providerId: 'local', modelId: 'multilingual-e5-small-quantized' },
      },

      cloudflareConfig: {
        accountId: '',
        apiToken: '',
        selectedModel: '@cf/meta/llama-4-scout-17b-16e-instruct',
      },

      ollamaInstalledModels: [
        { name: 'qwen3-vl:8b', size: '5.2 GB', hasVision: true, hasTools: true },
        { name: 'qwen3-vl:2b', size: '1.8 GB', hasVision: true, hasTools: true },
        { name: 'nomic-embed-text:latest', size: '274 MB', hasVision: false, hasTools: false },
      ],

      // UI
      sidebarCollapsed: false,
      theme: 'light',
      activeTheme: 'light',
      commandPaletteOpen: false,
      outlinePanelOpen: true,
      aiPanelOpen: false,
      zoomLevel: 100,
      activeModel: 'claude-sonnet-4-6',
      activePageSize: 'A4',
      activeOrientation: 'portrait',
      activeMargins: 'normal',

      // AI BYOK Providers & Usage Tracking
      providers: INITIAL_PROVIDER_CONFIGS,
      defaultProvider: 'anthropic',
      tokensUsedTotal: 142500,

      // User & Settings (Local Workspace)
      userProfile: {
        name: 'Sarah Chen',
        email: 'sarah.chen@docium.workspace',
        avatar: '',
        title: 'Principal Product Architect',
        bio: 'Designing high-velocity collaborative knowledge systems and intelligent workspace runtimes.',
      },
      apiKeys: {
        openai: '',
        anthropic: '',
        gemini: '',
        groq: '',
        ollamaUrl: 'http://localhost:11434',
      },
      appearanceSettings: {
        fontFamily: 'geist',
        compactMode: false,
        autoSaveInterval: 2,
      },
      generalSettings: {
        defaultFormat: 'doc',
        defaultPageSize: 'A4',
        defaultOrientation: 'portrait',
        spellCheckByDefault: true,
        currency: 'USD',
      },
      integrations: {},

      // Initial Composer Draft
      composerDraft: {
        prompt: '',
        format: 'doc',
        attachments: [],
        urls: [],
        enabledTools: {
          internetSearch: false,
          imageSearch: false,
          imageGeneration: false,
          diagramsAndGraphs: true, // Local Mermaid and Chart rendering engine
        },
      },

      // Actions - AI Providers
      updateProviderConfig: (id, updates) => {
        set((state) => {
          const updated = {
            ...state.providers,
            [id]: { ...state.providers[id], ...updates },
          };
          return {
            providers: updated,
            activeModel:
              id === state.defaultProvider && updates.selectedModel
                ? updates.selectedModel
                : state.activeModel,
            apiKeys: {
              ...state.apiKeys,
              openai: updated.openai?.apiKey || state.apiKeys.openai,
              anthropic: updated.anthropic?.apiKey || state.apiKeys.anthropic,
              gemini: updated.gemini?.apiKey || state.apiKeys.gemini,
              groq: updated.groq?.apiKey || state.apiKeys.groq,
              ollamaUrl: updated.ollama?.baseUrl || state.apiKeys.ollamaUrl,
            },
          };
        });
      },

      addProviderToConfigured: (id) => {
        set((state) => ({
          providers: {
            ...state.providers,
            [id]: {
              ...state.providers[id],
              isAdded: true,
              enabled: true,
            },
          },
        }));
      },

      removeProviderFromConfigured: (id) => {
        set((state) => ({
          providers: {
            ...state.providers,
            [id]: {
              ...state.providers[id],
              isAdded: false,
              enabled: false,
              status: 'unconfigured',
            },
          },
        }));
      },

      disconnectProvider: (id) => {
        set((state) => {
          const current = state.providers[id];
          if (!current) return state;
          const updated = {
            ...state.providers,
            [id]: {
              ...current,
              apiKey: '',
              accountId: '',
              status: 'unconfigured' as const,
              errorMessage: undefined,
              lastTested: undefined,
              isAdded: false,
            },
          };
          return {
            providers: updated,
            ...(id === 'cloudflare'
              ? {
                  cloudflareConfig: {
                    ...state.cloudflareConfig,
                    accountId: '',
                    apiToken: '',
                  },
                }
              : {}),
          };
        });
      },

      addCustomModel: (id, model) => {
        set((state) => {
          const current = state.providers[id];
          if (!current) return state;
          const existing = current.customModels || [];
          if (existing.some((m) => m.id === model.id)) return state;
          return {
            providers: {
              ...state.providers,
              [id]: {
                ...current,
                customModels: [...existing, { ...model, isCustom: true }],
                selectedModel: model.id,
              },
            },
          };
        });
      },

      setDiscoveredModels: (id, models) => {
        set((state) => {
          const current = state.providers[id];
          if (!current) return state;
          return {
            providers: {
              ...state.providers,
              [id]: {
                ...current,
                discoveredModels: models,
              },
            },
          };
        });
      },

      updateComposerDraft: (updates) => {
        set((state) => ({
          composerDraft: {
            ...state.composerDraft,
            ...updates,
            enabledTools: updates.enabledTools
              ? { ...state.composerDraft.enabledTools, ...updates.enabledTools }
              : state.composerDraft.enabledTools,
          },
        }));
      },

      resetComposerDraft: () => {
        set({
          composerDraft: {
            prompt: '',
            format: 'doc',
            attachments: [],
            urls: [],
            enabledTools: {
              internetSearch: false,
              imageSearch: false,
              imageGeneration: false,
              diagramsAndGraphs: true,
            },
          },
        });
      },

      setDefaultProvider: (id) => {
        set((state) => ({
          defaultProvider: id,
          activeModel: state.providers[id]?.selectedModel || state.activeModel,
        }));
      },

      addTokensUsed: (tokens) => {
        set((state) => ({ tokensUsedTotal: state.tokensUsedTotal + tokens }));
      },

      testProviderConnection: async (id) => {
        const config = get().providers[id];
        if (!config) return { success: false, error: 'Provider not found' };

        get().updateProviderConfig(id, { status: 'testing' });

        try {
          const res = await fetch('/api/ai/test-connection', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              providerId: id,
              apiKey: config.apiKey,
              baseUrl: config.baseUrl,
              model: config.selectedModel,
              accountId:
                config.accountId ||
                (id === 'cloudflare' || id === 'cloudflare-flux' ? get().cloudflareConfig?.accountId : undefined),
              apiToken:
                config.apiKey ||
                (id === 'cloudflare' || id === 'cloudflare-flux' ? get().cloudflareConfig?.apiToken : undefined),
            }),
          });
          const data = await res.json();
          if (data.success) {
            if (id === 'ollama' && Array.isArray(data.models) && data.models.length > 0) {
              const { inferModelCapabilities } = await import('@/lib/ai/providers');
              const mapped = data.models.map((name: string) => {
                const caps = inferModelCapabilities(name, name);
                return {
                  name,
                  size: name.includes('vl') ? '2.1 GB' : '3.8 GB',
                  hasVision: caps.supportsVision,
                  hasTools: caps.supportsTools,
                };
              });
              get().setOllamaInstalledModels(mapped);
            } else if (config.category === 'ai' && id !== 'anthropic' && id !== 'ollama') {
              try {
                const modelsRes = await fetch('/api/ai/models', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    providerId: id,
                    apiKey: config.apiKey,
                    baseUrl: config.baseUrl,
                    accountId:
                      config.accountId ||
                      (id === 'cloudflare' ? get().cloudflareConfig?.accountId : undefined),
                  }),
                });
                const modelsJson = (await modelsRes.json().catch(() => null)) as
                  | { success?: boolean; source?: string; models?: ModelOption[] }
                  | null;
                if (modelsJson?.success && modelsJson.source === 'live' && Array.isArray(modelsJson.models)) {
                  const visionOnly = modelsJson.models.filter((m) => m.capabilities?.supportsVision);
                  get().setDiscoveredModels(id, visionOnly);
                  if (
                    (id === 'github-models' || id === 'openrouter') &&
                    visionOnly.length > 0 &&
                    !visionOnly.some((m) => m.id === config.selectedModel)
                  ) {
                    get().updateProviderConfig(id, { selectedModel: visionOnly[0].id });
                  }
                }
              } catch {
                // Keep static catalog models when live refresh fails
              }
            }
            get().updateProviderConfig(id, {
              status: 'connected',
              lastTested: new Date().toISOString(),
              errorMessage: undefined,
            });
            return { success: true, message: data.message };
          } else {
            get().updateProviderConfig(id, {
              status: 'error',
              lastTested: new Date().toISOString(),
              errorMessage: data.error,
            });
            return { success: false, error: data.error };
          }
        } catch (err: unknown) {
          const errMsg = err instanceof Error ? err.message : 'Connection test failed';
          get().updateProviderConfig(id, {
            status: 'error',
            lastTested: new Date().toISOString(),
            errorMessage: errMsg,
          });
          return { success: false, error: errMsg };
        }
      },

      // UI Actions
      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
      setTheme: (theme) => {
        recordThemePreference(theme);
        const root = document.documentElement;
        let isDark = false;
        if (theme === 'system') {
          isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        } else {
          isDark = theme === 'dark';
        }
        if (isDark) {
          root.classList.add('dark');
          root.style.colorScheme = 'dark';
        } else {
          root.classList.remove('dark');
          root.style.colorScheme = 'light';
        }
        set({ theme, activeTheme: isDark ? 'dark' : 'light' });
      },
      setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
      setOutlinePanelOpen: (open) => set({ outlinePanelOpen: open }),
      setAiPanelOpen: (open) => set({ aiPanelOpen: open }),
      setZoomLevel: (zoomLevel) => set({ zoomLevel }),
      setActivePageSize: (activePageSize) => set({ activePageSize }),
      setActiveOrientation: (activeOrientation) => set({ activeOrientation }),
      setActiveMargins: (activeMargins) => set({ activeMargins }),
      setActiveModel: (activeModel) => set({ activeModel }),

      // Document Actions
      createDocument: (type, title, templateContent) => {
        const id = `${type}-${Date.now()}`;
        const now = new Date().toISOString();
        const base = {
          id,
          title: (typeof title === 'string' && title.trim()) ? title.trim() : `Untitled ${type.toUpperCase()}`,
          createdAt: now,
          updatedAt: now,
          starred: false,
          trashed: false,
          owner: get().userProfile,
          tags: ['Draft'],
          size: '12 KB',
        };

        if (type === 'doc') {
          const docContent = templateContent !== undefined ? templateContent : '<p></p>';
          const docWordCount = docContent.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
          const gen = get().generalSettings;
          const newDoc: DocumentItem = {
            ...base,
            type: 'doc',
            content: docContent,
            wordCount: docWordCount,
            readingTime: Math.max(0, Math.ceil(docWordCount / 200)),
            pageSize: gen?.defaultPageSize || 'A4',
            orientation: gen?.defaultOrientation || 'portrait',
            margins: 'normal',
            showPageNumbers: false,
          };
          set((state) => ({ documents: [newDoc, ...state.documents] }));
        } else if (type === 'sheet') {
          const newSheet: SpreadsheetItem = {
            ...base,
            type: 'sheet',
            activeSheetId: 's1',
            sheets: [
              {
                id: 's1',
                name: 'Sheet 1',
                rowCount: 100,
                colCount: 26,
                gridlinesVisible: true,
                headingsVisible: true,
                cells: {},
              },
            ],
          };
          set((state) => ({ sheets: [newSheet, ...state.sheets] }));
        } else if (type === 'slide') {
          const newSlide: PresentationItem = {
            ...base,
            type: 'slide',
            slides: [
              {
                id: `sp-${Date.now()}`,
                title: 'Welcome Slide',
                elements: [
                  { id: 'el-1', type: 'title', content: title || 'New Presentation', x: 10, y: 30, width: 80, height: 20, fontSize: 36, color: '#245C45' },
                  { id: 'el-2', type: 'text', content: 'Subtitle or presenter name', x: 10, y: 55, width: 80, height: 10, fontSize: 18, color: '#929B91' },
                ],
              },
            ],
          };
          set((state) => ({ slides: [newSlide, ...state.slides] }));
        } else if (type === 'pdf') {
          const newPdf: PdfItem = {
            ...base,
            type: 'pdf',
            pageCount: 1,
            fileUrl: '/sample-security.pdf',
            annotations: [],
          };
          set((state) => ({ pdfs: [newPdf, ...state.pdfs] }));
        } else if (type === 'project') {
          const newProject: ProjectItem = {
            ...base,
            type: 'project',
            progress: 0,
            tasks: [],
            documentIds: [],
          };
          set((state) => ({ projects: [newProject, ...state.projects] }));
        }

        if (type === 'doc' || type === 'sheet' || type === 'slide' || type === 'pdf') {
          recordItemTypeHint(id, type);
        }
        return id;
      },

      createFromTemplate: (templateId) => {
        const tpl = RICH_TEMPLATES.find((t) => t.id === templateId);
        if (!tpl) {
          return get().createDocument('doc');
        }

        const id = `${tpl.type}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        const now = new Date().toISOString();
        const base = {
          id,
          title: tpl.title,
          createdAt: now,
          updatedAt: now,
          starred: false,
          trashed: false,
          owner: get().userProfile,
          tags: tpl.tags?.length ? tpl.tags : [tpl.category, 'Template'],
          size: tpl.type === 'slide' ? '1.2 MB' : tpl.type === 'sheet' ? '64 KB' : '24 KB',
        };

        if (tpl.type === 'doc') {
          recordItemTypeHint(id, 'doc');
          const docContent = tpl.content || '<p></p>';
          const docWordCount = docContent.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
          const newDoc: DocumentItem = {
            ...base,
            type: 'doc',
            content: docContent,
            wordCount: docWordCount,
            readingTime: Math.max(1, Math.ceil(docWordCount / 200)),
            pageSize: tpl.docLayout?.pageSize || 'A4',
            orientation: tpl.docLayout?.orientation || 'portrait',
            margins: tpl.docLayout?.margins || 'normal',
            columns: tpl.docLayout?.columns || 1,
            pageColor: tpl.docLayout?.pageColor,
            pageBorder: tpl.docLayout?.pageBorder,
            pageBorderColor: tpl.docLayout?.pageBorderColor,
            fontFamily: tpl.docLayout?.fontFamily,
            lineSpacing: tpl.docLayout?.lineSpacing,
            showPageNumbers: tpl.docLayout?.showPageNumbers ?? false,
          };
          set((state) => ({ documents: [newDoc, ...state.documents] }));
          return id;
        }

        if (tpl.type === 'sheet') {
          recordItemTypeHint(id, 'sheet');
          const sheetPreset = tpl.buildSheetData?.();
          const newSheet: SpreadsheetItem = {
            ...base,
            type: 'sheet',
            activeSheetId: sheetPreset?.activeSheetId || 's1',
            sheets: sheetPreset?.sheets?.length
              ? sheetPreset.sheets
              : [
                  {
                    id: 's1',
                    name: 'Sheet 1',
                    rowCount: 100,
                    colCount: 26,
                    gridlinesVisible: true,
                    headingsVisible: true,
                    cells: {},
                  },
                ],
          };
          set((state) => ({ sheets: [newSheet, ...state.sheets] }));
          return id;
        }

        if (tpl.type === 'slide') {
          recordItemTypeHint(id, 'slide');
          const deckPreset = tpl.buildSlideDeck?.();
          const newSlide: PresentationItem = {
            ...base,
            type: 'slide',
            aspectRatio: deckPreset?.aspectRatio || '16:9',
            theme: deckPreset?.theme || 'docium_emerald',
            slideNumberConfig: deckPreset?.slideNumberConfig,
            slides: deckPreset?.slides?.length
              ? deckPreset.slides
              : [
                  {
                    id: `sp-${Date.now()}`,
                    title: tpl.title,
                    elements: [
                      {
                        id: 'el-1',
                        type: 'title',
                        content: tpl.title,
                        x: 10,
                        y: 34,
                        width: 80,
                        height: 18,
                        fontSize: 38,
                        bold: true,
                        color: '#1E4D3A',
                      },
                    ],
                  },
                ],
          };
          set((state) => ({ slides: [newSlide, ...state.slides] }));
          return id;
        }

        return get().createDocument(tpl.type, tpl.title, tpl.content);
      },

      updateDocument: (id, updates) => {
        set((state) => ({
          documents: state.documents.map((doc) =>
            doc.id === id ? { ...doc, ...updates, updatedAt: new Date().toISOString() } : doc
          ),
        }));
      },

      deleteDocument: (id, permanent = false) => {
        if (permanent) {
          recordDeletedWorkspaceItem(id);
        }
        const now = new Date().toISOString();
        set((state) => {
          if (permanent) {
            return {
              documents: state.documents.filter((d) => d.id !== id),
              sheets: state.sheets.filter((s) => s.id !== id),
              slides: state.slides.filter((sl) => sl.id !== id),
              pdfs: state.pdfs.filter((p) => p.id !== id),
              projects: state.projects.filter((pr) => pr.id !== id),
            };
          }
          return {
            documents: state.documents.map((d) => (d.id === id ? { ...d, trashed: true, updatedAt: now } : d)),
            sheets: state.sheets.map((s) => (s.id === id ? { ...s, trashed: true, updatedAt: now } : s)),
            slides: state.slides.map((sl) => (sl.id === id ? { ...sl, trashed: true, updatedAt: now } : sl)),
            pdfs: state.pdfs.map((p) => (p.id === id ? { ...p, trashed: true, updatedAt: now } : p)),
            projects: state.projects.map((pr) => (pr.id === id ? { ...pr, trashed: true, updatedAt: now } : pr)),
          };
        });
      },

      restoreDocument: (id) => {
        const now = new Date().toISOString();
        set((state) => ({
          documents: state.documents.map((d) => (d.id === id ? { ...d, trashed: false, updatedAt: now } : d)),
          sheets: state.sheets.map((s) => (s.id === id ? { ...s, trashed: false, updatedAt: now } : s)),
          slides: state.slides.map((sl) => (sl.id === id ? { ...sl, trashed: false, updatedAt: now } : sl)),
          pdfs: state.pdfs.map((p) => (p.id === id ? { ...p, trashed: false, updatedAt: now } : p)),
          projects: state.projects.map((pr) => (pr.id === id ? { ...pr, trashed: false, updatedAt: now } : pr)),
        }));
      },

      toggleStar: (id) => {
        set((state) => ({
          documents: state.documents.map((d) => (d.id === id ? { ...d, starred: !d.starred } : d)),
          sheets: state.sheets.map((s) => (s.id === id ? { ...s, starred: !s.starred } : s)),
          slides: state.slides.map((sl) => (sl.id === id ? { ...sl, starred: !sl.starred } : sl)),
          pdfs: state.pdfs.map((p) => (p.id === id ? { ...p, starred: !p.starred } : p)),
          projects: state.projects.map((pr) => (pr.id === id ? { ...pr, starred: !pr.starred } : pr)),
        }));
      },

      updateSpreadsheet: (sheetDocId, updates) => {
        set((state) => ({
          sheets: state.sheets.map((doc) =>
            doc.id === sheetDocId ? { ...doc, ...updates, updatedAt: new Date().toISOString() } : doc
          ),
        }));
      },

      updateSheetCell: (sheetDocId, sheetId, cellCoord, cellData) => {
        set((state) => ({
          sheets: state.sheets.map((doc) => {
            if (doc.id !== sheetDocId) return doc;
            return {
              ...doc,
              updatedAt: new Date().toISOString(),
              sheets: doc.sheets.map((sheet) => {
                if (sheet.id !== sheetId) return sheet;
                const existing = sheet.cells[cellCoord] || { value: '' };
                return {
                  ...sheet,
                  cells: {
                    ...sheet.cells,
                    [cellCoord]: { ...existing, ...cellData },
                  },
                };
              }),
            };
          }),
        }));
      },

      updateSheetCells: (sheetDocId, sheetId, updates) => {
        set((state) => ({
          sheets: state.sheets.map((doc) => {
            if (doc.id !== sheetDocId) return doc;
            return {
              ...doc,
              updatedAt: new Date().toISOString(),
              sheets: doc.sheets.map((sheet) => {
                if (sheet.id !== sheetId) return sheet;
                const nextCells = { ...sheet.cells };
                for (const [coord, patch] of Object.entries(updates)) {
                  if (patch === null) {
                    delete nextCells[coord];
                  } else {
                    const existing = nextCells[coord] || { value: '' };
                    nextCells[coord] = { ...existing, ...patch };
                  }
                }
                return { ...sheet, cells: nextCells };
              }),
            };
          }),
        }));
      },

      updateSheetData: (sheetDocId, sheetId, updates) => {
        set((state) => ({
          sheets: state.sheets.map((doc) => {
            if (doc.id !== sheetDocId) return doc;
            return {
              ...doc,
              updatedAt: new Date().toISOString(),
              sheets: doc.sheets.map((sheet) =>
                sheet.id === sheetId ? { ...sheet, ...updates } : sheet
              ),
            };
          }),
        }));
      },

      addSheetTab: (sheetDocId, name) => {
        const newTabId = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        set((state) => ({
          sheets: state.sheets.map((doc) => {
            if (doc.id !== sheetDocId) return doc;
            return {
              ...doc,
              updatedAt: new Date().toISOString(),
              sheets: [
                ...doc.sheets,
                { id: newTabId, name, rowCount: 100, colCount: 26, gridlinesVisible: true, headingsVisible: true, cells: {} },
              ],
              activeSheetId: newTabId,
            };
          }),
        }));
        return newTabId;
      },

      renameSheetTab: (sheetDocId, sheetId, name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        set((state) => ({
          sheets: state.sheets.map((doc) => {
            if (doc.id !== sheetDocId) return doc;
            return {
              ...doc,
              updatedAt: new Date().toISOString(),
              sheets: doc.sheets.map((s) => (s.id === sheetId ? { ...s, name: trimmed } : s)),
            };
          }),
        }));
      },

      deleteSheetTab: (sheetDocId, sheetId) => {
        set((state) => ({
          sheets: state.sheets.map((doc) => {
            if (doc.id !== sheetDocId) return doc;
            if (doc.sheets.length <= 1) return doc;
            const filtered = doc.sheets.filter((s) => s.id !== sheetId);
            const nextActive = doc.activeSheetId === sheetId ? filtered[0]?.id || '' : doc.activeSheetId;
            return {
              ...doc,
              updatedAt: new Date().toISOString(),
              sheets: filtered,
              activeSheetId: nextActive,
            };
          }),
        }));
      },

      duplicateSheetTab: (sheetDocId, sheetId) => {
        set((state) => ({
          sheets: state.sheets.map((doc) => {
            if (doc.id !== sheetDocId) return doc;
            const idx = doc.sheets.findIndex((s) => s.id === sheetId);
            if (idx === -1) return doc;
            const src = doc.sheets[idx];
            const copyId = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
            const copy = {
              ...JSON.parse(JSON.stringify(src)),
              id: copyId,
              name: `${src.name} (Copy)`,
            };
            const nextSheets = [...doc.sheets];
            nextSheets.splice(idx + 1, 0, copy);
            return {
              ...doc,
              updatedAt: new Date().toISOString(),
              sheets: nextSheets,
              activeSheetId: copyId,
            };
          }),
        }));
      },

      reorderSheetTab: (sheetDocId, fromIdx, toIdx) => {
        set((state) => ({
          sheets: state.sheets.map((doc) => {
            if (doc.id !== sheetDocId) return doc;
            if (fromIdx < 0 || toIdx < 0 || fromIdx >= doc.sheets.length || toIdx >= doc.sheets.length) return doc;
            const nextSheets = [...doc.sheets];
            const [moved] = nextSheets.splice(fromIdx, 1);
            nextSheets.splice(toIdx, 0, moved);
            return { ...doc, updatedAt: new Date().toISOString(), sheets: nextSheets };
          }),
        }));
      },

      setSheetTabColor: (sheetDocId, sheetId, color) => {
        set((state) => ({
          sheets: state.sheets.map((doc) => {
            if (doc.id !== sheetDocId) return doc;
            return {
              ...doc,
              updatedAt: new Date().toISOString(),
              sheets: doc.sheets.map((s) => (s.id === sheetId ? { ...s, tabColor: color } : s)),
            };
          }),
        }));
      },

      replaceWorkbookSheets: (sheetDocId, sheets, activeSheetId) => {
        set((state) => ({
          sheets: state.sheets.map((doc) => {
            if (doc.id !== sheetDocId) return doc;
            return {
              ...doc,
              updatedAt: new Date().toISOString(),
              sheets,
              activeSheetId: activeSheetId || sheets[0]?.id || doc.activeSheetId,
            };
          }),
        }));
      },

      updateSlide: (slideDocId, updates) => {
        set((state) => ({
          slides: state.slides.map((doc) =>
            doc.id === slideDocId ? { ...doc, ...updates, updatedAt: new Date().toISOString() } : doc
          ),
        }));
      },

      updateSlideElement: (slideDocId, slideIndex, elementId, updates) => {
        set((state) => ({
          slides: state.slides.map((doc) => {
            if (doc.id !== slideDocId) return doc;
            const targetSlide = doc.slides[slideIndex];
            if (!targetSlide) return doc;
            const newSlides = [...doc.slides];
            newSlides[slideIndex] = {
              ...targetSlide,
              elements: targetSlide.elements.map((el) => (el.id === elementId ? { ...el, ...updates } : el)),
            };
            return { ...doc, slides: newSlides, updatedAt: new Date().toISOString() };
          }),
        }));
      },

      addSlidePage: (slideDocId, customPage) => {
        set((state) => ({
          slides: state.slides.map((doc) => {
            if (doc.id !== slideDocId) return doc;
            const newPage = customPage || {
              id: `slide-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              title: `Slide ${doc.slides.length + 1}`,
              layout: 'title_content',
              theme: doc.theme || 'docium_emerald',
              elements: [
                {
                  id: `el-${Date.now()}-t`,
                  type: 'title' as const,
                  content: `Slide ${doc.slides.length + 1} Title`,
                  x: 7,
                  y: 8,
                  width: 86,
                  height: 15,
                  fontSize: 32,
                  bold: true,
                  color: '#245C45',
                },
                {
                  id: `el-${Date.now()}-b`,
                  type: 'text' as const,
                  content: '• Add key takeaway or talking point\n• Click Insert to add shapes, tables, charts, or media',
                  x: 7,
                  y: 28,
                  width: 86,
                  height: 55,
                  fontSize: 18,
                  color: '#171C19',
                  listType: 'bullet' as const,
                },
              ],
            };
            return { ...doc, slides: [...doc.slides, newPage], updatedAt: new Date().toISOString() };
          }),
        }));
      },

      replacePresentationSlides: (slideDocId, nextSlides) => {
        set((state) => ({
          slides: state.slides.map((doc) =>
            doc.id === slideDocId
              ? { ...doc, slides: nextSlides, updatedAt: new Date().toISOString() }
              : doc
          ),
        }));
      },

      addPdfAnnotation: (pdfDocId, annotation) => {
        const newAnnotation: PdfAnnotation = {
          ...annotation,
          id: `ann-${Date.now()}`,
          createdAt: new Date().toISOString(),
        };
        set((state) => ({
          pdfs: state.pdfs.map((pdf) =>
            pdf.id === pdfDocId
              ? { ...pdf, annotations: [...pdf.annotations, newAnnotation], updatedAt: new Date().toISOString() }
              : pdf
          ),
        }));
      },

      removePdfAnnotation: (pdfDocId, annotationId) => {
        set((state) => ({
          pdfs: state.pdfs.map((pdf) =>
            pdf.id === pdfDocId
              ? {
                  ...pdf,
                  annotations: pdf.annotations.filter((a) => a.id !== annotationId),
                  updatedAt: new Date().toISOString(),
                }
              : pdf
          ),
        }));
      },

      addSource: (source) => {
        const incoming: ResearchSource = {
          ...source,
          id: (source as any).id || `src-${Date.now()}`,
          addedAt: (source as any).addedAt || new Date().toISOString(),
        };
        set((state) => {
          const existing = state.sources || [];
          const matchIdx = existing.findIndex(
            (s) =>
              s.id === incoming.id ||
              (incoming.contentHash &&
                s.contentHash &&
                s.contentHash === incoming.contentHash &&
                (!incoming.workspaceId || !s.workspaceId || s.workspaceId === incoming.workspaceId))
          );
          if (matchIdx >= 0) {
            const next = [...existing];
            next[matchIdx] = { ...next[matchIdx], ...incoming };
            return { sources: next };
          }
          return { sources: [incoming, ...existing] };
        });
      },

      deleteSource: (id) => {
        set((state) => ({ sources: state.sources.filter((s) => s.id !== id) }));
      },

      addAiMessage: (message) => {
        const newMsg: AiChatMessage = {
          ...message,
          id: `msg-${Date.now()}`,
          timestamp: new Date().toISOString(),
        };
        set((state) => ({ aiMessages: [...state.aiMessages, newMsg] }));
      },

      clearAiMessages: () => {
        set({
          aiMessages: [
            {
              id: `msg-${Date.now()}`,
              role: 'assistant',
              content: 'Chat history cleared. How can I assist with your workspace today?',
              timestamp: new Date().toISOString(),
            },
          ],
        });
      },

      // Per-Item Independent Project & AI Conversation
      getItemMessages: (itemId) => {
        return get().itemConversations?.[itemId] || [];
      },

      addItemMessage: (itemId, message) => {
        const newMsg: AiChatMessage = {
          ...message,
          id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          timestamp: new Date().toISOString(),
        };
        set((state) => ({
          itemConversations: {
            ...state.itemConversations,
            [itemId]: [...(state.itemConversations?.[itemId] || []), newMsg],
          },
        }));
      },

      clearItemMessages: (itemId) => {
        set((state) => ({
          itemConversations: {
            ...state.itemConversations,
            [itemId]: [],
          },
        }));
      },

      getItemSources: (itemId) => {
        return get().itemSources?.[itemId] || [];
      },

      addItemSource: (itemId, source) => {
        const incoming: ResearchSource = {
          ...source,
          id: (source as any).id || `src-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          addedAt: (source as any).addedAt || new Date().toISOString(),
        };
        set((state) => {
          const prev = state.itemSources?.[itemId] || [];
          const idx = prev.findIndex(
            (s) =>
              s.id === incoming.id ||
              (incoming.contentHash && s.contentHash && s.contentHash === incoming.contentHash) ||
              (s.title.toLowerCase() === incoming.title.toLowerCase() &&
                ((s.fileSize && incoming.fileSize && s.fileSize === incoming.fileSize) ||
                  s.tags?.includes('Upload')))
          );
          const updated =
            idx >= 0
              ? prev.map((s, i) => (i === idx ? { ...s, ...incoming } : s))
              : [...prev, incoming];
          return {
            itemSources: {
              ...state.itemSources,
              [itemId]: updated,
            },
          };
        });
      },

      removeItemSource: (itemId, sourceId) => {
        set((state) => ({
          itemSources: {
            ...state.itemSources,
            [itemId]: (state.itemSources?.[itemId] || []).filter((s) => s.id !== sourceId),
          },
          documentSources: {
            ...state.documentSources,
            [itemId]: (state.documentSources?.[itemId] || []).filter((s) => s.id !== sourceId),
          },
        }));
      },

      // Actions - Unified Conversations & Document Intelligence
      ensureDocumentConversation: (documentId: string) => {
        if (!documentId) return;
        const state = get();
        if (documentId === 'general') {
          if (state.generalConversations && state.generalConversations.length > 0) {
            return;
          }
          const providerId = state.defaultProvider;
          const visionModels = getChatVisionModels(providerId, state.providers[providerId]);
          const configuredModel = state.providers[providerId]?.selectedModel;
          const modelId =
            configuredModel && visionModels.some((m) => m.id === configuredModel)
              ? configuredModel
              : visionModels[0]?.id || configuredModel || state.activeModel;

          const initialGeneral: WorkspaceConversation = {
            id: `conv-general-1`,
            title: 'General Chat',
            category: 'general',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            selectedProvider: providerId,
            selectedModel: modelId,
            modelConfig: { providerId, modelId },
            messages: [],
            sources: [],
            selectedTools: {
              internetSearch: Boolean(
                state.providers?.brave?.apiKey ||
                  state.providers?.tavily?.apiKey ||
                  state.providers?.serper?.apiKey ||
                  state.providers?.searxng?.baseUrl
              ),
              imageSearch: false,
              imageGeneration: false,
              diagramsAndGraphs: true,
              documentOperations: false,
            },
          };

          set((s) => ({
            generalConversations: [initialGeneral],
            lastSelectedChatId: {
              ...s.lastSelectedChatId,
              general: initialGeneral.id,
            },
          }));
          return;
        }

        const existing = state.documentConversations?.[documentId];
        if (existing && existing.length > 0) {
          return; // Idempotent: already initialized, do not overwrite or duplicate
        }

        const providerId = state.defaultProvider;
        const visionModels = getChatVisionModels(providerId, state.providers[providerId]);
        const configuredModel = state.providers[providerId]?.selectedModel;
        const modelId = (configuredModel && visionModels.some((m) => m.id === configuredModel))
          ? configuredModel
          : (visionModels[0]?.id || configuredModel || state.activeModel);

        const initialConv: WorkspaceConversation = {
          id: `conv-${documentId}-1`,
          title: 'Workspace Conversation',
          category: 'document',
          documentId,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          selectedProvider: providerId,
          selectedModel: modelId,
          modelConfig: { providerId, modelId },
          messages: state.itemConversations?.[documentId]?.length
            ? state.itemConversations[documentId]
            : [],
          sources: [],
          selectedTools: {
            internetSearch: Boolean(
              state.providers?.brave?.apiKey ||
              state.providers?.tavily?.apiKey ||
              state.providers?.serper?.apiKey ||
              state.providers?.searxng?.baseUrl
            ),
            imageSearch: false,
            imageGeneration: false,
            diagramsAndGraphs: true,
            documentOperations: true,
          },
        };

        set((s) => ({
          documentConversations: {
            ...s.documentConversations,
            [documentId]: [initialConv],
          },
          lastSelectedChatId: {
            ...s.lastSelectedChatId,
            [documentId]: initialConv.id,
          },
        }));
      },

      getConversationsForDocument: (documentId: string) => {
        const state = get();
        if (documentId === 'general') {
          return state.generalConversations || [];
        }
        return state.documentConversations?.[documentId] || [];
      },

      getActiveConversation: (documentId: string) => {
        const state = get();
        if (documentId === 'general') {
          const convs = state.generalConversations || [];
          const lastId = state.lastSelectedChatId?.general;
          if (lastId) {
            const found = convs.find((c) => c.id === lastId);
            if (found) return found;
          }
          if (convs.length > 0) return convs[0];
          return {
            id: 'conv-general-default',
            title: 'General Chat',
            category: 'general',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            messages: [],
            sources: [],
            selectedTools: {
              internetSearch: Boolean(
                state.providers?.brave?.apiKey ||
                  state.providers?.tavily?.apiKey ||
                  state.providers?.serper?.apiKey ||
                  state.providers?.searxng?.baseUrl
              ),
              imageSearch: false,
              imageGeneration: false,
              diagramsAndGraphs: true,
              documentOperations: false,
            },
          };
        }
        const convs = state.documentConversations?.[documentId] || [];
        const lastId = state.lastSelectedChatId?.[documentId];
        if (lastId) {
          const found = convs.find((c) => c.id === lastId);
          if (found) return found;
        }
        if (convs.length > 0) return convs[0];

        // Pure fallback object without mutating store state during render
        return {
          id: `conv-${documentId}-default`,
          title: 'Workspace Conversation',
          category: 'document',
          documentId,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          messages: state.itemConversations?.[documentId] || [],
          sources: [],
          selectedTools: {
            internetSearch: Boolean(
              state.providers?.brave?.apiKey ||
              state.providers?.tavily?.apiKey ||
              state.providers?.serper?.apiKey ||
              state.providers?.searxng?.baseUrl
            ),
            imageSearch: false,
            imageGeneration: false,
            diagramsAndGraphs: true,
            documentOperations: true,
          },
        };
      },

      setActiveConversation: (documentId: string, conversationId: string) => {
        set((state) => ({
          lastSelectedChatId: {
            ...state.lastSelectedChatId,
            [documentId]: conversationId,
          },
        }));
      },

      createNewDocumentConversation: (documentId: string, initialTitle?: string) => {
        if (documentId === 'general') {
          return get().createNewGeneralConversation(initialTitle);
        }
        const state = get();
        const existing = state.documentConversations?.[documentId] || [];
        const docSources = state.getDocumentSources(documentId);
        const lastConv = state.getActiveConversation(documentId);

        const currentProviderId = state.defaultProvider;
        const visionModels = getChatVisionModels(currentProviderId, state.providers[currentProviderId]);
        const configuredModel = state.providers[currentProviderId]?.selectedModel;
        const currentModelId = (configuredModel && visionModels.some((m) => m.id === configuredModel))
          ? configuredModel
          : (visionModels[0]?.id || configuredModel || state.activeModel);

        const newId = `conv-${documentId}-${Date.now()}`;
        const newConv: WorkspaceConversation = {
          id: newId,
          title: initialTitle || `Chat ${existing.length + 1}`,
          category: 'document',
          documentId,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          messages: [],
          sources: docSources,
          selectedProvider: currentProviderId,
          selectedModel: currentModelId,
          modelConfig: {
            providerId: currentProviderId,
            modelId: currentModelId,
          },
          selectedTools: lastConv ? { ...lastConv.selectedTools } : {
            internetSearch: Boolean(
              state.providers?.brave?.apiKey ||
              state.providers?.tavily?.apiKey ||
              state.providers?.serper?.apiKey ||
              state.providers?.searxng?.baseUrl
            ),
            imageSearch: false,
            imageGeneration: false,
            diagramsAndGraphs: true,
            documentOperations: true,
          },
        };

        set((s) => ({
          documentConversations: {
            ...s.documentConversations,
            [documentId]: [...(s.documentConversations?.[documentId] || []), newConv],
          },
          lastSelectedChatId: {
            ...s.lastSelectedChatId,
            [documentId]: newId,
          },
        }));

        return newConv;
      },

      createNewGeneralConversation: (initialTitle?: string) => {
        const state = get();
        const existing = state.generalConversations || [];
        const currentProviderId = state.defaultProvider;
        const visionModels = getChatVisionModels(currentProviderId, state.providers[currentProviderId]);
        const configuredModel = state.providers[currentProviderId]?.selectedModel;
        const currentModelId = (configuredModel && visionModels.some((m) => m.id === configuredModel))
          ? configuredModel
          : (visionModels[0]?.id || configuredModel || state.activeModel);
        const newId = `conv-gen-${Date.now()}`;
        const newConv: WorkspaceConversation = {
          id: newId,
          title: initialTitle || `Chat ${existing.length + 1}`,
          category: 'general',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          selectedProvider: currentProviderId,
          selectedModel: currentModelId,
          modelConfig: {
            providerId: currentProviderId,
            modelId: currentModelId,
          },
          messages: [],
          sources: [],
          selectedTools: {
            internetSearch: Boolean(
              state.providers?.brave?.apiKey ||
                state.providers?.tavily?.apiKey ||
                state.providers?.serper?.apiKey ||
                state.providers?.searxng?.baseUrl
            ),
            imageSearch: false,
            imageGeneration: false,
            diagramsAndGraphs: true,
            documentOperations: false,
          },
        };

        set((s) => ({
          generalConversations: [newConv, ...s.generalConversations],
          lastSelectedChatId: {
            ...s.lastSelectedChatId,
            general: newId,
          },
        }));

        return newConv;
      },

      addMessageToConversation: (documentId, conversationId, message) => {
        const newMsg: AiChatMessage = {
          ...message,
          id: message.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          timestamp: message.timestamp && message.timestamp !== 'Just now' ? message.timestamp : new Date().toISOString(),
        };

        set((state) => {
          if (documentId === 'general') {
            return {
              generalConversations: state.generalConversations.map((c) =>
                c.id === conversationId
                  ? { ...c, messages: [...c.messages, newMsg], updatedAt: new Date().toISOString() }
                  : c
              ),
              aiMessages: [...state.aiMessages, newMsg],
            };
          }

          const existingConvs = state.documentConversations?.[documentId] || [];
          const updatedConvs = existingConvs.map((conv) => {
            if (conv.id === conversationId) {
              return {
                ...conv,
                messages: [...conv.messages, newMsg],
                updatedAt: new Date().toISOString(),
              };
            }
            return conv;
          });

          return {
            documentConversations: {
              ...state.documentConversations,
              [documentId]: updatedConvs,
            },
            itemConversations: {
              ...state.itemConversations,
              [documentId]: [...(state.itemConversations?.[documentId] || []), newMsg],
            },
          };
        });
      },

      updateMessageInConversation: (documentId, conversationId, messageId, updates) => {
        set((state) => {
          if (documentId === 'general') {
            return {
              generalConversations: state.generalConversations.map((c) =>
                c.id === conversationId
                  ? {
                      ...c,
                      messages: c.messages.map((m) => (m.id === messageId ? { ...m, ...updates } : m)),
                      updatedAt: new Date().toISOString(),
                    }
                  : c
              ),
            };
          }

          const existingConvs = state.documentConversations?.[documentId] || [];
          const updatedConvs = existingConvs.map((conv) => {
            if (conv.id === conversationId) {
              return {
                ...conv,
                messages: conv.messages.map((m) => (m.id === messageId ? { ...m, ...updates } : m)),
                updatedAt: new Date().toISOString(),
              };
            }
            return conv;
          });

          return {
            documentConversations: {
              ...state.documentConversations,
              [documentId]: updatedConvs,
            },
          };
        });
      },

      replaceAndTruncateFromMessage: (documentId, conversationId, messageId, newContent) => {
        let updatedMessage: AiChatMessage | null = null;
        const nowIso = new Date().toISOString();
        set((state) => {
          const transformMessages = (msgs: AiChatMessage[]) => {
            const idx = msgs.findIndex((m) => m.id === messageId);
            if (idx === -1) return msgs;
            const target = msgs[idx];
            updatedMessage = {
              ...target,
              content: newContent,
              timestamp: nowIso,
            };
            return [...msgs.slice(0, idx), updatedMessage];
          };

          if (documentId === 'general') {
            return {
              generalConversations: state.generalConversations.map((c) =>
                c.id === conversationId
                  ? { ...c, messages: transformMessages(c.messages), updatedAt: nowIso }
                  : c
              ),
            };
          }

          const existingConvs = state.documentConversations?.[documentId] || [];
          const updatedConvs = existingConvs.map((conv) =>
            conv.id === conversationId
              ? { ...conv, messages: transformMessages(conv.messages), updatedAt: nowIso }
              : conv
          );

          return {
            documentConversations: {
              ...state.documentConversations,
              [documentId]: updatedConvs,
            },
            itemConversations: state.itemConversations?.[documentId]
              ? {
                  ...state.itemConversations,
                  [documentId]: transformMessages(state.itemConversations[documentId]),
                }
              : state.itemConversations,
          };
        });
        return updatedMessage;
      },

      truncateConversationFromMessage: (documentId, conversationId, messageId) => {
        const nowIso = new Date().toISOString();
        set((state) => {
          const sliceBefore = (msgs: AiChatMessage[]) => {
            const idx = msgs.findIndex((m) => m.id === messageId);
            return idx === -1 ? msgs : msgs.slice(0, idx);
          };

          if (documentId === 'general') {
            return {
              generalConversations: state.generalConversations.map((c) =>
                c.id === conversationId
                  ? { ...c, messages: sliceBefore(c.messages), updatedAt: nowIso }
                  : c
              ),
            };
          }

          const existingConvs = state.documentConversations?.[documentId] || [];
          const updatedConvs = existingConvs.map((conv) =>
            conv.id === conversationId
              ? { ...conv, messages: sliceBefore(conv.messages), updatedAt: nowIso }
              : conv
          );

          return {
            documentConversations: {
              ...state.documentConversations,
              [documentId]: updatedConvs,
            },
            itemConversations: state.itemConversations?.[documentId]
              ? {
                  ...state.itemConversations,
                  [documentId]: sliceBefore(state.itemConversations[documentId]),
                }
              : state.itemConversations,
          };
        });
      },

      removeMessageFromConversation: (documentId, conversationId, messageId) => {
        const nowIso = new Date().toISOString();
        set((state) => {
          const filterOut = (msgs: AiChatMessage[]) => msgs.filter((m) => m.id !== messageId);

          if (documentId === 'general') {
            return {
              generalConversations: state.generalConversations.map((c) =>
                c.id === conversationId
                  ? { ...c, messages: filterOut(c.messages), updatedAt: nowIso }
                  : c
              ),
              aiMessages: filterOut(state.aiMessages),
            };
          }

          const existingConvs = state.documentConversations?.[documentId] || [];
          const updatedConvs = existingConvs.map((conv) =>
            conv.id === conversationId
              ? { ...conv, messages: filterOut(conv.messages), updatedAt: nowIso }
              : conv
          );

          return {
            documentConversations: {
              ...state.documentConversations,
              [documentId]: updatedConvs,
            },
            itemConversations: state.itemConversations?.[documentId]
              ? {
                  ...state.itemConversations,
                  [documentId]: filterOut(state.itemConversations[documentId]),
                }
              : state.itemConversations,
          };
        });
      },

      setConversationRunStatus: (documentId, conversationId, runStatus) => {
        set((state) => {
          if (documentId === 'general') {
            return {
              generalConversations: state.generalConversations.map((c) =>
                c.id === conversationId ? { ...c, runStatus, updatedAt: new Date().toISOString() } : c
              ),
            };
          }

          const existingConvs = state.documentConversations?.[documentId] || [];
          const updatedConvs = existingConvs.map((conv) => {
            if (conv.id === conversationId) {
              return {
                ...conv,
                runStatus,
                updatedAt: new Date().toISOString(),
              };
            }
            return conv;
          });

          return {
            documentConversations: {
              ...state.documentConversations,
              [documentId]: updatedConvs,
            },
          };
        });
      },

      clearConversationMessages: (documentId, conversationId) => {
        set((state) => {
          if (documentId === 'general') {
            return {
              generalConversations: state.generalConversations.map((c) =>
                c.id === conversationId ? { ...c, messages: [] } : c
              ),
            };
          }
          const existingConvs = state.documentConversations?.[documentId] || [];
          return {
            documentConversations: {
              ...state.documentConversations,
              [documentId]: existingConvs.map((c) =>
                c.id === conversationId ? { ...c, messages: [] } : c
              ),
            },
          };
        });
      },

      setConversationModel: (documentId, conversationId, providerId, modelId) => {
        set((state) => {
          if (documentId === 'general') {
            return {
              generalConversations: state.generalConversations.map((c) =>
                c.id === conversationId
                  ? {
                      ...c,
                      selectedProvider: providerId,
                      selectedModel: modelId,
                      modelConfig: { providerId, modelId },
                      updatedAt: new Date().toISOString(),
                    }
                  : c
              ),
            };
          }

          const existingConvs = state.documentConversations?.[documentId] || [];
          const updatedConvs = existingConvs.map((conv) => {
            if (conv.id === conversationId) {
              return {
                ...conv,
                selectedProvider: providerId,
                selectedModel: modelId,
                modelConfig: { providerId, modelId },
                updatedAt: new Date().toISOString(),
              };
            }
            return conv;
          });

          return {
            documentConversations: {
              ...state.documentConversations,
              [documentId]: updatedConvs,
            },
          };
        });
      },

      renameConversation: (documentId, conversationId, title) => {
        const trimmed = title.trim();
        if (!trimmed) return;
        set((state) => {
          if (documentId === 'general') {
            return {
              generalConversations: (state.generalConversations || []).map((c) =>
                c.id === conversationId ? { ...c, title: trimmed } : c
              ),
            };
          }
          const convs = state.documentConversations?.[documentId] || [];
          return {
            documentConversations: {
              ...state.documentConversations,
              [documentId]: convs.map((c) => (c.id === conversationId ? { ...c, title: trimmed } : c)),
            },
          };
        });
      },

      deleteConversation: (documentId, conversationId) => {
        set((state) => {
          if (documentId === 'general') {
            const updated = (state.generalConversations || []).filter((c) => c.id !== conversationId);
            const curActive = state.lastSelectedChatId?.general;
            const nextActive =
              curActive && curActive !== conversationId ? curActive : updated[0]?.id || '';
            return {
              generalConversations: updated,
              lastSelectedChatId: {
                ...state.lastSelectedChatId,
                general: nextActive,
              },
            };
          }
          const convs = state.documentConversations?.[documentId] || [];
          const updated = convs.filter((c) => c.id !== conversationId);
          const curActive = state.lastSelectedChatId?.[documentId];
          const nextActive =
            curActive && curActive !== conversationId ? curActive : updated[0]?.id || '';
          return {
            documentConversations: {
              ...state.documentConversations,
              [documentId]: updated,
            },
            lastSelectedChatId: {
              ...state.lastSelectedChatId,
              [documentId]: nextActive,
            },
          };
        });
      },

      setConversationScratchpad: (documentId, conversationId, scratchpad) => {
        set((state) => {
          if (documentId === 'general') {
            return {
              generalConversations: (state.generalConversations || []).map((c) =>
                c.id === conversationId ? { ...c, scratchpad } : c
              ),
            };
          }
          const convs = state.documentConversations?.[documentId] || [];
          return {
            documentConversations: {
              ...state.documentConversations,
              [documentId]: convs.map((c) => (c.id === conversationId ? { ...c, scratchpad } : c)),
            },
          };
        });
      },

      setConversationToolFlag: (documentId, conversationId, toolKey, val) => {
        set((state) => {
          const patchConv = (c: WorkspaceConversation) =>
            c.id === conversationId
              ? {
                  ...c,
                  selectedTools: {
                    ...c.selectedTools,
                    [toolKey]: val,
                    ...(toolKey === 'internetSearch' ? { imageSearch: val } : {}),
                  },
                }
              : c;

          if (documentId === 'general') {
            return {
              generalConversations: (state.generalConversations || []).map(patchConv),
            };
          }
          const list = state.documentConversations?.[documentId];
          if (!Array.isArray(list)) return state;
          return {
            documentConversations: {
              ...state.documentConversations,
              [documentId]: list.map(patchConv),
            },
          };
        });
      },

      // Actions - Document Sources Management
      getDocumentSources: (documentId) => {
        const state = get();
        return state.documentSources?.[documentId] || state.itemSources?.[documentId] || [];
      },

      addDocumentSource: (documentId, source) => {
        const incoming: ResearchSource = {
          ...source,
          id: (source as any).id || `src-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          addedAt: (source as any).addedAt || new Date().toISOString(),
          isIncludedInContext: source.isIncludedInContext !== false,
          scope: 'document',
        };

        const upsertSourceList = (list: ResearchSource[]) => {
          const idx = list.findIndex(
            (s) =>
              s.id === incoming.id ||
              (incoming.contentHash && s.contentHash && s.contentHash === incoming.contentHash) ||
              (s.title.toLowerCase() === incoming.title.toLowerCase() &&
                ((s.fileSize && incoming.fileSize && s.fileSize === incoming.fileSize) ||
                  s.tags?.includes('Upload') ||
                  (!s.extractedText && Boolean(incoming.extractedText))))
          );
          if (idx >= 0) {
            return list.map((s, i) => (i === idx ? { ...s, ...incoming } : s));
          }
          return [...list, incoming];
        };

        set((state) => ({
          documentSources: {
            ...state.documentSources,
            [documentId]: upsertSourceList(state.documentSources?.[documentId] || []),
          },
          itemSources: {
            ...state.itemSources,
            [documentId]: upsertSourceList(state.itemSources?.[documentId] || []),
          },
        }));
      },

      updateDocumentSource: (documentId, sourceId, updates) => {
        set((state) => ({
          documentSources: {
            ...state.documentSources,
            [documentId]: (state.documentSources?.[documentId] || []).map((s) =>
              s.id === sourceId ? { ...s, ...updates, updatedAt: new Date().toISOString() } : s
            ),
          },
          itemSources: {
            ...state.itemSources,
            [documentId]: (state.itemSources?.[documentId] || []).map((s) =>
              s.id === sourceId ? { ...s, ...updates, updatedAt: new Date().toISOString() } : s
            ),
          },
        }));
      },

      removeDocumentSource: (documentId, sourceId) => {
        set((state) => ({
          documentSources: {
            ...state.documentSources,
            [documentId]: (state.documentSources?.[documentId] || []).filter((s) => s.id !== sourceId),
          },
          itemSources: {
            ...state.itemSources,
            [documentId]: (state.itemSources?.[documentId] || []).filter((s) => s.id !== sourceId),
          },
        }));
      },

      toggleSourceInContext: (documentId, sourceId, inContext) => {
        get().updateDocumentSource(documentId, sourceId, { isIncludedInContext: inContext });
      },

      // Actions - AI Panel State
      updateAiPanelState: (workspaceId, updates) => {
        set((state) => {
          const current = state.aiPanelState?.[workspaceId] || state.aiPanelState?.['default'] || {
            mode: 'docked',
            preferredWidth: 380,
            isOpen: true,
          };
          return {
            aiPanelState: {
              ...state.aiPanelState,
              [workspaceId]: { ...current, ...updates },
            },
          };
        });
      },

      getAiPanelState: (workspaceId) => {
        const state = get();
        return (
          state.aiPanelState?.[workspaceId] ||
          state.aiPanelState?.['default'] || {
            mode: 'docked',
            preferredWidth: 380,
            isOpen: true,
          }
        );
      },

      // Actions - Specialized AI & Embeddings
      updateEmbeddingConfig: (updates) => {
        set((state) => ({
          embeddingConfig: { ...state.embeddingConfig, ...updates },
        }));
      },

      updateSpecializedModels: (updates) => {
        set((state) => ({
          specializedModels: { ...state.specializedModels, ...updates },
        }));
      },

      updateCloudflareConfig: (updates) => {
        set((state) => ({
          cloudflareConfig: { ...state.cloudflareConfig, ...updates },
        }));
      },

      setOllamaInstalledModels: (models) => {
        set({ ollamaInstalledModels: models });
      },

      getItemById: (id) => {
        const { documents, sheets, slides, pdfs } = get();
        return (
          documents.find((d) => d.id === id) ||
          sheets.find((s) => s.id === id) ||
          slides.find((s) => s.id === id) ||
          pdfs.find((p) => p.id === id)
        );
      },

      createFromPrompt: (prompt, format = 'auto', attachments = [], urls = [], initialContent?: string) => {
        let determinedType: 'doc' | 'sheet' | 'slide' = 'doc';
        const trimmedPrompt = (prompt || '').trim();
        const lower = trimmedPrompt.toLowerCase();

        if (format && format !== 'auto') {
          determinedType = format;
        } else if (trimmedPrompt) {
          // Automatic detection based on intent and keywords
          const isSheet = /\b(sheet|spreadsheet|table|financial|budget|revenue|p&l|calculation|mrr|arr|accounting|metrics|balance|forecast|numbers|costs|salaries|projection)\b/.test(lower);
          const isSlide = /\b(slide|presentation|pitch deck|deck|keynote|slideshow|pitch|slides)\b/.test(lower);
          if (isSheet) {
            determinedType = 'sheet';
          } else if (isSlide) {
            determinedType = 'slide';
          } else {
            determinedType = 'doc';
          }
        }

        const id = `${determinedType}-${Date.now()}`;
        const now = new Date().toISOString();
        const defaultTitle =
          determinedType === 'doc'
            ? 'Untitled Document'
            : determinedType === 'sheet'
            ? 'Untitled Spreadsheet'
            : 'Untitled Presentation';
        // Never leak the raw creation prompt into the workspace title, document body, or slide canvas.
        // The prompt is handed off directly to the AI chat composer instead.
        const cleanTitle = defaultTitle;

        const inferTypeFromName = (name: string, mime?: string): ResearchSource['type'] => {
          const low = name.toLowerCase();
          if (low.endsWith('.pdf') || mime === 'application/pdf') return 'pdf';
          if (/\.(docx?|odt|rtf)$/i.test(low)) return 'docx';
          if (/\.(xlsx?|xlsm|ods|csv|tsv)$/i.test(low)) return 'xlsx';
          if (/\.(pptx?|pptm|ppsx|odp)$/i.test(low)) return 'pptx';
          if (/\.(md|markdown)$/i.test(low)) return 'md';
          if (mime?.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg|bmp)$/i.test(low)) return 'image';
          return 'txt';
        };

        const attachedSources: ResearchSource[] = [
          ...attachments.map((a, i) => ({
            id: `src-${Date.now()}-${i}`,
            title: a.name,
            type: inferTypeFromName(a.name, a.type),
            fileSize: a.size,
            snippet: `Uploaded file (${a.size}) indexed as context.`,
            addedAt: now,
            status: 'indexed' as const,
            tags: ['Upload'],
          })),
          ...urls.map((u, i) => ({
            id: `url-${Date.now()}-${i}`,
            title: u.replace(/^https?:\/\//, ''),
            type: 'url' as const,
            sourceUrl: u,
            snippet: `Web resource extracted for reference.`,
            addedAt: now,
            status: 'indexed' as const,
            tags: ['Web'],
          })),
        ];

        const base = {
          id,
          title: cleanTitle,
          createdAt: now,
          updatedAt: now,
          starred: false,
          trashed: false,
          owner: get().userProfile,
          tags: trimmedPrompt ? ['AI Generated'] : [determinedType === 'doc' ? 'Document' : determinedType === 'sheet' ? 'Spreadsheet' : 'Presentation'],
          size: '12 KB',
          initialPrompt: trimmedPrompt || undefined,
          attachedSources,
        };

        if (determinedType === 'doc') {
          recordItemTypeHint(id, 'doc');
          const docContent = initialContent !== undefined ? initialContent : '<p></p>';
          const docWordCount = docContent.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
          const gen = get().generalSettings;

          const newDoc: DocumentItem = {
            ...base,
            type: 'doc',
            content: docContent,
            wordCount: docWordCount,
            readingTime: Math.max(0, Math.ceil(docWordCount / 200)),
            pageSize: gen?.defaultPageSize || 'A4',
            orientation: gen?.defaultOrientation || 'portrait',
            margins: 'normal',
            showPageNumbers: false,
          };
          set((state) => ({ documents: [newDoc, ...state.documents] }));
        } else if (determinedType === 'sheet') {
          recordItemTypeHint(id, 'sheet');
          const newSheet: SpreadsheetItem = {
            ...base,
            type: 'sheet',
            activeSheetId: 's1',
            sheets: [
              {
                id: 's1',
                name: 'Sheet 1',
                rowCount: 100,
                colCount: 26,
                gridlinesVisible: true,
                headingsVisible: true,
                cells: {},
              },
            ],
          };
          set((state) => ({ sheets: [newSheet, ...state.sheets] }));
        } else if (determinedType === 'slide') {
          recordItemTypeHint(id, 'slide');
          const newSlide: PresentationItem = {
            ...base,
            type: 'slide',
            aspectRatio: '16:9',
            theme: 'docium_emerald',
            slides: [
              {
                id: `sp-${Date.now()}-1`,
                title: 'Slide 1',
                layout: 'title',
                theme: 'docium_emerald',
                notes: '',
                elements: [
                  {
                    id: `el-${Date.now()}-1`,
                    type: 'title',
                    content: 'Click to add title',
                    x: 8,
                    y: 30,
                    width: 84,
                    height: 22,
                    fontSize: 40,
                    bold: true,
                    textAlign: 'center',
                    verticalAlign: 'middle',
                    color: '#245C45',
                  },
                  {
                    id: `el-${Date.now()}-2`,
                    type: 'subtitle',
                    content: 'Click to add subtitle',
                    x: 12,
                    y: 55,
                    width: 76,
                    height: 14,
                    fontSize: 18,
                    textAlign: 'center',
                    verticalAlign: 'middle',
                    color: '#6A756D',
                  },
                ],
              },
            ],
          };
          set((state) => ({ slides: [newSlide, ...state.slides] }));
        }

        // Initialize dedicated AI conversation for this item (empty messages so WorkspaceAI starts the live work upon navigation)
        const initialAiMessages: AiChatMessage[] = [];

        const initialConvId = `conv-${id}-1`;
        const initialConversation: WorkspaceConversation = {
          id: initialConvId,
          title: cleanTitle || 'Initial Conversation',
          category: 'document',
          documentId: id,
          createdAt: now,
          updatedAt: now,
          messages: initialAiMessages,
          sources: [],
          selectedTools: {
            internetSearch:
              isSearchConfiguredInSettings(get().providers) &&
              (get().composerDraft?.enabledTools?.internetSearch ?? true),
            imageSearch:
              isSearchConfiguredInSettings(get().providers) &&
              Boolean(get().composerDraft?.enabledTools?.imageSearch),
            imageGeneration:
              isImageGenConfiguredInSettings(get().providers, get().cloudflareConfig) &&
              Boolean(get().composerDraft?.enabledTools?.imageGeneration),
            diagramsAndGraphs: get().composerDraft?.enabledTools?.diagramsAndGraphs ?? true,
            documentOperations: true,
            github:
              Boolean(get().integrations?.github?.connected) &&
              (get().composerDraft?.enabledTools?.github ?? true),
            gdrive:
              Boolean(get().integrations?.gdrive?.connected) &&
              (get().composerDraft?.enabledTools?.gdrive ?? true),
          },
        };

        set((state) => ({
          itemConversations: {
            ...state.itemConversations,
            [id]: initialAiMessages,
          },
          itemSources: {
            ...state.itemSources,
            [id]: attachedSources,
          },
          documentConversations: {
            ...state.documentConversations,
            [id]: [initialConversation],
          },
          lastSelectedChatId: {
            ...state.lastSelectedChatId,
            [id]: initialConvId,
          },
          documentSources: {
            ...state.documentSources,
            [id]: attachedSources,
          },
        }));

        // Reset composer draft only after successful creation
        get().resetComposerDraft();

        return id;
      },

      markNotificationRead: (id) => {
        set((state) => ({
          notifications: state.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
        }));
      },

      markAllNotificationsRead: () => {
        set((state) => ({
          notifications: state.notifications.map((n) => ({ ...n, read: true })),
        }));
      },

      updateUserProfile: (profile) => {
        set((state) => ({ userProfile: { ...state.userProfile, ...profile } }));
      },

      updateApiKeys: (keys) => {
        set((state) => ({ apiKeys: { ...state.apiKeys, ...keys } }));
      },

      updateAppearanceSettings: (settings) => {
        set((state) => ({ appearanceSettings: { ...state.appearanceSettings, ...settings } }));
      },

      updateGeneralSettings: (settings) => {
        set((state) => {
          const nextGeneral = {
            ...(state.generalSettings || {
              defaultFormat: 'doc',
              defaultPageSize: 'A4',
              defaultOrientation: 'portrait',
              spellCheckByDefault: true,
              currency: 'USD',
            }),
            ...settings,
          };
          const shouldSyncDraftFormat =
            settings.defaultFormat && !(state.composerDraft?.prompt || '').trim();
          return {
            generalSettings: nextGeneral,
            ...(shouldSyncDraftFormat
              ? {
                  composerDraft: {
                    ...state.composerDraft,
                    format: settings.defaultFormat!,
                  },
                }
              : {}),
          };
        });
      },

      updateIntegration: (id, updates) => {
        set((state) => ({
          integrations: {
            ...(state.integrations || {}),
            [id]: {
              ...(state.integrations?.[id] || { connected: false }),
              ...updates,
            },
          },
        }));
      },

      disconnectIntegration: (id) => {
        set((state) => {
          const next = { ...(state.integrations || {}) };
          delete next[id];
          return { integrations: next };
        });
      },

      clearAllWorkspaceData: () => {
        const cur = get();
        for (const item of [...cur.documents, ...cur.sheets, ...cur.slides, ...cur.pdfs]) {
          recordDeletedWorkspaceItem(item.id);
        }
        set({
          documents: [],
          sheets: [],
          slides: [],
          pdfs: [],
          projects: [],
          sources: [],
          notifications: [],
          itemConversations: {},
          itemSources: {},
          documentConversations: {},
          documentSources: {},
          lastSelectedChatId: {},
        });
      },

      resetToSampleData: () => {
        set({
          documents: SAMPLE_DOCUMENTS,
          sheets: SAMPLE_SHEETS,
          slides: SAMPLE_SLIDES,
          pdfs: SAMPLE_PDFS,
          projects: SAMPLE_PROJECTS,
          sources: SAMPLE_SOURCES,
          notifications: SAMPLE_NOTIFICATIONS,
        });
      },
    }),
    {
      name: 'docium-workspace-storage-v1',
      // Deferred object storage: the expensive full-state stringify + IndexedDB
      // write run on a debounced flush instead of synchronously on every store
      // update, keeping undo/redo/AI updates and UI interactions lag-free.
      storage: createDeferredWorkspaceStorage(),
      partialize: (state) => ({
        documents: state.documents,
        sheets: state.sheets,
        slides: state.slides,
        pdfs: state.pdfs,
        projects: state.projects,
        sources: sanitizeSourcesMemo(state.sources),
        notifications: state.notifications,
        sidebarCollapsed: state.sidebarCollapsed,
        outlinePanelOpen: state.outlinePanelOpen,
        zoomLevel: state.zoomLevel,
        theme: state.theme,
        userProfile: state.userProfile,
        apiKeys: state.apiKeys,
        providers: state.providers,
        defaultProvider: state.defaultProvider,
        tokensUsedTotal: state.tokensUsedTotal,
        appearanceSettings: state.appearanceSettings,
        generalSettings: state.generalSettings,
        integrations: state.integrations,
        itemConversations: state.itemConversations,
        itemSources: state.itemSources,
        composerDraft: state.composerDraft,
        documentConversations: state.documentConversations,
        generalConversations: state.generalConversations,
        lastSelectedChatId: state.lastSelectedChatId,
        documentSources: sanitizeDocSourcesMapMemo(state.documentSources),
        aiPanelState: state.aiPanelState,
        embeddingConfig: state.embeddingConfig,
        specializedModels: state.specializedModels,
        cloudflareConfig: state.cloudflareConfig,
        ollamaInstalledModels: state.ollamaInstalledModels,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) {
          useWorkspaceStore.setState({ _hasHydrated: true });
          return;
        }

        state._hasHydrated = true;

        if (state.composerDraft && state.composerDraft.format === 'auto') {
          state.composerDraft.format = 'doc';
        }

        // 1. Normalize all persisted workspace item records at data boundary
        if (Array.isArray(state.documents)) {
          state.documents = normalizeWorkspaceItems(state.documents, 'doc');
        }
        if (Array.isArray(state.sheets)) {
          state.sheets = normalizeWorkspaceItems(state.sheets, 'sheet');
        }
        if (Array.isArray(state.slides)) {
          state.slides = normalizeWorkspaceItems(state.slides, 'slide');
        }
        if (Array.isArray(state.pdfs)) {
          state.pdfs = normalizeWorkspaceItems(state.pdfs, 'pdf');
        }

        // 2. Preserve interrupted/active generation status across reloads so WorkspaceAI
        //    can reconnect to live /api/ai/agent streams or surface a resume action safely.
        // Notify subscribers AFTER rehydration normalization. Direct field
        // mutations above bypass zustand's listener notification, so without
        // this setState the hydration flag never reaches subscribed UI and the
        // workspace loading skeleton stays visible after every refresh until
        // some unrelated store update happens to fire.
        useWorkspaceStore.setState({ _hasHydrated: true });
      },
    }
  )
);

function mergeByUpdatedAt<T extends { id: string; updatedAt?: string }>(
  localList: T[],
  diskList: T[],
  deletedIds: Record<string, string>
): { merged: T[]; changed: boolean } {
  const toMs = (iso?: string) => {
    if (!iso) return 0;
    const t = Date.parse(iso);
    return Number.isFinite(t) ? t : 0;
  };
  let changed = false;
  const map = new Map<string, T>();

  for (const item of localList) {
    if (!item?.id) continue;
    const delMs = toMs(deletedIds[item.id]);
    if (delMs > toMs(item.updatedAt)) {
      changed = true;
      continue;
    }
    map.set(item.id, item);
  }

  for (const diskItem of diskList) {
    if (!diskItem?.id) continue;
    const diskMs = toMs(diskItem.updatedAt);
    const delMs = toMs(deletedIds[diskItem.id]);
    if (delMs > diskMs) continue;

    const existing = map.get(diskItem.id);
    if (!existing) {
      map.set(diskItem.id, diskItem);
      changed = true;
    } else if (diskMs > toMs(existing.updatedAt)) {
      map.set(diskItem.id, diskItem);
      changed = true;
    }
  }

  return { merged: Array.from(map.values()), changed };
}

export async function pullWorkspaceUpdatesFromServer(): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  try {
    const res = await fetch('/api/mcp/workspace', { cache: 'no-store' });
    if (!res.ok) return;
    const disk = (await res.json()) as {
      deletedIds?: Record<string, string>;
      documents?: DocumentItem[];
      sheets?: SpreadsheetItem[];
      slides?: PresentationItem[];
      pdfs?: PdfItem[];
    };

    const localDeleted = getDeletedWorkspaceItems();
    const combinedDeleted: Record<string, string> = { ...localDeleted, ...(disk.deletedIds || {}) };
    const state = useWorkspaceStore.getState();

    const docRes = mergeByUpdatedAt(
      state.documents,
      Array.isArray(disk.documents) ? normalizeWorkspaceItems(disk.documents, 'doc') : [],
      combinedDeleted
    );
    const sheetRes = mergeByUpdatedAt(
      state.sheets,
      Array.isArray(disk.sheets) ? normalizeWorkspaceItems(disk.sheets, 'sheet') : [],
      combinedDeleted
    );
    const slideRes = mergeByUpdatedAt(
      state.slides,
      Array.isArray(disk.slides) ? normalizeWorkspaceItems(disk.slides, 'slide') : [],
      combinedDeleted
    );
    const pdfRes = mergeByUpdatedAt(
      state.pdfs,
      Array.isArray(disk.pdfs) ? normalizeWorkspaceItems(disk.pdfs, 'pdf') : [],
      combinedDeleted
    );

    if (docRes.changed || sheetRes.changed || slideRes.changed || pdfRes.changed) {
      for (const d of docRes.merged) recordItemTypeHint(d.id, 'doc');
      for (const s of sheetRes.merged) recordItemTypeHint(s.id, 'sheet');
      for (const sl of slideRes.merged) recordItemTypeHint(sl.id, 'slide');
      for (const p of pdfRes.merged) recordItemTypeHint(p.id, 'pdf');

      useWorkspaceStore.setState({
        documents: docRes.merged,
        sheets: sheetRes.merged,
        slides: slideRes.merged,
        pdfs: pdfRes.merged,
      });
    }
  } catch {
    // Non-fatal if offline
  }
}
