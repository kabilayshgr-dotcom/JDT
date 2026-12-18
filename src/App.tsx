import React, { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type {
  BankCounts,
  ConceptTrackerItem,
  ExamAttempt,
  PaletteTestSummary,
} from './shared/jdtTypes';
import {
  ensureSession,
  jdtApi,
  loginStudent,
  registerStudent,
  type AuthUser,
} from './utils/apiClient';
import { NavigationShell, type JdtView } from './components/NavigationShell';
import { HomeDashboard } from './components/HomeDashboard';
import { MasterPyqLibraryView, type LibraryTab } from './components/MasterPyqLibraryView';
import { UploadPaperView } from './components/UploadPaperView';
import { WeightageAnalysisView } from './components/WeightageAnalysisView';
import { ExamInterfaceView } from './components/ExamInterfaceView';
import { ResultsAndCorrectionView } from './components/ResultsAndCorrectionView';
import {
  PracticeEngineView,
  QuestionBankView,
  QuestionPaletteView,
} from './components/ThreeBanksAndPracticeViews';
import {
  ProgressDashboardView,
  RevisionHistoryView,
} from './components/ProgressAndHistoryViews';
import { InstallGuideModal, OfflineIndicator } from './components/PWAInstallBanner';
import { KeySearchAndExcelView } from './components/KeySearchAndExcelView';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWA';
import { useTheme } from './hooks/useTheme';

const EMPTY_COUNTS: BankCounts = {
  questionPaletteTests: 0,
  questionPaletteQuestions: 0,
  questionBank: 0,
  practiceBank: 0,
  redAlertActive: 0,
  greenZoneActive: 0,
  attempts: 0,
};

export default function App() {
  const [activeView, setActiveView] = useState<JdtView>('home');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [counts, setCounts] = useState<BankCounts>(EMPTY_COUNTS);
  const [palette, setPalette] = useState<PaletteTestSummary[]>([]);
  const [attempts, setAttempts] = useState<ExamAttempt[]>([]);
  const [concepts, setConcepts] = useState<ConceptTrackerItem[]>([]);
  const [practiceSummary, setPracticeSummary] = useState({
    total: 0,
    pending: 0,
    solvedCorrect: 0,
    solvedIncorrect: 0,
  });
  const [profileStats, setProfileStats] = useState({
    totalAttemptedTests: 0,
    avgAccuracy: 0,
    bestScorePct: 0,
  });

  const [activeExamTestId, setActiveExamTestId] = useState<string | null>(null);
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Student Account Modal State
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const isOnline = useOnlineStatus();
  const { canNativeInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const { isDark, toggleTheme } = useTheme();
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveExamTestId(null);
        setActiveView('key_search');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleQuickExcelExport = useCallback(async () => {
    try {
      setToastMsg('Generating Excel (.xlsx) workbook with all questions & answer keys...');
      await jdtApi.downloadExcelExport({ format: 'xlsx' });
      setToastMsg('Excel (.xlsx) downloaded with all questions, answer keys, solutions & practice drills!');
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Unable to export Excel file.');
    }
  }, []);

  const handleTriggerInstall = useCallback(async () => {
    const result = await promptInstall();
    if (result === 'manual') {
      setShowInstallGuide(true);
    }
  }, [promptInstall]);

  const loadAllData = useCallback(async () => {
    try {
      const dash = await jdtApi.getDashboard();
      setCounts(dash.counts);
      setPalette(dash.palette);
      setAttempts(dash.attempts);
      setConcepts(dash.concepts);
      setPracticeSummary(dash.practiceSummary);
      setProfileStats(dash.profileStats);
      if (dash.attempts.length > 0 && !selectedAttemptId) {
        setSelectedAttemptId(dash.attempts[0].id);
      }
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Unable to sync workspace data.');
    } finally {
      setLoading(false);
    }
  }, [selectedAttemptId]);

  useEffect(() => {
    ensureSession()
      .then((u) => {
        setUser(u);
        return loadAllData();
      })
      .catch(() => setLoading(false));
  }, [loadAllData]);

  const handleStartTest = (testId: string) => {
    setActiveExamTestId(testId);
    setActiveView('exam');
  };

  const handleStartLatestExam = () => {
    const ready = palette.find((t) => !t.latestAttemptId) ?? palette[0];
    if (ready) {
      handleStartTest(ready.id);
    } else {
      setActiveView('upload');
    }
  };

  const handleExamSubmitted = async (
    attempt: ExamAttempt,
    generatedPracticeCount: number,
    warning?: string,
    practiceQueued?: boolean
  ) => {
    setActiveExamTestId(null);
    setSelectedAttemptId(attempt.id);
    await loadAllData();
    setActiveView('results');
    if (warning) {
      setToastMsg(warning);
    } else if (generatedPracticeCount > 0) {
      setToastMsg(
        `Exam graded accurately! ${generatedPracticeCount} practice drills ready.`
      );
    } else if (practiceQueued) {
      setToastMsg('Examination graded! Review your scorecard and detailed explanations.');
      for (const delay of [6000, 14000, 24000]) {
        window.setTimeout(() => {
          void loadAllData();
        }, delay);
      }
    } else {
      setToastMsg('Examination graded! View your scorecard and detailed corrections below.');
    }
  };

  const handleDeletePaletteTest = async (testId: string) => {
    await jdtApi.deletePaletteTest(testId);
    await loadAllData();
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const nextUser =
        authMode === 'login'
          ? await loginStudent(authEmail, authPassword)
          : await registerStudent(authName, authEmail, authPassword);
      setUser(nextUser);
      setShowAuthModal(false);
      setSelectedAttemptId(null);
      await loadAllData();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    }
  };

  return (
    <NavigationShell
      activeView={activeView}
      onNavigate={(v) => {
        if (v !== 'exam') setActiveExamTestId(null);
        setActiveView(v);
      }}
      onStartLatestExam={handleStartLatestExam}
      counts={counts}
      user={user}
      onOpenAuthModal={() => setShowAuthModal(true)}
      examInProgress={activeView === 'exam' && Boolean(activeExamTestId)}
      isInstalled={isInstalled}
      canNativeInstall={canNativeInstall}
      onTriggerInstall={handleTriggerInstall}
      isDark={isDark}
      onToggleTheme={toggleTheme}
      onQuickExcelExport={() => void handleQuickExcelExport()}
    >
      {toastMsg && (
        <div className="mb-4 rounded-2xl bg-sky-50 dark:bg-sky-950/85 border-2 border-sky-300 dark:border-cyan-400/60 px-4 py-3.5 text-sm sm:text-base font-bold text-sky-950 dark:text-cyan-100 flex items-center justify-between gap-3 jdt-glow-sky">
          <span>{toastMsg}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setToastMsg(null)}
            className="text-sky-700 dark:text-cyan-300 hover:opacity-80"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="jdt-glass rounded-3xl p-12 text-center text-slate-700 dark:text-cyan-200 jdt-block-title text-lg">
          Preparing JEE Master PYQ Library 2027...
        </div>
      ) : (
        <>
          {(activeView === 'pyq_master' ||
            activeView === 'pyq_physics' ||
            activeView === 'pyq_chemistry' ||
            activeView === 'pyq_math' ||
            activeView === 'shift_papers' ||
            activeView === 'pyq_import') && (
            <MasterPyqLibraryView
              initialTab={
                (
                  {
                    pyq_master: 'overview',
                    pyq_physics: 'Physics',
                    pyq_chemistry: 'Chemistry',
                    pyq_math: 'Mathematics',
                    shift_papers: 'shifts',
                    pyq_import: 'import',
                  } as Record<string, LibraryTab>
                )[activeView]
              }
              onOpenPdfUploader={() => setActiveView('upload')}
              onDataChanged={() => void loadAllData()}
            />
          )}

          {activeView === 'home' && (
            <HomeDashboard
              counts={counts}
              palette={palette}
              attempts={attempts}
              profileStats={profileStats}
              isInstalled={isInstalled}
              onTriggerInstall={handleTriggerInstall}
              onNavigate={setActiveView}
              onStartTest={handleStartTest}
              onOpenAttempt={(id) => {
                setSelectedAttemptId(id);
                setActiveView('corrections');
              }}
              onQuickSearch={(q) => {
                setQuickSearchQuery(q);
                setActiveView('key_search');
              }}
              onQuickExcelExport={() => void handleQuickExcelExport()}
            />
          )}

          {activeView === 'key_search' && (
            <KeySearchAndExcelView
              initialQuery={quickSearchQuery}
              onStartExam={handleStartTest}
            />
          )}

          {activeView === 'upload' && (
            <UploadPaperView
              onPaperCreated={() => {
                void loadAllData();
              }}
              onStartExam={handleStartTest}
              onOpenShiftPapers={() => setActiveView('shift_papers')}
            />
          )}

          {activeView === 'exam' && activeExamTestId && (
            <ExamInterfaceView
              testId={activeExamTestId}
              onSubmitted={handleExamSubmitted}
              onExitExam={() => {
                setActiveExamTestId(null);
                setActiveView('palette');
              }}
            />
          )}

          {(activeView === 'results' || activeView === 'corrections') && (
            <ResultsAndCorrectionView
              mode={activeView}
              attempts={attempts}
              selectedAttemptId={selectedAttemptId}
              onSelectAttempt={setSelectedAttemptId}
              onNavigate={setActiveView}
              onPracticeGenerated={() => void loadAllData()}
            />
          )}

          {activeView === 'palette' && (
            <QuestionPaletteView
              tests={palette}
              onStartExam={handleStartTest}
              onDeleteTest={handleDeletePaletteTest}
              onOpenAttempt={(id) => {
                setSelectedAttemptId(id);
                setActiveView('corrections');
              }}
              onNavigate={setActiveView}
              onRefresh={loadAllData}
            />
          )}

          {activeView === 'question_bank' && (
            <QuestionBankView
              onCreateExamFromSelection={() => void loadAllData()}
              onStartExam={handleStartTest}
            />
          )}

          {(activeView === 'practice_bank' ||
            activeView === 'pyq_palette' ||
            activeView === 'red_alert' ||
            activeView === 'green_zone' ||
            activeView === 'smart_practice') && (
            <PracticeEngineView
              mode={activeView}
              concepts={concepts}
              attempts={attempts}
              onPracticeUpdated={() => void loadAllData()}
            />
          )}

          {activeView === 'weightage' && <WeightageAnalysisView isDark={isDark} />}

          {activeView === 'progress' && (
            <ProgressDashboardView
              attempts={attempts}
              concepts={concepts}
              practiceSummary={practiceSummary}
              user={user}
              onDataRestored={() => void loadAllData()}
            />
          )}

          {activeView === 'history' && (
            <RevisionHistoryView
              attempts={attempts}
              onOpenAttempt={(id, target) => {
                setSelectedAttemptId(id);
                setActiveView(target);
              }}
            />
          )}
        </>
      )}

      {/* Student Account Modal */}
      {showAuthModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-dialog-title"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border-2 border-indigo-200 dark:border-cyan-500/40 jdt-glow-violet">
            <div className="flex items-center justify-between">
              <h2 id="auth-dialog-title" className="jdt-block-title text-lg text-slate-900 dark:text-white">
                {authMode === 'login' ? 'SIGN IN TO JDT VAULT' : 'CREATE STUDENT ACCOUNT'}
              </h2>
              <button
                type="button"
                aria-label="Close account modal"
                onClick={() => setShowAuthModal(false)}
                className="p-2 rounded-xl text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300">
              Current workspace: <strong className="text-slate-900 dark:text-white">{user?.name}</strong> ({user?.email}). Sign in or create a private student record to isolate your papers and progress.
            </p>

            {authError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-500/50 text-sm font-bold text-rose-800 dark:text-rose-200">
                {authError}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              {authMode === 'register' && (
                <div>
                  <label htmlFor="auth-name" className="block text-sm font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    className="jdt-glow-input w-full px-3.5 py-3 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-base text-slate-900 dark:text-white"
                  />
                </div>
              )}
              <div>
                <label htmlFor="auth-email" className="block text-sm font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="jdt-glow-input w-full px-3.5 py-3 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-base text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="auth-password" className="block text-sm font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Password (min 6 characters)
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="jdt-glow-input w-full px-3.5 py-3 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-base text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="jdt-block-btn jdt-glow-btn w-full py-3 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 text-white text-base"
              >
                {authMode === 'login' ? 'SIGN IN' : 'CREATE ACCOUNT'}
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                setAuthError(null);
                setAuthMode((m) => (m === 'login' ? 'register' : 'login'));
              }}
              className="w-full text-center text-sm font-bold text-violet-700 dark:text-cyan-300 hover:underline"
            >
              {authMode === 'login'
                ? 'Need a private student account? Register here'
                : 'Already have an account? Sign in'}
            </button>
          </div>
        </div>
      )}

      <InstallGuideModal
        open={showInstallGuide}
        onClose={() => setShowInstallGuide(false)}
        isIOS={isIOS}
        canNativeInstall={canNativeInstall}
        onNativeInstall={() => {
          void promptInstall().then((res) => {
            if (res === 'accepted') setShowInstallGuide(false);
          });
        }}
      />

      <OfflineIndicator isOnline={isOnline} />
    </NavigationShell>
  );
}
