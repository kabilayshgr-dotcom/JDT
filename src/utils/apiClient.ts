import type {
  AnswerKeyRecord,
  BankCounts,
  BankQuestion,
  CheckAnswerResult,
  ConceptTrackerItem,
  ExamAttempt,
  ExamConfig,
  ExtractionJob,
  ExtractionMode,
  KeySearchResponse,
  PageAuditReport,
  PaletteQuestionPublic,
  PaletteTestDetail,
  PaletteTestSummary,
  PracticeQuestion,
  SearchScope,
  StudentResponseItem,
} from '../shared/jdtTypes';
import type {
  CompletenessStats,
  MasterPyqRecord,
  PyqSourceType,
  ShiftPaperSummary,
} from '../shared/pyqLibraryTypes';

// Strictly held in memory (never in localStorage or sessionStorage)
let authToken = '';
let pendingGuestSession: Promise<{ token: string; user: AuthUser }> | null = null;

export interface AuthUser {
  name: string;
  email: string;
  isGuest: boolean;
}

export function getAuthToken(): string {
  return authToken;
}

export function setAuthToken(token: string): void {
  authToken = token;
}

async function fetchWithRetry(url: string, init: RequestInit = {}, retries = 1): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fetch(url, init);
    } catch (err) {
      lastErr = err;
      const isNetworkFailure = err instanceof TypeError;
      if (!isNetworkFailure || attempt === retries) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 450 * (attempt + 1)));
    }
  }
  const msg = lastErr instanceof Error && lastErr.message ? lastErr.message : 'Failed to fetch';
  throw new Error(
    msg.toLowerCase().includes('failed to fetch')
      ? 'Unable to connect to the server. Please wait a second and try again.'
      : msg
  );
}

async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  if (!authToken) {
    await ensureSession();
  }
  const buildHeaders = (token: string) => {
    const headers = new Headers(init.headers);
    if (!headers.has('Content-Type') && init.body) {
      headers.set('Content-Type', 'application/json');
    }
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  };

  const res = await fetchWithRetry(url, { ...init, headers: buildHeaders(authToken) });
  if (res.status === 401 && url !== '/api/auth/login' && url !== '/api/auth/register') {
    await ensureGuestSession();
    const retryRes = await fetchWithRetry(url, { ...init, headers: buildHeaders(authToken) });
    const retryData = await retryRes.json().catch(() => ({}));
    if (!retryRes.ok) throw new Error(retryData.error || 'Request failed');
    return retryData as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function ensureGuestSession(): Promise<{ token: string; user: AuthUser }> {
  if (pendingGuestSession) {
    return pendingGuestSession;
  }
  pendingGuestSession = (async () => {
    try {
      const res = await fetchWithRetry('/api/auth/guest', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to initialize session');
      authToken = data.token;
      return data as { token: string; user: AuthUser };
    } finally {
      pendingGuestSession = null;
    }
  })();
  return pendingGuestSession;
}

export async function ensureSession(): Promise<AuthUser> {
  if (!authToken) {
    const data = await ensureGuestSession();
    return data.user;
  }
  const me = await apiFetch<{ user: AuthUser }>('/api/auth/me');
  return me.user;
}

export async function loginStudent(email: string, password: string): Promise<AuthUser> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Sign in failed');
  authToken = data.token;
  return data.user;
}

export async function registerStudent(name: string, email: string, password: string): Promise<AuthUser> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Registration failed');
  authToken = data.token;
  return data.user;
}

export interface DashboardResponse {
  counts: BankCounts;
  palette: PaletteTestSummary[];
  attempts: ExamAttempt[];
  concepts: ConceptTrackerItem[];
  practiceSummary: {
    total: number;
    pending: number;
    solvedCorrect: number;
    solvedIncorrect: number;
  };
  profileStats: {
    totalAttemptedTests: number;
    avgAccuracy: number;
    bestScorePct: number;
  };
}

export const jdtApi = {
  getDashboard: () => apiFetch<DashboardResponse>('/api/jdt/dashboard'),
  getPalette: () => apiFetch<{ tests: PaletteTestSummary[]; counts: BankCounts }>('/api/jdt/palette'),
  getExamPaper: (testId: string) =>
    apiFetch<{ test: PaletteTestDetail }>(`/api/jdt/palette/${encodeURIComponent(testId)}/exam`),
  deletePaletteTest: (testId: string) =>
    apiFetch<{ deleted: boolean; counts: BankCounts }>(
      `/api/jdt/palette/${encodeURIComponent(testId)}`,
      { method: 'DELETE' }
    ),

  getExtractionJobs: () => apiFetch<{ jobs: ExtractionJob[] }>('/api/jdt/extraction/jobs'),
  getExtractionReadyKeys: (jobId: string) =>
    apiFetch<{ readyCount: number; inFlightCount: number; totalQuestions: number }>(
      `/api/jdt/extraction/jobs/${encodeURIComponent(jobId)}/ready-keys`
    ),
  startExtraction: (payload: {
    title: string;
    sourceFileName: string;
    totalPages: number;
    config: ExamConfig;
  }) =>
    apiFetch<{ job: ExtractionJob }>('/api/jdt/extraction/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  processExtractionPage: (payload: {
    jobId: string;
    pageNumber: number;
    imageBase64: string;
    mimeType: string;
    pdfText: string;
    previousIncompleteQuestion?: string;
    mode?: ExtractionMode;
  }) =>
    apiFetch<{
      questions: PaletteQuestionPublic[];
      audit: PageAuditReport;
      job: ExtractionJob;
      cached?: boolean;
      elapsedMs?: number;
      preCachedKeysCount?: number;
    }>('/api/jdt/extraction/page', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  finalizeExtraction: (payload: {
    jobId: string;
    questions: PaletteQuestionPublic[];
    pageImages: Record<string, string>;
    mode?: ExtractionMode;
  }) =>
    apiFetch<{
      test: PaletteTestSummary;
      counts: BankCounts;
      elapsedMs?: number;
      cacheHits?: number;
    }>('/api/jdt/extraction/finalize', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  finalizeExtractionStream: async (
    payload: {
      jobId: string;
      questions: PaletteQuestionPublic[];
      pageImages: Record<string, string>;
      mode?: ExtractionMode;
    },
    onProgress?: (p: {
      solvedCount: number;
      totalCount: number;
      cacheHits: number;
      elapsedMs: number;
    }) => void
  ): Promise<{
    test: PaletteTestSummary;
    counts: BankCounts;
    elapsedMs?: number;
    cacheHits?: number;
  }> => {
    if (!authToken) {
      await ensureSession();
    }
    const res = await fetch('/api/jdt/extraction/finalize-stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok || !res.body) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `Finalization failed (${res.status})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let donePayload: {
      test: PaletteTestSummary;
      counts: BankCounts;
      elapsedMs?: number;
      cacheHits?: number;
    } | null = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() || '';
      for (const block of blocks) {
        const lines = block.split('\n');
        let evName = 'message';
        let dataLine = '';
        for (const l of lines) {
          if (l.startsWith('event:')) evName = l.slice(6).trim();
          else if (l.startsWith('data:')) dataLine += l.slice(5).trim();
        }
        if (!dataLine) continue;
        const parsed = JSON.parse(dataLine);
        if (evName === 'progress') {
          onProgress?.(parsed);
        } else if (evName === 'done') {
          donePayload = parsed;
        } else if (evName === 'error') {
          throw new Error(parsed.error || 'Answer key generation failed.');
        }
      }
    }

    if (!donePayload) {
      throw new Error('Answer key generation stream ended unexpectedly.');
    }
    return donePayload;
  },
  getStudySheet: (testId: string) =>
    apiFetch<{
      test: PaletteTestSummary;
      items: Array<{ question: PaletteQuestionPublic; answerKey: AnswerKeyRecord | null }>;
    }>(`/api/jdt/tests/${encodeURIComponent(testId)}/study-sheet`),
  deepVerifyAnswerKey: (testId: string, questionId: string) =>
    apiFetch<{ answerKey: AnswerKeyRecord }>(
      `/api/jdt/answer-keys/${encodeURIComponent(testId)}/${encodeURIComponent(questionId)}/deep-verify`,
      { method: 'POST' }
    ),

  checkQuestionAnswer: (testId: string, questionId: string, answer: string) =>
    apiFetch<CheckAnswerResult>(
      `/api/jdt/exams/${encodeURIComponent(testId)}/questions/${encodeURIComponent(questionId)}/check`,
      {
        method: 'POST',
        body: JSON.stringify({ answer }),
      }
    ),

  submitExam: (testId: string, responses: StudentResponseItem[]) =>
    apiFetch<{
      attempt: ExamAttempt;
      generatedPracticeCount: number;
      practiceQueued?: boolean;
      practiceGenerationWarning?: string;
      counts: BankCounts;
    }>(`/api/jdt/exams/${encodeURIComponent(testId)}/submit`, {
      method: 'POST',
      body: JSON.stringify({ responses }),
    }),

  getAttempts: () => apiFetch<{ attempts: ExamAttempt[] }>('/api/jdt/attempts'),
  getQuestionBank: (params?: {
    subject?: string;
    difficulty?: string;
    chapter?: string;
    year?: string;
    source?: 'ALL' | 'UPLOADED' | 'PYQ';
    q?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.subject && params.subject !== 'ALL') qs.set('subject', params.subject);
    if (params?.difficulty && params.difficulty !== 'ALL') qs.set('difficulty', params.difficulty);
    if (params?.chapter) qs.set('chapter', params.chapter);
    if (params?.year && params.year !== 'ALL') qs.set('year', params.year);
    if (params?.source && params.source !== 'ALL') qs.set('source', params.source);
    if (params?.q) qs.set('q', params.q);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
    return apiFetch<{
      questions: BankQuestion[];
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
      uploadedCount: number;
      pyqCount: number;
      counts: BankCounts;
    }>(`/api/jdt/question-bank?${qs.toString()}`);
  },
  createExamFromBank: (payload: { title: string; bankIds: string[]; durationMinutes: number }) =>
    apiFetch<{ test: PaletteTestSummary; counts: BankCounts }>('/api/jdt/question-bank/create-exam', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getPracticeBank: (params?: {
    zone?: string;
    subject?: string;
    tier?: string;
    year?: string;
    q?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.zone && params.zone !== 'ALL') qs.set('zone', params.zone);
    if (params?.subject && params.subject !== 'ALL') qs.set('subject', params.subject);
    if (params?.tier && params.tier !== 'ALL') qs.set('tier', params.tier);
    if (params?.year && params.year !== 'ALL') qs.set('year', params.year);
    if (params?.q) qs.set('q', params.q);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
    return apiFetch<{
      questions: PracticeQuestion[];
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
      concepts: ConceptTrackerItem[];
      counts: BankCounts;
    }>(`/api/jdt/practice-bank?${qs.toString()}`);
  },
  generatePractice: (payload: { attemptId: string; questionId: string; zone: 'RED_ALERT' | 'GREEN_ZONE' }) =>
    apiFetch<{ generated: PracticeQuestion[]; counts: BankCounts }>('/api/jdt/practice-bank/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  attemptPractice: (practiceId: string, answer: string) =>
    apiFetch<{
      isCorrect: boolean;
      item: PracticeQuestion;
      concept: ConceptTrackerItem;
      transferredToRedAlert: boolean;
      counts: BankCounts;
    }>(`/api/jdt/practice-bank/${encodeURIComponent(practiceId)}/attempt`, {
      method: 'POST',
      body: JSON.stringify({ answer }),
    }),

  getSmartRevision: (params: { mode: string; chapter?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    qs.set('mode', params.mode);
    if (params.chapter) qs.set('chapter', params.chapter);
    if (params.limit) qs.set('limit', String(params.limit));
    return apiFetch<Record<string, unknown>>(`/api/jdt/smart-revision?${qs.toString()}`);
  },

  createBackup: () =>
    apiFetch<{ ok: boolean; backupCreatedAt: string; sizeBytes: number }>('/api/jdt/backup', {
      method: 'POST',
    }),
  restoreBackup: () => apiFetch<{ ok: boolean }>('/api/jdt/restore', { method: 'POST' }),

  searchKeys: (params?: {
    q?: string;
    subject?: string;
    difficulty?: string;
    testId?: string;
    type?: string;
    status?: string;
    year?: string;
    scope?: SearchScope;
    page?: number;
    pageSize?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.subject && params.subject !== 'ALL') qs.set('subject', params.subject);
    if (params?.difficulty && params.difficulty !== 'ALL') qs.set('difficulty', params.difficulty);
    if (params?.testId && params.testId !== 'ALL') qs.set('testId', params.testId);
    if (params?.type && params.type !== 'ALL') qs.set('type', params.type);
    if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params?.year && params.year !== 'ALL') qs.set('year', params.year);
    if (params?.scope) qs.set('scope', params.scope);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
    return apiFetch<KeySearchResponse>(`/api/jdt/search-keys?${qs.toString()}`);
  },

  downloadExcelExport: async (params?: {
    q?: string;
    subject?: string;
    difficulty?: string;
    testId?: string;
    type?: string;
    status?: string;
    year?: string;
    scope?: SearchScope;
    format?: 'xlsx' | 'csv';
  }): Promise<void> => {
    if (!authToken) {
      await ensureSession();
    }
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.subject && params.subject !== 'ALL') qs.set('subject', params.subject);
    if (params?.difficulty && params.difficulty !== 'ALL') qs.set('difficulty', params.difficulty);
    if (params?.testId && params.testId !== 'ALL') qs.set('testId', params.testId);
    if (params?.type && params.type !== 'ALL') qs.set('type', params.type);
    if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params?.year && params.year !== 'ALL') qs.set('year', params.year);
    if (params?.scope) qs.set('scope', params.scope);
    qs.set('format', params?.format || 'xlsx');

    const res = await fetch(`/api/jdt/export/excel?${qs.toString()}`, {
      headers: {
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `Export failed (${res.status})`);
    }
    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/i);
    const stamp = new Date().toISOString().split('T')[0];
    const fallbackName =
      params?.format === 'csv'
        ? `JDT-Questions-Answers-${stamp}.csv`
        : `JDT-Questions-Answers-${stamp}.xlsx`;
    const fileName = match?.[1] || fallbackName;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};

export const pyqLibraryApi = {
  getLibrary: (params?: {
    exam?: string;
    year?: string;
    subject?: string;
    chapter?: string;
    shift?: string;
    paper?: string;
    difficulty?: string;
    questionType?: string;
    q?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params || {})) {
      if (v !== undefined && v !== '' && v !== 'ALL') {
        qs.set(k, String(v));
      }
    }
    return apiFetch<{
      questions: MasterPyqRecord[];
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
      completeness: CompletenessStats;
    }>(`/api/pyq/library?${qs.toString()}`);
  },
  getShiftPapers: () => apiFetch<{ papers: ShiftPaperSummary[] }>('/api/pyq/shift-papers'),
  importRecords: (records: Array<Record<string, unknown>>, source: PyqSourceType) =>
    apiFetch<{
      imported: number;
      duplicates: number;
      failed: number;
      completeness: CompletenessStats;
    }>('/api/pyq/import', {
      method: 'POST',
      body: JSON.stringify({ records, source }),
    }),
  generateAiSolution: (id: string) =>
    apiFetch<{ record: MasterPyqRecord }>(`/api/pyq/${encodeURIComponent(id)}/generate-ai-solution`, {
      method: 'POST',
    }),
  verifyOfficialAnswer: (id: string, payload: { officialAnswer?: string; status?: 'VERIFIED' | 'NEEDS_VERIFICATION' }) =>
    apiFetch<{ record: MasterPyqRecord }>(`/api/pyq/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteRecord: (id: string) =>
    apiFetch<{ deleted: boolean }>(`/api/pyq/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
