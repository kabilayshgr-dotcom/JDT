import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Brain,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileDown,
  FileSpreadsheet,
  Grid3x3,
  Layers,
  Lightbulb,
  List,
  Loader2,
  Lock,
  PlayCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type {
  AnswerKeyRecord,
  BankQuestion,
  ConceptTrackerItem,
  ExamAttempt,
  PaletteQuestionPublic,
  PaletteTestSummary,
  PracticeQuestion,
  Subject,
} from '../shared/jdtTypes';
import { jdtApi } from '../utils/apiClient';
import {
  downloadQuestionSetPdf,
  downloadSingleQuestionPdf,
} from '../utils/pdfDownloader';
import { MathText } from './MathText';
import type { JdtView } from './NavigationShell';

const YEARS_LIST = Array.from({ length: 27 }, (_, i) => String(2026 - i));

function isGeneratedDrill(q: { id?: string }): boolean {
  return Boolean(q.id && (q.id.startsWith('pb-pyq-') || q.id.startsWith('qb-pyq-')));
}

function extractPyqYear(q: { id?: string; conceptTag?: string; sourceTestId?: string; createdAt?: string; year?: string; examDate?: string }): string {
  if (q.year && /^\d{4}$/.test(q.year.trim())) return q.year.trim();
  const fromTag = q.conceptTag?.match(/\b(19|20)\d{2}\b/)?.[0];
  if (fromTag) return fromTag;
  const fromSource = q.sourceTestId?.match(/\b(19|20)\d{2}\b/)?.[0];
  if (fromSource) return fromSource;
  const fromDate = q.examDate?.match(/\b(19|20)\d{2}\b/)?.[0];
  if (fromDate) return fromDate;
  const fromCreated = q.createdAt?.match(/\b(19|20)\d{2}\b/)?.[0];
  return fromCreated || '';
}

/* ---------------- 1. UPLOADED PAPER QUESTION PALETTE ---------------- */
export const QuestionPaletteView: React.FC<{
  tests: PaletteTestSummary[];
  onStartExam: (testId: string) => void;
  onDeleteTest: (testId: string) => void;
  onOpenAttempt: (attemptId: string) => void;
  onNavigate: (view: JdtView) => void;
  onRefresh: () => Promise<void> | void;
}> = ({ tests, onStartExam, onDeleteTest, onOpenAttempt, onNavigate, onRefresh }) => {
  const [studySheetTest, setStudySheetTest] = useState<PaletteTestSummary | null>(null);
  const [studySheetItems, setStudySheetItems] = useState<
    Array<{ question: PaletteQuestionPublic; answerKey: AnswerKeyRecord | null }>
  >([]);
  const [loadingSheetId, setLoadingSheetId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  const handleRefresh = async () => {
    setRefreshing(true);
    setSheetError(null);
    try {
      await onRefresh();
    } catch (e) {
      setSheetError(e instanceof Error ? e.message : 'Unable to refresh papers right now.');
    } finally {
      setRefreshing(false);
    }
  };

  const openStudySheet = async (t: PaletteTestSummary) => {
    if (studySheetTest?.id === t.id) {
      setStudySheetTest(null);
      setStudySheetItems([]);
      return;
    }
    setLoadingSheetId(t.id);
    setSheetError(null);
    try {
      const res = await jdtApi.getStudySheet(t.id);
      setStudySheetTest(res.test);
      setStudySheetItems(res.items);
    } catch (e) {
      setSheetError(e instanceof Error ? e.message : 'Unable to load Study Key Sheet.');
    } finally {
      setLoadingSheetId(null);
    }
  };

  const handleDownloadTestPdf = async (t: PaletteTestSummary, includeAnswers: boolean) => {
    try {
      const res = await jdtApi.getStudySheet(t.id);
      downloadQuestionSetPdf(
        t.title,
        res.items.map(({ question: q, answerKey: ak }) => ({
          questionNumber: q.questionNumber,
          subject: q.subject,
          chapter: q.chapter,
          topic: q.topic,
          difficulty: q.difficulty,
          statement: q.statement,
          options: q.options || [],
          correctAnswer: ak?.correctAnswer,
          formulaOrConcept: ak?.formulaOrConcept,
          stepByStepSolution: ak?.stepByStepSolution,
          fasterShortcut: ak?.fasterShortcut,
          diagramDataUrl: q.diagram?.dataUrl,
          unlocked: includeAnswers,
        })),
        { includeAnswers }
      );
    } catch (e) {
      setSheetError(e instanceof Error ? e.message : 'Could not download PDF.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="jdt-glass rounded-3xl p-6 sm:p-7 border-2 border-cyan-300/80 dark:border-cyan-400/50 jdt-glow-sky flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="jdt-block-title jdt-text-glow text-xl sm:text-2xl text-slate-900 dark:text-white flex items-center gap-2.5">
            <Layers className="w-6 h-6 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <span>Uploaded Paper Palette</span>
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1">
            Fast-extracted daily exams from your PDFs and images, complete with diagrams, aligned keys, and PDF/Excel downloads.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            className="jdt-block-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 border-cyan-300 dark:border-cyan-500/60 text-cyan-800 dark:text-cyan-200 text-sm sm:text-base min-h-[46px]"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pyq_palette')}
            className="jdt-block-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-500 to-violet-600 text-white text-sm sm:text-base min-h-[46px] jdt-glow-violet"
          >
            <Grid3x3 className="w-4 h-4" />
            PYQ Palette
          </button>
          <button
            type="button"
            onClick={() => void jdtApi.downloadExcelExport({ scope: 'PALETTE', format: 'xlsx' })}
            className="jdt-block-btn jdt-glow-emerald inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-sm sm:text-base min-h-[46px]"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => onNavigate('upload')}
            className="jdt-block-btn jdt-glow-btn px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-600 to-violet-600 text-white text-sm sm:text-base min-h-[46px]"
          >
            Upload Paper
          </button>
        </div>
      </div>

      {sheetError && (
        <div role="alert" className="rounded-2xl bg-amber-50 dark:bg-amber-950/70 border-2 border-amber-300 p-4 text-base font-semibold text-amber-900 dark:text-amber-100">
          {sheetError}
        </div>
      )}

      {tests.length === 0 ? (
        <div className="jdt-glass rounded-3xl p-10 text-center space-y-4">
          <p className="jdt-block-title text-2xl text-slate-900 dark:text-white">No uploaded papers yet</p>
          <button
            type="button"
            onClick={() => onNavigate('upload')}
            className="jdt-block-btn jdt-glow-btn px-6 py-3 rounded-2xl bg-gradient-to-r from-sky-500 to-violet-600 text-white text-base"
          >
            Upload First PDF
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {tests.map((t) => (
            <div key={t.id} className="jdt-glass jdt-glow-hover rounded-3xl p-6 space-y-4 border-2 border-sky-200/80 dark:border-cyan-500/40">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="jdt-block-title text-xl sm:text-2xl text-slate-900 dark:text-white">{t.title}</h2>
                  <div className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1">
                    {t.dateLabel} · {t.questionCount} Qs · {t.config.durationMinutes} min · {t.subjects.join(', ')}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Delete examination ${t.title}`}
                  onClick={() => onDeleteTest(t.id)}
                  className="p-2 rounded-xl text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/50 transition"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              </div>

              <div className="flex flex-wrap gap-2 text-sm">
                <span className="px-3 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-500/50 text-emerald-900 dark:text-emerald-200 font-bold">
                  Extracted: {t.auditSummary.totalExtracted}/{t.auditSummary.totalDetected}
                </span>
                <span className="px-3 py-1 rounded-xl bg-cyan-100 dark:bg-cyan-950/80 border border-cyan-300 dark:border-cyan-500/50 text-cyan-900 dark:text-cyan-200 font-bold">
                  Keys: {t.verificationSummary.verified}/{t.questionCount}
                </span>
                {typeof t.latestScore === 'number' && (
                  <span className="px-3 py-1 rounded-xl bg-fuchsia-100 dark:bg-fuchsia-950/80 border border-fuchsia-300 dark:border-fuchsia-500/50 text-fuchsia-900 dark:text-fuchsia-200 font-mono-tabular font-bold">
                    Score: {t.latestScore}/{t.latestMaxMarks}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onStartExam(t.id)}
                  className="jdt-block-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 text-white text-sm min-h-[44px] jdt-glow-emerald"
                >
                  <PlayCircle className="w-4 h-4" />
                  {t.latestAttemptId ? 'Retake' : 'Start Exam'}
                </button>
                <button
                  type="button"
                  onClick={() => void openStudySheet(t)}
                  disabled={loadingSheetId === t.id}
                  className="jdt-block-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/80 border border-indigo-300 dark:border-indigo-500/50 text-sm text-indigo-800 dark:text-indigo-200 min-h-[44px]"
                >
                  {loadingSheetId === t.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookOpen className="w-4 h-4" />}
                  {studySheetTest?.id === t.id ? 'Hide Keys' : 'Keys'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadTestPdf(t, false)}
                  className="jdt-block-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-sm min-h-[44px] jdt-glow-amber"
                >
                  <FileDown className="w-4 h-4" />
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() => void jdtApi.downloadExcelExport({ testId: t.id, scope: 'PALETTE', format: 'xlsx' })}
                  className="jdt-block-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-500/50 text-sm text-emerald-800 dark:text-emerald-200 min-h-[44px]"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Excel
                </button>
                {t.latestAttemptId && (
                  <button
                    type="button"
                    onClick={() => onOpenAttempt(t.latestAttemptId!)}
                    className="jdt-block-btn px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-violet-700 dark:text-violet-300 min-h-[44px]"
                  >
                    Results
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {studySheetTest && studySheetItems.length > 0 && (
        <div className="jdt-glass rounded-3xl p-6 border-2 border-cyan-400/70 space-y-5 jdt-glow-sky">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="jdt-block-title text-2xl text-slate-900 dark:text-white">
                Key Sheet — {studySheetTest.title}
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300">
                {studySheetItems.length} questions with diagrams &amp; verified keys
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadTestPdf(studySheetTest, true)}
                className="jdt-block-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-white text-sm"
              >
                <Download className="w-4 h-4" />
                PDF with Keys
              </button>
              <button
                type="button"
                onClick={() => {
                  setStudySheetTest(null);
                  setStudySheetItems([]);
                }}
                className="jdt-block-btn inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <X className="w-4 h-4" />
                Close
              </button>
            </div>
          </div>

          <div className="space-y-4 max-h-[680px] overflow-y-auto pr-1">
            {studySheetItems.map(({ question: q, answerKey: ak }) => (
              <div key={q.id} className="rounded-2xl bg-white/95 dark:bg-slate-950/90 p-5 border border-slate-200 dark:border-cyan-500/35 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-base font-bold text-cyan-700 dark:text-cyan-300">
                    Q{q.questionNumber} · {q.subject} · {q.chapter}
                  </div>
                  {ak && (
                    <span className="px-3.5 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950 border border-emerald-400 font-mono-tabular font-extrabold text-emerald-900 dark:text-emerald-200">
                      Key: {ak.correctAnswer}
                    </span>
                  )}
                </div>
                <div className="text-lg text-slate-900 dark:text-white"><MathText text={q.statement} /></div>
                {q.diagram?.dataUrl && (
                  <img
                    src={q.diagram.dataUrl}
                    alt={`Question ${q.questionNumber} diagram`}
                    className="max-h-60 rounded-xl border border-slate-200 bg-white"
                    referrerPolicy="no-referrer"
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------------- 2. QUESTION BANK (5,000+ ALIGNED PYQs + PDF DOWNLOAD) ---------------- */
export const QuestionBankView: React.FC<{
  onCreateExamFromSelection: () => void;
  onStartExam: (testId: string) => void;
}> = ({ onCreateExamFromSelection, onStartExam }) => {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [subject, setSubject] = useState<'ALL' | Subject>('ALL');
  const [difficulty, setDifficulty] = useState('ALL');
  const [year, setYear] = useState('ALL');
  const [source, setSource] = useState<'ALL' | 'UPLOADED' | 'PYQ'>('UPLOADED');
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<'focus' | 'list'>('focus');
  const [focusIdx, setFocusIdx] = useState(0);
  const [activeTab, setActiveTab] = useState<'question' | 'explanation'>('question');

  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [uploadedCount, setUploadedCount] = useState(0);
  const [pyqCount, setPyqCount] = useState(5000);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customTitle, setCustomTitle] = useState('Custom PYQ Revision Test');
  const [creating, setCreating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 180);
    return () => window.clearTimeout(t);
  }, [search]);

  const fetchBank = useCallback(async () => {
    setLoading(true);
    try {
      const res = await jdtApi.getQuestionBank({
        subject,
        difficulty,
        year,
        source,
        q: debouncedSearch.trim(),
        page,
        pageSize: 20,
      });
      setQuestions(res.questions);
      setTotal(res.total);
      setTotalPages(res.totalPages);
      setUploadedCount(res.uploadedCount);
      setPyqCount(res.pyqCount);
      setFocusIdx(0);
      setActiveTab('question');
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : 'Unable to load Question Bank. Please try refreshing.');
    } finally {
      setLoading(false);
    }
  }, [subject, difficulty, year, source, debouncedSearch, page]);

  useEffect(() => {
    void fetchBank();
  }, [fetchBank]);

  const activeQ = questions[focusIdx] ?? questions[0] ?? null;

  const selectQuestion = (idx: number) => {
    setFocusIdx(idx);
    setActiveTab('question');
  };

  const handleCreateExam = async () => {
    if (selectedIds.length === 0) return;
    setCreating(true);
    setStatusMsg(null);
    try {
      const res = await jdtApi.createExamFromBank({
        title: customTitle.trim() || 'Custom PYQ Revision Test',
        bankIds: selectedIds,
        durationMinutes: Math.max(15, selectedIds.length * 4),
      });
      setSelectedIds([]);
      setStatusMsg(`Created "${res.test.title}" in Uploaded Paper Palette.`);
      onCreateExamFromSelection();
      onStartExam(res.test.id);
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : 'Could not create custom test. Please try again.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="jdt-glass rounded-3xl p-6 border-2 border-emerald-300/80 dark:border-emerald-400/50 jdt-glow-emerald space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="jdt-block-title jdt-text-glow text-xl sm:text-2xl text-slate-900 dark:text-white flex items-center gap-2.5">
              <BookOpen className="w-6 h-6 text-emerald-500 shrink-0" />
              <span>Question Bank — Uploaded Shift Papers</span>
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1">
              {uploadedCount.toLocaleString()} shift paper questions preserved as-is ({pyqCount.toLocaleString()} PYQs live in the separate PYQ Palette &amp; Practice Bank).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadQuestionSetPdf(
                  `Question-Bank-Page-${page}`,
                  questions.map((q) => ({
                    questionNumber: q.questionNumber,
                    subject: q.subject,
                    chapter: q.chapter,
                    year: q.year || q.examDate,
                    difficulty: q.difficulty,
                    statement: q.statement,
                    options: q.options || [],
                    correctAnswer: q.correctAnswer,
                    formulaOrConcept: q.formulaOrConcept,
                    stepByStepSolution: q.stepByStepSolution,
                    fasterShortcut: q.fasterShortcut,
                    diagramDataUrl: q.diagram?.dataUrl,
                    unlocked: true,
                  })),
                  { includeAnswers: true }
                )
              }
              className="jdt-block-btn jdt-glow-amber inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-sm min-h-[44px]"
            >
              <FileDown className="w-4 h-4" />
              Page PDF
            </button>
            <button
              type="button"
              onClick={() =>
                void jdtApi.downloadExcelExport({
                  scope: 'QUESTION_BANK',
                  subject,
                  difficulty,
                  year,
                  q: debouncedSearch,
                  format: 'xlsx',
                })
              }
              className="jdt-block-btn jdt-glow-emerald inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-sm min-h-[44px]"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Excel
            </button>
            {selectedIds.length > 0 && (
              <>
                <input
                  aria-label="Custom exam title"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  className="px-3 py-2 rounded-xl border-2 border-emerald-400 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => void handleCreateExam()}
                  className="jdt-block-btn px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm min-h-[44px]"
                >
                  {creating ? 'Creating...' : `Create Test (${selectedIds.length})`}
                </button>
              </>
            )}
          </div>
        </div>

        {statusMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-400 text-base font-bold text-emerald-900 dark:text-emerald-200">
            {statusMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="search"
              placeholder="Search chapter, formula, keyword, Q#, or year..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="jdt-glow-input w-full pl-11 pr-3 py-3 rounded-xl border-2 border-slate-300 dark:border-emerald-500/40 bg-white dark:bg-slate-950/90 text-base text-slate-900 dark:text-white"
            />
          </div>
          <select
            value={source}
            onChange={(e) => {
              setSource(e.target.value as 'ALL' | 'UPLOADED' | 'PYQ');
              setPage(1);
            }}
            className="jdt-glow-input px-3.5 py-3 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base text-slate-900 dark:text-white"
          >
            <option value="ALL">All Sources</option>
            <option value="PYQ">PYQ Archive ({pyqCount.toLocaleString()})</option>
            <option value="UPLOADED">Uploaded ({uploadedCount})</option>
          </select>
          <select
            value={subject}
            onChange={(e) => {
              setSubject(e.target.value as 'ALL' | Subject);
              setPage(1);
            }}
            className="jdt-glow-input px-3.5 py-3 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base text-slate-900 dark:text-white"
          >
            <option value="ALL">All Subjects</option>
            <option value="Physics">Physics</option>
            <option value="Chemistry">Chemistry</option>
            <option value="Mathematics">Mathematics</option>
          </select>
          <select
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setPage(1);
            }}
            className="jdt-glow-input px-3.5 py-3 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base text-slate-900 dark:text-white"
          >
            <option value="ALL">Years 2000–2026</option>
            {YEARS_LIST.map((y) => (
              <option key={y} value={y}>PYQ {y}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {['ALL', 'Fundamental', 'JEE Main', 'JEE Advanced'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setDifficulty(d);
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-xl text-sm font-bold border-2 transition ${
                  difficulty === d
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white border-transparent jdt-glow-emerald'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                }`}
              >
                {d === 'ALL' ? 'All Levels' : d}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setViewMode('focus')}
              className={`jdt-block-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm ${
                viewMode === 'focus' ? 'bg-emerald-500 text-white' : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              <Eye className="w-4 h-4" /> One-by-One
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`jdt-block-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm ${
                viewMode === 'list' ? 'bg-emerald-500 text-white' : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              <List className="w-4 h-4" /> Index
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="jdt-glass rounded-3xl p-12 text-center text-lg font-semibold">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-500 mx-auto mb-2" />
          Loading questions...
        </div>
      ) : viewMode === 'focus' && activeQ ? (
        <section className="jdt-glass rounded-3xl p-6 sm:p-8 border-2 border-emerald-300/80 dark:border-emerald-400/50 jdt-glow-emerald space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-700">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono-tabular text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">
                Q{activeQ.questionNumber}
              </span>
              <span className="px-3 py-1 rounded-xl bg-cyan-100 dark:bg-cyan-950/80 text-cyan-900 dark:text-cyan-200 text-sm font-bold">
                {activeQ.subject}
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-500/50 text-amber-900 dark:text-amber-200 text-xs sm:text-sm font-bold inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                {extractPyqYear(activeQ) ? `JEE Main ${extractPyqYear(activeQ)}` : (activeQ.year || activeQ.examDate)}
              </span>
              <span className="text-sm sm:text-base font-bold text-slate-700 dark:text-slate-200">
                {activeQ.chapter}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadSingleQuestionPdf(
                    {
                      questionNumber: activeQ.questionNumber,
                      subject: activeQ.subject,
                      chapter: activeQ.chapter,
                      year: activeQ.year || activeQ.examDate,
                      difficulty: activeQ.difficulty,
                      statement: activeQ.statement,
                      options: activeQ.options || [],
                      correctAnswer: activeQ.correctAnswer,
                      formulaOrConcept: activeQ.formulaOrConcept,
                      stepByStepSolution: activeQ.stepByStepSolution,
                      fasterShortcut: activeQ.fasterShortcut,
                      diagramDataUrl: activeQ.diagram?.dataUrl,
                    },
                    true
                  )
                }
                className="jdt-block-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-sm"
              >
                <FileDown className="w-4 h-4" /> PDF
              </button>
              <button
                type="button"
                disabled={focusIdx <= 0}
                onClick={() => selectQuestion(Math.max(0, focusIdx - 1))}
                className="jdt-block-btn inline-flex items-center gap-1 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" /> Prev
              </button>
              <button
                type="button"
                disabled={focusIdx >= questions.length - 1}
                onClick={() => selectQuestion(Math.min(questions.length - 1, focusIdx + 1))}
                className="jdt-block-btn inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-sm disabled:opacity-40"
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Isolated Tabs: Question vs Explanation */}
          <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
            <button
              type="button"
              onClick={() => setActiveTab('question')}
              className={`jdt-block-btn px-5 py-2.5 rounded-xl text-base transition ${
                activeTab === 'question'
                  ? 'bg-gradient-to-r from-sky-500 to-cyan-500 text-white jdt-glow-sky'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700'
              }`}
            >
              Question
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('explanation')}
              className={`jdt-block-btn px-5 py-2.5 rounded-xl text-base transition ${
                activeTab === 'explanation'
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white jdt-glow-emerald'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700'
              }`}
            >
              Explanation &amp; Key
            </button>
          </div>

          {activeTab === 'question' ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white/95 dark:bg-slate-950/90 border-2 border-slate-200 dark:border-slate-700 p-4 sm:p-5 text-base sm:text-lg text-slate-900 dark:text-white leading-relaxed">
                <MathText text={activeQ.statement} />
              </div>
              {activeQ.diagram?.dataUrl && (
                <img
                  src={activeQ.diagram.dataUrl}
                  alt={`Question ${activeQ.questionNumber} diagram`}
                  className="max-h-64 rounded-xl border border-slate-200 bg-white"
                  referrerPolicy="no-referrer"
                />
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(activeQ.options || []).map((opt) => (
                  <div
                    key={opt.id}
                    className="flex items-start gap-2.5 p-3.5 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/80 text-sm sm:text-base text-slate-900 dark:text-white"
                  >
                    <span className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-cyan-200 font-mono-tabular font-bold text-sm flex items-center justify-center shrink-0">
                      {opt.id}
                    </span>
                    <span className="pt-0.5"><MathText text={opt.text} /></span>
                  </div>
                ))}
              </div>
              <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(activeQ.id)}
                  onChange={() =>
                    setSelectedIds((prev) =>
                      prev.includes(activeQ.id) ? prev.filter((x) => x !== activeQ.id) : [...prev, activeQ.id]
                    )
                  }
                  className="w-4 h-4 accent-emerald-600"
                />
                Select this question for a custom revision test
              </label>
            </div>
          ) : (
            <div className="rounded-2xl bg-emerald-50/70 dark:bg-slate-950/90 border-2 border-emerald-400/70 p-4 sm:p-5 space-y-3 text-sm sm:text-base text-slate-900 dark:text-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-2 text-lg">
                  <ShieldCheck className="w-5 h-5" />
                  Verified Key: <span className="font-mono-tabular text-xl">{activeQ.correctAnswer || '—'}</span>
                </div>
              </div>
              {activeQ.formulaOrConcept && (
                <div>
                  <strong className="text-indigo-700 dark:text-cyan-300">Formula: </strong>
                  <MathText text={activeQ.formulaOrConcept} />
                </div>
              )}
              {activeQ.stepByStepSolution && (
                <div className="leading-relaxed">
                  <MathText text={activeQ.stepByStepSolution} />
                </div>
              )}
              {activeQ.fasterShortcut && (
                <div className="p-3.5 rounded-xl bg-teal-100/70 dark:bg-teal-950/60 border border-teal-300 dark:border-teal-500/40 text-teal-900 dark:text-teal-200 flex items-start gap-2">
                  <Zap className="w-5 h-5 shrink-0 mt-1" />
                  <span><strong>Shortcut: </strong><MathText text={activeQ.fasterShortcut} /></span>
                </div>
              )}
              {activeQ.commonTraps && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 flex items-start gap-2">
                  <Lightbulb className="w-5 h-5 shrink-0 mt-1" />
                  <span><strong>Watch Out: </strong><MathText text={activeQ.commonTraps} /></span>
                </div>
              )}
            </div>
          )}

          {/* Compact jump bar */}
          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
            {questions.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => selectQuestion(idx)}
                className={`min-w-[46px] h-10 px-2 rounded-xl font-mono-tabular text-sm font-bold border-2 transition ${
                  idx === focusIdx
                    ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 text-white border-transparent jdt-glow-emerald'
                    : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                }`}
              >
                Q{item.questionNumber}
              </button>
            ))}
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {questions.map((q, idx) => (
            <button
              key={q.id}
              type="button"
              onClick={() => {
                selectQuestion(idx);
                setViewMode('focus');
              }}
              className="text-left jdt-glass jdt-glow-hover rounded-2xl p-5 border-2 border-slate-200 dark:border-emerald-500/30 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
                  Q{q.questionNumber} · {q.subject}
                </span>
                <span className="px-2.5 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-500/50 text-xs font-bold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  {extractPyqYear(q) ? `JEE Main ${extractPyqYear(q)}` : (q.year || q.examDate)}
                </span>
              </div>
              <div className="text-base text-slate-900 dark:text-white line-clamp-2">
                <MathText text={q.statement} />
              </div>
            </button>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="jdt-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-base font-bold text-slate-700 dark:text-slate-200">
            Page {page} of {totalPages} ({total.toLocaleString()} total)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="jdt-block-btn px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm disabled:opacity-40"
            >
              Previous Page
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="jdt-block-btn px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-sm disabled:opacity-40"
            >
              Next Page
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------------- 3. EXAMSIDE-STYLE PYQ PRACTICE BANK + SEPARATE PYQ PALETTE ---------------- */
export const PracticeEngineView: React.FC<{
  mode: 'practice_bank' | 'pyq_palette' | 'red_alert' | 'green_zone' | 'smart_practice';
  concepts: ConceptTrackerItem[];
  attempts: ExamAttempt[];
  onPracticeUpdated: () => void;
}> = ({ mode, concepts, attempts, onPracticeUpdated }) => {
  const [subjectFilter, setSubjectFilter] = useState<'ALL' | Subject>('ALL');
  const [tierFilter, setTierFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [activeIdx, setActiveIdx] = useState(0);
  const [activeTab, setActiveTab] = useState<'question' | 'explanation'>('question');
  const [showPalettePanel, setShowPalettePanel] = useState(mode === 'pyq_palette');

  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  /** Strictly tracks ONLY questions the user answered CORRECTLY in order to unlock key, explanation & PDF answer. */
  const [solvedRightIds, setSolvedRightIds] = useState<Record<string, boolean>>({});
  const [triedWrongIds, setTriedWrongIds] = useState<Record<string, boolean>>({});
  const [feedbackMsg, setFeedbackMsg] = useState<{ id: string; ok: boolean; text: string } | null>(null);
  const [checkingId, setCheckingId] = useState<string | null>(null);

  useEffect(() => {
    setShowPalettePanel(mode === 'pyq_palette');
  }, [mode]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 180);
    return () => window.clearTimeout(t);
  }, [search]);

  const fetchPractice = useCallback(async () => {
    setLoading(true);
    try {
      const zoneParam =
        mode === 'red_alert' ? 'RED_ALERT' : mode === 'green_zone' ? 'GREEN_ZONE' : 'ALL';
      const res = await jdtApi.getPracticeBank({
        zone: zoneParam,
        subject: subjectFilter,
        tier: tierFilter,
        year: yearFilter,
        q: debouncedSearch.trim(),
        page,
        pageSize: 20,
      });
      setQuestions(res.questions);
      setTotal(res.total);
      setTotalPages(res.totalPages);
      setActiveIdx(0);
      setActiveTab('question');
      // Sync already-solved-correctly items from server history
      const preSolved: Record<string, boolean> = {};
      const preWrong: Record<string, boolean> = {};
      for (const q of res.questions) {
        if (q.status === 'correct') preSolved[q.id] = true;
        if (q.status === 'incorrect') preWrong[q.id] = true;
      }
      setSolvedRightIds((prev) => ({ ...preSolved, ...prev }));
      setTriedWrongIds((prev) => ({ ...preWrong, ...prev }));
    } catch (e) {
      setFeedbackMsg({
        id: 'load-error',
        ok: false,
        text: e instanceof Error ? e.message : 'Unable to load PYQs right now. Please click Refresh.',
      });
    } finally {
      setLoading(false);
    }
  }, [mode, subjectFilter, tierFilter, yearFilter, debouncedSearch, page]);

  useEffect(() => {
    void fetchPractice();
  }, [fetchPractice]);

  const activeQ = questions[activeIdx] ?? questions[0] ?? null;
  const activeSolvedRight = activeQ ? Boolean(solvedRightIds[activeQ.id]) : false;
  const activeTriedWrong = activeQ ? Boolean(triedWrongIds[activeQ.id]) : false;

  const jumpToQuestion = (idx: number) => {
    setActiveIdx(idx);
    setActiveTab('question'); // ALWAYS isolated per question!
    setFeedbackMsg(null);
  };

  const handleCheckAnswer = async () => {
    if (!activeQ) return;
    const ans = selectedAnswers[activeQ.id];
    if (!ans) return;
    setCheckingId(activeQ.id);
    try {
      const res = await jdtApi.attemptPractice(activeQ.id, ans);
      if (res.isCorrect) {
        setSolvedRightIds((prev) => ({ ...prev, [activeQ.id]: true }));
        setTriedWrongIds((prev) => {
          const next = { ...prev };
          delete next[activeQ.id];
          return next;
        });
        setFeedbackMsg({
          id: activeQ.id,
          ok: true,
          text: `Correct! Option (${ans}) is right — Explanation tab & Answer PDF are now unlocked.`,
        });
      } else {
        setTriedWrongIds((prev) => ({ ...prev, [activeQ.id]: true }));
        setFeedbackMsg({
          id: activeQ.id,
          ok: false,
          text: `Option (${ans}) is not correct. Try another option — the answer stays hidden until you solve it correctly!`,
        });
      }
      onPracticeUpdated();
    } catch (e) {
      setFeedbackMsg({
        id: activeQ.id,
        ok: false,
        text:
          e instanceof Error
            ? e.message
            : 'Could not check answer right now. Please try again in a moment.',
      });
    } finally {
      setCheckingId(null);
    }
  };

  const handleDownloadActivePdf = () => {
    if (!activeQ) return;
    const globalNum = (page - 1) * 20 + activeIdx + 1;
    const activeYear = extractPyqYear(activeQ);
    // STRICT ANSWER GATING: ONLY include answer & explanation if user gave the correct option!
    downloadSingleQuestionPdf(
      {
        questionNumber: globalNum,
        subject: activeQ.subject,
        chapter: activeQ.chapter,
        topic: activeQ.topic,
        year: activeYear || undefined,
        difficulty: activeQ.tier,
        statement: activeQ.statement,
        options: activeQ.options || [],
        correctAnswer: activeSolvedRight ? activeQ.correctAnswer : undefined,
        formulaOrConcept: activeSolvedRight ? activeQ.formulaOrConcept : undefined,
        stepByStepSolution: activeSolvedRight ? activeQ.stepByStepSolution : undefined,
        fasterShortcut: activeSolvedRight ? activeQ.fasterShortcut : undefined,
        unlocked: activeSolvedRight,
      },
      activeSolvedRight
    );
  };

  const handleDownloadPagePdf = () => {
    downloadQuestionSetPdf(
      `PYQ-Practice-Page-${page}`,
      questions.map((q, idx) => {
        const unlocked = Boolean(solvedRightIds[q.id]);
        const qYear = extractPyqYear(q);
        return {
          questionNumber: (page - 1) * 20 + idx + 1,
          subject: q.subject,
          chapter: q.chapter,
          year: qYear || undefined,
          difficulty: q.tier,
          statement: q.statement,
          options: q.options || [],
          correctAnswer: unlocked ? q.correctAnswer : undefined,
          formulaOrConcept: unlocked ? q.formulaOrConcept : undefined,
          stepByStepSolution: unlocked ? q.stepByStepSolution : undefined,
          fasterShortcut: unlocked ? q.fasterShortcut : undefined,
          unlocked,
        };
      }),
      { includeAnswers: false }
    );
  };

  const solvedCountOnPage = useMemo(
    () => questions.filter((q) => Boolean(solvedRightIds[q.id])).length,
    [questions, solvedRightIds]
  );

  const headerMeta = {
    practice_bank: {
      title: 'PYQ Practice Bank — One by One',
      subtitle: 'Pick your option and click Check Answer. Full explanation & answer PDF unlock strictly after choosing the right option.',
      icon: Brain,
      border: 'border-amber-300/80 dark:border-amber-400/50 jdt-glow-amber',
    },
    pyq_palette: {
      title: 'Separate PYQ Question Palette',
      subtitle: 'Jump to any numbered PYQ directly across 5,000+ Physics, Chemistry & Mathematics questions (2000–2026).',
      icon: Grid3x3,
      border: 'border-fuchsia-300/80 dark:border-fuchsia-400/50 jdt-glow-violet',
    },
    red_alert: {
      title: 'Review Priority Drills',
      subtitle: 'Focused one-by-one practice for tricky concepts with locked answers until solved correctly.',
      icon: Sparkles,
      border: 'border-violet-300/80 dark:border-violet-400/50 jdt-glow-violet',
    },
    green_zone: {
      title: 'Mastery Zone Boosters',
      subtitle: 'Challenge yourself one-by-one with JEE Main, Advanced, and Multi-Concept PYQs.',
      icon: CheckCircle2,
      border: 'border-emerald-300/80 dark:border-emerald-400/50 jdt-glow-emerald',
    },
    smart_practice: {
      title: 'Smart Revision Studio',
      subtitle: 'Balanced one-by-one revision from your past attempts and 5,000+ PYQ pool.',
      icon: Sparkles,
      border: 'border-cyan-300/80 dark:border-cyan-400/50 jdt-glow-sky',
    },
  }[mode];
  const HeaderIcon = headerMeta.icon;

  const subjectAccent = (subj: Subject) =>
    subj === 'Physics'
      ? 'from-sky-500 to-cyan-500 jdt-glow-sky'
      : subj === 'Chemistry'
        ? 'from-emerald-500 to-teal-500 jdt-glow-emerald'
        : 'from-violet-500 to-fuchsia-500 jdt-glow-violet';

  return (
    <div className="space-y-6">
      {/* Header & Vibrant Filter Bar */}
      <section className={`jdt-glass rounded-3xl p-6 border-2 ${headerMeta.border} space-y-5`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="jdt-block-title jdt-text-glow text-xl sm:text-2xl text-slate-900 dark:text-white flex items-center gap-2.5">
              <HeaderIcon className="w-6 h-6 text-fuchsia-500 dark:text-cyan-400 shrink-0" />
              <span>{headerMeta.title}</span>
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-200 mt-1 max-w-3xl">
              {headerMeta.subtitle} ({total.toLocaleString()} questions)
            </p>
            <div className="mt-2.5 text-xs sm:text-sm text-sky-800 dark:text-cyan-200 bg-sky-50/90 dark:bg-sky-950/45 border border-sky-300/70 dark:border-cyan-500/35 rounded-xl px-3 py-2">
              Upload your official JEE Main / Advanced PDF shift papers to add original exam questions, diagrams, and verified keys here.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowPalettePanel((v) => !v)}
              className="jdt-block-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-500 via-violet-600 to-indigo-600 text-white text-sm sm:text-base min-h-[46px] jdt-glow-violet"
            >
              <Grid3x3 className="w-4 h-4" />
              {showPalettePanel ? 'Hide PYQ Palette' : 'Open PYQ Palette'}
            </button>
            <button
              type="button"
              onClick={handleDownloadPagePdf}
              disabled={questions.length === 0}
              className="jdt-block-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-sm sm:text-base min-h-[46px] jdt-glow-amber"
            >
              <FileDown className="w-4 h-4" />
              Download Page PDF
            </button>
            <button
              type="button"
              onClick={() =>
                void jdtApi.downloadExcelExport({
                  scope: 'PRACTICE_BANK',
                  subject: subjectFilter,
                  year: yearFilter,
                  q: debouncedSearch,
                  format: 'xlsx',
                })
              }
              className="jdt-block-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-sm sm:text-base min-h-[46px] jdt-glow-emerald"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Excel
            </button>
          </div>
        </div>

        {/* Vibrant Subject Pill Tabs (ExamSIDE style) */}
        <div className="flex flex-wrap gap-2.5">
          {(['ALL', 'Physics', 'Chemistry', 'Mathematics'] as const).map((subj) => {
            const active = subjectFilter === subj;
            const style =
              subj === 'Physics'
                ? 'from-sky-500 to-cyan-500 jdt-glow-sky'
                : subj === 'Chemistry'
                  ? 'from-emerald-500 to-teal-500 jdt-glow-emerald'
                  : subj === 'Mathematics'
                    ? 'from-violet-500 to-fuchsia-500 jdt-glow-violet'
                    : 'from-amber-500 to-pink-500 jdt-glow-amber';
            return (
              <button
                key={subj}
                type="button"
                onClick={() => {
                  setSubjectFilter(subj);
                  setPage(1);
                }}
                className={`jdt-block-btn px-5 py-2.5 rounded-2xl text-base border-2 transition ${
                  active
                    ? `bg-gradient-to-r ${style} text-white border-transparent`
                    : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-700 hover:border-cyan-400'
                }`}
              >
                {subj === 'ALL' ? 'All Subjects' : subj}
              </button>
            );
          })}
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="search"
              placeholder="Search chapter, formula, keyword..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="jdt-glow-input w-full pl-11 pr-3 py-3 rounded-xl border-2 border-slate-300 dark:border-cyan-500/40 bg-white dark:bg-slate-950/90 text-base text-slate-900 dark:text-white"
            />
          </div>
          <select
            value={tierFilter}
            onChange={(e) => {
              setTierFilter(e.target.value);
              setPage(1);
            }}
            className="jdt-glow-input px-3.5 py-3 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base text-slate-900 dark:text-white"
          >
            <option value="ALL">All Levels</option>
            <option value="Fundamental">Fundamental</option>
            <option value="JEE Main">JEE Main</option>
            <option value="JEE Advanced">JEE Advanced</option>
            <option value="Multi-Concept">Multi-Concept</option>
          </select>
          <select
            value={yearFilter}
            onChange={(e) => {
              setYearFilter(e.target.value);
              setPage(1);
            }}
            className="jdt-glow-input px-3.5 py-3 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base text-slate-900 dark:text-white"
          >
            <option value="ALL">All Years (2000–2026)</option>
            {YEARS_LIST.map((y) => (
              <option key={y} value={y}>PYQ {y}</option>
            ))}
          </select>
        </div>

        {/* Concept Summary if any */}
        {concepts.length > 0 && mode === 'red_alert' && (
          <div className="flex flex-wrap gap-2">
            {concepts.slice(0, 6).map((c) => (
              <span
                key={c.id}
                className="px-3 py-1 rounded-xl bg-violet-100 dark:bg-violet-950/80 border border-violet-300 dark:border-violet-400/50 text-sm font-bold text-violet-900 dark:text-violet-200"
              >
                {c.subject}: {c.chapter}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Load Error Banner with Retry */}
      {feedbackMsg && feedbackMsg.id === 'load-error' && (
        <div className="rounded-2xl p-4 border-2 border-amber-400 bg-amber-50 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm sm:text-base font-semibold">{feedbackMsg.text}</span>
          <button
            type="button"
            onClick={() => {
              setFeedbackMsg(null);
              void fetchPractice();
            }}
            className="jdt-block-btn px-4 py-2 rounded-xl bg-amber-500 text-white text-sm"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Split Grid: Separate PYQ Palette + Single Active Question Studio */}
      {loading ? (
        <div className="jdt-glass rounded-3xl p-12 text-center text-xl font-bold text-slate-700 dark:text-cyan-200">
          <Loader2 className="w-9 h-9 animate-spin text-cyan-500 mx-auto mb-3" />
          Loading PYQ Practice Questions...
        </div>
      ) : !activeQ ? (
        <div className="jdt-glass rounded-3xl p-10 text-center space-y-3">
          <p className="jdt-block-title text-2xl text-slate-900 dark:text-white">No matching PYQs</p>
          <p className="text-base text-slate-600 dark:text-slate-300">Try clearing a filter to browse all 5,000+ questions.</p>
        </div>
      ) : (
        <div className={`grid grid-cols-1 ${showPalettePanel ? 'xl:grid-cols-[310px_1fr]' : ''} gap-6 items-start`}>
          {/* SEPARATE PYQ QUESTION PALETTE */}
          {showPalettePanel && (
            <aside className="jdt-glass rounded-3xl p-5 border-2 border-fuchsia-300/80 dark:border-fuchsia-400/50 jdt-glow-violet space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="jdt-block-title text-xl text-slate-900 dark:text-white flex items-center gap-2">
                  <Grid3x3 className="w-5 h-5 text-fuchsia-500" />
                  PYQ Palette
                </h2>
                <span className="font-mono-tabular text-sm font-bold text-emerald-600 dark:text-emerald-300">
                  {solvedCountOnPage}/{questions.length} Solved
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {questions.map((q, idx) => {
                  const isCurr = idx === activeIdx;
                  const isRight = Boolean(solvedRightIds[q.id]);
                  const isWrong = Boolean(triedWrongIds[q.id]) && !isRight;
                  const qNum = (page - 1) * 20 + idx + 1;
                  const qYear = extractPyqYear(q);
                  const isDrill = isGeneratedDrill(q);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      title={
                        isDrill
                          ? `Q${qNum} · JEE Practice Drill (${qYear || 'Model'}) · ${q.subject}`
                          : qYear
                            ? `Q${qNum} · JEE Main ${qYear} · ${q.subject}`
                            : `Q${qNum} · ${q.subject}`
                      }
                      onClick={() => jumpToQuestion(idx)}
                      className={`py-1.5 min-h-[46px] rounded-xl font-mono-tabular border-2 transition flex flex-col items-center justify-center leading-tight ${
                        isCurr
                          ? 'bg-gradient-to-br from-cyan-400 via-sky-500 to-violet-600 text-white border-white jdt-glow-sky scale-105'
                          : isRight
                            ? 'bg-gradient-to-br from-emerald-500 to-teal-500 text-white border-emerald-300 jdt-glow-emerald'
                            : isWrong
                              ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white border-amber-200 jdt-glow-amber'
                              : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-700 hover:border-cyan-400'
                      }`}
                    >
                      <span className="text-sm font-extrabold">{qNum}</span>
                      {qYear && (
                        <span className={`text-[10px] font-semibold ${isCurr || isRight || isWrong ? 'text-white/90' : 'text-amber-700 dark:text-amber-300'}`}>
                          {isDrill ? 'Drill' : qYear}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs font-bold pt-2 border-t border-slate-200 dark:border-slate-700">
                <div className="flex items-center gap-1.5 text-cyan-700 dark:text-cyan-300">
                  <span className="w-3.5 h-3.5 rounded bg-gradient-to-br from-cyan-400 to-violet-600 inline-block" />
                  Current
                </div>
                <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                  <span className="w-3.5 h-3.5 rounded bg-emerald-500 inline-block" />
                  Correct
                </div>
                <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                  <span className="w-3.5 h-3.5 rounded bg-amber-500 inline-block" />
                  Retry
                </div>
                <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span className="w-3.5 h-3.5 rounded bg-slate-200 dark:bg-slate-700 inline-block" />
                  Pending
                </div>
              </div>
            </aside>
          )}

          {/* SINGLE ONE-BY-ONE ACTIVE QUESTION CARD WITH ISOLATED TABS */}
          <article className="jdt-glass rounded-3xl p-6 sm:p-8 border-2 border-cyan-300/80 dark:border-cyan-400/50 jdt-glow-sky space-y-6">
            {/* Top Question Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className={`px-3.5 py-1.5 rounded-xl bg-gradient-to-r ${subjectAccent(activeQ.subject)} text-white font-mono-tabular text-lg font-extrabold`}>
                  Q{(page - 1) * 20 + activeIdx + 1}
                </span>
                <span className="px-3 py-1 rounded-xl bg-indigo-100 dark:bg-indigo-950/80 text-indigo-900 dark:text-cyan-200 text-sm font-bold">
                  {activeQ.subject}
                </span>
                {isGeneratedDrill(activeQ) ? (
                  <span className="px-2.5 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-400/60 text-amber-900 dark:text-amber-200 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    Practice Drill · {extractPyqYear(activeQ) ? `${extractPyqYear(activeQ)} Pattern` : 'JEE Pattern'}
                  </span>
                ) : (
                  extractPyqYear(activeQ) && (
                    <span className="px-2.5 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-400/60 text-amber-900 dark:text-amber-200 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 jdt-glow-amber">
                      <Calendar className="w-3.5 h-3.5" />
                      JEE Main {extractPyqYear(activeQ)}
                    </span>
                  )
                )}
                <span className="text-sm sm:text-base font-bold text-slate-800 dark:text-slate-100">
                  {activeQ.chapter}
                </span>
                <span className="text-sm font-semibold text-fuchsia-700 dark:text-fuchsia-300">
                  · {activeQ.tier}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadActivePdf}
                  className={`jdt-block-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-white text-sm min-h-[44px] ${
                    activeSolvedRight
                      ? 'bg-gradient-to-r from-emerald-500 to-teal-500 jdt-glow-emerald'
                      : 'bg-gradient-to-r from-amber-500 to-orange-500 jdt-glow-amber'
                  }`}
                >
                  <FileDown className="w-4 h-4" />
                  {activeSolvedRight ? 'Download PDF + Answer' : 'Download Question PDF'}
                </button>
                <button
                  type="button"
                  disabled={activeIdx <= 0}
                  onClick={() => jumpToQuestion(Math.max(0, activeIdx - 1))}
                  className="jdt-block-btn inline-flex items-center gap-1 px-4 py-2.5 rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm disabled:opacity-40 min-h-[44px]"
                >
                  <ChevronLeft className="w-4 h-4" /> Prev
                </button>
                <button
                  type="button"
                  disabled={activeIdx >= questions.length - 1}
                  onClick={() => jumpToQuestion(Math.min(questions.length - 1, activeIdx + 1))}
                  className="jdt-block-btn inline-flex items-center gap-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 via-violet-600 to-fuchsia-500 text-white text-sm disabled:opacity-40 min-h-[44px] jdt-glow-btn"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Per-Question Isolated Tabs: Question vs Explanation */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveTab('question')}
                className={`jdt-block-btn px-6 py-3 rounded-2xl text-base transition ${
                  activeTab === 'question'
                    ? 'bg-gradient-to-r from-sky-500 to-cyan-500 text-white jdt-glow-sky'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-2 border-slate-300 dark:border-slate-700'
                }`}
              >
                Question
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('explanation')}
                className={`jdt-block-btn inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-base transition ${
                  activeTab === 'explanation'
                    ? activeSolvedRight
                      ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white jdt-glow-emerald'
                      : 'bg-gradient-to-r from-amber-500 to-orange-500 text-white jdt-glow-amber'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-2 border-slate-300 dark:border-slate-700'
                }`}
              >
                {activeSolvedRight ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                Explanation
              </button>
            </div>

            {/* TAB 1: QUESTION + CHECK ANSWER */}
            {activeTab === 'question' ? (
              <div className="space-y-4">
                <div className="rounded-2xl bg-white dark:bg-slate-950/90 border-2 border-slate-200 dark:border-cyan-500/35 p-4 sm:p-5 text-base sm:text-lg font-medium text-slate-900 dark:text-white leading-relaxed">
                  <MathText text={activeQ.statement} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(activeQ.options || []).map((opt) => {
                    const isPicked = selectedAnswers[activeQ.id] === opt.id;
                    const isUnlockedCorrect =
                      activeSolvedRight && opt.id.toUpperCase() === activeQ.correctAnswer.trim().toUpperCase();
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setSelectedAnswers((prev) => ({ ...prev, [activeQ.id]: opt.id }))
                        }
                        className={`flex items-start gap-3 p-3.5 sm:p-4 rounded-2xl border-2 text-left transition min-h-[50px] ${
                          isUnlockedCorrect
                            ? 'bg-emerald-100 dark:bg-emerald-950/85 border-emerald-500 text-emerald-950 dark:text-emerald-100 jdt-glow-emerald'
                            : isPicked
                              ? 'bg-gradient-to-r from-violet-100 to-fuchsia-100 dark:from-violet-950/90 dark:to-fuchsia-950/90 border-fuchsia-500 text-slate-900 dark:text-white jdt-glow-violet'
                              : 'bg-white dark:bg-slate-900/90 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:border-cyan-400'
                        }`}
                      >
                        <span
                          className={`w-8 h-8 rounded-lg font-mono-tabular text-sm font-bold flex items-center justify-center shrink-0 ${
                            isUnlockedCorrect
                              ? 'bg-emerald-600 text-white'
                              : isPicked
                                ? 'bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white'
                                : 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                          }`}
                        >
                          {opt.id}
                        </span>
                        <span className="text-sm sm:text-base font-medium pt-0.5">
                          <MathText text={opt.text} />
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Feedback Banner */}
                {feedbackMsg && feedbackMsg.id === activeQ.id && (
                  <div
                    className={`rounded-2xl p-3.5 border-2 text-sm sm:text-base font-semibold ${
                      feedbackMsg.ok
                        ? 'bg-emerald-50 dark:bg-emerald-950/80 border-emerald-400 text-emerald-900 dark:text-emerald-200 jdt-glow-emerald'
                        : 'bg-amber-50 dark:bg-amber-950/80 border-amber-400 text-amber-900 dark:text-amber-200 jdt-glow-amber'
                    }`}
                  >
                    {feedbackMsg.text}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    disabled={!selectedAnswers[activeQ.id] || checkingId === activeQ.id}
                    onClick={() => void handleCheckAnswer()}
                    className="jdt-block-btn jdt-glow-btn px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 via-sky-500 to-violet-600 text-white text-sm sm:text-base disabled:opacity-40 min-h-[44px]"
                  >
                    {checkingId === activeQ.id ? 'Checking...' : 'Check Answer'}
                  </button>

                  {activeSolvedRight && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('explanation')}
                      className="jdt-block-btn jdt-glow-emerald px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-sm sm:text-base min-h-[44px]"
                    >
                      Open Explanation Tab
                    </button>
                  )}

                  {activeTriedWrong && !activeSolvedRight && (
                    <span className="text-sm font-semibold text-amber-700 dark:text-amber-300">
                      Try another option to unlock the answer key!
                    </span>
                  )}
                </div>
              </div>
            ) : (
              /* TAB 2: EXPLANATION (STRICTLY GATED & ISOLATED TO ACTIVE QUESTION ONLY) */
              activeSolvedRight ? (
                <div className="rounded-2xl bg-emerald-50/70 dark:bg-slate-950/90 border-2 border-emerald-400 p-4 sm:p-5 space-y-3 text-sm sm:text-base text-slate-900 dark:text-slate-100 jdt-glow-emerald">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-200 dark:border-emerald-800 pb-3">
                    <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-2 text-lg">
                      <ShieldCheck className="w-5 h-5" />
                      Verified Answer: <span className="font-mono-tabular text-xl">{activeQ.correctAnswer}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadActivePdf}
                      className="jdt-block-btn inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-sm"
                    >
                      <FileDown className="w-4 h-4" />
                      PDF with Answer
                    </button>
                  </div>
                  <div>
                    <strong className="text-cyan-700 dark:text-cyan-300">Formula: </strong>
                    <MathText text={activeQ.formulaOrConcept} />
                  </div>
                  <div className="leading-relaxed">
                    <strong className="text-violet-700 dark:text-violet-300">Step-by-Step Explanation: </strong>
                    <MathText text={activeQ.stepByStepSolution} />
                  </div>
                  {activeQ.fasterShortcut && (
                    <div className="p-4 rounded-xl bg-teal-100/80 dark:bg-teal-950/60 border border-teal-300 dark:border-teal-500/40 text-teal-900 dark:text-teal-200 flex items-start gap-2">
                      <Zap className="w-5 h-5 shrink-0 mt-1" />
                      <span><strong>Shortcut: </strong><MathText text={activeQ.fasterShortcut} /></span>
                    </div>
                  )}
                  {activeQ.commonTraps && (
                    <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 flex items-start gap-2">
                      <Lightbulb className="w-5 h-5 shrink-0 mt-1" />
                      <span><strong>Key Caution: </strong><MathText text={activeQ.commonTraps} /></span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl bg-amber-50/80 dark:bg-slate-950/90 border-2 border-amber-400/80 p-8 text-center space-y-4">
                  <Lock className="w-12 h-12 text-amber-500 mx-auto" />
                  <h3 className="jdt-block-title text-2xl text-slate-900 dark:text-white">
                    Explanation Locked Until Correct Answer
                  </h3>
                  <p className="text-lg text-slate-700 dark:text-slate-300 max-w-xl mx-auto">
                    Go back to the <strong>Question</strong> tab and select the right option to unlock the verified answer key, full explanation, and answer-included PDF download.
                  </p>
                  {activeQ.formulaOrConcept && (
                    <div className="inline-block rounded-2xl bg-white dark:bg-slate-900 border-2 border-cyan-300 dark:border-cyan-500/40 px-5 py-3 text-lg text-slate-900 dark:text-cyan-100">
                      <strong>Hint Formula: </strong>
                      <MathText text={activeQ.formulaOrConcept} />
                    </div>
                  )}
                  <div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('question')}
                      className="jdt-block-btn jdt-glow-btn px-6 py-3 rounded-2xl bg-gradient-to-r from-sky-500 to-violet-600 text-white text-base"
                    >
                      Back to Question Tab
                    </button>
                  </div>
                </div>
              )
            )}
          </article>
        </div>
      )}

      {/* Server-side Page Controls */}
      {totalPages > 1 && (
        <div className="jdt-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-base font-bold text-slate-700 dark:text-slate-200">
            Page {page} of {totalPages} ({total.toLocaleString()} PYQs)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="jdt-block-btn px-4 py-2 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm disabled:opacity-40"
            >
              Previous Page
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="jdt-block-btn px-4 py-2 rounded-xl bg-gradient-to-r from-fuchsia-500 to-violet-600 text-white text-sm disabled:opacity-40"
            >
              Next Page
            </button>
          </div>
        </div>
      )}

      {/* Past Exam Review only in Smart Revision */}
      {mode === 'smart_practice' && attempts.length > 0 && (
        <div className="jdt-glass rounded-3xl p-6 space-y-3 border border-cyan-300/60 dark:border-cyan-500/35">
          <h2 className="jdt-block-title text-2xl text-slate-900 dark:text-white">
            Recent Exam Highlights
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {attempts.slice(0, 4).map((a) => (
              <div key={a.id} className="p-4 rounded-2xl bg-white/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700">
                <div className="font-bold text-slate-900 dark:text-white">{a.testTitle}</div>
                <div className="text-sm text-cyan-700 dark:text-cyan-300 font-semibold mt-1">
                  Score: {a.totalMarks}/{a.maxMarks} · Accuracy: {a.accuracy}%
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
