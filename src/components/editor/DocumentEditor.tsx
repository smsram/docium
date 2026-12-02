'use client';

import React, { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import { Minimize2 } from 'lucide-react';
import { useEditor } from '@tiptap/react';
import { undoDepth, closeHistory } from '@tiptap/pm/history';
import StarterKit from '@tiptap/starter-kit';
import { TableRow } from '@tiptap/extension-table-row';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import { TextStyle } from '@tiptap/extension-text-style';
import { Color } from '@tiptap/extension-color';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';

import { useWorkspaceStore } from '@/lib/store';
import {
  DocumentPageSize,
  DocumentOrientation,
  MarginPreset,
  DocumentMargins,
  DocumentComment,
  DocumentVersionSnapshot,
  DocumentCitation,
  AiPanelMode,
  ActiveDocumentHeading,
  ActiveDocumentSelectionContext,
  ActiveDocumentContext,
} from '@/lib/types';

// Custom extensions
import {
  PageBreak,
  SectionBreak,
  Callout,
  FontSize,
  FontFamily,
  LineHeight,
  Subscript,
  Superscript,
  ShapeNode,
  ShapeType,
  TextBox,
  ResizableImage,
  CustomTable,
  CustomTableCell,
  CustomTableHeader,
  CustomBlockquote,
  CustomCodeBlock,
  Indent,
  EquationNode,
  InlineEquationNode,
  FindReplaceHighlight,
} from './extensions';

// Subcomponents
import { DocumentTopBar } from './DocumentTopBar';
import { RibbonContainer } from './ribbon/RibbonContainer';
import { DocumentRuler, VerticalRuler } from './ruler/DocumentRuler';
import { PaginatedCanvas } from './canvas/PaginatedCanvas';
import { DocumentOutline } from './DocumentOutline';
import { CommentsSidebar } from './comments/CommentsSidebar';
import { WorkspaceAI } from '@/components/workspace/WorkspaceAI';
import { ContextMenu, ContextMenuState } from './context-menu/ContextMenu';

// Modals
import { PageSetupModal } from './modals/PageSetupModal';
import { DocumentStatsModal } from './modals/DocumentStatsModal';
import { CitationModal } from './modals/CitationModal';
import { LinkModal } from './modals/LinkModal';
import { VersionHistoryModal } from './modals/VersionHistoryModal';
import { ChartModal } from './modals/ChartModal';
import { DrawingModal } from './modals/DrawingModal';
import { EquationModal } from './modals/EquationModal';

// Utilities
import {
  calculatePageDimensions,
  getResolvedMargins,
} from './utils/pageMetrics';
import { convertMarkdownToDocumentHtml } from './utils/markdownToHtml';
import { editorRegistry } from '@/lib/editor/editorRegistry';
import { mergeSplitHtmlTables } from '@/lib/editor/shadowDocEngine';
import {
  exportToDocx,
  exportToMarkdown,
  exportToHtml,
  exportToPlainText,
} from './utils/exportDocx';
import { exportToPdf, triggerPrintPdf } from './utils/exportPdf';
import { parseImportedFile } from './utils/importDocx';
import { showAppAlert } from '@/components/ui/AppDialog';

interface DocumentEditorProps {
  documentId: string;
  showBackToHome?: boolean;
}

export function DocumentEditor({ documentId, showBackToHome = false }: DocumentEditorProps) {
  // Scoped store subscriptions to prevent re-renders on chat streaming
  const doc = useWorkspaceStore(
    useCallback((s) => s.documents.find((d) => d.id === documentId), [documentId])
  );
  const updateDocument = useWorkspaceStore((s) => s.updateDocument);
  const toggleStar = useWorkspaceStore((s) => s.toggleStar);
  const outlinePanelOpen = useWorkspaceStore((s) => s.outlinePanelOpen);
  const setOutlinePanelOpen = useWorkspaceStore((s) => s.setOutlinePanelOpen);
  const getAiPanelState = useWorkspaceStore((s) => s.getAiPanelState);
  const updateAiPanelState = useWorkspaceStore((s) => s.updateAiPanelState);
  const aiPanelForDoc = useWorkspaceStore((s) => s.aiPanelState?.[documentId]);
  const userProfile = useWorkspaceStore((s) => s.userProfile);

  // Document metadata state
  const [title, setTitle] = useState(doc?.title || 'Untitled Document');
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [exportingLabel, setExportingLabel] = useState<string | null>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Page layout state
  const [pageSize, setPageSize] = useState<DocumentPageSize>(doc?.pageSize || 'A4');
  const [orientation, setOrientation] = useState<DocumentOrientation>(doc?.orientation || 'portrait');
  const [marginPreset, setMarginPreset] = useState<MarginPreset>(doc?.marginPreset || 'normal');
  const [margins, setMargins] = useState<DocumentMargins>(
    getResolvedMargins(doc?.margins, doc?.marginPreset)
  );
  const [columns, setColumns] = useState<1 | 2 | 3>(doc?.columns || 1);
  const [headerText, setHeaderText] = useState(doc?.headerText || '');
  const [footerText, setFooterText] = useState(doc?.footerText || '');
  const [headerAlign, setHeaderAlign] = useState<'left' | 'center' | 'right'>(doc?.headerAlign || 'left');
  const [footerAlign, setFooterAlign] = useState<'left' | 'center' | 'right'>(doc?.footerAlign || 'left');
  const [firstPageHeaderText, setFirstPageHeaderText] = useState(doc?.firstPageHeaderText || '');
  const [firstPageFooterText, setFirstPageFooterText] = useState(doc?.firstPageFooterText || '');
  const [showHeaderLine, setShowHeaderLine] = useState(doc?.showHeaderLine ?? false);
  const [showFooterLine, setShowFooterLine] = useState(doc?.showFooterLine ?? false);
  const [showPageNumbers, setShowPageNumbers] = useState(doc?.showPageNumbers ?? false);
  const [pageNumberPosition, setPageNumberPosition] = useState<'bottom-center' | 'bottom-right' | 'top-right'>(
    doc?.pageNumberPosition || 'bottom-right'
  );
  const [differentFirstPage, setDifferentFirstPage] = useState(doc?.differentFirstPage ?? false);
  const [watermarkText, setWatermarkText] = useState(doc?.watermarkText || '');
  const [pageColor, setPageColor] = useState(doc?.pageColor || '#FFFFFF');
  const [pageBorder, setPageBorder] = useState<'none' | 'box' | 'shadow' | 'double' | 'accent'>(
    doc?.pageBorder || 'none'
  );
  const [pageBorderColor, setPageBorderColor] = useState(doc?.pageBorderColor || '#1e293b');
  const [pageBorderWidth, setPageBorderWidth] = useState(doc?.pageBorderWidth || 1);
  const [pageBorderOffset, setPageBorderOffset] = useState<'edge' | 'margin' | 'wide'>(
    doc?.pageBorderOffset || 'edge'
  );

  // Review & Comments state
  const [comments, setComments] = useState<DocumentComment[]>(doc?.comments || []);
  const [commentsSidebarOpen, setCommentsSidebarOpen] = useState(false);
  const [suggestingMode, setSuggestingMode] = useState(false);
  const [spellCheckEnabled, setSpellCheckEnabled] = useState(
    () => useWorkspaceStore.getState().generalSettings?.spellCheckByDefault ?? true
  );

  // Version History & Citations state
  const [versionHistory, setVersionHistory] = useState<DocumentVersionSnapshot[]>(
    doc?.versionHistory || []
  );
  const versionHistoryRef = useRef<DocumentVersionSnapshot[]>(doc?.versionHistory || []);
  versionHistoryRef.current = versionHistory;
  const lastAutoSnapshotRef = useRef<{ time: number; wordCount: number; htmlLen: number }>({
    time: Date.now(),
    wordCount: doc?.wordCount || 0,
    htmlLen: (doc?.content || '').length,
  });
  const [citations, setCitations] = useState<DocumentCitation[]>(doc?.citations || []);

  // View state
  const [zoomLevel, setZoomLevel] = useState(100);
  const [isPaginatedView, setIsPaginatedView] = useState(true);
  const [showRuler, setShowRuler] = useState(true);
  const [showFormattingMarks, setShowFormattingMarks] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState(false);

  // Focus Mode Memory and Toggling (matches Sheets & Slides: hides chrome while keeping AI chat available/toggleable)
  const savedStateBeforeFocusRef = useRef<{
    outline: boolean;
    comments: boolean;
  } | null>(null);

  const handleToggleFocusMode = useCallback((target?: boolean) => {
    const next = target !== undefined ? target : !isFocusMode;
    if (next === isFocusMode) return;

    setIsFocusMode(next);

    if (next) {
      savedStateBeforeFocusRef.current = {
        outline: outlinePanelOpen,
        comments: commentsSidebarOpen,
      };
      setOutlinePanelOpen(false);
      setCommentsSidebarOpen(false);
    } else if (savedStateBeforeFocusRef.current) {
      setOutlinePanelOpen(savedStateBeforeFocusRef.current.outline);
      setCommentsSidebarOpen(savedStateBeforeFocusRef.current.comments);
    }
  }, [isFocusMode, outlinePanelOpen, commentsSidebarOpen, setOutlinePanelOpen]);

  // Global keyboard shortcuts: Focus Mode, Find & Replace (Ctrl+F), Unified Undo/Redo
  const [formatPainterActive, setFormatPainterActive] = useState(false);
  const [copiedFormatting, setCopiedFormatting] = useState<{
    marks: Record<string, Record<string, unknown>>;
    blockAttrs?: { textAlign?: string | null; lineHeight?: string | null };
  } | null>(null);

  type LayoutSnapshot = {
    pageSize: DocumentPageSize;
    orientation: DocumentOrientation;
    marginPreset: MarginPreset;
    margins: DocumentMargins;
    columns: 1 | 2 | 3;
    headerText: string;
    footerText: string;
    headerAlign: 'left' | 'center' | 'right';
    footerAlign: 'left' | 'center' | 'right';
    firstPageHeaderText: string;
    firstPageFooterText: string;
    showHeaderLine: boolean;
    showFooterLine: boolean;
    showPageNumbers: boolean;
    pageNumberPosition: 'bottom-center' | 'bottom-right' | 'top-right';
    differentFirstPage: boolean;
    watermarkText: string;
    pageColor: string;
    pageBorder: 'none' | 'box' | 'shadow' | 'double' | 'accent';
    pageBorderColor: string;
    pageBorderWidth: number;
    pageBorderOffset: 'edge' | 'margin' | 'wide';
  };
  type DocHistoryEntry =
    | { kind: 'content' }
    | { kind: 'layout'; before: LayoutSnapshot; after: LayoutSnapshot; groupKey?: string; ts: number }
    | {
        kind: 'ai_batch';
        beforeHtml: string;
        afterHtml: string;
        beforeLayout: LayoutSnapshot;
        afterLayout: LayoutSnapshot;
      };
  const docUndoRef = useRef<DocHistoryEntry[]>([]);
  const docRedoRef = useRef<DocHistoryEntry[]>([]);
  const isReplayingHistoryRef = useRef(false);
  const prevUndoDepthRef = useRef(0);
  const editorInstanceRef = useRef<ReturnType<typeof useEditor>>(null);
  const aiBatchStartRef = useRef<{ beforeHtml: string; beforeLayout: LayoutSnapshot } | null>(null);
  const [layoutHistoryTick, setLayoutHistoryTick] = useState(0);

  const captureLayoutSnapshot = useCallback(
    (): LayoutSnapshot => ({
      pageSize,
      orientation,
      marginPreset,
      margins,
      columns,
      headerText,
      footerText,
      headerAlign,
      footerAlign,
      firstPageHeaderText,
      firstPageFooterText,
      showHeaderLine,
      showFooterLine,
      showPageNumbers,
      pageNumberPosition,
      differentFirstPage,
      watermarkText,
      pageColor,
      pageBorder,
      pageBorderColor,
      pageBorderWidth,
      pageBorderOffset,
    }),
    [
      pageSize,
      orientation,
      marginPreset,
      margins,
      columns,
      headerText,
      footerText,
      headerAlign,
      footerAlign,
      firstPageHeaderText,
      firstPageFooterText,
      showHeaderLine,
      showFooterLine,
      showPageNumbers,
      pageNumberPosition,
      differentFirstPage,
      watermarkText,
      pageColor,
      pageBorder,
      pageBorderColor,
      pageBorderWidth,
      pageBorderOffset,
    ]
  );

  const applyLayoutSnapshot = useCallback(
    (snap: LayoutSnapshot) => {
      setPageSize(snap.pageSize);
      setOrientation(snap.orientation);
      setMarginPreset(snap.marginPreset);
      setMargins(snap.margins);
      setColumns(snap.columns);
      setHeaderText(snap.headerText);
      setFooterText(snap.footerText);
      setHeaderAlign(snap.headerAlign);
      setFooterAlign(snap.footerAlign);
      setFirstPageHeaderText(snap.firstPageHeaderText);
      setFirstPageFooterText(snap.firstPageFooterText);
      setShowHeaderLine(snap.showHeaderLine);
      setShowFooterLine(snap.showFooterLine);
      setShowPageNumbers(snap.showPageNumbers);
      setPageNumberPosition(snap.pageNumberPosition);
      setDifferentFirstPage(snap.differentFirstPage);
      setWatermarkText(snap.watermarkText);
      setPageColor(snap.pageColor);
      setPageBorder(snap.pageBorder);
      setPageBorderColor(snap.pageBorderColor);
      setPageBorderWidth(snap.pageBorderWidth);
      setPageBorderOffset(snap.pageBorderOffset);
      updateDocument(documentId, snap);
    },
    [documentId, updateDocument]
  );

  const captureLayoutSnapshotRef = useRef(captureLayoutSnapshot);
  captureLayoutSnapshotRef.current = captureLayoutSnapshot;
  const applyLayoutSnapshotRef = useRef(applyLayoutSnapshot);
  applyLayoutSnapshotRef.current = applyLayoutSnapshot;

  const updateLayoutWithUndo = useCallback(
    (patch: Partial<LayoutSnapshot>, groupKey?: string) => {
      const before = captureLayoutSnapshot();
      const after: LayoutSnapshot = { ...before, ...patch };
      applyLayoutSnapshot(after);

      if (!editorRegistry.isInAiBatch(documentId) && !isReplayingHistoryRef.current) {
        const now = performance.now();
        const top = docUndoRef.current[docUndoRef.current.length - 1];
        if (groupKey && top?.kind === 'layout' && top.groupKey === groupKey && now - top.ts < 450) {
          top.after = after;
          top.ts = now;
        } else {
          docUndoRef.current.push({ kind: 'layout', before, after, groupKey, ts: now });
          if (docUndoRef.current.length > 60) docUndoRef.current.shift();
        }
        docRedoRef.current = [];
        setLayoutHistoryTick((t) => t + 1);
        const ed = editorInstanceRef.current;
        if (ed && !ed.isDestroyed && ed.view) {
          try {
            ed.view.dispatch(closeHistory(ed.state.tr));
            prevUndoDepthRef.current = undoDepth(ed.state);
          } catch {
            // non-fatal
          }
        }
      }
    },
    [captureLayoutSnapshot, applyLayoutSnapshot, documentId]
  );

  // Modals state
  const [pageSetupModalOpen, setPageSetupModalOpen] = useState(false);
  const [statsModalOpen, setStatsModalOpen] = useState(false);
  const [citationModalOpen, setCitationModalOpen] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [versionHistoryModalOpen, setVersionHistoryModalOpen] = useState(false);
  const [chartModalOpen, setChartModalOpen] = useState(false);
  const [drawingModalOpen, setDrawingModalOpen] = useState(false);
  const [equationModalOpen, setEquationModalOpen] = useState(false);

  // Context Menu State
  const [contextMenuState, setContextMenuState] = useState<ContextMenuState>({
    isOpen: false,
    x: 0,
    y: 0,
    type: 'canvas',
  });

  // Synchronize title if changed externally or after async hydration
  const [prevDocTitle, setPrevDocTitle] = useState(doc?.title);
  if (doc?.title !== undefined && doc.title !== prevDocTitle) {
    setPrevDocTitle(doc.title);
    setTitle(doc.title);
  }

  // Tiptap Editor instance
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        blockquote: false,
        codeBlock: false,
        heading: { levels: [1, 2, 3, 4, 5, 6] },
        link: {
          openOnClick: false,
        },
      }),
      CustomBlockquote,
      CustomCodeBlock,
      CustomTable.configure({
        resizable: true,
        handleWidth: 6,
        cellMinWidth: 40,
      }),
      TableRow,
      CustomTableHeader,
      CustomTableCell,
      TextStyle,
      Color,
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      Highlight.configure({ multicolor: true }),
      ResizableImage.configure({
        allowBase64: true,
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
      // Custom Word / Google Docs extensions
      PageBreak,
      SectionBreak,
      Callout,
      FontSize,
      FontFamily,
      LineHeight,
      Indent,
      Subscript,
      Superscript,
      ShapeNode,
      TextBox,
      EquationNode,
      InlineEquationNode,
      FindReplaceHighlight,
    ],
    content: doc?.contentJson || (doc?.content !== undefined ? doc.content : '<p></p>'),
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: 'tiptap focus:outline-none min-h-[500px]',
        spellcheck: spellCheckEnabled ? 'true' : 'false',
      },
      handleDOMEvents: {
        mouseup: (view) => {
          if (!formatPainterActive || !copiedFormatting) return false;
          const { state, dispatch } = view;
          const { from, to, empty } = state.selection;
          let targetFrom = from;
          let targetTo = to;

          if (empty) {
            // Single click: find word boundaries around cursor
            const $pos = state.doc.resolve(from);
            const parentText = $pos.parent.textContent;
            const offsetInParent = $pos.parentOffset;
            let startWord = offsetInParent;
            let endWord = offsetInParent;
            while (startWord > 0 && !/\s/.test(parentText[startWord - 1])) startWord--;
            while (endWord < parentText.length && !/\s/.test(parentText[endWord])) endWord++;
            const blockStart = $pos.start();
            targetFrom = blockStart + startWord;
            targetTo = blockStart + endWord;
          }

          const tr = state.tr;
          if (targetTo > targetFrom) {
            // Clear all existing inline marks first so formatting matches cleanly
            Object.values(state.schema.marks).forEach((markType) => {
              tr.removeMark(targetFrom, targetTo, markType);
            });
            Object.entries(copiedFormatting.marks).forEach(([markName, markAttrs]) => {
              const markType = state.schema.marks[markName];
              if (markType) {
                tr.addMark(targetFrom, targetTo, markType.create(markAttrs));
              }
            });
          }

          if (copiedFormatting.blockAttrs) {
            const { textAlign, lineHeight } = copiedFormatting.blockAttrs;
            state.doc.nodesBetween(from, to, (node, pos) => {
              if (node.type.name === 'paragraph' || node.type.name === 'heading') {
                tr.setNodeMarkup(pos, undefined, {
                  ...node.attrs,
                  ...(textAlign !== undefined ? { textAlign } : {}),
                  ...(lineHeight !== undefined ? { lineHeight } : {}),
                });
              }
            });
          }

          dispatch(tr);
          setFormatPainterActive(false);
          setCopiedFormatting(null);
          return false;
        },
      },
    },
    onUpdate: ({ editor: activeEd }) => {
      setSaveStatus('saving');
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);

      debounceTimerRef.current = setTimeout(() => {
        if (!activeEd || activeEd.isDestroyed || !activeEd.view) return;
        let html = '';
        let json: Record<string, unknown> = {};
        let text = '';
        try {
          html = activeEd.getHTML();
          json = activeEd.getJSON() as Record<string, unknown>;
          text = activeEd.getText();
        } catch {
          return;
        }
        const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
        const characterCount = text.length;
        const readingTime = Math.max(1, Math.ceil(wordCount / 200));

        // Record automatic Version History snapshot on meaningful milestones (>= 30 words changed
        // or every 2 minutes of edits with non-trivial diff) while keeping named versions intact.
        const nowMs = Date.now();
        const prevMeta = lastAutoSnapshotRef.current;
        const wordDelta = Math.abs(wordCount - prevMeta.wordCount);
        const charDelta = Math.abs(html.length - prevMeta.htmlLen);
        let nextVersions = versionHistoryRef.current;
        if (
          html.trim() &&
          (wordDelta >= 30 ||
            (nowMs - prevMeta.time >= 120_000 && charDelta >= 40) ||
            (nextVersions.length === 0 && (wordCount >= 5 || charDelta >= 30)))
        ) {
          const cleanHtmlForSnap = mergeSplitHtmlTables(html);
          const autoSnap: DocumentVersionSnapshot = {
            id: `ver-auto-${nowMs}`,
            title: nextVersions.length === 0 ? 'Initial version' : `Auto-save (${new Date(nowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
            timestamp: new Date(nowMs).toISOString(),
            wordCount,
            content: cleanHtmlForSnap,
            contentJson: json,
            isNamed: false,
          };
          const named = nextVersions.filter((v) => v.isNamed);
          const autos = [autoSnap, ...nextVersions.filter((v) => !v.isNamed)].slice(0, 20);
          nextVersions = [...named, ...autos].sort(
            (a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)
          );
          versionHistoryRef.current = nextVersions;
          setVersionHistory(nextVersions);
          lastAutoSnapshotRef.current = { time: nowMs, wordCount, htmlLen: html.length };
        }

        updateDocument(documentId, {
          content: html,
          contentJson: json,
          wordCount,
          characterCount,
          readingTime,
          versionHistory: nextVersions,
        });

        setSaveStatus('saved');
      }, 700);
    },
    onTransaction: ({ editor: activeEd, transaction }) => {
      if (isReplayingHistoryRef.current) return;
      if (editorRegistry.isInAiBatch(documentId)) return;
      if (!transaction.docChanged || transaction.getMeta('addToHistory') === false) return;
      const newDepth = undoDepth(activeEd.state);
      if (newDepth > prevUndoDepthRef.current) {
        const diff = newDepth - prevUndoDepthRef.current;
        for (let i = 0; i < diff; i++) {
          docUndoRef.current.push({ kind: 'content' });
        }
        if (docUndoRef.current.length > 80) docUndoRef.current.splice(0, docUndoRef.current.length - 80);
        docRedoRef.current = [];
        setLayoutHistoryTick((t) => t + 1);
      }
      prevUndoDepthRef.current = newDepth;
    },
  });

  editorInstanceRef.current = editor;

  useEffect(() => {
    if (!documentId) return;
    return editorRegistry.subscribeAiBatch(documentId, (phase) => {
      const ed = editorInstanceRef.current;
      if (phase === 'begin') {
        aiBatchStartRef.current = {
          beforeHtml: ed && !ed.isDestroyed ? ed.getHTML() : doc?.content || '<p></p>',
          beforeLayout: captureLayoutSnapshotRef.current(),
        };
      } else if (phase === 'end' && aiBatchStartRef.current) {
        const startSnap = aiBatchStartRef.current;
        aiBatchStartRef.current = null;
        const afterHtml = ed && !ed.isDestroyed ? ed.getHTML() : doc?.content || '<p></p>';
        const afterLayout = captureLayoutSnapshotRef.current();
        const htmlChanged = afterHtml !== startSnap.beforeHtml;
        const layoutChanged = JSON.stringify(afterLayout) !== JSON.stringify(startSnap.beforeLayout);
        if (htmlChanged || layoutChanged) {
          // Remove any fragmented steps that may have snuck in during this batch
          if (ed && !ed.isDestroyed && ed.view) {
            try {
              ed.view.dispatch(closeHistory(ed.state.tr));
              prevUndoDepthRef.current = undoDepth(ed.state);
            } catch {
              // non-fatal
            }
          }
          docUndoRef.current.push({
            kind: 'ai_batch',
            beforeHtml: startSnap.beforeHtml,
            afterHtml,
            beforeLayout: startSnap.beforeLayout,
            afterLayout,
          });
          if (docUndoRef.current.length > 80) docUndoRef.current.shift();
          docRedoRef.current = [];
          setLayoutHistoryTick((t) => t + 1);
        }
      }
    });
  }, [documentId, doc?.content]);

  // Clean up debounce timer on unmount to prevent null editor.view crash
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, []);

  const handleUnifiedUndo = useCallback(() => {
    if (docUndoRef.current.length === 0) {
      if (editor && !editor.isDestroyed && editor.can().undo()) {
        isReplayingHistoryRef.current = true;
        try {
          editor.chain().focus().undo().run();
          prevUndoDepthRef.current = undoDepth(editor.state);
        } finally {
          isReplayingHistoryRef.current = false;
        }
      }
      return;
    }

    const entry = docUndoRef.current.pop()!;
    isReplayingHistoryRef.current = true;
    try {
      if (entry.kind === 'content') {
        if (editor && !editor.isDestroyed && editor.can().undo()) {
          editor.chain().focus().undo().run();
          prevUndoDepthRef.current = undoDepth(editor.state);
          docRedoRef.current.push({ kind: 'content' });
        }
      } else if (entry.kind === 'layout') {
        applyLayoutSnapshot(entry.before);
        docRedoRef.current.push(entry);
      } else if (entry.kind === 'ai_batch') {
        if (editor && !editor.isDestroyed) {
          editor.chain().setMeta('addToHistory', false).setContent(entry.beforeHtml).run();
          prevUndoDepthRef.current = undoDepth(editor.state);
        }
        applyLayoutSnapshot(entry.beforeLayout);
        docRedoRef.current.push(entry);
      }
      setLayoutHistoryTick((t) => t + 1);
    } finally {
      isReplayingHistoryRef.current = false;
    }
  }, [editor, applyLayoutSnapshot]);

  const handleUnifiedRedo = useCallback(() => {
    if (docRedoRef.current.length === 0) {
      if (editor && !editor.isDestroyed && editor.can().redo()) {
        isReplayingHistoryRef.current = true;
        try {
          editor.chain().focus().redo().run();
          prevUndoDepthRef.current = undoDepth(editor.state);
        } finally {
          isReplayingHistoryRef.current = false;
        }
      }
      return;
    }

    const entry = docRedoRef.current.pop()!;
    isReplayingHistoryRef.current = true;
    try {
      if (entry.kind === 'content') {
        if (editor && !editor.isDestroyed && editor.can().redo()) {
          editor.chain().focus().redo().run();
          prevUndoDepthRef.current = undoDepth(editor.state);
          docUndoRef.current.push({ kind: 'content' });
        }
      } else if (entry.kind === 'layout') {
        applyLayoutSnapshot(entry.after);
        docUndoRef.current.push(entry);
      } else if (entry.kind === 'ai_batch') {
        if (editor && !editor.isDestroyed) {
          editor.chain().setMeta('addToHistory', false).setContent(entry.afterHtml).run();
          prevUndoDepthRef.current = undoDepth(editor.state);
        }
        applyLayoutSnapshot(entry.afterLayout);
        docUndoRef.current.push(entry);
      }
      setLayoutHistoryTick((t) => t + 1);
    } finally {
      isReplayingHistoryRef.current = false;
    }
  }, [editor, applyLayoutSnapshot]);

  // Global keyboard shortcuts (capture phase so Ctrl+Z/Y always respect unified content+layout chronology)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const target = e.target as HTMLElement | null;
      const isExternalEditable = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.closest?.('.workspace-ai-panel') ||
            (target.isContentEditable && !editor?.view?.dom?.contains(target)))
      );

      if (e.key === 'Escape' && isFocusMode) {
        e.preventDefault();
        handleToggleFocusMode(false);
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        handleToggleFocusMode();
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === 'f') {
        if (isExternalEditable) return;
        e.preventDefault();
        if (isFocusMode) handleToggleFocusMode(false);
        window.dispatchEvent(new CustomEvent('docium:open-find-replace'));
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === 'z') {
        if (isExternalEditable) return;
        if (docUndoRef.current.length > 0 || editor?.can().undo()) {
          e.preventDefault();
          e.stopPropagation();
          handleUnifiedUndo();
        }
      } else if (mod && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        if (isExternalEditable) return;
        if (docRedoRef.current.length > 0 || editor?.can().redo()) {
          e.preventDefault();
          e.stopPropagation();
          handleUnifiedRedo();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isFocusMode, handleToggleFocusMode, editor, handleUnifiedUndo, handleUnifiedRedo]);

  // Register editor in central EditorRegistry with StrictMode remount safety
  useEffect(() => {
    if (!editor || !documentId) return;
    editorRegistry.register(documentId, editor);
    return () => {
      editorRegistry.unregister(documentId, editor);
    };
  }, [editor, documentId]);

  // Calculate physical page dimensions
  const pageDimensions = useMemo(() => {
    return calculatePageDimensions(pageSize, orientation, margins);
  }, [pageSize, orientation, margins]);

  // Unresolved comments count
  const unresolvedCommentsCount = useMemo(() => {
    return comments.filter((c) => !c.resolved).length;
  }, [comments]);

  // Active selected text in editor
  const getSelectedText = useCallback(() => {
    if (!editor) return '';
    const { from, to } = editor.state.selection;
    if (from === to) return '';
    return editor.state.doc.textBetween(from, to, ' ');
  }, [editor]);

  // Context Menu Dispatcher
  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!editor) return;

    const target = e.target as HTMLElement;
    const { from, to } = editor.state.selection;
    const hasSelection = from !== to;

    // 1. Vector Shape Node
    const shapeEl = target.closest('[data-type="docium-shape"]') as HTMLElement | null;
    if (shapeEl) {
      const shapeType = (shapeEl.getAttribute('data-shape-type') || 'rectangle') as ShapeType;
      const width = parseInt(shapeEl.getAttribute('data-width') || '160', 10);
      const height = parseInt(shapeEl.getAttribute('data-height') || '100', 10);
      const fill = shapeEl.getAttribute('data-fill') || '#E7EAE4';
      const stroke = shapeEl.getAttribute('data-stroke') || '#245C45';
      const strokeWidth = parseInt(shapeEl.getAttribute('data-stroke-width') || '2', 10);
      const rotation = parseInt(shapeEl.getAttribute('data-rotation') || '0', 10);
      const alignment = (shapeEl.getAttribute('data-alignment') || 'center') as 'left' | 'center' | 'right';
      const text = shapeEl.getAttribute('data-text') || '';

      setContextMenuState({
        isOpen: true,
        x: e.clientX,
        y: e.clientY,
        type: 'shape',
        shapeAttrs: {
          shapeType,
          width,
          height,
          fill,
          stroke,
          strokeWidth,
          rotation,
          alignment,
          text,
        },
      });
      return;
    }

    // 2. Image Node
    const imgEl = target.closest('img') as HTMLImageElement | null;
    if (imgEl) {
      setContextMenuState({
        isOpen: true,
        x: e.clientX,
        y: e.clientY,
        type: 'image',
        imageSrc: imgEl.src,
      });
      return;
    }

    // 3. Hyperlink Mark
    const linkEl = target.closest('a') as HTMLAnchorElement | null;
    if (linkEl) {
      setContextMenuState({
        isOpen: true,
        x: e.clientX,
        y: e.clientY,
        type: 'link',
        linkHref: linkEl.href,
      });
      return;
    }

    // 4. Table Cell or Table
    const cellEl = target.closest('td, th');
    if (cellEl || editor.isActive('table')) {
      setContextMenuState({
        isOpen: true,
        x: e.clientX,
        y: e.clientY,
        type: 'table',
      });
      return;
    }

    // 5. Selected Text
    if (hasSelection) {
      setContextMenuState({
        isOpen: true,
        x: e.clientX,
        y: e.clientY,
        type: 'selection',
      });
      return;
    }

    // 6. Paragraph or Heading
    const paraEl = target.closest('p, h1, h2, h3, h4, h5, h6, blockquote, pre, li');
    if (paraEl) {
      setContextMenuState({
        isOpen: true,
        x: e.clientX,
        y: e.clientY,
        type: 'paragraph',
      });
      return;
    }

    // 7. Page Canvas
    setContextMenuState({
      isOpen: true,
      x: e.clientX,
      y: e.clientY,
      type: 'canvas',
    });
  };

  // Title change
  const handleTitleChange = (newTitle: string) => {
    setTitle(newTitle);
    updateDocument(documentId, { title: newTitle });
  };

  // Format painter toggle
  const handleToggleFormatPainter = () => {
    if (!editor) return;
    if (formatPainterActive) {
      setFormatPainterActive(false);
      setCopiedFormatting(null);
    } else {
      const { from, to, empty, $from } = editor.state.selection;
      const markMap: Record<string, Record<string, unknown>> = {};

      if (!empty) {
        editor.state.doc.nodesBetween(from, to, (node) => {
          if (node.isText && node.marks.length > 0 && Object.keys(markMap).length === 0) {
            node.marks.forEach((m) => {
              markMap[m.type.name] = { ...m.attrs };
            });
          }
        });
      }
      if (Object.keys(markMap).length === 0) {
        const activeMarks =
          editor.state.storedMarks ||
          ($from.marks().length > 0 ? $from.marks() : $from.nodeBefore?.marks || []);
        activeMarks.forEach((m) => {
          markMap[m.type.name] = { ...m.attrs };
        });
      }

      const parentAttrs = $from.parent.attrs || {};
      setCopiedFormatting({
        marks: markMap,
        blockAttrs: {
          textAlign: parentAttrs.textAlign ?? null,
          lineHeight: parentAttrs.lineHeight ?? null,
        },
      });
      setFormatPainterActive(true);
    }
  };

  // Comment Handlers
  const handleAddComment = (text: string, selectionText?: string) => {
    const newComment: DocumentComment = {
      id: `comment-${Date.now()}`,
      author: userProfile.name || 'Current User',
      authorAvatar: userProfile.avatar,
      createdAt: new Date().toISOString(),
      text,
      selectionText: selectionText || getSelectedText() || undefined,
      from: editor?.state.selection.from,
      to: editor?.state.selection.to,
      resolved: false,
      replies: [],
    };

    const updated = [newComment, ...comments];
    setComments(updated);
    updateDocument(documentId, { comments: updated });
  };

  const handleResolveComment = (commentId: string) => {
    const updated = comments.map((c) =>
      c.id === commentId ? { ...c, resolved: !c.resolved } : c
    );
    setComments(updated);
    updateDocument(documentId, { comments: updated });
  };

  const handleDeleteComment = (commentId: string) => {
    const updated = comments.filter((c) => c.id !== commentId);
    setComments(updated);
    updateDocument(documentId, { comments: updated });
  };

  const handleAddCommentReply = (commentId: string, replyText: string) => {
    const updated = comments.map((c) => {
      if (c.id === commentId) {
        const replies = c.replies || [];
        return {
          ...c,
          replies: [
            ...replies,
            {
              id: `rep-${Date.now()}`,
              author: userProfile.name || 'Current User',
              authorAvatar: userProfile.avatar,
              createdAt: new Date().toISOString(),
              text: replyText,
            },
          ],
        };
      }
      return c;
    });
    setComments(updated);
    updateDocument(documentId, { comments: updated });
  };

  // Version snapshot creation
  const handleSaveCurrentVersion = (snapshotTitle: string) => {
    if (!editor) return;
    const html = mergeSplitHtmlTables(editor.getHTML());
    const text = editor.getText();
    const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
    const newSnapshot: DocumentVersionSnapshot = {
      id: `ver-${Date.now()}`,
      title: snapshotTitle,
      timestamp: new Date().toISOString(),
      wordCount,
      content: html,
      contentJson: editor.getJSON() as Record<string, unknown>,
      isNamed: true,
    };
    const updated = [newSnapshot, ...versionHistoryRef.current];
    versionHistoryRef.current = updated;
    setVersionHistory(updated);
    updateDocument(documentId, { versionHistory: updated });
  };

  const handleRestoreVersion = (snapshot: DocumentVersionSnapshot) => {
    if (!editor) return;
    // Save safety snapshot of current work before restoring so restore is always reversible
    const curHtml = mergeSplitHtmlTables(editor.getHTML());
    const curText = editor.getText();
    const curWords = curText.trim() ? curText.trim().split(/\s+/).length : 0;
    const preRestoreSnap: DocumentVersionSnapshot = {
      id: `ver-prerestore-${Date.now()}`,
      title: `Before restore (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
      timestamp: new Date().toISOString(),
      wordCount: curWords,
      content: curHtml,
      contentJson: editor.getJSON() as Record<string, unknown>,
      isNamed: false,
    };
    const nextVersions = [preRestoreSnap, ...versionHistoryRef.current].slice(0, 35);
    versionHistoryRef.current = nextVersions;
    setVersionHistory(nextVersions);

    if (snapshot.contentJson) {
      editor.commands.setContent(snapshot.contentJson);
    } else {
      editor.commands.setContent(snapshot.content);
    }
    const restoredHtml = editor.getHTML();
    const restoredText = editor.getText();
    const restoredWords = restoredText.trim() ? restoredText.trim().split(/\s+/).length : 0;
    updateDocument(documentId, {
      content: restoredHtml,
      contentJson: editor.getJSON() as Record<string, unknown>,
      wordCount: restoredWords,
      characterCount: restoredText.length,
      versionHistory: nextVersions,
    });
  };

  const handleDeleteVersion = (versionId: string) => {
    const updated = versionHistoryRef.current.filter((v) => v.id !== versionId);
    versionHistoryRef.current = updated;
    setVersionHistory(updated);
    updateDocument(documentId, { versionHistory: updated });
  };

  // Citation addition
  const handleAddCitation = (citation: DocumentCitation) => {
    const updated = [...citations, citation];
    setCitations(updated);
    updateDocument(documentId, { citations: updated });

    // Also insert inline citation marker at current cursor
    if (editor) {
      editor.chain().focus().insertContent(` [${citation.key}] `).run();
    }
  };

  // Link save handler
  const handleSaveLink = (url: string, text?: string) => {
    if (!editor) return;
    if (text && editor.state.selection.empty) {
      editor
        .chain()
        .focus()
        .insertContent(`<a href="${url}">${text}</a>`)
        .run();
    } else {
      editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    }
  };

  const handleRemoveLink = () => {
    if (!editor) return;
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
  };

  // File import handler
  const handleImportFile = async (file: File) => {
    try {
      const result = await parseImportedFile(file);
      if (editor) {
        editor.commands.setContent(result.html);
      }
      if (result.metadata) {
        const m = result.metadata;
        if (m.pageSize) setPageSize(m.pageSize);
        if (m.orientation) setOrientation(m.orientation);
        if (m.margins) {
          setMargins(m.margins);
          setMarginPreset('custom');
        }
        if (m.columns) setColumns(m.columns);
        if (m.pageColor) setPageColor(m.pageColor);
        if (m.pageBorder) setPageBorder(m.pageBorder);
        if (m.pageBorderColor) setPageBorderColor(m.pageBorderColor);
        if (m.pageBorderWidth) setPageBorderWidth(m.pageBorderWidth);
        if (m.pageBorderOffset) setPageBorderOffset(m.pageBorderOffset);
        if (m.differentFirstPage !== undefined) setDifferentFirstPage(m.differentFirstPage);
        if (m.headerText !== undefined) setHeaderText(m.headerText);
        if (m.firstPageHeaderText !== undefined) setFirstPageHeaderText(m.firstPageHeaderText);
        if (m.footerText !== undefined) setFooterText(m.footerText);
        if (m.firstPageFooterText !== undefined) setFirstPageFooterText(m.firstPageFooterText);
        if (m.headerAlign) setHeaderAlign(m.headerAlign);
        if (m.footerAlign) setFooterAlign(m.footerAlign);
        if (m.showHeaderLine !== undefined) setShowHeaderLine(m.showHeaderLine);
        if (m.showFooterLine !== undefined) setShowFooterLine(m.showFooterLine);
        if (m.showPageNumbers !== undefined) setShowPageNumbers(m.showPageNumbers);
        updateDocument(documentId, {
          ...(m.pageSize ? { pageSize: m.pageSize } : {}),
          ...(m.orientation ? { orientation: m.orientation } : {}),
          ...(m.margins ? { margins: m.margins, marginPreset: 'custom' as const } : {}),
          ...(m.columns ? { columns: m.columns } : {}),
          ...(m.pageColor ? { pageColor: m.pageColor } : {}),
          ...(m.pageBorder ? { pageBorder: m.pageBorder } : {}),
          ...(m.pageBorderColor ? { pageBorderColor: m.pageBorderColor } : {}),
          ...(m.pageBorderWidth ? { pageBorderWidth: m.pageBorderWidth } : {}),
          ...(m.pageBorderOffset ? { pageBorderOffset: m.pageBorderOffset } : {}),
          ...(m.differentFirstPage !== undefined ? { differentFirstPage: m.differentFirstPage } : {}),
          ...(m.headerText !== undefined ? { headerText: m.headerText } : {}),
          ...(m.firstPageHeaderText !== undefined ? { firstPageHeaderText: m.firstPageHeaderText } : {}),
          ...(m.footerText !== undefined ? { footerText: m.footerText } : {}),
          ...(m.firstPageFooterText !== undefined ? { firstPageFooterText: m.firstPageFooterText } : {}),
          ...(m.headerAlign ? { headerAlign: m.headerAlign } : {}),
          ...(m.footerAlign ? { footerAlign: m.footerAlign } : {}),
          ...(m.showHeaderLine !== undefined ? { showHeaderLine: m.showHeaderLine } : {}),
          ...(m.showFooterLine !== undefined ? { showFooterLine: m.showFooterLine } : {}),
          ...(m.showPageNumbers !== undefined ? { showPageNumbers: m.showPageNumbers } : {}),
        });
      }
      if (result.title) {
        handleTitleChange(result.title);
      }
    } catch {
      void showAppAlert('Failed to import file. Please check file format and try again.', {
        title: 'Import Failed',
        tone: 'danger',
      });
    }
  };

  // Apply page setup settings
  const handleSavePageSetup = (settings: {
    pageSize: DocumentPageSize;
    orientation: DocumentOrientation;
    margins: DocumentMargins;
    marginPreset: MarginPreset;
    columns: 1 | 2 | 3;
    headerText?: string;
    footerText?: string;
    firstPageHeaderText?: string;
    firstPageFooterText?: string;
    showHeaderLine?: boolean;
    showFooterLine?: boolean;
    showPageNumbers?: boolean;
    differentFirstPage?: boolean;
  }) => {
    updateLayoutWithUndo({
      pageSize: settings.pageSize,
      orientation: settings.orientation,
      margins: settings.margins,
      marginPreset: settings.marginPreset,
      columns: settings.columns,
      ...(settings.headerText !== undefined ? { headerText: settings.headerText } : {}),
      ...(settings.footerText !== undefined ? { footerText: settings.footerText } : {}),
      ...(settings.firstPageHeaderText !== undefined ? { firstPageHeaderText: settings.firstPageHeaderText } : {}),
      ...(settings.firstPageFooterText !== undefined ? { firstPageFooterText: settings.firstPageFooterText } : {}),
      ...(settings.showHeaderLine !== undefined ? { showHeaderLine: settings.showHeaderLine } : {}),
      ...(settings.showFooterLine !== undefined ? { showFooterLine: settings.showFooterLine } : {}),
      ...(settings.showPageNumbers !== undefined ? { showPageNumbers: settings.showPageNumbers } : {}),
      ...(settings.differentFirstPage !== undefined ? { differentFirstPage: settings.differentFirstPage } : {}),
    });
  };

  // Document statistics
  const documentStats = useMemo(() => {
    if (!editor) {
      return {
        wordCount: doc?.wordCount || 0,
        characterCount: 0,
        characterCountNoSpaces: 0,
        paragraphCount: 1,
        pageCount: 1,
      };
    }
    const text = editor.getText();
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const chars = text.length;
    const charsNoSpaces = text.replace(/\s+/g, '').length;
    const paragraphs = text.split(/\n+/).filter((p) => p.trim()).length || 1;
    const pageCount = Math.max(1, Math.ceil(editor.view.dom.scrollHeight / pageDimensions.printableHeightPx));

    return {
      wordCount: words,
      characterCount: chars,
      characterCountNoSpaces: charsNoSpaces,
      paragraphCount: paragraphs,
      pageCount,
    };
  }, [editor, doc?.wordCount, pageDimensions.printableHeightPx]);

  // AI Panel docked state
  const aiPanelMode = (aiPanelForDoc ?? getAiPanelState(documentId)).mode;
  const isAiDocked = aiPanelMode === 'docked';

  return (
    <div className="docium-editor-shell flex flex-col h-full bg-[var(--background)] overflow-hidden">
      {/* Floating Exit Focus Button */}
      {isFocusMode && (
        <button
          type="button"
          onClick={() => handleToggleFocusMode(false)}
          className="fixed right-4 top-4 z-[90] flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)] shadow-lg hover:bg-[var(--accent)] cursor-pointer"
          title="Exit Focus Mode (Esc or Ctrl+Shift+F)"
        >
          <Minimize2 className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span>Exit Focus</span>
        </button>
      )}

      {/* 1. Top Application Bar */}
      {!isFocusMode && (
        <DocumentTopBar
          editor={editor}
          title={title}
          onTitleChange={handleTitleChange}
          saveStatus={saveStatus}
          exportingLabel={exportingLabel}
          starred={doc?.starred}
          onToggleStar={() => doc && toggleStar(doc.id)}
          showBackToHome={showBackToHome}
          outlinePanelOpen={outlinePanelOpen}
          onToggleOutline={() => setOutlinePanelOpen(!outlinePanelOpen)}
          commentsSidebarOpen={commentsSidebarOpen}
          onToggleCommentsSidebar={() => setCommentsSidebarOpen(!commentsSidebarOpen)}
          unresolvedCommentsCount={unresolvedCommentsCount}
          aiDocked={isAiDocked}
          onToggleAiPanel={() => {
            updateAiPanelState(documentId, {
              mode: isAiDocked ? 'minimized' : 'docked',
            });
          }}
          onUndo={handleUnifiedUndo}
          onRedo={handleUnifiedRedo}
          canUndo={layoutHistoryTick >= 0 && (docUndoRef.current.length > 0 || Boolean(editor?.can().undo()))}
          canRedo={layoutHistoryTick >= 0 && (docRedoRef.current.length > 0 || Boolean(editor?.can().redo()))}
          onExportDocx={() =>
            editor &&
            exportToDocx(title, editor.getHTML(), {
              jsonContent: editor.getJSON(),
              pageSize,
              orientation,
              margins,
              columns,
              headerText,
              footerText,
              headerAlign,
              footerAlign,
              firstPageHeaderText,
              firstPageFooterText,
              showHeaderLine,
              showFooterLine,
              showPageNumbers,
              pageNumberPosition,
              differentFirstPage,
              watermarkText,
              pageColor,
              pageBorder,
              pageBorderColor,
              pageBorderWidth,
              pageBorderOffset,
            })
          }
          onExportPdf={() => {
            if (exportingLabel) return;
            setExportingLabel('Exporting PDF...');
            void exportToPdf(title, {
              jsonContent: editor?.getJSON() as Record<string, any> | undefined,
              htmlContent: editor?.getHTML(),
              pageSize,
              orientation,
              margins,
              columns,
              headerText,
              footerText,
              headerAlign,
              footerAlign,
              firstPageHeaderText,
              firstPageFooterText,
              showHeaderLine,
              showFooterLine,
              showPageNumbers,
              pageNumberPosition,
              differentFirstPage,
              watermarkText,
              pageColor,
              pageBorder,
              pageBorderColor,
              pageBorderWidth,
              pageBorderOffset,
              onProgress: (done, total) =>
                setExportingLabel(total ? `Exporting PDF (${done}/${total})...` : `Exporting PDF (${done} pages)...`),
            })
              .catch((err: unknown) =>
                void showAppAlert(err instanceof Error ? err.message : 'Failed to export PDF.', {
                  title: 'PDF Export Error',
                  tone: 'danger',
                })
              )
              .finally(() => setExportingLabel(null));
          }}
          onPrint={() =>
            triggerPrintPdf({
              title,
              pageSize,
              orientation,
              margins,
            })
          }
          onExportMarkdown={() => editor && exportToMarkdown(title, editor.getHTML())}
          onExportHtml={() => editor && exportToHtml(title, editor.getHTML())}
          onExportPlainText={() => editor && exportToPlainText(title, editor.getHTML())}
          onImportFile={handleImportFile}
          onOpenVersionHistory={() => setVersionHistoryModalOpen(true)}
          onOpenStatsModal={() => setStatsModalOpen(true)}
          onOpenPageSetupModal={() => setPageSetupModalOpen(true)}
        />
      )}

      {/* 2. Ribbon Tabs Toolbar */}
      {!isFocusMode && (
        <RibbonContainer
          workspaceId={documentId}
          editor={editor}
          pageSize={pageSize}
          orientation={orientation}
          marginPreset={marginPreset}
          margins={margins}
          columns={columns}
          watermarkText={watermarkText}
          pageColor={pageColor}
          pageBorder={pageBorder}
          pageBorderColor={pageBorderColor}
          pageBorderWidth={pageBorderWidth}
          pageBorderOffset={pageBorderOffset}
          onChangePageSize={(sz) => updateLayoutWithUndo({ pageSize: sz })}
          onChangeOrientation={(ort) => updateLayoutWithUndo({ orientation: ort })}
          onChangeMarginPreset={(p) => {
            const resolved = getResolvedMargins(p);
            updateLayoutWithUndo({ marginPreset: p, margins: resolved });
          }}
          onChangeMargins={(m) => updateLayoutWithUndo({ margins: m, marginPreset: 'custom' })}
          onChangeColumns={(col) => updateLayoutWithUndo({ columns: col })}
          onChangeWatermark={(wm) => updateLayoutWithUndo({ watermarkText: wm }, 'watermark')}
          onChangePageColor={(pc) => updateLayoutWithUndo({ pageColor: pc })}
          onChangePageBorder={(pb) => updateLayoutWithUndo({ pageBorder: pb })}
          onChangePageBorderColor={(pbc) => updateLayoutWithUndo({ pageBorderColor: pbc })}
          onChangePageBorderWidth={(pbw) => updateLayoutWithUndo({ pageBorderWidth: pbw })}
          onChangePageBorderOffset={(pbo) => updateLayoutWithUndo({ pageBorderOffset: pbo })}
          onOpenLinkModal={() => setLinkModalOpen(true)}
          onOpenCitationModal={() => setCitationModalOpen(true)}
          onOpenPageSetupModal={() => setPageSetupModalOpen(true)}
          onOpenStatsModal={() => setStatsModalOpen(true)}
          onOpenChartModal={() => setChartModalOpen(true)}
          onOpenDrawingModal={() => setDrawingModalOpen(true)}
          onOpenEquationModal={() => setEquationModalOpen(true)}
          onEnablePageNumbers={() => updateLayoutWithUndo({ showPageNumbers: !showPageNumbers })}
          citations={citations}
          commentsCount={comments.length}
          unresolvedCount={unresolvedCommentsCount}
          commentsSidebarOpen={commentsSidebarOpen}
          onToggleCommentsSidebar={() => setCommentsSidebarOpen(!commentsSidebarOpen)}
          onAddCommentFromSelection={() => {
            setCommentsSidebarOpen(true);
          }}
          suggestingMode={suggestingMode}
          onToggleSuggestingMode={() => setSuggestingMode(!suggestingMode)}
          spellCheckEnabled={spellCheckEnabled}
          onToggleSpellCheck={() => setSpellCheckEnabled(!spellCheckEnabled)}
          zoomLevel={zoomLevel}
          onSetZoom={setZoomLevel}
          isPaginatedView={isPaginatedView}
          onTogglePaginatedView={() => setIsPaginatedView(!isPaginatedView)}
          showRuler={showRuler}
          onToggleRuler={() => setShowRuler(!showRuler)}
          showOutline={outlinePanelOpen}
          onToggleOutline={() => setOutlinePanelOpen(!outlinePanelOpen)}
          showFormattingMarks={showFormattingMarks}
          onToggleFormattingMarks={() => setShowFormattingMarks(!showFormattingMarks)}
          isFocusMode={isFocusMode}
          onToggleFocusMode={() => handleToggleFocusMode()}
          formatPainterActive={formatPainterActive}
          onToggleFormatPainter={handleToggleFormatPainter}
        />
      )}

      {/* 4. Main Workspace Editing Layout */}
      <div className="docium-editor-body flex flex-1 overflow-hidden relative">
        {/* Left Navigation Outline */}
        <DocumentOutline
          editor={editor}
          isOpen={outlinePanelOpen && !isFocusMode}
          onClose={() => setOutlinePanelOpen(false)}
        />

        {/* Center Canvas Column with Synchronized Horizontal Top Ruler */}
        <div className="docium-center-column flex-1 flex flex-col overflow-hidden relative">
          {showRuler && !isFocusMode && (
            <DocumentRuler
              pageDimensions={pageDimensions}
              zoomLevel={zoomLevel}
              onUpdateMargins={(newMargins) =>
                updateLayoutWithUndo({ margins: newMargins, marginPreset: 'custom' }, 'h-ruler-margins')
              }
            />
          )}

          {/* Document Workspace Row: Vertical Ruler + Paginated Document Sheet Canvas */}
          <div className="docium-canvas-row flex flex-1 min-h-0 overflow-hidden">
            {showRuler && !isFocusMode && (
              <VerticalRuler
                pageDimensions={pageDimensions}
                zoomLevel={zoomLevel}
                onUpdateMargins={(newMargins) =>
                  updateLayoutWithUndo({ margins: newMargins, marginPreset: 'custom' }, 'v-ruler-margins')
                }
              />
            )}

            <PaginatedCanvas
            editor={editor}
            pageDimensions={pageDimensions}
            zoomLevel={zoomLevel}
            isPaginatedView={isPaginatedView}
            headerText={headerText}
            footerText={footerText}
            headerAlign={headerAlign}
            footerAlign={footerAlign}
            firstPageHeaderText={firstPageHeaderText}
            firstPageFooterText={firstPageFooterText}
            onUpdateHeaderText={(txt) => updateLayoutWithUndo({ headerText: txt })}
            onUpdateFooterText={(txt) => updateLayoutWithUndo({ footerText: txt })}
            onUpdateHeaderAlign={(al) => updateLayoutWithUndo({ headerAlign: al })}
            onUpdateFooterAlign={(al) => updateLayoutWithUndo({ footerAlign: al })}
            onUpdateFirstPageHeaderText={(txt) => updateLayoutWithUndo({ firstPageHeaderText: txt })}
            onUpdateFirstPageFooterText={(txt) => updateLayoutWithUndo({ firstPageFooterText: txt })}
            showHeaderLine={showHeaderLine}
            showFooterLine={showFooterLine}
            showPageNumbers={showPageNumbers}
            pageNumberPosition={pageNumberPosition}
            differentFirstPage={differentFirstPage}
            onToggleDifferentFirstPage={() => updateLayoutWithUndo({ differentFirstPage: !differentFirstPage })}
            columns={columns}
            showFormattingMarks={showFormattingMarks}
            watermarkText={watermarkText}
            pageColor={pageColor}
            pageBorder={pageBorder}
            pageBorderColor={pageBorderColor}
            pageBorderWidth={pageBorderWidth}
            pageBorderOffset={pageBorderOffset}
            wordCount={doc?.wordCount || 0}
            readingTime={doc?.readingTime || 1}
            onContextMenu={handleContextMenu}
          />
          </div>
        </div>

        {/* Right Comments Sidebar */}
        <CommentsSidebar
          isOpen={commentsSidebarOpen && !isFocusMode}
          onClose={() => setCommentsSidebarOpen(false)}
          comments={comments}
          currentSelectionText={getSelectedText()}
          onAddComment={handleAddComment}
          onResolveComment={handleResolveComment}
          onDeleteComment={handleDeleteComment}
          onAddReply={handleAddCommentReply}
          onFocusSelection={(comment) => {
            if (editor && comment.from !== undefined && comment.to !== undefined) {
              editor.commands.setTextSelection({ from: comment.from, to: comment.to });
            }
          }}
        />

        {/* Unified Reusable Docium AI Panel with Live Document Integration */}
        <WorkspaceAI
          workspaceId={documentId}
          documentFormat="doc"
          availableEditorTools={[
            'read_active_document',
            'read_active_document_structure',
            'inspect_active_document_metadata',
            'read_active_document_selection',
            'search_document_text',
            'navigateToDocumentHeadingTool',
            'insert_structured_document',
            'insert_text_at_cursor',
            'replace_selected_text',
            'delete_selected_content',
            'append_or_insert_paragraph',
            'create_or_edit_heading',
            'create_document_list',
            'insert_document_table',
            'insert_hyperlink',
            'format_document_text',
            'change_document_alignment',
            'insert_document_page_break',
            'rename_current_document',
            'save_document_changes',
          ]}
          getActiveDocumentContext={() => {
            const headings: ActiveDocumentHeading[] = [];
            let selectionInfo: ActiveDocumentSelectionContext = { hasSelection: false };

            if (editor) {
              editor.state.doc.descendants((node, pos) => {
                if (node.type.name === 'heading') {
                  headings.push({
                    level: node.attrs.level || 1,
                    text: node.textContent,
                    pos,
                  });
                }
              });

              const { from, to, empty } = editor.state.selection;
              const selText = empty ? '' : editor.state.doc.textBetween(from, to, ' ');
              const $from = editor.state.selection.$from;
              const paragraph = $from?.parent?.textContent || '';
              selectionInfo = {
                hasSelection: !empty && Boolean(selText),
                selectedText: selText,
                from,
                to,
                cursorPos: from,
                surroundingParagraph: paragraph,
              };
            }

            const rawHtml = editor ? editor.getHTML() : (doc?.content || '');
            // Merge pagination-split continuation tables and strip large inline base64 data: URLs from the
            // AI request snapshot so the agent always sees logical table counts and compact payloads.
            const mergedRawHtml = mergeSplitHtmlTables(rawHtml);
            let inlineImgCounter = 0;
            const sanitizedContentForAi = mergedRawHtml.replace(
              /\bsrc=(["'])data:[^"']{256,}\1/gi,
              () => `src="docium-embedded://image-${inlineImgCounter++}"`
            );
            const domPageCount =
              typeof document !== 'undefined'
                ? document.querySelectorAll('.docium-page-spacer').length + 1
                : 0;
            const estimatedPages = Math.max(
              1,
              domPageCount > 1 ? domPageCount : Math.ceil((documentStats.wordCount || 0) / 350)
            );

            return {
              id: documentId,
              title,
              format: 'doc',
              content: sanitizedContentForAi,
              estimatedPages,
              headings,
              selection: selectionInfo,
              margins: {
                top: margins.top,
                bottom: margins.bottom,
                left: margins.left,
                right: margins.right,
                preset: marginPreset,
              },
              pageSize,
              orientation,
              columns,
              headerText,
              footerText,
              headerAlign,
              footerAlign,
              firstPageHeaderText,
              firstPageFooterText,
              showHeaderLine,
              showFooterLine,
              showPageNumbers,
              pageNumberPosition,
              differentFirstPage,
              watermarkText,
              pageColor,
              pageBorder,
              pageBorderColor,
              pageBorderWidth,
              pageBorderOffset,
              wordCount: documentStats.wordCount,
              characterCount: documentStats.characterCount,
              readingTime: Math.max(1, Math.ceil(documentStats.wordCount / 200)),
              saveStatus,
              hasUnsavedChanges: saveStatus !== 'saved',
              editorMounted: Boolean(editor && !editor.isDestroyed),
              isEditable: Boolean(editor?.isEditable),
              lastModified: doc?.updatedAt || new Date().toISOString(),
            };
          }}
          onApplyEditorAction={async (action, payload) => {
            if (action === 'editor_undo') {
              handleUnifiedUndo();
              return { success: true, documentId, action, summary: 'Undid last change' };
            }
            if (action === 'editor_redo') {
              handleUnifiedRedo();
              return { success: true, documentId, action, summary: 'Redid last change' };
            }

            if (action === 'export_document') {
              const format = String(payload.format || 'pdf').toLowerCase();
              const exportTitle = String(payload.title || title || 'Untitled Document');
              if (format === 'pdf') {
                setExportingLabel('Exporting PDF...');
                try {
                  await exportToPdf(exportTitle, {
                    jsonContent: editor?.getJSON() as Record<string, any> | undefined,
                    htmlContent: editor?.getHTML(),
                    pageSize,
                    orientation,
                    margins,
                    columns,
                    headerText,
                    footerText,
                    headerAlign,
                    footerAlign,
                    firstPageHeaderText,
                    firstPageFooterText,
                    showPageNumbers,
                    pageNumberPosition,
                    differentFirstPage,
                    watermarkText,
                    pageColor,
                    pageBorder,
                    pageBorderColor,
                    pageBorderWidth,
                    pageBorderOffset,
                    onProgress: (done, total) =>
                      setExportingLabel(total ? `Exporting PDF (${done}/${total})...` : `Exporting PDF (${done} pages)...`),
                  });
                } finally {
                  setExportingLabel(null);
                }
              } else if (format === 'print') {
                triggerPrintPdf({ title: exportTitle, pageSize, orientation, margins });
              } else if (format === 'docx') {
                await exportToDocx(exportTitle, editor?.getHTML() || doc?.content || '', {
                  jsonContent: editor?.getJSON(),
                  pageSize,
                  orientation,
                  margins,
                  columns,
                  headerText,
                  footerText,
                  headerAlign,
                  footerAlign,
                  firstPageHeaderText,
                  firstPageFooterText,
                  showHeaderLine,
                  showFooterLine,
                  showPageNumbers,
                  pageNumberPosition,
                  differentFirstPage,
                  watermarkText,
                  pageColor,
                  pageBorder,
                  pageBorderColor,
                  pageBorderWidth,
                  pageBorderOffset,
                });
              } else if (format === 'html') {
                exportToHtml(exportTitle, editor?.getHTML() || doc?.content || '');
              } else if (format === 'txt') {
                exportToPlainText(exportTitle, editor?.getHTML() || doc?.content || '');
              } else if (format === 'md' || format === 'markdown') {
                exportToMarkdown(exportTitle, editor?.getHTML() || doc?.content || '');
              }
              return {
                success: true,
                documentId,
                action,
                summary: `Triggered ${format.toUpperCase()} download for "${exportTitle}"`,
              };
            }

            if (action === 'set_document_view') {
              if (typeof payload.zoomLevel === 'number') setZoomLevel(Math.max(50, Math.min(250, payload.zoomLevel)));
              if (payload.viewMode === 'paginated') setIsPaginatedView(true);
              if (payload.viewMode === 'continuous') setIsPaginatedView(false);
              if (typeof payload.showRuler === 'boolean') setShowRuler(payload.showRuler);
              if (typeof payload.showOutline === 'boolean') setOutlinePanelOpen(payload.showOutline);
              if (typeof payload.showFormattingMarks === 'boolean') setShowFormattingMarks(payload.showFormattingMarks);
              if (typeof payload.focusMode === 'boolean') handleToggleFocusMode(payload.focusMode);
              return { success: true, documentId, action, summary: 'Updated document view settings' };
            }

            if (action === 'set_editor_preferences') {
              if (typeof payload.suggestingMode === 'boolean') setSuggestingMode(payload.suggestingMode);
              if (typeof payload.spellCheckEnabled === 'boolean') setSpellCheckEnabled(payload.spellCheckEnabled);
              if (typeof payload.commentsSidebarOpen === 'boolean') setCommentsSidebarOpen(payload.commentsSidebarOpen);
              return { success: true, documentId, action, summary: 'Updated editor review settings' };
            }

            if (action === 'modify_page_layout') {
              updateLayoutWithUndo({
                ...(payload.pageSize ? { pageSize: payload.pageSize as DocumentPageSize } : {}),
                ...(payload.orientation ? { orientation: payload.orientation as DocumentOrientation } : {}),
                ...(payload.marginPreset ? { marginPreset: payload.marginPreset as MarginPreset } : {}),
                ...(payload.margins
                  ? {
                      margins:
                        typeof payload.margins === 'string'
                          ? getResolvedMargins(payload.margins as MarginPreset)
                          : (payload.margins as DocumentMargins),
                    }
                  : {}),
                ...(payload.columns ? { columns: Number(payload.columns) as 1 | 2 | 3 } : {}),
                ...(payload.headerText !== undefined ? { headerText: String(payload.headerText) } : {}),
                ...(payload.footerText !== undefined ? { footerText: String(payload.footerText) } : {}),
                ...(payload.headerAlign !== undefined ? { headerAlign: payload.headerAlign as 'left' | 'center' | 'right' } : {}),
                ...(payload.footerAlign !== undefined ? { footerAlign: payload.footerAlign as 'left' | 'center' | 'right' } : {}),
                ...(payload.firstPageHeaderText !== undefined ? { firstPageHeaderText: String(payload.firstPageHeaderText) } : {}),
                ...(payload.firstPageFooterText !== undefined ? { firstPageFooterText: String(payload.firstPageFooterText) } : {}),
                ...(payload.showHeaderLine !== undefined ? { showHeaderLine: Boolean(payload.showHeaderLine) } : {}),
                ...(payload.showFooterLine !== undefined ? { showFooterLine: Boolean(payload.showFooterLine) } : {}),
                ...(payload.showPageNumbers !== undefined ? { showPageNumbers: Boolean(payload.showPageNumbers) } : {}),
                ...(payload.pageNumberPosition !== undefined
                  ? { pageNumberPosition: payload.pageNumberPosition as 'bottom-center' | 'bottom-right' | 'top-right' }
                  : {}),
                ...(payload.differentFirstPage !== undefined ? { differentFirstPage: Boolean(payload.differentFirstPage) } : {}),
                ...(payload.watermarkText !== undefined ? { watermarkText: String(payload.watermarkText) } : {}),
                ...(payload.pageColor !== undefined ? { pageColor: String(payload.pageColor) } : {}),
                ...(payload.pageBorder !== undefined
                  ? { pageBorder: payload.pageBorder as 'none' | 'box' | 'shadow' | 'double' | 'accent' }
                  : {}),
                ...(payload.pageBorderColor !== undefined ? { pageBorderColor: String(payload.pageBorderColor) } : {}),
                ...(payload.pageBorderWidth !== undefined ? { pageBorderWidth: Number(payload.pageBorderWidth) } : {}),
                ...(payload.pageBorderOffset !== undefined
                  ? { pageBorderOffset: payload.pageBorderOffset as 'edge' | 'margin' | 'wide' }
                  : {}),
              });
            }

            return editorRegistry.executeAction(
              action,
              payload,
              documentId,
              (id, updates) => {
                if (updates.title !== undefined) setTitle(updates.title);
                if (updates.pageSize !== undefined) setPageSize(updates.pageSize);
                if (updates.orientation !== undefined) setOrientation(updates.orientation);
                if (updates.marginPreset !== undefined) setMarginPreset(updates.marginPreset);
                if (updates.margins !== undefined) {
                  const resolved = typeof updates.margins === 'string'
                    ? getResolvedMargins(updates.margins as MarginPreset)
                    : updates.margins;
                  setMargins(resolved);
                }
                if (updates.columns !== undefined) setColumns(updates.columns);
                if (updates.headerText !== undefined) setHeaderText(updates.headerText);
                if (updates.footerText !== undefined) setFooterText(updates.footerText);
                if (updates.headerAlign !== undefined) setHeaderAlign(updates.headerAlign);
                if (updates.footerAlign !== undefined) setFooterAlign(updates.footerAlign);
                if (updates.firstPageHeaderText !== undefined) setFirstPageHeaderText(updates.firstPageHeaderText);
                if (updates.firstPageFooterText !== undefined) setFirstPageFooterText(updates.firstPageFooterText);
                if (updates.showHeaderLine !== undefined) setShowHeaderLine(updates.showHeaderLine);
                if (updates.showFooterLine !== undefined) setShowFooterLine(updates.showFooterLine);
                if (updates.showPageNumbers !== undefined) setShowPageNumbers(updates.showPageNumbers);
                if (updates.pageNumberPosition !== undefined) setPageNumberPosition(updates.pageNumberPosition);
                if (updates.differentFirstPage !== undefined) setDifferentFirstPage(updates.differentFirstPage);
                if (updates.watermarkText !== undefined) setWatermarkText(updates.watermarkText);
                if (updates.pageColor !== undefined) setPageColor(updates.pageColor);
                if (updates.pageBorder !== undefined) setPageBorder(updates.pageBorder);
                if (updates.pageBorderColor !== undefined) setPageBorderColor(updates.pageBorderColor);
                if (updates.pageBorderWidth !== undefined) setPageBorderWidth(updates.pageBorderWidth);
                if (updates.pageBorderOffset !== undefined) setPageBorderOffset(updates.pageBorderOffset);
                updateDocument(id, updates);
                setSaveStatus('saved');
              }
            );
          }}
          onApplyAction={(actionType, payload) => {
            if (!editor) return;
            // Execute as proper undoable Tiptap transaction
            if (actionType === 'create_table') {
              editor.chain().focus().insertContent(payload).run();
            } else if (actionType === 'rewrite' || actionType === 'replace') {
              editor.chain().focus().deleteSelection().insertContent(payload).run();
            } else {
              editor.chain().focus().insertContent(payload).run();
            }
          }}
        />
      </div>

      {/* 5. Modals & Dialogs */}
      <PageSetupModal
        isOpen={pageSetupModalOpen}
        onClose={() => setPageSetupModalOpen(false)}
        pageSize={pageSize}
        orientation={orientation}
        margins={margins}
        marginPreset={marginPreset}
        columns={columns}
        headerText={headerText}
        footerText={footerText}
        firstPageHeaderText={firstPageHeaderText}
        firstPageFooterText={firstPageFooterText}
        showHeaderLine={showHeaderLine}
        showFooterLine={showFooterLine}
        showPageNumbers={showPageNumbers}
        differentFirstPage={differentFirstPage}
        onSave={handleSavePageSetup}
      />

      <DocumentStatsModal
        isOpen={statsModalOpen}
        onClose={() => setStatsModalOpen(false)}
        title={title}
        wordCount={documentStats.wordCount}
        characterCount={documentStats.characterCount}
        characterCountNoSpaces={documentStats.characterCountNoSpaces}
        paragraphCount={documentStats.paragraphCount}
        pageCount={documentStats.pageCount}
      />

      <CitationModal
        isOpen={citationModalOpen}
        onClose={() => setCitationModalOpen(false)}
        onAddCitation={handleAddCitation}
      />

      <LinkModal
        isOpen={linkModalOpen}
        onClose={() => setLinkModalOpen(false)}
        initialUrl={editor?.getAttributes('link').href || ''}
        initialText={getSelectedText()}
        onSave={handleSaveLink}
        onRemove={handleRemoveLink}
      />

      <VersionHistoryModal
        isOpen={versionHistoryModalOpen}
        onClose={() => setVersionHistoryModalOpen(false)}
        versions={versionHistory}
        currentWordCount={documentStats.wordCount}
        onSaveCurrentVersion={handleSaveCurrentVersion}
        onRestoreVersion={handleRestoreVersion}
        onDeleteVersion={handleDeleteVersion}
      />

      <ChartModal
        isOpen={chartModalOpen}
        onClose={() => setChartModalOpen(false)}
        onInsertChartImage={(dataUrl, chartTitle, width, height) => {
          if (editor) {
            editor
              .chain()
              .focus()
              .insertContent({
                type: 'image',
                attrs: {
                  src: dataUrl,
                  alt: chartTitle,
                  title: chartTitle,
                  width,
                  height,
                  alignment: 'center',
                  caption: `Chart: ${chartTitle}`,
                },
              })
              .run();
          }
        }}
      />

      <DrawingModal
        isOpen={drawingModalOpen}
        onClose={() => setDrawingModalOpen(false)}
        onInsertDrawing={(dataUrl, width, height) => {
          if (editor) {
            editor
              .chain()
              .focus()
              .insertContent({
                type: 'image',
                attrs: {
                  src: dataUrl,
                  alt: 'Drawing',
                  width,
                  height,
                  alignment: 'center',
                },
              })
              .run();
          }
        }}
      />

      <EquationModal
        isOpen={equationModalOpen}
        onClose={() => setEquationModalOpen(false)}
        onInsertEquation={(latex, displayMode) => {
          if (editor) {
            editor.chain().focus().insertEquation({ latex, displayMode }).run();
          }
        }}
      />

      {/* 6. Context-Sensitive Right-Click Menu */}
      <ContextMenu
        state={contextMenuState}
        onClose={() => setContextMenuState((prev) => ({ ...prev, isOpen: false }))}
        editor={editor}
        onAddComment={() => setCommentsSidebarOpen(true)}
        onRewriteWithAi={() => {
          updateAiPanelState(documentId, { mode: 'docked' });
        }}
        onOpenLinkModal={() => {
          setLinkModalOpen(true);
        }}
        onOpenPageSetup={() => setPageSetupModalOpen(true)}
      />
    </div>
  );
}
