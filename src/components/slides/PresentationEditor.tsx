'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useWorkspaceStore } from '@/lib/store';
import {
  EditorActionResult,
  PresentationItem,
  SlideAnimationCategory,
  SlideAnimationConfig,
  SlideAnimationEffect,
  SlideAspectRatio,
  SlideChartData,
  SlideElement,
  SlideLayoutType,
  SlideMediaData,
  SlideNumberConfig,
  SlidePage,
  SlideShapeKind,
  SlideThemeId,
  SlideVersionSnapshot,
} from '@/lib/types';
import {
  createBlankSlidePage,
  createElementsForLayout,
  getThemeDefinition,
  SLIDE_ANIMATION_CATALOG,
} from '@/lib/slides/slideCatalog';
import {
  exportPresentationToHtml,
  exportPresentationToPdf,
  exportPresentationToPptx,
  importPptxFile,
  printPresentation,
} from '@/lib/slides/pptxCodec';
import { slideRegistry } from '@/lib/slides/slideRegistry';
import { WorkspaceAI } from '@/components/workspace/WorkspaceAI';
import { WorkspaceImagePickerModal } from '@/components/editor/modals/WorkspaceImagePickerModal';
import { showAppAlert } from '@/components/ui/AppDialog';
import { EquationModal } from '@/components/editor/modals/EquationModal';
import { InputDialog } from '@/components/ui/InputDialog';
import { SlideTopBar } from './SlideTopBar';
import { ArrangeMode, PresentationRibbon, SlideRibbonTab } from './PresentationRibbon';
import {
  AnimationPaneSidebar,
  FormatObjectSidebar,
  SlideCanvasStage,
  SlideSorterGrid,
  SlideThumbnailPreview,
} from './SlideCanvasStage';
import { PresenterOverlay } from './PresenterOverlay';
import {
  SlideChartModal,
  SlideFindReplaceModal,
  SlideLinkModal,
  SlideNumberModal,
  SlideStatsModal,
  SlideTableModal,
  SlideVersionHistoryModal,
} from './SlideModals';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  EyeOff,
  Film,
  LayoutGrid,
  Minimize2,
  Plus,
  Trash2,
} from 'lucide-react';

interface PresentationEditorProps {
  presentationId: string;
  showBackToHome?: boolean;
}

export function PresentationEditor({ presentationId, showBackToHome = false }: PresentationEditorProps) {
  const {
    doc,
    updateSlide,
    replacePresentationSlides,
    toggleStar,
    getAiPanelState,
    updateAiPanelState,
    userProfile,
  } = useWorkspaceStore(
    useShallow((s) => ({
      doc: s.slides.find((sl) => sl.id === presentationId) || s.slides[0],
      updateSlide: s.updateSlide,
      replacePresentationSlides: s.replacePresentationSlides,
      toggleStar: s.toggleStar,
      getAiPanelState: s.getAiPanelState,
      updateAiPanelState: s.updateAiPanelState,
      userProfile: s.userProfile,
      panelStateForDoc: s.aiPanelState?.[presentationId],
    }))
  );

  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [editingElementId, setEditingElementId] = useState<string | null>(null);

  // View & Inspector states
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [exportingLabel, setExportingLabel] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'normal' | 'sorter'>('normal');
  const [zoomLevel, setZoomLevel] = useState(100);
  const [showFilmstrip, setShowFilmstrip] = useState(true);
  const [showNotes, setShowNotes] = useState(true);
  const [showGridlines, setShowGridlines] = useState(false);
  const [activeRibbonTab, setActiveRibbonTab] = useState<SlideRibbonTab>('home');
  const [showAnimationPane, setShowAnimationPane] = useState(false);
  const [showFormatPane, setShowFormatPane] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [formatPainterStyle, setFormatPainterStyle] = useState<Partial<SlideElement> | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [sectionDialog, setSectionDialog] = useState<{ open: boolean; mode: 'add' | 'rename'; slideIdx: number; initialName?: string }>({
    open: false,
    mode: 'add',
    slideIdx: 0,
  });

  // Live animation & transition preview triggers
  const [previewTick, setPreviewTick] = useState(0);
  const [previewMode, setPreviewMode] = useState<'none' | 'transition' | 'animations'>('none');

  // Slide Show / Presenter state
  const [presentState, setPresentState] = useState<{ open: boolean; mode: 'fullscreen' | 'presenter'; startIdx: number }>({
    open: false,
    mode: 'fullscreen',
    startIdx: 0,
  });

  // Modals
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [chartModalState, setChartModalState] = useState<{ open: boolean; type: SlideChartData['chartType'] }>({ open: false, type: 'bar' });
  const [findReplaceOpen, setFindReplaceOpen] = useState(false);
  const [statsModalOpen, setStatsModalOpen] = useState(false);
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [equationModalOpen, setEquationModalOpen] = useState(false);
  const [slideNumberModalOpen, setSlideNumberModalOpen] = useState(false);
  const [workspaceImagePickerOpen, setWorkspaceImagePickerOpen] = useState(false);
  const [imageUrlModalOpen, setImageUrlModalOpen] = useState(false);
  const [bgWorkspaceImagePickerOpen, setBgWorkspaceImagePickerOpen] = useState(false);
  const [bgImageUrlModalOpen, setBgImageUrlModalOpen] = useState(false);
  const [mediaUrlModal, setMediaUrlModal] = useState<{ open: boolean; kind: 'video' | 'audio' }>({ open: false, kind: 'video' });

  // Undo / Redo Stacks (slides + deck-level theme, aspectRatio, slideNumberConfig) + Clipboard
  type DeckUndoSnapshot = {
    slides: SlidePage[];
    theme?: SlideThemeId;
    aspectRatio?: SlideAspectRatio;
    slideNumberConfig?: SlideNumberConfig;
  };
  const undoStackRef = useRef<DeckUndoSnapshot[]>([]);
  const redoStackRef = useRef<DeckUndoSnapshot[]>([]);
  const [historyCounters, setHistoryCounters] = useState({ undo: 0, redo: 0 });
  const clipboardElementRef = useRef<SlideElement | null>(null);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastHistoryAtRef = useRef<number>(0);

  // Zustand updates slide arrays immutably; direct O(1) structural snapshot avoids multi-MB base64 cloning lag during Undo/Redo.
  const cloneSlidesSafe = (list: SlidePage[]): SlidePage[] => [...list];
  const captureDeckSnapshot = (live: PresentationItem): DeckUndoSnapshot => ({
    slides: cloneSlidesSafe(live.slides),
    theme: live.theme,
    aspectRatio: live.aspectRatio,
    slideNumberConfig: live.slideNumberConfig,
  });

  const pulseSaved = useCallback(() => {
    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    setSaveStatus('saving');
    pulseTimerRef.current = setTimeout(() => {
      pulseTimerRef.current = null;
      setSaveStatus('saved');
    }, 180);
  }, []);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    };
  }, []);

  const pushUndoSnapshot = useCallback(() => {
    const liveDoc = useWorkspaceStore.getState().slides.find((s) => s.id === presentationId) || doc;
    if (!liveDoc) return;
    undoStackRef.current.push(captureDeckSnapshot(liveDoc));
    if (undoStackRef.current.length > 50) undoStackRef.current.shift();
    redoStackRef.current = [];
    setHistoryCounters({ undo: undoStackRef.current.length, redo: 0 });
  }, [presentationId, doc]);

  const applyDeckSnapshot = useCallback(
    (snap: DeckUndoSnapshot, targetId: string) => {
      updateSlide(targetId, {
        slides: snap.slides,
        theme: snap.theme,
        aspectRatio: snap.aspectRatio,
        slideNumberConfig: snap.slideNumberConfig,
      });
    },
    [updateSlide]
  );

  const handleUndo = useCallback(() => {
    const now = performance.now();
    if (now - lastHistoryAtRef.current < 40) return;
    lastHistoryAtRef.current = now;
    if (undoStackRef.current.length === 0) return;
    const liveDoc = useWorkspaceStore.getState().slides.find((s) => s.id === presentationId) || doc;
    if (!liveDoc) return;
    const prev = undoStackRef.current.pop()!;
    redoStackRef.current.push(captureDeckSnapshot(liveDoc));
    if (redoStackRef.current.length > 50) redoStackRef.current.shift();
    applyDeckSnapshot(prev, liveDoc.id);
    setActiveSlideIndex((i) => Math.max(0, Math.min(prev.slides.length - 1, i)));
    setHistoryCounters({ undo: undoStackRef.current.length, redo: redoStackRef.current.length });
    pulseSaved();
  }, [presentationId, doc, applyDeckSnapshot, pulseSaved]);

  const handleRedo = useCallback(() => {
    const now = performance.now();
    if (now - lastHistoryAtRef.current < 40) return;
    lastHistoryAtRef.current = now;
    if (redoStackRef.current.length === 0) return;
    const liveDoc = useWorkspaceStore.getState().slides.find((s) => s.id === presentationId) || doc;
    if (!liveDoc) return;
    const next = redoStackRef.current.pop()!;
    undoStackRef.current.push(captureDeckSnapshot(liveDoc));
    if (undoStackRef.current.length > 50) undoStackRef.current.shift();
    applyDeckSnapshot(next, liveDoc.id);
    setActiveSlideIndex((i) => Math.max(0, Math.min(next.slides.length - 1, i)));
    setHistoryCounters({ undo: undoStackRef.current.length, redo: redoStackRef.current.length });
    pulseSaved();
  }, [presentationId, doc, replacePresentationSlides, pulseSaved]);

  const safeSlideIdx = doc ? Math.max(0, Math.min(doc.slides.length - 1, activeSlideIndex)) : 0;
  const currentSlide = doc?.slides[safeSlideIdx];
  const selectedElement = useMemo(
    () => currentSlide?.elements.find((e) => e.id === selectedElementId),
    [currentSlide, selectedElementId]
  );

  // Slide Mutations
  const commitSlides = useCallback(
    (nextSlides: SlidePage[], pushHistory = true) => {
      if (!doc) return;
      if (pushHistory) pushUndoSnapshot();
      replacePresentationSlides(doc.id, nextSlides);
      pulseSaved();
    },
    [doc, pushUndoSnapshot, replacePresentationSlides, pulseSaved]
  );

  const handleUpdateElementById = useCallback(
    (elId: string, patch: Partial<SlideElement>, pushHistory = true) => {
      if (!doc || !currentSlide) return;
      if (pushHistory) pushUndoSnapshot();
      const nextSlides = doc.slides.map((sl, idx) =>
        idx === safeSlideIdx
          ? {
              ...sl,
              elements: sl.elements.map((el) => (el.id === elId ? { ...el, ...patch } : el)),
              ...(patch.content !== undefined && sl.elements.find((e) => e.id === elId)?.type === 'title'
                ? { title: String(patch.content).split('\n')[0].slice(0, 48) || sl.title }
                : {}),
            }
          : sl
      );
      replacePresentationSlides(doc.id, nextSlides);
      pulseSaved();
    },
    [doc, currentSlide, safeSlideIdx, pushUndoSnapshot, replacePresentationSlides, pulseSaved]
  );

  const handleNewSlide = (layout: SlideLayoutType = 'title_content') => {
    if (!doc) return;
    const themeId = (doc.theme || 'docium_emerald') as SlideThemeId;
    const page = createBlankSlidePage(layout, themeId, safeSlideIdx + 1);
    const nextSlides = [...doc.slides];
    nextSlides.splice(safeSlideIdx + 1, 0, page);
    commitSlides(nextSlides);
    setActiveSlideIndex(safeSlideIdx + 1);
    setSelectedElementId(null);
  };

  const handleDuplicateSlide = (targetIdx = safeSlideIdx) => {
    if (!doc || !doc.slides[targetIdx]) return;
    const target = doc.slides[targetIdx];
    const cloned: SlidePage = {
      ...cloneSlidesSafe([target])[0],
      id: `slide-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `${target.title} (Copy)`,
      elements: target.elements.map((el, i) => ({ ...cloneSlidesSafe([{ ...target, elements: [el] }])[0].elements[0], id: `el-${Date.now()}-${i}` })),
    };
    const nextSlides = [...doc.slides];
    nextSlides.splice(targetIdx + 1, 0, cloned);
    commitSlides(nextSlides);
    setActiveSlideIndex(targetIdx + 1);
  };

  const handleDeleteSlide = (targetIdx = safeSlideIdx) => {
    if (!doc || doc.slides.length <= 1) return;
    const nextSlides = doc.slides.filter((_, i) => i !== targetIdx);
    commitSlides(nextSlides);
    setActiveSlideIndex(Math.min(targetIdx, nextSlides.length - 1));
    setSelectedElementId(null);
  };

  const handleMoveSlide = (fromIdx: number, toIdx: number) => {
    if (!doc || fromIdx < 0 || toIdx < 0 || fromIdx >= doc.slides.length || toIdx >= doc.slides.length) return;
    const nextSlides = [...doc.slides];
    const [moved] = nextSlides.splice(fromIdx, 1);
    nextSlides.splice(toIdx, 0, moved);
    commitSlides(nextSlides);
    setActiveSlideIndex(toIdx);
  };

  const handleSetLayout = (layout: SlideLayoutType) => {
    if (!doc || !currentSlide) return;
    const themeId = (currentSlide.theme || doc.theme || 'docium_emerald') as SlideThemeId;
    const existingTitle = currentSlide.elements.find((e) => e.type === 'title')?.content;
    const existingSubtitle = currentSlide.elements.find((e) => e.type === 'subtitle')?.content;
    const existingBodies = currentSlide.elements.filter((e) => e.type === 'text').map((e) => e.content);
    const existingMedia = currentSlide.elements.filter((e) => e.type === 'image' || e.type === 'table' || e.type === 'chart');

    let nextEls = createElementsForLayout(layout, themeId, safeSlideIdx);
    let bodyPtr = 0;
    nextEls = nextEls.map((el) => {
      if (el.type === 'title' && existingTitle) return { ...el, content: existingTitle };
      if (el.type === 'subtitle' && existingSubtitle) return { ...el, content: existingSubtitle };
      if (el.type === 'text' && existingBodies[bodyPtr]) {
        return { ...el, content: existingBodies[bodyPtr++] };
      }
      return el;
    });
    if (existingMedia.length > 0 && layout !== 'blank') {
      nextEls = [...nextEls, ...existingMedia];
    }

    const nextSlides = doc.slides.map((sl, i) => (i === safeSlideIdx ? { ...sl, layout, elements: nextEls } : sl));
    commitSlides(nextSlides);
    setSelectedElementId(nextEls[0]?.id || null);
  };

  const handleInsertElement = (type: SlideElement['type'], shapeKind?: SlideShapeKind, customX?: number, customY?: number, customContent?: string) => {
    if (!doc || !currentSlide) return;
    const theme = getThemeDefinition(currentSlide.theme || doc.theme);
    const id = `el-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const isLineShape =
      shapeKind === 'line' ||
      shapeKind === 'line_arrow' ||
      shapeKind === 'line_left_arrow' ||
      shapeKind === 'line_double_arrow' ||
      shapeKind === 'connector';
    const isPerfectShape =
      shapeKind === 'square' ||
      shapeKind === 'circle' ||
      shapeKind === 'ring' ||
      shapeKind === 'equilateral_triangle' ||
      shapeKind === 'donut_ring' ||
      shapeKind === 'dashed_ring';
    const newEl: SlideElement = {
      id,
      type,
      shapeKind,
      content:
        customContent !== undefined
          ? customContent
          : type === 'shape'
          ? isLineShape
            ? ''
            : 'Label'
          : type === 'code'
          ? 'const metric = await compute();\nreturn metric.summary;'
          : type === 'equation'
          ? 'E = mc^2'
          : type === 'link'
          ? 'Open Resource Link'
          : 'Click to edit text',
      x: customX ?? 20,
      y: customY ?? 30,
      width: type === 'shape' && isLineShape ? 45 : type === 'shape' && isPerfectShape ? 18 : type === 'shape' ? 24 : 48,
      height: type === 'shape' && isLineShape ? 8 : type === 'shape' && isPerfectShape ? 32 : type === 'shape' ? 24 : 18,
      fontSize: type === 'equation' ? 28 : type === 'code' ? 14 : 18,
      color: type === 'shape' ? '#FFFFFF' : theme.bodyColor,
      bgColor: type === 'shape' ? theme.accentColor : undefined,
      textAlign: type === 'shape' || type === 'equation' ? 'center' : 'left',
      verticalAlign: type === 'shape' || type === 'equation' ? 'middle' : 'top',
    };
    const nextSlides = doc.slides.map((sl, i) => (i === safeSlideIdx ? { ...sl, elements: [...sl.elements, newEl] } : sl));
    commitSlides(nextSlides);
    setSelectedElementId(id);
    if (customContent === undefined && (type === 'text' || type === 'equation' || type === 'code')) {
      setEditingElementId(id);
    }
  };

  const handleInsertImageSrc = (src: string, alt?: string) => {
    if (!doc || !currentSlide || !src) return;
    const id = `el-img-${Date.now()}`;
    const newEl: SlideElement = {
      id,
      type: 'image',
      content: src,
      imageAlt: alt || 'Slide image',
      imageFit: 'contain',
      x: 26,
      y: 22,
      width: 48,
      height: 56,
      borderRadius: 8,
    };
    const nextSlides = doc.slides.map((sl, i) => (i === safeSlideIdx ? { ...sl, elements: [...sl.elements, newEl] } : sl));
    commitSlides(nextSlides);
    setSelectedElementId(id);
  };

  const handleInsertMediaSrc = (
    kind: 'video' | 'audio',
    src: string,
    title?: string,
    extra?: Partial<SlideMediaData>
  ) => {
    if (!doc || !currentSlide || !src) return;
    const id = `el-${kind}-${Date.now()}`;
    const isVideo = kind === 'video';
    const mediaData: SlideMediaData = {
      kind,
      src,
      title: title || (isVideo ? 'Embedded Video' : 'Audio Track'),
      controls: true,
      autoplay: false,
      loop: false,
      muted: false,
      ...extra,
    };
    const newEl: SlideElement = {
      id,
      type: kind,
      content: mediaData.title || src,
      x: isVideo ? 20 : 32,
      y: isVideo ? 20 : 72,
      width: isVideo ? 60 : 36,
      height: isVideo ? 58 : 16,
      borderRadius: 12,
      mediaData,
    };
    const nextSlides = doc.slides.map((sl, i) => (i === safeSlideIdx ? { ...sl, elements: [...sl.elements, newEl] } : sl));
    commitSlides(nextSlides);
    setSelectedElementId(id);
  };

  const handleDeleteElement = useCallback(
    (elId: string) => {
      if (!doc || !currentSlide) return;
      const nextSlides = doc.slides.map((sl, i) =>
        i === safeSlideIdx ? { ...sl, elements: sl.elements.filter((e) => e.id !== elId) } : sl
      );
      commitSlides(nextSlides);
      if (selectedElementId === elId) setSelectedElementId(null);
      if (editingElementId === elId) setEditingElementId(null);
    },
    [doc, currentSlide, safeSlideIdx, commitSlides, selectedElementId, editingElementId]
  );

  const handleDuplicateElement = useCallback(
    (elId: string) => {
      if (!doc || !currentSlide) return;
      const src = currentSlide.elements.find((e) => e.id === elId);
      if (!src) return;
      const cloned: SlideElement = {
        ...JSON.parse(JSON.stringify(src)),
        id: `el-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        x: Math.min(88, src.x + 3),
        y: Math.min(88, src.y + 3),
      };
      const nextSlides = doc.slides.map((sl, i) => (i === safeSlideIdx ? { ...sl, elements: [...sl.elements, cloned] } : sl));
      commitSlides(nextSlides);
      setSelectedElementId(cloned.id);
    },
    [doc, currentSlide, safeSlideIdx, commitSlides]
  );

  const handleCopyElement = () => {
    if (selectedElement) {
      clipboardElementRef.current = JSON.parse(JSON.stringify(selectedElement));
      if (selectedElement.content) {
        try {
          navigator.clipboard.writeText(selectedElement.content);
        } catch {}
      }
    }
  };

  const handleCutElement = () => {
    if (!selectedElement) return;
    handleCopyElement();
    handleDeleteElement(selectedElement.id);
  };

  const handlePasteElement = async () => {
    if (!doc || !currentSlide) return;
    if (clipboardElementRef.current) {
      const cloned: SlideElement = {
        ...JSON.parse(JSON.stringify(clipboardElementRef.current)),
        id: `el-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        x: Math.min(88, clipboardElementRef.current.x + 4),
        y: Math.min(88, clipboardElementRef.current.y + 4),
      };
      const nextSlides = doc.slides.map((sl, i) => (i === safeSlideIdx ? { ...sl, elements: [...sl.elements, cloned] } : sl));
      commitSlides(nextSlides);
      setSelectedElementId(cloned.id);
      return;
    }
    try {
      const txt = await navigator.clipboard.readText();
      if (txt?.trim()) {
        handleInsertElement('text', undefined, 16, 28, txt.trim());
      }
    } catch {}
  };

  const handleToggleFormatPainter = () => {
    if (formatPainterStyle) {
      setFormatPainterStyle(null);
      return;
    }
    if (!selectedElement) return;
    setFormatPainterStyle({
      fontFamily: selectedElement.fontFamily,
      fontSize: selectedElement.fontSize,
      color: selectedElement.color,
      bgColor: selectedElement.bgColor,
      gradient: selectedElement.gradient,
      bold: selectedElement.bold,
      italic: selectedElement.italic,
      underline: selectedElement.underline,
      strikethrough: selectedElement.strikethrough,
      textAlign: selectedElement.textAlign,
      verticalAlign: selectedElement.verticalAlign,
      borderRadius: selectedElement.borderRadius,
      borderColor: selectedElement.borderColor,
      borderWidth: selectedElement.borderWidth,
      shadow: selectedElement.shadow,
    });
  };

  const handleSelectStageElement = (id: string | null) => {
    if (id && formatPainterStyle) {
      handleUpdateElementById(id, formatPainterStyle);
      setFormatPainterStyle(null);
    }
    setSelectedElementId(id);
  };

  const handleArrangeElement = (mode: ArrangeMode) => {
    if (!doc || !currentSlide) return;
    if ((mode === 'distribute_h' || mode === 'distribute_v') && currentSlide.elements.length >= 2) {
      const els = [...currentSlide.elements];
      if (mode === 'distribute_h') {
        const sorted = [...els].sort((a, b) => a.x - b.x);
        const totalW = sorted.reduce((sum, e) => sum + e.width, 0);
        const startX = 6;
        const gap = Math.max(2, (88 - totalW) / Math.max(1, sorted.length - 1));
        let cursor = startX;
        const posMap = new Map<string, number>();
        for (const item of sorted) {
          posMap.set(item.id, Math.round(cursor * 10) / 10);
          cursor += item.width + gap;
        }
        const nextSlides = doc.slides.map((sl, i) =>
          i === safeSlideIdx ? { ...sl, elements: sl.elements.map((e) => ({ ...e, x: posMap.get(e.id) ?? e.x })) } : sl
        );
        commitSlides(nextSlides);
      } else {
        const sorted = [...els].sort((a, b) => a.y - b.y);
        const totalH = sorted.reduce((sum, e) => sum + e.height, 0);
        const startY = 8;
        const gap = Math.max(2, (84 - totalH) / Math.max(1, sorted.length - 1));
        let cursor = startY;
        const posMap = new Map<string, number>();
        for (const item of sorted) {
          posMap.set(item.id, Math.round(cursor * 10) / 10);
          cursor += item.height + gap;
        }
        const nextSlides = doc.slides.map((sl, i) =>
          i === safeSlideIdx ? { ...sl, elements: sl.elements.map((e) => ({ ...e, y: posMap.get(e.id) ?? e.y })) } : sl
        );
        commitSlides(nextSlides);
      }
      return;
    }

    if (!selectedElement) return;
    const curEls = [...currentSlide.elements];
    const idx = curEls.findIndex((e) => e.id === selectedElement.id);
    if (idx < 0) return;

    if (mode === 'front') {
      const [item] = curEls.splice(idx, 1);
      item.zIndex = curEls.length + 2;
      curEls.push(item);
    } else if (mode === 'back') {
      const [item] = curEls.splice(idx, 1);
      item.zIndex = 1;
      curEls.unshift(item);
    } else if (mode === 'forward' && idx < curEls.length - 1) {
      [curEls[idx], curEls[idx + 1]] = [curEls[idx + 1], curEls[idx]];
    } else if (mode === 'backward' && idx > 0) {
      [curEls[idx], curEls[idx - 1]] = [curEls[idx - 1], curEls[idx]];
    } else if (mode === 'align_left') curEls[idx] = { ...curEls[idx], x: 5 };
    else if (mode === 'align_center') curEls[idx] = { ...curEls[idx], x: Math.max(0, 50 - curEls[idx].width / 2) };
    else if (mode === 'align_right') curEls[idx] = { ...curEls[idx], x: Math.max(0, 95 - curEls[idx].width) };
    else if (mode === 'align_top') curEls[idx] = { ...curEls[idx], y: 6 };
    else if (mode === 'align_middle') curEls[idx] = { ...curEls[idx], y: Math.max(0, 50 - curEls[idx].height / 2) };
    else if (mode === 'align_bottom') curEls[idx] = { ...curEls[idx], y: Math.max(0, 94 - curEls[idx].height) };

    const nextSlides = doc.slides.map((sl, i) => (i === safeSlideIdx ? { ...sl, elements: curEls } : sl));
    commitSlides(nextSlides);
  };

  // Export / Import / Print
  const handleExportPptx = async () => {
    if (!doc) return;
    const blob = await exportPresentationToPptx(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'presentation'}.pptx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async (withNotes = false) => {
    if (!doc || exportingLabel) return;
    setExportingLabel('Exporting PDF...');
    try {
      await exportPresentationToPdf(doc, withNotes, (cur, total) => {
        setExportingLabel(`Exporting PDF (${cur}/${total})...`);
      });
    } catch (err: any) {
      void showAppAlert(err?.message || 'Failed to export PDF presentation.', {
        title: 'PDF Export Error',
        tone: 'danger',
      });
    } finally {
      setExportingLabel(null);
    }
  };

  const handleExportHtml = () => {
    if (!doc) return;
    const html = exportPresentationToHtml(doc);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'presentation'}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (file: File) => {
    if (!doc) return;
    try {
      const { slides: imported } = await importPptxFile(file);
      commitSlides(imported);
      setActiveSlideIndex(0);
      setSelectedElementId(null);
    } catch (err: any) {
      void showAppAlert(err?.message || 'Failed to import PPTX file.', {
        title: 'Import Failed',
        tone: 'danger',
      });
    }
  };

  // Keyboard shortcuts across Presentation Editor (above early return so hook order never changes)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (presentState.open) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }

      if (e.key === 'F5') {
        e.preventDefault();
        setPresentState({ open: true, mode: 'fullscreen', startIdx: e.shiftKey ? safeSlideIdx : 0 });
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo(); else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); handleRedo(); return; }
      if (mod && e.key.toLowerCase() === 'h') { e.preventDefault(); setFindReplaceOpen(true); return; }
      if (mod && e.key.toLowerCase() === 'p') { e.preventDefault(); if (doc) printPresentation(doc, false); return; }

      if (selectedElement && !editingElementId) {
        if (mod && e.key.toLowerCase() === 'c') { e.preventDefault(); handleCopyElement(); return; }
        if (mod && e.key.toLowerCase() === 'x') { e.preventDefault(); handleCutElement(); return; }
        if (mod && e.key.toLowerCase() === 'v') { e.preventDefault(); handlePasteElement(); return; }
        if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); handleDuplicateElement(selectedElement.id); return; }
        if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); handleUpdateElementById(selectedElement.id, { bold: !selectedElement.bold }); return; }
        if (mod && e.key.toLowerCase() === 'i') { e.preventDefault(); handleUpdateElementById(selectedElement.id, { italic: !selectedElement.italic }); return; }
        if (mod && e.key.toLowerCase() === 'u') { e.preventDefault(); handleUpdateElementById(selectedElement.id, { underline: !selectedElement.underline }); return; }
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); handleDeleteElement(selectedElement.id); return; }

        const step = e.shiftKey ? 2 : 0.5;
        if (e.key === 'ArrowLeft') { e.preventDefault(); handleUpdateElementById(selectedElement.id, { x: Math.max(-5, selectedElement.x - step) }); return; }
        if (e.key === 'ArrowRight') { e.preventDefault(); handleUpdateElementById(selectedElement.id, { x: Math.min(95, selectedElement.x + step) }); return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); handleUpdateElementById(selectedElement.id, { y: Math.max(-5, selectedElement.y - step) }); return; }
        if (e.key === 'ArrowDown') { e.preventDefault(); handleUpdateElementById(selectedElement.id, { y: Math.min(95, selectedElement.y + step) }); return; }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Register live presentation hooks for AI agent & exports
  useEffect(() => {
    if (!doc?.id) return;
    slideRegistry.register(doc.id, {
      onBeforeMutation: () => pushUndoSnapshot(),
      onAfterMutation: () => pulseSaved(),
      onSelectSlide: (idx) => setActiveSlideIndex(idx),
      onExport: (fmt) => {
        if (fmt === 'pptx') void handleExportPptx();
        else if (fmt === 'html') handleExportHtml();
        else if (fmt === 'pdf') void handleExportPdf(false);
      },
    });
    return () => slideRegistry.unregister(doc.id);
  });

  if (!doc || !currentSlide) return null;

  return (
    <div className="flex flex-col h-full bg-[var(--background)] relative">
      {isFocusMode && (
        <button
          type="button"
          onClick={() => setIsFocusMode(false)}
          className="fixed right-4 top-4 z-50 flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)] shadow-lg hover:bg-[var(--accent)] cursor-pointer"
          title="Exit Focus Mode (Esc)"
        >
          <Minimize2 className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span>Exit Focus</span>
        </button>
      )}

      {!isFocusMode && (
        <SlideTopBar
          title={doc.title}
          onTitleChange={(newTitle) => {
            updateSlide(doc.id, { title: newTitle });
            pulseSaved();
          }}
          saveStatus={saveStatus}
          exportingLabel={exportingLabel}
          starred={doc.starred}
          onToggleStar={() => toggleStar(doc.id)}
          showBackToHome={showBackToHome}
          aiDocked={getAiPanelState(presentationId).mode === 'docked'}
          onToggleAiPanel={() => {
            const m = getAiPanelState(presentationId).mode;
            updateAiPanelState(presentationId, { mode: m === 'docked' ? 'minimized' : 'docked' });
          }}
          onUndo={handleUndo}
          onRedo={handleRedo}
          canUndo={historyCounters.undo > 0}
          canRedo={historyCounters.redo > 0}
          onStartSlideshow={() => setPresentState({ open: true, mode: 'fullscreen', startIdx: 0 })}
          onStartPresenterView={() => setPresentState({ open: true, mode: 'presenter', startIdx: safeSlideIdx })}
          onExportPptx={handleExportPptx}
          onExportPdf={(withNotes) => void handleExportPdf(Boolean(withNotes))}
          onExportHtml={handleExportHtml}
          onPrint={(withNotes) => void printPresentation(doc, Boolean(withNotes))}
          onImportFile={handleImportFile}
          onOpenVersionHistory={() => setVersionHistoryOpen(true)}
          onOpenStatsModal={() => setStatsModalOpen(true)}
          onOpenFindReplace={() => setFindReplaceOpen(true)}
        />
      )}

      <PresentationRibbon
        doc={doc}
        currentSlide={currentSlide}
        selectedElement={selectedElement}
        activeTab={activeRibbonTab}
        onActiveTabChange={setActiveRibbonTab}
        viewMode={viewMode}
        showFilmstrip={showFilmstrip}
        showNotes={showNotes}
        showGridlines={showGridlines}
        showAnimationPane={showAnimationPane}
        showFormatPane={showFormatPane}
        formatPainterActive={Boolean(formatPainterStyle)}
        zoomLevel={zoomLevel}
        isFocusMode={isFocusMode}
        onCut={handleCutElement}
        onCopy={handleCopyElement}
        onPaste={() => void handlePasteElement()}
        onToggleFormatPainter={handleToggleFormatPainter}
        onDuplicateElement={() => selectedElement && handleDuplicateElement(selectedElement.id)}
        onDeleteElement={() => selectedElement && handleDeleteElement(selectedElement.id)}
        onNewSlide={handleNewSlide}
        onDuplicateSlide={() => handleDuplicateSlide(safeSlideIdx)}
        onSetLayout={handleSetLayout}
        onSectionAction={(act) => {
          if (act === 'add') {
            setSectionDialog({ open: true, mode: 'add', slideIdx: safeSlideIdx, initialName: `Section ${doc.slides.filter((s) => s.sectionName).length + 1}` });
          } else if (act === 'rename') {
            // Find owning section for safeSlideIdx
            let ownerIdx = safeSlideIdx;
            while (ownerIdx > 0 && !doc.slides[ownerIdx]?.sectionName) ownerIdx--;
            setSectionDialog({
              open: true,
              mode: 'rename',
              slideIdx: ownerIdx,
              initialName: doc.slides[ownerIdx]?.sectionName || 'Default Section',
            });
          } else if (act === 'remove') {
            let ownerIdx = safeSlideIdx;
            while (ownerIdx > 0 && !doc.slides[ownerIdx]?.sectionName) ownerIdx--;
            if (doc.slides[ownerIdx]?.sectionName) {
              const nextSlides = doc.slides.map((sl, i) => (i === ownerIdx ? { ...sl, sectionName: undefined } : sl));
              commitSlides(nextSlides);
            }
          } else if (act === 'clear_all') {
            const nextSlides = doc.slides.map((sl) => ({ ...sl, sectionName: undefined }));
            commitSlides(nextSlides);
            setCollapsedSections({});
          } else if (act === 'collapse_all') {
            const next: Record<string, boolean> = {};
            doc.slides.forEach((sl) => {
              if (sl.sectionName) next[sl.id] = true;
            });
            setCollapsedSections(next);
          } else if (act === 'expand_all') {
            setCollapsedSections({});
          }
        }}
        onUpdateElement={(patch) => {
          if (selectedElement) {
            handleUpdateElementById(selectedElement.id, patch);
          } else if (currentSlide.elements[0]) {
            handleUpdateElementById(currentSlide.elements[0].id, patch);
          }
        }}
        onInsertElement={(type, shapeKind) => handleInsertElement(type, shapeKind)}
        onInsertImageFile={(file) => {
          const reader = new FileReader();
          reader.onload = (ev) => {
            const src = ev.target?.result as string;
            if (src) handleInsertImageSrc(src, file.name);
          };
          reader.readAsDataURL(file);
        }}
        onOpenWorkspaceImagePicker={() => setWorkspaceImagePickerOpen(true)}
        onOpenImageUrlDialog={() => setImageUrlModalOpen(true)}
        onInsertMediaFile={(kind, file) => {
          if (file.size > 25 * 1024 * 1024) {
            void showAppAlert(
              'Media file exceeds 25 MB browser storage limit. Consider linking an online video/audio URL instead.',
              { title: 'File Too Large', tone: 'warning' }
            );
            return;
          }
          const reader = new FileReader();
          reader.onload = (ev) => {
            const src = ev.target?.result as string;
            if (src) {
              handleInsertMediaSrc(kind, src, file.name, { mimeType: file.type || undefined });
            }
          };
          reader.readAsDataURL(file);
        }}
        onOpenMediaUrlDialog={(kind) => setMediaUrlModal({ open: true, kind })}
        onOpenTableModal={() => setTableModalOpen(true)}
        onOpenChartModal={(type) => setChartModalState({ open: true, type })}
        onOpenEquationModal={() => setEquationModalOpen(true)}
        onInsertSymbol={(sym) => {
          if (selectedElement && selectedElement.type !== 'image' && selectedElement.type !== 'chart' && selectedElement.type !== 'table') {
            handleUpdateElementById(selectedElement.id, { content: `${selectedElement.content || ''}${sym}` });
          } else {
            handleInsertElement('text', undefined, 25, 35, sym);
          }
        }}
        onOpenLinkModal={() => {
          if (!selectedElement) {
            handleInsertElement('link', undefined, 24, 42, 'https://docium.app');
          } else {
            setLinkModalOpen(true);
          }
        }}
        onOpenSlideNumberModal={() => setSlideNumberModalOpen(true)}
        onArrangeElement={handleArrangeElement}
        onApplyTheme={(themeId) => {
          pushUndoSnapshot();
          slideRegistry.executeSlideAction('apply_presentation_theme', { theme: themeId }, doc.id);
          pulseSaved();
        }}
        onUpdateSlideBg={(bgColor, bgGradient, applyToAll, extra) => {
          const nextSlides = doc.slides.map((sl, i) =>
            applyToAll || i === safeSlideIdx
              ? {
                  ...sl,
                  ...(bgColor !== undefined ? { bgColor } : {}),
                  ...(bgGradient !== undefined ? { bgGradient } : bgColor !== undefined ? { bgGradient: undefined } : {}),
                  ...(extra?.clearBgImage
                    ? { bgImage: undefined, bgOverlayColor: undefined }
                    : {
                        ...(extra?.bgImage !== undefined ? { bgImage: extra.bgImage } : {}),
                        ...(extra?.bgImageFit !== undefined ? { bgImageFit: extra.bgImageFit } : {}),
                        ...(extra?.bgImageOpacity !== undefined ? { bgImageOpacity: extra.bgImageOpacity } : {}),
                      }),
                }
              : sl
          );
          commitSlides(nextSlides);
        }}
        onInsertBgImageFile={(file) => {
          const reader = new FileReader();
          reader.onload = (ev) => {
            const src = ev.target?.result as string;
            if (src) {
              const nextSlides = doc.slides.map((sl, i) =>
                i === safeSlideIdx ? { ...sl, bgImage: src, bgImageFit: 'cover' as const } : sl
              );
              commitSlides(nextSlides);
            }
          };
          reader.readAsDataURL(file);
        }}
        onOpenBgWorkspaceImagePicker={() => setBgWorkspaceImagePickerOpen(true)}
        onOpenBgImageUrlDialog={() => setBgImageUrlModalOpen(true)}
        onChangeAspectRatio={(ratio: SlideAspectRatio) => {
          pushUndoSnapshot();
          updateSlide(doc.id, { aspectRatio: ratio });
          pulseSaved();
        }}
        onUpdateTransition={(patch, applyToAll) => {
          const nextSlides = doc.slides.map((sl, i) =>
            applyToAll || i === safeSlideIdx
              ? {
                  ...sl,
                  transition: {
                    type: patch.type ?? sl.transition?.type ?? 'fade',
                    durationMs: patch.durationMs ?? sl.transition?.durationMs ?? 500,
                    direction: patch.direction ?? sl.transition?.direction,
                    advanceOnClick: patch.advanceOnClick ?? sl.transition?.advanceOnClick ?? true,
                    advanceAfterMs:
                      'advanceAfterMs' in patch ? patch.advanceAfterMs : sl.transition?.advanceAfterMs,
                    contentOnly: 'contentOnly' in patch ? patch.contentOnly : sl.transition?.contentOnly,
                  },
                }
              : sl
          );
          commitSlides(nextSlides);
        }}
        onPreviewTransition={() => {
          setPreviewMode('transition');
          setPreviewTick((t) => t + 1);
          setTimeout(() => setPreviewMode('none'), (currentSlide.transition?.durationMs || 500) + 120);
        }}
        onApplyAnimation={(effect: SlideAnimationEffect, category: SlideAnimationCategory) => {
          if (!selectedElement) return;
          const info = SLIDE_ANIMATION_CATALOG.find((c) => c.id === effect);
          const maxOrder = currentSlide.elements.reduce((m, el) => Math.max(m, el.animation?.order || 0), 0);
          const anim: SlideAnimationConfig = {
            id: `anim-${Date.now()}`,
            category,
            effect,
            direction: 'from_bottom',
            trigger: selectedElement.animation?.trigger || 'on_click',
            durationMs: info?.defaultDurationMs || 500,
            delayMs: selectedElement.animation?.delayMs || 0,
            order: selectedElement.animation?.order || maxOrder + 1,
          };
          handleUpdateElementById(selectedElement.id, { animation: anim, animations: [anim] });
          setPreviewMode('animations');
          setPreviewTick((t) => t + 1);
          setTimeout(() => setPreviewMode('none'), anim.durationMs + anim.delayMs + 150);
        }}
        onUpdateAnimationConfig={(patch) => {
          if (!selectedElement?.animation) return;
          const updated: SlideAnimationConfig = { ...selectedElement.animation, ...patch };
          handleUpdateElementById(selectedElement.id, { animation: updated, animations: [updated] });
        }}
        onRemoveAnimation={() => {
          if (!selectedElement) return;
          handleUpdateElementById(selectedElement.id, { animation: undefined, animations: undefined });
        }}
        onPreviewAnimations={() => {
          setPreviewMode('animations');
          setPreviewTick((t) => t + 1);
          setTimeout(() => setPreviewMode('none'), 2200);
        }}
        onStartSlideshow={(fromCurrent) => setPresentState({ open: true, mode: 'fullscreen', startIdx: fromCurrent ? safeSlideIdx : 0 })}
        onStartPresenterView={() => setPresentState({ open: true, mode: 'presenter', startIdx: safeSlideIdx })}
        onToggleHideSlide={() => {
          const nextSlides = doc.slides.map((sl, i) => (i === safeSlideIdx ? { ...sl, hidden: !sl.hidden } : sl));
          commitSlides(nextSlides);
        }}
        onToggleFilmstrip={() => setShowFilmstrip((v) => !v)}
        onToggleNotes={() => setShowNotes((v) => !v)}
        onToggleAnimationPane={() => setShowAnimationPane((v) => !v)}
        onToggleFormatPane={() => setShowFormatPane((v) => !v)}
        onOpenFindReplace={() => setFindReplaceOpen(true)}
        onOpenStatsModal={() => setStatsModalOpen(true)}
        onOpenVersionHistory={() => setVersionHistoryOpen(true)}
        onSetViewMode={setViewMode}
        onToggleGridlines={() => setShowGridlines((v) => !v)}
        onChangeZoom={setZoomLevel}
        onToggleFocusMode={() => setIsFocusMode((v) => !v)}
      />

      {/* Main Split Workspace */}
      <div className="flex flex-1 overflow-hidden relative">
        {/* Left Slide Filmstrip (Collapsible) */}
        {viewMode === 'normal' && !isFocusMode && (
          showFilmstrip ? (
            <div className="w-56 border-r border-[var(--border)] bg-[var(--surface)] p-2.5 flex flex-col shrink-0 overflow-hidden select-none">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--border)]">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Slides ({doc.slides.length})
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleNewSlide('title_content')}
                    className="flex items-center gap-1 rounded bg-[var(--primary-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary)] hover:opacity-90 cursor-pointer"
                    title="Add New Slide"
                  >
                    <Plus className="h-3 w-3" /> New
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFilmstrip(false)}
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--accent)] hover:text-[var(--text)] cursor-pointer"
                    title="Collapse Slides Panel"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {doc.slides.map((s, idx) => {
                  const isCur = idx === safeSlideIdx;
                  const theme = getThemeDefinition(s.theme || doc.theme);
                  const bg = s.bgGradient || s.bgColor || theme.bgGradient || theme.bgColor;
                  const hasAnims = s.elements.some((e) => Boolean(e.animation));

                  // Find owning section header for collapsible grouping
                  let ownerSectionSlideId: string | null = null;
                  let ownerSectionName: string | null = null;
                  for (let j = idx; j >= 0; j--) {
                    if (doc.slides[j].sectionName) {
                      ownerSectionSlideId = doc.slides[j].id;
                      ownerSectionName = doc.slides[j].sectionName!;
                      break;
                    }
                  }
                  const isSectionStart = Boolean(s.sectionName);
                  const isSectionCollapsed = Boolean(ownerSectionSlideId && collapsedSections[ownerSectionSlideId]);
                  let sectionCount = 0;
                  if (isSectionStart) {
                    sectionCount = 1;
                    for (let k = idx + 1; k < doc.slides.length && !doc.slides[k].sectionName; k++) {
                      sectionCount++;
                    }
                  }

                  return (
                    <React.Fragment key={s.id}>
                      {isSectionStart && (
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedSections((prev) => ({ ...prev, [s.id]: !prev[s.id] }))
                          }
                          className="w-full flex items-center justify-between rounded-lg bg-[var(--accent)]/80 hover:bg-[var(--accent)] px-2 py-1 text-[11px] font-semibold text-[var(--text)] border border-[var(--border-subtle)] cursor-pointer mt-1"
                          title={ownerSectionName || s.sectionName}
                        >
                          <div className="flex items-center gap-1 min-w-0">
                            {isSectionCollapsed ? (
                              <ChevronRight className="h-3 w-3 shrink-0 text-[var(--primary)]" />
                            ) : (
                              <ChevronDown className="h-3 w-3 shrink-0 text-[var(--primary)]" />
                            )}
                            <span className="truncate">{s.sectionName}</span>
                          </div>
                          <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0 ml-1">
                            {sectionCount}
                          </span>
                        </button>
                      )}

                      {!isSectionCollapsed && (
                        <div
                          onClick={() => {
                            setActiveSlideIndex(idx);
                            setSelectedElementId(null);
                            setEditingElementId(null);
                          }}
                          className={`group relative rounded-xl border-2 p-1.5 cursor-pointer transition-all ${
                            isCur ? 'border-[var(--primary)] bg-[var(--primary-light)]/30 shadow-xs' : 'border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--primary)]/50'
                          }`}
                        >
                          <div className="flex items-center justify-between px-1 mb-1">
                            <span className="text-[10px] font-mono font-bold text-[var(--text-muted)]">{idx + 1}</span>
                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button type="button" disabled={idx === 0} onClick={(e) => { e.stopPropagation(); handleMoveSlide(idx, idx - 1); }} className="p-0.5 rounded hover:bg-[var(--accent)] disabled:opacity-30 cursor-pointer" title="Move Up">
                                <ArrowUp className="h-2.5 w-2.5" />
                              </button>
                              <button type="button" disabled={idx === doc.slides.length - 1} onClick={(e) => { e.stopPropagation(); handleMoveSlide(idx, idx + 1); }} className="p-0.5 rounded hover:bg-[var(--accent)] disabled:opacity-30 cursor-pointer" title="Move Down">
                                <ArrowDown className="h-2.5 w-2.5" />
                              </button>
                              <button type="button" onClick={(e) => { e.stopPropagation(); handleDuplicateSlide(idx); }} className="p-0.5 rounded hover:bg-[var(--accent)] cursor-pointer" title="Duplicate">
                                <Copy className="h-2.5 w-2.5" />
                              </button>
                              <button type="button" disabled={doc.slides.length <= 1} onClick={(e) => { e.stopPropagation(); handleDeleteSlide(idx); }} className="p-0.5 rounded text-rose-600 hover:bg-rose-50 disabled:opacity-30 cursor-pointer" title="Delete">
                                <Trash2 className="h-2.5 w-2.5" />
                              </button>
                            </div>
                          </div>

                          <div className="relative rounded-md border border-[var(--border-subtle)] overflow-hidden">
                            <SlideThumbnailPreview doc={doc} slide={s} slideIndex={idx} />
                            <div className="flex items-center gap-1 absolute bottom-1 right-1 z-20">
                              {hasAnims && (
                                <span className="rounded bg-black/45 p-0.5 backdrop-blur-[2px]" title="Has animations">
                                  <Film className="h-2.5 w-2.5 text-amber-400" />
                                </span>
                              )}
                              {s.hidden && (
                                <span className="rounded bg-black/45 p-0.5 backdrop-blur-[2px]" title="Hidden slide">
                                  <EyeOff className="h-2.5 w-2.5 text-amber-400" />
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="w-9 border-r border-[var(--border)] bg-[var(--surface)] py-2 flex flex-col items-center justify-between shrink-0 select-none">
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowFilmstrip(true)}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--accent)] hover:text-[var(--text)] cursor-pointer"
                  title="Expand Slides Panel"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleNewSlide('title_content')}
                  className="rounded bg-[var(--primary-light)] p-1 text-[var(--primary)] hover:opacity-90 cursor-pointer"
                  title="Add New Slide"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowFilmstrip(true)}
                className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                title="Expand Slides Panel"
              >
                Slides ({doc.slides.length})
              </button>
              <span className="text-[10px] font-mono text-[var(--primary)] font-bold">
                {safeSlideIdx + 1}
              </span>
            </div>
          )
        )}

        {/* Center Stage + Collapsible Speaker Notes + Status Bar */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          {viewMode === 'sorter' ? (
            <SlideSorterGrid
              doc={doc}
              activeSlideIndex={safeSlideIdx}
              onSelectSlide={setActiveSlideIndex}
              onOpenNormalView={(idx) => { setActiveSlideIndex(idx); setViewMode('normal'); }}
              onMoveSlide={handleMoveSlide}
              onDuplicateSlide={handleDuplicateSlide}
              onDeleteSlide={handleDeleteSlide}
            />
          ) : (
            <>
              <SlideCanvasStage
                doc={doc}
                slide={currentSlide}
                selectedElementId={selectedElementId}
                editingElementId={editingElementId}
                zoomLevel={zoomLevel}
                showGridlines={showGridlines}
                showAnimationBadges={activeRibbonTab === 'animations' || showAnimationPane}
                previewTick={previewTick}
                previewMode={previewMode}
                onSelectElement={handleSelectStageElement}
                onStartEditElement={setEditingElementId}
                onStopEditElement={() => setEditingElementId(null)}
                onUpdateElement={handleUpdateElementById}
                onBeforeDragOrResize={pushUndoSnapshot}
                onDeleteElement={handleDeleteElement}
                onDuplicateElement={handleDuplicateElement}
                onCopyElement={handleCopyElement}
                onCutElement={handleCutElement}
                onPasteElement={() => void handlePasteElement()}
                onArrangeElement={handleArrangeElement}
                onOpenFormatPane={() => setShowFormatPane(true)}
                onOpenAnimationTab={() => {
                  setActiveRibbonTab('animations');
                  setShowAnimationPane(true);
                }}
                onOpenLinkModal={() => setLinkModalOpen(true)}
                onInsertTextBoxAt={(x, y) => handleInsertElement('text', undefined, x, y)}
                onEditFooter={() => setSlideNumberModalOpen(true)}
                onClearFooter={() => {
                  const nextSlides = doc.slides.map((sl, i) =>
                    i === safeSlideIdx ? { ...sl, footerText: '' } : sl
                  );
                  commitSlides(nextSlides);
                }}
              />

              {/* Speaker Notes Drawer (Collapsible in place) */}
              {!isFocusMode && (
                showNotes ? (
                  <div className="h-24 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 flex flex-col shrink-0">
                    <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      <div className="flex items-center gap-2">
                        <span>Speaker Notes — Slide {safeSlideIdx + 1}</span>
                        {currentSlide.transition && currentSlide.transition.type !== 'none' && (
                          <span className="font-mono text-[var(--primary)]">
                            • Transition: {currentSlide.transition.type} ({currentSlide.transition.durationMs}ms)
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowNotes(false)}
                        className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] hover:bg-[var(--accent)] hover:text-[var(--text)] cursor-pointer normal-case"
                        title="Collapse Speaker Notes"
                      >
                        <ChevronDown className="h-3 w-3" />
                        <span>Collapse</span>
                      </button>
                    </div>
                    <textarea
                      value={currentSlide.notes || ''}
                      onChange={(e) => {
                        const nextSlides = doc.slides.map((sl, i) => (i === safeSlideIdx ? { ...sl, notes: e.target.value } : sl));
                        replacePresentationSlides(doc.id, nextSlides);
                      }}
                      placeholder="Click to add presenter speaker notes..."
                      className="flex-1 w-full bg-transparent text-xs text-[var(--text)] outline-none resize-none leading-relaxed"
                    />
                  </div>
                ) : (
                  <div className="flex h-7 items-center justify-between border-t border-[var(--border)] bg-[var(--surface)] px-4 text-[10px] text-[var(--text-muted)] shrink-0">
                    <span className="font-medium uppercase tracking-wider">
                      Speaker Notes — Slide {safeSlideIdx + 1} {currentSlide.notes?.trim() ? '(Has notes)' : '(Empty)'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNotes(true)}
                      className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-medium hover:bg-[var(--accent)] hover:text-[var(--text)] cursor-pointer"
                      title="Expand Speaker Notes"
                    >
                      <ChevronUp className="h-3 w-3" />
                      <span>Expand Notes</span>
                    </button>
                  </div>
                )
              )}
            </>
          )}

          {/* Status Bar */}
          <div className="flex h-7 items-center justify-between border-t border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-[11px] text-[var(--text-muted)] shrink-0 select-none print:hidden">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-[var(--text)]">
                Slide {safeSlideIdx + 1} of {doc.slides.length}
              </span>
              <span className="hidden sm:inline font-mono">
                Theme: {getThemeDefinition(currentSlide.theme || doc.theme).name}
              </span>
              <span className="hidden md:inline font-mono">
                {doc.aspectRatio || '16:9'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setViewMode((v) => (v === 'normal' ? 'sorter' : 'normal'))} className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-[var(--accent)] cursor-pointer" title="Toggle Slide Sorter">
                <LayoutGrid className="h-3 w-3" />
                <span>{viewMode === 'normal' ? 'Normal' : 'Sorter'}</span>
              </button>
              <button type="button" onClick={() => setZoomLevel((z) => Math.max(50, z - 10))} className="px-1 hover:text-[var(--text)] cursor-pointer">-</button>
              <span className="font-mono w-9 text-center">{zoomLevel}%</span>
              <button type="button" onClick={() => setZoomLevel((z) => Math.min(150, z + 10))} className="px-1 hover:text-[var(--text)] cursor-pointer">+</button>
            </div>
          </div>
        </div>

        {/* Optional Right Inspector Sidebars */}
        {showAnimationPane && !isFocusMode && (
          <AnimationPaneSidebar
            slide={currentSlide}
            selectedElementId={selectedElementId}
            onSelectElement={setSelectedElementId}
            onUpdateAnimation={(elId, patch) => {
              const target = currentSlide.elements.find((e) => e.id === elId);
              if (!target?.animation) return;
              const nextAnim = { ...target.animation, ...patch };
              handleUpdateElementById(elId, { animation: nextAnim, animations: [nextAnim] });
            }}
            onRemoveAnimation={(elId) => handleUpdateElementById(elId, { animation: undefined, animations: undefined })}
            onPlayPreview={() => {
              setPreviewMode('animations');
              setPreviewTick((t) => t + 1);
              setTimeout(() => setPreviewMode('none'), 2200);
            }}
            onClose={() => setShowAnimationPane(false)}
          />
        )}

        {showFormatPane && !isFocusMode && (
          <FormatObjectSidebar
            element={selectedElement}
            onUpdate={(patch) => selectedElement && handleUpdateElementById(selectedElement.id, patch)}
            onClose={() => setShowFormatPane(false)}
          />
        )}

        {/* Unified Docium AI Panel */}
        <WorkspaceAI
          workspaceId={presentationId}
          documentFormat="slide"
          getActiveDocumentContext={() => {
            const overview = slideRegistry.summarizeActiveDeck(doc.id);
            return {
              id: doc.id,
              title: doc.title,
              format: 'slide',
              content: JSON.stringify({ ...(overview || {}), liveSlides: doc.slides }),
              editorMounted: true,
              isEditable: true,
              selectedText: selectedElement?.content || currentSlide.title,
            };
          }}
          onApplyEditorAction={async (action, payload): Promise<EditorActionResult> => {
            return slideRegistry.executeSlideAction(action, payload, doc.id);
          }}
          onApplyAction={(actionType) => {
            if (actionType === 'create_slide') {
              handleNewSlide('title_content');
            }
          }}
        />
      </div>

      {/* Fullscreen & Dual-Pane Presenter Overlay */}
      {presentState.open && (
        <PresenterOverlay
          doc={doc}
          mode={presentState.mode}
          initialSlideIndex={presentState.startIdx}
          onClose={() => setPresentState((s) => ({ ...s, open: false }))}
        />
      )}

      {/* Modals */}
      <SlideTableModal
        isOpen={tableModalOpen}
        onClose={() => setTableModalOpen(false)}
        onInsert={(rows, accentColor) => {
          slideRegistry.executeSlideAction('insert_slide_table', { slideIndex: safeSlideIdx, rows, accentColor }, doc.id);
        }}
      />

      <SlideChartModal
        isOpen={chartModalState.open}
        defaultType={chartModalState.type}
        onClose={() => setChartModalState((s) => ({ ...s, open: false }))}
        onInsert={(chartData) => {
          slideRegistry.executeSlideAction('insert_slide_chart', { slideIndex: safeSlideIdx, ...chartData }, doc.id);
        }}
      />

      <SlideFindReplaceModal
        isOpen={findReplaceOpen}
        onClose={() => setFindReplaceOpen(false)}
        onReplaceAll={(findText, replaceText) => {
          let count = 0;
          const esc = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const re = new RegExp(esc, 'g');
          const nextSlides = doc.slides.map((sl) => ({
            ...sl,
            title: sl.title.replace(re, () => { count++; return replaceText; }),
            notes: sl.notes ? sl.notes.replace(re, () => { count++; return replaceText; }) : sl.notes,
            elements: sl.elements.map((el) => ({
              ...el,
              content: el.content.replace(re, () => { count++; return replaceText; }),
            })),
          }));
          if (count > 0) commitSlides(nextSlides);
          return count;
        }}
      />

      <SlideStatsModal
        isOpen={statsModalOpen}
        onClose={() => setStatsModalOpen(false)}
        slides={doc.slides}
        title={doc.title}
      />

      <SlideVersionHistoryModal
        isOpen={versionHistoryOpen}
        onClose={() => setVersionHistoryOpen(false)}
        snapshots={doc.versionHistory || []}
        onSaveSnapshot={(label) => {
          const snap: SlideVersionSnapshot = {
            id: `sv-${Date.now()}`,
            timestamp: new Date().toISOString(),
            author: userProfile?.name || 'Author',
            label,
            slideCount: doc.slides.length,
            slides: cloneSlidesSafe(doc.slides),
          };
          updateSlide(doc.id, { versionHistory: [snap, ...(doc.versionHistory || [])].slice(0, 20) });
        }}
        onRestore={(snap) => commitSlides(cloneSlidesSafe(snap.slides))}
        onDeleteSnapshot={(snapshotId) => {
          updateSlide(doc.id, {
            versionHistory: (doc.versionHistory || []).filter((s) => s.id !== snapshotId),
          });
        }}
      />

      <SlideLinkModal
        isOpen={linkModalOpen}
        initialUrl={selectedElement?.href}
        onClose={() => setLinkModalOpen(false)}
        onSave={(url) => selectedElement && handleUpdateElementById(selectedElement.id, { href: url })}
      />

      <WorkspaceImagePickerModal
        isOpen={workspaceImagePickerOpen}
        onClose={() => setWorkspaceImagePickerOpen(false)}
        workspaceId={presentationId}
        onSelectImage={(url, alt) => handleInsertImageSrc(url, alt)}
      />

      <InputDialog
        isOpen={imageUrlModalOpen}
        title="Insert Picture from URL"
        fields={[
          { id: 'url', label: 'Image URL', placeholder: 'https://example.com/image.png', type: 'url' },
          { id: 'alt', label: 'Alt Description', placeholder: 'Slide visual' },
        ]}
        confirmLabel="Insert Image"
        onConfirm={(vals) => {
          if (vals.url?.trim()) handleInsertImageSrc(vals.url.trim(), vals.alt?.trim());
          setImageUrlModalOpen(false);
        }}
        onCancel={() => setImageUrlModalOpen(false)}
      />

      <InputDialog
        isOpen={mediaUrlModal.open}
        title={mediaUrlModal.kind === 'video' ? 'Insert Online Video' : 'Insert Audio from URL'}
        fields={
          mediaUrlModal.kind === 'video'
            ? [
                {
                  id: 'url',
                  label: 'Video URL (YouTube, Vimeo, MP4, or WebM)',
                  placeholder: 'https://www.youtube.com/watch?v=... or https://example.com/video.mp4',
                  type: 'url',
                },
                { id: 'title', label: 'Video Title (Optional)', placeholder: 'Product Demo' },
                { id: 'posterUrl', label: 'Poster Thumbnail URL (Optional)', placeholder: 'https://example.com/poster.jpg', type: 'url' },
              ]
            : [
                {
                  id: 'url',
                  label: 'Audio URL (MP3, WAV, OGG, or M4A)',
                  placeholder: 'https://example.com/narration.mp3',
                  type: 'url',
                },
                { id: 'title', label: 'Track Title (Optional)', placeholder: 'Voiceover Narration' },
              ]
        }
        confirmLabel={mediaUrlModal.kind === 'video' ? 'Insert Video' : 'Insert Audio'}
        onConfirm={(vals) => {
          const url = vals.url?.trim();
          if (url) {
            handleInsertMediaSrc(mediaUrlModal.kind, url, vals.title?.trim() || undefined, {
              posterUrl: vals.posterUrl?.trim() || undefined,
            });
          }
          setMediaUrlModal((m) => ({ ...m, open: false }));
        }}
        onCancel={() => setMediaUrlModal((m) => ({ ...m, open: false }))}
      />

      <EquationModal
        isOpen={equationModalOpen}
        onClose={() => setEquationModalOpen(false)}
        onInsertEquation={(latex) => {
          handleInsertElement('equation', undefined, 25, 36, latex);
          setEquationModalOpen(false);
        }}
      />

      <SlideNumberModal
        isOpen={slideNumberModalOpen}
        config={doc.slideNumberConfig}
        currentSlideShowOverride={currentSlide.showSlideNumber}
        currentFooterText={currentSlide.footerText}
        onClose={() => setSlideNumberModalOpen(false)}
        onSave={(nextConfig, footerText, applyFooterToAll, perSlideOverride) => {
          pushUndoSnapshot();
          const nextSlides = doc.slides.map((sl, i) => ({
            ...sl,
            ...(i === safeSlideIdx ? { showSlideNumber: perSlideOverride } : {}),
            ...(applyFooterToAll || i === safeSlideIdx ? { footerText } : {}),
          }));
          updateSlide(doc.id, { slideNumberConfig: nextConfig, slides: nextSlides });
          pulseSaved();
        }}
      />

      <WorkspaceImagePickerModal
        isOpen={bgWorkspaceImagePickerOpen}
        onClose={() => setBgWorkspaceImagePickerOpen(false)}
        workspaceId={presentationId}
        onSelectImage={(url) => {
          const nextSlides = doc.slides.map((sl, i) =>
            i === safeSlideIdx ? { ...sl, bgImage: url, bgImageFit: 'cover' as const } : sl
          );
          commitSlides(nextSlides);
          setBgWorkspaceImagePickerOpen(false);
        }}
      />

      <InputDialog
        isOpen={bgImageUrlModalOpen}
        title="Set Slide Background Image URL"
        fields={[{ id: 'url', label: 'Background Image URL', placeholder: 'https://example.com/bg.jpg', type: 'url' }]}
        confirmLabel="Set Background"
        onConfirm={(vals) => {
          if (vals.url?.trim()) {
            const nextSlides = doc.slides.map((sl, i) =>
              i === safeSlideIdx ? { ...sl, bgImage: vals.url.trim(), bgImageFit: 'cover' as const } : sl
            );
            commitSlides(nextSlides);
          }
          setBgImageUrlModalOpen(false);
        }}
        onCancel={() => setBgImageUrlModalOpen(false)}
      />

      <InputDialog
        isOpen={sectionDialog.open}
        title={sectionDialog.mode === 'rename' ? 'Rename Section' : 'Add Presentation Section'}
        fields={[
          {
            id: 'name',
            label: 'Section Title',
            defaultValue: sectionDialog.initialName || '',
            placeholder: 'e.g. Executive Overview',
          },
        ]}
        confirmLabel={sectionDialog.mode === 'rename' ? 'Rename Section' : 'Create Section'}
        onConfirm={(vals) => {
          const name = vals.name?.trim();
          if (name) {
            const nextSlides = doc.slides.map((sl, i) =>
              i === sectionDialog.slideIdx ? { ...sl, sectionName: name } : sl
            );
            commitSlides(nextSlides);
          }
          setSectionDialog((s) => ({ ...s, open: false }));
        }}
        onCancel={() => setSectionDialog((s) => ({ ...s, open: false }))}
      />
    </div>
  );
}
