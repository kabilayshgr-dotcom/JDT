import type { PaletteQuestionPublic, Subject } from './jdtTypes';

/**
 * Repairs unescaped LaTeX backslashes inside JSON string literals when a model emits
 * invalid escape sequences (e.g. \alpha, \sqrt, \vec, \bar, \tan -> \\alpha, etc.).
 */
function repairJsonBackslashes(raw: string): string {
  // Replace any backslash that is NOT followed by a valid JSON escape char (", \, /, b, f, n, r, t, uXXXX)
  return raw.replace(/\\(?!["\\/bfnrt]|u[0-9a-fA-F]{4})/g, '\\\\');
}

/**
 * Extracts all complete top-level JSON objects `{...}` inside a truncated JSON array
 * (for example when Gemini hits MAX_TOKENS mid-way through a 17-question page).
 */
export function extractBalancedJsonObjects(raw: string): Record<string, unknown>[] {
  const results: Record<string, unknown>[] = [];
  const arrStart = raw.indexOf('[');
  if (arrStart === -1) return results;

  let inString = false;
  let escaped = false;
  let depth = 0;
  let objStart = -1;

  for (let i = arrStart + 1; i < raw.length; i++) {
    const ch = raw[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === '{') {
      if (depth === 0) objStart = i;
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0 && objStart !== -1) {
        const slice = raw.slice(objStart, i + 1);
        try {
          const parsed = JSON.parse(slice);
          if (parsed && typeof parsed === 'object') {
            results.push(parsed as Record<string, unknown>);
          }
        } catch {
          try {
            const repaired = repairJsonBackslashes(slice);
            const parsed = JSON.parse(repaired);
            if (parsed && typeof parsed === 'object') {
              results.push(parsed as Record<string, unknown>);
            }
          } catch {
            // skip malformed object
          }
        }
        objStart = -1;
      }
    }
  }

  return results;
}

/**
 * Safely parses JSON from Gemini outputs, handling markdown code fences,
 * surrounding prose, unescaped LaTeX backslashes, and truncated questions/solutions arrays.
 */
export function parseGeminiJsonSafe<T>(text: string | undefined, fallback: T): T {
  if (!text || typeof text !== 'string') return fallback;

  const stripped = text
    .replace(/```json\s*([\s\S]*?)\s*```/gi, '$1')
    .replace(/```\s*([\s\S]*?)\s*```/g, '$1')
    .trim();

  const candidates: string[] = [stripped];

  // Also extract outermost JSON object or array if commentary wrapped it
  const firstObj = stripped.indexOf('{');
  const lastObj = stripped.lastIndexOf('}');
  if (firstObj !== -1 && lastObj > firstObj) {
    candidates.push(stripped.slice(firstObj, lastObj + 1));
  }
  const firstArr = stripped.indexOf('[');
  const lastArr = stripped.lastIndexOf(']');
  if (firstArr !== -1 && lastArr > firstArr && (firstObj === -1 || firstArr < firstObj)) {
    candidates.push(stripped.slice(firstArr, lastArr + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed !== null && typeof parsed === 'object') {
        return parsed as T;
      }
    } catch {
      try {
        const repaired = repairJsonBackslashes(candidate);
        const parsed = JSON.parse(repaired);
        if (parsed !== null && typeof parsed === 'object') {
          return parsed as T;
        }
      } catch {
        // try next candidate
      }
    }
  }

  // Last-resort recovery for truncated `{ "questions": [ {...}, {...}, { truncated...`
  if (
    fallback &&
    typeof fallback === 'object' &&
    ('questions' in (fallback as Record<string, unknown>) ||
      'solutions' in (fallback as Record<string, unknown>))
  ) {
    const salvaged = extractBalancedJsonObjects(stripped);
    if (salvaged.length > 0) {
      if ('questions' in (fallback as Record<string, unknown>)) {
        return { ...(fallback as Record<string, unknown>), questions: salvaged } as T;
      }
      if ('solutions' in (fallback as Record<string, unknown>)) {
        return { ...(fallback as Record<string, unknown>), solutions: salvaged } as T;
      }
    }
  }

  return fallback;
}

function normalizeStatementFingerprint(statement: string): string {
  return String(statement || '')
    .toLowerCase()
    .replace(/×/g, 'x')
    .replace(/[−–—]/g, '-')
    .replace(/÷/g, '/')
    .replace(/∑/g, 'sum')
    .replace(/∫/g, 'int')
    .replace(/\\alpha|α/g, 'alpha')
    .replace(/\\beta|β/g, 'beta')
    .replace(/\\gamma|γ/g, 'gamma')
    .replace(/\\lambda|λ/g, 'lambda')
    .replace(/\\theta|θ/g, 'theta')
    .replace(/\\pi|π/g, 'pi')
    .replace(/[^a-z0-9]/g, '');
}

function richnessScore(q: { options?: unknown[]; chapter?: string }): number {
  const optsCount = Array.isArray(q.options) ? q.options.length : 0;
  const hasRealChapter = q.chapter && q.chapter !== 'General' ? 1 : 0;
  return optsCount * 10 + hasRealChapter;
}

function fnv1aHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (c + i) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(36)}-${(h2 >>> 0).toString(36)}`;
}

/**
 * Deterministic fingerprint for a question (subject + type + statement + options + match columns)
 * used for speculative pre-solving reuse and instant sub-millisecond Answer Key cache hits.
 */
export function computeQuestionFingerprint(q: {
  subject: string;
  type: string;
  statement: string;
  options?: Array<{ id?: string; text?: string }>;
  matchRows?: Array<{ leftLabel?: string; leftText?: string }>;
  matchRightColumn?: Array<{ id?: string; text?: string }>;
  diagram?: { description?: string };
}): string {
  const opts = Array.isArray(q.options)
    ? q.options.map((o) => `${o.id || ''}:${String(o.text || '').trim()}`).join('|')
    : '';
  const match = Array.isArray(q.matchRows)
    ? q.matchRows.map((r) => `${r.leftLabel}:${r.leftText}`).join('|') +
      '::' +
      (Array.isArray(q.matchRightColumn)
        ? q.matchRightColumn.map((c) => `${c.id}:${c.text}`).join('|')
        : '')
    : '';
  const canonical = [
    String(q.subject || '').toLowerCase(),
    String(q.type || '').toUpperCase(),
    String(q.statement || '').replace(/\s+/g, ' ').trim(),
    opts,
    match,
    q.diagram?.description ? String(q.diagram.description).trim() : '',
  ].join('||');
  return `qk-${fnv1aHash(canonical)}`;
}

/**
 * Deterministic fingerprint for an uploaded page (image header/tail + PDF text + allowed subjects)
 * for instant extraction cache hits when the same paper/page is re-processed.
 */
export function computePageFingerprint(params: {
  imageBase64: string;
  pdfText?: string;
  allowedSubjects: string[];
  mode?: string;
}): string {
  const b64 = params.imageBase64.replace(/^data:[^;]+;base64,/, '');
  const imgSig = `${b64.length}:${b64.slice(0, 128)}:${b64.slice(Math.floor(b64.length / 2), Math.floor(b64.length / 2) + 128)}:${b64.slice(-128)}`;
  const textSig = String(params.pdfText || '').replace(/\s+/g, ' ').trim();
  const subjectsSig = [...params.allowedSubjects].sort().join(',');
  return `pg-${fnv1aHash(`${params.mode || 'turbo'}||${subjectsSig}||${textSig}||${imgSig}`)}`;
}

/**
 * Deduplicates extracted questions while preserving distinct subjects that restart
 * numbering on the same page (e.g., Chemistry 1..10 followed by Maths 1..7 on Page 2).
 * Also collapses bogus repeated-stem duplicates even if one has a mismatched questionNumber.
 */
export function deduplicateExtractedQuestions<
  T extends {
    subject: Subject;
    questionNumber: number;
    statement: string;
    options?: unknown[];
    chapter?: string;
  },
>(items: T[], expectedNumbers?: Set<number>): T[] {
  const out: T[] = [];
  const subjNumStmtIndex = new Map<string, number>();
  const subjStmtIndex = new Map<string, number>();
  const numStmtIndex = new Map<string, number>();

  const candidateScore = (q: T): number => {
    const numBonus = expectedNumbers && expectedNumbers.has(q.questionNumber) ? 50 : 0;
    return richnessScore(q) + numBonus;
  };

  for (const q of items) {
    const fp = normalizeStatementFingerprint(q.statement).slice(0, 48);
    if (!fp) continue;

    const exactKey = `${q.subject}:${q.questionNumber}:${fp}`;
    const subjFpKey = `${q.subject}:${fp}`;
    const numFpKey = `${q.questionNumber}:${fp}`;

    const existingIdx = subjNumStmtIndex.has(exactKey)
      ? subjNumStmtIndex.get(exactKey)!
      : fp.length >= 28 && subjStmtIndex.has(subjFpKey)
        ? subjStmtIndex.get(subjFpKey)!
        : fp.length >= 20 && numStmtIndex.has(numFpKey)
          ? numStmtIndex.get(numFpKey)!
          : -1;

    if (existingIdx !== -1) {
      if (candidateScore(q) > candidateScore(out[existingIdx])) {
        out[existingIdx] = q;
      }
      continue;
    }

    const idx = out.length;
    out.push(q);
    subjNumStmtIndex.set(exactKey, idx);
    if (fp.length >= 28) subjStmtIndex.set(subjFpKey, idx);
    if (fp.length >= 20) numStmtIndex.set(numFpKey, idx);
  }
  return out;
}

/**
 * Guards against inflated model-reported detectedQuestionsCount when detected question numbers
 * clearly show a smaller count (e.g. Q18..Q25 = 8 questions while model reports 17).
 */
export function computeSafeInitialDetectedCount(params: {
  parsedCount: number;
  detectedNumsCount: number;
  extractedCount: number;
  missingCount: number;
}): number {
  const { parsedCount, detectedNumsCount, extractedCount, missingCount } = params;
  const baseline = Math.max(detectedNumsCount, extractedCount + missingCount);
  if (detectedNumsCount > 0 && parsedCount > detectedNumsCount + 2) {
    return baseline;
  }
  return Math.max(parsedCount || 0, baseline);
}

/**
 * Merges cross-page question continuations (e.g., Q17 stem at the bottom of Page 3
 * with no options, followed by diagram + "For the above figure..." + 4 options at top of Page 4).
 */
export function mergeCrossPageContinuations(
  questions: PaletteQuestionPublic[]
): PaletteQuestionPublic[] {
  const merged: PaletteQuestionPublic[] = [];

  for (const q of questions) {
    const prev = merged[merged.length - 1];
    const stmtLower = (q.statement || '').trim().toLowerCase();
    const looksLikeContinuation =
      Boolean(prev) &&
      q.pageNumber > prev.pageNumber &&
      prev.subject === q.subject &&
      (q.questionNumber === prev.questionNumber ||
        /^for the (above|given) figure|^find |^then the value/i.test(stmtLower)) &&
      (!Array.isArray(prev.options) || prev.options.length === 0) &&
      Array.isArray(q.options) &&
      q.options.length > 0;

    if (looksLikeContinuation && prev) {
      merged[merged.length - 1] = {
        ...prev,
        type: q.type,
        statement: `${prev.statement}\n\n${q.statement}`.trim(),
        options: q.options,
        diagram: q.diagram || prev.diagram,
        matchRows: q.matchRows || prev.matchRows,
        matchRightColumn: q.matchRightColumn || prev.matchRightColumn,
      };
      continue;
    }

    merged.push({
      ...q,
      options: Array.isArray(q.options) ? q.options : [],
    });
  }

  return merged;
}

/**
 * Deterministically detects missing question numbers by comparing the detected
 * question-number multiset from Audit against extracted questions (supporting pages
 * where multiple subjects restart numbering from 1, e.g. Chemistry 1..10 & Maths 1..7).
 */
export function computeMissingQuestionNumbers(
  detectedNumbers: number[],
  extractedQuestions: Array<{ questionNumber: number; subject?: string }>,
  auditReportedMissing: number[] = []
): number[] {
  const cleanDetected = detectedNumbers.map(Number).filter((n) => Number.isFinite(n) && n > 0);
  const subjects = new Set(extractedQuestions.map((q) => q.subject).filter(Boolean));

  // If multiple subjects exist on this page (numbering restarted) and the auditor accidentally
  // emitted sequential 1..17 without restarts, check for intra-subject gaps instead of fake 11..17.
  const hasNoRestartsInDetected = new Set(cleanDetected).size === cleanDetected.length;
  const maxExtractedNum = extractedQuestions.reduce((m, q) => Math.max(m, q.questionNumber), 0);
  const maxDetectedNum = cleanDetected.reduce((m, n) => Math.max(m, n), 0);
  const looksLikeSyntheticRenumbering =
    subjects.size >= 2 &&
    cleanDetected.length >= 12 &&
    hasNoRestartsInDetected &&
    maxExtractedNum > 0 &&
    maxDetectedNum > maxExtractedNum + 2;

  if (looksLikeSyntheticRenumbering) {
    const missingFromGaps = new Set<number>();
    const bySubject = new Map<string, number[]>();
    for (const q of extractedQuestions) {
      const s = String(q.subject || 'General');
      const arr = bySubject.get(s) || [];
      arr.push(q.questionNumber);
      bySubject.set(s, arr);
    }
    const orderedSubjects = Array.from(bySubject.entries());
    for (let si = 0; si < orderedSubjects.length; si++) {
      const [, nums] = orderedSubjects[si];
      const sorted = Array.from(new Set(nums)).sort((a, b) => a - b);
      const minN = sorted[0] ?? 1;
      const maxN = sorted[sorted.length - 1] ?? 1;
      for (let n = minN; n <= maxN; n++) {
        if (!sorted.includes(n)) missingFromGaps.add(n);
      }
      // If a section stops at 9 right before another section starts at 1, Q10 may be missing
      if (si === 0 && orderedSubjects.length > 1 && maxN === 9 && extractedQuestions.length < cleanDetected.length) {
        missingFromGaps.add(10);
      }
    }
    return Array.from(missingFromGaps).sort((a, b) => a - b);
  }

  const detectedFreq = new Map<number, number>();
  for (const n of cleanDetected) {
    detectedFreq.set(n, (detectedFreq.get(n) || 0) + 1);
  }

  const extractedFreq = new Map<number, number>();
  for (const q of extractedQuestions) {
    const n = Number(q.questionNumber);
    if (Number.isFinite(n) && n > 0) {
      extractedFreq.set(n, (extractedFreq.get(n) || 0) + 1);
    }
  }

  const missingSet = new Set<number>();
  for (const [n, dCount] of detectedFreq.entries()) {
    const eCount = extractedFreq.get(n) || 0;
    if (eCount < dCount) {
      missingSet.add(n);
    }
  }

  // Only trust auditReportedMissing items that are actually absent from extractedFreq
  // (or appear fewer times than expected)
  for (const rawM of auditReportedMissing) {
    const m = Number(rawM);
    if (!Number.isFinite(m) || m <= 0) continue;
    const dCount = detectedFreq.get(m) || 1;
    const eCount = extractedFreq.get(m) || 0;
    if (eCount < dCount) {
      missingSet.add(m);
    }
  }

  return Array.from(missingSet).sort((a, b) => a - b);
}

/**
 * Deterministically finds any skipped question numbers inside each contiguous subject section
 * on a page (e.g. Physics [1, 2, 4, 5] -> [3]), without false positives at page boundaries
 * or when a new subject restarts numbering from 1.
 */
export function findIntraSubjectSequenceGaps(
  extractedQuestions: Array<{ questionNumber: number; subject?: string; isContinuation?: boolean }>
): number[] {
  if (extractedQuestions.length < 2) return [];

  const groups: Array<{ subject: string; nums: number[] }> = [];
  for (const q of extractedQuestions) {
    if (q.isContinuation) continue;
    const subj = String(q.subject || 'General');
    const num = Number(q.questionNumber);
    if (!Number.isFinite(num) || num <= 0) continue;

    const last = groups[groups.length - 1];
    if (last && last.subject === subj) {
      last.nums.push(num);
    } else {
      groups.push({ subject: subj, nums: [num] });
    }
  }

  const gaps = new Set<number>();
  for (const g of groups) {
    if (g.nums.length < 2) continue;
    let unique = Array.from(new Set(g.nums)).sort((a, b) => a - b);
    // If first item is a low orphan continuation label (e.g. 1 or 2) jumping >= 10 to Q18..25, ignore leading orphan
    if (unique.length >= 3 && unique[0] <= 5 && unique[1] - unique[0] >= 10) {
      unique = unique.slice(1);
    }
    const minN = unique[0];
    const maxN = unique[unique.length - 1];
    // Guard against bogus outlier numbers blowing up a range
    if (maxN - minN > 35) continue;
    for (let n = minN; n <= maxN; n++) {
      if (!unique.includes(n)) gaps.add(n);
    }
  }

  return Array.from(gaps).sort((a, b) => a - b);
}

/**
 * Converts Gemini API / SDK errors into clean HTTP status + plain-language UI messages.
 */
export function formatGeminiApiError(err: unknown): {
  status: number;
  message: string;
  isDailyQuota: boolean;
  isPerMinuteQuota: boolean;
  retryDelaySeconds: number;
} {
  const raw = err instanceof Error ? err.message : String(err || 'AI engine request failed.');
  let parsedCode: number | undefined;
  let parsedStatus = '';
  let parsedMsg = raw;
  let retryDelaySeconds = 0;

  try {
    const parsed = JSON.parse(raw);
    const e = parsed?.error || parsed;
    if (typeof e?.code === 'number') parsedCode = e.code;
    if (typeof e?.status === 'string') parsedStatus = e.status;
    if (typeof e?.message === 'string') parsedMsg = e.message;
    if (Array.isArray(e?.details)) {
      for (const d of e.details) {
        if (typeof d?.retryDelay === 'string') {
          const m = d.retryDelay.match(/(\d+)/);
          if (m) retryDelaySeconds = Number(m[1]) || 0;
        }
      }
    }
  } catch {
    // raw wasn't pure JSON
  }

  const lower = `${parsedStatus} ${parsedMsg}`.toLowerCase();
  const isQuota =
    parsedCode === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota exceeded') ||
    lower.includes('rate limit');

  const isDailyQuota =
    isQuota && (lower.includes('per day') || lower.includes('perday'));
  const isPerMinuteQuota =
    isQuota && !isDailyQuota && (lower.includes('per minute') || lower.includes('perminute'));

  if (isQuota) {
    return {
      status: 429,
      isDailyQuota,
      isPerMinuteQuota,
      retryDelaySeconds,
      message: isPerMinuteQuota
        ? `Gemini API per-minute rate limit reached. Waiting briefly or retrying will resume automatically.`
        : 'Gemini API quota limit reached (429 RESOURCE_EXHAUSTED). Wait briefly and retry, or select a billing-enabled API key in Settings > Secrets to unlock higher quotas.',
    };
  }

  if (
    parsedCode === 403 ||
    parsedCode === 400 ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied')
  ) {
    return {
      status: 403,
      isDailyQuota: false,
      isPerMinuteQuota: false,
      retryDelaySeconds: 0,
      message:
        'Gemini API key authentication failed. Please verify your API key configuration in the Settings > Secrets panel.',
    };
  }

  return {
    status: 502,
    isDailyQuota: false,
    isPerMinuteQuota: false,
    retryDelaySeconds: 0,
    message: parsedMsg.length > 280 ? `${parsedMsg.slice(0, 277)}...` : parsedMsg,
  };
}
