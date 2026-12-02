'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useWorkspaceStore } from '@/lib/store';
import { WorkspaceAI } from '@/components/workspace/WorkspaceAI';
import {
  Plus,
  MessageSquare,
  Search,
  Edit2,
  Trash2,
  Check,
  X,
} from 'lucide-react';

function formatRelativeChatTime(iso?: string): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diff = Math.max(0, Date.now() - ts);
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const emptySubscribe = () => () => {};

export default function AiChatPage() {
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const {
    generalConversations,
    activeGeneralId,
    setActiveConversation,
    createNewGeneralConversation,
    renameConversation,
    deleteConversation,
  } = useWorkspaceStore(
    useShallow((s) => ({
      generalConversations: s.generalConversations,
      activeGeneralId: s.lastSelectedChatId?.general || s.generalConversations?.[0]?.id || '',
      setActiveConversation: s.setActiveConversation,
      createNewGeneralConversation: s.createNewGeneralConversation,
      renameConversation: s.renameConversation,
      deleteConversation: s.deleteConversation,
    }))
  );

  const [historyOpen, setHistoryOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const sortedChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...(generalConversations || [])]
      .sort((a, b) => Date.parse(b.updatedAt || b.createdAt || '0') - Date.parse(a.updatedAt || a.createdAt || '0'))
      .filter((c) => {
        if (!q) return true;
        if (c.title.toLowerCase().includes(q)) return true;
        return (c.messages || []).some((m) => (m.content || '').toLowerCase().includes(q));
      });
  }, [generalConversations, searchQuery]);

  const handleStartRename = (id: string, title: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(id);
    setEditingTitle(title);
  };

  const handleCommitRename = (id: string, e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (editingTitle.trim()) {
      renameConversation('general', id, editingTitle.trim());
    }
    setEditingId(null);
  };

  return (
    <div className="flex h-[calc(100vh-3.5rem)] w-full p-2.5 sm:p-4 gap-3 overflow-hidden relative">
      {/* Separate General Chat History Sidebar (strictly general chats — never workspace history) */}
      {historyOpen && (
        <aside className="flex w-64 lg:w-72 shrink-0 flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xs overflow-hidden select-none z-20 max-md:absolute max-md:inset-y-2.5 max-md:left-2.5 max-md:shadow-2xl">
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-[var(--border)]">
            <div className="flex items-center gap-2 min-w-0">
              <MessageSquare className="h-3.5 w-3.5 text-[var(--primary)] shrink-0" />
              <span className="text-xs font-semibold text-[var(--text)] truncate">Chat History</span>
              <span className="text-[10px] font-mono text-[var(--text-muted)] bg-[var(--accent)] px-1.5 py-0.2 rounded">
                {generalConversations?.length || 0}
              </span>
            </div>
            <button
              type="button"
              onClick={() => createNewGeneralConversation()}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--primary)] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[var(--primary-hover)] transition-colors cursor-pointer shrink-0"
              title="Start new general chat"
            >
              <Plus className="h-3 w-3" />
              <span>New</span>
            </button>
          </div>

          <div className="px-2.5 py-2 border-b border-[var(--border-subtle)]">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3 w-3 text-[var(--text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chats..."
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] pl-7 pr-2.5 py-1 text-[11px] text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--primary)]"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {sortedChats.length === 0 ? (
              <div className="px-3 py-8 text-center text-[11px] text-[var(--text-muted)]">
                {searchQuery.trim() ? 'No matching chats.' : 'Start a conversation to see history here.'}
              </div>
            ) : (
              sortedChats.map((conv) => {
                const isActive = conv.id === activeGeneralId;
                const isEditing = editingId === conv.id;
                const msgCount = conv.messages?.length || 0;

                if (isEditing) {
                  return (
                    <form
                      key={conv.id}
                      onSubmit={(e) => handleCommitRename(conv.id, e)}
                      className="flex items-center gap-1 rounded-xl border border-[var(--primary)] bg-[var(--surface-elevated)] px-2.5 py-2"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="w-full bg-transparent text-xs text-[var(--text)] outline-none"
                      />
                      <button
                        type="submit"
                        className="p-1 rounded text-emerald-600 hover:bg-emerald-500/10 cursor-pointer"
                        title="Save"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="p-1 rounded text-[var(--text-muted)] hover:bg-[var(--accent)] cursor-pointer"
                        title="Cancel"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </form>
                  );
                }

                return (
                  <div
                    key={conv.id}
                    onClick={() => setActiveConversation('general', conv.id)}
                    className={`group flex items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-xs transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--primary-light)] text-[var(--primary)] font-semibold'
                        : 'text-[var(--text)] hover:bg-[var(--accent)]/60'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="truncate text-xs">{conv.title}</p>
                      <p className="text-[10px] font-normal text-[var(--text-muted)] flex items-center gap-1.5">
                        <span>{msgCount === 0 ? 'Empty' : `${msgCount} msg${msgCount === 1 ? '' : 's'}`}</span>
                        {mounted && conv.updatedAt && (
                          <>
                            <span>•</span>
                            <span suppressHydrationWarning>{formatRelativeChatTime(conv.updatedAt)}</span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 pt-0.5">
                      <button
                        type="button"
                        onClick={(e) => handleStartRename(conv.id, conv.title, e)}
                        className="p-1 rounded hover:bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                        title="Rename chat"
                      >
                        <Edit2 className="h-3 w-3" />
                      </button>
                      {(generalConversations?.length || 0) > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteConversation('general', conv.id);
                          }}
                          className="p-1 rounded hover:bg-[var(--surface)] text-rose-500 hover:text-rose-600 cursor-pointer"
                          title="Delete chat"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      )}

      {/* Main Standalone AI Chat Area */}
      <div className="flex-1 min-w-0 h-full flex flex-col">
        <WorkspaceAI
          workspaceId="general"
          documentFormat="chat"
          fullWidth={true}
          hideMinimize={true}
          onToggleHistory={() => setHistoryOpen((v) => !v)}
          historyOpen={historyOpen}
        />
      </div>
    </div>
  );
}
