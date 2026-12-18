import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMissingQuestionNumbers,
  computePageFingerprint,
  computeQuestionFingerprint,
  computeSafeInitialDetectedCount,
  deduplicateExtractedQuestions,
  findIntraSubjectSequenceGaps,
  formatGeminiApiError,
  mergeCrossPageContinuations,
  parseGeminiJsonSafe,
} from './extractionHelpers';
import type { PaletteQuestionPublic } from './jdtTypes';

test('parseGeminiJsonSafe parses fenced JSON and repairs unescaped LaTeX backslashes', () => {
  const brokenLatexJson = '```json\n{"questions":[{"statement":"Find $\\vec{a} + \\sqrt{3}$ value"}]}\n```';
  const brokenSingleSlash = '{"questions":[{"statement":"Find $\\alpha$ and $\\sqrt{3}$"}]}'.replace('\\\\alpha', '\\alpha').replace('\\\\sqrt', '\\sqrt');

  const parsed1 = parseGeminiJsonSafe<{ questions: Array<{ statement: string }> }>(brokenLatexJson, {
    questions: [],
  });
  assert.equal(parsed1.questions.length, 1);

  const parsed2 = parseGeminiJsonSafe<{ questions: Array<{ statement: string }> }>(brokenSingleSlash, {
    questions: [],
  });
  assert.equal(parsed2.questions.length, 1);
  assert.ok(parsed2.questions[0].statement.includes('sqrt'));

  const truncated = '{"questions":[{"questionNumber":1,"statement":"First Q"},{"questionNumber":2,"statement":"Second Q"},{"questionNumber":3,"statement":"Cut off mid';
  const parsedTrunc = parseGeminiJsonSafe<{ questions: Array<{ questionNumber: number; statement: string }> }>(
    truncated,
    { questions: [] }
  );
  assert.equal(parsedTrunc.questions.length, 2);
  assert.equal(parsedTrunc.questions[1].questionNumber, 2);
});

test('deduplicateExtractedQuestions keeps same question numbers from different subjects on same page', () => {
  const items = [
    { subject: 'Chemistry' as const, questionNumber: 1, statement: 'Mass of BaCO3 produced', options: [] },
    { subject: 'Chemistry' as const, questionNumber: 2, statement: 'Dipole moment of HBr', options: [] },
    { subject: 'Mathematics' as const, questionNumber: 1, statement: 'tan^-1(4/7) series', options: [] },
    { subject: 'Mathematics' as const, questionNumber: 1, statement: 'tan^-1(4/7) series', options: [] },
  ];
  const deduped = deduplicateExtractedQuestions(items);
  assert.equal(deduped.length, 3);
  assert.equal(deduped[0].subject, 'Chemistry');
  assert.equal(deduped[2].subject, 'Mathematics');

  const repeatedStem = [
    {
      subject: 'Physics' as const,
      questionNumber: 2,
      chapter: 'General',
      statement: 'The de Broglie wavelengths of a proton and an $\\alpha$-particle are $\\lambda$ and $2\\lambda$',
      options: [],
    },
    {
      subject: 'Physics' as const,
      questionNumber: 1,
      chapter: 'Dual Nature',
      statement: 'The de Broglie wavelengths of a proton and an alpha-particle are lambda and 2 lambda',
      options: [{ id: 'A', text: '1:8' }],
    },
  ];
  const dedupedStem = deduplicateExtractedQuestions(repeatedStem);
  assert.equal(dedupedStem.length, 1);
  assert.equal(dedupedStem[0].questionNumber, 1);
  assert.equal(dedupedStem[0].options?.length, 1);
});

test('mergeCrossPageContinuations combines split question across pages', () => {
  const q17Page3: PaletteQuestionPublic = {
    id: 'q17-p3',
    testId: 't1',
    questionNumber: 17,
    pageNumber: 3,
    subject: 'Mathematics',
    chapter: 'Complex Numbers',
    topic: 'Hexagon Vertices',
    type: 'NUMERICAL',
    difficulty: 'JEE Main',
    statement: 'Complex numbers can be represented as a position vector, vertex A is sqrt(3)+i',
    options: [],
    positiveMarks: 4,
    negativeMarks: 1,
    partialMarking: false,
  };
  const q17Page4Cont: PaletteQuestionPublic = {
    id: 'q17-p4',
    testId: 't1',
    questionNumber: 17,
    pageNumber: 4,
    subject: 'Mathematics',
    chapter: 'Complex Numbers',
    topic: 'Hexagon Vertices',
    type: 'SINGLE_MCQ',
    difficulty: 'JEE Main',
    statement: 'For the above figure find OB.',
    options: [
      { id: 'A', text: '2e^(i pi/2)' },
      { id: 'B', text: '2e^(i pi/6)' },
    ],
    diagram: { pageNumber: 4, description: 'Regular hexagon ABCDEF' },
    positiveMarks: 4,
    negativeMarks: 1,
    partialMarking: false,
  };

  const merged = mergeCrossPageContinuations([q17Page3, q17Page4Cont]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].options.length, 2);
  assert.equal(merged[0].diagram?.description, 'Regular hexagon ABCDEF');
  assert.ok(merged[0].statement.includes('For the above figure find OB'));
});

test('formatGeminiApiError detects 429 daily vs per-minute quota cleanly without raw JSON dump', () => {
  const err = new Error(
    JSON.stringify({
      error: {
        code: 429,
        status: 'RESOURCE_EXHAUSTED',
        message: 'Generate content requests per day limit exceeded on Free Tier.',
      },
    })
  );
  const formatted = formatGeminiApiError(err);
  assert.equal(formatted.status, 429);
  assert.equal(formatted.isDailyQuota, true);
  assert.equal(formatted.isPerMinuteQuota, false);
  assert.ok(formatted.message.includes('Settings > Secrets'));

  const rpmErr = new Error(
    JSON.stringify({
      error: {
        code: 429,
        status: 'RESOURCE_EXHAUSTED',
        message: 'Generate content requests per minute limit exceeded on Free Tier.',
        details: [{ retryDelay: '12s' }],
      },
    })
  );
  const rpmFormatted = formatGeminiApiError(rpmErr);
  assert.equal(rpmFormatted.isPerMinuteQuota, true);
  assert.equal(rpmFormatted.isDailyQuota, false);
  assert.equal(rpmFormatted.retryDelaySeconds, 12);
});

test('computeMissingQuestionNumbers finds missing Q13 even when auditor omits it and ignores synthetic 11..17 on multi-subject pages', () => {
  // Single-subject page missing Q13 even though auditReportedMissing was []
  const page3Missing = computeMissingQuestionNumbers(
    [8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
    [8, 9, 10, 11, 12, 14, 15, 16, 17].map((n) => ({ questionNumber: n, subject: 'Mathematics' })),
    []
  );
  assert.deepEqual(page3Missing, [13]);

  // Multi-subject page where auditor accidentally numbered 1..17 while extracted is C1..C9 + M1..M7
  const page2Missing = computeMissingQuestionNumbers(
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
    [
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ questionNumber: n, subject: 'Chemistry' })),
      ...[1, 2, 3, 4, 5, 6, 7].map((n) => ({ questionNumber: n, subject: 'Mathematics' })),
    ],
    [10, 11, 12, 13, 14, 15, 16, 17]
  );
  assert.deepEqual(page2Missing, [10]);
});

test('findIntraSubjectSequenceGaps detects skipped question numbers without false positives across subject restarts', () => {
  const multiSubjectClean = [
    { subject: 'Chemistry', questionNumber: 8 },
    { subject: 'Chemistry', questionNumber: 9 },
    { subject: 'Chemistry', questionNumber: 10 },
    { subject: 'Mathematics', questionNumber: 1 },
    { subject: 'Mathematics', questionNumber: 2 },
    { subject: 'Mathematics', questionNumber: 3 },
  ];
  assert.deepEqual(findIntraSubjectSequenceGaps(multiSubjectClean), []);

  const withGap = [
    { subject: 'Physics', questionNumber: 1 },
    { subject: 'Physics', questionNumber: 2 },
    { subject: 'Physics', questionNumber: 4 },
    { subject: 'Physics', questionNumber: 5 },
  ];
  assert.deepEqual(findIntraSubjectSequenceGaps(withGap), [3]);

  const page4WithContinuation = [
    { subject: 'Mathematics', questionNumber: 2 },
    { subject: 'Mathematics', questionNumber: 18 },
    { subject: 'Mathematics', questionNumber: 19 },
    { subject: 'Mathematics', questionNumber: 20 },
    { subject: 'Mathematics', questionNumber: 21 },
  ];
  assert.deepEqual(findIntraSubjectSequenceGaps(page4WithContinuation), []);
});

test('computeQuestionFingerprint and computePageFingerprint produce deterministic cache keys', () => {
  const qBase = {
    subject: 'Physics',
    type: 'SINGLE_MCQ',
    statement: 'Find acceleration   when F = 10 N, m = 2 kg.',
    options: [
      { id: 'A', text: '5 m/s^2' },
      { id: 'B', text: '10 m/s^2' },
    ],
  };
  const qWhitespaceVariant = {
    ...qBase,
    statement: 'Find acceleration when F = 10 N, m = 2 kg.',
  };
  const qEditedOption = {
    ...qBase,
    options: [
      { id: 'A', text: '2 m/s^2' },
      { id: 'B', text: '10 m/s^2' },
    ],
  };

  assert.equal(computeQuestionFingerprint(qBase), computeQuestionFingerprint(qWhitespaceVariant));
  assert.notEqual(computeQuestionFingerprint(qBase), computeQuestionFingerprint(qEditedOption));

  const p1 = computePageFingerprint({
    imageBase64: 'data:image/jpeg;base64,' + 'A'.repeat(400),
    pdfText: '1. Find velocity',
    allowedSubjects: ['Physics', 'Chemistry'],
    mode: 'turbo',
  });
  const p2 = computePageFingerprint({
    imageBase64: 'A'.repeat(400),
    pdfText: '1.  Find   velocity ',
    allowedSubjects: ['Chemistry', 'Physics'],
    mode: 'turbo',
  });
  assert.equal(p1, p2);
});

test('deduplicateExtractedQuestions prefers expected printed numbers across symbol variants and guards inflated counts', () => {
  const mixed = [
    {
      subject: 'Mathematics' as const,
      questionNumber: 3,
      statement: 'Three 1 x 1 squares of a chess board having 8 x 8 squares',
      options: [{ id: 'A', text: '1' }],
    },
    {
      subject: 'Mathematics' as const,
      questionNumber: 19,
      statement: 'Three ‘1 × 1’ squares of a chess board having 8 × 8 squares',
      options: [{ id: 'A', text: '1' }],
    },
  ];
  const deduped = deduplicateExtractedQuestions(mixed, new Set([18, 19, 20]));
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].questionNumber, 19);

  assert.equal(
    computeSafeInitialDetectedCount({
      parsedCount: 17,
      detectedNumsCount: 8,
      extractedCount: 8,
      missingCount: 0,
    }),
    8
  );
  assert.equal(
    computeSafeInitialDetectedCount({
      parsedCount: 10,
      detectedNumsCount: 9,
      extractedCount: 9,
      missingCount: 1,
    }),
    10
  );
});


