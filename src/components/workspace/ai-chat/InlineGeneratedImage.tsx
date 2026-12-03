'use client';

import React, { useState, useEffect } from 'react';
import { GeneratedImageMetadata } from '@/lib/types';
import { ImageIcon, Download, Sparkles, FilePlus2, Check, Copy } from 'lucide-react';

interface InlineGeneratedImageProps {
  image: GeneratedImageMetadata;
  className?: string;
  onInsertIntoDoc?: (image: GeneratedImageMetadata) => void;
}

export function InlineGeneratedImage({ image, className = '', onInsertIntoDoc }: InlineGeneratedImageProps) {
  const [inserted, setInserted] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const isRemote = /^https?:\/\//i.test(image.url);
  const [imgSrc, setImgSrc] = useState(() =>
    isRemote ? `/api/assets/proxy?url=${encodeURIComponent(image.url)}` : image.url
  );
  const [triedDirect, setTriedDirect] = useState(!isRemote);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    const remote = /^https?:\/\//i.test(image.url);
    setImgSrc(remote ? `/api/assets/proxy?url=${encodeURIComponent(image.url)}` : image.url);
    setTriedDirect(!remote);
    setImgFailed(false);
  }, [image.url]);

  const isWebSearch = (image.provider || '').toLowerCase().includes('web search');

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = /^https?:\/\//i.test(image.url)
      ? `/api/assets/proxy?url=${encodeURIComponent(image.url)}`
      : image.url;
    a.download = `docium-ai-generated-${image.id}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleInsert = () => {
    if (!onInsertIntoDoc) return;
    onInsertIntoDoc(image);
    setInserted(true);
    setTimeout(() => setInserted(false), 2000);
  };

  const handleCopyPrompt = () => {
    navigator.clipboard.writeText(image.prompt);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 1800);
  };

  const hasValidPreview =
    !imgFailed &&
    (imgSrc.startsWith('data:image/') ||
      imgSrc.startsWith('blob:') ||
      imgSrc.startsWith('http') ||
      imgSrc.startsWith('/'));

  return (
    <div
      className={`my-2.5 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] shadow-sm transition-all ${className}`}
    >
      {/* Top Meta Bar */}
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-2 text-xs bg-[var(--surface)]/80">
        <div className="flex items-center gap-2 font-medium text-[var(--text)] min-w-0">
          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[var(--primary-light)] text-[var(--primary)] shrink-0">
            <Sparkles className="h-3 w-3" />
          </span>
          <span className="truncate font-semibold">{isWebSearch ? 'Web Search Visual' : 'Generated Visual'}</span>
          <span className="rounded bg-[var(--accent)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)] shrink-0">
            {image.aspectRatio}
          </span>
          {image.provider && (
            <span className="hidden sm:inline truncate text-[10px] text-[var(--text-muted)]">
              • {image.provider}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onInsertIntoDoc && (
            <button
              type="button"
              onClick={handleInsert}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--primary-light)] px-2.5 py-1 text-[11px] font-semibold text-[var(--primary)] hover:bg-[var(--primary)] hover:text-white transition-colors cursor-pointer"
              title="Insert into document"
            >
              {inserted ? <Check className="h-3 w-3" /> : <FilePlus2 className="h-3 w-3" />}
              <span>{inserted ? 'Inserted' : 'Insert'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)] transition-colors cursor-pointer"
            title="Download image"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Save</span>
          </button>
        </div>
      </div>

      {/* Large Image Canvas */}
      <div className="relative w-full flex items-center justify-center bg-black/[0.04] dark:bg-white/[0.025] p-2 overflow-hidden">
        {hasValidPreview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imgSrc}
            alt={image.prompt}
            referrerPolicy="no-referrer"
            onError={() => {
              if (!triedDirect && isRemote) {
                setTriedDirect(true);
                setImgSrc(image.url);
              } else {
                setImgFailed(true);
              }
            }}
            className="w-full max-h-[480px] rounded-xl object-contain shadow-xs"
          />
        ) : (
          <div className="h-52 flex items-center justify-center text-xs text-[var(--text-muted)]">
            <ImageIcon className="h-6 w-6 mr-2 opacity-50" />
            <span>{imgFailed ? 'External image blocked or unreachable' : 'Image asset ready'}</span>
          </div>
        )}
      </div>

      {/* Prompt Footer */}
      <div className="flex items-start justify-between gap-2 px-3.5 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--surface)]/70">
        <div className="min-w-0 flex-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
          <span className="inline-block rounded bg-[var(--accent)] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[var(--text)] mr-1.5 align-middle">
            Prompt
          </span>
          <span className="text-[var(--text)]/90">{image.prompt}</span>
        </div>
        <button
          type="button"
          onClick={handleCopyPrompt}
          className="shrink-0 p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)] transition-colors cursor-pointer"
          title="Copy prompt"
        >
          {copiedPrompt ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
        </button>
      </div>
    </div>
  );
}

