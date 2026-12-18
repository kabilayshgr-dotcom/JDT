import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSmartRevisionAllocation,
  evaluateExamSubmission,
  normalizeTokenAnswer,
  scoreQuestionResponse,
} from './scoring.ts';
import type { AnswerKeyRecord, PaletteQuestionPublic } from './jdtTypes.ts';

test('normalizeTokenAnswer normalizes spacing, casing, and order', () => {
  assert.deepEqual(normalizeTokenAnswer('c, a, C'), ['A', 'C']);
  assert.deepEqual(normalizeTokenAnswer('  '), []);
});

test('SINGLE_MCQ scores +4, -1, and 0 accurately', () => {
  const q = {
    type: 'SINGLE_MCQ' as const,
    positiveMarks: 4,
    negativeMarks: 1,
    partialMarking: false,
  };
  const k = { correctAnswer: 'B' };

  assert.deepEqual(scoreQuestionResponse(q, k, 'B'), {
    resultStatus: 'CORRECT',
    marksObtained: 4,
  });
  assert.deepEqual(scoreQuestionResponse(q, k, 'C'), {
    resultStatus: 'INCORRECT',
    marksObtained: -1,
  });
  assert.deepEqual(scoreQuestionResponse(q, k, ''), {
    resultStatus: 'UNATTEMPTED',
    marksObtained: 0,
  });
});

test('MULTIPLE_MCQ handles full marks, partial marks, and wrong option penalty', () => {
  const q = {
    type: 'MULTIPLE_MCQ' as const,
    positiveMarks: 4,
    negativeMarks: 2,
    partialMarking: true,
  };
  const k = { correctAnswer: 'A,C' };

  assert.deepEqual(scoreQuestionResponse(q, k, 'C, A'), {
    resultStatus: 'CORRECT',
    marksObtained: 4,
  });
  assert.deepEqual(scoreQuestionResponse(q, k, 'A'), {
    resultStatus: 'INCORRECT',
    marksObtained: 2,
  });
  assert.deepEqual(scoreQuestionResponse(q, k, 'A, B'), {
    resultStatus: 'INCORRECT',
    marksObtained: -2,
  });
});

test('NUMERICAL and INTEGER handle tolerance and exact integer matching', () => {
  const numQ = {
    type: 'NUMERICAL' as const,
    positiveMarks: 4,
    negativeMarks: 0,
    partialMarking: false,
  };
  assert.deepEqual(
    scoreQuestionResponse(numQ, { correctAnswer: '9.81', numericTolerance: 0.02 }, '9.8'),
    { resultStatus: 'CORRECT', marksObtained: 4 }
  );
  assert.deepEqual(
    scoreQuestionResponse(numQ, { correctAnswer: '9.81', numericTolerance: 0.02 }, '10.1'),
    { resultStatus: 'INCORRECT', marksObtained: 0 }
  );

  const intQ = {
    type: 'INTEGER' as const,
    positiveMarks: 4,
    negativeMarks: 1,
    partialMarking: false,
  };
  assert.deepEqual(scoreQuestionResponse(intQ, { correctAnswer: '5' }, '5'), {
    resultStatus: 'CORRECT',
    marksObtained: 4,
  });
  assert.deepEqual(scoreQuestionResponse(intQ, { correctAnswer: '5' }, '6'), {
    resultStatus: 'INCORRECT',
    marksObtained: -1,
  });
});

test('evaluateExamSubmission aggregates subject and chapter accuracy cleanly', () => {
  const questions: PaletteQuestionPublic[] = [
    {
      id: 'q1',
      testId: 't1',
      questionNumber: 1,
      pageNumber: 1,
      subject: 'Physics',
      chapter: 'Electrostatics',
      topic: 'Gauss Law',
      type: 'SINGLE_MCQ',
      difficulty: 'JEE Main',
      statement: 'Test Q1',
      options: [{ id: 'A', text: '1' }, { id: 'B', text: '2' }],
      positiveMarks: 4,
      negativeMarks: 1,
      partialMarking: false,
    },
    {
      id: 'q2',
      testId: 't1',
      questionNumber: 2,
      pageNumber: 1,
      subject: 'Chemistry',
      chapter: 'Thermodynamics',
      topic: 'Enthalpy',
      type: 'SINGLE_MCQ',
      difficulty: 'JEE Main',
      statement: 'Test Q2',
      options: [{ id: 'A', text: '1' }, { id: 'B', text: '2' }],
      positiveMarks: 4,
      negativeMarks: 1,
      partialMarking: false,
    },
  ];
  const keys: Record<string, AnswerKeyRecord> = {
    q1: {
      questionId: 'q1',
      testId: 't1',
      correctAnswer: 'A',
      stepByStepSolution: 'S1',
      formulaOrConcept: 'F1',
      detailedCalculations: 'C1',
      optionExplanations: { A: 'ok' },
      commonTraps: 'T1',
      fasterShortcut: 'FS1',
      subjectEngineNotes: 'Physics',
      verificationRounds: [],
      verificationStatus: 'VERIFIED',
      confidenceLevel: 99,
      generatedAt: '2026-12-03T00:00:00Z',
    },
    q2: {
      questionId: 'q2',
      testId: 't1',
      correctAnswer: 'B',
      stepByStepSolution: 'S2',
      formulaOrConcept: 'F2',
      detailedCalculations: 'C2',
      optionExplanations: { B: 'ok' },
      commonTraps: 'T2',
      fasterShortcut: 'FS2',
      subjectEngineNotes: 'Chemistry',
      verificationRounds: [],
      verificationStatus: 'VERIFIED',
      confidenceLevel: 99,
      generatedAt: '2026-12-03T00:00:00Z',
    },
  };

  const result = evaluateExamSubmission(questions, keys, [
    { questionId: 'q1', answer: 'A', markedForReview: false, timeSpentSeconds: 45 },
    { questionId: 'q2', answer: 'A', markedForReview: false, timeSpentSeconds: 35 },
  ]);

  assert.equal(result.totalMarks, 3);
  assert.equal(result.maxMarks, 8);
  assert.equal(result.correctCount, 1);
  assert.equal(result.incorrectCount, 1);
  assert.equal(result.accuracy, 50);
  assert.equal(result.subjectBreakdown.length, 2);
});

test('computeSmartRevisionAllocation respects 50/30/20 split', () => {
  assert.deepEqual(computeSmartRevisionAllocation(10), {
    weakCount: 5,
    pastIncorrectCount: 3,
    advancedStrongCount: 2,
  });
});

test('pre-submission single-question check evaluates MATRIX_MATCH and ASSERTION_REASON accurately', () => {
  const matrixQ = {
    type: 'MATRIX_MATCH' as const,
    positiveMarks: 4,
    negativeMarks: 1,
    partialMarking: true,
  };
  const matrixKey = { correctAnswer: 'A-Q,B-R,C-S,D-P' };
  assert.deepEqual(scoreQuestionResponse(matrixQ, matrixKey, 'D-P, A-Q, C-S, B-R'), {
    resultStatus: 'CORRECT',
    marksObtained: 4,
  });
  assert.deepEqual(scoreQuestionResponse(matrixQ, matrixKey, 'A-Q,B-R'), {
    resultStatus: 'INCORRECT',
    marksObtained: 2,
  });
  assert.deepEqual(scoreQuestionResponse(matrixQ, matrixKey, 'A-P,B-R'), {
    resultStatus: 'INCORRECT',
    marksObtained: -1,
  });

  const arQ = {
    type: 'ASSERTION_REASON' as const,
    positiveMarks: 4,
    negativeMarks: 1,
    partialMarking: false,
  };
  assert.deepEqual(scoreQuestionResponse(arQ, { correctAnswer: 'A' }, 'a'), {
    resultStatus: 'CORRECT',
    marksObtained: 4,
  });
});

