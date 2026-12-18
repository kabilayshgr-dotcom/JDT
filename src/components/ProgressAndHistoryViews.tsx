import React, { useMemo, useState } from 'react';
import {
  Award,
  Database,
  FileSpreadsheet,
  History,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import type { ConceptTrackerItem, ExamAttempt, Subject } from '../shared/jdtTypes';
import { jdtApi, type AuthUser } from '../utils/apiClient';

interface ProgressViewProps {
  attempts: ExamAttempt[];
  concepts: ConceptTrackerItem[];
  practiceSummary: {
    total: number;
    pending: number;
    solvedCorrect: number;
    solvedIncorrect: number;
  };
  user: AuthUser | null;
  onDataRestored: () => void;
}

export const ProgressDashboardView: React.FC<ProgressViewProps> = ({
  attempts,
  concepts,
  practiceSummary,
  user,
  onDataRestored,
}) => {
  const [backupMsg, setBackupMsg] = useState<string | null>(null);

  const chronological = useMemo(() => [...attempts].reverse(), [attempts]);

  const subjectAggregates = useMemo(() => {
    const subjects: Subject[] = ['Physics', 'Chemistry', 'Mathematics'];
    return subjects.map((subj) => {
      let correct = 0;
      let total = 0;
      let marks = 0;
      let max = 0;
      for (const a of attempts) {
        const sb = a.subjectBreakdown.find((s) => s.subject === subj);
        if (sb) {
          correct += sb.correct;
          total += sb.correct + sb.incorrect;
          marks += sb.marksObtained;
          max += sb.maxMarks;
        }
      }
      const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
      const scorePct = max > 0 ? Math.max(0, Math.round((marks / max) * 100)) : 0;
      return { subject: subj, accuracy, scorePct, marks, max };
    });
  }, [attempts]);

  const chapterMastery = useMemo(() => {
    const map = new Map<string, { subject: Subject; chapter: string; right: number; total: number }>();
    for (const a of attempts) {
      for (const ch of a.chapterBreakdown) {
        const k = `${ch.subject}::${ch.chapter}`;
        const cur = map.get(k) ?? { subject: ch.subject, chapter: ch.chapter, right: 0, total: 0 };
        cur.right += ch.correct;
        cur.total += ch.total;
        map.set(k, cur);
      }
    }
    return Array.from(map.values()).map((c) => ({
      ...c,
      pct: c.total > 0 ? Math.round((c.right / c.total) * 100) : 0,
    }));
  }, [attempts]);

  const weakCount = concepts.filter((c) => c.zone === 'RED_ALERT' && !c.mastered).length;
  const masteredCount = concepts.filter((c) => c.mastered || c.zone === 'GREEN_ZONE').length;

  const handleBackup = async () => {
    const res = await jdtApi.createBackup();
    setBackupMsg(`Backup snapshot saved (${Math.round(res.sizeBytes / 1024)} KB).`);
  };

  const handleRestore = async () => {
    await jdtApi.restoreBackup();
    setBackupMsg('Database restored from latest verified backup.');
    onDataRestored();
  };

  // SVG chart coordinate calculations
  const chartPoints = chronological.map((a, idx) => {
    const x =
      chronological.length === 1
        ? 220
        : 40 + (idx / (chronological.length - 1)) * 360;
    const scorePct = a.maxMarks > 0 ? Math.max(0, Math.min(100, (a.totalMarks / a.maxMarks) * 100)) : 0;
    const yScore = 150 - (scorePct / 100) * 120;
    const yAcc = 150 - (Math.min(100, a.accuracy) / 100) * 120;
    return { x, yScore, yAcc, scorePct: Math.round(scorePct), accuracy: a.accuracy, label: a.testTitle };
  });

  return (
    <div className="space-y-6">
      <div className="jdt-glass rounded-3xl p-6 border-2 border-sky-200/80 dark:border-cyan-500/40 jdt-glow-sky flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="jdt-block-title jdt-text-glow text-2xl sm:text-3xl text-slate-900 dark:text-white flex items-center gap-2.5">
            <TrendingUp className="w-7 h-7 text-sky-600 dark:text-cyan-400" />
            MY PROGRESS &amp; PROFILE
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-0.5 font-medium">
            Profile for <strong className="text-slate-900 dark:text-white">{user?.name || 'JDT Scholar'}</strong> · Score growth, accuracy &amp; weakness reduction
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void jdtApi.downloadExcelExport({ format: 'xlsx' })}
            className="jdt-block-btn jdt-glow-emerald inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs sm:text-sm min-h-[42px]"
          >
            <FileSpreadsheet className="w-4 h-4" />
            EXCEL ALL
          </button>
          <button
            type="button"
            onClick={handleBackup}
            className="jdt-block-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-200 min-h-[42px]"
          >
            <Database className="w-4 h-4 text-sky-600 dark:text-cyan-400" />
            BACKUP
          </button>
          <button
            type="button"
            onClick={handleRestore}
            className="jdt-block-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-200 min-h-[42px]"
          >
            <RotateCcw className="w-4 h-4 text-violet-600 dark:text-violet-400" />
            RESTORE
          </button>
        </div>
      </div>

      {backupMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-500/50 text-xs sm:text-sm font-semibold text-emerald-900 dark:text-emerald-200">
          {backupMsg}
        </div>
      )}

      {/* Personal Profile Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="jdt-glass rounded-2xl p-4">
          <div className="jdt-block-title text-xs text-slate-600 dark:text-slate-300">MASTERED</div>
          <div className="font-mono-tabular text-3xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-1">
            {masteredCount}
          </div>
          <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">Green Zone + Cleared</div>
        </div>
        <div className="jdt-glass rounded-2xl p-4">
          <div className="jdt-block-title text-xs text-slate-600 dark:text-slate-300">WEAKNESSES</div>
          <div className="font-mono-tabular text-3xl font-extrabold text-rose-700 dark:text-rose-300 mt-1">
            {weakCount}
          </div>
          <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">Active Red Alert</div>
        </div>
        <div className="jdt-glass rounded-2xl p-4">
          <div className="jdt-block-title text-xs text-slate-600 dark:text-slate-300">DRILLS SOLVED</div>
          <div className="font-mono-tabular text-3xl font-extrabold text-violet-700 dark:text-violet-300 mt-1">
            {practiceSummary.solvedCorrect}/{practiceSummary.total}
          </div>
          <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">{practiceSummary.pending} pending</div>
        </div>
        <div className="jdt-glass rounded-2xl p-4">
          <div className="jdt-block-title text-xs text-slate-600 dark:text-slate-300">TOTAL EXAMS</div>
          <div className="font-mono-tabular text-3xl font-extrabold text-sky-700 dark:text-cyan-300 mt-1">
            {attempts.length}
          </div>
          <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">Saved test runs</div>
        </div>
      </div>

      {/* Colorful Performance Graphs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Score & Accuracy Progression Chart */}
        <div className="jdt-glass rounded-3xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="jdt-block-title text-lg sm:text-xl text-slate-900 dark:text-white">
              SCORE &amp; ACCURACY TREND
            </h2>
            <div className="flex items-center gap-3 text-xs sm:text-sm">
              <span className="flex items-center gap-1.5 font-bold text-sky-700 dark:text-cyan-300">
                <span className="w-3 h-3 rounded-full bg-sky-500 inline-block" /> Score %
              </span>
              <span className="flex items-center gap-1.5 font-bold text-violet-700 dark:text-violet-300">
                <span className="w-3 h-3 rounded-full bg-violet-500 inline-block" /> Accuracy %
              </span>
            </div>
          </div>

          <svg viewBox="0 0 440 180" className="w-full h-52 overflow-visible text-slate-500 dark:text-slate-400" role="img" aria-label="Score and accuracy progression chart">
            {[0, 25, 50, 75, 100].map((val) => {
              const y = 150 - (val / 100) * 120;
              return (
                <g key={val}>
                  <line x1="35" y1={y} x2="420" y2={y} stroke="currentColor" strokeOpacity="0.25" strokeDasharray="3 3" />
                  <text x="2" y={y + 4} fontSize="11" fill="currentColor">
                    {val}%
                  </text>
                </g>
              );
            })}
            {chartPoints.length > 1 && (
              <>
                <polyline
                  fill="none"
                  stroke="#0ea5e9"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  points={chartPoints.map((p) => `${p.x},${p.yScore}`).join(' ')}
                />
                <polyline
                  fill="none"
                  stroke="#a855f7"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray="6 4"
                  points={chartPoints.map((p) => `${p.x},${p.yAcc}`).join(' ')}
                />
              </>
            )}
            {chartPoints.map((p, idx) => (
              <g key={idx}>
                <circle cx={p.x} cy={p.yScore} r="5.5" fill="#0ea5e9" stroke="#ffffff" strokeWidth="2" />
                <circle cx={p.x} cy={p.yAcc} r="5.5" fill="#a855f7" stroke="#ffffff" strokeWidth="2" />
                <text x={p.x} y="172" fontSize="11" textAnchor="middle" fill="currentColor">
                  Test #{idx + 1}
                </text>
              </g>
            ))}
          </svg>
        </div>

        {/* Subject Mastery Bars */}
        <div className="jdt-glass rounded-3xl p-6 space-y-4">
          <h2 className="jdt-block-title text-lg sm:text-xl text-slate-900 dark:text-white">
            SUBJECT MASTERY
          </h2>
          <div className="space-y-4">
            {subjectAggregates.map((s) => {
              const grad =
                s.subject === 'Physics'
                  ? 'from-sky-400 to-blue-600'
                  : s.subject === 'Chemistry'
                    ? 'from-teal-400 to-emerald-600'
                    : 'from-violet-400 to-purple-600';
              return (
                <div key={s.subject} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-sm sm:text-base">
                    <span className="font-bold text-slate-900 dark:text-white">{s.subject}</span>
                    <span className="font-mono-tabular text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      Accuracy {s.accuracy}% · Score {s.scorePct}% ({s.marks}/{s.max})
                    </span>
                  </div>
                  <div className="h-4 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${grad}`}
                      style={{ width: `${s.accuracy}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Chapter Mastery Grid */}
      <div className="jdt-glass rounded-3xl p-6 space-y-4">
        <h2 className="jdt-block-title text-lg sm:text-xl text-slate-900 dark:text-white">
          CHAPTER MASTERY OVERVIEW
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {chapterMastery.map((ch) => (
            <div
              key={`${ch.subject}-${ch.chapter}`}
              className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-900/85 border border-slate-200/80 dark:border-slate-700 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-bold text-slate-900 dark:text-white truncate">{ch.chapter}</span>
                <span className="font-mono-tabular font-extrabold text-indigo-700 dark:text-cyan-300">{ch.pct}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    ch.pct >= 70 ? 'bg-emerald-500' : ch.pct >= 40 ? 'bg-amber-500' : 'bg-rose-500'
                  }`}
                  style={{ width: `${ch.pct}%` }}
                />
              </div>
              <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {ch.subject} · {ch.right}/{ch.total} correct
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const RevisionHistoryView: React.FC<{
  attempts: ExamAttempt[];
  onOpenAttempt: (attemptId: string, view: 'results' | 'corrections') => void;
}> = ({ attempts, onOpenAttempt }) => {
  return (
    <div className="space-y-5">
      <div className="jdt-glass rounded-3xl p-6 border-2 border-purple-200/80 dark:border-violet-500/40 jdt-glow-violet flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="jdt-block-title jdt-text-glow text-2xl sm:text-3xl text-slate-900 dark:text-white flex items-center gap-2.5">
            <History className="w-7 h-7 text-purple-600 dark:text-violet-400" />
            TEST &amp; REVISION HISTORY
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300 mt-1 font-medium">
            Every daily exam attempt is permanently saved. Reopen corrections or export to Excel anytime.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void jdtApi.downloadExcelExport({ format: 'xlsx' })}
          className="jdt-block-btn jdt-glow-emerald inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-sm min-h-[44px]"
        >
          <FileSpreadsheet className="w-4 h-4" />
          EXCEL ALL
        </button>
      </div>

      <div className="space-y-3">
        {attempts.map((a) => (
          <div
            key={a.id}
            className="jdt-glass jdt-glow-hover rounded-2xl p-5 border border-slate-200/80 dark:border-violet-500/30 flex flex-wrap items-center justify-between gap-4"
          >
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-500 shrink-0" />
                <h2 className="jdt-block-title text-lg text-slate-900 dark:text-white truncate">
                  {a.testTitle}
                </h2>
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-300 font-medium">
                {new Date(a.submittedAt).toLocaleString()} · Score:{' '}
                <strong className="font-mono-tabular text-indigo-700 dark:text-cyan-300">
                  {a.totalMarks}/{a.maxMarks}
                </strong>{' '}
                · Accuracy: <strong className="font-mono-tabular">{a.accuracy}%</strong> ·{' '}
                <span className="text-emerald-700 dark:text-emerald-300 font-bold">{a.correctCount} Right</span> ·{' '}
                <span className="text-rose-700 dark:text-rose-300 font-bold">{a.incorrectCount} Wrong</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void jdtApi.downloadExcelExport({ testId: a.testId, format: 'xlsx' })}
                className="jdt-block-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/75 border border-emerald-300 dark:border-emerald-500/50 text-xs sm:text-sm text-emerald-800 dark:text-emerald-200 min-h-[42px]"
              >
                <FileSpreadsheet className="w-4 h-4" />
                EXCEL
              </button>
              <button
                type="button"
                onClick={() => onOpenAttempt(a.id, 'results')}
                className="jdt-block-btn px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-200 min-h-[42px]"
              >
                SCORECARD
              </button>
              <button
                type="button"
                onClick={() => onOpenAttempt(a.id, 'corrections')}
                className="jdt-block-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white text-xs sm:text-sm min-h-[42px] jdt-glow-violet"
              >
                <ShieldCheck className="w-4 h-4" />
                CORRECTIONS
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
