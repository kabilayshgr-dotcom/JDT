import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Clock,
  Eraser,
  EyeOff,
  LayoutGrid,
  Lightbulb,
  List,
  Loader2,
  Send,
  ShieldCheck,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  CheckAnswerResult,
  ExamAttempt,
  PaletteQuestionPublic,
  PaletteTestDetail,
  StudentResponseItem,
  Subject,
} from '../shared/jdtTypes';
import { jdtApi } from '../utils/apiClient';
import { MathText } from './MathText';

interface ExamInterfaceViewProps {
  testId: string;
  onSubmitted: (
    attempt: ExamAttempt,
    generatedPracticeCount: number,
    warning?: string,
    practiceQueued?: boolean
  ) => void;
  onExitExam: () => void;
}

export const ExamInterfaceView: React.FC<ExamInterfaceViewProps> = ({
  testId,
  onSubmitted,
  onExitExam,
}) => {
  const [test, setTest] = useState<PaletteTestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [viewMode, setViewMode] = useState<'all' | 'single'>('all');
  const [subjectFilter, setSubjectFilter] = useState<'ALL' | Subject>('ALL');
  const [activeIndex, setActiveIndex] = useState(0);
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  // Student draft responses & pre-submission per-question answer checks
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [markedReview, setMarkedReview] = useState<Record<string, boolean>>({});
  const [timeSpentByQ, setTimeSpentByQ] = useState<Record<string, number>>({});
  const [checkedByQ, setCheckedByQ] = useState<Record<string, CheckAnswerResult>>({});
  const [checkingByQ, setCheckingByQ] = useState<Record<string, boolean>>({});
  const [checkErrorByQ, setCheckErrorByQ] = useState<Record<string, string | null>>({});
  const [secondsLeft, setSecondsLeft] = useState(3600);
  const [lastSavedAt, setLastSavedAt] = useState<string>('Auto-saved');

  const hasAutoSubmitted = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    jdtApi
      .getExamPaper(testId)
      .then(({ test: loaded }) => {
        if (!active) return;
        setTest(loaded);
        setSecondsLeft((loaded.config.durationMinutes || 60) * 60);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load examination paper.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [testId]);

  const filteredQuestions = useMemo(() => {
    if (!test) return [];
    if (subjectFilter === 'ALL') return test.questions;
    return test.questions.filter((q) => q.subject === subjectFilter);
  }, [test, subjectFilter]);

  // Countdown timer + per-second active question timing + auto-submit on expiry
  useEffect(() => {
    if (!test || submitting || loading) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (!hasAutoSubmitted.current) {
            hasAutoSubmitted.current = true;
            void handleFinalSubmit();
          }
          return 0;
        }
        return prev - 1;
      });
      const currentQ = filteredQuestions[activeIndex] ?? test.questions[0];
      if (currentQ) {
        setTimeSpentByQ((prev) => ({
          ...prev,
          [currentQ.id]: (prev[currentQ.id] || 0) + 1,
        }));
      }
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [test, submitting, loading, activeIndex, filteredQuestions]);

  const formatTimer = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };

  const setAnswer = (questionId: string, val: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: val }));
    setLastSavedAt(`Saved at ${new Date().toLocaleTimeString()}`);
  };

  const toggleMultiOption = (questionId: string, optionId: string) => {
    const current = (answers[questionId] || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = current.includes(optionId);
    const next = exists ? current.filter((o) => o !== optionId) : [...current, optionId].sort();
    setAnswer(questionId, next.join(','));
  };

  const setMatchPair = (questionId: string, leftLabel: string, rightId: string) => {
    const current = answers[questionId] || '';
    const map = new Map<string, string>();
    for (const part of current.split(',').filter(Boolean)) {
      const [l, r] = part.split('-');
      if (l && r) map.set(l.trim(), r.trim());
    }
    if (rightId) map.set(leftLabel, rightId);
    else map.delete(leftLabel);
    const serialized = Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([l, r]) => `${l}-${r}`)
      .join(',');
    setAnswer(questionId, serialized);
  };

  const clearResponse = (questionId: string) => {
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
    setCheckedByQ((prev) => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
    setCheckErrorByQ((prev) => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
    setLastSavedAt(`Cleared at ${new Date().toLocaleTimeString()}`);
  };

  const toggleReview = (questionId: string) => {
    setMarkedReview((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  };

  const handleCheckAnswer = async (q: PaletteQuestionPublic) => {
    if (!test) return;
    const ans = (answers[q.id] || '').trim();
    if (!ans || checkingByQ[q.id]) return;

    setCheckingByQ((prev) => ({ ...prev, [q.id]: true }));
    setCheckErrorByQ((prev) => ({ ...prev, [q.id]: null }));
    try {
      const result = await jdtApi.checkQuestionAnswer(test.id, q.id, ans);
      setCheckedByQ((prev) => ({ ...prev, [q.id]: result }));
    } catch (err) {
      setCheckErrorByQ((prev) => ({
        ...prev,
        [q.id]: err instanceof Error ? err.message : 'Unable to check answer right now.',
      }));
    } finally {
      setCheckingByQ((prev) => ({ ...prev, [q.id]: false }));
    }
  };

  const hideCheckedAnswer = (questionId: string) => {
    setCheckedByQ((prev) => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
  };

  const handleFinalSubmit = async () => {
    if (!test || submitting) return;
    setSubmitting(true);
    setShowSubmitModal(false);
    try {
      const responses: StudentResponseItem[] = test.questions.map((q) => ({
        questionId: q.id,
        answer: (answers[q.id] || '').trim(),
        markedForReview: Boolean(markedReview[q.id]),
        timeSpentSeconds: timeSpentByQ[q.id] || 0,
      }));
      const res = await jdtApi.submitExam(test.id, responses);
      onSubmitted(
        res.attempt,
        res.generatedPracticeCount,
        res.practiceGenerationWarning,
        res.practiceQueued
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed. Please retry.');
      setSubmitting(false);
      hasAutoSubmitted.current = false;
    }
  };

  const scrollToQuestion = (q: PaletteQuestionPublic, idxInFiltered: number) => {
    setActiveIndex(idxInFiltered);
    if (viewMode === 'all') {
      document.getElementById(`exam-q-${q.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  if (loading) {
    return (
      <div className="jdt-glass rounded-3xl p-10 text-center text-base font-semibold text-slate-700 dark:text-slate-200">
        Loading examination paper...
      </div>
    );
  }

  if (error || !test) {
    return (
      <div className="jdt-glass rounded-3xl p-8 text-center space-y-4">
        <p className="text-rose-700 dark:text-rose-300 font-bold text-base">{error || 'Examination unavailable.'}</p>
        <button
          type="button"
          onClick={onExitExam}
          className="jdt-block-btn px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-sm"
        >
          BACK TO QUESTION PALETTE
        </button>
      </div>
    );
  }

  const answeredCount = test.questions.filter((q) => Boolean(answers[q.id]?.trim())).length;
  const reviewCount = test.questions.filter((q) => Boolean(markedReview[q.id])).length;

  const renderQuestionCard = (q: PaletteQuestionPublic, idx: number) => {
    const currentAns = answers[q.id] || '';
    const isMarked = Boolean(markedReview[q.id]);
    const subjectAccent =
      q.subject === 'Physics'
        ? 'bg-sky-50 dark:bg-sky-950/80 border-sky-200 dark:border-cyan-500/40 text-sky-800 dark:text-cyan-300'
        : q.subject === 'Chemistry'
          ? 'bg-emerald-50 dark:bg-emerald-950/80 border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
          : 'bg-violet-50 dark:bg-violet-950/80 border-violet-200 dark:border-violet-500/40 text-violet-800 dark:text-violet-300';

    const matchSelectedMap = new Map<string, string>();
    if (q.type === 'MATCH_FOLLOWING' || q.type === 'MATRIX_MATCH') {
      for (const pair of currentAns.split(',').filter(Boolean)) {
        const [l, r] = pair.split('-');
        if (l && r) matchSelectedMap.set(l.trim(), r.trim());
      }
    }

    return (
      <article
        key={q.id}
        id={`exam-q-${q.id}`}
        onMouseEnter={() => setActiveIndex(idx)}
        className="jdt-glass rounded-3xl p-5 sm:p-6 space-y-4 border border-slate-200/90 dark:border-cyan-500/25"
      >
        {/* Question Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
            <span className="font-mono-tabular font-extrabold text-base text-slate-900 dark:text-cyan-300">
              Q{q.questionNumber}
            </span>
            <span className={`px-2.5 py-0.5 rounded-lg border font-bold ${subjectAccent}`}>
              {q.subject}
            </span>
            <span className="text-slate-600 dark:text-slate-300 font-medium">
              {q.chapter} · {q.type.replace('_', ' ')}
            </span>
          </div>
          <div className="text-xs sm:text-sm font-mono-tabular font-bold text-slate-600 dark:text-slate-300">
            +{q.positiveMarks} / -{q.negativeMarks}
            {q.partialMarking ? ' · Partial' : ''}
          </div>
        </div>

        {/* Question Statement */}
        <div className="text-base sm:text-lg text-slate-900 dark:text-white leading-relaxed">
          <MathText text={q.statement} />
        </div>

        {/* Preserved Original Diagram */}
        {q.diagram && (
          <div className="p-3.5 rounded-2xl bg-sky-50/70 dark:bg-sky-950/60 border border-sky-200/80 dark:border-cyan-500/40 space-y-2">
            <div className="text-xs sm:text-sm font-semibold text-sky-900 dark:text-cyan-200">{q.diagram.description}</div>
            {q.diagram.dataUrl && (
              <img
                src={q.diagram.dataUrl}
                alt={`Diagram for Question ${q.questionNumber}`}
                className="max-h-64 rounded-xl border border-sky-200 bg-white"
                referrerPolicy="no-referrer"
              />
            )}
          </div>
        )}

        {/* Answer Input by Question Type */}
        {(q.type === 'SINGLE_MCQ' ||
          q.type === 'ASSERTION_REASON' ||
          ((q.type === 'MATCH_FOLLOWING' || q.type === 'MATRIX_MATCH') &&
            (!q.matchRows || q.matchRows.length === 0) &&
            Array.isArray(q.options) &&
            q.options.length > 0)) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {q.options.map((opt) => {
              const selected = currentAns === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAnswer(q.id, opt.id)}
                  className={`flex items-start gap-3 p-4 rounded-2xl border-2 text-left transition min-h-[52px] ${
                    selected
                      ? 'bg-gradient-to-r from-sky-50 to-violet-50 dark:from-cyan-950/80 dark:to-violet-950/80 border-violet-500 dark:border-cyan-400 text-slate-900 dark:text-white jdt-glow-violet'
                      : 'bg-white dark:bg-slate-900/90 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-lg font-mono-tabular text-sm font-extrabold flex items-center justify-center shrink-0 ${
                      selected
                        ? 'bg-violet-600 dark:bg-cyan-500 text-white dark:text-slate-950'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {opt.id}
                  </span>
                  <span className="text-sm sm:text-base pt-0.5">
                    <MathText text={opt.text} />
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {q.type === 'MULTIPLE_MCQ' && (
          <div className="space-y-2">
            <p className="text-xs sm:text-sm font-bold text-indigo-700 dark:text-cyan-300">
              Select one or more correct options:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {q.options.map((opt) => {
                const selectedList = currentAns
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
                const selected = selectedList.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleMultiOption(q.id, opt.id)}
                    className={`flex items-start gap-3 p-4 rounded-2xl border-2 text-left transition min-h-[52px] ${
                      selected
                        ? 'bg-gradient-to-r from-teal-50 to-sky-50 dark:from-teal-950/80 dark:to-cyan-950/80 border-teal-500 dark:border-emerald-400 text-slate-900 dark:text-white jdt-glow-emerald'
                        : 'bg-white dark:bg-slate-900/90 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-lg font-mono-tabular text-sm font-extrabold flex items-center justify-center shrink-0 ${
                        selected ? 'bg-teal-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {opt.id}
                    </span>
                    <span className="text-sm sm:text-base pt-0.5">
                      <MathText text={opt.text} />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {(q.type === 'NUMERICAL' || q.type === 'INTEGER') && (
          <div className="max-w-xs space-y-1.5">
            <label htmlFor={`num-${q.id}`} className="jdt-block-title block text-xs text-slate-700 dark:text-slate-300">
              ENTER {q.type === 'INTEGER' ? 'INTEGER' : 'NUMERICAL'} VALUE
            </label>
            <input
              id={`num-${q.id}`}
              type="text"
              inputMode="decimal"
              placeholder={q.type === 'INTEGER' ? 'e.g. 20' : 'e.g. 9.81'}
              value={currentAns}
              onChange={(e) => setAnswer(q.id, e.target.value)}
              className="jdt-glow-input w-full px-4 py-3 rounded-xl border-2 border-slate-300 dark:border-cyan-500/40 bg-white dark:bg-slate-950 font-mono-tabular text-lg font-bold text-slate-900 dark:text-white focus:outline-none"
            />
          </div>
        )}

        {(q.type === 'MATCH_FOLLOWING' || q.type === 'MATRIX_MATCH') &&
          q.matchRows &&
          q.matchRightColumn && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div className="space-y-2">
                <div className="jdt-block-title text-xs text-slate-600 dark:text-slate-300">COLUMN I &amp; YOUR MATCHING</div>
                {q.matchRows.map((row) => (
                  <div
                    key={row.leftLabel}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  >
                    <span className="text-sm text-slate-800 dark:text-slate-100">
                      <strong className="mr-1.5">{row.leftLabel}.</strong>
                      <MathText text={row.leftText} />
                    </span>
                    <select
                      aria-label={`Match ${row.leftLabel} for Question ${q.questionNumber}`}
                      value={matchSelectedMap.get(row.leftLabel) || ''}
                      onChange={(e) => setMatchPair(q.id, row.leftLabel, e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-xs sm:text-sm font-mono-tabular font-bold"
                    >
                      <option value="">--</option>
                      {q.matchRightColumn!.map((rc) => (
                        <option key={rc.id} value={rc.id}>
                          {rc.id}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <div className="jdt-block-title text-xs text-slate-600 dark:text-slate-300">COLUMN II OPTIONS</div>
                {q.matchRightColumn.map((rc) => (
                  <div
                    key={rc.id}
                    className="p-3 rounded-xl bg-violet-50/70 dark:bg-violet-950/60 border border-violet-200/80 dark:border-violet-500/40 text-sm text-slate-800 dark:text-violet-100"
                  >
                    <strong className="mr-1.5">{rc.id}.</strong>
                    <MathText text={rc.text} />
                  </div>
                ))}
              </div>
            </div>
          )}

        {/* Question Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!currentAns.trim() || Boolean(checkingByQ[q.id])}
              onClick={() => handleCheckAnswer(q)}
              aria-label={`Check answer for Question ${q.questionNumber}`}
              className="jdt-block-btn jdt-glow-sky inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm bg-gradient-to-r from-sky-500 to-indigo-600 text-white hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed transition min-h-[42px]"
            >
              {checkingByQ[q.id] ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              {checkingByQ[q.id]
                ? 'CHECKING...'
                : checkedByQ[q.id] && checkedByQ[q.id].studentAnswer !== currentAns.trim()
                  ? 'RE-CHECK ANSWER'
                  : 'CHECK ANSWER'}
            </button>
            <button
              type="button"
              onClick={() => toggleReview(q.id)}
              className={`jdt-block-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm border transition min-h-[42px] ${
                isMarked
                  ? 'bg-violet-600 text-white border-violet-500 jdt-glow-violet'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-violet-50 dark:hover:bg-slate-800'
              }`}
            >
              <Bookmark className="w-4 h-4" />
              {isMarked ? 'MARKED REVIEW' : 'MARK REVIEW'}
            </button>
            <button
              type="button"
              onClick={() => clearResponse(q.id)}
              className="jdt-block-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px]"
            >
              <Eraser className="w-4 h-4" />
              CLEAR
            </button>
          </div>
          <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-300 font-mono-tabular font-semibold">
            {currentAns ? `Selected: ${currentAns}` : 'Not Attempted'}
          </span>
        </div>

        {checkErrorByQ[q.id] && (
          <div
            role="alert"
            className="rounded-2xl bg-rose-50 dark:bg-rose-950/80 border border-rose-300 dark:border-rose-500/50 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-800 dark:text-rose-200"
          >
            {checkErrorByQ[q.id]}
          </div>
        )}

        {checkedByQ[q.id] && (() => {
          const chk = checkedByQ[q.id];
          const isCorrect = chk.resultStatus === 'CORRECT';
          const isOutdated = chk.studentAnswer !== currentAns.trim();
          return (
            <div
              className={`rounded-2xl border-2 p-4 space-y-3 ${
                isCorrect
                  ? 'bg-emerald-50/80 dark:bg-emerald-950/75 border-emerald-300 dark:border-emerald-500/50 jdt-glow-emerald'
                  : 'bg-rose-50/80 dark:bg-rose-950/75 border-rose-300 dark:border-rose-500/50 jdt-glow-rose'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold">
                  {isCorrect ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 text-rose-700 dark:text-rose-400 shrink-0" />
                  )}
                  <span className={isCorrect ? 'text-emerald-900 dark:text-emerald-200' : 'text-rose-900 dark:text-rose-200'}>
                    {isCorrect ? 'CORRECT!' : 'INCORRECT'} · Marks:{' '}
                    <span className="font-mono-tabular">
                      {chk.marksObtained > 0 ? `+${chk.marksObtained}` : chk.marksObtained} / {chk.maxMarks}
                    </span>
                  </span>
                  <span className="px-2.5 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-emerald-500/40 text-slate-900 dark:text-emerald-300 font-mono-tabular">
                    Verified Key: {chk.answerKey.correctAnswer}
                  </span>
                  {chk.answerKey.estimatedSolveTimeSec && (
                    <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-mono-tabular">
                      Target: {chk.answerKey.estimatedSolveTimeSec}s
                    </span>
                  )}
                  {isOutdated && (
                    <span className="text-xs font-semibold text-amber-800 dark:text-amber-200 bg-amber-100 dark:bg-amber-950/90 px-2.5 py-0.5 rounded-lg">
                      Checked for "{chk.studentAnswer}" — click Re-check Answer for "{currentAns.trim() || 'empty'}"
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => hideCheckedAnswer(q.id)}
                  className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                >
                  <EyeOff className="w-4 h-4" />
                  Hide
                </button>
              </div>

              <div className="p-4 rounded-xl bg-white/95 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-700 space-y-2.5 text-sm text-slate-800 dark:text-slate-100">
                <div className="font-bold text-indigo-800 dark:text-cyan-300">
                  Concept / Formula: <MathText text={chk.answerKey.formulaOrConcept} />
                </div>
                <div className="leading-relaxed">
                  <MathText text={chk.answerKey.stepByStepSolution} />
                </div>
                {chk.answerKey.detailedCalculations && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                    <strong>Calculation Check: </strong>
                    <MathText text={chk.answerKey.detailedCalculations} />
                  </div>
                )}
                {Object.keys(chk.answerKey.optionExplanations || {}).length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs sm:text-sm">
                    {Object.entries(chk.answerKey.optionExplanations).map(([optId, expl]) => (
                      <div
                        key={optId}
                        className={`p-2.5 rounded-lg border ${
                          chk.answerKey.correctAnswer.split(',').includes(optId)
                            ? 'bg-emerald-50 dark:bg-emerald-950/75 border-emerald-300 dark:border-emerald-500/50 text-emerald-900 dark:text-emerald-100'
                            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <strong>({optId})</strong> <MathText text={expl} />
                      </div>
                    ))}
                  </div>
                )}
                {chk.answerKey.commonTraps && (
                  <div className="pt-1 text-rose-800 dark:text-rose-300 flex items-start gap-1.5 text-xs sm:text-sm">
                    <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>Trap: </strong>
                      <MathText text={chk.answerKey.commonTraps} />
                    </span>
                  </div>
                )}
                {chk.answerKey.fasterShortcut && (
                  <div className="pt-0.5 text-teal-800 dark:text-teal-300 flex items-start gap-1.5 text-xs sm:text-sm">
                    <Zap className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>Shortcut: </strong>
                      <MathText text={chk.answerKey.fasterShortcut} />
                    </span>
                  </div>
                )}
                {chk.answerKey.studyTip && (
                  <div className="pt-0.5 text-indigo-800 dark:text-cyan-300 text-xs sm:text-sm">
                    <strong>Study Tip: </strong>
                    <MathText text={chk.answerKey.studyTip} />
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </article>
    );
  };

  return (
    <div className="space-y-5">
      {/* Examination Control Bar */}
      <div className="sticky top-[84px] md:top-[124px] z-30 jdt-glass rounded-2xl p-4 border-2 border-sky-200/80 dark:border-cyan-500/40 jdt-glow-sky flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-teal-600 dark:text-emerald-400 shrink-0" />
            <h1 className="jdt-block-title text-lg sm:text-xl text-slate-900 dark:text-white truncate">
              {test.title}
            </h1>
          </div>
          <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-300 mt-0.5 font-medium">
            {lastSavedAt} · Check individual answers anytime or submit for full evaluation
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            aria-label="Examination countdown timer"
            className={`px-4 py-2 rounded-xl font-mono-tabular text-base font-extrabold flex items-center gap-1.5 border-2 ${
              secondsLeft < 300
                ? 'bg-rose-50 dark:bg-rose-950/90 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-500/60 jdt-glow-rose'
                : 'bg-sky-50 dark:bg-sky-950/90 text-sky-800 dark:text-cyan-300 border-sky-300 dark:border-cyan-500/50'
            }`}
          >
            <Clock className="w-4 h-4" />
            {formatTimer(secondsLeft)}
          </div>

          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'all' ? 'single' : 'all'))}
            className="jdt-block-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px]"
          >
            {viewMode === 'all' ? <LayoutGrid className="w-4 h-4" /> : <List className="w-4 h-4" />}
            {viewMode === 'all' ? 'ALL QUESTIONS' : 'SINGLE FOCUS'}
          </button>

          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            disabled={submitting}
            className="jdt-block-btn jdt-glow-emerald inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs sm:text-sm min-h-[42px]"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'EVALUATING...' : 'SUBMIT EXAM'}
          </button>
        </div>
      </div>

      {/* Subject Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(['ALL', 'Physics', 'Chemistry', 'Mathematics'] as const).map((subj) => {
          const count =
            subj === 'ALL'
              ? test.questions.length
              : test.questions.filter((q) => q.subject === subj).length;
          if (subj !== 'ALL' && count === 0) return null;
          const active = subjectFilter === subj;
          return (
            <button
              key={subj}
              type="button"
              onClick={() => {
                setSubjectFilter(subj);
                setActiveIndex(0);
              }}
              className={`jdt-block-btn px-4 py-2 rounded-xl text-xs sm:text-sm border transition min-h-[42px] ${
                active
                  ? 'bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 border-slate-900 dark:border-cyan-400 jdt-glow-sky'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {subj === 'ALL' ? 'ALL SUBJECTS' : subj} ({count})
            </button>
          );
        })}
      </div>

      {/* Main Split: Questions + Question Navigation Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-9 space-y-4">
          {viewMode === 'all' ? (
            filteredQuestions.map((q, idx) => renderQuestionCard(q, idx))
          ) : (
            <>
              {filteredQuestions[activeIndex] &&
                renderQuestionCard(filteredQuestions[activeIndex], activeIndex)}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={activeIndex <= 0}
                  onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                  className="jdt-block-btn px-5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs sm:text-sm disabled:opacity-40 min-h-[44px]"
                >
                  PREVIOUS QUESTION
                </button>
                <button
                  type="button"
                  disabled={activeIndex >= filteredQuestions.length - 1}
                  onClick={() =>
                    setActiveIndex((i) => Math.min(filteredQuestions.length - 1, i + 1))
                  }
                  className="jdt-block-btn jdt-glow-sky px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs sm:text-sm disabled:opacity-40 min-h-[44px]"
                >
                  NEXT QUESTION
                </button>
              </div>
            </>
          )}
        </div>

        {/* Question Navigation Palette */}
        <aside className="xl:col-span-3 jdt-glass rounded-3xl p-5 space-y-4 xl:sticky xl:top-52 border border-slate-200/80 dark:border-cyan-500/25">
          <div className="flex items-center justify-between">
            <h2 className="jdt-block-title text-sm sm:text-base text-slate-900 dark:text-white">
              QUESTION NAV
            </h2>
            <span className="font-mono-tabular text-xs sm:text-sm font-bold text-slate-600 dark:text-cyan-300">
              {answeredCount}/{test.questions.length}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {filteredQuestions.map((q, idx) => {
              const isAns = Boolean(answers[q.id]?.trim());
              const isRev = Boolean(markedReview[q.id]);
              const isCurr = idx === activeIndex;
              return (
                <button
                  key={q.id}
                  type="button"
                  aria-label={`Jump to Question ${q.questionNumber}`}
                  onClick={() => scrollToQuestion(q, idx)}
                  className={`h-10 rounded-xl font-mono-tabular text-xs sm:text-sm font-extrabold border transition ${
                    isRev
                      ? 'bg-violet-600 text-white border-violet-500'
                      : isAns
                        ? 'bg-emerald-500 text-white border-emerald-400'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-sky-50 dark:hover:bg-slate-800'
                  } ${isCurr ? 'ring-2 ring-cyan-400 ring-offset-1 dark:ring-offset-slate-950' : ''}`}
                >
                  {q.questionNumber}
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-emerald-500 inline-block" />
                Answered
              </span>
              <span className="font-mono-tabular font-bold">{answeredCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-violet-600 inline-block" />
                Marked for Review
              </span>
              <span className="font-mono-tabular font-bold">{reviewCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 inline-block" />
                Not Attempted
              </span>
              <span className="font-mono-tabular font-bold">
                {test.questions.length - answeredCount}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onExitExam}
            className="jdt-block-btn w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            PAUSE &amp; RETURN LATER
          </button>
        </aside>
      </div>

      {/* Confirmation Modal */}
      {showSubmitModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-dialog-title"
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border-2 border-slate-200 dark:border-cyan-500/40 jdt-glow-sky">
            <div className="flex items-center gap-2.5 text-slate-900 dark:text-white">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
              <h3 id="submit-dialog-title" className="jdt-block-title text-xl">
                SUBMIT EXAMINATION?
              </h3>
            </div>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
              You have answered <strong className="font-mono-tabular text-slate-900 dark:text-white">{answeredCount}</strong> of{' '}
              <strong className="font-mono-tabular text-slate-900 dark:text-white">{test.questions.length}</strong> questions (
              <strong className="font-mono-tabular text-slate-900 dark:text-white">{reviewCount}</strong> marked for review).
              Submitting unlocks the verified answer key, detailed step-by-step corrections, and
              adaptive Red Alert &amp; Green Zone practice.
            </p>
            {answeredCount < test.questions.length && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/75 border border-amber-300 dark:border-amber-500/50 text-xs sm:text-sm text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                {test.questions.length - answeredCount} question(s) are unattempted.
              </div>
            )}
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="jdt-block-btn px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm text-slate-700 dark:text-slate-200"
              >
                CONTINUE EXAM
              </button>
              <button
                type="button"
                onClick={handleFinalSubmit}
                className="jdt-block-btn jdt-glow-emerald px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs sm:text-sm"
              >
                CONFIRM &amp; SUBMIT
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
