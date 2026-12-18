import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Atom,
  BookOpen,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileDown,
  FileUp,
  FlaskConical,
  ImagePlus,
  LayoutDashboard,
  Loader2,
  Search,
  Sigma,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Subject } from '../shared/jdtTypes';
import type {
  CompletenessStats,
  MasterPyqRecord,
  PyqExamType,
  PyqPdfExportType,
  PyqSourceType,
  ShiftPaperSummary,
} from '../shared/pyqLibraryTypes';
import { pyqLibraryApi } from '../utils/apiClient';
import { exportMasterPyqPdf } from '../utils/pyqLibraryPdf';
import { MathText } from './MathText';
import { AppLogo } from './AppLogo';

export type LibraryTab =
  | 'overview'
  | 'Physics'
  | 'Chemistry'
  | 'Mathematics'
  | 'shifts'
  | 'import';

interface MasterPyqLibraryViewProps {
  initialTab?: LibraryTab;
  onOpenPdfUploader: () => void;
  onDataChanged?: () => void;
}

const SUBJECT_STYLES: Record<Subject, {
  bg: string;
  surface: string;
  border: string;
  text: string;
  bar: string;
  button: string;
  icon: React.FC<{ className?: string }>;
}> = {
  Physics: {
    bg: 'bg-sky-50/90 dark:bg-sky-950/35',
    surface: 'bg-white dark:bg-slate-900',
    border: 'border-sky-200 dark:border-sky-800/60',
    text: 'text-sky-700 dark:text-sky-300',
    bar: 'bg-sky-500',
    button: 'bg-sky-600 hover:bg-sky-500 text-white',
    icon: Atom,
  },
  Chemistry: {
    bg: 'bg-emerald-50/90 dark:bg-emerald-950/35',
    surface: 'bg-white dark:bg-slate-900',
    border: 'border-emerald-200 dark:border-emerald-800/60',
    text: 'text-emerald-700 dark:text-emerald-300',
    bar: 'bg-emerald-500',
    button: 'bg-emerald-600 hover:bg-emerald-500 text-white',
    icon: FlaskConical,
  },
  Mathematics: {
    bg: 'bg-violet-50/90 dark:bg-violet-950/35',
    surface: 'bg-white dark:bg-slate-900',
    border: 'border-violet-200 dark:border-violet-800/60',
    text: 'text-violet-700 dark:text-violet-300',
    bar: 'bg-violet-500',
    button: 'bg-violet-600 hover:bg-violet-500 text-white',
    icon: Sigma,
  },
};

export const MasterPyqLibraryView: React.FC<MasterPyqLibraryViewProps> = ({
  initialTab = 'overview',
  onOpenPdfUploader,
  onDataChanged,
}) => {
  const [activeTab, setActiveTab] = useState<LibraryTab>(initialTab);
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // 8 Filters
  const [exam, setExam] = useState('ALL');
  const [year, setYear] = useState('ALL');
  const [chapter, setChapter] = useState('ALL');
  const [shift, setShift] = useState('ALL');
  const [paper, setPaper] = useState('ALL');
  const [difficulty, setDifficulty] = useState('ALL');
  const [questionType, setQuestionType] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [questions, setQuestions] = useState<MasterPyqRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [completeness, setCompleteness] = useState<CompletenessStats | null>(null);
  const [shiftPapers, setShiftPapers] = useState<ShiftPaperSummary[]>([]);
  const [selectedShiftKey, setSelectedShiftKey] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [solvingId, setSolvingId] = useState<string | null>(null);
  const [officialDrafts, setOfficialDrafts] = useState<Record<string, string>>({});
  const [exporting, setExporting] = useState(false);

  // Authorized Import form state
  const [importSource, setImportSource] = useState<PyqSourceType>('Authorized JSON/CSV Import');
  const [jsonInput, setJsonInput] = useState('');
  const [importing, setImporting] = useState(false);
  const [singleForm, setSingleForm] = useState({
    exam: 'JEE Main' as PyqExamType,
    year: '2025',
    examDate: '',
    shift: 'Shift 1',
    paper: 'Paper 1',
    subject: 'Physics' as Subject,
    chapter: '',
    questionType: 'SINGLE_MCQ',
    statement: '',
    optA: '',
    optB: '',
    optC: '',
    optD: '',
    officialAnswer: '',
    sourceUrl: '',
  });
  const [singleImageDataUrl, setSingleImageDataUrl] = useState<string>('');

  const subjectFilter =
    activeTab === 'Physics' || activeTab === 'Chemistry' || activeTab === 'Mathematics'
      ? activeTab
      : 'ALL';

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    try {
      const [libRes, shiftRes] = await Promise.all([
        pyqLibraryApi.getLibrary({
          exam,
          year,
          subject: subjectFilter,
          chapter,
          shift,
          paper,
          difficulty,
          questionType,
          q: search.trim(),
          page,
          pageSize: 20,
        }),
        pyqLibraryApi.getShiftPapers(),
      ]);
      setQuestions(libRes.questions);
      setTotal(libRes.total);
      setTotalPages(libRes.totalPages);
      setCompleteness(libRes.completeness);
      setShiftPapers(shiftRes.papers);
    } catch (e) {
      setStatusMsg({
        ok: false,
        text: e instanceof Error ? e.message : 'Unable to load PYQ library.',
      });
    } finally {
      setLoading(false);
    }
  }, [exam, year, subjectFilter, chapter, shift, paper, difficulty, questionType, search, page]);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  const handleGenerateAiSolution = async (record: MasterPyqRecord) => {
    setSolvingId(record.id);
    setStatusMsg(null);
    try {
      const res = await pyqLibraryApi.generateAiSolution(record.id);
      setQuestions((prev) => prev.map((q) => (q.id === record.id ? res.record : q)));
      setStatusMsg({
        ok: true,
        text: `Independent AI solution generated for Q${record.questionNumber} (kept separate from Official Answer).`,
      });
      void loadLibrary();
    } catch (e) {
      setStatusMsg({
        ok: false,
        text: e instanceof Error ? e.message : 'Could not generate AI solution.',
      });
    } finally {
      setSolvingId(null);
    }
  };

  const handleSaveOfficialAnswer = async (id: string) => {
    const val = (officialDrafts[id] || '').trim();
    if (!val) return;
    try {
      const res = await pyqLibraryApi.verifyOfficialAnswer(id, { officialAnswer: val });
      setQuestions((prev) => prev.map((q) => (q.id === id ? res.record : q)));
      setStatusMsg({ ok: true, text: `Official answer "${val}" verified and saved.` });
      void loadLibrary();
    } catch (e) {
      setStatusMsg({ ok: false, text: e instanceof Error ? e.message : 'Verification failed.' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await pyqLibraryApi.deleteRecord(id);
      setStatusMsg({ ok: true, text: 'Record removed from library.' });
      await loadLibrary();
      onDataChanged?.();
    } catch (e) {
      setStatusMsg({ ok: false, text: e instanceof Error ? e.message : 'Delete failed.' });
    }
  };

  const handleExportPdf = async (type: PyqPdfExportType, scopeRecords?: MasterPyqRecord[], label?: string) => {
    setExporting(true);
    try {
      let target = scopeRecords;
      if (!target) {
        const allRes = await pyqLibraryApi.getLibrary({
          exam,
          year,
          subject: subjectFilter,
          chapter,
          shift,
          paper,
          difficulty,
          questionType,
          q: search.trim(),
          page: 1,
          pageSize: 200,
        });
        target = allRes.questions;
      }
      if (!target.length) {
        setStatusMsg({ ok: false, text: 'No questions match the current filter to export.' });
        return;
      }
      const title =
        label ||
        [
          subjectFilter === 'ALL' ? 'Complete Library' : `${subjectFilter} Library`,
          chapter !== 'ALL' ? chapter : '',
          year !== 'ALL' ? year : '',
        ].filter(Boolean).join(' - ');
      exportMasterPyqPdf(title, target, type);
      setStatusMsg({ ok: true, text: `Exported ${target.length} question(s) as ${type.replace('_', ' ')} PDF.` });
    } catch (e) {
      setStatusMsg({ ok: false, text: e instanceof Error ? e.message : 'PDF export failed.' });
    } finally {
      setExporting(false);
    }
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSingleImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSingleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleForm.statement.trim()) {
      setStatusMsg({ ok: false, text: 'Enter the question statement.' });
      return;
    }
    setImporting(true);
    setStatusMsg(null);
    try {
      const options = [
        { id: 'A', text: singleForm.optA },
        { id: 'B', text: singleForm.optB },
        { id: 'C', text: singleForm.optC },
        { id: 'D', text: singleForm.optD },
      ].filter((o) => o.text.trim().length > 0);
      const res = await pyqLibraryApi.importRecords(
        [
          {
            exam: singleForm.exam,
            year: singleForm.year,
            examDate: singleForm.examDate || undefined,
            shift: singleForm.shift || undefined,
            paper: singleForm.paper || 'Paper 1',
            subject: singleForm.subject,
            chapter: singleForm.chapter || 'General',
            questionType: singleForm.questionType,
            statement: singleForm.statement,
            options,
            officialAnswer: singleForm.officialAnswer || undefined,
            sourceUrl: singleForm.sourceUrl || undefined,
            images: singleImageDataUrl
              ? [{ dataUrl: singleImageDataUrl, description: 'Attached question diagram' }]
              : [],
          },
        ],
        importSource
      );
      setStatusMsg({
        ok: true,
        text: `Imported ${res.imported} record(s). Duplicates skipped: ${res.duplicates}. Failed: ${res.failed}.`,
      });
      setSingleForm((prev) => ({
        ...prev,
        statement: '',
        optA: '',
        optB: '',
        optC: '',
        optD: '',
        officialAnswer: '',
        sourceUrl: '',
      }));
      setSingleImageDataUrl('');
      await loadLibrary();
      onDataChanged?.();
    } catch (err) {
      setStatusMsg({ ok: false, text: err instanceof Error ? err.message : 'Import failed.' });
    } finally {
      setImporting(false);
    }
  };

  const handleJsonImport = async () => {
    setImporting(true);
    setStatusMsg(null);
    try {
      const parsed = JSON.parse(jsonInput);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const res = await pyqLibraryApi.importRecords(arr, importSource);
      setStatusMsg({
        ok: true,
        text: `Batch import complete: ${res.imported} added, ${res.duplicates} duplicates skipped, ${res.failed} failed.`,
      });
      setJsonInput('');
      await loadLibrary();
      onDataChanged?.();
    } catch (err) {
      setStatusMsg({ ok: false, text: err instanceof Error ? err.message : 'Invalid JSON format.' });
    } finally {
      setImporting(false);
    }
  };

  const selectedShift = useMemo(
    () => shiftPapers.find((p) => p.key === selectedShiftKey) || null,
    [shiftPapers, selectedShiftKey]
  );

  const tabs: Array<{ id: LibraryTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview & Tracker', icon: LayoutDashboard },
    { id: 'Physics', label: 'Physics', icon: Atom },
    { id: 'Chemistry', label: 'Chemistry', icon: FlaskConical },
    { id: 'Mathematics', label: 'Mathematics', icon: Sigma },
    { id: 'shifts', label: 'Shift-Wise Papers', icon: Calendar },
    { id: 'import', label: 'Authorized Import', icon: Upload },
  ];

  const renderQuestionList = (list: MasterPyqRecord[]) => {
    if (list.length === 0) {
      return (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
          <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-base font-medium text-slate-900 dark:text-white">
            No imported PYQs match these filters yet.
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-xl mx-auto">
            Upload your official JEE Main / Advanced PDFs or import authorized JSON exports to populate this library with real questions, diagrams, and answers.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={onOpenPdfUploader}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 text-white text-sm font-medium hover:bg-sky-500"
            >
              <FileUp className="w-4 h-4" />
              Upload Official PDF
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('import')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Authorized Import Form
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {list.map((q, idx) => {
          const st = SUBJECT_STYLES[q.subject];
          return (
            <article
              key={q.id}
              className={`rounded-2xl border ${st.border} ${st.surface} p-5 space-y-4`}
            >
              {/* Unboxed clean metadata header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  <span className={`font-mono-tabular font-semibold ${st.text}`}>
                    Q{q.questionNumber || (page - 1) * 20 + idx + 1}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-medium ${st.text}`}>{q.subject}</span>
                  <span aria-hidden="true">·</span>
                  <span>{q.chapter}</span>
                  <span aria-hidden="true">·</span>
                  <span>{q.exam} {q.year}</span>
                  {q.shift && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{q.shift}</span>
                    </>
                  )}
                  {q.paper && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{q.paper}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{q.questionType.replace('_', ' ')}</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{q.source}</span>
                  {q.sourceUrl && (
                    <a
                      href={q.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      Source <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(q.id)}
                    aria-label="Delete record"
                    className="p-1 text-slate-400 hover:text-rose-600 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Statement */}
              <div className="text-base text-slate-900 dark:text-white leading-relaxed">
                <MathText text={q.statement} />
              </div>

              {/* Embedded Question Diagrams / Images */}
              {q.images && q.images.length > 0 && (
                <div className="flex flex-wrap gap-3">
                  {q.images.map((img, i) => (
                    <figure
                      key={i}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-2 max-w-md"
                    >
                      <img
                        src={img.dataUrl}
                        alt={img.description || `Question ${q.questionNumber} diagram`}
                        className="max-h-64 w-auto object-contain rounded"
                        referrerPolicy="no-referrer"
                      />
                      {img.description && (
                        <figcaption className="text-xs text-slate-500 mt-1">
                          {img.description}
                        </figcaption>
                      )}
                    </figure>
                  ))}
                </div>
              )}

              {/* Options */}
              {q.options && q.options.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {q.options.map((opt) => (
                    <div
                      key={opt.id}
                      className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                    >
                      <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                        ({opt.id})
                      </span>
                      <MathText text={opt.text} />
                    </div>
                  ))}
                </div>
              )}

              {/* Strictly Separated Answers & Solutions Section */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                {/* Official Answer Box */}
                <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                    <span>Official Answer</span>
                    <span>
                      {q.verificationStatus === 'VERIFIED' ? 'Verified' : 'Needs Verification'}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-slate-900 dark:text-white">
                    {q.officialAnswer || 'Not imported yet (do not confuse with AI answer)'}
                  </div>
                  {q.websiteExplanation && (
                    <div className="text-xs text-slate-700 dark:text-slate-200 pt-1">
                      <strong>Source Explanation: </strong>
                      <MathText text={q.websiteExplanation} />
                    </div>
                  )}
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={officialDrafts[q.id] ?? ''}
                      onChange={(e) =>
                        setOfficialDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder="Enter official key (e.g. B or 4.5)"
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveOfficialAnswer(q.id)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium shrink-0"
                    >
                      Verify
                    </button>
                  </div>
                </div>

                {/* Independently Generated AI Solution Box */}
                <div className="rounded-xl bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200/80 dark:border-violet-800/50 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-violet-800 dark:text-violet-300">
                      AI-Generated Solution (Not Official)
                    </span>
                    <button
                      type="button"
                      disabled={solvingId === q.id}
                      onClick={() => void handleGenerateAiSolution(q)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium disabled:opacity-50"
                    >
                      {solvingId === q.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Sparkles className="w-3 h-3" />
                      )}
                      {q.aiSolution ? 'Re-Solve with AI' : 'Generate AI Solution'}
                    </button>
                  </div>

                  {q.aiAnswer || q.aiSolution ? (
                    <div className="space-y-1.5 text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                      <div>
                        <strong>AI Answer: </strong>
                        <span className="font-mono-tabular font-semibold text-violet-700 dark:text-violet-300">
                          {q.aiAnswer || '—'}
                        </span>
                      </div>
                      {q.aiFormulas && (
                        <div>
                          <strong>Formulas: </strong>
                          <MathText text={q.aiFormulas} />
                        </div>
                      )}
                      {q.aiSolution && (
                        <div>
                          <MathText text={q.aiSolution} />
                        </div>
                      )}
                      {q.aiConcept && (
                        <div className="text-slate-600 dark:text-slate-300">
                          <strong>Concept: </strong>
                          <MathText text={q.aiConcept} />
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Click Generate AI Solution to create a step-by-step calculation and formula breakdown using Gemini.
                    </p>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* JDT Glass Header */}
      <section className="jdt-glass rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <AppLogo size="lg" className="shadow-[0_0_22px_rgba(56,189,248,0.35)] mt-0.5" />
            <div className="space-y-1">
              <div className="text-xs font-medium text-sky-700 dark:text-cyan-300">
                JEE Main &amp; JEE Advanced Archive
              </div>
              <h1 className="jdt-block-title text-2xl sm:text-3xl text-slate-900 dark:text-white jdt-text-glow">
                JEE Master PYQ Library 2027
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl">
                Organized previous-year questions across Physics, Chemistry, and Mathematics — with shift-wise papers, separated Official vs AI-Generated solutions, and 4-type PDF exports.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenPdfUploader}
              className="jdt-block-btn jdt-glow-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 via-violet-600 to-fuchsia-500 text-white text-sm"
            >
              <FileUp className="w-4 h-4" />
              Upload PDF Paper
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const activeColor =
              tab.id === 'Physics'
                ? 'bg-sky-600 text-white'
                : tab.id === 'Chemistry'
                  ? 'bg-emerald-600 text-white'
                  : tab.id === 'Mathematics'
                    ? 'bg-violet-600 text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm';
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setPage(1);
                  setSelectedShiftKey(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition ${
                  active ? activeColor : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Status Message */}
        {statusMsg && (
          <div
            className={`rounded-xl px-4 py-2.5 text-sm border ${
              statusMsg.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
            }`}
          >
            {statusMsg.text}
          </div>
        )}
      </section>

      {/* TAB 1: OVERVIEW & COMPLETENESS TRACKER */}
      {activeTab === 'overview' && completeness && (
        <div className="space-y-6">
          {/* Completeness Notice */}
          <div className="rounded-2xl border border-sky-200 dark:border-cyan-500/35 bg-sky-50/75 dark:bg-sky-950/35 p-4 text-sm text-slate-800 dark:text-cyan-100">
            <strong>Real Imported Records Only:</strong> This library stores only your uploaded PDFs, authorized JSON imports, and verified entries — never fabricated sample questions.
          </div>

          {/* Completeness Tracker Metrics */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="text-xs text-slate-500">Total Discovered</div>
              <div className="font-mono-tabular text-3xl font-semibold text-slate-900 dark:text-white mt-1">
                {completeness.totalDiscovered}
              </div>
              <div className="text-xs text-slate-500 mt-1">Imported / logged</div>
            </div>
            <div className="rounded-2xl border border-sky-200 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/30 p-5">
              <div className="text-xs text-sky-700 dark:text-sky-300">Total Extracted</div>
              <div className="font-mono-tabular text-3xl font-semibold text-slate-900 dark:text-white mt-1">
                {completeness.totalExtracted}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">Unique deduplicated IDs</div>
            </div>
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-5">
              <div className="text-xs text-emerald-700 dark:text-emerald-300">With Official Answers</div>
              <div className="font-mono-tabular text-3xl font-semibold text-slate-900 dark:text-white mt-1">
                {completeness.withOfficialAnswer}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                {completeness.withAiSolution} with AI solutions
              </div>
            </div>
            <div className="rounded-2xl border border-violet-200 dark:border-violet-800/60 bg-violet-50/70 dark:bg-violet-950/30 p-5">
              <div className="text-xs text-violet-700 dark:text-violet-300">Requiring Verification</div>
              <div className="font-mono-tabular text-3xl font-semibold text-slate-900 dark:text-white mt-1">
                {completeness.needsVerification}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                {completeness.missingPagesCount} missing pages · {completeness.failedRecordsCount} failed
              </div>
            </div>
          </section>

          {/* Three Pastel Subject Library Cards */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(['Physics', 'Chemistry', 'Mathematics'] as Subject[]).map((subj) => {
              const st = SUBJECT_STYLES[subj];
              const Icon = st.icon;
              const count = completeness.bySubject[subj] || 0;
              const pct = completeness.totalExtracted > 0 ? Math.round((count / completeness.totalExtracted) * 100) : 0;
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setActiveTab(subj)}
                  className={`text-left rounded-2xl border ${st.border} ${st.bg} p-5 space-y-3 hover:brightness-[0.98] transition`}
                >
                  <div className="flex items-center justify-between">
                    <div className={`flex items-center gap-2 font-semibold ${st.text}`}>
                      <Icon className="w-5 h-5" />
                      {subj} Library
                    </div>
                    <span className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                      {count}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/80 dark:bg-slate-800 overflow-hidden">
                    <div className={`h-full ${st.bar} rounded-full`} style={{ width: `${pct}%` }} />
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    JEE Main &amp; Advanced · {pct}% of imported library
                  </div>
                </button>
              );
            })}
          </section>

          {/* Collection Status + Dynamic Years */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Collection Verification Status
              </h2>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {completeness.allCollectedClaimAllowed
                  ? 'All discovered records verified'
                  : 'Incomplete — additional records not yet imported or verified'}
              </span>
            </div>
            <div className="text-sm text-slate-600 dark:text-slate-300">
              <strong>Years Present: </strong>
              {completeness.availableYears.length > 0 ? completeness.availableYears.join(', ') : 'None imported yet'}
            </div>
            <div className="text-sm text-slate-600 dark:text-slate-300">
              <strong>Breakdown: </strong>
              JEE Main: {completeness.byExam['JEE Main']} · JEE Advanced: {completeness.byExam['JEE Advanced']} · Website Explanations: {completeness.withWebsiteExplanation} · AI Solutions: {completeness.withAiSolution}
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveTab('shifts')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs sm:text-sm font-medium"
              >
                <Calendar className="w-4 h-4" />
                Open Shift-Wise Papers ({shiftPapers.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('import')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-medium"
              >
                <Upload className="w-4 h-4" />
                Import Authorized Questions
              </button>
            </div>
          </section>
        </div>
      )}

      {/* TABS 2, 3, 4: PHYSICS, CHEMISTRY, MATHEMATICS LIBRARIES */}
      {(activeTab === 'Physics' || activeTab === 'Chemistry' || activeTab === 'Mathematics') && (
        <div className="space-y-5">
          {/* 8-Filter Bar + 4-Type PDF Export */}
          <section className={`rounded-2xl border ${SUBJECT_STYLES[activeTab].border} ${SUBJECT_STYLES[activeTab].bg} p-5 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className={`text-lg font-semibold ${SUBJECT_STYLES[activeTab].text}`}>
                  {activeTab} Library ({total} questions)
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Filter by exam, year, chapter, shift, paper, difficulty, and question type.
                </p>
              </div>
              {/* 4 Document Type PDF Export Controls */}
              <div className="flex flex-wrap gap-1.5">
                {([
                  { id: 'QUESTIONS', label: 'A. Questions PDF' },
                  { id: 'ANSWER_KEY', label: 'B. Answer Key PDF' },
                  { id: 'SOLUTIONS', label: 'C. Solutions PDF' },
                  { id: 'COMBINED', label: 'D. Combined Book' },
                ] as const).map((docBtn) => (
                  <button
                    key={docBtn.id}
                    type="button"
                    disabled={exporting || total === 0}
                    onClick={() => void handleExportPdf(docBtn.id)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-40 ${
                      docBtn.id === 'COMBINED'
                        ? SUBJECT_STYLES[activeTab].button
                        : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50'
                    }`}
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    {docBtn.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="relative sm:col-span-2 lg:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search statement, chapter, formula, answer..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <select
                value={exam}
                onChange={(e) => {
                  setExam(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              >
                <option value="ALL">All Exams (Main &amp; Adv)</option>
                <option value="JEE Main">JEE Main</option>
                <option value="JEE Advanced">JEE Advanced</option>
              </select>
              <select
                value={year}
                onChange={(e) => {
                  setYear(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              >
                <option value="ALL">All Available Years</option>
                {(completeness?.availableYears || []).map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
              <select
                value={chapter}
                onChange={(e) => {
                  setChapter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              >
                <option value="ALL">All Chapters</option>
                {(completeness?.availableChapters || []).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={shift}
                onChange={(e) => {
                  setShift(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              >
                <option value="ALL">All Shifts</option>
                {(completeness?.availableShifts || []).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <select
                value={paper}
                onChange={(e) => {
                  setPaper(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              >
                <option value="ALL">All Papers (Paper 1/2)</option>
                <option value="Paper 1">Paper 1</option>
                <option value="Paper 2">Paper 2</option>
              </select>
              <select
                value={difficulty}
                onChange={(e) => {
                  setDifficulty(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              >
                <option value="ALL">All Difficulties</option>
                <option value="Fundamental">Fundamental</option>
                <option value="JEE Main">JEE Main</option>
                <option value="JEE Advanced">JEE Advanced</option>
              </select>
              <select
                value={questionType}
                onChange={(e) => {
                  setQuestionType(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              >
                <option value="ALL">All Question Types</option>
                <option value="SINGLE_MCQ">Single MCQ</option>
                <option value="MULTIPLE_MCQ">Multiple MCQ</option>
                <option value="NUMERICAL">Numerical</option>
                <option value="INTEGER">Integer</option>
                <option value="ASSERTION_REASON">Assertion-Reason</option>
                <option value="MATCH_FOLLOWING">Match Following</option>
              </select>
            </div>
          </section>

          {loading ? (
            <div className="p-10 text-center text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
              Loading {activeTab} questions...
            </div>
          ) : (
            renderQuestionList(questions)
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-sm">
              <span className="text-slate-600 dark:text-slate-300">
                Page {page} of {totalPages} ({total} questions)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: DEDICATED SHIFT-WISE PAPERS */}
      {activeTab === 'shifts' && (
        <div className="space-y-5">
          {selectedShift ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <button
                    type="button"
                    onClick={() => setSelectedShiftKey(null)}
                    className="text-xs font-medium text-sky-700 dark:text-sky-300 hover:underline mb-1"
                  >
                    ← Back to all shift-wise papers
                  </button>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {selectedShift.exam} {selectedShift.year} — {selectedShift.shift} ({selectedShift.paper})
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {selectedShift.examDate || 'Date not specified'} · {selectedShift.totalQuestions} questions · P: {selectedShift.subjects.Physics} / C: {selectedShift.subjects.Chemistry} / M: {selectedShift.subjects.Mathematics}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {([
                    { id: 'QUESTIONS', label: 'A. Paper PDF' },
                    { id: 'ANSWER_KEY', label: 'B. Key PDF' },
                    { id: 'SOLUTIONS', label: 'C. Solutions PDF' },
                    { id: 'COMBINED', label: 'D. Combined Book' },
                  ] as const).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() =>
                        void handleExportPdf(
                          b.id,
                          selectedShift.questions,
                          `${selectedShift.exam}-${selectedShift.year}-${selectedShift.shift}-${selectedShift.paper}`
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-700 text-xs font-medium text-slate-800 dark:text-slate-100"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>
              {renderQuestionList(selectedShift.questions)}
            </div>
          ) : shiftPapers.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
              <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-base font-medium text-slate-900 dark:text-white">
                No shift-wise papers imported yet.
              </p>
              <button
                type="button"
                onClick={onOpenPdfUploader}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 text-white text-sm font-medium"
              >
                <FileUp className="w-4 h-4" />
                Upload Shift Paper PDF
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {shiftPapers.map((p) => (
                <div
                  key={p.key}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs text-slate-500">
                        {p.exam} · {p.year}{p.examDate ? ` · ${p.examDate}` : ''}
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                        {p.shift} — {p.paper}
                      </h3>
                    </div>
                    <span className="font-mono-tabular text-lg font-semibold text-sky-700 dark:text-sky-300">
                      {p.totalQuestions} Qs
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Physics: {p.subjects.Physics} · Chemistry: {p.subjects.Chemistry} · Mathematics: {p.subjects.Mathematics}
                  </div>
                  <div className="text-xs text-slate-500">
                    Official answers: {p.withOfficialAnswer}/{p.totalQuestions} · AI solutions: {p.withAiSolution}/{p.totalQuestions}
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSelectedShiftKey(p.key)}
                      className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
                    >
                      Open Shift Paper
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleExportPdf(
                          'COMBINED',
                          p.questions,
                          `${p.exam}-${p.year}-${p.shift}-${p.paper}`
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      Combined PDF
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: AUTHORIZED IMPORT WORKFLOW */}
      {activeTab === 'import' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Single Question + Image Diagram Attachment */}
          <form
            onSubmit={(e) => void handleSingleImport(e)}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              Add Original Question (with Image/Diagram)
            </h2>
            <div className="grid grid-cols-2 gap-2.5 text-sm">
              <select
                value={singleForm.exam}
                onChange={(e) => setSingleForm((p) => ({ ...p, exam: e.target.value as PyqExamType }))}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="JEE Main">JEE Main</option>
                <option value="JEE Advanced">JEE Advanced</option>
              </select>
              <input
                type="text"
                value={singleForm.year}
                onChange={(e) => setSingleForm((p) => ({ ...p, year: e.target.value }))}
                placeholder="Year (e.g. 2025)"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={singleForm.shift}
                onChange={(e) => setSingleForm((p) => ({ ...p, shift: e.target.value }))}
                placeholder="Shift (e.g. 22 Jan Shift 1)"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <select
                value={singleForm.paper}
                onChange={(e) => setSingleForm((p) => ({ ...p, paper: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="Paper 1">Paper 1</option>
                <option value="Paper 2">Paper 2</option>
              </select>
              <select
                value={singleForm.subject}
                onChange={(e) => setSingleForm((p) => ({ ...p, subject: e.target.value as Subject }))}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="Physics">Physics</option>
                <option value="Chemistry">Chemistry</option>
                <option value="Mathematics">Mathematics</option>
              </select>
              <input
                type="text"
                value={singleForm.chapter}
                onChange={(e) => setSingleForm((p) => ({ ...p, chapter: e.target.value }))}
                placeholder="Chapter name"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <textarea
              rows={3}
              value={singleForm.statement}
              onChange={(e) => setSingleForm((p) => ({ ...p, statement: e.target.value }))}
              placeholder="Paste original question statement (supports LaTeX inside $...$)..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
            <div className="grid grid-cols-2 gap-2 text-sm">
              <input placeholder="Option A" value={singleForm.optA} onChange={(e) => setSingleForm((p) => ({ ...p, optA: e.target.value }))} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input placeholder="Option B" value={singleForm.optB} onChange={(e) => setSingleForm((p) => ({ ...p, optB: e.target.value }))} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input placeholder="Option C" value={singleForm.optC} onChange={(e) => setSingleForm((p) => ({ ...p, optC: e.target.value }))} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input placeholder="Option D" value={singleForm.optD} onChange={(e) => setSingleForm((p) => ({ ...p, optD: e.target.value }))} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <input placeholder="Official Answer (optional)" value={singleForm.officialAnswer} onChange={(e) => setSingleForm((p) => ({ ...p, officialAnswer: e.target.value }))} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input placeholder="Source reference URL (optional)" value={singleForm.sourceUrl} onChange={(e) => setSingleForm((p) => ({ ...p, sourceUrl: e.target.value }))} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-sky-700 dark:text-sky-300 cursor-pointer">
              <ImagePlus className="w-4 h-4" />
              <span>Attach Diagram / Image (PNG/JPG)</span>
              <input type="file" accept="image/*" onChange={handleImagePick} className="hidden" />
            </label>
            {singleImageDataUrl && (
              <img src={singleImageDataUrl} alt="Preview" className="max-h-32 rounded border border-slate-200" />
            )}
            <button
              type="submit"
              disabled={importing}
              className="w-full py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-sm font-medium disabled:opacity-50"
            >
              {importing ? 'Importing...' : 'Save to Master PYQ Library'}
            </button>
          </form>

          {/* Batch JSON Authorized Import */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Upload className="w-5 h-5 text-violet-600" />
              Batch Authorized JSON Import
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Paste a JSON array of permitted question exports. Duplicates are automatically prevented via unique SHA-1 fingerprint IDs.
            </p>
            <select
              value={importSource}
              onChange={(e) => setImportSource(e.target.value as PyqSourceType)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="Authorized JSON/CSV Import">Authorized JSON/CSV Import</option>
              <option value="Official PDF Upload">Official PDF Upload</option>
            </select>
            <textarea
              rows={9}
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder={`[\n  {\n    "exam": "JEE Main",\n    "year": "2024",\n    "shift": "27 Jan Shift 1",\n    "paper": "Paper 1",\n    "subject": "Physics",\n    "chapter": "Electrostatics",\n    "statement": "Question text...",\n    "options": [{"id":"A","text":"..."},{"id":"B","text":"..."}],\n    "officialAnswer": "A"\n  }\n]`}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={importing || !jsonInput.trim()}
                onClick={() => void handleJsonImport()}
                className="flex-1 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium disabled:opacity-50"
              >
                {importing ? 'Importing...' : 'Import Batch JSON'}
              </button>
              <button
                type="button"
                onClick={onOpenPdfUploader}
                className="px-4 py-2.5 rounded-lg border border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300 text-sm font-medium"
              >
                Use PDF OCR
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
