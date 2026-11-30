'use client';

import React, { useRef, useState } from 'react';
import {
  PresentationItem,
  SlideAnimationCategory,
  SlideAnimationConfig,
  SlideAnimationDirection,
  SlideAnimationEffect,
  SlideAspectRatio,
  SlideChartData,
  SlideElement,
  SlideLayoutType,
  SlidePage,
  SlideShapeKind,
  SlideThemeId,
  SlideTransitionType,
} from '@/lib/types';
import {
  SLIDE_ANIMATION_CATALOG,
  SLIDE_BG_GRADIENT_PRESETS,
  SLIDE_LAYOUTS,
  SLIDE_THEMES,
  SLIDE_TRANSITION_CATALOG,
} from '@/lib/slides/slideCatalog';
import {
  FONT_FAMILY_SELECT_OPTIONS,
  ensureGoogleFontLoaded,
  resolveFontFamilyValue,
} from '@/lib/editor/fontCatalog';
import { Dropdown, DropdownItem } from '@/components/ui/Dropdown';
import { Popover } from '@/components/ui/Popover';
import { Select } from '@/components/ui/Select';
import { ColorPickerPopover } from '@/components/editor/ribbon/ColorPickerPopover';
import { SlideShapesPicker } from './SlideShapesPicker';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  List,
  ListOrdered,
  Plus,
  Minus,
  Copy,
  Scissors,
  ClipboardPaste,
  Paintbrush,
  Trash2,
  Type,
  Shapes,
  Image as ImageIcon,
  Table,
  BarChart3,
  Link2,
  Code2,
  Palette,
  Play,
  MonitorPlay,
  ChevronDown,
  ChevronUp,
  Layers,
  Grid,
  LayoutGrid,
  Maximize2,
  EyeOff,
  Search,
  MessageSquare,
  History,
  LayoutTemplate,
  SlidersHorizontal,
  Film,
  Compass,
  Hash,
  Omega,
  PanelLeft,
  FolderKanban,
  Video,
  Volume2,
} from 'lucide-react';

export type SlideRibbonTab =
  | 'home'
  | 'insert'
  | 'design'
  | 'transitions'
  | 'animations'
  | 'slideshow'
  | 'review'
  | 'view';

const TABS: { id: SlideRibbonTab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'insert', label: 'Insert' },
  { id: 'design', label: 'Design' },
  { id: 'transitions', label: 'Transitions' },
  { id: 'animations', label: 'Animations' },
  { id: 'slideshow', label: 'Slide Show' },
  { id: 'review', label: 'Review' },
  { id: 'view', label: 'View' },
];

const FONT_SIZES = ['10', '12', '14', '16', '18', '20', '24', '28', '32', '36', '42', '48', '56', '64', '72'];

const QUICK_SYMBOLS = [
  '©', '®', '™', '°', '±', '≠', '≈', '≤', '≥', '÷', '×', '∑', '√', '∞', 'π',
  '€', '£', '¥', '₹', '§', '•', '—', '–', '…', 'µ', 'Ω', 'α', 'β', 'γ', 'Δ',
  '←', '→', '↑', '↓', '⇒', '⇔', '✓', '✗', '★', '♥', '♦', '½', '¼', '¾', '²',
];

export type ArrangeMode =
  | 'front'
  | 'back'
  | 'forward'
  | 'backward'
  | 'align_left'
  | 'align_center'
  | 'align_right'
  | 'align_top'
  | 'align_middle'
  | 'align_bottom'
  | 'distribute_h'
  | 'distribute_v';

interface PresentationRibbonProps {
  doc: PresentationItem;
  currentSlide: SlidePage;
  selectedElement?: SlideElement;
  viewMode: 'normal' | 'sorter';
  showFilmstrip: boolean;
  showNotes: boolean;
  showGridlines: boolean;
  showAnimationPane: boolean;
  showFormatPane: boolean;
  formatPainterActive: boolean;
  zoomLevel: number;
  isFocusMode: boolean;
  onCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onToggleFormatPainter: () => void;
  onDuplicateElement: () => void;
  onDeleteElement: () => void;
  onNewSlide: (layout?: SlideLayoutType) => void;
  onDuplicateSlide: () => void;
  onSetLayout: (layout: SlideLayoutType) => void;
  onSectionAction: (action: 'add' | 'rename' | 'remove' | 'clear_all' | 'collapse_all' | 'expand_all') => void;
  onUpdateElement: (patch: Partial<SlideElement>) => void;
  onInsertElement: (type: SlideElement['type'], shapeKind?: SlideShapeKind) => void;
  onInsertImageFile: (file: File) => void;
  onOpenWorkspaceImagePicker: () => void;
  onOpenImageUrlDialog: () => void;
  onInsertMediaFile: (kind: 'video' | 'audio', file: File) => void;
  onOpenMediaUrlDialog: (kind: 'video' | 'audio') => void;
  onOpenTableModal: () => void;
  onOpenChartModal: (type: SlideChartData['chartType']) => void;
  onOpenEquationModal: () => void;
  onInsertSymbol: (sym: string) => void;
  onOpenLinkModal: () => void;
  onOpenSlideNumberModal: () => void;
  onArrangeElement: (mode: ArrangeMode) => void;
  onApplyTheme: (themeId: SlideThemeId) => void;
  onUpdateSlideBg: (
    bgColor?: string,
    bgGradient?: string,
    applyToAll?: boolean,
    extra?: { bgImage?: string; bgImageFit?: 'cover' | 'contain'; bgImageOpacity?: number; clearBgImage?: boolean }
  ) => void;
  onInsertBgImageFile: (file: File) => void;
  onOpenBgWorkspaceImagePicker: () => void;
  onOpenBgImageUrlDialog: () => void;
  onChangeAspectRatio: (ratio: SlideAspectRatio) => void;
  onUpdateTransition: (
    patch: {
      type?: SlideTransitionType;
      durationMs?: number;
      direction?: 'left' | 'right' | 'top' | 'bottom';
      advanceOnClick?: boolean;
      advanceAfterMs?: number;
      contentOnly?: boolean;
    },
    applyToAll?: boolean
  ) => void;
  onPreviewTransition: () => void;
  onApplyAnimation: (effect: SlideAnimationEffect, category: SlideAnimationCategory) => void;
  onUpdateAnimationConfig: (patch: Partial<SlideAnimationConfig>) => void;
  onRemoveAnimation: () => void;
  onPreviewAnimations: () => void;
  onStartSlideshow: (fromCurrent: boolean) => void;
  onStartPresenterView: () => void;
  onToggleHideSlide: () => void;
  onToggleFilmstrip: () => void;
  onToggleNotes: () => void;
  onToggleAnimationPane: () => void;
  onToggleFormatPane: () => void;
  onOpenFindReplace: () => void;
  onOpenStatsModal: () => void;
  onOpenVersionHistory: () => void;
  onSetViewMode: (mode: 'normal' | 'sorter') => void;
  onToggleGridlines: () => void;
  onChangeZoom: (z: number) => void;
  onToggleFocusMode: () => void;
  activeTab?: SlideRibbonTab;
  onActiveTabChange?: (tab: SlideRibbonTab) => void;
}

export function PresentationRibbon(props: PresentationRibbonProps) {
  const [internalTab, setInternalTab] = useState<SlideRibbonTab>('home');
  const activeTab = props.activeTab ?? internalTab;
  const setActiveTab = (tab: SlideRibbonTab) => {
    setInternalTab(tab);
    props.onActiveTabChange?.(tab);
  };
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [showTextColor, setShowTextColor] = useState(false);
  const [showFillColor, setShowFillColor] = useState(false);
  const [showHomeShapes, setShowHomeShapes] = useState(false);
  const [showInsertShapes, setShowInsertShapes] = useState(false);
  const [showSymbolsPopover, setShowSymbolsPopover] = useState(false);
  const [showBgPopover, setShowBgPopover] = useState(false);
  const [animFilterCat, setAnimFilterCat] = useState<SlideAnimationCategory>('entrance');
  const imageInputRef = useRef<HTMLInputElement>(null);
  const bgImageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  if (props.isFocusMode) return null;

  const { selectedElement, currentSlide, doc } = props;
  const curFont = resolveFontFamilyValue(selectedElement?.fontFamily);
  const curSize = String(selectedElement?.fontSize || (selectedElement?.type === 'title' ? 32 : 18));
  const curTransition = currentSlide.transition?.type || 'none';
  const curAnim = selectedElement?.animation;

  const newSlideItems: DropdownItem[] = SLIDE_LAYOUTS.map((l) => ({
    id: `ns-${l.id}`,
    label: l.name,
    sublabel: l.description,
    onClick: () => props.onNewSlide(l.id),
  }));

  const layoutItems: DropdownItem[] = SLIDE_LAYOUTS.map((l) => ({
    id: `lay-${l.id}`,
    label: l.name,
    sublabel: l.description,
    onClick: () => props.onSetLayout(l.id),
  }));

  const sectionItems: DropdownItem[] = [
    { id: 'sec-add', label: 'Add Section Here...', sublabel: 'Start a collapsible section at this slide', onClick: () => props.onSectionAction('add') },
    { id: 'sec-ren', label: 'Rename Section...', onClick: () => props.onSectionAction('rename') },
    { id: 'sec-rem', label: 'Remove Section Header', onClick: () => props.onSectionAction('remove') },
    { id: 'sec-clr', label: 'Remove All Sections', separator: true, danger: true, onClick: () => props.onSectionAction('clear_all') },
    { id: 'sec-col', label: 'Collapse All Sections', separator: true, onClick: () => props.onSectionAction('collapse_all') },
    { id: 'sec-exp', label: 'Expand All Sections', onClick: () => props.onSectionAction('expand_all') },
  ];

  const arrangeItems: DropdownItem[] = [
    { id: 'ar-front', label: 'Bring to Front', onClick: () => props.onArrangeElement('front') },
    { id: 'ar-fwd', label: 'Bring Forward', onClick: () => props.onArrangeElement('forward') },
    { id: 'ar-bwd', label: 'Send Backward', onClick: () => props.onArrangeElement('backward') },
    { id: 'ar-back', label: 'Send to Back', onClick: () => props.onArrangeElement('back') },
    { id: 'al-l', label: 'Align Left', separator: true, onClick: () => props.onArrangeElement('align_left') },
    { id: 'al-c', label: 'Align Center', onClick: () => props.onArrangeElement('align_center') },
    { id: 'al-r', label: 'Align Right', onClick: () => props.onArrangeElement('align_right') },
    { id: 'al-t', label: 'Align Top', separator: true, onClick: () => props.onArrangeElement('align_top') },
    { id: 'al-m', label: 'Align Middle', onClick: () => props.onArrangeElement('align_middle') },
    { id: 'al-b', label: 'Align Bottom', onClick: () => props.onArrangeElement('align_bottom') },
    { id: 'dist-h', label: 'Distribute Horizontally', separator: true, onClick: () => props.onArrangeElement('distribute_h') },
    { id: 'dist-v', label: 'Distribute Vertically', onClick: () => props.onArrangeElement('distribute_v') },
  ];

  const pictureItems: DropdownItem[] = [
    { id: 'pic-disk', label: 'Upload from Computer...', onClick: () => imageInputRef.current?.click() },
    { id: 'pic-ws', label: 'Select from Workspace (Attached / AI)', onClick: props.onOpenWorkspaceImagePicker },
    { id: 'pic-url', label: 'Insert from Image URL...', onClick: props.onOpenImageUrlDialog },
  ];

  const videoItems: DropdownItem[] = [
    { id: 'vid-disk', label: 'Video from Device...', sublabel: 'MP4, WebM, MOV (embedded in .pptx)', onClick: () => videoInputRef.current?.click() },
    { id: 'vid-url', label: 'Online Video URL...', sublabel: 'YouTube, Vimeo, or direct video link', onClick: () => props.onOpenMediaUrlDialog('video') },
  ];

  const audioItems: DropdownItem[] = [
    { id: 'aud-disk', label: 'Audio from Device...', sublabel: 'MP3, WAV, M4A, OGG (embedded in .pptx)', onClick: () => audioInputRef.current?.click() },
    { id: 'aud-url', label: 'Audio from URL...', sublabel: 'Direct audio stream or link', onClick: () => props.onOpenMediaUrlDialog('audio') },
  ];

  const chartItems: DropdownItem[] = [
    { id: 'ch-bar', label: 'Bar / Column Chart', onClick: () => props.onOpenChartModal('bar') },
    { id: 'ch-line', label: 'Line Chart', onClick: () => props.onOpenChartModal('line') },
    { id: 'ch-area', label: 'Area Chart', onClick: () => props.onOpenChartModal('area') },
    { id: 'ch-pie', label: 'Pie / Donut Chart', onClick: () => props.onOpenChartModal('pie') },
  ];

  const filteredAnimations = SLIDE_ANIMATION_CATALOG.filter((a) => a.category === animFilterCat);

  return (
    <div className="border-b border-[var(--border)] bg-[var(--surface)] shrink-0 select-none print:hidden">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            props.onInsertImageFile(f);
            e.target.value = '';
          }
        }}
      />
      <input
        ref={bgImageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            props.onInsertBgImageFile(f);
            e.target.value = '';
          }
        }}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/mp4,video/webm,video/ogg,video/quicktime,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            props.onInsertMediaFile('video', f);
            e.target.value = '';
          }
        }}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,audio/aac,audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            props.onInsertMediaFile('audio', f);
            e.target.value = '';
          }
        }}
      />

      {/* Ribbon Tab Header Row */}
      <div className="flex min-h-9 items-center justify-between border-b border-[var(--border-subtle)] px-3">
        <div className="flex flex-wrap items-center gap-1">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (isCollapsed) setIsCollapsed(false);
                }}
                className={`relative px-3 py-1 text-xs font-medium rounded-t transition-colors cursor-pointer shrink-0 ${
                  isActive
                    ? 'text-[var(--primary)] font-semibold after:absolute after:bottom-0 after:left-1 after:right-1 after:h-[2px] after:bg-[var(--primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={props.onToggleFormatPane}
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
              props.showFormatPane ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'text-[var(--text-muted)] hover:bg-[var(--accent)]'
            }`}
            title="Toggle Format Object Sidebar"
          >
            <SlidersHorizontal className="h-3 w-3" />
            <span>Format</span>
          </button>
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--accent)] hover:text-[var(--text)] cursor-pointer"
            title={isCollapsed ? 'Expand Ribbon' : 'Collapse Ribbon'}
          >
            {isCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Ribbon Content — wraps cleanly without hiding or clipping containers */}
      {!isCollapsed && (
        <div className="bg-[var(--surface)] min-h-[46px] flex flex-wrap items-center gap-x-1.5 gap-y-1.5 px-3 py-1.5 text-xs text-[var(--text)] overflow-visible">
          {activeTab === 'home' && (
            <>
              {/* Slides Group */}
              <div className="flex items-center gap-1 pr-2 border-r border-[var(--border)] shrink-0">
                <Dropdown
                  items={newSlideItems}
                  menuWidth="w-60"
                  trigger={
                    <div className="flex h-7 items-center gap-1 rounded bg-[var(--primary-light)] px-2.5 text-[var(--primary)] font-semibold hover:opacity-90 cursor-pointer" title="Insert New Slide">
                      <Plus className="h-3.5 w-3.5" />
                      <span>New Slide</span>
                      <ChevronDown className="h-2.5 w-2.5 opacity-70" />
                    </div>
                  }
                />
                <Dropdown
                  items={layoutItems}
                  menuWidth="w-56"
                  trigger={
                    <div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="Change Slide Layout">
                      <LayoutTemplate className="h-3.5 w-3.5" />
                      <span>Layout</span>
                      <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                    </div>
                  }
                />
                <Dropdown
                  items={sectionItems}
                  menuWidth="w-56"
                  trigger={
                    <div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="Presentation Sections">
                      <FolderKanban className="h-3.5 w-3.5 text-[var(--primary)]" />
                      <span>Section</span>
                      <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                    </div>
                  }
                />
                <button type="button" onClick={props.onDuplicateSlide} className="flex h-7 w-7 items-center justify-center rounded hover:bg-[var(--accent)] cursor-pointer" title="Duplicate Slide">
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Clipboard */}
              <div className="flex items-center gap-0.5 pr-2 border-r border-[var(--border)] shrink-0">
                <button type="button" onClick={props.onCut} disabled={!selectedElement} className="flex h-7 w-7 items-center justify-center rounded hover:bg-[var(--accent)] disabled:opacity-35 cursor-pointer" title="Cut Object (Ctrl+X)">
                  <Scissors className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={props.onCopy} disabled={!selectedElement} className="flex h-7 w-7 items-center justify-center rounded hover:bg-[var(--accent)] disabled:opacity-35 cursor-pointer" title="Copy Object (Ctrl+C)">
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={props.onPaste} className="flex h-7 w-7 items-center justify-center rounded hover:bg-[var(--accent)] cursor-pointer" title="Paste Object or Text (Ctrl+V)">
                  <ClipboardPaste className="h-3.5 w-3.5 text-[var(--primary)]" />
                </button>
                <button
                  type="button"
                  onClick={props.onToggleFormatPainter}
                  className={`flex h-7 w-7 items-center justify-center rounded cursor-pointer ${
                    props.formatPainterActive ? 'bg-[var(--primary-light)] text-[var(--primary)] ring-1 ring-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Format Painter"
                >
                  <Paintbrush className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Typography */}
              <div className="flex flex-wrap items-center gap-1 pr-2 border-r border-[var(--border)] shrink-0">
                <Select
                  value={curFont}
                  onChange={(val) => {
                    ensureGoogleFontLoaded(val);
                    props.onUpdateElement({ fontFamily: val });
                  }}
                  options={FONT_FAMILY_SELECT_OPTIONS}
                  size="xs"
                  menuWidth="w-48"
                  triggerClassName="w-28"
                  searchable
                  optionStyle={(opt) => ({ fontFamily: opt.value })}
                />
                <Select
                  value={curSize}
                  onChange={(val) => props.onUpdateElement({ fontSize: Number(val) })}
                  options={FONT_SIZES.map((s) => ({ value: s, label: s }))}
                  size="xs"
                  menuWidth="w-16"
                  triggerClassName="w-12 font-mono"
                />
                <button
                  type="button"
                  onClick={() => props.onUpdateElement({ fontSize: Math.min(96, (selectedElement?.fontSize || 18) + 2) })}
                  className="flex h-7 w-6 items-center justify-center rounded hover:bg-[var(--accent)] cursor-pointer"
                  title="Increase Font Size"
                >
                  <Plus className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => props.onUpdateElement({ fontSize: Math.max(8, (selectedElement?.fontSize || 18) - 2) })}
                  className="flex h-7 w-6 items-center justify-center rounded hover:bg-[var(--accent)] cursor-pointer"
                  title="Decrease Font Size"
                >
                  <Minus className="h-3 w-3" />
                </button>

                <button
                  type="button"
                  onClick={() => props.onUpdateElement({ bold: !selectedElement?.bold })}
                  className={`flex h-7 w-7 items-center justify-center rounded cursor-pointer ${
                    selectedElement?.bold ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Bold (Ctrl+B)"
                >
                  <Bold className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => props.onUpdateElement({ italic: !selectedElement?.italic })}
                  className={`flex h-7 w-7 items-center justify-center rounded cursor-pointer ${
                    selectedElement?.italic ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Italic (Ctrl+I)"
                >
                  <Italic className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => props.onUpdateElement({ underline: !selectedElement?.underline })}
                  className={`flex h-7 w-7 items-center justify-center rounded cursor-pointer ${
                    selectedElement?.underline ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Underline (Ctrl+U)"
                >
                  <Underline className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => props.onUpdateElement({ strikethrough: !selectedElement?.strikethrough })}
                  className={`flex h-7 w-7 items-center justify-center rounded cursor-pointer ${
                    selectedElement?.strikethrough ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'
                  }`}
                  title="Strikethrough"
                >
                  <Strikethrough className="h-3.5 w-3.5" />
                </button>

                {/* Text Color via Portal Popover */}
                <Popover
                  isOpen={showTextColor}
                  onClose={() => setShowTextColor(false)}
                  trigger={
                    <button
                      type="button"
                      onClick={() => { setShowTextColor((v) => !v); setShowFillColor(false); }}
                      className="flex h-7 flex-col items-center justify-center rounded px-1.5 hover:bg-[var(--accent)] cursor-pointer"
                      title="Text Color"
                    >
                      <span className="font-serif font-bold text-[11px] leading-none">A</span>
                      <span className="mt-0.5 h-1 w-3 rounded-xs" style={{ backgroundColor: selectedElement?.color || '#171C19' }} />
                    </button>
                  }
                >
                  <ColorPickerPopover
                    title="Text Color"
                    currentColor={selectedElement?.color}
                    onSelectColor={(c) => { props.onUpdateElement({ color: c }); setShowTextColor(false); }}
                    onClear={() => { props.onUpdateElement({ color: undefined }); setShowTextColor(false); }}
                  />
                </Popover>

                {/* Shape / Box Fill via Portal Popover */}
                <Popover
                  isOpen={showFillColor}
                  onClose={() => setShowFillColor(false)}
                  trigger={
                    <button
                      type="button"
                      onClick={() => { setShowFillColor((v) => !v); setShowTextColor(false); }}
                      className="flex h-7 items-center gap-0.5 rounded px-1.5 hover:bg-[var(--accent)] cursor-pointer"
                      title="Object Fill Color"
                    >
                      <Palette className="h-3.5 w-3.5" />
                      <span className="h-2.5 w-2.5 rounded-xs border border-black/20" style={{ backgroundColor: selectedElement?.bgColor || 'transparent' }} />
                    </button>
                  }
                >
                  <ColorPickerPopover
                    title="Object Fill"
                    isHighlight
                    currentColor={selectedElement?.bgColor}
                    onSelectColor={(c) => { props.onUpdateElement({ bgColor: c }); setShowFillColor(false); }}
                    onClear={() => { props.onUpdateElement({ bgColor: undefined }); setShowFillColor(false); }}
                  />
                </Popover>
              </div>

              {/* Alignment & Lists */}
              <div className="flex items-center gap-0.5 pr-2 border-r border-[var(--border)] shrink-0">
                <button type="button" onClick={() => props.onUpdateElement({ textAlign: 'left' })} className={`flex h-7 w-6 items-center justify-center rounded cursor-pointer ${selectedElement?.textAlign === 'left' ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'}`} title="Align Left">
                  <AlignLeft className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => props.onUpdateElement({ textAlign: 'center' })} className={`flex h-7 w-6 items-center justify-center rounded cursor-pointer ${selectedElement?.textAlign === 'center' ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'}`} title="Align Center">
                  <AlignCenter className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => props.onUpdateElement({ textAlign: 'right' })} className={`flex h-7 w-6 items-center justify-center rounded cursor-pointer ${selectedElement?.textAlign === 'right' ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'}`} title="Align Right">
                  <AlignRight className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => props.onUpdateElement({ textAlign: 'justify' })} className={`flex h-7 w-6 items-center justify-center rounded cursor-pointer ${selectedElement?.textAlign === 'justify' ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'}`} title="Justify">
                  <AlignJustify className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => props.onUpdateElement({ verticalAlign: 'top' })} className={`flex h-7 w-6 items-center justify-center rounded cursor-pointer ${selectedElement?.verticalAlign === 'top' ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'}`} title="Align Top">
                  <AlignVerticalJustifyStart className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => props.onUpdateElement({ verticalAlign: 'middle' })} className={`flex h-7 w-6 items-center justify-center rounded cursor-pointer ${selectedElement?.verticalAlign === 'middle' ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'}`} title="Align Middle">
                  <AlignVerticalJustifyCenter className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => props.onUpdateElement({ verticalAlign: 'bottom' })} className={`flex h-7 w-6 items-center justify-center rounded cursor-pointer ${selectedElement?.verticalAlign === 'bottom' ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'}`} title="Align Bottom">
                  <AlignVerticalJustifyEnd className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => props.onUpdateElement({ listType: selectedElement?.listType === 'bullet' ? 'none' : 'bullet' })}
                  className={`flex h-7 w-6 items-center justify-center rounded cursor-pointer ${selectedElement?.listType === 'bullet' ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'}`}
                  title="Bulleted List"
                >
                  <List className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => props.onUpdateElement({ listType: selectedElement?.listType === 'numbered' ? 'none' : 'numbered' })}
                  className={`flex h-7 w-6 items-center justify-center rounded cursor-pointer ${selectedElement?.listType === 'numbered' ? 'bg-[var(--primary-light)] text-[var(--primary)]' : 'hover:bg-[var(--accent)]'}`}
                  title="Numbered List"
                >
                  <ListOrdered className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Drawing / Arrange */}
              <div className="flex items-center gap-1 shrink-0">
                <button type="button" onClick={() => props.onInsertElement('text')} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="Insert Text Box">
                  <Type className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>Text Box</span>
                </button>
                <Popover
                  isOpen={showHomeShapes}
                  onClose={() => setShowHomeShapes(false)}
                  trigger={
                    <button
                      type="button"
                      onClick={() => setShowHomeShapes((v) => !v)}
                      className={`flex h-7 items-center gap-1 rounded px-2 cursor-pointer ${showHomeShapes ? 'bg-[var(--primary)] text-white' : 'hover:bg-[var(--accent)]'}`}
                      title="Insert MS Office Vector Shape"
                    >
                      <Shapes className="h-3.5 w-3.5" />
                      <span>Shapes</span>
                      <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                    </button>
                  }
                >
                  <SlideShapesPicker
                    onSelectShape={(kind) => props.onInsertElement('shape', kind)}
                    onClose={() => setShowHomeShapes(false)}
                  />
                </Popover>
                <Dropdown
                  items={arrangeItems}
                  menuWidth="w-48"
                  trigger={
                    <div className="flex h-7 items-center gap-1 rounded px-2 hover:bg-[var(--accent)] cursor-pointer" title="Arrange, Order & Distribute">
                      <Layers className="h-3.5 w-3.5" />
                      <span>Arrange</span>
                      <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                    </div>
                  }
                />
                {selectedElement && (
                  <button type="button" onClick={props.onDeleteElement} className="flex h-7 w-7 items-center justify-center rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer" title="Delete Selected Object">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </>
          )}

          {activeTab === 'insert' && (
            <>
              <Dropdown
                items={newSlideItems}
                menuWidth="w-60"
                trigger={
                  <div className="flex h-7 items-center gap-1.5 rounded bg-[var(--primary-light)] px-2.5 text-[var(--primary)] font-semibold hover:opacity-90 cursor-pointer">
                    <Plus className="h-3.5 w-3.5" />
                    <span>New Slide</span>
                    <ChevronDown className="h-2.5 w-2.5" />
                  </div>
                }
              />
              <div className="h-5 w-px bg-[var(--border)] mx-1" />
              <button type="button" onClick={() => props.onInsertElement('text')} className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer">
                <Type className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>Text Box</span>
              </button>
              <Dropdown
                items={pictureItems}
                menuWidth="w-60"
                trigger={
                  <div className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer">
                    <ImageIcon className="h-3.5 w-3.5 text-purple-600" />
                    <span>Pictures</span>
                    <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                  </div>
                }
              />
              <Popover
                isOpen={showInsertShapes}
                onClose={() => setShowInsertShapes(false)}
                trigger={
                  <button
                    type="button"
                    onClick={() => setShowInsertShapes((v) => !v)}
                    className={`flex h-7 items-center gap-1.5 rounded px-2.5 cursor-pointer ${showInsertShapes ? 'bg-[var(--primary)] text-white' : 'hover:bg-[var(--accent)]'}`}
                  >
                    <Shapes className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Shapes</span>
                    <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                  </button>
                }
              >
                <SlideShapesPicker
                  onSelectShape={(kind) => props.onInsertElement('shape', kind)}
                  onClose={() => setShowInsertShapes(false)}
                />
              </Popover>
              <button type="button" onClick={props.onOpenTableModal} className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer">
                <Table className="h-3.5 w-3.5 text-blue-600" />
                <span>Table</span>
              </button>
              <Dropdown
                items={chartItems}
                menuWidth="w-48"
                trigger={
                  <div className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer">
                    <BarChart3 className="h-3.5 w-3.5 text-amber-600" />
                    <span>Chart</span>
                    <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                  </div>
                }
              />
              <button type="button" onClick={() => props.onInsertElement('code')} className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer">
                <Code2 className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span>Code Block</span>
              </button>
              <button type="button" onClick={props.onOpenEquationModal} className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer" title="Insert Mathematical Equation (LaTeX)">
                <span className="font-serif font-bold text-sm text-[var(--primary)]">∑</span>
                <span>Equation</span>
              </button>
              <Popover
                isOpen={showSymbolsPopover}
                onClose={() => setShowSymbolsPopover(false)}
                trigger={
                  <button
                    type="button"
                    onClick={() => setShowSymbolsPopover((v) => !v)}
                    className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer"
                    title="Insert Special Characters & Symbols"
                  >
                    <Omega className="h-3.5 w-3.5 text-teal-600" />
                    <span>Symbols</span>
                  </button>
                }
              >
                <div className="w-64 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-2xl text-xs select-none">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--border)]">
                    <span className="font-semibold">Insert Symbol</span>
                    <button type="button" onClick={() => setShowSymbolsPopover(false)} className="text-[10px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">Close</button>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5 max-h-48 overflow-y-auto p-0.5">
                    {QUICK_SYMBOLS.map((sym, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          props.onInsertSymbol(sym);
                          setShowSymbolsPopover(false);
                        }}
                        className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--primary-light)] hover:text-[var(--primary)] hover:border-[var(--primary)] text-sm font-medium flex items-center justify-center cursor-pointer"
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                </div>
              </Popover>
              <button type="button" onClick={props.onOpenLinkModal} className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer" title="Attach or Insert Hyperlink">
                <Link2 className="h-3.5 w-3.5 text-blue-600" />
                <span>Link</span>
              </button>
              <button
                type="button"
                onClick={props.onOpenSlideNumberModal}
                className={`flex h-7 items-center gap-1.5 rounded px-2.5 cursor-pointer ${
                  doc.slideNumberConfig?.enabled ? 'bg-[var(--primary-light)] text-[var(--primary)] font-semibold' : 'hover:bg-[var(--accent)]'
                }`}
                title="Enable & Customize Slide Numbers / Footer"
              >
                <Hash className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>Slide Number</span>
              </button>
              <div className="h-5 w-px bg-[var(--border)] mx-1" />
              <Dropdown
                items={videoItems}
                menuWidth="w-64"
                trigger={
                  <div className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer" title="Insert Video (Device or Online URL)">
                    <Video className="h-3.5 w-3.5 text-rose-600" />
                    <span>Video</span>
                    <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                  </div>
                }
              />
              <Dropdown
                items={audioItems}
                menuWidth="w-64"
                trigger={
                  <div className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer" title="Insert Audio (Device or URL)">
                    <Volume2 className="h-3.5 w-3.5 text-indigo-600" />
                    <span>Audio</span>
                    <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                  </div>
                }
              />
            </>
          )}

          {activeTab === 'design' && (
            <>
              <div className="flex flex-wrap items-center gap-1.5 pr-2 border-r border-[var(--border)]">
                <span className="text-[11px] font-medium text-[var(--text-muted)] mr-1">Themes:</span>
                {Object.values(SLIDE_THEMES).map((theme) => {
                  const active = (currentSlide.theme || doc.theme || 'docium_emerald') === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => props.onApplyTheme(theme.id)}
                      title={theme.name}
                      style={{ background: theme.bgGradient || theme.bgColor }}
                      className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition-all cursor-pointer ${
                        active ? 'ring-2 ring-[var(--primary)] border-[var(--primary)]' : 'border-[var(--border)] hover:border-[var(--primary)]'
                      }`}
                    >
                      <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: theme.accentColor }} />
                      <span style={{ color: theme.titleColor }}>{theme.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 px-2 border-r border-[var(--border)] shrink-0">
                <span className="text-[11px] text-[var(--text-muted)]">Slide Size:</span>
                <Select
                  value={doc.aspectRatio || '16:9'}
                  onChange={(v) => props.onChangeAspectRatio(v as SlideAspectRatio)}
                  options={[
                    { value: '16:9', label: 'Widescreen (16:9)' },
                    { value: '4:3', label: 'Standard (4:3)' },
                    { value: '16:10', label: '16:10 Ratio' },
                  ]}
                  size="xs"
                  triggerClassName="w-36"
                />
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <Popover
                  isOpen={showBgPopover}
                  onClose={() => setShowBgPopover(false)}
                  trigger={
                    <button
                      type="button"
                      onClick={() => setShowBgPopover((v) => !v)}
                      className={`flex h-7 items-center gap-1.5 rounded px-2.5 cursor-pointer ${showBgPopover ? 'bg-[var(--primary)] text-white' : 'hover:bg-[var(--accent)]'}`}
                    >
                      <Palette className="h-3.5 w-3.5" />
                      <span>Format Background</span>
                    </button>
                  }
                >
                  <div className="w-72 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-2xl text-xs space-y-3 max-h-[440px] overflow-y-auto">
                    <div className="flex items-center justify-between border-b border-[var(--border)] pb-1.5">
                      <span className="font-semibold">Format Slide Background</span>
                      <button
                        type="button"
                        onClick={() => {
                          props.onUpdateSlideBg('#FFFFFF', undefined, false, { clearBgImage: true });
                          setShowBgPopover(false);
                        }}
                        className="text-[10px] text-rose-600 hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>

                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">Gradient Fill Presets</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {SLIDE_BG_GRADIENT_PRESETS.map((g) => (
                          <button
                            key={g.name}
                            type="button"
                            onClick={() => props.onUpdateSlideBg(g.baseColor, g.gradient, false)}
                            style={{ background: g.gradient }}
                            className="h-9 rounded-md border border-[var(--border)] px-1 text-[9px] font-medium flex items-end justify-center pb-0.5 hover:ring-2 hover:ring-[var(--primary)] cursor-pointer"
                            title={g.name}
                          >
                            <span className="rounded bg-white/80 px-1 text-slate-900 truncate max-w-full">{g.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">Background Picture / Image</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => bgImageInputRef.current?.click()}
                          className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] py-1.5 px-1 text-[10px] hover:bg-[var(--accent)] cursor-pointer"
                        >
                          Upload
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            props.onOpenBgWorkspaceImagePicker();
                            setShowBgPopover(false);
                          }}
                          className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] py-1.5 px-1 text-[10px] hover:bg-[var(--accent)] cursor-pointer"
                        >
                          Workspace
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            props.onOpenBgImageUrlDialog();
                            setShowBgPopover(false);
                          }}
                          className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] py-1.5 px-1 text-[10px] hover:bg-[var(--accent)] cursor-pointer"
                        >
                          Image URL
                        </button>
                      </div>

                      {currentSlide.bgImage && (
                        <div className="mt-2 space-y-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-2">
                          <div className="flex items-center justify-between text-[10px]">
                            <span>Image Transparency</span>
                            <span className="font-mono">{Math.round((1 - (currentSlide.bgImageOpacity ?? 1)) * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min={10}
                            max={100}
                            value={Math.round((currentSlide.bgImageOpacity ?? 1) * 100)}
                            onChange={(e) =>
                              props.onUpdateSlideBg(undefined, undefined, false, {
                                bgImageOpacity: Number(e.target.value) / 100,
                              })
                            }
                            className="w-full accent-[var(--primary)]"
                          />
                          <button
                            type="button"
                            onClick={() => props.onUpdateSlideBg(undefined, undefined, false, { clearBgImage: true })}
                            className="text-[10px] text-rose-600 hover:underline cursor-pointer"
                          >
                            Remove Background Image
                          </button>
                        </div>
                      )}
                    </div>

                    <ColorPickerPopover
                      title="Solid Fill Color"
                      currentColor={currentSlide.bgColor}
                      onSelectColor={(c) => { props.onUpdateSlideBg(c, undefined, false); setShowBgPopover(false); }}
                      onClear={() => { props.onUpdateSlideBg('#FFFFFF', undefined, false); setShowBgPopover(false); }}
                    />
                  </div>
                </Popover>

                <button
                  type="button"
                  onClick={() =>
                    props.onUpdateSlideBg(currentSlide.bgColor || '#FFFFFF', currentSlide.bgGradient, true, {
                      bgImage: currentSlide.bgImage,
                      bgImageFit: currentSlide.bgImageFit,
                      bgImageOpacity: currentSlide.bgImageOpacity,
                    })
                  }
                  className="flex h-7 items-center rounded border border-[var(--border)] px-2 text-[11px] hover:bg-[var(--accent)] cursor-pointer"
                >
                  Apply to All
                </button>
              </div>
            </>
          )}

          {activeTab === 'transitions' && (
            <>
              <button
                type="button"
                onClick={props.onPreviewTransition}
                className="flex h-7 items-center gap-1 rounded bg-[var(--primary-light)] px-2.5 font-semibold text-[var(--primary)] hover:opacity-90 cursor-pointer shrink-0"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>Preview</span>
              </button>

              <div className="h-5 w-px bg-[var(--border)] mx-1 shrink-0" />

              {/* Full Transition Gallery (wraps cleanly, zero clipped options) */}
              <div className="flex flex-wrap items-center gap-1 pr-2 border-r border-[var(--border)]">
                {SLIDE_TRANSITION_CATALOG.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => props.onUpdateTransition({ type: tr.id, durationMs: tr.defaultDurationMs || 500 })}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium shrink-0 transition-colors cursor-pointer ${
                      curTransition === tr.id
                        ? 'bg-[var(--primary)] text-white shadow-2xs'
                        : 'border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--accent)]'
                    }`}
                    title={`${tr.name} (${tr.category})`}
                  >
                    {tr.name}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 pl-1">
                <label className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                  <span>Direction:</span>
                  <select
                    value={currentSlide.transition?.direction || 'right'}
                    onChange={(e) => props.onUpdateTransition({ direction: e.target.value as 'left' | 'right' | 'top' | 'bottom' })}
                    className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-1.5 py-0.5 text-[11px] text-[var(--text)] outline-none"
                  >
                    <option value="left">From Left</option>
                    <option value="right">From Right</option>
                    <option value="top">From Top</option>
                    <option value="bottom">From Bottom</option>
                  </select>
                </label>

                <label className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]" title="Push only: Auto keeps a shared background stable and moves just the content">
                  <span>Motion:</span>
                  <select
                    value={currentSlide.transition?.contentOnly === undefined ? 'auto' : currentSlide.transition.contentOnly ? 'content' : 'slide'}
                    onChange={(e) =>
                      props.onUpdateTransition({
                        contentOnly: e.target.value === 'auto' ? undefined : e.target.value === 'content',
                      })
                    }
                    className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-1.5 py-0.5 text-[11px] text-[var(--text)] outline-none"
                  >
                    <option value="auto">Auto (stable background)</option>
                    <option value="content">Content only</option>
                    <option value="slide">Whole slide</option>
                  </select>
                </label>

                <label className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                  <span>Duration:</span>
                  <select
                    value={String(currentSlide.transition?.durationMs ?? 500)}
                    onChange={(e) => props.onUpdateTransition({ durationMs: Number(e.target.value) })}
                    className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-1.5 py-0.5 text-[11px] text-[var(--text)] outline-none"
                  >
                    <option value="250">0.25s</option>
                    <option value="500">0.50s</option>
                    <option value="750">0.75s</option>
                    <option value="1000">1.00s</option>
                    <option value="1500">1.50s</option>
                    <option value="2000">2.00s</option>
                    <option value="3000">3.00s</option>
                    <option value="4000">4.00s</option>
                  </select>
                </label>

                <label className="flex items-center gap-1 text-[11px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={currentSlide.transition?.advanceOnClick !== false}
                    onChange={(e) => props.onUpdateTransition({ advanceOnClick: e.target.checked })}
                    className="accent-[var(--primary)]"
                  />
                  <span>On Click</span>
                </label>

                <label className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]" title="Auto-advance after N seconds in Slide Show (0 = Off)">
                  <span>After (s):</span>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={currentSlide.transition?.advanceAfterMs ? Math.round(currentSlide.transition.advanceAfterMs / 1000) : 0}
                    onChange={(e) => {
                      const sec = Math.max(0, Number(e.target.value));
                      props.onUpdateTransition({ advanceAfterMs: sec > 0 ? sec * 1000 : undefined });
                    }}
                    className="w-11 rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-1.5 py-0.5 font-mono text-[11px] outline-none"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => props.onUpdateTransition({}, true)}
                  className="rounded border border-[var(--border)] px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--accent)] cursor-pointer"
                >
                  Apply To All
                </button>
              </div>
            </>
          )}

          {activeTab === 'animations' && (
            <>
              <button
                type="button"
                onClick={props.onPreviewAnimations}
                className="flex h-7 items-center gap-1 rounded bg-[var(--primary-light)] px-2.5 font-semibold text-[var(--primary)] hover:opacity-90 cursor-pointer shrink-0"
                title="Preview slide animations in order"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>Preview</span>
              </button>

              <div className="h-5 w-px bg-[var(--border)] mx-1 shrink-0" />

              {/* Category Filter Pills (MS PPT Star Groups) */}
              <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-0.5 shrink-0">
                {(
                  [
                    { id: 'entrance', label: 'Entrance', color: 'text-emerald-600' },
                    { id: 'emphasis', label: 'Emphasis', color: 'text-amber-600' },
                    { id: 'exit', label: 'Exit', color: 'text-rose-600' },
                    { id: 'motion', label: 'Motion', color: 'text-blue-600' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setAnimFilterCat(cat.id)}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                      animFilterCat === cat.id ? 'bg-[var(--primary)] text-white' : `${cat.color} hover:bg-[var(--accent)]`
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Effect Gallery (wraps cleanly, zero clipping) */}
              <div className="flex flex-wrap items-center gap-1 pr-2 border-r border-[var(--border)] py-0.5">
                {filteredAnimations.map((anim) => {
                  const isActive = curAnim?.effect === anim.id;
                  return (
                    <button
                      key={anim.id}
                      type="button"
                      disabled={!selectedElement}
                      onClick={() => props.onApplyAnimation(anim.id, anim.category)}
                      title={selectedElement ? anim.description : 'Select a slide object first to animate'}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium shrink-0 cursor-pointer disabled:opacity-40 ${
                        isActive
                          ? 'bg-[var(--primary)] text-white'
                          : 'border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--accent)]'
                      }`}
                    >
                      {anim.name}
                    </button>
                  );
                })}
              </div>

              {/* Timing & Effect Options */}
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <select
                  value={curAnim?.direction || 'from_bottom'}
                  disabled={!curAnim}
                  onChange={(e) => props.onUpdateAnimationConfig({ direction: e.target.value as SlideAnimationDirection })}
                  className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-1.5 py-1 text-[11px] outline-none disabled:opacity-40"
                  title="Effect Direction"
                >
                  <option value="from_bottom">From Bottom</option>
                  <option value="from_top">From Top</option>
                  <option value="from_left">From Left</option>
                  <option value="from_right">From Right</option>
                  <option value="from_bottom_left">Bottom Left</option>
                  <option value="from_bottom_right">Bottom Right</option>
                </select>

                <select
                  value={curAnim?.trigger || 'on_click'}
                  disabled={!curAnim}
                  onChange={(e) => props.onUpdateAnimationConfig({ trigger: e.target.value as SlideAnimationConfig['trigger'] })}
                  className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-1.5 py-1 text-[11px] outline-none disabled:opacity-40"
                  title="Start Trigger"
                >
                  <option value="on_click">On Click</option>
                  <option value="with_previous">With Previous</option>
                  <option value="after_previous">After Previous</option>
                </select>

                <select
                  value={String(curAnim?.durationMs ?? 500)}
                  disabled={!curAnim}
                  onChange={(e) => props.onUpdateAnimationConfig({ durationMs: Number(e.target.value) })}
                  className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-1.5 py-1 text-[11px] outline-none disabled:opacity-40"
                  title="Duration"
                >
                  <option value="250">0.25s</option>
                  <option value="500">0.50s</option>
                  <option value="750">0.75s</option>
                  <option value="1000">1.00s</option>
                  <option value="1500">1.50s</option>
                  <option value="2000">2.00s</option>
                </select>

                <select
                  value={String(curAnim?.delayMs ?? 0)}
                  disabled={!curAnim}
                  onChange={(e) => props.onUpdateAnimationConfig({ delayMs: Number(e.target.value) })}
                  className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-1.5 py-1 text-[11px] outline-none disabled:opacity-40"
                  title="Delay"
                >
                  <option value="0">0s Delay</option>
                  <option value="250">0.25s Delay</option>
                  <option value="500">0.50s Delay</option>
                  <option value="1000">1.00s Delay</option>
                </select>

                <button
                  type="button"
                  onClick={props.onToggleAnimationPane}
                  className={`flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium cursor-pointer ${
                    props.showAnimationPane ? 'bg-[var(--primary-light)] text-[var(--primary)] font-semibold' : 'border border-[var(--border)] hover:bg-[var(--accent)]'
                  }`}
                >
                  <Film className="h-3.5 w-3.5" />
                  <span>Animation Pane</span>
                </button>

                {curAnim && (
                  <button type="button" onClick={props.onRemoveAnimation} className="rounded p-1 text-rose-600 hover:bg-rose-50 cursor-pointer" title="Remove Animation">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </>
          )}

          {activeTab === 'slideshow' && (
            <>
              <button type="button" onClick={() => props.onStartSlideshow(false)} className="flex h-7 items-center gap-1.5 rounded bg-[var(--primary)] px-3 text-white font-semibold hover:opacity-90 cursor-pointer">
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>From Beginning (F5)</span>
              </button>
              <button type="button" onClick={() => props.onStartSlideshow(true)} className="flex h-7 items-center gap-1.5 rounded border border-[var(--border)] px-2.5 hover:bg-[var(--accent)] cursor-pointer">
                <Play className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>From Current Slide (Shift+F5)</span>
              </button>
              <button type="button" onClick={props.onStartPresenterView} className="flex h-7 items-center gap-1.5 rounded border border-[var(--border)] px-2.5 hover:bg-[var(--accent)] cursor-pointer">
                <MonitorPlay className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>Presenter View</span>
              </button>
              <div className="h-5 w-px bg-[var(--border)] mx-1" />
              <button
                type="button"
                onClick={props.onToggleHideSlide}
                className={`flex h-7 items-center gap-1.5 rounded px-2.5 cursor-pointer ${
                  currentSlide.hidden ? 'bg-amber-100 text-amber-800 font-semibold' : 'hover:bg-[var(--accent)]'
                }`}
              >
                <EyeOff className="h-3.5 w-3.5" />
                <span>{currentSlide.hidden ? 'Unhide Slide' : 'Hide Slide'}</span>
              </button>
            </>
          )}

          {activeTab === 'review' && (
            <>
              <button
                type="button"
                onClick={props.onToggleNotes}
                className={`flex h-7 items-center gap-1.5 rounded px-2.5 cursor-pointer ${
                  props.showNotes ? 'bg-[var(--primary-light)] text-[var(--primary)] font-semibold' : 'hover:bg-[var(--accent)]'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Speaker Notes</span>
              </button>
              <button type="button" onClick={props.onOpenFindReplace} className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer">
                <Search className="h-3.5 w-3.5" />
                <span>Find &amp; Replace (Ctrl+H)</span>
              </button>
              <button type="button" onClick={props.onOpenStatsModal} className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer">
                <BarChart3 className="h-3.5 w-3.5" />
                <span>Deck Statistics</span>
              </button>
              <button type="button" onClick={props.onOpenVersionHistory} className="flex h-7 items-center gap-1.5 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer">
                <History className="h-3.5 w-3.5" />
                <span>Version History</span>
              </button>
            </>
          )}

          {activeTab === 'view' && (
            <>
              <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-0.5 mr-2">
                <button
                  type="button"
                  onClick={() => props.onSetViewMode('normal')}
                  className={`flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    props.viewMode === 'normal' ? 'bg-[var(--primary)] text-white' : 'hover:bg-[var(--accent)]'
                  }`}
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>Normal</span>
                </button>
                <button
                  type="button"
                  onClick={() => props.onSetViewMode('sorter')}
                  className={`flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    props.viewMode === 'sorter' ? 'bg-[var(--primary)] text-white' : 'hover:bg-[var(--accent)]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>Slide Sorter</span>
                </button>
              </div>

              <button
                type="button"
                onClick={props.onToggleFilmstrip}
                className={`flex h-7 items-center gap-1.5 rounded px-2.5 cursor-pointer ${
                  props.showFilmstrip ? 'bg-[var(--primary-light)] text-[var(--primary)] font-semibold' : 'hover:bg-[var(--accent)]'
                }`}
              >
                <PanelLeft className="h-3.5 w-3.5" />
                <span>Slides Panel</span>
              </button>

              <label className="flex items-center gap-1.5 px-2 cursor-pointer">
                <input type="checkbox" checked={props.showGridlines} onChange={props.onToggleGridlines} className="accent-[var(--primary)]" />
                <Grid className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span>Alignment Grid</span>
              </label>

              <label className="flex items-center gap-1.5 px-2 cursor-pointer">
                <input type="checkbox" checked={props.showNotes} onChange={props.onToggleNotes} className="accent-[var(--primary)]" />
                <span>Speaker Notes</span>
              </label>

              <button
                type="button"
                onClick={props.onOpenSlideNumberModal}
                className={`flex h-7 items-center gap-1.5 rounded px-2 cursor-pointer ${
                  doc.slideNumberConfig?.enabled ? 'bg-[var(--primary-light)] text-[var(--primary)] font-semibold' : 'hover:bg-[var(--accent)]'
                }`}
              >
                <Hash className="h-3.5 w-3.5" />
                <span>Slide Numbers</span>
              </button>

              <div className="flex items-center gap-1 px-2 border-l border-[var(--border)]">
                {[50, 75, 100, 125].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => props.onChangeZoom(z)}
                    className={`rounded px-2 py-1 text-[11px] font-mono cursor-pointer ${
                      props.zoomLevel === z ? 'bg-[var(--primary-light)] text-[var(--primary)] font-semibold' : 'hover:bg-[var(--accent)]'
                    }`}
                  >
                    {z}%
                  </button>
                ))}
              </div>

              <button type="button" onClick={props.onToggleFocusMode} className="flex h-7 items-center gap-1 rounded px-2.5 hover:bg-[var(--accent)] cursor-pointer ml-auto">
                <Maximize2 className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>Focus Mode</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
