'use client';

import React, { useMemo, useState } from 'react';
import { useWorkspaceStore } from '@/lib/store';
import { Image as ImageIcon, Layers, Paperclip, Sparkles, X } from 'lucide-react';

interface WorkspaceImagePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceId?: string;
  onSelectImage: (url: string, alt?: string) => void;
}

interface PickerImageItem {
  id: string;
  url: string;
  label: string;
  sublabel?: string;
}

export function WorkspaceImagePickerModal({
  isOpen,
  onClose,
  workspaceId,
  onSelectImage,
}: WorkspaceImagePickerModalProps) {
  const [activeTab, setActiveTab] = useState<'attached' | 'artifacts'>('attached');
  const { documentSources, itemSources, sources, documentConversations } = useWorkspaceStore();

  const { attachedImages, artifactImages } = useMemo(() => {
    if (!workspaceId) {
      return { attachedImages: [] as PickerImageItem[], artifactImages: [] as PickerImageItem[] };
    }

    const attached: PickerImageItem[] = [];
    const seenAttached = new Set<string>();
    const allSources = [
      ...(documentSources?.[workspaceId] || []),
      ...(itemSources?.[workspaceId] || []),
      ...(sources || []).filter((s) => s.workspaceId === workspaceId),
    ];

    for (const src of allSources) {
      if (!src) continue;
      const pushUrl = (url?: string, idSuffix = '', sub?: string) => {
        if (!url || !/^(?:data:image\/|https?:\/\/|blob:|\/)/i.test(url)) return;
        if (seenAttached.has(url)) return;
        seenAttached.add(url);
        attached.push({
          id: `${src.id}${idSuffix}`,
          url,
          label: src.title || 'Attached image',
          sublabel: sub || src.fileSize,
        });
      };

      if (src.sourceUrl && (src.type === 'image' || src.mimeType?.startsWith('image/'))) {
        pushUrl(src.sourceUrl);
      }
      if (src.extractedImages && src.extractedImages.length > 0) {
        src.extractedImages.forEach((img, idx) => {
          pushUrl(img.url, `-emb-${idx}`, img.caption || (img.page ? `Page ${img.page}` : undefined));
        });
      }
    }

    const artifacts: PickerImageItem[] = [];
    const seenArtifacts = new Set<string>();
    const convs = documentConversations?.[workspaceId] || [];
    for (const conv of convs) {
      for (const msg of conv.messages || []) {
        if (msg.role !== 'assistant' || !msg.contentBlocks) continue;
        for (const block of msg.contentBlocks) {
          if (block.type !== 'image' || !block.image?.url) continue;
          const url = block.image.url;
          if (!/^(?:data:image\/|https?:\/\/|blob:|\/)/i.test(url)) continue;
          if (seenArtifacts.has(url)) continue;
          seenArtifacts.add(url);
          artifacts.push({
            id: block.image.id,
            url,
            label: block.image.prompt || 'Generated image',
            sublabel: `${block.image.provider || 'AI'} • ${block.image.aspectRatio || ''}`.trim(),
          });
        }
      }
    }

    return { attachedImages: attached, artifactImages: artifacts };
  }, [workspaceId, documentSources, itemSources, sources, documentConversations]);

  if (!isOpen) return null;

  const currentItems = activeTab === 'attached' ? attachedImages : artifactImages;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 bg-[var(--surface-elevated)]">
          <div className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-[var(--primary)]" />
            <h3 className="text-sm font-semibold text-[var(--text)]">Select Image from Workspace</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1.5 border-b border-[var(--border-subtle)] px-4 py-2 bg-[var(--surface)]">
          <button
            type="button"
            onClick={() => setActiveTab('attached')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'attached'
                ? 'bg-[var(--primary)] text-white shadow-2xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]'
            }`}
          >
            <Paperclip className="h-3.5 w-3.5" />
            <span>Attached Sources</span>
            <span className="font-mono text-[10px] opacity-80">({attachedImages.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('artifacts')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'artifacts'
                ? 'bg-[var(--primary)] text-white shadow-2xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>AI Artifacts</span>
            <span className="font-mono text-[10px] opacity-80">({artifactImages.length})</span>
          </button>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-4">
          {currentItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-[var(--text-muted)]">
              {activeTab === 'attached' ? (
                <Paperclip className="h-8 w-8 mb-2 opacity-40" />
              ) : (
                <Layers className="h-8 w-8 mb-2 opacity-40" />
              )}
              <p className="text-xs font-medium text-[var(--text)]">
                {activeTab === 'attached'
                  ? 'No attached images found in this workspace'
                  : 'No AI-generated images in this workspace yet'}
              </p>
              <p className="text-[11px] mt-1 max-w-xs">
                {activeTab === 'attached'
                  ? 'Attach images in Docium AI chat to reuse them here.'
                  : 'Generate an image using Docium AI to insert it from Artifacts.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {currentItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectImage(item.url, item.label);
                    onClose();
                  }}
                  className="group flex flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--primary)] hover:shadow-md transition-all text-left cursor-pointer"
                >
                  <div className="h-28 w-full bg-black/5 dark:bg-white/[0.03] overflow-hidden flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.url}
                      alt={item.label}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-2">
                    <p className="text-[11px] font-medium text-[var(--text)] truncate" title={item.label}>
                      {item.label}
                    </p>
                    {item.sublabel && (
                      <p className="text-[10px] text-[var(--text-muted)] truncate mt-0.5">{item.sublabel}</p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

