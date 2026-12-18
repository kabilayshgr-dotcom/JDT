import React, { useState } from 'react';
import {
  ArrowRight,
  Atom,
  Award,
  BarChart3,
  BookOpen,
  Brain,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileUp,
  FlaskConical,
  History,
  Layers,
  PlayCircle,
  Search,
  ShieldCheck,
  Sigma,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { BankCounts, ExamAttempt, PaletteTestSummary } from '../shared/jdtTypes';
import type { JdtView } from './NavigationShell';
import { AppLogo } from './AppLogo';

interface HomeDashboardProps {
  counts: BankCounts;
  palette: PaletteTestSummary[];
  attempts: ExamAttempt[];
  profileStats: {
    totalAttemptedTests: number;
    avgAccuracy: number;
    bestScorePct: number;
  };
  isInstalled?: boolean;
  onTriggerInstall?: () => void;
  onNavigate: (view: JdtView) => void;
  onStartTest: (testId: string) => void;
  onOpenAttempt: (attemptId: string) => void;
  onQuickSearch: (query: string) => void;
  onQuickExcelExport: () => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  counts,
  palette,
  attempts,
  profileStats,
  isInstalled = false,
  onTriggerInstall,
  onNavigate,
  onStartTest,
  onOpenAttempt,
  onQuickSearch,
  onQuickExcelExport,
}) => {
  const readyTest = palette.find((t) => !t.latestAttemptId) ?? palette[0];
  const latestAttempt = attempts[0];
  const [heroQuery, setHeroQuery] = useState('');

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onQuickSearch(heroQuery.trim());
  };

  return (
    <div className="space-y-6">
      {/* Luminous Glowing Block-Letter Hero Card */}
      <section className="relative overflow-hidden rounded-3xl jdt-glass p-6 sm:p-8 lg:p-10 border-2 border-sky-300/60 dark:border-cyan-400/45 jdt-glow-sky">
        {/* Drifting glowing orbs */}
        <span
          aria-hidden="true"
          className="jdt-particle absolute top-8 left-10 w-4 h-4 rounded-full bg-cyan-400/70 blur-[2px]"
        />
        <span
          aria-hidden="true"
          className="jdt-particle absolute bottom-10 right-32 w-4 h-4 rounded-full bg-violet-500/70 blur-[2px]"
          style={{ animationDelay: '1.5s' }}
        />
        <span
          aria-hidden="true"
          className="jdt-particle absolute top-16 right-48 w-3.5 h-3.5 rounded-full bg-emerald-400/70 blur-[2px]"
          style={{ animationDelay: '3s' }}
        />
        <span
          aria-hidden="true"
          className="jdt-particle absolute bottom-16 left-48 w-3.5 h-3.5 rounded-full bg-fuchsia-400/70 blur-[2px]"
          style={{ animationDelay: '2.2s' }}
        />

        {/* Centered Official Brand Logo Emblem */}
        <div className="relative flex flex-col items-center text-center mb-6">
          <AppLogo size="xl" className="shadow-[0_0_28px_rgba(56,189,248,0.5)] ring-2 ring-cyan-300/60" />
          <div className="mt-3 space-y-1">
            <div className="jdt-block-title text-lg sm:text-xl text-indigo-700 dark:text-cyan-300 jdt-text-glow">
              Official JEE Digital Examination &amp; Mastery Portal
            </div>
            <div className="jdt-cursive text-xl sm:text-2xl text-slate-700 dark:text-violet-200 font-bold">
              Learn · Attempt · Analyse · Correct · Master
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-7 items-center">
          <div className="xl:col-span-8 space-y-5">
            <h1 className="jdt-block-title text-2xl sm:text-4xl text-slate-900 dark:text-white leading-[1.18] [text-wrap:balance] jdt-text-glow">
              Every Test Makes You Stronger.{' '}
              <span className="jdt-cursive jdt-shimmer-text text-3xl sm:text-4xl font-bold block sm:inline">
                Every Mistake Makes You Smarter.
              </span>
            </h1>

            <p className="text-slate-700 dark:text-slate-200 text-base sm:text-lg max-w-2xl leading-relaxed">
              Upload any Physics, Chemistry, or Mathematics paper in PDF or image format. Explore 5,000+ Question Bank PYQs and 5,000+ Practice Bank PYQs (2000–2026) with aligned keys and instant Excel export.
            </p>

            {/* Instant Hero Fast Key Search Bar */}
            <form onSubmit={handleHeroSearch} className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <div className="relative flex-1 jdt-glow-input rounded-2xl border-2 border-sky-400/80 dark:border-cyan-400/70 bg-white dark:bg-slate-950/90 transition">
                <Search className="w-5 h-5 text-sky-600 dark:text-cyan-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={heroQuery}
                  onChange={(e) => setHeroQuery(e.target.value)}
                  placeholder="Fast search key: Q1, chapter, formula, year, or answer..."
                  aria-label="Quick search answer keys"
                  className="w-full pl-12 pr-4 py-3.5 bg-transparent text-base sm:text-lg text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="jdt-block-btn jdt-glow-btn px-6 py-3.5 rounded-2xl bg-gradient-to-r from-sky-500 via-indigo-600 to-violet-600 text-white text-base min-h-[52px] whitespace-nowrap"
              >
                Search Keys
              </button>
            </form>

            {/* Big Glowing Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onQuickExcelExport}
                className="jdt-block-btn jdt-glow-emerald inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 text-white text-base min-h-[48px] whitespace-nowrap hover:brightness-105 transition"
              >
                <FileSpreadsheet className="w-5 h-5" />
                Export Excel
              </button>
              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="jdt-block-btn jdt-glow-btn inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-sky-500 via-violet-600 to-fuchsia-500 text-white text-base min-h-[48px] whitespace-nowrap"
              >
                <FileUp className="w-5 h-5" />
                Upload Paper
              </button>
              {readyTest && (
                <button
                  type="button"
                  onClick={() => onStartTest(readyTest.id)}
                  className="jdt-block-btn inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white dark:bg-slate-900 border-2 border-teal-500 text-teal-800 dark:text-teal-300 text-base hover:bg-teal-50 dark:hover:bg-teal-950/60 transition min-h-[48px] whitespace-nowrap"
                >
                  <PlayCircle className="w-5 h-5" />
                  Start Exam
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('corrections')}
                className="jdt-block-btn inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 text-base hover:bg-slate-50 dark:hover:bg-slate-800 transition min-h-[48px] whitespace-nowrap"
              >
                <ClipboardList className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                Corrections
              </button>
              {onTriggerInstall && !isInstalled && (
                <button
                  type="button"
                  onClick={onTriggerInstall}
                  className="jdt-block-btn inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-indigo-600 text-white text-base hover:bg-indigo-500 jdt-glow-violet transition min-h-[48px] whitespace-nowrap"
                >
                  <Download className="w-5 h-5" />
                  Install App
                </button>
              )}
            </div>
          </div>

          {/* Right Glowing KPI Matrix */}
          <div className="xl:col-span-4 grid grid-cols-2 gap-3.5">
            <div className="rounded-2xl bg-gradient-to-br from-sky-100 to-indigo-100 dark:from-sky-950/80 dark:to-indigo-950/80 border border-sky-300 dark:border-cyan-400/50 p-4 jdt-glow-sky">
              <div className="jdt-block-title text-sm text-sky-800 dark:text-cyan-300">Tests Done</div>
              <div className="font-mono-tabular text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white mt-1">
                {profileStats.totalAttemptedTests}
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                Saved attempts
              </div>
            </div>
            <div className="rounded-2xl bg-gradient-to-br from-emerald-100 to-teal-100 dark:from-emerald-950/80 dark:to-teal-950/80 border border-emerald-300 dark:border-emerald-400/50 p-4 jdt-glow-emerald">
              <div className="jdt-block-title text-sm text-emerald-800 dark:text-emerald-300">Accuracy</div>
              <div className="font-mono-tabular text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white mt-1">
                {profileStats.avgAccuracy}%
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                Best: {profileStats.bestScorePct}%
              </div>
            </div>
            <div className="rounded-2xl bg-gradient-to-br from-indigo-100 to-violet-100 dark:from-indigo-950/80 dark:to-violet-950/80 border border-indigo-300 dark:border-violet-400/50 p-4 jdt-glow-violet">
              <div className="jdt-block-title text-sm text-indigo-800 dark:text-violet-300">Shift Papers</div>
              <div className="font-mono-tabular text-3xl sm:text-4xl font-semibold text-slate-900 dark:text-white mt-1">
                {counts.questionPaletteTests}
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                Uploaded papers
              </div>
            </div>
            <div className="rounded-2xl bg-gradient-to-br from-amber-100 to-cyan-100 dark:from-amber-950/70 dark:to-cyan-950/80 border border-amber-300 dark:border-amber-400/50 p-4 jdt-glow-amber">
              <div className="jdt-block-title text-sm text-amber-800 dark:text-amber-300">Chapter Units</div>
              <div className="font-mono-tabular text-3xl sm:text-4xl font-semibold text-slate-900 dark:text-white mt-1">
                54
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                Weightage tracked
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three-Bank Architecture Cards */}
      <section aria-labelledby="three-banks-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="three-banks-heading" className="jdt-block-title text-2xl sm:text-3xl text-slate-900 dark:text-white jdt-text-glow">
            Three-Bank Examination Archive
          </h2>
          <span className="text-sm font-bold text-slate-600 dark:text-cyan-300 flex items-center gap-1.5">
            <ShieldCheck className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            Private Server-Side Answer Keys
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('palette')}
            className="text-left jdt-glass jdt-glow-hover rounded-2xl p-6 border-2 border-sky-300/80 dark:border-cyan-500/45 transition group"
          >
            <div className="flex items-center justify-between">
              <span className="p-3 rounded-xl bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-cyan-300 jdt-glow-sky">
                <Layers className="w-6 h-6" />
              </span>
              <span className="font-mono-tabular text-2xl font-extrabold text-sky-700 dark:text-cyan-300">
                {counts.questionPaletteTests} PAPERS
              </span>
            </div>
            <h3 className="jdt-block-title text-lg text-slate-900 dark:text-white mt-4 group-hover:text-sky-700 dark:group-hover:text-cyan-300 transition-colors">
              QUESTION PALETTE
            </h3>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1.5 font-medium">
              Daily exams with 100% page audit &amp; verified answer keys ({counts.questionPaletteQuestions} Qs).
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('question_bank')}
            className="text-left jdt-glass jdt-glow-hover rounded-2xl p-6 border-2 border-emerald-300/80 dark:border-emerald-500/45 transition group"
          >
            <div className="flex items-center justify-between">
              <span className="p-3 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 jdt-glow-emerald">
                <BookOpen className="w-6 h-6" />
              </span>
              <span className="font-mono-tabular text-2xl font-semibold text-emerald-700 dark:text-emerald-300">
                {counts.questionPaletteQuestions} Qs
              </span>
            </div>
            <h3 className="jdt-block-title text-lg text-slate-900 dark:text-white mt-4 group-hover:text-emerald-700 dark:group-hover:text-emerald-300 transition-colors">
              QUESTION BANK (SHIFT PAPERS)
            </h3>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1.5">
              Your uploaded shift papers preserved as-is, organized by subject, chapter, and answer key.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('practice_bank')}
            className="text-left jdt-glass jdt-glow-hover rounded-2xl p-6 border-2 border-violet-300/80 dark:border-violet-500/45 transition group"
          >
            <div className="flex items-center justify-between">
              <span className="p-3 rounded-xl bg-violet-100 dark:bg-violet-950 text-violet-700 dark:text-violet-300 jdt-glow-violet">
                <Brain className="w-6 h-6" />
              </span>
              <span className="font-mono-tabular text-2xl font-extrabold text-violet-700 dark:text-violet-300">
                {counts.practiceBank} DRILLS
              </span>
            </div>
            <h3 className="jdt-block-title text-lg text-slate-900 dark:text-white mt-4 group-hover:text-violet-700 dark:group-hover:text-violet-300 transition-colors">
              PRACTICE BANK
            </h3>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1.5">
              One-by-one PYQs (2000–2026) with separate PYQ Palette, full explanations, and answer-gated PDFs.
            </p>
          </button>
        </div>
      </section>

      {/* Three Glowing Subject Engines */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="jdt-glass rounded-2xl p-5 border-2 border-sky-300/80 dark:border-cyan-500/40 jdt-glow-sky">
          <div className="jdt-block-title flex items-center gap-2.5 text-sky-700 dark:text-cyan-300 text-lg">
            <Atom className="w-6 h-6" />
            PHYSICS ENGINE
          </div>
          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 mt-2 font-medium">
            Vector analysis, free-body laws, units &amp; dimensions, graph reading, and numerical checks.
          </p>
        </div>
        <div className="jdt-glass rounded-2xl p-5 border-2 border-emerald-300/80 dark:border-emerald-500/40 jdt-glow-emerald">
          <div className="jdt-block-title flex items-center gap-2.5 text-emerald-700 dark:text-emerald-300 text-lg">
            <FlaskConical className="w-6 h-6" />
            CHEMISTRY ENGINE
          </div>
          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 mt-2 font-medium">
            NCERT Class 11 &amp; 12 laws, organic mechanisms, inorganic exceptions, and stoichiometry.
          </p>
        </div>
        <div className="jdt-glass rounded-2xl p-5 border-2 border-violet-300/80 dark:border-violet-500/40 jdt-glow-violet">
          <div className="jdt-block-title flex items-center gap-2.5 text-violet-700 dark:text-violet-300 text-lg">
            <Sigma className="w-6 h-6" />
            MATHS ENGINE
          </div>
          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 mt-2 font-medium">
            Calculus, algebra, coordinate geometry, domain checks, and independent root substitution.
          </p>
        </div>
      </section>

      {/* Daily Papers + Latest Performance */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="jdt-glass rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="jdt-block-title text-lg text-slate-900 dark:text-white">
              DAILY PAPERS READY
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('palette')}
              className="jdt-block-btn text-xs sm:text-sm text-sky-700 dark:text-cyan-300 hover:underline inline-flex items-center gap-1"
            >
              VIEW ALL <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-3">
            {palette.slice(0, 3).map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700"
              >
                <div className="min-w-0">
                  <div className="font-bold text-base text-slate-900 dark:text-white truncate">{t.title}</div>
                  <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5 font-medium">
                    {t.questionCount} Qs · {t.config.durationMinutes} min · {t.auditSummary.status}
                    {typeof t.latestScore === 'number' ? ` · Last: ${t.latestScore}/${t.latestMaxMarks}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onStartTest(t.id)}
                  className="jdt-block-btn px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm whitespace-nowrap shrink-0 min-h-[42px] jdt-glow-sky"
                >
                  {t.latestAttemptId ? 'RETAKE' : 'START'}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="jdt-glass rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="jdt-block-title text-lg text-slate-900 dark:text-white">
              LATEST PERFORMANCE
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="jdt-block-btn text-xs sm:text-sm text-violet-700 dark:text-violet-300 hover:underline inline-flex items-center gap-1"
            >
              ANALYTICS <TrendingUp className="w-4 h-4" />
            </button>
          </div>

          {latestAttempt ? (
            <div className="space-y-3.5">
              <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-50 via-violet-50 to-pink-50 dark:from-indigo-950/70 dark:via-violet-950/70 dark:to-fuchsia-950/60 border border-indigo-200 dark:border-violet-500/40">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-base text-slate-900 dark:text-white truncate">
                    {latestAttempt.testTitle}
                  </div>
                  <span className="font-mono-tabular text-lg font-extrabold text-indigo-700 dark:text-cyan-300 shrink-0">
                    {latestAttempt.totalMarks} / {latestAttempt.maxMarks}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 text-sm font-bold mt-2">
                  <span className="text-emerald-700 dark:text-emerald-300">
                    {latestAttempt.correctCount} RIGHT
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-rose-700 dark:text-rose-300">
                    {latestAttempt.incorrectCount} WRONG
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-amber-700 dark:text-amber-300">
                    {latestAttempt.unattemptedCount} SKIPPED
                  </span>
                </div>
                <div className="flex flex-wrap gap-2.5 mt-3.5">
                  <button
                    type="button"
                    onClick={() => onOpenAttempt(latestAttempt.id)}
                    className="jdt-block-btn px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-indigo-300 dark:border-cyan-500/40 text-xs sm:text-sm text-indigo-800 dark:text-cyan-300"
                  >
                    CORRECTIONS
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('weightage')}
                    className="jdt-block-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 text-white text-xs sm:text-sm jdt-glow-sky"
                  >
                    <BarChart3 className="w-4 h-4" />
                    Chapter Weightage
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('practice_bank')}
                    className="jdt-block-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white text-xs sm:text-sm jdt-glow-violet"
                  >
                    <Brain className="w-4 h-4" />
                    PYQ Practice
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate('smart_practice')}
                  className="p-3.5 rounded-2xl bg-pink-50 dark:bg-pink-950/60 border border-pink-200 dark:border-pink-500/40 text-left hover:brightness-105 transition"
                >
                  <Sparkles className="w-5 h-5 text-pink-600 dark:text-pink-400 mb-1" />
                  <div className="jdt-block-title text-xs sm:text-sm text-slate-900 dark:text-white">SMART</div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 font-semibold">50/30/20</div>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('results')}
                  className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-500/40 text-left hover:brightness-105 transition"
                >
                  <Award className="w-5 h-5 text-amber-600 dark:text-amber-400 mb-1" />
                  <div className="jdt-block-title text-xs sm:text-sm text-slate-900 dark:text-white">RESULTS</div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 font-semibold">Scorecards</div>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('history')}
                  className="p-3.5 rounded-2xl bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-500/40 text-left hover:brightness-105 transition"
                >
                  <History className="w-5 h-5 text-purple-600 dark:text-purple-400 mb-1" />
                  <div className="jdt-block-title text-xs sm:text-sm text-slate-900 dark:text-white">HISTORY</div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 font-semibold">{counts.attempts} Runs</div>
                </button>
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-center text-base text-slate-700 dark:text-slate-300 font-medium">
              Attempt a paper from the Question Palette to unlock AI corrections and adaptive practice.
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
