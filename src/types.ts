export type MessageLanguage = 'en' | 'hi' | 'en-hi';

export type PresetId =
  | 'thank-you'
  | 'five-star'
  | 'made-with-love'
  | 'follow-shop'
  | 'happy-unboxing'
  | 'custom';

export type BannerPicture = 'stars' | 'heart' | 'smile' | 'gift' | 'none';

export type BannerBorder = 'solid' | 'dashed' | 'double' | 'none';

export type TextAlignment = 'left' | 'center' | 'right';

export type PrintFormat = 'full-a4' | 'cropped-label';

/**
 * Normalized crop rectangle in [0..1] relative to the displayed PDF page dimensions.
 * Matches an image crop tool: drag any corner, edge, or inside the box.
 */
export interface CropRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface BannerStyleOptions {
  language: MessageLanguage;
  presetId: PresetId;
  message: string;
  secondLine: string;
  picture: BannerPicture;
  border: BannerBorder;
  textAlign: TextAlignment;
  printFormat: PrintFormat;
}

/**
 * Blank printable area on a PDF page, expressed in visual (unrotated/displayed)
 * PDF points with origin at the TOP-LEFT of the page (matching PDF.js viewport).
 */
export interface BlankArea {
  /** Left X coordinate in displayed PDF points */
  x: number;
  /** Top Y coordinate in displayed PDF points (just below invoice + top padding) */
  y: number;
  /** Available width in PDF points */
  width: number;
  /** Available height in PDF points */
  height: number;
  /** Raw bottom edge of detected invoice/content (top-left origin, PDF points) */
  contentBottomY: number;
  /** Whether a safe blank area was found */
  hasSpace: boolean;
}

export interface ExtractedPageData {
  pageNumber: number; // 1-indexed
  width: number; // displayed width in PDF points
  height: number; // displayed height in PDF points
  rotation: number; // page rotation degrees (0, 90, 180, 270)
  customerName: string | null;
  extractionSource: 'text' | 'ocr' | 'fallback';
  blankArea: BlankArea;
  /**
   * Y coordinate (top-left origin, PDF points) where the upper shipping label ends
   * and the TAX INVOICE section begins — used for "Cropped label + banner" mode.
   */
  labelBottomY: number;
  /** True if a clear TAX INVOICE boundary was found to crop cleanly above */
  hasInvoiceCut: boolean;
  previewDataUrl: string;
}

export type MessageLineRole = 'heading' | 'greeting' | 'body' | 'closing' | 'second-line';

export interface StyledSegment {
  text: string;
  bold: boolean;
  italic: boolean;
  isHeart?: boolean;
  isAccent?: boolean;
}

export interface LayoutLine {
  role: MessageLineRole;
  segments: StyledSegment[];
  fontSize: number;
  lineHeight: number;
  /** Baseline Y offset relative to the top of the message block (in PDF points) */
  y: number;
  /** Total measured line width in PDF points */
  width: number;
}

export interface MessageLayout {
  lines: LayoutLine[];
  totalHeight: number;
  /** Top Y offset inside the inner box so the block sits vertically balanced */
  offsetY: number;
  /** Tailored outer card box (relative to blankArea origin) so the border hugs content cleanly */
  cardX: number;
  cardY: number;
  cardWidth: number;
  cardHeight: number;
  /** Inner horizontal bounds inside the border frame (relative to outer blankArea) */
  innerPaddingX: number;
  innerPaddingY: number;
  innerWidth: number;
  innerHeight: number;
  /** Top icon slot height inside inner block */
  pictureHeight: number;
  pictureCenterY: number;
  pictureSize: number;
  scaleFactor: number;
  showDividerTop: boolean;
  dividerTopY: number;
  showDividerBottom: boolean;
  dividerBottomY: number;
  showSecondLineRule: boolean;
  secondLineRuleY: number;
  dividerWidth: number;
  fontSizeBase: number;
  truncated: boolean;
}

export interface TextItemBox {
  str: string;
  x: number; // left (top-left origin, PDF points)
  y: number; // top (top-left origin, PDF points)
  width: number;
  height: number;
  bottom: number;
  right: number;
  fontName: string;
  isBold: boolean;
  fontSize: number;
}
