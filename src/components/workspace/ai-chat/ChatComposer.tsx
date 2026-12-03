'use client';

import React, { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import {
  ArrowUp,
  Square,
  Paperclip,
  Wrench,
  X,
  FileText,
  Link2,
  Image as ImageIcon,
  FileSpreadsheet,
  Presentation,
  AtSign,
  Pencil,
  Loader2,
  AlertCircle,
  FileCode2,
  Mic,
  MicOff,
} from 'lucide-react';
import { ToolsPopover } from './ToolsPopover';
import { AttachMenu, AttachIntegrationInfo } from './AttachMenu';
import { ModelSelectorPopover } from './ModelSelectorPopover';
import { ProviderLogo } from '@/components/ai/ProviderLogos';
import { ProviderId } from '@/lib/types';
import { getModelById } from '@/lib/ai/providers';
import { useWorkspaceStore } from '@/lib/store';
import { useShallow } from 'zustand/react/shallow';

export interface ComposerAttachmentItem {
  id: string;
  name: string;
  size: string;
  type: string;
  url?: string;
}

interface ChatComposerProps {
  input: string;
  onChangeInput: (val: string) => void;
  onSend: () => void;
  onStop: () => void;
  isGenerating: boolean;
  attachments: ComposerAttachmentItem[];
  onRemoveAttachment: (id: string) => void;
  onTriggerFileUpload: () => void;
  onAddUrlSource: (url: string) => Promise<void> | void;
  enabledTools: {
    internetSearch: boolean;
    imageGeneration: boolean;
    chartsAndData: boolean;
  };
  toolAvailability?: {
    internetSearch?: boolean;
    imageGeneration?: boolean;
    chartsAndData?: boolean;
  };
  onToggleTool: (toolKey: 'internetSearch' | 'imageGeneration' | 'chartsAndData', val: boolean) => void;
  enabledIntegrations?: {
    github?: boolean;
    gdrive?: boolean;
  };
  integrationStatus?: {
    github?: AttachIntegrationInfo;
    gdrive?: AttachIntegrationInfo;
  };
  onToggleIntegration?: (integrationId: 'github' | 'gdrive', val: boolean) => void;
  currentProviderId?: ProviderId;
  currentModelId?: string;
  onSelectModel?: (providerId: ProviderId, modelId: string) => void;
  workspaceId?: string;
  workspaceSources?: Array<{ id: string; title: string; type: string; fileSize?: string }>;
  onMentionSelect?: (source: { id: string; title: string; type: string; size?: string }) => void;
  isEditingMessage?: boolean;
  onCancelEditMessage?: () => void;
  isUploadingFiles?: boolean;
  uploadError?: string | null;
  onDismissUploadError?: () => void;
  onDropFiles?: (files: FileList | File[]) => void;
}

export function ChatComposer({
  input,
  onChangeInput,
  onSend,
  onStop,
  isGenerating,
  attachments,
  onRemoveAttachment,
  onTriggerFileUpload,
  onAddUrlSource,
  enabledTools,
  toolAvailability,
  onToggleTool,
  enabledIntegrations,
  integrationStatus,
  onToggleIntegration,
  currentProviderId,
  currentModelId,
  onSelectModel,
  workspaceId,
  workspaceSources,
  onMentionSelect,
  isEditingMessage = false,
  onCancelEditMessage,
  isUploadingFiles = false,
  uploadError = null,
  onDismissUploadError,
  onDropFiles,
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const toolsButtonRef = useRef<HTMLButtonElement>(null);
  const attachButtonRef = useRef<HTMLButtonElement>(null);

  // Voice recording & live spectrum analyzer state
  const [isRecording, setIsRecording] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceBars, setVoiceBars] = useState<number[]>(() => Array(14).fill(0.18));
  const recognitionRef = useRef<any>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const voiceRafRef = useRef<number | null>(null);
  const baseInputBeforeVoiceRef = useRef<string>('');
  const finalizedVoiceTextRef = useRef<string>('');
  const onChangeInputRef = useRef(onChangeInput);
  onChangeInputRef.current = onChangeInput;

  const stopVoiceRecording = useCallback(() => {
    setIsRecording(false);
    setVoiceBars(Array(14).fill(0.18));

    if (voiceRafRef.current !== null) {
      cancelAnimationFrame(voiceRafRef.current);
      voiceRafRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {}
      audioCtxRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopVoiceRecording();
    };
  }, [stopVoiceRecording]);

  const startVoiceRecording = useCallback(async () => {
    if (typeof window === 'undefined') return;
    setVoiceError(null);

    const SpeechRecognitionCtor =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any }).SpeechRecognition ||
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any }).webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setVoiceError('Voice transcription is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    baseInputBeforeVoiceRef.current = input.trim();
    finalizedVoiceTextRef.current = '';
    setIsRecording(true);

    // 1. Live microphone audio spectrum analyzer (non-blocking if unavailable)
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          const source = ctx.createMediaStreamSource(stream);
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);

          const updateSpectrum = () => {
            if (!audioCtxRef.current) return;
            analyser.getByteFrequencyData(dataArray);
            const bars: number[] = [];
            const count = 14;
            const step = Math.max(1, Math.floor(dataArray.length / count));
            for (let b = 0; b < count; b++) {
              const raw = dataArray[Math.min(dataArray.length - 1, b * step)] || 0;
              bars.push(Math.max(0.16, Math.min(1, raw / 180)));
            }
            setVoiceBars(bars);
            voiceRafRef.current = requestAnimationFrame(updateSpectrum);
          };
          voiceRafRef.current = requestAnimationFrame(updateSpectrum);
        }
      }
    } catch {
      // Fall back to gentle animated spectrum while SpeechRecognition runs
    }

    // 2. SpeechRecognition transcription
    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = navigator.language || 'en-US';

      recognition.onresult = (event: any) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const txt = res[0]?.transcript || '';
          if (res.isFinal) {
            finalizedVoiceTextRef.current = `${finalizedVoiceTextRef.current} ${txt}`.trim();
          } else {
            interim += txt;
          }
        }
        const combinedVoice = `${finalizedVoiceTextRef.current} ${interim}`.trim();
        const base = baseInputBeforeVoiceRef.current;
        const nextVal = base && combinedVoice ? `${base} ${combinedVoice}` : base || combinedVoice;
        onChangeInputRef.current(nextVal);
      };

      recognition.onerror = (event: any) => {
        const errCode = event?.error || 'error';
        if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
          setVoiceError('Microphone access was denied. Please allow mic permission in browser settings.');
        } else if (errCode !== 'aborted' && errCode !== 'no-speech') {
          setVoiceError(`Voice recognition error: ${errCode}`);
        }
        stopVoiceRecording();
      };

      recognition.onend = () => {
        stopVoiceRecording();
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err: any) {
      setVoiceError(err?.message || 'Unable to start voice recording.');
      stopVoiceRecording();
    }
  }, [input, stopVoiceRecording]);
  const modelButtonRef = useRef<HTMLButtonElement>(null);

  const [toolsOpen, setToolsOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [modelSelectorOpen, setModelSelectorOpen] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  // @attach Autocomplete state
  const [autocompleteOpen, setAutocompleteOpen] = useState(false);
  const [autocompleteQuery, setAutocompleteQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  // Shallow-compared subscription: actions are stable, so this re-renders only
  // when the `sources` slice actually changes.
  const { getDocumentSources, sources, getActiveConversation } = useWorkspaceStore(
    useShallow((s) => ({
      getDocumentSources: s.getDocumentSources,
      sources: s.sources,
      getActiveConversation: s.getActiveConversation,
    }))
  );

  // Strictly aggregate ONLY document sources belonging to the current workspace
  const candidateSources = useMemo(() => {
    const list: Array<{ id: string; title: string; type: string; size?: string }> = [];
    const seen = new Set<string>();
    const DOCUMENT_SOURCE_TYPES = new Set(['pdf', 'docx', 'xlsx', 'pptx', 'txt', 'md', 'note', 'image']);

    const pushIfDocSource = (src: { id: string; title: string; type: string; size?: string }) => {
      const normalizedType = (src.type || '').toLowerCase();
      if (normalizedType === 'url') return;
      if (normalizedType && !DOCUMENT_SOURCE_TYPES.has(normalizedType) && !normalizedType.startsWith('image/')) {
        // Still allow common document MIME fallbacks if any
        if (!/(pdf|word|document|sheet|presentation|text|markdown|csv)/i.test(normalizedType)) {
          return;
        }
      }
      const key = src.id || src.title.toLowerCase();
      const titleKey = src.title.toLowerCase();
      if (!seen.has(key) && !seen.has(titleKey)) {
        seen.add(key);
        seen.add(titleKey);
        list.push(src);
      }
    };

    const currentConv = workspaceId ? getActiveConversation(workspaceId) : undefined;
    for (const s of currentConv?.sources || []) {
      pushIfDocSource({ id: s.id, title: s.title, type: s.type, size: s.fileSize });
    }

    for (const s of workspaceSources || []) {
      pushIfDocSource({ id: s.id, title: s.title, type: s.type, size: s.fileSize });
    }

    const currentWorkspaceSources = workspaceId ? getDocumentSources(workspaceId) : [];
    for (const s of currentWorkspaceSources) {
      pushIfDocSource({ id: s.id, title: s.title, type: s.type, size: s.fileSize });
    }

    for (const s of sources) {
      if (workspaceId && s.workspaceId === workspaceId) {
        pushIfDocSource({ id: s.id, title: s.title, type: s.type, size: s.fileSize });
      }
    }

    return list;
  }, [workspaceId, workspaceSources, getDocumentSources, getActiveConversation, sources]);

  // Filter sources matching typed @attach query
  const filteredSources = useMemo(() => {
    if (!autocompleteQuery.trim()) return candidateSources.slice(0, 8);
    const q = autocompleteQuery.toLowerCase().trim();
    return candidateSources
      .filter((s) => s.title.toLowerCase().includes(q))
      .slice(0, 8);
  }, [candidateSources, autocompleteQuery]);

  // Auto-resize textarea height
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const newHeight = Math.min(el.scrollHeight, 140);
    el.style.height = `${Math.max(newHeight, 38)}px`;
  }, [input]);

  const handleInputChange = (val: string) => {
    onChangeInput(val);
    const cursor = textareaRef.current ? textareaRef.current.selectionStart : val.length;
    const textBefore = val.slice(0, cursor);

    // Trigger autocomplete only when @ starts at beginning or after whitespace (never inside email addresses)
    const match = textBefore.match(/(?:^|\s)(?:@attach\s*\(?"?|@)([a-zA-Z0-9_\-\.\s()]*)$/i);
    if (match) {
      setAutocompleteQuery(match[1] || '');
      setAutocompleteOpen(true);
      setHighlightedIndex(0);
    } else {
      setAutocompleteOpen(false);
    }
  };

  const selectSource = useCallback(
    (src: { id: string; title: string; type: string; size?: string }) => {
      const val = input;
      const cursor = textareaRef.current ? textareaRef.current.selectionStart : val.length;
      const textBefore = val.slice(0, cursor);
      const textAfter = val.slice(cursor);

      // Check if user specifically typed @attach or just @
      const isAttachSyntax = /(?:^|\s)@attach\s*\(?"?([a-zA-Z0-9_\-\.\s()]*)$/i.test(textBefore);
      const replacementToken = isAttachSyntax
        ? `@attach("${src.title}") `
        : src.title.includes(' ')
        ? `@attach("${src.title}") `
        : `@${src.title} `;

      const replacedBefore = textBefore.replace(
        /(^|\s)(?:@attach\s*\(?"?|@)([a-zA-Z0-9_\-\.\s()]*)$/i,
        `$1${replacementToken}`
      );
      const newVal = replacedBefore + textAfter;
      onChangeInput(newVal);
      setAutocompleteOpen(false);

      if (onMentionSelect) {
        onMentionSelect(src);
      }

      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          const newPos = replacedBefore.length;
          textareaRef.current.setSelectionRange(newPos, newPos);
        }
      }, 10);
    },
    [input, onChangeInput, onMentionSelect]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Autocomplete keyboard navigation
    if (autocompleteOpen && filteredSources.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % filteredSources.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev - 1 + filteredSources.length) % filteredSources.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        selectSource(filteredSources[highlightedIndex]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setAutocompleteOpen(false);
        return;
      }
    }

    if (e.key === 'Escape' && isEditingMessage && onCancelEditMessage) {
      e.preventDefault();
      onCancelEditMessage();
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isGenerating && !isUploadingFiles && (input.trim() || attachments.length > 0)) {
        onSend();
      }
    }
  };

  useEffect(() => {
    if (!isEditingMessage || !textareaRef.current) return;
    const ta = textareaRef.current;
    ta.focus();
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(180, Math.max(36, ta.scrollHeight))}px`;
    const end = ta.value.length;
    try {
      ta.setSelectionRange(end, end);
    } catch {}
  }, [isEditingMessage, input]);

  const activeToolsCount = [
    (toolAvailability?.internetSearch ?? true) && enabledTools.internetSearch,
    (toolAvailability?.imageGeneration ?? true) && enabledTools.imageGeneration,
    (toolAvailability?.chartsAndData ?? true) && enabledTools.chartsAndData,
  ].filter(Boolean).length;

  const currentModelMeta = currentModelId && currentProviderId
    ? getModelById(currentModelId, currentProviderId)
    : undefined;
  const modelDisplayName = currentModelMeta?.name || currentModelId?.replace(/^@cf\//, '').split('/').pop() || 'Select Model';

  const getSourceIcon = (type: string, name?: string) => {
    const t = (type || '').toLowerCase();
    const n = (name || '').toLowerCase();
    if (t.startsWith('image/') || t === 'image' || /\.(png|jpe?g|webp|gif|svg|bmp)$/i.test(n)) return ImageIcon;
    if (t === 'xlsx' || t.includes('spreadsheet') || t.includes('excel') || /\.(xlsx?|xlsm|ods|csv|tsv)$/i.test(n)) return FileSpreadsheet;
    if (t === 'pptx' || t.includes('presentation') || t.includes('powerpoint') || /\.(pptx?|pptm|ppsx|odp)$/i.test(n)) return Presentation;
    if (t === 'url') return Link2;
    if (/\.(json|jsonl|xml|yaml|yml|ipynb|py|js|jsx|ts|tsx|sql|html|htm|css|sh|ps1)$/i.test(n)) return FileCode2;
    return FileText;
  };

  const getSourceIconColor = (type: string, name?: string) => {
    const t = (type || '').toLowerCase();
    const n = (name || '').toLowerCase();
    if (t === 'pdf' || t === 'application/pdf' || n.endsWith('.pdf')) return 'text-rose-500';
    if (t === 'docx' || t.includes('word') || /\.(docx?|odt|rtf)$/i.test(n)) return 'text-blue-600';
    if (t === 'xlsx' || t.includes('spreadsheet') || t.includes('excel') || /\.(xlsx?|xlsm|ods|csv|tsv)$/i.test(n)) return 'text-emerald-600';
    if (t === 'pptx' || t.includes('presentation') || t.includes('powerpoint') || /\.(pptx?|pptm|ppsx|odp)$/i.test(n)) return 'text-amber-600';
    if (t.startsWith('image/') || t === 'image' || /\.(png|jpe?g|webp|gif|svg|bmp)$/i.test(n)) return 'text-purple-500';
    return 'text-[var(--primary)]';
  };

  const getFormatBadge = (type: string, name?: string) => {
    const ext = (name || '').split('.').pop()?.toUpperCase() || '';
    if (ext && ext.length <= 5 && ext !== (name || '').toUpperCase()) {
      return ext;
    }
    if (type.includes('pdf')) return 'PDF';
    if (type.startsWith('image/')) return 'IMG';
    return '';
  };

  return (
    <div
      onDragOver={(e) => {
        if (!onDropFiles) return;
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!onDropFiles) return;
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
      }}
      onDrop={(e) => {
        if (!onDropFiles) return;
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onDropFiles(e.dataTransfer.files);
        }
      }}
      className={`relative border-t border-[var(--border)] bg-[var(--surface)] p-3 shrink-0 transition-colors ${
        isDragOver ? 'bg-[var(--primary-light)]/40' : ''
      }`}
    >
      {/* Upload / Voice Status / Error Feedback */}
      {(isUploadingFiles || uploadError || voiceError) && (
        <div className="mb-2 space-y-1">
          {isUploadingFiles && (
            <div className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1 text-[11px] text-[var(--text-muted)]">
              <Loader2 className="h-3 w-3 animate-spin text-[var(--primary)]" />
              <span>Uploading &amp; parsing attached document(s)...</span>
            </div>
          )}
          {uploadError && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-600 dark:text-rose-400">
              <span className="flex items-center gap-1.5 truncate">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{uploadError}</span>
              </span>
              {onDismissUploadError && (
                <button type="button" onClick={onDismissUploadError} className="p-0.5 hover:opacity-80 cursor-pointer">
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
          {voiceError && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-600 dark:text-rose-400">
              <span className="flex items-center gap-1.5 truncate">
                <MicOff className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{voiceError}</span>
              </span>
              <button type="button" onClick={() => setVoiceError(null)} className="p-0.5 hover:opacity-80 cursor-pointer">
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Attached Source Chips — single side-by-side row, horizontally scrollable */}
      {attachments.length > 0 && (
        <div className="flex flex-nowrap items-center gap-1.5 mb-2 overflow-x-auto pb-0.5 shrink-0">
          {attachments.map((att) => {
            const Icon = getSourceIcon(att.type, att.name);
            const iconColor = getSourceIconColor(att.type, att.name);
            const badge = getFormatBadge(att.type, att.name);
            return (
              <div
                key={att.id}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-1 text-xs text-[var(--text)] animate-in fade-in duration-100 max-w-[235px]"
              >
                <Icon className={`h-3.5 w-3.5 shrink-0 ${iconColor}`} />
                {badge && (
                  <span className="rounded bg-[var(--accent)] px-1 py-0 text-[9px] font-mono font-semibold text-[var(--text-muted)] shrink-0">
                    {badge}
                  </span>
                )}
                <span className="truncate text-[11px] font-medium">{att.name}</span>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  className="p-0.5 rounded text-[var(--text-muted)] hover:text-rose-500 hover:bg-[var(--accent)] shrink-0 cursor-pointer"
                  title="Remove attachment"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* @attach Source Mention Autocomplete Dropdown (strictly current workspace document sources) */}
      {autocompleteOpen && (
        <div className="absolute bottom-full left-3 mb-2 z-50 w-80 max-h-60 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-2xl animate-in fade-in slide-in-from-bottom-2 duration-100 select-none text-xs">
          <div className="flex items-center justify-between px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)] mb-1">
            <span className="flex items-center gap-1">
              <AtSign className="h-3 w-3 text-[var(--primary)]" />
              <span>Workspace Document Sources (@)</span>
            </span>
            <span className="text-[9px] opacity-70">↑↓ Enter</span>
          </div>

          {filteredSources.length > 0 ? (
            <div className="space-y-0.5">
              {filteredSources.map((src, index) => {
                const Icon = getSourceIcon(src.type);
                const isSelected = index === highlightedIndex;

                return (
                  <button
                    key={`${src.id}-${index}`}
                    type="button"
                    onClick={() => selectSource(src)}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors cursor-pointer min-h-[32px] ${
                      isSelected
                        ? 'bg-[var(--accent)] text-[var(--primary)] font-medium'
                        : 'text-[var(--text)] hover:bg-[var(--accent)]/60'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className="h-3.5 w-3.5 text-[var(--primary)] shrink-0" />
                      <span className="truncate text-xs">{src.title}</span>
                    </div>
                    {src.size && (
                      <span className="text-[10px] text-[var(--text-muted)] shrink-0 font-mono">
                        {src.size}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="px-2.5 py-3 text-center text-[11px] text-[var(--text-muted)]">
              {candidateSources.length === 0
                ? 'No documents in Sources for this workspace yet. Upload one via Attach.'
                : `No document source matching "${autocompleteQuery.trim()}".`}
            </div>
          )}
        </div>
      )}

      {/* Input Form Box */}
      <div
        className={`relative flex flex-col rounded-2xl border bg-[var(--surface-elevated)] focus-within:border-[var(--primary)] focus-within:ring-1 focus-within:ring-[var(--primary)]/20 shadow-xs transition-all ${
          isEditingMessage ? 'border-[var(--primary)]/70 ring-1 ring-[var(--primary)]/20' : 'border-[var(--border)]'
        }`}
      >
        {isEditingMessage && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--accent)]/40 rounded-t-2xl text-[11px]">
            <span className="flex items-center gap-1.5 font-medium text-[var(--primary)] truncate">
              <Pencil className="h-3 w-3 shrink-0" />
              <span>Editing message — replaces &amp; reruns from here</span>
            </span>
            {onCancelEditMessage && (
              <button
                type="button"
                onClick={onCancelEditMessage}
                className="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] transition-colors shrink-0 cursor-pointer"
                title="Cancel edit (Esc)"
              >
                <X className="h-3 w-3" />
                <span>Cancel</span>
              </button>
            )}
          </div>
        )}

        {/* Multiline Textarea */}
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => handleInputChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask Docium AI anything or type @ to reference a workspace file..."
          rows={1}
          className="w-full resize-none bg-transparent px-3.5 pt-2.5 pb-1 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none leading-relaxed"
        />

        {/* Action Controls Bar */}
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
          {/* Left Controls: Live Voice Line Spectrum while Recording, otherwise Attach, Tools & Model Selector */}
          {isRecording ? (
            <div className="flex flex-1 min-w-0 items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1">
              <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
              <div className="flex flex-1 items-center gap-[3px] h-4 overflow-hidden" aria-label="Voice input spectrum">
                {voiceBars.map((level, idx) => (
                  <span
                    key={idx}
                    style={{ height: `${Math.round(level * 16)}px` }}
                    className="flex-1 max-w-[3px] min-w-[2px] rounded-full bg-rose-500 transition-[height] duration-75"
                  />
                ))}
              </div>
              <span className="text-[11px] font-medium text-rose-600 dark:text-rose-400 shrink-0">Listening...</span>
            </div>
          ) : (
            <div className="flex items-center gap-1 relative min-w-0">
              {/* Attach Control */}
              <div className="relative">
                <button
                  ref={attachButtonRef}
                  type="button"
                  onClick={() => {
                    setAttachOpen(!attachOpen);
                    setToolsOpen(false);
                    setModelSelectorOpen(false);
                  }}
                  className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    attachOpen || enabledIntegrations?.github || enabledIntegrations?.gdrive
                      ? 'bg-[var(--accent)] text-[var(--primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]'
                  }`}
                  title="Attach files, links, or integrations"
                >
                  <Paperclip className="h-3.5 w-3.5" />
                  <span className="text-[11px]">Attach</span>
                  {(enabledIntegrations?.github || enabledIntegrations?.gdrive) && (
                    <span className="rounded-full bg-[var(--primary)] text-white text-[9px] px-1 font-mono font-bold">
                      {(enabledIntegrations?.github ? 1 : 0) + (enabledIntegrations?.gdrive ? 1 : 0)}
                    </span>
                  )}
                </button>

                <AttachMenu
                  isOpen={attachOpen}
                  onClose={() => setAttachOpen(false)}
                  anchorRef={attachButtonRef}
                  onTriggerFilePicker={onTriggerFileUpload}
                  onAddUrlSource={onAddUrlSource}
                  enabledIntegrations={enabledIntegrations}
                  integrationStatus={integrationStatus}
                  onToggleIntegration={onToggleIntegration}
                />
              </div>

              {/* Tools Menu Toggle Control */}
              <div className="relative">
                <button
                  ref={toolsButtonRef}
                  type="button"
                  onClick={() => {
                    setToolsOpen(!toolsOpen);
                    setAttachOpen(false);
                    setModelSelectorOpen(false);
                  }}
                  className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    toolsOpen || activeToolsCount > 0
                      ? 'bg-[var(--accent)] text-[var(--primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]'
                  }`}
                  title="Manage AI capabilities"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span className="text-[11px]">Tools</span>
                  {activeToolsCount > 0 && (
                    <span className="rounded-full bg-[var(--primary)] text-white text-[9px] px-1 font-mono font-bold">
                      {activeToolsCount}
                    </span>
                  )}
                </button>

                <ToolsPopover
                  isOpen={toolsOpen}
                  onClose={() => setToolsOpen(false)}
                  anchorRef={toolsButtonRef}
                  enabledTools={enabledTools}
                  toolAvailability={toolAvailability}
                  onToggleTool={onToggleTool}
                />
              </div>

              {/* Model Selector Control */}
              {currentProviderId && currentModelId && onSelectModel && (
                <div className="relative flex items-center">
                  <button
                    ref={modelButtonRef}
                    type="button"
                    onClick={() => {
                      setModelSelectorOpen(!modelSelectorOpen);
                      setAttachOpen(false);
                      setToolsOpen(false);
                    }}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer shrink-0 ${
                      modelSelectorOpen
                        ? 'bg-[var(--accent)] text-[var(--primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]'
                    }`}
                    title={`AI Model: ${modelDisplayName} (${currentProviderId}) - Click to switch`}
                    aria-label={`Select AI Model: current model is ${modelDisplayName}`}
                  >
                    <ProviderLogo providerId={currentProviderId} size={15} />
                  </button>

                  <ModelSelectorPopover
                    isOpen={modelSelectorOpen}
                    onClose={() => setModelSelectorOpen(false)}
                    anchorRef={modelButtonRef}
                    currentProviderId={currentProviderId}
                    currentModelId={currentModelId}
                    onSelectModel={onSelectModel}
                  />
                </div>
              )}
            </div>
          )}

          {/* Right Control: Voice Input + Upward Arrow Send / Stop Button */}
          <div className="flex items-center gap-1.5 shrink-0">
            {!isGenerating && (
              <button
                type="button"
                onClick={() => {
                  if (isRecording) {
                    stopVoiceRecording();
                  } else {
                    void startVoiceRecording();
                  }
                }}
                className={`flex h-7 w-7 items-center justify-center rounded-full transition-all cursor-pointer ${
                  isRecording
                    ? 'bg-rose-500 text-white shadow-xs animate-pulse'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]'
                }`}
                title={isRecording ? 'Stop voice input' : 'Voice input'}
                aria-label={isRecording ? 'Stop voice input' : 'Start voice input'}
              >
                {isRecording ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              </button>
            )}

            {isGenerating ? (
              <button
                type="button"
                onClick={onStop}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-rose-500 text-white hover:bg-rose-600 transition-colors cursor-pointer shadow-xs"
                title="Stop generation"
              >
                <Square className="h-3 w-3 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (isRecording) stopVoiceRecording();
                  onSend();
                }}
                disabled={isUploadingFiles || (!input.trim() && attachments.length === 0)}
                className={`flex h-7 w-7 items-center justify-center rounded-full transition-all shadow-xs cursor-pointer ${
                  !isUploadingFiles && (input.trim() || attachments.length > 0)
                    ? 'bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)]'
                    : 'bg-[var(--border)] text-[var(--text-muted)] opacity-50 cursor-not-allowed'
                }`}
                title={isUploadingFiles ? 'Waiting for file upload...' : 'Send message'}
              >
                <ArrowUp className="h-4 w-4 stroke-[2.5]" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
