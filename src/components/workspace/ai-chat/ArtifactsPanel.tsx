'use client';

import React, { useState, useEffect } from 'react';
import { GeneratedImageMetadata, ChartSpecification } from '@/lib/types';
import {
  Layers,
  Image as ImageIcon,
  BarChart3,
  Download,
  FilePlus2,
  Check,
  X,
  Sparkles,
} from 'lucide-react';

export type WorkspaceArtifactItem =
  | {
      kind: 'image';
      id: string;
      messageId: string;
      image: GeneratedImageMetadata;
    }
  | {
      kind: 'chart';
      id: string;
      messageId: string;
      chart: ChartSpecification;
    };

function toProxiedImageUrl(rawUrl: string): string {
  return /^https?:\/\//i.test(rawUrl)
    ? `/api/assets/proxy?url=${encodeURIComponent(rawUrl)}`
    : rawUrl;
}

function ArtifactImagePreview({ url, alt }: { url: string; alt: string }) {
  const isRemote = /^https?:\/\//i.test(url);
  const [src, setSrc] = useState(() => (isRemote ? toProxiedImageUrl(url) : url));
  const [triedDirect, setTriedDirect] = useState(!isRemote);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const remote = /^https?:\/\//i.test(url);
    setSrc(remote ? toProxiedImageUrl(url) : url);
    setTriedDirect(!remote);
    setFailed(false);
  }, [url]);

  const isValidPreview =
    src.startsWith('data:image/') ||
    src.startsWith('blob:') ||
    src.startsWith('http') ||
    src.startsWith('/');

  if (!isValidPreview || failed) {
    return (
      <div className="flex flex-col items-center gap-1 text-[var(--text-muted)] px-2 text-center">
        <ImageIcon className="h-6 w-6 opacity-50" />
        {isRemote && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] text-[var(--primary)] hover:underline truncate max-w-[200px]"
            onClick={(e) => e.stopPropagation()}
          >
            Open image URL
          </a>
        )}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (!triedDirect && isRemote) {
          setTriedDirect(true);
          setSrc(url);
        } else {
          setFailed(true);
        }
      }}
      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
    />
  );
}

interface ArtifactsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  artifacts: WorkspaceArtifactItem[];
  onInsertImageIntoDoc?: (image: GeneratedImageMetadata) => void;
}

export function ArtifactsPanel({
  isOpen,
  onClose,
  artifacts,
  onInsertImageIntoDoc,
}: ArtifactsPanelProps) {
  const [insertedId, setInsertedId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleDownloadImage = (image: GeneratedImageMetadata) => {
    const a = document.createElement('a');
    a.href = /^https?:\/\//i.test(image.url)
      ? `/api/assets/proxy?url=${encodeURIComponent(image.url)}`
      : image.url;
    a.download = `docium-artifact-${image.id}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleInsertImage = (id: string, image: GeneratedImageMetadata) => {
    if (!onInsertImageIntoDoc) return;
    onInsertImageIntoDoc(image);
    setInsertedId(id);
    setTimeout(() => setInsertedId((prev) => (prev === id ? null : prev)), 2000);
  };

  return (
    <div className="absolute top-13 right-2 bottom-2 z-50 w-[calc(100%-1rem)] max-w-[340px] rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md shadow-xl flex flex-col overflow-hidden animate-in slide-in-from-right-4 fade-in duration-150 select-none text-xs">
      {/* Header */}
      <div className="flex h-11 items-center justify-between border-b border-[var(--border)] px-3.5 bg-[var(--surface-elevated)]/80 shrink-0">
        <div className="flex items-center gap-2">
          <Layers className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span className="font-semibold text-xs text-[var(--text)]">Artifacts &amp; Media</span>
          <span className="rounded-full bg-[var(--primary-light)] text-[var(--primary)] px-2 py-0.5 text-[10px] font-mono font-bold">
            {artifacts.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)] cursor-pointer transition-colors"
          title="Close Artifacts"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Artifact List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {artifacts.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-center text-[var(--text-muted)] px-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent)] mb-2.5">
              <Sparkles className="h-5 w-5 text-[var(--primary)] opacity-80" />
            </div>
            <p className="text-xs font-medium text-[var(--text)]">No AI artifacts yet</p>
            <p className="text-[11px] max-w-[220px] mt-1 leading-relaxed">
              Images and charts generated by Docium AI tools in this conversation will appear here.
            </p>
          </div>
        ) : (
          artifacts.map((item) => {
            if (item.kind === 'image') {
              const { image } = item;
              return (
                <div
                  key={item.id}
                  className="group overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--primary)]/40 transition-colors"
                >
                  <div className="relative h-36 w-full bg-black/5 dark:bg-white/[0.03] flex items-center justify-center overflow-hidden">
                    <ArtifactImagePreview url={image.url} alt={image.prompt} />
                    <span className="absolute top-2 left-2 rounded-md bg-black/60 backdrop-blur-xs px-1.5 py-0.5 text-[9px] font-mono text-white">
                      {image.aspectRatio}
                    </span>
                  </div>
                  <div className="p-2.5 space-y-2">
                    <p className="text-[11px] text-[var(--text)] line-clamp-2 leading-snug" title={image.prompt}>
                      {image.prompt}
                    </p>
                    <div className="flex items-center justify-between pt-1 border-t border-[var(--border-subtle)]">
                      <span className="text-[10px] text-[var(--text-muted)] truncate max-w-[120px]">
                        {image.provider}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {onInsertImageIntoDoc && (
                          <button
                            type="button"
                            onClick={() => handleInsertImage(item.id, image)}
                            className="inline-flex items-center gap-1 rounded-md bg-[var(--primary-light)] px-2 py-1 text-[10px] font-semibold text-[var(--primary)] hover:bg-[var(--primary)] hover:text-white transition-colors cursor-pointer"
                            title="Insert into document"
                          >
                            {insertedId === item.id ? (
                              <>
                                <Check className="h-3 w-3" />
                                <span>Inserted</span>
                              </>
                            ) : (
                              <>
                                <FilePlus2 className="h-3 w-3" />
                                <span>Insert</span>
                              </>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDownloadImage(image)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)] transition-colors cursor-pointer"
                          title="Download PNG"
                        >
                          <Download className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            }

            const { chart } = item;
            return (
              <div
                key={item.id}
                className="flex flex-col gap-1.5 p-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--primary)]/40 transition-colors"
              >
                <div className="flex items-start gap-2.5">
                  <div className="p-2 rounded-lg bg-[var(--primary-light)] text-[var(--primary)] shrink-0">
                    <BarChart3 className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-xs font-semibold text-[var(--text)] truncate" title={chart.title}>
                      {chart.title || 'Generated Chart'}
                    </h4>
                    <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-[var(--text-muted)] font-mono">
                      <span className="uppercase">{chart.type}</span>
                      <span>•</span>
                      <span>{chart.series?.length || 1} series</span>
                    </div>
                  </div>
                </div>
                {chart.summary && (
                  <p className="text-[11px] text-[var(--text-muted)] line-clamp-2 leading-snug">
                    {chart.summary}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

