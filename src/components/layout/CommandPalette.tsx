'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useWorkspaceStore } from '@/lib/store';
import { useShallow } from 'zustand/react/shallow';
import { RICH_TEMPLATES } from '@/lib/templatesCatalog';
import { notifyNavigationStart } from '@/components/ui/NavigationProgressBar';
import {
  Search,
  FileText,
  Table2,
  Presentation,
  Plus,
  Moon,
  Sun,
  Monitor,
  Settings,
  Home,
  Sparkles,
  MessageSquare,
  FolderOpen,
  LayoutTemplate,
  Trash2,
  Palette,
  SlidersHorizontal,
  Plug,
  Server,
  PanelLeft,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface PaletteItem {
  id: string;
  label: string;
  description?: string;
  category: 'Actions' | 'Navigation' | 'Files' | 'AI Chats' | 'Templates';
  keywords?: string;
  icon: React.ReactNode;
  action: () => void;
}

export function CommandPalette() {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const router = useRouter();

  const {
    open,
    setOpen,
    documents,
    sheets,
    slides,
    pdfs,
    generalConversations,
    setTheme,
    toggleSidebar,
    createDocument,
    createNewGeneralConversation,
    createFromTemplate,
  } = useWorkspaceStore(
    useShallow((s) => ({
      open: s.commandPaletteOpen,
      setOpen: s.setCommandPaletteOpen,
      documents: s.documents,
      sheets: s.sheets,
      slides: s.slides,
      pdfs: s.pdfs,
      generalConversations: s.generalConversations,
      setTheme: s.setTheme,
      toggleSidebar: s.toggleSidebar,
      createDocument: s.createDocument,
      createNewGeneralConversation: s.createNewGeneralConversation,
      createFromTemplate: s.createFromTemplate,
    }))
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useWorkspaceStore.getState().commandPaletteOpen);
      }
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setOpen]);

  const navigateTo = (href: string) => {
    notifyNavigationStart();
    router.push(href);
  };

  const allItems = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [
      // Quick Creation & UI Actions
      {
        id: 'act-new-doc',
        label: 'New Document',
        description: 'Create a blank rich-text document',
        category: 'Actions',
        keywords: 'create write paper report',
        icon: <Plus className="w-4 h-4 text-[var(--primary)]" />,
        action: () => {
          const id = createDocument('doc');
          navigateTo(`/workspace/${id}`);
        },
      },
      {
        id: 'act-new-sheet',
        label: 'New Spreadsheet',
        description: 'Create a blank spreadsheet with formulas',
        category: 'Actions',
        keywords: 'create excel table data',
        icon: <Table2 className="w-4 h-4 text-emerald-500" />,
        action: () => {
          const id = createDocument('sheet');
          navigateTo(`/workspace/${id}`);
        },
      },
      {
        id: 'act-new-slide',
        label: 'New Presentation',
        description: 'Create a blank slide deck',
        category: 'Actions',
        keywords: 'create pptx keynote deck',
        icon: <Presentation className="w-4 h-4 text-amber-500" />,
        action: () => {
          const id = createDocument('slide');
          navigateTo(`/workspace/${id}`);
        },
      },
      {
        id: 'act-new-chat',
        label: 'New AI Chat',
        description: 'Start a fresh standalone AI conversation',
        category: 'Actions',
        keywords: 'assistant prompt conversation',
        icon: <MessageSquare className="w-4 h-4 text-violet-500" />,
        action: () => {
          const conv = createNewGeneralConversation('New AI Chat');
          navigateTo(`/chat?chatId=${conv.id}`);
        },
      },
      {
        id: 'act-toggle-sidebar',
        label: 'Toggle Sidebar',
        description: 'Collapse or expand the left navigation sidebar',
        category: 'Actions',
        keywords: 'layout panel hide show',
        icon: <PanelLeft className="w-4 h-4" />,
        action: () => toggleSidebar(),
      },
      {
        id: 'act-theme-light',
        label: 'Theme: Light Mode',
        description: 'Switch workspace to light theme',
        category: 'Actions',
        keywords: 'appearance color bright',
        icon: <Sun className="w-4 h-4 text-amber-500" />,
        action: () => setTheme('light'),
      },
      {
        id: 'act-theme-dark',
        label: 'Theme: Dark Mode',
        description: 'Switch workspace to dark theme',
        category: 'Actions',
        keywords: 'appearance color night',
        icon: <Moon className="w-4 h-4 text-indigo-400" />,
        action: () => setTheme('dark'),
      },
      {
        id: 'act-theme-system',
        label: 'Theme: System Default',
        description: 'Match your operating system theme',
        category: 'Actions',
        keywords: 'appearance auto os',
        icon: <Monitor className="w-4 h-4" />,
        action: () => setTheme('system'),
      },

      // Full Website Navigation
      {
        id: 'nav-home',
        label: 'Home',
        description: 'AI workspace launcher & prompt composer',
        category: 'Navigation',
        icon: <Home className="w-4 h-4" />,
        action: () => navigateTo('/'),
      },
      {
        id: 'nav-chat',
        label: 'AI Chat',
        description: 'Standalone AI assistant & chat history',
        category: 'Navigation',
        icon: <Sparkles className="w-4 h-4 text-[var(--primary)]" />,
        action: () => navigateTo('/chat'),
      },
      {
        id: 'nav-files',
        label: 'All Files',
        description: 'Browse all documents, sheets, slides, and PDFs',
        category: 'Navigation',
        icon: <FolderOpen className="w-4 h-4" />,
        action: () => navigateTo('/files'),
      },
      {
        id: 'nav-docs',
        label: 'Documents',
        description: 'Filter library to documents',
        category: 'Navigation',
        icon: <FileText className="w-4 h-4 text-blue-500" />,
        action: () => navigateTo('/docs'),
      },
      {
        id: 'nav-sheets',
        label: 'Spreadsheets',
        description: 'Filter library to spreadsheets',
        category: 'Navigation',
        icon: <Table2 className="w-4 h-4 text-emerald-500" />,
        action: () => navigateTo('/sheets'),
      },
      {
        id: 'nav-slides',
        label: 'Presentations',
        description: 'Filter library to slide decks',
        category: 'Navigation',
        icon: <Presentation className="w-4 h-4 text-amber-500" />,
        action: () => navigateTo('/slides'),
      },
      {
        id: 'nav-templates',
        label: 'Templates Gallery',
        description: 'Start from curated docs, sheets, and decks',
        category: 'Navigation',
        icon: <LayoutTemplate className="w-4 h-4" />,
        action: () => navigateTo('/templates'),
      },
      {
        id: 'nav-trash',
        label: 'Trash',
        description: 'Recover or permanently delete trashed files',
        category: 'Navigation',
        icon: <Trash2 className="w-4 h-4 text-rose-500" />,
        action: () => navigateTo('/trash'),
      },
      {
        id: 'nav-settings-ai',
        label: 'Settings: AI & Models',
        description: 'Configure API keys, Ollama, Cloudflare, and models',
        category: 'Navigation',
        keywords: 'providers openai anthropic gemini groq mistral xai',
        icon: <Settings className="w-4 h-4" />,
        action: () => navigateTo('/settings/ai'),
      },
      {
        id: 'nav-settings-general',
        label: 'Settings: General',
        description: 'Defaults, page size, currency, backups & data',
        category: 'Navigation',
        keywords: 'backup export import reset',
        icon: <SlidersHorizontal className="w-4 h-4" />,
        action: () => navigateTo('/settings/general'),
      },
      {
        id: 'nav-settings-appearance',
        label: 'Settings: Appearance',
        description: 'Theme, density, font scale & layout',
        category: 'Navigation',
        icon: <Palette className="w-4 h-4" />,
        action: () => navigateTo('/settings/appearance'),
      },
      {
        id: 'nav-settings-integrations',
        label: 'Settings: Integrations',
        description: 'Connect GitHub, Linear, Jira, Drive, Slack, Notion & more',
        category: 'Navigation',
        icon: <Plug className="w-4 h-4" />,
        action: () => navigateTo('/settings/integrations'),
      },
      {
        id: 'nav-settings-mcp',
        label: 'Settings: MCP Server',
        description: 'Connect external agents (Antigravity, Claude, Cursor) via MCP',
        category: 'Navigation',
        keywords: 'mcp model context protocol agent headless server stdio',
        icon: <Server className="w-4 h-4" />,
        action: () => navigateTo('/settings/mcp'),
      },
    ];

    // Workspace Files
    [...documents, ...sheets, ...slides, ...pdfs]
      .filter((item) => !item.trashed)
      .slice(0, 25)
      .forEach((file) => {
        const icon =
          file.type === 'doc' ? (
            <FileText className="w-4 h-4 text-blue-500" />
          ) : file.type === 'sheet' ? (
            <Table2 className="w-4 h-4 text-emerald-500" />
          ) : file.type === 'slide' ? (
            <Presentation className="w-4 h-4 text-amber-500" />
          ) : (
            <FileText className="w-4 h-4 text-rose-500" />
          );
        list.push({
          id: `file-${file.id}`,
          label: file.title,
          description: `${file.type.toUpperCase()} • ${file.tags?.[0] || 'Workspace'}`,
          category: 'Files',
          keywords: file.tags?.join(' '),
          icon,
          action: () => navigateTo(`/workspace/${file.id}`),
        });
      });

    // General AI Chats
    generalConversations.slice(0, 15).forEach((conv) => {
      list.push({
        id: `chat-${conv.id}`,
        label: conv.title,
        description: `${conv.messages.length} messages`,
        category: 'AI Chats',
        icon: <MessageSquare className="w-4 h-4 text-violet-500" />,
        action: () => {
          navigateTo(`/chat?chatId=${conv.id}`);
        },
      });
    });

    // Templates
    RICH_TEMPLATES.forEach((tpl) => {
      const icon =
        tpl.type === 'doc' ? (
          <FileText className="w-4 h-4 text-blue-500" />
        ) : tpl.type === 'sheet' ? (
          <Table2 className="w-4 h-4 text-emerald-500" />
        ) : (
          <Presentation className="w-4 h-4 text-amber-500" />
        );
      list.push({
        id: `tpl-${tpl.id}`,
        label: `Use Template: ${tpl.title}`,
        description: `${tpl.category} • ${tpl.type.toUpperCase()}`,
        category: 'Templates',
        keywords: `${tpl.description} ${tpl.category}`,
        icon,
        action: () => {
          const id = createFromTemplate(tpl.id);
          if (id) navigateTo(`/workspace/${id}`);
        },
      });
    });

    return list;
  }, [
    documents,
    sheets,
    slides,
    pdfs,
    generalConversations,
    createDocument,
    createNewGeneralConversation,
    createFromTemplate,
    setTheme,
    toggleSidebar,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 18);
    return allItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.description && item.description.toLowerCase().includes(q)) ||
        (item.keywords && item.keywords.toLowerCase().includes(q))
    );
  }, [allItems, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, open]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filtered.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[selectedIndex];
      if (target) {
        target.action();
        setOpen(false);
        setQuery('');
      }
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/45 backdrop-blur-xs"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-xl bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center px-4 py-3 border-b border-[var(--border)] gap-3">
          <Search className="w-4 h-4 text-[var(--text-muted)]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search pages, files, AI chats, templates, or actions..."
            className="flex-1 bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--text-faint)] outline-none"
          />
          <kbd className="text-[11px] font-mono bg-[var(--surface-2)] border border-[var(--border)] px-1.5 py-0.5 rounded text-[var(--text-faint)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto p-1.5 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-sm text-[var(--text-muted)]">
              No matching commands or files found.
            </div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.action();
                  setOpen(false);
                  setQuery('');
                }}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={cn(
                  'w-full flex items-center justify-between px-3 py-2 rounded-lg text-left transition-colors',
                  idx === selectedIndex
                    ? 'bg-[var(--primary-subtle)] text-[var(--primary)]'
                    : 'text-[var(--text)] hover:bg-[var(--surface-2)]'
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="shrink-0">{item.icon}</div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{item.label}</div>
                    {item.description && (
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {item.description}
                      </div>
                    )}
                  </div>
                </div>
                <span className="text-[11px] text-[var(--text-faint)] shrink-0 ml-3">
                  {item.category}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
