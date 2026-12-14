export type DocumentType = 'doc' | 'sheet' | 'slide' | 'pdf' | 'project';

export type OutputFormat = 'auto' | 'doc' | 'sheet' | 'slide';

export type AnyWorkspaceItem = DocumentItem | SpreadsheetItem | PresentationItem | PdfItem;

export type IntegrationCategory = 'ai' | 'search' | 'image';

export type ProviderId =
  // AI Reasoning Providers
  | 'anthropic'
  | 'openai'
  | 'gemini'
  | 'groq'
  | 'openrouter'
  | 'mistral'
  | 'xai'
  | 'fireworks'
  | 'together-chat'
  | 'cloudflare'
  | 'huggingface'
  | 'github-models'
  | 'nvidia'
  | 'ollama'
  | 'custom'
  // Internet Search Providers
  | 'brave'
  | 'tavily'
  | 'serper'
  | 'serpapi'
  | 'exa'
  | 'jina'
  | 'searxng'
  // Image Generation Providers
  | 'google-imagen'
  | 'openai-images'
  | 'bfl'
  | 'cloudflare-flux'
  | 'stability'
  | 'fal'
  | 'replicate'
  | 'together';

export interface ModelCapability {
  contextWindow: string;
  supportsVision: boolean;
  supportsTools: boolean;
  supportsStreaming: boolean;
  reasoning: boolean;
  supportsText?: boolean;
  supportsEmbeddings?: boolean;
  supportsStructuredOutput?: boolean;
  supportsImageGen?: boolean;
}

export interface ModelOption {
  id: string;
  name: string;
  capabilities: ModelCapability;
  description?: string;
  isCustom?: boolean;
}

export interface ProviderConfig {
  id: ProviderId;
  name: string;
  category: IntegrationCategory;
  enabled: boolean;
  apiKey: string;
  baseUrl?: string;
  selectedModel: string;
  customModels?: ModelOption[];
  discoveredModels?: ModelOption[];
  status?: 'unconfigured' | 'testing' | 'connected' | 'error';
  lastTested?: string;
  errorMessage?: string;
  isAdded?: boolean;
  accountId?: string;
}

export interface ComposerAttachment {
  id: string;
  name: string;
  size: string;
  type: string;
  previewUrl?: string;
}

export interface ComposerDraft {
  prompt: string;
  format: OutputFormat;
  attachments: ComposerAttachment[];
  urls: string[];
  enabledTools: {
    internetSearch: boolean;
    imageSearch: boolean;
    imageGeneration: boolean;
    diagramsAndGraphs: boolean;
    github?: boolean;
    gdrive?: boolean;
  };
}

export interface BaseItem {
  id: string;
  title: string;
  type: DocumentType;
  updatedAt: string;
  createdAt: string;
  starred?: boolean;
  trashed?: boolean;
  shared?: boolean;
  owner: {
    name: string;
    email: string;
    avatar: string;
  };
  collaborators?: {
    name: string;
    email: string;
    avatar: string;
    role: 'owner' | 'editor' | 'viewer';
  }[];
  tags?: string[];
  size?: string;
  thumbnail?: string;
  description?: string;
  initialPrompt?: string;
  attachedSources?: ResearchSource[];
}

export type DocumentPageSize = 'A4' | 'Letter' | 'Legal' | 'A3' | 'A5' | 'Tabloid' | 'custom';
export type DocumentOrientation = 'portrait' | 'landscape';
export type MarginPreset = 'normal' | 'narrow' | 'moderate' | 'wide' | 'custom';

export interface DocumentMargins {
  top: number; // in mm
  bottom: number;
  left: number;
  right: number;
}

export interface DocumentCommentReply {
  id: string;
  author: string;
  authorAvatar?: string;
  createdAt: string;
  text: string;
}

export interface DocumentComment {
  id: string;
  author: string;
  authorAvatar?: string;
  createdAt: string;
  text: string;
  selectionText?: string;
  from?: number;
  to?: number;
  resolved: boolean;
  replies?: DocumentCommentReply[];
}

export interface DocumentVersionSnapshot {
  id: string;
  title: string;
  timestamp: string;
  wordCount: number;
  content: string;
  contentJson?: Record<string, unknown>;
  isNamed?: boolean;
}

export interface DocumentCitation {
  id: string;
  key: string;
  author: string;
  title: string;
  year?: string;
  publisher?: string;
  url?: string;
}

export interface DocumentFootnote {
  id: string;
  number: number;
  text: string;
}

export interface DocumentSectionConfig {
  id: string;
  title?: string;
  orientation?: DocumentOrientation;
  margins?: DocumentMargins;
  headerText?: string;
  footerText?: string;
  linkToPrevious?: boolean;
}

export interface DocumentItem extends BaseItem {
  type: 'doc';
  content: string; // HTML or Markdown content
  contentJson?: Record<string, unknown>; // Authoritative ProseMirror JSON
  wordCount?: number;
  characterCount?: number;
  readingTime?: number;
  pageSize?: DocumentPageSize;
  customDimensions?: { widthMm: number; heightMm: number };
  orientation?: DocumentOrientation;
  margins?: DocumentMargins | MarginPreset;
  marginPreset?: MarginPreset;
  columns?: 1 | 2 | 3;
  headerText?: string;
  footerText?: string;
  headerAlign?: 'left' | 'center' | 'right';
  footerAlign?: 'left' | 'center' | 'right';
  firstPageHeaderText?: string;
  firstPageFooterText?: string;
  showHeaderLine?: boolean;
  showFooterLine?: boolean;
  showPageNumbers?: boolean;
  pageNumberPosition?: 'bottom-center' | 'bottom-right' | 'top-right';
  differentFirstPage?: boolean;
  watermarkText?: string;
  pageColor?: string;
  pageBorder?: 'none' | 'box' | 'shadow' | 'double' | 'accent';
  pageBorderColor?: string;
  pageBorderWidth?: number;
  pageBorderOffset?: 'edge' | 'margin' | 'wide';
  sections?: DocumentSectionConfig[];
  lineSpacing?: number;
  paragraphSpacing?: number;
  fontFamily?: string;
  fontSize?: number;
  comments?: DocumentComment[];
  versionHistory?: DocumentVersionSnapshot[];
  citations?: DocumentCitation[];
  footnotes?: DocumentFootnote[];
}

export type NumberFormat =
  | 'general'
  | 'number'
  | 'number2'
  | 'currency'
  | 'currency2'
  | 'accounting'
  | 'percent'
  | 'percent2'
  | 'scientific'
  | 'fraction'
  | 'short_date'
  | 'long_date'
  | 'time'
  | 'datetime'
  | 'text'
  | 'custom';

export interface CellBorder {
  style?: 'thin' | 'medium' | 'thick' | 'dashed' | 'dotted' | 'double' | 'none';
  color?: string;
}

export interface CellData {
  value: string;          // Raw stored value (formula string or plain)
  computed?: string;      // Cached computed display value
  // --- Typography ---
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  fontFamily?: string;
  fontSize?: number;      // in pt
  color?: string;         // text color hex
  // --- Alignment ---
  align?: 'left' | 'center' | 'right' | 'justify';
  verticalAlign?: 'top' | 'middle' | 'bottom';
  wrapText?: boolean;
  indent?: number;        // indent level (0-15)
  // --- Background / Fill ---
  bg?: string;            // fill color hex
  // --- Number Format ---
  format?: NumberFormat;
  decimalPlaces?: number; // explicit decimals count (0-10)
  currencySymbol?: string;// e.g. '$', '€', '£', '₹', '¥'
  customFormat?: string;  // custom format string like "#,##0.00"
  textRotation?: number;  // degrees (-90 to 90)
  // --- Borders ---
  borderTop?: CellBorder;
  borderBottom?: CellBorder;
  borderLeft?: CellBorder;
  borderRight?: CellBorder;
  // --- Merge ---
  merged?: boolean;       // is part of a merged region
  mergeAnchor?: string;   // anchor cell coord like "A1"
  colSpan?: number;
  rowSpan?: number;
  // --- Other ---
  locked?: boolean;       // cell protection
  comment?: string;       // cell comment/note
  hyperlink?: string;
  image?: {
    src: string;
    alt?: string;
    fit?: 'contain' | 'cover';
  };
  sparkline?: {
    range: string;
    type: 'line' | 'bar' | 'winloss';
    color?: string;
  };
  dataValidation?: {
    type: 'list' | 'number' | 'date' | 'text';
    values?: string[];
    min?: number; max?: number;
    message?: string;
  };
}

export interface ColProps {
  width?: number;         // in pixels
  hidden?: boolean;
}

export interface RowProps {
  height?: number;        // in pixels
  hidden?: boolean;
}

export interface ConditionalFormat {
  id: string;
  range: string;          // e.g. "A1:F20"
  type: 'cell_value' | 'data_bar' | 'color_scale' | 'icon_set' | 'formula';
  operator?: 'gt' | 'lt' | 'gte' | 'lte' | 'eq' | 'neq' | 'between' | 'contains';
  value?: string;
  value2?: string;        // for 'between'
  style?: Partial<CellData>;
  dataBarColor?: string;
  colorScaleMin?: string;
  colorScaleMid?: string;
  colorScaleMax?: string;
}

export interface FrozenPanes {
  row?: number;           // number of frozen rows
  col?: number;           // number of frozen columns
}

export interface SheetChart {
  id: string;
  type: 'column' | 'bar' | 'line' | 'area' | 'pie' | 'doughnut' | 'scatter';
  title: string;
  dataRange: string;      // e.g. "A1:E5"
  anchorCell?: string;    // optional top-left anchor cell e.g. "H6"
  x?: number;             // px offset on grid
  y?: number;             // px offset on grid
  width?: number;         // px width
  height?: number;        // px height
  showLegend?: boolean;
  showDataLabels?: boolean;
  palette?: string;
}

export type SheetFloatingElementKind = 'text_box' | 'callout' | 'kpi_card' | 'shape' | 'image';

export type SheetFloatingShapeKind =
  | 'rectangle'
  | 'rounded'
  | 'pill'
  | 'circle'
  | 'diamond'
  | 'arrow_right'
  | 'banner'
  | 'badge';

export interface SheetFloatingElement {
  id: string;
  kind: SheetFloatingElementKind;
  shape?: SheetFloatingShapeKind;
  title?: string;
  text?: string;
  subtitle?: string;
  src?: string;
  alt?: string;
  fit?: 'contain' | 'cover';
  anchorCell?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  bg?: string;
  color?: string;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  fontSize?: number;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  opacity?: number;
  zIndex?: number;
}

export interface SheetData {
  id: string;
  name: string;
  cells: Record<string, CellData>; // e.g. "A1": { value: "100" }
  rowCount: number;
  colCount: number;
  // Extended properties
  colProps?: Record<string, ColProps>;    // "A", "B", etc.
  rowProps?: Record<number, RowProps>;    // 1, 2, 3, etc.
  frozenPanes?: FrozenPanes;
  conditionalFormats?: ConditionalFormat[];
  mergedRanges?: string[];               // e.g. ["A1:C1", "D2:E3"]
  charts?: SheetChart[];
  floatingElements?: SheetFloatingElement[];
  namedRanges?: Record<string, string>;  // e.g. { "Revenue": "B2:E2" }
  autoFilterRange?: string;              // e.g. "A1:F1"
  activeFilters?: Record<string, string[]>; // col letter -> allowed display values
  gridlinesVisible?: boolean;
  headingsVisible?: boolean;
  protected?: boolean;
  tabColor?: string;
  hidden?: boolean;
  pageOrientation?: 'portrait' | 'landscape';
  pageSize?: 'A4' | 'Letter' | 'Legal';
  pageMargins?: 'normal' | 'wide' | 'narrow';
  printArea?: string;
}

export interface SheetVersionSnapshot {
  id: string;
  timestamp: string;
  label: string;
  sheets: SheetData[];
  activeSheetId: string;
}

export interface SpreadsheetItem extends BaseItem {
  type: 'sheet';
  sheets: SheetData[];
  activeSheetId: string;
  namedRanges?: Record<string, string>;  // Workbook-level named ranges
  versionHistory?: SheetVersionSnapshot[];
}

export type SlideAspectRatio = '16:9' | '4:3' | '16:10';
export type SlideThemeId =
  | 'docium_emerald'
  | 'clean_light'
  | 'midnight_slate'
  | 'warm_editorial'
  | 'royal_indigo'
  | 'amber_horizon'
  | 'monochrome_noir';

export type SlideLayoutType =
  | 'title'
  | 'title_content'
  | 'section_header'
  | 'two_content'
  | 'comparison'
  | 'title_only'
  | 'blank'
  | 'caption_picture'
  | 'big_number';

export type SlideShapeKind =
  | 'rectangle'
  | 'square'
  | 'rounded_rect'
  | 'pill'
  | 'ellipse'
  | 'circle'
  | 'ring'
  | 'triangle'
  | 'equilateral_triangle'
  | 'right_triangle'
  | 'diamond'
  | 'parallelogram'
  | 'trapezoid'
  | 'pentagon'
  | 'hexagon'
  | 'heptagon'
  | 'octagon'
  | 'cross'
  | 'heart'
  | 'cloud'
  | 'crescent'
  | 'bolt'
  | 'shield'
  | 'cube'
  | 'star'
  | 'star_4'
  | 'star_6'
  | 'star_8'
  | 'burst_12'
  | 'banner'
  | 'callout'
  | 'oval_callout'
  | 'thought_cloud'
  | 'folded_note'
  | 'line'
  | 'line_arrow'
  | 'line_left_arrow'
  | 'line_double_arrow'
  | 'arrow_right'
  | 'arrow_left'
  | 'arrow_up'
  | 'arrow_down'
  | 'chevron_right'
  | 'chevron_left'
  | 'connector'
  | 'process'
  | 'decision'
  | 'terminator'
  | 'document'
  | 'data'
  | 'database'
  | 'badge'
  | 'donut_ring'
  | 'dashed_ring'
  | 'arc_segment'
  | 'diagonal_band'
  | 'gradient_scrim';

export interface SlideNumberConfig {
  enabled: boolean;
  position?: 'bottom-right' | 'bottom-left' | 'bottom-center' | 'top-right' | 'top-left';
  format?: 'number' | 'number_of_total' | 'slide_n' | 'slide_n_of_total' | 'custom';
  customTemplate?: string;
  startFrom?: number;
  skipTitleSlide?: boolean;
  fontSize?: number;
  color?: string;
}

export type SlideAnimationCategory = 'entrance' | 'emphasis' | 'exit' | 'motion';

export type SlideAnimationEffect =
  // Entrance (16)
  | 'appear'
  | 'fade'
  | 'fly_in'
  | 'float_in'
  | 'split'
  | 'wipe'
  | 'shape'
  | 'wheel'
  | 'random_bars'
  | 'grow_turn'
  | 'zoom'
  | 'swivel'
  | 'bounce'
  | 'expand'
  | 'rise_up'
  | 'drop'
  // Emphasis (11)
  | 'pulse'
  | 'color_pulse'
  | 'teeter'
  | 'spin'
  | 'grow_shrink'
  | 'desaturate'
  | 'darken'
  | 'lighten'
  | 'transparency'
  | 'object_color'
  | 'wave'
  // Exit (12)
  | 'disappear'
  | 'fade_out'
  | 'fly_out'
  | 'float_out'
  | 'split_out'
  | 'wipe_out'
  | 'shape_out'
  | 'wheel_out'
  | 'shrink_turn'
  | 'zoom_out'
  | 'swivel_out'
  | 'bounce_out'
  // Motion Paths (8)
  | 'path_right'
  | 'path_left'
  | 'path_up'
  | 'path_down'
  | 'path_diagonal'
  | 'path_arc'
  | 'path_loop'
  | 'path_custom';

export type SlideAnimationDirection =
  | 'from_bottom'
  | 'from_top'
  | 'from_left'
  | 'from_right'
  | 'from_bottom_left'
  | 'from_bottom_right'
  | 'horizontal_in'
  | 'vertical_in';

export interface SlideAnimationConfig {
  id: string;
  category: SlideAnimationCategory;
  effect: SlideAnimationEffect;
  direction?: SlideAnimationDirection;
  trigger: 'on_click' | 'with_previous' | 'after_previous';
  durationMs: number;
  delayMs: number;
  repeatCount?: number | 'until_next_click';
  motionX?: number; // target % delta X for motion paths
  motionY?: number; // target % delta Y for motion paths
  order: number;
}

export type SlideMotionStyle =
  | 'morph'
  | 'rotating_wheel'
  | 'image_slider'
  | 'zoom'
  | 'pan_scroll'
  | 'parallax'
  | 'circular_reveal'
  | 'door_curtain'
  | 'flip_3d'
  | 'kinetic_typography'
  | 'timeline_sweep'
  | 'progressive_infographic'
  | 'card_stack'
  | 'split_merge'
  | 'photo_crop';

export type SlideClipShape =
  | 'none'
  | 'rounded'
  | 'circle'
  | 'pill'
  | 'arch'
  | 'diamond'
  | 'hexagon'
  | 'strip'
  | 'rounded_frame'
  | 'slant_right'
  | 'slant_left';

export interface SlideMediaData {
  kind: 'video' | 'audio';
  src: string;
  posterUrl?: string;
  title?: string;
  mimeType?: string;
  autoplay?: boolean;
  loop?: boolean;
  muted?: boolean;
  controls?: boolean;
  hideDuringShow?: boolean;
  playAcrossSlides?: boolean;
}

export type SlideTransitionType =
  | 'none'
  | 'cut'
  | 'fade'
  | 'push'
  | 'wipe'
  | 'split'
  | 'reveal'
  | 'random_bars'
  | 'shape'
  | 'uncover'
  | 'cover'
  | 'flash'
  | 'morph'
  | 'zoom'
  | 'flip'
  | 'cube'
  | 'dissolve'
  | 'blinds'
  | 'clock'
  | 'circular_reveal'
  | 'curtain'
  | 'door';

export interface SlideTransitionConfig {
  type: SlideTransitionType;
  direction?: 'left' | 'right' | 'top' | 'bottom';
  durationMs: number;
  advanceOnClick?: boolean;
  advanceAfterMs?: number;
  /**
   * Push/pan only: true = keep the shared background stable and move ONLY the slide content;
   * false = move the whole slide (background included); undefined = auto (content-only when both
   * slides share the same background).
   */
  contentOnly?: boolean;
}

export interface SlideTableData {
  rows: string[][];
  headerRow?: boolean;
  accentColor?: string;
  striped?: boolean;
  themeMode?: 'light' | 'dark';
  headerTextColor?: string;
  rowBg?: string;
  altRowBg?: string;
  textColor?: string;
  borderColor?: string;
}

export interface SlideChartData {
  chartType: 'bar' | 'line' | 'pie' | 'area';
  title?: string;
  categories: string[];
  series: { name: string; values: number[]; color?: string }[];
  themeMode?: 'light' | 'dark';
  bgColor?: string;
  textColor?: string;
  gridColor?: string;
  palette?: string[];
}

export interface SlideCardData {
  variant?: 'kpi' | 'feature' | 'milestone' | 'quote' | 'callout' | 'pill';
  eyebrow?: string;
  value?: string;
  title?: string;
  body?: string;
  badge?: string;
  accentColor?: string;
  accentPosition?: 'top' | 'left' | 'none';
  align?: 'left' | 'center';
  imageUrl?: string;
  imageAlt?: string;
  imageLayout?: 'top' | 'background';
}

export interface SlideElement {
  id: string;
  morphId?: string;
  type: 'title' | 'subtitle' | 'text' | 'image' | 'shape' | 'table' | 'chart' | 'equation' | 'link' | 'code' | 'card' | 'video' | 'audio';
  content: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  rotateX?: number;
  rotateY?: number;
  perspective?: number;
  zIndex?: number;
  opacity?: number;
  color?: string;
  bgColor?: string;
  gradient?: string;
  backdropBlur?: number;
  padding?: number;
  borderColor?: string;
  borderWidth?: number;
  borderStyle?: 'solid' | 'dashed' | 'dotted';
  borderRadius?: number;
  shadow?: 'none' | 'sm' | 'md' | 'lg' | 'glow';
  fontFamily?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  verticalAlign?: 'top' | 'middle' | 'bottom';
  lineHeight?: number;
  letterSpacing?: number;
  listType?: 'none' | 'bullet' | 'numbered';
  shapeKind?: SlideShapeKind;
  clipShape?: SlideClipShape;
  imageAlt?: string;
  imageFit?: 'contain' | 'cover' | 'fill';
  imageZoom?: number;
  imageOffsetX?: number;
  imageOffsetY?: number;
  tableData?: SlideTableData;
  chartData?: SlideChartData;
  cardData?: SlideCardData;
  mediaData?: SlideMediaData;
  href?: string;
  slideJumpIndex?: number;
  locked?: boolean;
  hidden?: boolean;
  animation?: SlideAnimationConfig;
  animations?: SlideAnimationConfig[];
}

export interface SlidePage {
  id: string;
  title: string;
  notes?: string;
  elements: SlideElement[];
  bgColor?: string;
  bgGradient?: string;
  bgImage?: string;
  bgImageFit?: 'cover' | 'contain';
  bgImageOpacity?: number;
  bgOverlayColor?: string;
  bgOverlayGradient?: string;
  theme?: SlideThemeId | string;
  layout?: SlideLayoutType | string;
  motionStyle?: SlideMotionStyle;
  transition?: SlideTransitionConfig;
  hidden?: boolean;
  showSlideNumber?: boolean;
  footerText?: string;
  sectionName?: string;
}

export interface SlideVersionSnapshot {
  id: string;
  timestamp: string;
  author: string;
  label?: string;
  slideCount: number;
  slides: SlidePage[];
}

export interface PresentationItem extends BaseItem {
  type: 'slide';
  aspectRatio?: SlideAspectRatio;
  theme?: SlideThemeId;
  slideNumberConfig?: SlideNumberConfig;
  slides: SlidePage[];
  versionHistory?: SlideVersionSnapshot[];
}

export interface PdfAnnotation {
  id: string;
  page: number;
  type: 'highlight' | 'note' | 'drawing' | 'signature';
  content?: string;
  color: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  createdAt: string;
}

export interface PdfItem extends BaseItem {
  type: 'pdf';
  pageCount: number;
  fileUrl: string;
  annotations: PdfAnnotation[];
}

export interface ProjectTask {
  id: string;
  title: string;
  status: 'todo' | 'in_progress' | 'review' | 'done';
  assignee: {
    name: string;
    avatar: string;
  };
  dueDate: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  docId?: string;
}

export interface ProjectItem extends BaseItem {
  type: 'project';
  progress: number;
  tasks: ProjectTask[];
  documentIds: string[];
}

export interface TemplateItem {
  id: string;
  title: string;
  type: DocumentType;
  category: 'Business' | 'Engineering' | 'Marketing' | 'Personal' | 'Design';
  description: string;
  previewSnippet: string;
  icon: string;
  badge?: string;
  content: string;
}

export interface ChartSeries {
  name: string;
  data: number[];
  color?: string;
}

export interface ChartSpecification {
  type: 'bar' | 'line' | 'pie' | 'scatter';
  title: string;
  description?: string;
  xAxis?: {
    label?: string;
    data: string[];
  };
  yAxis?: {
    label?: string;
  };
  series: ChartSeries[];
  pieData?: { name: string; value: number }[];
  summary?: string;
}

export interface GeneratedImageMetadata {
  id: string;
  url: string;
  prompt: string;
  revisedPrompt?: string;
  aspectRatio: string;
  provider: string;
  createdAt: string;
}

export type AgentStepStatus = 'pending' | 'running' | 'completed' | 'failed';

export interface AgentActivityStepUpdate {
  id: string;
  sequence: number;
  content: string;
  timestamp: string;
}

export interface AgentActivityEvent {
  id: string;
  stepId?: string;
  taskId?: string;
  conversationId?: string;
  responseId?: string;
  agentRunId?: string;
  eventType: string;
  label: string;
  title?: string;
  description?: string;
  status: AgentStepStatus;
  safeSummary?: string;
  toolName?: string;
  order?: number;
  durationMs?: number;
  timestamp: string;
  eventId?: string;
  eventSequence?: number;
  updates?: AgentActivityStepUpdate[];
}

export type StructuredContentBlock =
  | { type: 'text'; text: string }
  | { type: 'chart'; chart: ChartSpecification }
  | { type: 'image'; image: GeneratedImageMetadata }
  | { type: 'table'; title?: string; headers: string[]; rows: string[][] }
  | { type: 'code'; language: string; code: string }
  | { type: 'citation'; citation: { sourceId: string; sourceTitle: string; url?: string; page?: number; snippet: string } }
  | { type: 'math'; expression: string };

export interface ResearchSource {
  id: string;
  title: string;
  type: 'url' | 'pdf' | 'docx' | 'xlsx' | 'pptx' | 'note' | 'txt' | 'md' | 'image';
  sourceUrl?: string;
  snippet: string;
  addedAt: string;
  updatedAt?: string;
  status: 'indexed' | 'syncing' | 'processing' | 'error' | 'ready';
  tags: string[];
  isIncludedInContext?: boolean;
  scope?: 'document' | 'conversation';
  fileSize?: string;
  mimeType?: string;
  extractedText?: string;
  extractedImages?: { id: string; url: string; caption?: string; page?: number; slide?: number }[];
  chunkCount?: number;
  contentHash?: string;
  indexedAt?: string;
  conversationId?: string;
  workspaceId?: string;
  pageCount?: number;
  slideCount?: number;
  sheetNames?: string[];
  visualPages?: number[];
  outline?: string[];
  ocrText?: string;
  imageDescription?: string;
  imageCards?: {
    id: string;
    filename: string;
    page?: number;
    slide?: number;
    caption: string;
    ocrText?: string;
    analysisStatus: 'pending' | 'analyzed' | 'pending_vision' | 'failed';
    hasChartsOrDiagrams?: boolean;
  }[];
}

export type AgentRunStatus =
  | 'idle'
  | 'preparing'
  | 'executing_tool'
  | 'generating'
  | 'completed'
  | 'cancelled'
  | 'failed';

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  contentBlocks?: StructuredContentBlock[];
  activityEvents?: AgentActivityEvent[];
  attachments?: {
    id?: string;
    name: string;
    size: string;
    type: string;
    url?: string;
    status?: 'uploading' | 'processing' | 'ready' | 'error';
  }[];
  sources?: string[];
  citations?: {
    sourceId: string;
    sourceTitle: string;
    url?: string;
    page?: number;
    snippet: string;
  }[];
  toolCalls?: {
    name: string;
    status: 'running' | 'completed' | 'failed';
    result?: string;
  }[];
  suggestedAction?: {
    label: string;
    type: 'insert_doc' | 'create_table' | 'create_chart' | 'create_diagram' | 'add_slide';
    payload: string;
  };
  modelUsed?: {
    providerId: string;
    modelId: string;
  };
  status?: 'sending' | 'streaming' | 'completed' | 'failed';
  runStatus?: AgentRunStatus;
  error?: string;
  /** Document/layout snapshots captured before & after this AI turn for safe undo */
  documentUndo?: {
    documentId: string;
    preHtml: string;
    postHtml: string;
    preLayout?: Record<string, unknown>;
    postLayout?: Record<string, unknown>;
  };
  /** Spreadsheet workbook snapshots captured before & after this AI turn for safe undo */
  sheetUndo?: {
    sheetDocId: string;
    preSheets: SheetData[];
    postSheets: SheetData[];
    activeSheetId?: string;
  };
  /** Presentation deck snapshots captured before & after this AI turn for safe undo */
  slideUndo?: {
    slideDocId: string;
    preSlides: SlidePage[];
    postSlides: SlidePage[];
  };
  /** Unix ms timestamp when generation began — used for elapsed-time display */
  generationStartTime?: number;
  /** Unix ms timestamp when generation finished — used for elapsed-time display */
  generationEndTime?: number;
}

export interface WorkspaceConversation {
  id: string;
  title: string;
  category: 'document' | 'general';
  workspaceId?: string;
  workspaceType?: DocumentType | 'general';
  documentId?: string;
  createdAt: string;
  updatedAt: string;
  messages: AiChatMessage[];
  sources: ResearchSource[];
  scratchpad?: string;
  runStatus?: AgentRunStatus;
  selectedTools: {
    internetSearch?: boolean;
    imageGeneration?: boolean;
    chartsAndData?: boolean;
    imageSearch?: boolean;
    diagramsAndGraphs?: boolean;
    documentOperations?: boolean;
    github?: boolean;
    gdrive?: boolean;
  };
  modelConfig?: {
    providerId: string;
    modelId: string;
  };
  selectedProvider?: ProviderId;
  selectedModel?: string;
}

export interface EmbeddingConfig {
  provider: 'openai' | 'gemini' | 'cloudflare' | 'ollama' | 'local';
  model: string;
  apiKey?: string;
  baseUrl?: string;
  dimensions: number;
  localOnlyPrivacy: boolean;
  fallbackToLocal: boolean;
}

export interface SpecializedTaskModels {
  mainAi: { providerId: string; modelId: string };
  vision: { providerId: string; modelId: string };
  embeddings: { providerId: string; modelId: string };
}

export type AiPanelMode = 'docked' | 'minimized' | 'compact' | 'hidden';

export interface AiPanelState {
  mode: AiPanelMode;
  preferredWidth: number;
  isOpen: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  type: 'mention' | 'share' | 'system' | 'ai';
  link?: string;
}

export interface WorkspaceFileRecord {
  id: string;
  title: string;
  type: 'doc' | 'sheet' | 'slide' | 'pdf';
  content?: string;
  wordCount?: number;
  updatedAt?: string;
  tags?: string[];
}

export interface FileOperationEvent {
  operation: 'update' | 'create';
  itemType: 'doc' | 'sheet' | 'slide' | 'pdf';
  itemId: string;
  title: string;
  content: string;
  mode?: 'append' | 'prepend' | 'replace' | 'section' | 'create';
  summary?: string;
}

export interface ActiveDocumentHeading {
  level: number;
  text: string;
  pos?: number;
}

export interface ActiveDocumentSelectionContext {
  hasSelection: boolean;
  selectedText?: string;
  from?: number;
  to?: number;
  cursorPos?: number;
  surroundingParagraph?: string;
}

export interface ActiveDocumentContext {
  id: string;
  title: string;
  format?: string;
  content?: string;
  headings?: ActiveDocumentHeading[];
  selection?: ActiveDocumentSelectionContext;
  selectedText?: string;
  cursorPosition?: number;
  surroundingParagraph?: string;
  margins?: {
    top: number;
    bottom: number;
    left: number;
    right: number;
    preset?: string;
  };
  pageSize?: DocumentPageSize;
  orientation?: DocumentOrientation;
  columns?: 1 | 2 | 3;
  headerText?: string;
  footerText?: string;
  headerAlign?: 'left' | 'center' | 'right';
  footerAlign?: 'left' | 'center' | 'right';
  firstPageHeaderText?: string;
  firstPageFooterText?: string;
  showHeaderLine?: boolean;
  showFooterLine?: boolean;
  showPageNumbers?: boolean;
  pageNumberPosition?: 'bottom-center' | 'bottom-right' | 'top-right';
  differentFirstPage?: boolean;
  watermarkText?: string;
  pageColor?: string;
  pageBorder?: 'none' | 'box' | 'shadow' | 'double' | 'accent';
  pageBorderColor?: string;
  pageBorderWidth?: number;
  pageBorderOffset?: 'edge' | 'margin' | 'wide';
  wordCount?: number;
  characterCount?: number;
  estimatedPages?: number;
  lastModified?: string;
  readingTime?: number;
  saveStatus?: 'saved' | 'saving' | 'error';
  hasUnsavedChanges?: boolean;
  editorMounted?: boolean;
  isEditable?: boolean;
}

export interface EditorActionEvent {
  actionId?: string;
  action:
    | 'insert_structured_document'
    | 'insert_text_at_cursor'
    | 'replace_selected_text'
    | 'delete_selected_content'
    | 'append_or_insert_paragraph'
    | 'prepend_to_document'
    | 'create_or_edit_heading'
    | 'create_document_list'
    | 'insert_document_table'
    | 'modify_table_structure'
    | 'insert_hyperlink'
    | 'format_document_text'
    | 'set_font_style'
    | 'change_document_alignment'
    | 'insert_document_page_break'
    | 'insert_document_section_break'
    | 'insert_callout_box'
    | 'insert_vector_shape'
    | 'insert_document_image'
    | 'modify_page_layout'
    | 'move_document_section'
    | 'duplicate_document_content'
    | 'find_and_replace_text'
    | 'editor_undo'
    | 'editor_redo'
    | 'rename_current_document'
    | 'save_document_changes'
    | 'navigate_to_document_heading'
    | (string & {});
  payload: Record<string, unknown>;
  summary?: string;
}

export interface EditorActionResult {
  success: boolean;
  error?: string;
  status?: string;
  statusCode?: string;
  documentId?: string;
  action?: string;
  actionId?: string;
  pageNumber?: number;
  contentChanged?: boolean;
  changed?: boolean;
  insertedCharacters?: number;
  persisted?: boolean;
  summary?: string;
  data?: Record<string, unknown>;
  verification?: {
    pageExists?: boolean;
    bodyContentEmpty?: boolean;
    headersPreserved?: boolean;
    footersPreserved?: boolean;
    pageStructurePreserved?: boolean;
  };
}

