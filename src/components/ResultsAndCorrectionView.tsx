import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  HelpCircle,
  Lightbulb,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { ExamAttempt, QuestionEvaluation, ResultStatus, Subject } from '../shared/jdtTypes';
import { jdtApi } from '../utils/apiClient';
import type { JdtView } from './NavigationShell';
import { MathText } from './MathText';

interface ResultsAndCorrectionViewProps {
  mode: 'results' | 'corrections';
  attempts: ExamAttempt[];
  selectedAttemptId: string | null;
  onSelectAttempt: (id: string) => void;
  onNavigate: (view: JdtView) => void;
  onPracticeGenerated: () => void;
}

export const ResultsAndCorrectionView: React.FC<ResultsAndCorrectionViewProps> = ({
  mode,
  attempts,
  selectedAttemptId,
  onSelectAttempt,
  onNavigate,
  onPracticeGenerated,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | ResultStatus>('ALL');
  const [subjectFilter, setSubjectFilter] = useState<'ALL' | Subject>('ALL');
  const [generatingForQ, setGeneratingForQ] = useState<string | null>(null);
  const [deepVerifyingForQ, setDeepVerifyingForQ] = useState<string | null>(null);
  const [deepKeysByQ, setDeepKeysByQ] = useState<Record<string, QuestionEvaluation['answerKey']>>({});
  const [genBanner, setGenBanner] = useState<string | null>(null);

  const attempt = useMemo(
    () => attempts.find((a) => a.id === selectedAttemptId) ?? attempts[0] ?? null,
    [attempts, selectedAttemptId]
  );

  const difficultyBreakdown = useMemo(() => {
    if (!attempt) return [];
    const map = new Map<string, { total: number; correct: number; incorrect: number }>();
    for (const ev of attempt.evaluations) {
      const k = ev.question.difficulty;
      const cur = map.get(k) ?? { total: 0, correct: 0, incorrect: 0 };
      cur.total++;
      if (ev.resultStatus === 'CORRECT') cur.correct++;
      if (ev.resultStatus === 'INCORRECT') cur.incorrect++;
      map.set(k, cur);
    }
    return Array.from(map.entries()).map(([difficulty, v]) => ({ difficulty, ...v }));
  }, [attempt]);

  const typeBreakdown = useMemo(() => {
    if (!attempt) return [];
    const map = new Map<string, { total: number; correct: number; incorrect: number }>();
    for (const ev of attempt.evaluations) {
      const k = ev.question.type.replace('_', ' ');
      const cur = map.get(k) ?? { total: 0, correct: 0, incorrect: 0 };
      cur.total++;
      if (ev.resultStatus === 'CORRECT') cur.correct++;
      if (ev.resultStatus === 'INCORRECT') cur.incorrect++;
      map.set(k, cur);
    }
    return Array.from(map.entries()).map(([qType, v]) => ({ qType, ...v }));
  }, [attempt]);

  const filteredEvaluations = useMemo(() => {
    if (!attempt) return [];
    return attempt.evaluations.filter((ev) => {
      if (statusFilter !== 'ALL' && ev.resultStatus !== statusFilter) return false;
      if (subjectFilter !== 'ALL' && ev.question.subject !== subjectFilter) return false;
      return true;
    });
  }, [attempt, statusFilter, subjectFilter]);

  const handleGenerateExtraPractice = async (ev: QuestionEvaluation) => {
    if (!attempt) return;
    setGeneratingForQ(ev.question.id);
    setGenBanner(null);
    try {
      const zone = ev.resultStatus === 'CORRECT' ? 'GREEN_ZONE' : 'RED_ALERT';
      const res = await jdtApi.generatePractice({
        attemptId: attempt.id,
        questionId: ev.question.id,
        zone,
      });
      setGenBanner(
        `Added ${res.generated.length} brand-new ${zone === 'RED_ALERT' ? 'Red Alert' : 'Green Zone'} practice questions to Practice Bank!`
      );
      onPracticeGenerated();
    } catch (err) {
      setGenBanner(err instanceof Error ? err.message : 'Unable to generate practice.');
    } finally {
      setGeneratingForQ(null);
    }
  };

  const handleDeepVerify = async (ev: QuestionEvaluation) => {
    if (!attempt) return;
    setDeepVerifyingForQ(ev.question.id);
    setGenBanner(null);
    try {
      const res = await jdtApi.deepVerifyAnswerKey(attempt.testId, ev.question.id);
      setDeepKeysByQ((prev) => ({ ...prev, [ev.question.id]: res.answerKey }));
      setGenBanner(`Q${ev.question.questionNumber} re-verified with Deep Gemini 4 Study Breakdown.`);
      onPracticeGenerated();
    } catch (err) {
      setGenBanner(err instanceof Error ? err.message : 'Unable to deep-verify question.');
    } finally {
      setDeepVerifyingForQ(null);
    }
  };

  if (!attempt) {
    return (
      <div className="jdt-glass rounded-3xl p-10 text-center space-y-4">
        <Award className="w-12 h-12 text-amber-500 mx-auto" />
        <h2 className="jdt-block-title text-2xl sm:text-3xl text-slate-900 dark:text-white">
          No submitted examination attempts yet
        </h2>
        <p className="text-lg text-slate-600 dark:text-slate-300 max-w-md mx-auto">
          Attempt any examination from the Question Palette and submit it to unlock detailed evaluation and step-by-step corrections.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('palette')}
          className="jdt-block-btn jdt-glow-btn px-6 py-3 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white text-base"
        >
          Open Question Palette
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Attempt Selector */}
      <div className="jdt-glass rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4 border-2 border-indigo-200/80 dark:border-cyan-500/40 jdt-glow-sky">
        <div>
          <h1 className="jdt-block-title jdt-text-glow text-3xl sm:text-4xl text-slate-900 dark:text-white">
            {mode === 'results' ? (
              <>
                My Results <span className="jdt-cursive text-indigo-600 dark:text-cyan-300 font-bold text-3xl sm:text-4xl">&amp; Scorecard</span>
              </>
            ) : (
              <>
                Detailed <span className="jdt-cursive text-indigo-600 dark:text-cyan-300 font-bold text-3xl sm:text-4xl">Corrections</span>
              </>
            )}
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300 mt-1">
            {attempt.testTitle} · Submitted {new Date(attempt.submittedAt).toLocaleString()}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {attempts.length > 1 && (
            <select
              aria-label="Select examination attempt"
              value={attempt.id}
              onChange={(e) => onSelectAttempt(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base text-slate-900 dark:text-white min-h-[44px]"
            >
              {attempts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.testTitle} ({a.totalMarks}/{a.maxMarks})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => void jdtApi.downloadExcelExport({ testId: attempt.testId, scope: 'PALETTE', format: 'xlsx' })}
            className="jdt-block-btn jdt-glow-emerald inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-sm sm:text-base min-h-[44px]"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={() => onNavigate(mode === 'results' ? 'corrections' : 'results')}
            className="jdt-block-btn px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm sm:text-base hover:bg-indigo-500 min-h-[44px]"
          >
            {mode === 'results' ? 'View Corrections' : 'Score Summary'}
          </button>
        </div>
      </div>

      {genBanner && (
        <div className="rounded-2xl bg-violet-50 dark:bg-violet-950/80 border-2 border-violet-300 dark:border-violet-500/50 p-4 text-sm sm:text-base font-semibold text-violet-900 dark:text-violet-100 flex flex-wrap items-center justify-between gap-3 jdt-glow-violet">
          <span>{genBanner}</span>
          <button
            type="button"
            onClick={() => onNavigate('practice_bank')}
            className="jdt-block-btn px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs sm:text-sm shrink-0"
          >
            OPEN PRACTICE BANK
          </button>
        </div>
      )}

      {/* RESULTS SUMMARY SECTION */}
      {mode === 'results' && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            <div className="jdt-glass rounded-2xl p-4 jdt-glow-sky">
              <div className="jdt-block-title text-sm text-slate-600 dark:text-cyan-200">Total Score</div>
              <div className="font-mono-tabular text-3xl font-extrabold text-indigo-700 dark:text-cyan-300 mt-1 jdt-text-glow">
                {attempt.totalMarks} / {attempt.maxMarks}
              </div>
            </div>
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-500/45 p-4 jdt-glow-emerald">
              <div className="jdt-block-title text-sm text-emerald-800 dark:text-emerald-300">Correct</div>
              <div className="font-mono-tabular text-3xl font-extrabold text-emerald-900 dark:text-emerald-200 mt-1">
                {attempt.correctCount}
              </div>
            </div>
            <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-300 dark:border-violet-500/45 p-4 jdt-glow-violet">
              <div className="jdt-block-title text-sm text-indigo-800 dark:text-violet-300">To Review</div>
              <div className="font-mono-tabular text-3xl font-extrabold text-indigo-900 dark:text-violet-200 mt-1">
                {attempt.incorrectCount}
              </div>
            </div>
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/65 border border-amber-300 dark:border-amber-500/40 p-4">
              <div className="jdt-block-title text-sm text-amber-800 dark:text-amber-300">Skipped</div>
              <div className="font-mono-tabular text-3xl font-extrabold text-amber-900 dark:text-amber-200 mt-1">
                {attempt.unattemptedCount}
              </div>
            </div>
            <div className="jdt-glass rounded-2xl p-4">
              <div className="jdt-block-title text-sm text-slate-600 dark:text-slate-300">Accuracy</div>
              <div className="font-mono-tabular text-3xl font-extrabold text-sky-700 dark:text-cyan-300 mt-1">
                {attempt.accuracy}%
              </div>
            </div>
            <div className="jdt-glass rounded-2xl p-4">
              <div className="jdt-block-title text-sm text-slate-600 dark:text-slate-300">Avg Time</div>
              <div className="font-mono-tabular text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
                {attempt.avgTimePerQuestion}s
              </div>
            </div>
          </div>

          {/* Subject-Wise Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="jdt-glass rounded-3xl p-6 space-y-4">
              <h2 className="jdt-block-title text-xl sm:text-2xl text-slate-900 dark:text-white">
                Subject-wise Performance
              </h2>
              <div className="space-y-4">
                {attempt.subjectBreakdown.map((sb) => {
                  const pct = sb.maxMarks > 0 ? Math.max(0, Math.round((sb.marksObtained / sb.maxMarks) * 100)) : 0;
                  const barColor =
                    sb.subject === 'Physics'
                      ? 'bg-sky-500'
                      : sb.subject === 'Chemistry'
                        ? 'bg-emerald-500'
                        : 'bg-violet-500';
                  return (
                    <div key={sb.subject} className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-sm sm:text-base">
                        <span className="font-bold text-slate-900 dark:text-white">{sb.subject}</span>
                        <span className="font-mono-tabular text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                          {sb.marksObtained}/{sb.maxMarks} marks · Accuracy {sb.accuracy}% · Avg {sb.avgTimeSeconds}s
                        </span>
                      </div>
                      <div className="h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                      </div>
                      <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                        {sb.correct} Correct · {sb.incorrect} Incorrect · {sb.unattempted} Unattempted
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="jdt-glass rounded-3xl p-6 space-y-4">
              <h2 className="jdt-block-title text-lg sm:text-xl text-slate-900 dark:text-white">
                DIFFICULTY &amp; FORMAT BREAKDOWN
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-2">
                  <div className="jdt-block-title text-xs text-slate-500 dark:text-slate-400">BY DIFFICULTY</div>
                  {difficultyBreakdown.map((d) => (
                    <div
                      key={d.difficulty}
                      className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700 text-xs sm:text-sm"
                    >
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{d.difficulty}</span>
                      <span className="font-mono-tabular font-bold text-slate-600 dark:text-cyan-300">
                        {d.correct}/{d.total} right
                      </span>
                    </div>
                  ))}
                </div>
                <div className="space-y-2">
                  <div className="jdt-block-title text-xs text-slate-500 dark:text-slate-400">BY FORMAT</div>
                  {typeBreakdown.map((t) => (
                    <div
                      key={t.qType}
                      className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700 text-xs sm:text-sm"
                    >
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{t.qType}</span>
                      <span className="font-mono-tabular font-bold text-slate-600 dark:text-cyan-300">
                        {t.correct}/{t.total} right
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Chapter-Wise Performance Table */}
          <div className="jdt-glass rounded-3xl p-6 space-y-3">
            <h2 className="jdt-block-title text-lg sm:text-xl text-slate-900 dark:text-white">
              CHAPTER-WISE PERFORMANCE
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm sm:text-base">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-bold">Subject</th>
                    <th className="py-2.5 pr-4 font-bold">Chapter</th>
                    <th className="py-2.5 px-3 font-bold text-right">Correct</th>
                    <th className="py-2.5 px-3 font-bold text-right">Incorrect</th>
                    <th className="py-2.5 px-3 font-bold text-right">Score</th>
                    <th className="py-2.5 pl-3 font-bold text-right">Accuracy</th>
                  </tr>
                </thead>
                <tbody>
                  {attempt.chapterBreakdown.map((ch) => (
                    <tr key={`${ch.subject}-${ch.chapter}`} className="border-b border-slate-100 dark:border-slate-800">
                      <td className="py-3 pr-4 font-semibold text-slate-800 dark:text-slate-200">{ch.subject}</td>
                      <td className="py-3 pr-4 text-slate-700 dark:text-slate-300">{ch.chapter}</td>
                      <td className="py-3 px-3 text-right font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
                        {ch.correct}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular font-bold text-rose-700 dark:text-rose-400">
                        {ch.incorrect}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular text-slate-900 dark:text-white">
                        {ch.marksObtained}/{ch.maxMarks}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono-tabular font-extrabold text-indigo-700 dark:text-cyan-300">
                        {ch.accuracy}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* CORRECTION CENTRE FILTER BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'CORRECT', 'INCORRECT', 'UNATTEMPTED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`jdt-block-btn px-4 py-2 rounded-xl text-xs sm:text-sm border transition min-h-[40px] ${
                statusFilter === st
                  ? 'bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 border-slate-900 dark:border-cyan-400 jdt-glow-sky'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {st === 'ALL'
                ? `ALL (${attempt.evaluations.length})`
                : st === 'CORRECT'
                  ? `CORRECT (${attempt.correctCount})`
                  : st === 'INCORRECT'
                    ? `INCORRECT (${attempt.incorrectCount})`
                    : `SKIPPED (${attempt.unattemptedCount})`}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'Physics', 'Chemistry', 'Mathematics'] as const).map((subj) => (
            <button
              key={subj}
              type="button"
              onClick={() => setSubjectFilter(subj)}
              className={`jdt-block-btn px-3.5 py-2 rounded-xl text-xs sm:text-sm border transition min-h-[38px] ${
                subjectFilter === subj
                  ? 'bg-violet-600 text-white border-violet-500 jdt-glow-violet'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {subj === 'ALL' ? 'ALL SUBJECTS' : subj}
            </button>
          ))}
        </div>
      </div>

      {/* INDIVIDUAL QUESTION CORRECTION CARDS (Shown in both Correction Centre & below Results) */}
      <div className="space-y-5">
        {filteredEvaluations.map((ev) => {
          const { question: q } = ev;
          const ak = deepKeysByQ[q.id] ?? ev.answerKey;
          const statusStyles =
            ev.resultStatus === 'CORRECT'
              ? {
                  banner: 'bg-emerald-50 dark:bg-emerald-950/80 border-emerald-300 dark:border-emerald-500/50 text-emerald-900 dark:text-emerald-200',
                  icon: CheckCircle2,
                  label: 'CORRECT',
                }
              : ev.resultStatus === 'INCORRECT'
                ? {
                    banner: 'bg-rose-50 dark:bg-rose-950/80 border-rose-300 dark:border-rose-500/50 text-rose-900 dark:text-rose-200',
                    icon: AlertTriangle,
                    label: 'INCORRECT',
                  }
                : {
                    banner: 'bg-amber-50 dark:bg-amber-950/80 border-amber-300 dark:border-amber-500/50 text-amber-900 dark:text-amber-200',
                    icon: HelpCircle,
                    label: 'NOT ATTEMPTED',
                  };
          const StatusIcon = statusStyles.icon;

          return (
            <article
              key={q.id}
              className="jdt-glass rounded-3xl p-5 sm:p-6 space-y-4 border border-slate-200/90 dark:border-cyan-500/25"
            >
              {/* Top Status Strip */}
              <div
                className={`rounded-2xl px-4 py-3 border flex flex-wrap items-center justify-between gap-2 ${statusStyles.banner}`}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  <StatusIcon className="w-4 h-4 shrink-0" />
                  <span>
                    Q{q.questionNumber} · {statusStyles.label}
                  </span>
                  <span>·</span>
                  <span>{q.subject}</span>
                  <span>·</span>
                  <span>{q.chapter}</span>
                  <span>·</span>
                  <span>{q.difficulty}</span>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono-tabular font-bold">
                  <span>
                    Marks: {ev.marksObtained > 0 ? `+${ev.marksObtained}` : ev.marksObtained} /{' '}
                    {ev.maxMarks}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {ev.timeSpentSeconds}s
                  </span>
                </div>
              </div>

              {/* Original Question */}
              <div className="text-base sm:text-lg text-slate-900 dark:text-white leading-relaxed">
                <MathText text={q.statement} />
              </div>

              {q.diagram?.dataUrl && (
                <img
                  src={q.diagram.dataUrl}
                  alt={`Question ${q.questionNumber} figure`}
                  className="max-h-56 rounded-xl border border-slate-200 bg-white"
                  referrerPolicy="no-referrer"
                />
              )}

              {/* Student Answer vs Verified Answer */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <div className="jdt-block-title text-xs text-slate-600 dark:text-slate-300">YOUR ANSWER</div>
                  <div className="font-mono-tabular text-xl font-extrabold text-slate-900 dark:text-white mt-1">
                    {ev.studentAnswer || 'SKIPPED'}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/80 border-2 border-emerald-400 jdt-glow-emerald">
                  <div className="jdt-block-title text-xs text-emerald-800 dark:text-emerald-300">VERIFIED KEY</div>
                  <div className="font-mono-tabular text-xl font-extrabold text-emerald-900 dark:text-emerald-200 mt-1">
                    {ak.correctAnswer}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-sky-50 dark:bg-sky-950/80 border border-sky-300 dark:border-cyan-500/50">
                  <div className="jdt-block-title text-xs text-sky-800 dark:text-cyan-300 flex items-center gap-1">
                    <ShieldCheck className="w-4 h-4" />
                    5-ROUND CHECK
                  </div>
                  <div className="text-sm font-bold text-sky-900 dark:text-cyan-100 mt-1">
                    {ak.verificationStatus} · {ak.confidenceLevel}%
                  </div>
                </div>
              </div>

              {/* Relevant Formula / Concept */}
              <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-500/40 space-y-1">
                <div className="jdt-block-title text-xs text-indigo-800 dark:text-cyan-300">
                  FORMULA &amp; CONCEPT
                </div>
                <div className="text-base text-slate-900 dark:text-white">
                  <MathText text={ak.formulaOrConcept} />
                </div>
              </div>

              {/* Complete Step-by-Step Solution + Detailed Calculations */}
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-950/85 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="jdt-block-title text-xs text-slate-800 dark:text-cyan-300">
                  STEP-BY-STEP SOLUTION (<MathText text={ak.subjectEngineNotes} />)
                </div>
                <div className="text-base text-slate-900 dark:text-slate-100 leading-relaxed">
                  <MathText text={ak.stepByStepSolution} />
                </div>
                {ak.detailedCalculations && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300">
                    <strong>Calculation Check: </strong>
                    <MathText text={ak.detailedCalculations} />
                  </div>
                )}
              </div>

              {/* Option-by-Option Explanation */}
              {Object.keys(ak.optionExplanations).length > 0 && (
                <div className="space-y-2">
                  <div className="jdt-block-title text-xs text-slate-700 dark:text-slate-200">OPTION-WISE EVALUATION</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {Object.entries(ak.optionExplanations).map(([optId, expl]) => (
                      <div
                        key={optId}
                        className={`p-3.5 rounded-xl border text-xs sm:text-sm ${
                          ak.correctAnswer.split(',').includes(optId)
                            ? 'bg-emerald-50/80 dark:bg-emerald-950/75 border-emerald-300 dark:border-emerald-500/50 text-emerald-950 dark:text-emerald-100'
                            : 'bg-slate-50 dark:bg-slate-900/90 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <strong className="mr-1.5">Option ({optId}):</strong>
                        <MathText text={expl} />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Common Examination Traps & Faster Shortcut */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/65 border border-rose-200/80 dark:border-rose-500/40 space-y-1.5">
                  <div className="jdt-block-title text-xs text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                    <Lightbulb className="w-4 h-4" />
                    COMMON EXAMINATION TRAP
                  </div>
                  <div className="text-xs sm:text-sm text-slate-800 dark:text-rose-50 leading-relaxed">
                    <MathText text={ak.commonTraps} />
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-teal-50/70 dark:bg-teal-950/65 border border-teal-200/80 dark:border-teal-500/40 space-y-1.5">
                  <div className="jdt-block-title text-xs text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
                    <Zap className="w-4 h-4" />
                    FASTER SOLVING TECHNIQUE
                  </div>
                  <div className="text-xs sm:text-sm text-slate-800 dark:text-teal-50 leading-relaxed">
                    <MathText text={ak.fasterShortcut} />
                  </div>
                </div>
              </div>

              {ak.studyTip && (
                <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/65 border border-amber-200/80 dark:border-amber-500/40 text-xs sm:text-sm text-amber-950 dark:text-amber-100">
                  <strong>Study Tip: </strong>
                  <MathText text={ak.studyTip} />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {ak.verificationRounds.filter((r) => r.passed).length}/5 verification rounds passed
                  {ak.estimatedSolveTimeSec ? ` · Target ${ak.estimatedSolveTimeSec}s` : ''}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={deepVerifyingForQ === q.id}
                    onClick={() => handleDeepVerify(ev)}
                    className="jdt-block-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/80 border border-sky-300 dark:border-cyan-500/50 text-sky-800 dark:text-cyan-200 text-xs sm:text-sm hover:bg-sky-100 dark:hover:bg-sky-900 disabled:opacity-50"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {deepVerifyingForQ === q.id ? 'DEEP VERIFYING...' : 'DEEP STUDY BREAKDOWN'}
                  </button>
                  <button
                    type="button"
                    disabled={generatingForQ === q.id}
                    onClick={() => handleGenerateExtraPractice(ev)}
                    className="jdt-block-btn jdt-glow-violet inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-600 text-white text-xs sm:text-sm hover:bg-violet-500 disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4" />
                    {generatingForQ === q.id
                      ? 'GENERATING DRILLS...'
                      : ev.resultStatus === 'CORRECT'
                        ? 'GENERATE GREEN ZONE'
                        : 'GENERATE RED ALERT'}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
