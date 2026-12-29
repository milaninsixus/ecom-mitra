import type { TextItemBox } from '../types';

/**
 * Phrases that clearly indicate we are NO LONGER on the customer's name
 * (addresses, return headers, courier badges, invoice headers, product labels).
 */
const STOP_OR_NON_NAME_REGEX =
  /\b(if\s+undelivered|undelivered|return\s+to|return\s+address|sold\s+by|bill\s+to|ship\s+to|tax\s+invoice|product\s+details|customer\s+address|deliver\s+to|delivery\s+address|cod|prepaid|original\s+for|recipient|pickup|awb|sku|size|qty|color|colour|order\s+no|order\s+id|sub\s*order|gstin|pan\s+no|hsn|fssai|invoice\s+no|invoice\s+date|meesho|valmo|delhivery|xpressbees|shadowfax|ecom\s+express|blue\s*dart|ekart|dtdc|page\s+\d|total|amount|discount|price|rupees|rs\.?|inr|qty\.?|signature|authorized|authorised|payment|mode|weight|dispatch|date|phone|mob|mobile|tel|contact|email|pin\s*code|pincode)\b/i;

/**
 * Address tokens that appear on street/locality lines (used to avoid accidentally
 * merging the street address line into a wrapped 2-line customer name).
 */
const ADDRESS_LINE_REGEX =
  /\b(house|h\.?\s*no|flat|plot|door|d\.?\s*no|shop|room|floor|flr|ward|sector|sec|block|blk|lane|gali|street|st\.?|road|rd\.?|marg|chowk|colony|nagar|vihar|puram|enclave|mohalla|society|soc|apartment|apts?|bldg|building|tower|complex|plaza|market|bazaar|village|vill|gram|taluka|tehsil|dist|district|post|p\.?\s*o\.?|p\.?\s*s\.?|near|nr\.?|opp|opposite|behind|beside|above|below|next\s+to|cross|main|phase|stage|ext|extension|layout|park|garden|heights|residency|villa|chawl|basti|para|tola|mandir|masjid|temple|church|school|college|hospital|station|bus\s+stand|highway|nh[-\s]?\d)\b/i;

const INDIAN_STATES_REGEX =
  /\b(andhra\s+pradesh|arunachal\s+pradesh|assam|bihar|chhattisgarh|goa|gujarat|haryana|himachal\s+pradesh|jharkhand|karnataka|kerala|madhya\s+pradesh|maharashtra|manipur|meghalaya|mizoram|nagaland|odisha|orissa|punjab|rajasthan|sikkim|tamil\s+nadu|telangana|tripura|uttar\s+pradesh|uttarakhand|west\s+bengal|delhi|new\s+delhi|chandigarh|puducherry|jammu|kashmir|ladakh)\b/i;

const RIGHT_COLUMN_ANCHOR_REGEX =
  /(if\s+undelivered|return\s+to|\bcod\b|\bprepaid\b|pickup|check\s+the\s+payable|valmo|delhivery|xpressbees|shadowfax|ecom\s+express|ekart|blue\s*dart|dtdc)/i;

interface GroupedLine {
  y: number;
  bottom: number;
  x: number;
  right: number;
  text: string;
  fontSize: number;
  isBold: boolean;
  items: TextItemBox[];
}

function cleanCandidateName(raw: string): string {
  return raw
    .replace(/^customer\s*address\s*[:\-–—]?\s*/i, '')
    .replace(/^deliver\s*to\s*[:\-–—]?\s*/i, '')
    .replace(/^name\s*[:\-–—]?\s*/i, '')
    .replace(/^to\s*[:\-–—]\s*/i, '')
    .replace(/^[,\s:;.\-–—|]+/, '')
    .replace(/[,\s:;.\-–—|]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function looksLikeValidName(text: string): boolean {
  const cleaned = cleanCandidateName(text);
  if (cleaned.length < 2 || cleaned.length > 75) return false;
  // Must contain at least 2 letters
  const letterMatches = cleaned.match(/[A-Za-z]/g);
  if (!letterMatches || letterMatches.length < 2) return false;
  // Customer names do not contain digits (addresses, pincodes, order IDs, phones do)
  if (/\d/.test(cleaned)) return false;
  // Reject slashes, hashes, @, parens with invoice info, etc.
  if (/[/@#*=+[\]{}<>_|\\]/.test(cleaned)) return false;
  // Reject known non-name headers/labels/couriers
  if (STOP_OR_NON_NAME_REGEX.test(cleaned)) return false;
  // Reject lines that are obviously states/cities with commas
  if (cleaned.includes(',')) return false;
  // Single words shouldn't be pure address words
  if (cleaned.split(/\s+/).length === 1 && ADDRESS_LINE_REGEX.test(cleaned)) return false;
  // Should not exceed 8 words (longest realistic Indian name is usually <= 6 words)
  if (cleaned.split(/\s+/).length > 8) return false;
  return true;
}

function looksLikeNameContinuation(text: string): boolean {
  const cleaned = cleanCandidateName(text);
  if (!cleaned || cleaned.length < 2 || cleaned.length > 45) return false;
  if (/\d/.test(cleaned)) return false;
  if (/[,/@#*=+[\]{}<>_|\\:;]/.test(cleaned)) return false;
  if (STOP_OR_NON_NAME_REGEX.test(cleaned)) return false;
  if (ADDRESS_LINE_REGEX.test(cleaned)) return false;
  if (INDIAN_STATES_REGEX.test(cleaned)) return false;
  // Continuation of a wrapped name is typically 1–4 alphabetic words (plus optional dot initials like "K.")
  if (!/^[A-Za-z][A-Za-z.\s'’-]*$/.test(cleaned)) return false;
  const words = cleaned.split(/\s+/);
  if (words.length > 4) return false;
  return true;
}

/**
 * Groups PDF.js text items into horizontal visual lines based on Y baseline proximity.
 */
function groupIntoLines(items: TextItemBox[]): GroupedLine[] {
  const nonEmpty = items.filter((it) => it.str.trim().length > 0);
  if (nonEmpty.length === 0) return [];

  // Sort top-to-bottom, then left-to-right
  const sorted = [...nonEmpty].sort((a, b) => {
    const midA = a.y + a.height / 2;
    const midB = b.y + b.height / 2;
    if (Math.abs(midA - midB) <= Math.max(2.5, Math.min(a.height, b.height) * 0.45)) {
      return a.x - b.x;
    }
    return a.y - b.y;
  });

  const groups: TextItemBox[][] = [];
  for (const item of sorted) {
    const mid = item.y + item.height / 2;
    let placed = false;
    for (let i = groups.length - 1; i >= Math.max(0, groups.length - 6); i--) {
      const ref = groups[i][0];
      const refMid = ref.y + ref.height / 2;
      const tolerance = Math.max(3, Math.min(ref.height, item.height) * 0.48);
      if (Math.abs(mid - refMid) <= tolerance) {
        groups[i].push(item);
        placed = true;
        break;
      }
    }
    if (!placed) {
      groups.push([item]);
    }
  }

  return groups
    .map((group) => {
      group.sort((a, b) => a.x - b.x);
      let text = '';
      for (let i = 0; i < group.length; i++) {
        const cur = group[i];
        if (i > 0) {
          const prev = group[i - 1];
          const gap = cur.x - prev.right;
          if (gap > Math.max(1.2, cur.fontSize * 0.14) && !text.endsWith(' ') && !cur.str.startsWith(' ')) {
            text += ' ';
          }
        }
        text += cur.str;
      }
      const x = Math.min(...group.map((g) => g.x));
      const y = Math.min(...group.map((g) => g.y));
      const right = Math.max(...group.map((g) => g.right));
      const bottom = Math.max(...group.map((g) => g.bottom));
      const totalChars = group.reduce((s, g) => s + g.str.trim().length, 0) || 1;
      const boldChars = group
        .filter((g) => g.isBold)
        .reduce((s, g) => s + g.str.trim().length, 0);
      const fontSize =
        group.reduce((s, g) => s + g.fontSize * g.str.trim().length, 0) / totalChars;

      return {
        y,
        bottom,
        x,
        right,
        text: text.replace(/\s{2,}/g, ' ').trim(),
        fontSize,
        isBold: boldChars / totalChars >= 0.5,
        items: group,
      };
    })
    .sort((a, b) => a.y - b.y);
}

/**
 * Normalizes a customer name cleanly if all-caps or weirdly cased,
 * while preserving mixed-case names exactly as printed on the Meesho label.
 */
function formatExtractedName(name: string): string {
  const cleaned = cleanCandidateName(name);
  // Preserve already mixed-case names like "Mohsin Miya Yasin Miya Shaikh"
  if (/[a-z]/.test(cleaned) && /[A-Z]/.test(cleaned)) {
    return cleaned;
  }
  // If ALL CAPS (sometimes in OCR or certain couriers), convert gracefully to Title Case
  if (cleaned === cleaned.toUpperCase() && cleaned.length > 3) {
    return cleaned
      .toLowerCase()
      .replace(/\b([a-z])/g, (m) => m.toUpperCase());
  }
  return cleaned;
}

/**
 * Extracts the customer name from the "Customer Address" section on a single page
 * using spatial bounding coordinates from PDF.js.
 *
 * Strictly ignores seller name, return address, product details, and invoice billing info.
 */
export function extractCustomerNameFromItems(
  items: TextItemBox[],
  pageWidth: number,
  pageHeight: number
): string | null {
  if (items.length === 0) return null;

  const allLines = groupIntoLines(items);

  // Locate the "Customer Address" anchor — strongly prefer the top 55% of the page
  // (where Meesho places the shipping label box, above Product Details and TAX INVOICE).
  const anchorCandidates = allLines.filter((line) => {
    const t = line.text.replace(/\s+/g, ' ');
    return (
      /customer\s*address/i.test(t) ||
      /customer\s*addr\b/i.test(t)
    );
  });

  // Sort: top-half first, then leftmost, then highest
  anchorCandidates.sort((a, b) => {
    const aTop = a.y < pageHeight * 0.55 ? 0 : 1;
    const bTop = b.y < pageHeight * 0.55 ? 0 : 1;
    if (aTop !== bTop) return aTop - bTop;
    if (Math.abs(a.x - b.x) > 40) return a.x - b.x;
    return a.y - b.y;
  });

  const anchorLine = anchorCandidates[0] ?? null;

  if (anchorLine) {
    // Find exact x coordinate of the "Customer Address" token inside the line
    // in case a right-column header sits on the same baseline!
    let anchorX = anchorLine.x;
    for (let i = 0; i < anchorLine.items.length; i++) {
      if (/customer/i.test(anchorLine.items[i].str)) {
        anchorX = anchorLine.items[i].x;
        break;
      }
    }

    // Check if the name is printed directly AFTER "Customer Address:" on the same line
    const sameLineMatch = anchorLine.text.match(/customer\s*address\s*[:\-–—]?\s*(.+)$/i);
    if (sameLineMatch) {
      let rest = sameLineMatch[1].trim();
      // Cut off any right-column label appended on the same line
      const rightIdx = rest.search(RIGHT_COLUMN_ANCHOR_REGEX);
      if (rightIdx > 0) rest = rest.slice(0, rightIdx).trim();
      if (looksLikeValidName(rest)) {
        return formatExtractedName(rest);
      }
    }

    // Determine right boundary of the Customer Address column so we NEVER leak into
    // courier / COD / Prepaid / Return Address / QR code on the right side!
    let colRightLimit = anchorX < pageWidth * 0.45 ? pageWidth * 0.54 : pageWidth;

    const rightAnchors = items.filter(
      (it) =>
        it.x > anchorX + pageWidth * 0.22 &&
        it.y >= anchorLine.y - 30 &&
        it.y <= anchorLine.bottom + 140 &&
        RIGHT_COLUMN_ANCHOR_REGEX.test(it.str)
    );
    if (rightAnchors.length > 0) {
      const nearestRight = Math.min(...rightAnchors.map((r) => r.x));
      if (nearestRight > anchorX + 60) {
        colRightLimit = Math.min(colRightLimit, nearestRight - 6);
      }
    }

    const colLeftLimit = Math.max(0, anchorX - 18);

    // Filter items strictly inside the Customer Address column below the anchor header
    const columnItems = items.filter(
      (it) =>
        it.y >= anchorLine.bottom - 2 &&
        it.y <= anchorLine.bottom + Math.max(95, pageHeight * 0.14) &&
        it.x >= colLeftLimit &&
        it.x < colRightLimit
    );

    const colLines = groupIntoLines(columnItems).filter((l) => l.text.trim().length > 0);

    for (let i = 0; i < colLines.length; i++) {
      const line = colLines[i];
      // Stop if we hit a section terminator below the address header
      if (/^(product\s+details|tax\s+invoice|bill\s+to|ship\s+to|if\s+undelivered|sold\s+by)/i.test(line.text)) {
        break;
      }

      if (looksLikeValidName(line.text)) {
        let fullName = cleanCandidateName(line.text);

        // Check whether the next line is a wrapped continuation of a long name
        // (e.g., "Mohsin Miya Yasin Miya Shaikh" wrapped onto 2 lines in a narrow box).
        const nextLine = colLines[i + 1];
        if (nextLine) {
          const verticalGap = nextLine.y - line.bottom;
          const sameSize = Math.abs(nextLine.fontSize - line.fontSize) <= 1.2;
          const sameWeight = nextLine.isBold === line.isBold;
          const tightSpacing = verticalGap <= Math.max(12, line.fontSize * 1.15);

          // If line 1 is bold and line 2 is regular -> line 2 is the street address, STOP.
          // If both share the same weight & size and line 2 is purely alphabetic with no address keywords -> JOIN.
          if (
            tightSpacing &&
            sameSize &&
            sameWeight &&
            looksLikeNameContinuation(nextLine.text)
          ) {
            const combined = `${fullName} ${cleanCandidateName(nextLine.text)}`;
            if (combined.split(/\s+/).length <= 7 && combined.length <= 75) {
              fullName = combined;
            }
          }
        }

        return formatExtractedName(fullName);
      }

      // If the very first substantive line after "Customer Address" already looks like
      // an address line with numbers/commas, keep scanning max 1 extra line in case of blank/badge.
      if (i >= 2) break;
    }
  }

  // Fallback anchor ONLY in the top 45% of the page ("Deliver To" / "Delivery Address")
  // Never search "BILL TO / SHIP TO" in the invoice section.
  const secondaryAnchor = allLines.find(
    (line) =>
      line.y < pageHeight * 0.45 &&
      /\b(deliver\s+to|delivery\s+address|recipient\s+name)\b/i.test(line.text)
  );

  if (secondaryAnchor) {
    const colLeftLimit = Math.max(0, secondaryAnchor.x - 16);
    const colRightLimit = secondaryAnchor.x < pageWidth * 0.45 ? pageWidth * 0.54 : pageWidth;
    const columnItems = items.filter(
      (it) =>
        it.y >= secondaryAnchor.bottom - 2 &&
        it.y <= secondaryAnchor.bottom + 70 &&
        it.x >= colLeftLimit &&
        it.x < colRightLimit
    );
    const colLines = groupIntoLines(columnItems);
    for (let i = 0; i < Math.min(2, colLines.length); i++) {
      if (looksLikeValidName(colLines[i].text)) {
        return formatExtractedName(colLines[i].text);
      }
    }
  }

  return null;
}

/**
 * Extracts customer name from raw OCR text lines (used ONLY for scanned/image PDFs
 * where PDF.js yields no extractable text).
 */
export function extractCustomerNameFromOcrText(rawText: string): string | null {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 0);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/customer\s*addr/i.test(line) || /deliver\s*to/i.test(line)) {
      // Check inline after anchor
      const inline = line.match(/(?:customer\s*address|deliver\s*to)\s*[:\-–—]?\s*(.+)$/i);
      if (inline) {
        let rest = inline[1].trim();
        const rightIdx = rest.search(RIGHT_COLUMN_ANCHOR_REGEX);
        if (rightIdx > 0) rest = rest.slice(0, rightIdx).trim();
        if (looksLikeValidName(rest)) {
          return formatExtractedName(rest);
        }
      }

      // Check next 1–2 lines below anchor
      for (let j = i + 1; j < Math.min(lines.length, i + 3); j++) {
        let candidate = lines[j];
        // Strip right-column text if OCR merged two columns on one line
        const rightIdx = candidate.search(RIGHT_COLUMN_ANCHOR_REGEX);
        if (rightIdx > 0) candidate = candidate.slice(0, rightIdx).trim();

        if (looksLikeValidName(candidate)) {
          let fullName = cleanCandidateName(candidate);
          // Check continuation line
          const next = lines[j + 1];
          if (next && looksLikeNameContinuation(next)) {
            const combined = `${fullName} ${cleanCandidateName(next)}`;
            if (combined.split(/\s+/).length <= 7 && combined.length <= 75) {
              fullName = combined;
            }
          }
          return formatExtractedName(fullName);
        }
      }
    }
  }

  return null;
}
