import { mergeSplitHtmlTables } from './shadowDocEngine';
import type {
  DocumentMargins,
  DocumentOrientation,
  DocumentPageSize,
  MarginPreset,
} from '@/lib/types';

export interface UndoableDocumentLayout {
  title?: string;
  pageSize?: DocumentPageSize;
  orientation?: DocumentOrientation;
  margins?: MarginPreset | DocumentMargins;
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
}

export interface SafeAiUndoResult {
  revertedHtml: string;
  changed: boolean;
  preservedUserEdits: boolean;
  revertedFully: boolean;
}

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

/**
 * Normalize transient pagination/editor noise before structural diffing.
 */
export function normalizeHtmlForUndoComparison(html: string): string {
  const merged = mergeSplitHtmlTables(html || '');
  return merged
    .replace(/\s+data-docium-paginated="[^"]*"/gi, '')
    .replace(/\s+data-split-continuation="[^"]*"/gi, '')
    .replace(/\s+data-split-row-start="[^"]*"/gi, '')
    .replace(/\s+data-continuation="[^"]*"/gi, '')
    .replace(/\s+data-row-start="[^"]*"/gi, '')
    .replace(/>\s+</g, '><')
    .trim();
}

function canonicalBlockKey(blockHtml: string): string {
  return blockHtml
    .replace(/\s+/g, ' ')
    .replace(/>\s+</g, '><')
    .trim();
}

/**
 * Split HTML string into top-level HTML nodes/blocks without requiring DOMParser
 * (works identically in browser runtime and Node.js verification tests).
 */
export function splitTopLevelHtmlBlocks(html: string): string[] {
  const src = (html || '').trim();
  if (!src) return [];

  const blocks: string[] = [];
  let i = 0;
  const len = src.length;

  while (i < len) {
    // Skip pure inter-block whitespace
    while (i < len && /\s/.test(src[i])) i++;
    if (i >= len) break;

    if (src[i] !== '<') {
      // Top-level bare text node
      const nextTag = src.indexOf('<', i);
      const textEnd = nextTag === -1 ? len : nextTag;
      const chunk = src.slice(i, textEnd).trim();
      if (chunk) blocks.push(chunk);
      i = textEnd;
      continue;
    }

    // Comment or DOCTYPE
    if (src.startsWith('<!--', i)) {
      const endComment = src.indexOf('-->', i + 4);
      const end = endComment === -1 ? len : endComment + 3;
      i = end;
      continue;
    }

    const start = i;
    const tagMatch = /^<\s*([a-zA-Z0-9:-]+)/.exec(src.slice(i));
    if (!tagMatch) {
      i++;
      continue;
    }
    const rootTag = tagMatch[1].toLowerCase();

    // Advance past opening tag end, handling quoted attribute values safely
    let pos = i + tagMatch[0].length;
    let inQuote: string | null = null;
    let selfClosing = false;
    while (pos < len) {
      const ch = src[pos];
      if (inQuote) {
        if (ch === inQuote) inQuote = null;
      } else if (ch === '"' || ch === "'") {
        inQuote = ch;
      } else if (ch === '>') {
        if (pos > start && src[pos - 1] === '/') selfClosing = true;
        pos++;
        break;
      }
      pos++;
    }

    if (selfClosing || VOID_TAGS.has(rootTag)) {
      blocks.push(src.slice(start, pos));
      i = pos;
      continue;
    }

    // Walk nested tags to find matching closing tag
    let depth = 1;
    while (pos < len && depth > 0) {
      const nextLt = src.indexOf('<', pos);
      if (nextLt === -1) {
        pos = len;
        break;
      }
      if (src.startsWith('<!--', nextLt)) {
        const endComment = src.indexOf('-->', nextLt + 4);
        pos = endComment === -1 ? len : endComment + 3;
        continue;
      }

      const closeMatch = /^<\/\s*([a-zA-Z0-9:-]+)\s*>/.exec(src.slice(nextLt));
      if (closeMatch) {
        pos = nextLt + closeMatch[0].length;
        if (closeMatch[1].toLowerCase() === rootTag) {
          depth--;
        }
        continue;
      }

      const openMatch = /^<\s*([a-zA-Z0-9:-]+)/.exec(src.slice(nextLt));
      if (openMatch) {
        const tag = openMatch[1].toLowerCase();
        let tPos = nextLt + openMatch[0].length;
        let q: string | null = null;
        let sc = false;
        while (tPos < len) {
          const ch = src[tPos];
          if (q) {
            if (ch === q) q = null;
          } else if (ch === '"' || ch === "'") {
            q = ch;
          } else if (ch === '>') {
            if (src[tPos - 1] === '/') sc = true;
            tPos++;
            break;
          }
          tPos++;
        }
        pos = tPos;
        if (!sc && !VOID_TAGS.has(tag) && tag === rootTag) {
          depth++;
        }
        continue;
      }

      pos = nextLt + 1;
    }

    blocks.push(src.slice(start, pos));
    i = pos;
  }

  return blocks;
}

/**
 * Longest Common Subsequence index pairing: returns Map<indexInA, indexInB>
 */
function alignSequences(a: string[], b: string[]): Array<[number, number]> {
  const n = a.length;
  const m = b.length;
  if (n === 0 || m === 0) return [];

  // Guard huge docs by trimming common prefix and suffix first
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (
    n - 1 - suffix > prefix &&
    m - 1 - suffix > prefix &&
    a[n - 1 - suffix] === b[m - 1 - suffix]
  ) {
    suffix++;
  }

  const pairs: Array<[number, number]> = [];
  for (let idx = 0; idx < prefix; idx++) pairs.push([idx, idx]);

  const aMidStart = prefix;
  const aMidEnd = n - suffix;
  const bMidStart = prefix;
  const bMidEnd = m - suffix;
  const midN = aMidEnd - aMidStart;
  const midM = bMidEnd - bMidStart;

  if (midN > 0 && midM > 0) {
    // Classic DP for moderate block counts (typical docs < 1500 blocks)
    if (midN * midM <= 400_000) {
      const dp = new Uint32Array((midN + 1) * (midM + 1));
      const stride = midM + 1;
      for (let i = midN - 1; i >= 0; i--) {
        for (let j = midM - 1; j >= 0; j--) {
          if (a[aMidStart + i] === b[bMidStart + j]) {
            dp[i * stride + j] = dp[(i + 1) * stride + (j + 1)] + 1;
          } else {
            const down = dp[(i + 1) * stride + j];
            const right = dp[i * stride + (j + 1)];
            dp[i * stride + j] = down >= right ? down : right;
          }
        }
      }
      let i = 0;
      let j = 0;
      while (i < midN && j < midM) {
        if (a[aMidStart + i] === b[bMidStart + j]) {
          pairs.push([aMidStart + i, bMidStart + j]);
          i++;
          j++;
        } else if (dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)]) {
          i++;
        } else {
          j++;
        }
      }
    } else {
      // Fallback greedy forward match for extraordinarily huge documents
      let jCursor = 0;
      for (let i = 0; i < midN; i++) {
        for (let j = jCursor; j < midM; j++) {
          if (a[aMidStart + i] === b[bMidStart + j]) {
            pairs.push([aMidStart + i, bMidStart + j]);
            jCursor = j + 1;
            break;
          }
        }
      }
    }
  }

  for (let idx = 0; idx < suffix; idx++) {
    pairs.push([aMidEnd + idx, bMidEnd + idx]);
  }

  return pairs;
}

function slicesEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Safely revert an AI turn's HTML changes even if the user subsequently edited the document.
 * - Untouched AI blocks/deletions are cleanly reverted back to pre-AI state.
 * - Any manual edits/additions made by the user AFTER the AI response are preserved intact.
 * - Any conflict hunk where the user modified the AI's new content keeps the user's edited version
 *   while still dropping untouched AI-inserted blocks in that hunk.
 */
export function computeSafeAiUndoHtml(
  preHtml: string,
  postHtml: string,
  currentHtml: string
): SafeAiUndoResult {
  const normPre = normalizeHtmlForUndoComparison(preHtml);
  const normPost = normalizeHtmlForUndoComparison(postHtml);
  const normCur = normalizeHtmlForUndoComparison(currentHtml);

  const preBlocksRaw = splitTopLevelHtmlBlocks(normPre);
  const postBlocksRaw = splitTopLevelHtmlBlocks(normPost);
  const curBlocksRaw = splitTopLevelHtmlBlocks(normCur);

  const preKeys = preBlocksRaw.map(canonicalBlockKey);
  const postKeys = postBlocksRaw.map(canonicalBlockKey);
  const curKeys = curBlocksRaw.map(canonicalBlockKey);

  // Fast path: document is already identical to pre-AI snapshot
  if (slicesEqual(curKeys, preKeys)) {
    return {
      revertedHtml: mergeSplitHtmlTables(preHtml) || '<p></p>',
      changed: false,
      preservedUserEdits: false,
      revertedFully: true,
    };
  }

  // Fast path: user did not edit after AI completed — exact lossless revert
  if (slicesEqual(curKeys, postKeys)) {
    return {
      revertedHtml: mergeSplitHtmlTables(preHtml) || '<p></p>',
      changed: true,
      preservedUserEdits: false,
      revertedFully: true,
    };
  }

  // Build 3-way anchor sync points (Base = postKeys, Pre = preKeys, Cur = curKeys)
  const postToPre = new Map<number, number>(alignSequences(postKeys, preKeys));
  const postToCur = new Map<number, number>(alignSequences(postKeys, curKeys));

  const anchors: Array<{ b: number; p: number; c: number }> = [];
  let lastP = -1;
  let lastC = -1;
  for (let b = 0; b < postKeys.length; b++) {
    const p = postToPre.get(b);
    const c = postToCur.get(b);
    if (p !== undefined && c !== undefined && p > lastP && c > lastC) {
      anchors.push({ b, p, c });
      lastP = p;
      lastC = c;
    }
  }
  // Closing sentinel anchor
  anchors.push({
    b: postKeys.length,
    p: preKeys.length,
    c: curKeys.length,
  });

  const outBlocks: string[] = [];
  let prevB = 0;
  let prevP = 0;
  let prevC = 0;
  let preservedUserEdits = false;
  let revertedFully = true;

  for (const anchor of anchors) {
    const preSliceKeys = preKeys.slice(prevP, anchor.p);
    const baseSliceKeys = postKeys.slice(prevB, anchor.b);
    const curSliceKeys = curKeys.slice(prevC, anchor.c);

    const preSliceRaw = preBlocksRaw.slice(prevP, anchor.p);
    const curSliceRaw = curBlocksRaw.slice(prevC, anchor.c);

    const userUntouchedHunk = slicesEqual(baseSliceKeys, curSliceKeys);
    const aiUntouchedHunk = slicesEqual(baseSliceKeys, preSliceKeys);
    const userAlreadyRevertedHunk = slicesEqual(preSliceKeys, curSliceKeys);

    if (userUntouchedHunk) {
      // User never modified this span after AI -> revert completely to Pre
      outBlocks.push(...preSliceRaw);
    } else if (aiUntouchedHunk || userAlreadyRevertedHunk) {
      // AI never touched this span (or user already restored Pre manually) -> preserve User
      outBlocks.push(...curSliceRaw);
      if (aiUntouchedHunk && curSliceRaw.length > 0) {
        preservedUserEdits = true;
      }
    } else {
      // Both AI changed this span AND user subsequently modified it!
      // Sub-align Base (post-AI) vs Cur inside this hunk so untouched AI insertions are
      // still removed cleanly while any user-edited/user-added blocks remain safe.
      preservedUserEdits = true;
      revertedFully = false;

      const subPairs = alignSequences(baseSliceKeys, curSliceKeys);
      const matchedCurIndices = new Set<number>(subPairs.map(([, cj]) => cj));
      const matchedBaseIndices = new Set<number>(subPairs.map(([bi]) => bi));

      for (let cj = 0; cj < curSliceRaw.length; cj++) {
        if (!matchedCurIndices.has(cj)) {
          // User added or modified this block -> preserve user's edit!
          outBlocks.push(curSliceRaw[cj]);
        }
        // Any block in curSliceRaw that matched baseSliceKeys was an untouched AI block in this
        // hunk and was NOT in Pre -> omit it so untouched AI blocks disappear cleanly!
      }

      // If AI had deleted something from Pre here AND user didn't add replacement text but
      // only deleted a subset of AI's blocks, keep empty/user state safely without duplicating.
      void matchedBaseIndices;
      if (curSliceRaw.length === 0 && preSliceRaw.length > 0 && baseSliceKeys.length > 0) {
        // User deleted the AI's block(s) leaving this span empty; leave it empty (respect user's deletion).
      }
    }

    if (anchor.b < postKeys.length) {
      outBlocks.push(curBlocksRaw[anchor.c]);
    }

    prevB = anchor.b + 1;
    prevP = anchor.p + 1;
    prevC = anchor.c + 1;
  }

  const joined = outBlocks.join('') || '<p></p>';
  const normJoined = normalizeHtmlForUndoComparison(joined);
  const changed = canonicalBlockKey(normJoined) !== canonicalBlockKey(normCur);

  return {
    revertedHtml: joined,
    changed,
    preservedUserEdits,
    revertedFully,
  };
}

/**
 * Safely revert layout/page-setup properties modified by AI while keeping any layout
 * fields the user changed manually afterwards.
 */
export function computeSafeLayoutRevert(
  pre: UndoableDocumentLayout | undefined,
  post: UndoableDocumentLayout | undefined,
  current: UndoableDocumentLayout
): Partial<UndoableDocumentLayout> {
  if (!pre || !post) return {};

  const updates: Partial<UndoableDocumentLayout> = {};
  const keys = new Set<keyof UndoableDocumentLayout>([
    ...(Object.keys(pre) as Array<keyof UndoableDocumentLayout>),
    ...(Object.keys(post) as Array<keyof UndoableDocumentLayout>),
  ]);

  for (const key of keys) {
    const preVal = pre[key];
    const postVal = post[key];
    const curVal = current[key];

    const aiChanged = JSON.stringify(preVal) !== JSON.stringify(postVal);
    if (!aiChanged) continue;

    const userKeptAiValue = JSON.stringify(curVal) === JSON.stringify(postVal);
    if (userKeptAiValue) {
      (updates as Record<string, unknown>)[key] = preVal;
    }
  }

  return updates;
}
