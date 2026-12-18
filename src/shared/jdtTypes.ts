export type Subject = 'Physics' | 'Chemistry' | 'Mathematics';

export type QuestionType =
  | 'SINGLE_MCQ'
  | 'MULTIPLE_MCQ'
  | 'NUMERICAL'
  | 'INTEGER'
  | 'ASSERTION_REASON'
  | 'MATCH_FOLLOWING'
  | 'MATRIX_MATCH';

export type DifficultyLevel = 'Fundamental' | 'JEE Main' | 'JEE Advanced';

export type VerificationStatus = 'VERIFIED' | 'NEEDS_REVIEW' | 'AMBIGUOUS' | 'PENDING';

export type ResultStatus = 'CORRECT' | 'INCORRECT' | 'UNATTEMPTED';

export type PracticeTier = 'Fundamental' | 'JEE Main' | 'JEE Advanced' | 'Multi-Concept';

export type BankType = 'QUESTION_PALETTE' | 'QUESTION_BANK' | 'PRACTICE_BANK';

export type ExtractionMode = 'turbo' | 'deep';

export interface QuestionOption {
  id: string; // 'A' | 'B' | 'C' | 'D'
  text: string;
}

export interface MatchRow {
  leftLabel: string;
  leftText: string;
  rightOptions?: string[];
}

export interface DiagramRegion {
  pageNumber: number;
  description: string;
  dataUrl?: string; // Cropped diagram image data URL when available
  boundingBox?: [number, number, number, number]; // [ymin, xmin, ymax, xmax] 0-1000
}

export interface ExamConfig {
  durationMinutes: number;
  totalMarks: number;
  positiveMarks: number;
  negativeMarks: number;
  partialMarking: boolean;
  subjects: Subject[];
}

/** Public question payload sent during active examination (ZERO answer key fields). */
export interface PaletteQuestionPublic {
  id: string;
  testId: string;
  questionNumber: number;
  pageNumber: number;
  subject: Subject;
  chapter: string;
  topic: string;
  type: QuestionType;
  difficulty: DifficultyLevel;
  statement: string;
  options: QuestionOption[];
  matchRows?: MatchRow[];
  matchRightColumn?: { id: string; text: string }[];
  diagram?: DiagramRegion;
  positiveMarks: number;
  negativeMarks: number;
  partialMarking: boolean;
  source?: string;
  keyConcepts?: string[];
}

export interface VerificationRoundSummary {
  round: number;
  name: string;
  passed: boolean;
  notes: string;
}

/** Private answer key & full solution stored strictly on server and unlocked ONLY after submission. */
export interface AnswerKeyRecord {
  questionId: string;
  testId: string;
  correctAnswer: string; // e.g. 'B', 'A,C', '4.5', 'A-P,B-Q,C-R,D-S'
  numericTolerance?: number;
  stepByStepSolution: string;
  formulaOrConcept: string;
  detailedCalculations: string;
  optionExplanations: Record<string, string>;
  commonTraps: string;
  fasterShortcut: string;
  subjectEngineNotes: string;
  verificationRounds: VerificationRoundSummary[];
  verificationStatus: VerificationStatus;
  confidenceLevel: number; // 0 to 100
  ambiguityNote?: string;
  studyTip?: string;
  estimatedSolveTimeSec?: number;
  engineUsed?: string;
  generatedAt: string;
}

export interface PageAuditReport {
  pageNumber: number;
  detectedQuestionsCount: number;
  extractedQuestionsCount: number;
  questionNumbersDetected: number[];
  missingQuestionNumbers: number[];
  duplicateQuestionNumbers: number[];
  missingOptionsCount: number;
  missingDiagramsCount: number;
  unreadableWarnings: string[];
  status: 'COMPLETE' | 'INCOMPLETE';
}

export interface ExtractionAuditSummary {
  totalPages: number;
  totalDetected: number;
  totalExtracted: number;
  missingCount: number;
  duplicateCount: number;
  status: 'COMPLETE' | 'INCOMPLETE';
  pages: PageAuditReport[];
}

export interface PaletteTestSummary {
  id: string;
  title: string;
  dateLabel: string;
  createdAt: string;
  sourceFileName: string;
  subjects: Subject[];
  questionCount: number;
  config: ExamConfig;
  auditSummary: ExtractionAuditSummary;
  verificationSummary: {
    verified: number;
    needsReview: number;
    ambiguous: number;
  };
  keyGenerationTimeMs?: number;
  latestAttemptId?: string;
  latestScore?: number;
  latestMaxMarks?: number;
}

export interface PaletteTestDetail extends PaletteTestSummary {
  questions: PaletteQuestionPublic[];
}

/** Permanent Question Bank item (original extracted questions & PYQ archive with aligned answer keys). */
export interface BankQuestion {
  id: string;
  originalQuestionId: string;
  testId: string;
  testTitle: string;
  examDate: string;
  questionNumber: number;
  subject: Subject;
  chapter: string;
  topic: string;
  type: QuestionType;
  difficulty: DifficultyLevel;
  statement: string;
  options: QuestionOption[];
  matchRows?: MatchRow[];
  matchRightColumn?: { id: string; text: string }[];
  diagram?: DiagramRegion;
  source: string;
  year?: string;
  verificationStatus: VerificationStatus;
  correctAnswer?: string;
  formulaOrConcept?: string;
  stepByStepSolution?: string;
  commonTraps?: string;
  fasterShortcut?: string;
  createdAt: string;
}

/** Practice Bank item (strictly AI-generated Red Alert / Green Zone questions). */
export interface PracticeQuestion {
  id: string;
  zone: 'RED_ALERT' | 'GREEN_ZONE';
  tier: PracticeTier;
  subject: Subject;
  chapter: string;
  topic: string;
  conceptTag: string;
  sourceQuestionId: string;
  sourceTestId: string;
  type: QuestionType;
  statement: string;
  options: QuestionOption[];
  correctAnswer: string;
  stepByStepSolution: string;
  formulaOrConcept: string;
  commonTraps: string;
  fasterShortcut: string;
  mistakeDiagnosis?: string;
  status: 'pending' | 'correct' | 'incorrect';
  attemptsCount: number;
  lastAttemptAnswer?: string;
  createdAt: string;
}

export interface StudentResponseItem {
  questionId: string;
  answer: string; // '' if unattempted
  markedForReview: boolean;
  timeSpentSeconds: number;
}

export interface QuestionEvaluation {
  question: PaletteQuestionPublic;
  studentAnswer: string;
  resultStatus: ResultStatus;
  marksObtained: number;
  maxMarks: number;
  timeSpentSeconds: number;
  answerKey: AnswerKeyRecord;
  mistakeAnalysis?: string;
}

export interface CheckAnswerResult {
  questionId: string;
  studentAnswer: string;
  resultStatus: ResultStatus;
  marksObtained: number;
  maxMarks: number;
  answerKey: AnswerKeyRecord;
}

export interface SubjectBreakdown {
  subject: Subject;
  total: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  marksObtained: number;
  maxMarks: number;
  accuracy: number;
  avgTimeSeconds: number;
}

export interface ChapterBreakdown {
  subject: Subject;
  chapter: string;
  total: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  marksObtained: number;
  maxMarks: number;
  accuracy: number;
}

export interface ExamAttempt {
  id: string;
  testId: string;
  testTitle: string;
  submittedAt: string;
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
}

export interface ConceptTrackerItem {
  id: string;
  subject: Subject;
  chapter: string;
  conceptTag: string;
  zone: 'RED_ALERT' | 'GREEN_ZONE';
  wrongCount: number;
  rightCount: number;
  practiceCorrect: number;
  practiceIncorrect: number;
  mastered: boolean;
  sourceQuestionIds: string[];
  lastUpdated: string;
}

export interface ExtractionJobPageState {
  pageNumber: number;
  status: 'pending' | 'processing' | 'done' | 'error';
  questions: PaletteQuestionPublic[];
  audit?: PageAuditReport;
  error?: string;
}

export interface ExtractionJob {
  id: string;
  title: string;
  sourceFileName: string;
  totalPages: number;
  completedPages: number;
  status: 'IN_PROGRESS' | 'AUDIT_INCOMPLETE' | 'COMPLETED' | 'FAILED';
  config: ExamConfig;
  pages: ExtractionJobPageState[];
  createdAt: string;
}

export interface BankCounts {
  questionPaletteTests: number;
  questionPaletteQuestions: number;
  questionBank: number;
  practiceBank: number;
  redAlertActive: number;
  greenZoneActive: number;
  attempts: number;
}

export type SearchScope = 'ALL' | 'PALETTE' | 'QUESTION_BANK' | 'PRACTICE_BANK';

export interface MasterKeySearchRecord {
  questionId: string;
  testId: string;
  testTitle: string;
  dateLabel: string;
  questionNumber: number;
  pageNumber: number;
  subject: Subject;
  chapter: string;
  topic: string;
  type: QuestionType;
  difficulty: DifficultyLevel;
  statement: string;
  options: QuestionOption[];
  correctAnswer: string;
  formulaOrConcept: string;
  stepByStepSolution: string;
  commonTraps: string;
  fasterShortcut: string;
  verificationStatus: VerificationStatus;
  confidenceLevel: number;
  estimatedSolveTimeSec?: number;
  latestStudentAnswer?: string;
  latestResultStatus?: ResultStatus;
  latestAttemptId?: string;
  hasKey: boolean;
  bankLabel?: 'Uploaded Paper' | 'Question Bank' | 'Practice Bank';
  year?: string;
}

export interface KeySearchResponse {
  total: number;
  matched: number;
  page: number;
  pageSize: number;
  totalPages: number;
  scope: SearchScope;
  items: MasterKeySearchRecord[];
  tests: Array<{ id: string; title: string; questionCount: number }>;
  stats: {
    verifiedCount: number;
    correctCount: number;
    incorrectCount: number;
    unattemptedCount: number;
  };
}


