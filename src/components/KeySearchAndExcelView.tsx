import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Filter,
  LayoutGrid,
  Lightbulb,
  Loader2,
  Search,
  ShieldCheck,
  Table2,
  X,
  Zap,
} from 'lucide-react';
import type {
  KeySearchResponse,
  MasterKeySearchRecord,
  SearchScope,
  Subject,
} from '../shared/jdtTypes';
import { jdtApi } from '../utils/apiClient';
import { MathText } from './MathText';

interface KeySearchAndExcelViewProps {
  initialQuery?: string;
  onStartExam?: (testId: string) => void;
}

const YEARS_LIST = Array.from({ length: 27 }, (_, i) => String(2026 - i));

export const KeySearchAndExcelView: React.FC<KeySearchAndExcelViewProps> = ({
  initialQuery = '',
  onStartExam,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [scope, setScope] = useState<SearchScope>('ALL');
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [testId, setTestId] = useState('ALL');
  const [subject, setSubject] = useState<'ALL' | Subject>('ALL');
  const [difficulty, setDifficulty] = useState('ALL');
  const [year, setYear] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);

  const [displayMode, setDisplayMode] = useState<'tracker' | 'table' | 'cards'>('tracker');
  const [activeIdx, setActiveIdx] = useState(0);
  const [showSolution, setShowSolution] = useState(true);

  const [data, setData] = useState<KeySearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'xlsx' | 'csv' | 'all_xlsx' | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  useEffect(() => {
    setQuery(initialQuery);
    setDebouncedQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 170);
    return () => window.clearTimeout(t);
  }, [query]);

  const fetchResults = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await jdtApi.searchKeys({
        scope,
        q: debouncedQuery.trim(),
        testId,
        subject,
        difficulty,
        year,
        status,
        page,
        pageSize: 40,
      });
      setData(res);
      setActiveIdx(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to search answer keys.');
    } finally {
      setLoading(false);
    }
  }, [scope, debouncedQuery, testId, subject, difficulty, year, status, page]);

  useEffect(() => {
    void fetchResults();
  }, [fetchResults]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const inField = tag === 'input' || tag === 'textarea' || tag === 'select';
      if (e.key === '/' && !inField) {
        e.preventDefault();
        inputRef.current?.focus();
        return;
      }
      if (!inField && displayMode === 'tracker' && data && data.items.length > 0) {
        if (e.key === 'ArrowRight') {
          setActiveIdx((i) => Math.min(data.items.length - 1, i + 1));
        } else if (e.key === 'ArrowLeft') {
          setActiveIdx((i) => Math.max(0, i - 1));
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [displayMode, data]);

  const handleExport = async (kind: 'xlsx' | 'csv' | 'all_xlsx') => {
    setExporting(kind);
    setExportNotice(null);
    try {
      if (kind === 'all_xlsx') {
        await jdtApi.downloadExcelExport({ scope: 'PALETTE', format: 'xlsx' });
        setExportNotice('Exported uploaded papers, answer keys, and solutions to Excel (.xlsx).');
      } else {
        await jdtApi.downloadExcelExport({
          scope,
          q: debouncedQuery.trim(),
          testId,
          subject,
          difficulty,
          year,
          status,
          format: kind,
        });
        setExportNotice(
          `Exported matching question(s) and aligned answer keys to ${kind.toUpperCase()}.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Excel export failed.');
    } finally {
      setExporting(null);
    }
  };

  const resetFilters = () => {
    setScope('ALL');
    setQuery('');
    setDebouncedQuery('');
    setTestId('ALL');
    setSubject('ALL');
    setDifficulty('ALL');
    setYear('ALL');
    setStatus('ALL');
    setPage(1);
  };

  const items = data?.items ?? [];
  const activeItem: MasterKeySearchRecord | null = items[activeIdx] ?? items[0] ?? null;

  const subjectBadge = (subj: Subject) =>
    subj === 'Physics'
      ? 'text-sky-700 dark:text-cyan-300 border-sky-300 dark:border-cyan-500/50 bg-sky-50 dark:bg-cyan-950/60'
      : subj === 'Chemistry'
        ? 'text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/50 bg-emerald-50 dark:bg-emerald-950/60'
        : 'text-violet-700 dark:text-violet-300 border-violet-300 dark:border-violet-500/50 bg-violet-50 dark:bg-violet-950/60';

  return (
    <div className="space-y-6">
      <section className="jdt-glass rounded-3xl p-6 sm:p-8 border border-sky-300/70 dark:border-cyan-500/40 jdt-glow-sky space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="jdt-block-title jdt-text-glow text-3xl sm:text-4xl text-slate-900 dark:text-white flex items-center gap-3">
              <Search className="w-8 h-8 text-sky-600 dark:text-cyan-400 shrink-0" />
              <span>
                Fast Key Search{' '}
                <span className="jdt-cursive text-sky-600 dark:text-cyan-300 font-bold text-3xl sm:text-4xl">
                  10,000+ Questions
                </span>
              </span>
            </h1>
            <p className="text-base sm:text-lg text-slate-700 dark:text-slate-200 max-w-3xl">
              Search instantaneously across your uploaded papers, all 5,000 Question Bank PYQs, and all 5,000 Practice Bank PYQs with Next / Previous tracking and Excel export.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={Boolean(exporting)}
              onClick={() => void handleExport('xlsx')}
              className="jdt-block-btn jdt-glow-emerald inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 text-white text-sm sm:text-base shadow-lg hover:brightness-105 disabled:opacity-60 min-h-[48px] whitespace-nowrap"
            >
              {exporting === 'xlsx' ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-5 h-5" />
              )}
              <span>Export Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              disabled={Boolean(exporting) || items.length === 0}
              onClick={() => void handleExport('csv')}
              className="jdt-block-btn inline-flex items-center gap-2 px-4 py-3 rounded-2xl border border-sky-400/70 dark:border-cyan-400/60 bg-white dark:bg-slate-900/90 text-sky-800 dark:text-cyan-300 text-sm sm:text-base hover:bg-sky-50 dark:hover:bg-slate-800 disabled:opacity-50 min-h-[48px] whitespace-nowrap"
            >
              {exporting === 'csv' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Scope Selector Tabs */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['ALL', 'All Banks (10,000+)'],
              ['PALETTE', 'Uploaded Papers'],
              ['QUESTION_BANK', 'Question Bank (5,000 PYQs)'],
              ['PRACTICE_BANK', 'Practice Bank (5,000 PYQs)'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setScope(id);
                setTestId('ALL');
                setPage(1);
              }}
              className={`jdt-block-btn px-4 py-2 rounded-xl text-sm border transition ${
                scope === id
                  ? 'bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-600 text-white border-transparent jdt-glow-sky'
                  : 'bg-white dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-cyan-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Big Luminous Instant Search Bar */}
        <div className="relative jdt-glow-input rounded-2xl border-2 border-sky-300/80 dark:border-cyan-500/60 bg-white dark:bg-slate-950/90 transition">
          <Search className="w-6 h-6 text-sky-600 dark:text-cyan-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type Q1, chapter, formula, answer (A/B/C/D), or keyword..."
            aria-label="Fast search all questions and answer keys"
            className="w-full pl-14 pr-24 py-4 bg-transparent text-lg font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search query"
              className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              <X className="w-4 h-4" />
              Clear
            </button>
          )}
        </div>

        {/* Multi-Facet Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {scope === 'PALETTE' ? (
            <select
              aria-label="Filter by test paper"
              value={testId}
              onChange={(e) => {
                setTestId(e.target.value);
                setPage(1);
              }}
              className="jdt-glow-input px-3.5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-base"
            >
              <option value="ALL">All Papers ({data?.tests.length ?? 0})</option>
              {data?.tests.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.questionCount} Qs)
                </option>
              ))}
            </select>
          ) : (
            <select
              aria-label="Filter by year"
              value={year}
              onChange={(e) => {
                setYear(e.target.value);
                setPage(1);
              }}
              className="jdt-glow-input px-3.5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-base"
            >
              <option value="ALL">Years 2000–2026</option>
              {YEARS_LIST.map((y) => (
                <option key={y} value={y}>PYQ {y}</option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter by subject"
            value={subject}
            onChange={(e) => {
              setSubject(e.target.value as 'ALL' | Subject);
              setPage(1);
            }}
            className="jdt-glow-input px-3.5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-base"
          >
            <option value="ALL">All Subjects</option>
            <option value="Physics">Physics</option>
            <option value="Chemistry">Chemistry</option>
            <option value="Mathematics">Mathematics</option>
          </select>

          <select
            aria-label="Filter by difficulty"
            value={difficulty}
            onChange={(e) => {
              setDifficulty(e.target.value);
              setPage(1);
            }}
            className="jdt-glow-input px-3.5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-base"
          >
            <option value="ALL">All Difficulties</option>
            <option value="Fundamental">Fundamental</option>
            <option value="JEE Main">JEE Main</option>
            <option value="JEE Advanced">JEE Advanced</option>
          </select>

          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="jdt-glow-input px-3.5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-base"
          >
            <option value="ALL">All Statuses</option>
            <option value="VERIFIED">Verified Keys</option>
            <option value="CORRECT">My Correct</option>
            <option value="INCORRECT">Needs Review</option>
            <option value="UNATTEMPTED">Unattempted</option>
          </select>

          <button
            type="button"
            onClick={resetFilters}
            className="jdt-block-btn inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Filter className="w-4 h-4" />
            Reset Filters
          </button>
        </div>

        {/* Summary Counters + View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3 text-base font-semibold text-slate-700 dark:text-slate-200">
            <span className="font-mono-tabular text-sky-700 dark:text-cyan-300">
              {(data?.matched ?? 0).toLocaleString()} / {(data?.total ?? 0).toLocaleString()} matched
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular text-emerald-700 dark:text-emerald-300">
              {(data?.stats.verifiedCount ?? 0).toLocaleString()} verified keys
            </span>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
            {(
              [
                ['tracker', 'Next Tracker', ChevronRight],
                ['table', 'Key Grid', Table2],
                ['cards', 'Cards', LayoutGrid],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setDisplayMode(id)}
                className={`jdt-block-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm transition whitespace-nowrap ${
                  displayMode === id
                    ? 'bg-gradient-to-r from-sky-500 to-violet-600 text-white jdt-glow-violet'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
        </div>

        {exportNotice && (
          <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-400/70 px-4 py-3 text-base font-semibold text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              {exportNotice}
            </span>
            <button type="button" onClick={() => setExportNotice(null)} aria-label="Dismiss notice">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-2xl bg-amber-50 dark:bg-amber-950/70 border border-amber-400 px-4 py-3 text-base font-semibold text-amber-900 dark:text-amber-100">
            {error}
          </div>
        )}
      </section>

      {loading ? (
        <div className="jdt-glass rounded-3xl p-12 text-center text-lg font-medium text-slate-700 dark:text-slate-200">
          <Loader2 className="w-8 h-8 animate-spin text-sky-500 dark:text-cyan-400 mx-auto mb-3" />
          Searching papers, Question Bank, and Practice Bank...
        </div>
      ) : items.length === 0 ? (
        <div className="jdt-glass rounded-3xl p-10 text-center space-y-3">
          <p className="jdt-block-title text-2xl text-slate-900 dark:text-white">
            No matching questions found
          </p>
          <p className="text-base text-slate-600 dark:text-slate-300">
            Try clearing your search or switching scope above.
          </p>
        </div>
      ) : displayMode === 'tracker' && activeItem ? (
        <section className="jdt-glass rounded-3xl p-6 sm:p-8 border border-violet-300/70 dark:border-violet-500/50 jdt-glow-violet space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono-tabular text-2xl font-extrabold text-sky-700 dark:text-cyan-300 jdt-text-glow">
                {activeIdx + 1} / {items.length}
              </span>
              <span className={`px-3 py-1 rounded-xl border text-sm font-semibold ${subjectBadge(activeItem.subject)}`}>
                {activeItem.subject}
              </span>
              <span className="text-base font-semibold text-slate-700 dark:text-slate-200">
                Q{activeItem.questionNumber} · {activeItem.chapter}
              </span>
              {activeItem.bankLabel && (
                <span className="text-sm px-2.5 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-200">
                  {activeItem.bankLabel}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={activeIdx <= 0}
                onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                className="jdt-block-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm sm:text-base hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 min-h-[46px]"
              >
                <ChevronLeft className="w-5 h-5" />
                Prev
              </button>
              <button
                type="button"
                disabled={activeIdx >= items.length - 1}
                onClick={() => setActiveIdx((i) => Math.min(items.length - 1, i + 1))}
                className="jdt-block-btn jdt-glow-btn inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 via-violet-600 to-fuchsia-500 text-white text-sm sm:text-base disabled:opacity-40 min-h-[46px]"
              >
                Next Q&amp;A
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto pb-1">
            {items.map((it, idx) => (
              <button
                key={`${it.bankLabel}-${it.testId}-${it.questionId}-${idx}`}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`min-w-[44px] h-9 px-2.5 rounded-xl font-mono-tabular text-sm font-bold border transition ${
                  idx === activeIdx
                    ? 'bg-gradient-to-r from-sky-500 to-violet-600 text-white border-transparent jdt-glow-sky'
                    : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-sky-400'
                }`}
              >
                Q{it.questionNumber}
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-white/95 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-700 p-6 text-xl text-slate-900 dark:text-white leading-relaxed">
            <MathText text={activeItem.statement} />
          </div>

          {activeItem.options.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {activeItem.options.map((opt) => {
                const isKey = activeItem.correctAnswer
                  .split(',')
                  .map((s) => s.trim().toUpperCase())
                  .includes(opt.id.toUpperCase());
                return (
                  <div
                    key={opt.id}
                    className={`flex items-start gap-3.5 p-4 rounded-2xl border-2 text-lg ${
                      isKey
                        ? 'bg-emerald-50 dark:bg-emerald-950/80 border-emerald-400 text-emerald-950 dark:text-emerald-100 jdt-glow-emerald font-semibold'
                        : 'bg-white dark:bg-slate-900/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-xl font-mono-tabular text-base font-bold flex items-center justify-center shrink-0 ${
                        isKey ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                      }`}
                    >
                      {opt.id}
                    </span>
                    <span className="pt-0.5 leading-snug">
                      <MathText text={opt.text} />
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="rounded-2xl bg-gradient-to-r from-emerald-500/15 via-cyan-500/15 to-violet-500/15 dark:from-emerald-500/20 dark:via-cyan-500/20 dark:to-violet-500/20 border-2 border-emerald-400/70 p-5 flex flex-wrap items-center justify-between gap-4 jdt-glow-emerald">
            <div className="space-y-1">
              <div className="text-sm font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <ShieldCheck className="w-5 h-5" />
                Verified Answer Key ({activeItem.verificationStatus})
              </div>
              <div className="font-mono-tabular text-4xl font-extrabold text-emerald-900 dark:text-emerald-100 jdt-text-glow">
                {activeItem.correctAnswer}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowSolution((v) => !v)}
                className="jdt-block-btn px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-400 text-emerald-900 dark:text-emerald-200 text-sm min-h-[44px]"
              >
                {showSolution ? 'Hide Solution' : 'Show Solution'}
              </button>
              {onStartExam && activeItem.bankLabel === 'Uploaded Paper' && (
                <button
                  type="button"
                  onClick={() => onStartExam(activeItem.testId)}
                  className="jdt-block-btn px-4 py-2.5 rounded-xl bg-sky-600 text-white text-sm hover:bg-sky-500 min-h-[44px]"
                >
                  Open Exam Paper
                </button>
              )}
            </div>
          </div>

          {showSolution && (activeItem.formulaOrConcept || activeItem.stepByStepSolution) && (
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/90 border border-indigo-200 dark:border-indigo-500/40 p-5 space-y-3 text-lg text-slate-900 dark:text-slate-100">
              {activeItem.formulaOrConcept && (
                <div className="font-semibold text-indigo-800 dark:text-cyan-300">
                  Formula: <MathText text={activeItem.formulaOrConcept} />
                </div>
              )}
              {activeItem.stepByStepSolution && (
                <div className="leading-relaxed">
                  <MathText text={activeItem.stepByStepSolution} />
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 text-base">
                {activeItem.commonTraps && (
                  <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 flex items-start gap-2">
                    <Lightbulb className="w-5 h-5 shrink-0 mt-0.5" />
                    <span><strong>Caution:</strong> <MathText text={activeItem.commonTraps} /></span>
                  </div>
                )}
                {activeItem.fasterShortcut && (
                  <div className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-300 dark:border-teal-500/50 text-teal-900 dark:text-teal-200 flex items-start gap-2">
                    <Zap className="w-5 h-5 shrink-0 mt-0.5" />
                    <span><strong>Shortcut:</strong> <MathText text={activeItem.fasterShortcut} /></span>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      ) : displayMode === 'table' ? (
        <section className="jdt-glass rounded-3xl p-4 sm:p-6 overflow-x-auto border border-sky-200 dark:border-cyan-500/35">
          <table className="w-full text-left text-base">
            <thead>
              <tr className="jdt-block-title border-b border-slate-200 dark:border-slate-700 text-sm text-slate-700 dark:text-cyan-300">
                <th className="py-3 pr-3">Q#</th>
                <th className="py-3 pr-3">Source</th>
                <th className="py-3 pr-3">Subject</th>
                <th className="py-3 pr-3">Chapter</th>
                <th className="py-3 px-3">Key</th>
                <th className="py-3 pl-3 text-right">View</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r, idx) => (
                <tr
                  key={`${r.bankLabel}-${r.testId}-${r.questionId}-${idx}`}
                  className="border-b border-slate-200/70 dark:border-slate-800 hover:bg-sky-50/70 dark:hover:bg-slate-800/60 transition"
                >
                  <td className="py-3 pr-3 font-mono-tabular font-bold text-slate-900 dark:text-white whitespace-nowrap">
                    Q{r.questionNumber}
                  </td>
                  <td className="py-3 pr-3 text-sm text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {r.bankLabel || r.testTitle}
                  </td>
                  <td className="py-3 pr-3 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {r.subject}
                  </td>
                  <td className="py-3 pr-3 text-slate-700 dark:text-slate-300 max-w-[260px] truncate">
                    {r.chapter}
                  </td>
                  <td className="py-3 px-3">
                    <span className="inline-block px-3 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/90 border border-emerald-400 font-mono-tabular text-base font-bold text-emerald-900 dark:text-emerald-200">
                      {r.correctAnswer}
                    </span>
                  </td>
                  <td className="py-3 pl-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveIdx(idx);
                        setDisplayMode('tracker');
                      }}
                      className="jdt-block-btn px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs hover:bg-sky-500"
                    >
                      Open
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : (
        <section className="space-y-4">
          {items.map((r, idx) => (
            <article
              key={`${r.bankLabel}-${r.testId}-${r.questionId}-${idx}`}
              className="jdt-glass jdt-glow-hover rounded-3xl p-6 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-base font-semibold">
                  <span className="font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
                    Q{r.questionNumber}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-lg border text-sm ${subjectBadge(r.subject)}`}>
                    {r.subject}
                  </span>
                  <span className="text-slate-600 dark:text-slate-300">
                    {r.chapter} · {r.bankLabel || r.testTitle}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3.5 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950/90 border border-emerald-400 font-mono-tabular text-base font-bold text-emerald-900 dark:text-emerald-200 jdt-glow-emerald">
                    Key: {r.correctAnswer}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveIdx(idx);
                      setDisplayMode('tracker');
                    }}
                    className="jdt-block-btn px-3 py-1.5 rounded-xl bg-violet-600 text-white text-xs"
                  >
                    Track
                  </button>
                </div>
              </div>
              <div className="text-lg text-slate-900 dark:text-white leading-relaxed">
                <MathText text={r.statement} />
              </div>
            </article>
          ))}
        </section>
      )}

      {/* Server-side Pagination */}
      {data && data.totalPages > 1 && (
        <div className="jdt-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-base font-semibold text-slate-700 dark:text-slate-200">
            Page <span className="font-mono-tabular">{data.page}</span> of{' '}
            <span className="font-mono-tabular">{data.totalPages}</span> ({data.matched.toLocaleString()} matches)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="jdt-block-btn inline-flex items-center gap-1 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous Page
            </button>
            <button
              type="button"
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
              className="jdt-block-btn inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 text-white text-sm disabled:opacity-40"
            >
              Next Page
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
