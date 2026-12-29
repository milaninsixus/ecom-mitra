import { CUSTOMER_NAME_PLACEHOLDER, FALLBACK_CUSTOMER_NAME } from '../constants';
import type {
  BannerBorder,
  BannerPicture,
  BlankArea,
  LayoutLine,
  MessageLayout,
  MessageLineRole,
  StyledSegment,
} from '../types';

const HEART_REGEX = /(\u2764\uFE0F|\u2764|\u2665\uFE0F|\u2665)/g;

/**
 * Checks whether a string contains only characters safely representable
 * in PDF StandardFonts WinAnsi encoding (plus recognized heart emojis drawn as vector).
 */
export function isWinAnsiSafe(text: string): boolean {
  const stripped = text.replace(HEART_REGEX, '');
  for (let i = 0; i < stripped.length; i++) {
    const code = stripped.charCodeAt(i);
    if (code === 0x09 || code === 0x0a || code === 0x0d) continue;
    if (code >= 0x20 && code <= 0x7e) continue;
    if (code >= 0xa0 && code <= 0xff) continue;
    if (
      code === 0x2013 || // en dash
      code === 0x2014 || // em dash
      code === 0x2018 || // left single quote
      code === 0x2019 || // right single quote
      code === 0x201c || // left double quote
      code === 0x201d || // right double quote
      code === 0x2022 || // bullet
      code === 0x2026 || // ellipsis
      code === 0x20ac || // euro
      code === 0x2122 // trademark
    ) {
      continue;
    }
    return false;
  }
  return true;
}

export function isMessageWinAnsiSafe(message: string, secondLine = ''): boolean {
  return isWinAnsiSafe(message) && isWinAnsiSafe(secondLine);
}

interface ParsedParagraph {
  role: MessageLineRole;
  rawText: string;
  hasCustomerName: boolean;
}

function parseParagraphs(template: string, secondLine?: string): ParsedParagraph[] {
  const normalized = template.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.length > 0);

  const result: ParsedParagraph[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i].split('\n').map((l) => l.trim()).filter(Boolean);
    for (let j = 0; j < lines.length; j++) {
      const line = lines[j];
      const hasCustomerName = line.includes(CUSTOMER_NAME_PLACEHOLDER);

      let role: MessageLineRole = 'body';
      if (i === 0 && j === 0 && !hasCustomerName) {
        role = 'heading';
      } else if (hasCustomerName) {
        role = 'greeting';
      } else if (
        blocks.length >= 2 &&
        i === blocks.length - 1 &&
        j === lines.length - 1 &&
        line.length <= 45
      ) {
        role = 'closing';
      }

      result.push({ role, rawText: line, hasCustomerName });
    }

    if (i < blocks.length - 1) {
      result.push({ role: 'body', rawText: '', hasCustomerName: false });
    }
  }

  const trimmedSecond = secondLine?.trim();
  if (trimmedSecond) {
    if (result.length > 0) {
      result.push({ role: 'body', rawText: '', hasCustomerName: false });
    }
    result.push({
      role: 'second-line',
      rawText: trimmedSecond,
      hasCustomerName: trimmedSecond.includes(CUSTOMER_NAME_PLACEHOLDER),
    });
  }

  return result;
}

function buildSegmentsForLine(
  rawLine: string,
  role: MessageLineRole,
  customerName: string
): StyledSegment[] {
  const segments: StyledSegment[] = [];

  const pushTextWithHearts = (text: string, bold: boolean, italic: boolean, isAccent = false) => {
    if (!text) return;
    const parts = text.split(HEART_REGEX);
    for (const part of parts) {
      if (!part) continue;
      if (part.match(/^(?:\u2764\uFE0F|\u2764|\u2665\uFE0F|\u2665)$/)) {
        segments.push({ text: part, bold, italic, isHeart: true, isAccent: true });
      } else {
        segments.push({ text: part, bold, italic, isAccent });
      }
    }
  };

  const parts = rawLine.split(CUSTOMER_NAME_PLACEHOLDER);
  for (let i = 0; i < parts.length; i++) {
    let chunk = parts[i];
    let attachedPunct = '';
    // Keep trailing punctuation right after {{customer_name}} inside the same bold run
    // so PDF viewers/printers never drift the comma onto the last letter of a bold name.
    if (i > 0 && chunk) {
      const m = chunk.match(/^([,!.;:]+)/);
      if (m) {
        attachedPunct = m[1];
        chunk = chunk.slice(attachedPunct.length);
      }
    }
    if (attachedPunct) {
      pushTextWithHearts(attachedPunct, true, false, false);
    }
    if (chunk) {
      pushTextWithHearts(chunk, role === 'heading', role === 'closing', role === 'closing');
    }
    if (i < parts.length - 1) {
      pushTextWithHearts(customerName, true, false, false);
    }
  }

  return segments;
}

function tokenizeSegments(segments: StyledSegment[]): StyledSegment[] {
  const tokens: StyledSegment[] = [];
  for (const seg of segments) {
    if (seg.isHeart) {
      tokens.push({ ...seg });
      continue;
    }
    const matches = seg.text.match(/\S+|\s+/g);
    if (!matches) continue;
    for (const m of matches) {
      tokens.push({
        text: m,
        bold: seg.bold,
        italic: seg.italic,
        isAccent: seg.isAccent,
      });
    }
  }
  return tokens;
}

function mergeAdjacentSegments(segments: StyledSegment[]): StyledSegment[] {
  const merged: StyledSegment[] = [];
  for (const seg of segments) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      !prev.isHeart &&
      !seg.isHeart &&
      prev.bold === seg.bold &&
      prev.italic === seg.italic &&
      prev.isAccent === seg.isAccent
    ) {
      prev.text += seg.text;
    } else {
      merged.push({ ...seg });
    }
  }
  if (merged.length > 0 && !merged[0].isHeart) {
    merged[0].text = merged[0].text.replace(/^\s+/, '');
    if (!merged[0].text) merged.shift();
  }
  if (merged.length > 0 && !merged[merged.length - 1].isHeart) {
    merged[merged.length - 1].text = merged[merged.length - 1].text.replace(/\s+$/, '');
    if (!merged[merged.length - 1].text) merged.pop();
  }
  return merged;
}

export type TextMeasurer = (
  text: string,
  fontSize: number,
  bold: boolean,
  italic: boolean
) => number;

export function resolveCustomerName(extractedName: string | null): string {
  const cleaned = extractedName?.trim();
  return cleaned && cleaned.length > 0 ? cleaned : FALLBACK_CUSTOMER_NAME;
}

export function interpolateMessage(template: string, extractedName: string | null): string {
  const name = resolveCustomerName(extractedName);
  return template.replaceAll(CUSTOMER_NAME_PLACEHOLDER, name);
}

export interface ComputeLayoutConfig {
  secondLine?: string;
  picture?: BannerPicture;
  border?: BannerBorder;
}

/**
 * Computes exact, auto-fitted, wrapped layout coordinates for the Thank You banner
 * inside the target blank area, accounting for optional Picture icon, Border frame,
 * and optional Second Line.
 */
export function computeMessageLayout(
  template: string,
  extractedName: string | null,
  blankArea: BlankArea,
  measureText: TextMeasurer,
  config: ComputeLayoutConfig = {}
): MessageLayout {
  const picture = config.picture ?? 'none';
  const border = config.border ?? 'none';
  const secondLine = config.secondLine ?? '';

  const hasBorder = border !== 'none';
  const innerPaddingX = hasBorder
    ? Math.max(18, Math.min(30, blankArea.width * 0.055))
    : Math.max(8, Math.min(20, blankArea.width * 0.04));
  const innerPaddingY = hasBorder
    ? Math.max(16, Math.min(26, blankArea.height * 0.14))
    : Math.max(4, Math.min(14, blankArea.height * 0.05));

  const innerWidth = Math.max(0, blankArea.width - innerPaddingX * 2);
  const innerHeight = Math.max(0, blankArea.height - innerPaddingY * 2);

  const emptyLayout: MessageLayout = {
    lines: [],
    totalHeight: 0,
    offsetY: 0,
    cardX: 0,
    cardY: 0,
    cardWidth: blankArea.width,
    cardHeight: 0,
    innerPaddingX,
    innerPaddingY,
    innerWidth,
    innerHeight,
    pictureHeight: 0,
    pictureCenterY: 0,
    pictureSize: 0,
    scaleFactor: 1,
    showDividerTop: false,
    dividerTopY: 0,
    showDividerBottom: false,
    dividerBottomY: 0,
    showSecondLineRule: false,
    secondLineRuleY: 0,
    dividerWidth: 0,
    fontSizeBase: 11,
    truncated: false,
  };

  const name = resolveCustomerName(extractedName);
  const paragraphs = parseParagraphs(template, secondLine);

  if ((paragraphs.length === 0 && picture === 'none') || innerWidth <= 12 || innerHeight <= 12) {
    return emptyLayout;
  }

  const maxTextWidth = Math.min(innerWidth * 0.96, Math.max(180, innerWidth));
  const maxTextHeight = innerHeight * 0.94;

  // Ideal starting font size proportional to available inner box
  const idealBaseSize = Math.max(
    8,
    Math.min(12.8, Math.min(innerWidth / 37, innerHeight / 13.5))
  );

  const roleFontScale: Record<MessageLineRole, number> = {
    heading: 1.28,
    greeting: 1.1,
    body: 1.0,
    closing: 1.02,
    'second-line': 0.86,
  };

  const roleLineHeightFactor: Record<MessageLineRole, number> = {
    heading: 1.32,
    greeting: 1.36,
    body: 1.44,
    closing: 1.38,
    'second-line': 1.35,
  };

  const buildAtScale = (scale: number) => {
    const baseSize = idealBaseSize * scale;
    const paragraphGap = baseSize * 0.56;
    const lines: LayoutLine[] = [];
    let cursorY = 0;

    // Optional top picture slot (5 stars / heart / smile / gift)
    let pictureSize = 0;
    let pictureCenterY = 0;
    let pictureHeight = 0;
    if (picture !== 'none') {
      pictureSize = Math.max(10, Math.min(20, baseSize * 1.6));
      pictureHeight = pictureSize + baseSize * 0.75;
      pictureCenterY = pictureSize * 0.55;
      cursorY += pictureHeight;
    }

    // Subtle hairline dividers only when there is no box border & no top picture
    const showDivider =
      border === 'none' &&
      picture === 'none' &&
      paragraphs.length >= 2 &&
      innerHeight >= 76 &&
      scale >= 0.55;

    let dividerTopY = 0;
    let dividerBottomY = 0;
    if (showDivider) {
      dividerTopY = cursorY;
      cursorY += baseSize * 1.05;
    }

    const measureSegment = (seg: StyledSegment, fontSize: number) => {
      if (seg.isHeart) return fontSize * 0.95;
      return measureText(seg.text, fontSize, seg.bold, seg.italic);
    };

    const wrapSingleParagraph = (para: ParsedParagraph) => {
      const fontSize = baseSize * roleFontScale[para.role];
      const lineHeight = fontSize * roleLineHeightFactor[para.role];
      const segments = buildSegmentsForLine(para.rawText, para.role, name);
      const tokens = tokenizeSegments(segments);

      let currentLine: StyledSegment[] = [];
      let currentWidth = 0;

      const flushLine = () => {
        const merged = mergeAdjacentSegments(currentLine);
        if (merged.length === 0) return;
        const measured = merged.reduce((sum, s) => sum + measureSegment(s, fontSize), 0);
        lines.push({
          role: para.role,
          segments: merged,
          fontSize,
          lineHeight,
          y: cursorY + fontSize * 0.85,
          width: measured,
        });
        cursorY += lineHeight;
        currentLine = [];
        currentWidth = 0;
      };

      for (const token of tokens) {
        const isSpace = !token.isHeart && /^\s+$/.test(token.text);
        if (isSpace && currentLine.length === 0) continue;

        const tokenWidth = measureSegment(token, fontSize);
        if (!isSpace && currentLine.length > 0 && currentWidth + tokenWidth > maxTextWidth) {
          flushLine();
        }

        if (!token.isHeart && !isSpace && tokenWidth > maxTextWidth && currentLine.length === 0) {
          let chunk = '';
          let chunkWidth = 0;
          for (const ch of token.text) {
            const w = measureText(ch, fontSize, token.bold, token.italic);
            if (chunk && chunkWidth + w > maxTextWidth) {
              currentLine.push({ ...token, text: chunk });
              currentWidth = chunkWidth;
              flushLine();
              chunk = ch;
              chunkWidth = w;
            } else {
              chunk += ch;
              chunkWidth += w;
            }
          }
          if (chunk) {
            currentLine.push({ ...token, text: chunk });
            currentWidth = chunkWidth;
          }
          continue;
        }

        currentLine.push(token);
        currentWidth += tokenWidth;
      }

      flushLine();
    };

    let showSecondLineRule = false;
    let secondLineRuleY = 0;

    for (let i = 0; i < paragraphs.length; i++) {
      const p = paragraphs[i];
      if (p.rawText === '') {
        // Subtle delicate hairline rule before the optional second line when there is a main message
        const nextIsSecond = paragraphs[i + 1]?.role === 'second-line';
        if (nextIsSecond && lines.length > 0 && hasBorder) {
          cursorY += paragraphGap * 0.72;
          secondLineRuleY = cursorY;
          showSecondLineRule = true;
          cursorY += paragraphGap * 0.85;
        } else {
          cursorY += nextIsSecond ? paragraphGap * 0.85 : paragraphGap;
        }
        continue;
      }
      wrapSingleParagraph(p);
    }

    if (showDivider) {
      cursorY += baseSize * 0.55;
      dividerBottomY = cursorY;
      cursorY += 2;
    }

    const widestLine = lines.reduce((m, l) => Math.max(m, l.width), 0);
    const dividerWidth = Math.min(maxTextWidth * 0.72, Math.max(96, widestLine * 0.58));

    return {
      lines,
      totalHeight: cursorY,
      widestLine,
      pictureHeight,
      pictureCenterY,
      pictureSize,
      showDivider,
      dividerTopY,
      dividerBottomY,
      showSecondLineRule,
      secondLineRuleY,
      dividerWidth,
      baseSize,
    };
  };

  let chosen = buildAtScale(1.0);
  let chosenScale = 1.0;

  if (chosen.totalHeight > maxTextHeight || chosen.widestLine > maxTextWidth) {
    let low = 0.35;
    let high = 1.0;
    let best = buildAtScale(low);
    let bestScale = low;

    for (let iter = 0; iter < 12; iter++) {
      const mid = (low + high) / 2;
      const attempt = buildAtScale(mid);
      if (attempt.totalHeight <= maxTextHeight && attempt.widestLine <= maxTextWidth) {
        best = attempt;
        bestScale = mid;
        low = mid;
      } else {
        high = mid;
      }
    }

    chosen = best;
    chosenScale = bestScale;
  }

  let truncated = false;
  let finalLines = chosen.lines;
  if (chosen.totalHeight > innerHeight) {
    truncated = true;
    finalLines = chosen.lines.filter((l) => l.y + l.fontSize * 0.25 <= innerHeight);
  }

  const finalHeight = Math.min(chosen.totalHeight, innerHeight);

  // Hug the content cleanly inside a balanced card frame rather than stretching across
  // the entire tall empty white area below an A4 invoice!
  const desiredPadY = hasBorder
    ? Math.max(14, Math.min(26, finalHeight * 0.28 + 4))
    : 0;
  const maxCardHeight = blankArea.height;
  const cardHeight = hasBorder
    ? Math.min(maxCardHeight, Math.max(64, finalHeight + desiredPadY * 2))
    : Math.min(maxCardHeight, finalHeight);

  // Position the sleek card optically balanced inside the bottom blank area
  // (slightly closer to the invoice rather than awkwardly floating at the very edge)
  const verticalBias = blankArea.height > cardHeight * 1.4 ? 0.38 : 0.5;
  const cardY = Math.max(0, (blankArea.height - cardHeight) * verticalBias);
  const cardWidth = blankArea.width;
  const cardX = 0;

  // Center text block vertically inside the tailored card frame
  const effectivePadY = Math.max(0, (cardHeight - finalHeight) / 2);
  const offsetY = cardY + effectivePadY - innerPaddingY;

  return {
    lines: finalLines,
    totalHeight: finalHeight,
    offsetY,
    cardX,
    cardY,
    cardWidth,
    cardHeight,
    innerPaddingX,
    innerPaddingY,
    innerWidth,
    innerHeight,
    pictureHeight: chosen.pictureHeight,
    pictureCenterY: chosen.pictureCenterY,
    pictureSize: chosen.pictureSize,
    scaleFactor: chosenScale,
    showDividerTop: chosen.showDivider && chosen.dividerTopY <= innerHeight,
    dividerTopY: chosen.dividerTopY,
    showDividerBottom: chosen.showDivider && chosen.dividerBottomY <= innerHeight,
    dividerBottomY: chosen.dividerBottomY,
    showSecondLineRule: chosen.showSecondLineRule,
    secondLineRuleY: chosen.secondLineRuleY,
    dividerWidth: chosen.dividerWidth,
    fontSizeBase: chosen.baseSize,
    truncated,
  };
}
