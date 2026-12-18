import type { DifficultyLevel, QuestionOption, QuestionType, Subject } from './jdtTypes.ts';

export type PyqExamType = 'JEE Main' | 'JEE Advanced';

export type PyqSourceType =
  | 'Official PDF Upload'
  | 'ExamSIDE Reference'
  | 'Authorized JSON/CSV Import';

export type PyqVerificationState = 'VERIFIED' | 'NEEDS_VERIFICATION' | 'PENDING';

export type PyqPdfExportType = 'QUESTIONS' | 'ANSWER_KEY' | 'SOLUTIONS' | 'COMBINED';

export interface PyqImageAsset {
  description?: string;
  dataUrl: string;
  pageNumber?: number;
}

export interface MasterPyqRecord {
  id: string;
  fingerprint: string;
  exam: PyqExamType;
  year: string;
  examDate?: string;
  shift?: string;
  paper?: string; // e.g. 'Paper 1', 'Paper 2', 'Shift 1'
  questionNumber: number;
  subject: Subject;
  chapter: string;
  topic?: string;
  questionType: QuestionType;
  difficulty: DifficultyLevel;
  statement: string;
  options: QuestionOption[];
  numericalRequirements?: string;
  images: PyqImageAsset[];

  // Source attribution (never fabricate)
  source: PyqSourceType;
  sourceFileName?: string;
  sourceUrl?: string;

  // Strictly separated Answer & Explanation layers
  officialAnswer?: string;
  websiteExplanation?: string;
  aiAnswer?: string;
  aiSolution?: string;
  aiFormulas?: string;
  aiConcept?: string;
  aiModel?: string;
  aiGeneratedAt?: string;

  verificationStatus: PyqVerificationState;
  importedAt: string;
}

export interface PyqFailedRecord {
  id: string;
  source: string;
  reason: string;
  rawSnippet?: string;
  occurredAt: string;
}

export interface PyqAuditLog {
  totalDiscovered: number;
  missingPages: string[];
  failedRecords: PyqFailedRecord[];
  lastUpdated: string;
}

export interface CompletenessStats {
  totalDiscovered: number;
  totalExtracted: number;
  withOfficialAnswer: number;
  withWebsiteExplanation: number;
  withAiSolution: number;
  needsVerification: number;
  missingPagesCount: number;
  missingPages: string[];
  failedRecordsCount: number;
  failedRecords: PyqFailedRecord[];
  allCollectedClaimAllowed: boolean;
  bySubject: Record<Subject, number>;
  byExam: Record<PyqExamType, number>;
  availableYears: string[];
  availableChapters: string[];
  availableShifts: string[];
  availablePapers: string[];
}

export interface ShiftPaperSummary {
  key: string;
  exam: PyqExamType;
  year: string;
  examDate?: string;
  shift?: string;
  paper?: string;
  sourceFileName?: string;
  sourceUrl?: string;
  totalQuestions: number;
  withOfficialAnswer: number;
  withAiSolution: number;
  subjects: Record<Subject, number>;
  questions: MasterPyqRecord[];
}
