import React, { useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Brain,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileUp,
  FlaskConical,
  History,
  Home,
  Layers,
  Menu,
  Moon,
  PlayCircle,
  Search,
  ShieldCheck,
  Sigma,
  Sparkles,
  Sun,
  TrendingUp,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import type { BankCounts } from '../shared/jdtTypes';
import type { AuthUser } from '../utils/apiClient';
import { PWAInstallButton } from './PWAInstallBanner';
import { AppLogo } from './AppLogo';

export type JdtView =
  | 'pyq_master'
  | 'pyq_physics'
  | 'pyq_chemistry'
  | 'pyq_math'
  | 'shift_papers'
  | 'pyq_import'
  | 'home'
  | 'key_search'
  | 'upload'
  | 'exam'
  | 'results'
  | 'corrections'
  | 'red_alert'
  | 'green_zone'
  | 'smart_practice'
  | 'progress'
  | 'history'
  | 'palette'
  | 'pyq_palette'
  | 'question_bank'
  | 'practice_bank'
  | 'weightage';

interface NavigationShellProps {
  activeView: JdtView;
  onNavigate: (view: JdtView) => void;
  onStartLatestExam: () => void;
  counts: BankCounts;
  user: AuthUser | null;
  onOpenAuthModal: () => void;
  examInProgress?: boolean;
  isInstalled?: boolean;
  canNativeInstall?: boolean;
  onTriggerInstall?: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onQuickExcelExport: () => void;
  children: React.ReactNode;
}

type PortalPolicyModal = 'guidelines' | 'privacy' | null;

export const NavigationShell: React.FC<NavigationShellProps> = ({
  activeView,
  onNavigate,
  onStartLatestExam,
  counts,
  user,
  onOpenAuthModal,
  examInProgress = false,
  isInstalled = false,
  canNativeInstall = false,
  onTriggerInstall,
  isDark,
  onToggleTheme,
  onQuickExcelExport,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [policyModal, setPolicyModal] = useState<PortalPolicyModal>(null);

  const mainNavItems: Array<{
    id: JdtView;
    label: string;
    icon: React.FC<{ className?: string }>;
    accent: string;
    badge?: number;
  }> = [
    { id: 'home', label: 'Home', icon: Home, accent: 'text-sky-600 dark:text-cyan-400' },
    { id: 'shift_papers', label: 'Shift-Wise Papers', icon: Calendar, accent: 'text-amber-600 dark:text-amber-400' },
    { id: 'pyq_master', label: 'Master PYQ Library', icon: BookOpen, accent: 'text-violet-600 dark:text-violet-400' },
    {
      id: 'key_search',
      label: 'Fast Key Search & Excel',
      icon: Search,
      accent: 'text-emerald-600 dark:text-emerald-400',
      badge: counts.questionBank,
    },
    { id: 'upload', label: 'Upload Paper', icon: FileUp, accent: 'text-violet-600 dark:text-violet-400' },
    { id: 'exam', label: 'Start Exam', icon: PlayCircle, accent: 'text-teal-600 dark:text-teal-400' },
    { id: 'results', label: 'My Results', icon: Award, accent: 'text-amber-600 dark:text-amber-400' },
    { id: 'corrections', label: 'Corrections', icon: ClipboardList, accent: 'text-indigo-600 dark:text-indigo-400' },
    { id: 'weightage', label: 'Chapter Weightage', icon: BarChart3, accent: 'text-amber-600 dark:text-amber-400' },
    { id: 'smart_practice', label: 'Smart Practice', icon: Sparkles, accent: 'text-violet-600 dark:text-violet-300' },
    { id: 'pyq_import', label: 'Import Questions', icon: Upload, accent: 'text-teal-600 dark:text-teal-400' },
    { id: 'progress', label: 'My Progress', icon: TrendingUp, accent: 'text-sky-600 dark:text-cyan-400' },
    {
      id: 'history',
      label: 'History',
      icon: History,
      accent: 'text-purple-600 dark:text-purple-400',
      badge: counts.attempts,
    },
  ];

  const handleNavClick = (id: JdtView) => {
    setMobileMenuOpen(false);
    if (id === 'exam' && activeView !== 'exam') {
      onStartLatestExam();
      return;
    }
    onNavigate(id);
  };

  const bankButtons: Array<{
    id: JdtView;
    label: string;
    subtitle: string;
    count: number;
    icon: React.FC<{ className?: string }>;
    activeStyle: string;
    idleStyle: string;
  }> = [
    {
      id: 'palette',
      label: 'Uploaded Paper Palette',
      subtitle: 'Your Uploaded PDFs',
      count: counts.questionPaletteTests,
      icon: Layers,
      activeStyle: 'bg-gradient-to-r from-sky-500 to-blue-600 text-white jdt-glow-sky',
      idleStyle:
        'bg-sky-50/90 dark:bg-sky-950/60 text-sky-950 dark:text-sky-100 border border-sky-300 dark:border-cyan-500/40 hover:border-sky-400',
    },
    {
      id: 'pyq_palette',
      label: 'PYQ Question Palette',
      subtitle: 'Separate PYQ Grid',
      count: counts.practiceBank,
      icon: Sparkles,
      activeStyle: 'bg-gradient-to-r from-fuchsia-500 via-violet-600 to-indigo-600 text-white jdt-glow-violet',
      idleStyle:
        'bg-fuchsia-50/90 dark:bg-fuchsia-950/55 text-fuchsia-950 dark:text-fuchsia-100 border border-fuchsia-300 dark:border-fuchsia-500/40 hover:border-fuchsia-400',
    },
    {
      id: 'question_bank',
      label: 'Question Bank',
      subtitle: 'Uploaded Shift Papers',
      count: counts.questionBank,
      icon: BookOpen,
      activeStyle: 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white jdt-glow-emerald',
      idleStyle:
        'bg-emerald-50/90 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-100 border border-emerald-300 dark:border-emerald-500/40 hover:border-emerald-400',
    },
    {
      id: 'practice_bank',
      label: 'PYQ Practice Bank',
      subtitle: 'One-by-One + PDF',
      count: counts.practiceBank,
      icon: Brain,
      activeStyle: 'bg-gradient-to-r from-amber-500 via-orange-500 to-pink-500 text-white jdt-glow-amber',
      idleStyle:
        'bg-amber-50/90 dark:bg-amber-950/55 text-amber-950 dark:text-amber-100 border border-amber-300 dark:border-amber-500/40 hover:border-amber-400',
    },
  ];

  return (
    <div className="min-h-screen jdt-canvas flex flex-col text-slate-900 dark:text-slate-100">
      {/* Top App Header */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-950/88 backdrop-blur-lg border-b border-indigo-200/80 dark:border-cyan-500/25 shadow-sm dark:shadow-[0_4px_28px_rgba(34,211,238,0.12)]">
        <div className="relative max-w-[1440px] mx-auto px-3 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-2">
          {/* Zone 1 (Left): Mobile Menu + Block-Letter Brand Wordmark */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 z-10">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="lg:hidden min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shrink-0"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded-xl min-w-0"
            >
              <AppLogo size="sm" className="sm:hidden" />
              <span className="jdt-block-title text-lg sm:text-xl jdt-shimmer-text whitespace-nowrap">
                <span className="sm:hidden">JDT</span>
                <span className="hidden sm:inline">
                  JDT · <span className="jdt-cursive text-lg sm:text-xl">JEE Digital Test</span>
                </span>
              </span>
            </button>
          </div>

          {/* Zone 2 (Center): Official Brand Logo Mark */}
          <div className="hidden sm:flex absolute left-1/2 -translate-x-1/2 items-center justify-center z-10">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              aria-label="JDT Official Logo – Return Home"
              className="group flex items-center justify-center rounded-[14px] transition hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <AppLogo size="md" className="shadow-[0_0_24px_rgba(56,189,248,0.5)]" />
            </button>
          </div>

          {/* Zone 3 (Right): Theme Switch + Fast Search + Install + Primary Action */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 z-10">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl border-2 border-indigo-300/80 dark:border-cyan-400/60 bg-indigo-50 dark:bg-slate-900 text-indigo-900 dark:text-cyan-300 text-xs sm:text-sm font-bold hover:brightness-105 jdt-glow-sky whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-indigo-700" />}
              <span className="hidden xl:inline jdt-block-btn">{isDark ? 'LIGHT' : 'DARK'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('key_search')}
              aria-label="Fast key search"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border-2 border-emerald-400/70 dark:border-emerald-400/60 bg-emerald-50 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 text-xs sm:text-sm font-bold hover:brightness-105 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Search className="w-4 h-4" />
              <span className="jdt-block-btn">FIND KEY</span>
            </button>

            {onTriggerInstall && (
              <div className="hidden xl:flex">
                <PWAInstallButton
                  isInstalled={isInstalled}
                  canNativeInstall={canNativeInstall}
                  onTriggerInstall={onTriggerInstall}
                />
              </div>
            )}

            <button
              type="button"
              onClick={onOpenAuthModal}
              aria-label="Student account settings"
              className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <UserCheck className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              <span className="max-w-[110px] truncate">{user?.name || 'JDT Scholar'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('upload')}
              className="jdt-block-btn px-3 sm:px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 via-violet-600 to-fuchsia-500 text-white text-xs sm:text-sm jdt-glow-btn whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <span className="sm:hidden">UPLOAD</span>
              <span className="hidden sm:inline">UPLOAD PAPER</span>
            </button>
          </div>
        </div>

        {/* Mobile Quick Bar (< md) */}
        <div className="flex md:hidden items-center justify-between gap-2 h-11 border-t border-indigo-200/70 dark:border-cyan-500/20 bg-white/85 dark:bg-slate-950/85 px-3 text-xs font-medium">
          <div className="flex items-center gap-3 overflow-x-auto">
            <button
              type="button"
              onClick={() => handleNavClick('key_search')}
              className={`jdt-block-btn whitespace-nowrap shrink-0 ${
                activeView === 'key_search'
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              FIND KEY
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('palette')}
              className={`jdt-block-btn whitespace-nowrap shrink-0 ${
                activeView === 'palette'
                  ? 'text-sky-700 dark:text-cyan-300'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              PALETTE
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('question_bank')}
              className={`jdt-block-btn whitespace-nowrap shrink-0 ${
                activeView === 'question_bank'
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              BANK
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('shift_papers')}
              className={`jdt-block-btn whitespace-nowrap shrink-0 ${
                activeView === 'shift_papers'
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              SHIFTS
            </button>
            <button
              type="button"
              onClick={onQuickExcelExport}
              className="jdt-block-btn whitespace-nowrap shrink-0 text-teal-700 dark:text-teal-300 inline-flex items-center gap-1"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              EXCEL
            </button>
          </div>
          {onTriggerInstall && !isInstalled && (
            <button
              type="button"
              onClick={onTriggerInstall}
              aria-label="Install JDT Official App Mobile"
              className="jdt-block-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>APP</span>
            </button>
          )}
        </div>

        {/* Centered Quick Links Sub-Bar (Desktop / Tablet) */}
        <nav
          aria-label="Quick navigation"
          className="hidden md:flex items-center justify-center gap-7 h-11 border-t border-indigo-200/70 dark:border-cyan-500/20 bg-white/75 dark:bg-slate-950/75 text-sm font-medium px-6"
        >
          {(
            [
              ['key_search', 'FAST KEY SEARCH', 'border-emerald-500 text-emerald-700 dark:text-emerald-300'],
              ['palette', 'QUESTION PALETTE', 'border-sky-500 text-sky-700 dark:text-cyan-300'],
              ['question_bank', 'QUESTION BANK', 'border-teal-500 text-teal-700 dark:text-teal-300'],
              ['practice_bank', 'PRACTICE BANK', 'border-violet-500 text-violet-700 dark:text-violet-300'],
              ['shift_papers', 'SHIFT-WISE PAPERS', 'border-amber-500 text-amber-700 dark:text-amber-300'],
              ['corrections', 'CORRECTIONS', 'border-pink-500 text-pink-700 dark:text-pink-300'],
            ] as const
          ).map(([id, label, activeCls]) => (
            <button
              key={id}
              type="button"
              onClick={() => handleNavClick(id)}
              className={`jdt-block-btn whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors ${
                activeView === id
                  ? activeCls
                  : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Workspace Layout: Sidebar + Content */}
      <div className="max-w-[1440px] w-full mx-auto flex-1 flex gap-6 px-4 sm:px-6 py-5">
        {/* Desktop Sidebar */}
        {!examInProgress && (
          <aside className="hidden lg:flex flex-col w-[308px] shrink-0 gap-4">
            {/* Three Separate Bank Switcher Buttons with Glowing Counters */}
            <div className="jdt-glass rounded-2xl p-4 space-y-2.5">
              <p className="jdt-block-title text-xs text-slate-600 dark:text-cyan-300 px-1">
                THREE-BANK VAULT
              </p>
              {bankButtons.map((bank) => {
                const Icon = bank.icon;
                const isActive = activeView === bank.id;
                return (
                  <button
                    key={bank.id}
                    type="button"
                    onClick={() => handleNavClick(bank.id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all ${
                      isActive ? bank.activeStyle : bank.idleStyle
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <div className="min-w-0">
                        <div className="jdt-block-title text-xs sm:text-[13px] truncate">{bank.label}</div>
                        <div className={`text-[11px] font-normal ${isActive ? 'text-white/90' : 'text-slate-600 dark:text-slate-300'}`}>
                          {bank.subtitle}
                        </div>
                      </div>
                    </div>
                    {typeof bank.count === 'number' && (
                      <span
                        className={`font-mono-tabular text-xs font-semibold px-2 py-0.5 rounded-lg ${
                          isActive
                            ? 'bg-white/25 text-white'
                            : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {bank.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Instant Excel Extract Quick Card */}
            <button
              type="button"
              onClick={onQuickExcelExport}
              className="jdt-block-btn jdt-glow-emerald w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 text-white text-sm hover:brightness-105 transition"
            >
              <FileSpreadsheet className="w-5 h-5 shrink-0" />
              <span>EXCEL EXTRACT ALL Q&amp;A</span>
            </button>

            {/* All Main Navigation Sections */}
            <nav aria-label="Primary sections" className="jdt-glass rounded-2xl p-3 space-y-1">
              <p className="jdt-block-title text-xs text-slate-600 dark:text-cyan-300 px-2 pb-1">
                NAVIGATION
              </p>
              {mainNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-bold transition-all ${
                      isActive
                        ? 'bg-gradient-to-r from-sky-500/15 via-violet-500/15 to-pink-500/15 dark:from-cyan-500/25 dark:via-violet-500/25 dark:to-pink-500/20 text-indigo-950 dark:text-white border border-violet-400/60 dark:border-cyan-400/60 jdt-glow-sky'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${item.accent}`} />
                      <span className="jdt-block-btn text-xs sm:text-[13px] truncate">{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && (
                      <span className="font-mono-tabular text-xs font-extrabold text-slate-700 dark:text-cyan-300 ml-2 shrink-0">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {onTriggerInstall && !isInstalled && (
              <div className="jdt-glass rounded-2xl p-4 border border-indigo-300/80 dark:border-indigo-500/45 space-y-2.5">
                <div className="jdt-block-title text-sm text-indigo-950 dark:text-indigo-200">
                  INSTALL JDT APP
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-snug">
                  Launch full-screen directly on your phone or desktop.
                </p>
                <button
                  type="button"
                  onClick={onTriggerInstall}
                  className="jdt-block-btn w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm flex items-center justify-center gap-1.5 jdt-glow-violet transition"
                >
                  <Download className="w-4 h-4" />
                  INSTALL NOW
                </button>
              </div>
            )}
          </aside>
        )}

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative w-80 max-w-[88vw] bg-white dark:bg-slate-950 h-full overflow-y-auto p-4 space-y-4 shadow-2xl border-r border-indigo-200 dark:border-cyan-500/30">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                <span className="jdt-block-title text-base text-slate-900 dark:text-white flex items-center gap-2.5">
                  <AppLogo size="xs" />
                  JEE PYQ MENU
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close drawer"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onToggleTheme();
                }}
                className="jdt-block-btn w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-indigo-300 dark:border-cyan-400/60 bg-indigo-50 dark:bg-slate-900 text-indigo-900 dark:text-cyan-300 text-sm min-h-[46px]"
              >
                {isDark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
                {isDark ? 'SWITCH TO LIGHT MODE' : 'SWITCH TO DARK MODE'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onQuickExcelExport();
                }}
                className="jdt-block-btn jdt-glow-emerald w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-white text-sm min-h-[46px]"
              >
                <FileSpreadsheet className="w-4 h-4" />
                EXCEL EXTRACT ALL
              </button>

              <div className="space-y-2">
                {bankButtons.map((bank) => {
                  const Icon = bank.icon;
                  return (
                    <button
                      key={bank.id}
                      type="button"
                      onClick={() => handleNavClick(bank.id)}
                      className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-left min-h-[44px] ${
                        activeView === bank.id ? bank.activeStyle : bank.idleStyle
                      }`}
                    >
                      <span className="jdt-block-btn flex items-center gap-2 text-xs sm:text-sm">
                        <Icon className="w-4 h-4" />
                        {bank.label}
                      </span>
                      {typeof bank.count === 'number' && (
                        <span className="font-mono-tabular text-xs font-semibold">{bank.count}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1 pt-2 border-t border-slate-200 dark:border-slate-800">
                {mainNavItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full flex items-center justify-between px-3 py-3 rounded-xl text-sm font-bold min-h-[46px] ${
                        activeView === item.id
                          ? 'bg-violet-100 dark:bg-cyan-950/60 text-violet-950 dark:text-white'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="jdt-block-btn flex items-center gap-2.5 text-sm">
                        <Icon className={`w-4 h-4 ${item.accent}`} />
                        <span>{item.label}</span>
                      </span>
                      {typeof item.badge === 'number' && (
                        <span className="font-mono-tabular text-xs font-extrabold">{item.badge}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuthModal();
                }}
                className="jdt-block-btn w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-100 min-h-[46px]"
              >
                <UserCheck className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                {user?.name || 'JDT SCHOLAR'}
              </button>
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 min-w-0">{children}</main>
      </div>

      {/* Institutional Footer */}
      {!examInProgress && (
        <footer className="border-t border-indigo-200/70 dark:border-cyan-500/20 bg-white/80 dark:bg-slate-950/80 backdrop-blur-xs mt-8">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-2.5 text-center sm:text-left">
              <AppLogo size="xs" />
              <span className="font-normal">
                <strong className="jdt-block-title text-slate-900 dark:text-white">JDT – JEE Digital Test</strong> · Examination &amp; Mastery Portal
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => setPolicyModal('guidelines')}
                className="font-medium text-slate-700 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-cyan-300 transition-colors"
              >
                Exam Guidelines
              </button>
              <button
                type="button"
                onClick={() => setPolicyModal('privacy')}
                className="font-medium text-slate-700 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-cyan-300 transition-colors"
              >
                Privacy &amp; Integrity
              </button>
              <span className="text-slate-500 dark:text-slate-400">© {new Date().getFullYear()} JDT Portal</span>
            </div>
          </div>
        </footer>
      )}

      {/* Official Policy Modal */}
      {policyModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="portal-policy-title"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-cyan-500/40">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-cyan-300">
                  <ShieldCheck className="w-5 h-5" />
                </span>
                <h2 id="portal-policy-title" className="jdt-block-title text-lg text-slate-900 dark:text-white">
                  {policyModal === 'guidelines'
                    ? 'AUTHORIZED IMPORT GUIDELINES'
                    : 'SOURCE ATTRIBUTION & INTEGRITY'}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close portal information dialog"
                onClick={() => setPolicyModal(null)}
                className="p-2 rounded-xl text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {policyModal === 'guidelines' ? (
              <ul className="space-y-3 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed">
                <li>
                  <strong className="text-slate-900 dark:text-white">NTA JEE Marking:</strong> Default +4 / -1 scoring with optional partial credit on multiple-correct questions.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">PDF &amp; Image Upload:</strong> Upload official PDF or image papers for full extraction and shift-wise organization.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">Answer Key Verification:</strong> Official answer keys remain strictly separate from AI-generated explanations.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">PDF &amp; Excel Exports:</strong> Export questions, answer keys, and detailed solutions anytime.
                </li>
              </ul>
            ) : (
              <ul className="space-y-3 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed">
                <li>
                  <strong className="text-slate-900 dark:text-white">Server-Side Key Isolation:</strong> Official answer keys remain securely stored on the server per owner account.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">Private Student Vault:</strong> Papers, Question Bank archives, attempts, and drills are scoped to your session.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">Backup &amp; Recovery:</strong> Trigger manual backups or restore snapshots anytime inside My Progress.
                </li>
              </ul>
            )}

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setPolicyModal(null)}
                className="jdt-block-btn px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-sm"
              >
                CLOSE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
