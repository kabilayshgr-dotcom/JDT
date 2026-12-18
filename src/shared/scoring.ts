import type {
  AnswerKeyRecord,
  ChapterBreakdown,
  PaletteQuestionPublic,
  QuestionEvaluation,
  ResultStatus,
  StudentResponseItem,
  Subject,
  SubjectBreakdown,
} from './jdtTypes.ts';

export interface ScoreQuestionResult {
  resultStatus: ResultStatus;
  marksObtained: number;
}

function cleanNumericString(raw: string): string {
  return raw
    .trim()
    .replace(/[−–—]/g, '-')
    .replace(/,/g, '')
    .replace(/\s+/g, '');
}

function normalizeSingleOption(raw: string): string {
  const s = raw.trim().toUpperCase();
  const match = s.match(/^(?:OPTION|OPT|ANS|ANSWER)?[\s:(\[]*([A-D])[)\].:\s]*$/);
  return match ? match[1] : s;
}

/**
 * Normalizes MCQ / multi-select / matrix answers into sorted uppercase comma-separated tokens.
 */
export function normalizeTokenAnswer(raw: string): string[] {
  if (!raw || !raw.trim()) return [];
  return Array.from(
    new Set(
      raw
        .split(/[,;\s]+/)
        .map((s) => normalizeSingleOption(s))
        .filter(Boolean)
    )
  ).sort();
}

/**
 * Evaluates a single student answer against a verified answer key using JEE marking rules.
 */
export function scoreQuestionResponse(
  question: Pick<PaletteQuestionPublic, 'type' | 'positiveMarks' | 'negativeMarks' | 'partialMarking'>,
  answerKey: Pick<AnswerKeyRecord, 'correctAnswer' | 'numericTolerance'>,
  rawStudentAnswer: string
): ScoreQuestionResult {
  const trimmed = (rawStudentAnswer ?? '').trim();
  if (!trimmed) {
    return { resultStatus: 'UNATTEMPTED', marksObtained: 0 };
  }

  const pos = Number(question.positiveMarks) || 4;
  const neg = Number(question.negativeMarks) || 0;

  if (question.type === 'NUMERICAL' || question.type === 'INTEGER') {
    const cleanStu = cleanNumericString(trimmed);
    const cleanKey = cleanNumericString(answerKey.correctAnswer);
    const studentNum = Number(cleanStu);
    const correctNum = Number(cleanKey);
    if (Number.isNaN(studentNum) || Number.isNaN(correctNum)) {
      const exactMatch = cleanStu.toLowerCase() === cleanKey.toLowerCase();
      return exactMatch
        ? { resultStatus: 'CORRECT', marksObtained: pos }
        : { resultStatus: 'INCORRECT', marksObtained: neg > 0 ? -neg : 0 };
    }
    const tol =
      question.type === 'INTEGER'
        ? 0
        : answerKey.numericTolerance ?? 0.02;
    const isCorrect = Math.abs(studentNum - correctNum) <= tol + 1e-9;
    return isCorrect
      ? { resultStatus: 'CORRECT', marksObtained: pos }
      : { resultStatus: 'INCORRECT', marksObtained: neg > 0 ? -neg : 0 };
  }

  if (question.type === 'MULTIPLE_MCQ') {
    const studentTokens = normalizeTokenAnswer(trimmed);
    const correctTokens = normalizeTokenAnswer(answerKey.correctAnswer);
    if (studentTokens.length === 0) {
      return { resultStatus: 'UNATTEMPTED', marksObtained: 0 };
    }

    const correctSet = new Set(correctTokens);
    const hasWrongOption = studentTokens.some((tok) => !correctSet.has(tok));
    if (hasWrongOption) {
      return { resultStatus: 'INCORRECT', marksObtained: neg > 0 ? -neg : 0 };
    }

    if (studentTokens.length === correctTokens.length) {
      return { resultStatus: 'CORRECT', marksObtained: pos };
    }

    // Partial marking when only a subset of correct options is selected and zero wrong options
    if (question.partialMarking && correctTokens.length > 0) {
      const partialMarks = Number(((pos / correctTokens.length) * studentTokens.length).toFixed(2));
      return { resultStatus: 'INCORRECT', marksObtained: partialMarks };
    }

    return { resultStatus: 'INCORRECT', marksObtained: neg > 0 ? -neg : 0 };
  }

  if (question.type === 'MATCH_FOLLOWING' || question.type === 'MATRIX_MATCH') {
    const normalizePairs = (val: string) =>
      val
        .split(/[,;]+/)
        .map((p) => p.trim().toUpperCase().replace(/\s+/g, ''))
        .filter(Boolean)
        .sort();
    const studentPairs = normalizePairs(trimmed);
    const correctPairs = normalizePairs(answerKey.correctAnswer);
    if (studentPairs.length === 0) {
      return { resultStatus: 'UNATTEMPTED', marksObtained: 0 };
    }
    const exactMatch =
      studentPairs.length === correctPairs.length &&
      studentPairs.every((p, idx) => p === correctPairs[idx]);
    if (exactMatch) {
      return { resultStatus: 'CORRECT', marksObtained: pos };
    }
    if (question.partialMarking && correctPairs.length > 0) {
      const correctSet = new Set(correctPairs);
      const allSelectedValid = studentPairs.every((p) => correctSet.has(p));
      if (allSelectedValid && studentPairs.length > 0) {
        const partial = Number(((pos / correctPairs.length) * studentPairs.length).toFixed(2));
        return { resultStatus: 'INCORRECT', marksObtained: partial };
      }
    }
    return { resultStatus: 'INCORRECT', marksObtained: neg > 0 ? -neg : 0 };
  }

  // SINGLE_MCQ, ASSERTION_REASON
  const isMatch =
    normalizeSingleOption(trimmed) === normalizeSingleOption(answerKey.correctAnswer);
  return isMatch
    ? { resultStatus: 'CORRECT', marksObtained: pos }
    : { resultStatus: 'INCORRECT', marksObtained: neg > 0 ? -neg : 0 };
}

/**
 * Computes full evaluation metrics, subject breakdowns, and chapter breakdowns.
 */
export function evaluateExamSubmission(
  questions: PaletteQuestionPublic[],
  answerKeysByQuestionId: Record<string, AnswerKeyRecord>,
  responses: StudentResponseItem[]
): {
  totalMarks: number;
  maxMarks: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  accuracy: number;
  totalTimeSeconds: number;
  avgTimePerQuestion: number;
  subjectBreakdown: SubjectBreakdown[];
  chapterBreakdown: ChapterBreakdown[];
  evaluations: QuestionEvaluation[];
} {
  const responseMap = new Map<string, StudentResponseItem>();
  for (const r of responses) {
    responseMap.set(r.questionId, r);
  }

  const evaluations: QuestionEvaluation[] = [];
  let totalMarks = 0;
  let maxMarks = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unattemptedCount = 0;
  let totalTimeSeconds = 0;

  const subjectMap = new Map<
    Subject,
    {
      total: number;
      correct: number;
      incorrect: number;
      unattempted: number;
      marks: number;
      max: number;
      time: number;
    }
  >();

  const chapterMap = new Map<
    string,
    {
      subject: Subject;
      chapter: string;
      total: number;
      correct: number;
      incorrect: number;
      unattempted: number;
      marks: number;
      max: number;
    }
  >();

  for (const q of questions) {
    const key = answerKeysByQuestionId[q.id];
    if (!key) {
      throw new Error(`Missing internal answer key for question ${q.id}`);
    }
    const resp = responseMap.get(q.id);
    const studentAnswer = resp?.answer ?? '';
    const timeSpent = Math.max(0, Number(resp?.timeSpentSeconds ?? 0));

    const scored = scoreQuestionResponse(q, key, studentAnswer);
    totalMarks += scored.marksObtained;
    maxMarks += q.positiveMarks;
    totalTimeSeconds += timeSpent;

    if (scored.resultStatus === 'CORRECT') correctCount++;
    else if (scored.resultStatus === 'INCORRECT') incorrectCount++;
    else unattemptedCount++;

    const subjAcc = subjectMap.get(q.subject) ?? {
      total: 0,
      correct: 0,
      incorrect: 0,
      unattempted: 0,
      marks: 0,
      max: 0,
      time: 0,
    };
    subjAcc.total++;
    subjAcc.marks += scored.marksObtained;
    subjAcc.max += q.positiveMarks;
    subjAcc.time += timeSpent;
    if (scored.resultStatus === 'CORRECT') subjAcc.correct++;
    else if (scored.resultStatus === 'INCORRECT') subjAcc.incorrect++;
    else subjAcc.unattempted++;
    subjectMap.set(q.subject, subjAcc);

    const chapKey = `${q.subject}::${q.chapter}`;
    const chapAcc = chapterMap.get(chapKey) ?? {
      subject: q.subject,
      chapter: q.chapter,
      total: 0,
      correct: 0,
      incorrect: 0,
      unattempted: 0,
      marks: 0,
      max: 0,
    };
    chapAcc.total++;
    chapAcc.marks += scored.marksObtained;
    chapAcc.max += q.positiveMarks;
    if (scored.resultStatus === 'CORRECT') chapAcc.correct++;
    else if (scored.resultStatus === 'INCORRECT') chapAcc.incorrect++;
    else chapAcc.unattempted++;
    chapterMap.set(chapKey, chapAcc);

    evaluations.push({
      question: q,
      studentAnswer,
      resultStatus: scored.resultStatus,
      marksObtained: scored.marksObtained,
      maxMarks: q.positiveMarks,
      timeSpentSeconds: timeSpent,
      answerKey: key,
    });
  }

  const attempted = correctCount + incorrectCount;
  const accuracy = attempted > 0 ? Number(((correctCount / attempted) * 100).toFixed(1)) : 0;
  const avgTimePerQuestion =
    questions.length > 0 ? Number((totalTimeSeconds / questions.length).toFixed(1)) : 0;

  const subjectBreakdown: SubjectBreakdown[] = Array.from(subjectMap.entries()).map(
    ([subject, s]) => {
      const subAttempted = s.correct + s.incorrect;
      return {
        subject,
        total: s.total,
        correct: s.correct,
        incorrect: s.incorrect,
        unattempted: s.unattempted,
        marksObtained: Number(s.marks.toFixed(2)),
        maxMarks: Number(s.max.toFixed(2)),
        accuracy: subAttempted > 0 ? Number(((s.correct / subAttempted) * 100).toFixed(1)) : 0,
        avgTimeSeconds: s.total > 0 ? Number((s.time / s.total).toFixed(1)) : 0,
      };
    }
  );

  const chapterBreakdown: ChapterBreakdown[] = Array.from(chapterMap.values()).map((c) => {
    const chAttempted = c.correct + c.incorrect;
    return {
      subject: c.subject,
      chapter: c.chapter,
      total: c.total,
      correct: c.correct,
      incorrect: c.incorrect,
      unattempted: c.unattempted,
      marksObtained: Number(c.marks.toFixed(2)),
      maxMarks: Number(c.max.toFixed(2)),
      accuracy: chAttempted > 0 ? Number(((c.correct / chAttempted) * 100).toFixed(1)) : 0,
    };
  });

  return {
    totalMarks: Number(totalMarks.toFixed(2)),
    maxMarks: Number(maxMarks.toFixed(2)),
    correctCount,
    incorrectCount,
    unattemptedCount,
    accuracy,
    totalTimeSeconds,
    avgTimePerQuestion,
    subjectBreakdown,
    chapterBreakdown,
    evaluations,
  };
}

/**
 * Computes target question counts for the 50% / 30% / 20% Smart Revision engine.
 */
export function computeSmartRevisionAllocation(totalTarget: number): {
  weakCount: number;
  pastIncorrectCount: number;
  advancedStrongCount: number;
} {
  const safeTotal = Math.max(1, Math.floor(totalTarget));
  const weakCount = Math.round(safeTotal * 0.5);
  const pastIncorrectCount = Math.round(safeTotal * 0.3);
  const advancedStrongCount = Math.max(0, safeTotal - weakCount - pastIncorrectCount);
  return { weakCount, pastIncorrectCount, advancedStrongCount };
}
