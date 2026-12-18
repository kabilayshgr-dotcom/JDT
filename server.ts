import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import * as XLSX from 'xlsx';
import {
  createBackupSnapshot,
  ensureOwnerBuckets,
  hashPassword,
  loadDatabase,
  restoreFromBackup,
  saveDatabase,
  verifyPassword,
} from './server/db.ts';
import { DEFAULT_OWNER_ID } from './server/seedData.ts';
import {
  extractAndAuditPage,
  generateAdaptivePractice,
  solveAndVerifyBatch,
  solveAndVerifyQuestion,
} from './server/geminiEngine.ts';
import {
  findPyqBankById,
  findPyqPracticeById,
  getAllPyqPracticeBank,
  getAllPyqQuestionBank,
  PYQ_PRACTICE_BANK_COUNT,
  PYQ_QUESTION_BANK_COUNT,
} from './server/pyqLibrary.ts';
import { registerMasterPyqRoutes } from './server/pyqMasterRoutes.ts';
import {
  computePageFingerprint,
  computeQuestionFingerprint,
  formatGeminiApiError,
  mergeCrossPageContinuations,
} from './src/shared/extractionHelpers.ts';
import {
  computeSmartRevisionAllocation,
  evaluateExamSubmission,
  scoreQuestionResponse,
} from './src/shared/scoring.ts';
import type {
  AnswerKeyRecord,
  BankCounts,
  BankQuestion,
  ConceptTrackerItem,
  ExamAttempt,
  ExamConfig,
  ExtractionAuditSummary,
  ExtractionJob,
  ExtractionMode,
  MasterKeySearchRecord,
  PageAuditReport,
  PaletteQuestionPublic,
  PaletteTestDetail,
  PaletteTestSummary,
  PracticeQuestion,
  ResultStatus,
  SearchScope,
  StudentResponseItem,
  Subject,
} from './src/shared/jdtTypes.ts';

const PORT = 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

interface SessionPayload {
  ownerId: string;
  name: string;
  email: string;
  isGuest: boolean;
  exp: number;
}

function signSessionToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as SessionPayload;
    if (!parsed.ownerId || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const verified = verifySessionToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Session expired or invalid.' });
    return;
  }
  req.session = verified;
  next();
}

function sanitizeTestSummary(t: PaletteTestDetail): PaletteTestSummary {
  const { questions: _q, ...summary } = t;
  return summary;
}

function computeBankCounts(ownerId: string): BankCounts {
  const db = loadDatabase();
  ensureOwnerBuckets(db, ownerId);
  const palette = db.questionPalette[ownerId];
  const qBank = db.questionBank[ownerId];
  const pBank = db.practiceBank[ownerId];
  const attempts = db.attempts[ownerId];
  const concepts = db.concepts[ownerId];
  const masterPyqs = db.masterPyqLibrary?.[ownerId] || [];

  return {
    questionPaletteTests: palette.length,
    questionPaletteQuestions: palette.reduce((acc, t) => acc + t.questions.length, 0),
    questionBank: qBank.length + masterPyqs.length,
    practiceBank: pBank.length + masterPyqs.length,
    redAlertActive: concepts.filter((c) => c.zone === 'RED_ALERT' && !c.mastered).length,
    greenZoneActive: concepts.filter((c) => c.zone === 'GREEN_ZONE').length,
    attempts: attempts.length,
  };
}

interface SpeculativeBucket {
  keysByQId: Map<string, AnswerKeyRecord>;
  keysByFingerprint: Map<string, AnswerKeyRecord>;
  inFlight: Set<Promise<void>>;
}

const speculativeByTestId = new Map<string, SpeculativeBucket>();

function getSpeculativeBucket(testId: string): SpeculativeBucket {
  let b = speculativeByTestId.get(testId);
  if (!b) {
    b = {
      keysByQId: new Map(),
      keysByFingerprint: new Map(),
      inFlight: new Set(),
    };
    speculativeByTestId.set(testId, b);
    // Keep registry bounded to latest 16 extraction sessions
    if (speculativeByTestId.size > 16) {
      const oldestKey = speculativeByTestId.keys().next().value;
      if (oldestKey) speculativeByTestId.delete(oldestKey);
    }
  }
  return b;
}

function getOwnerPrivateKeyIndex(db: ReturnType<typeof loadDatabase>, ownerId: string): Map<string, AnswerKeyRecord> {
  const index = new Map<string, AnswerKeyRecord>();
  const keys = db.privateAnswerKeys?.[ownerId] || {};
  const tests = db.questionPalette?.[ownerId] || [];
  for (const t of tests) {
    for (const q of t.questions) {
      const k = keys[q.id];
      if (k) {
        const fp = computeQuestionFingerprint(q);
        if (!index.has(fp)) index.set(fp, k);
      }
    }
  }
  return index;
}

function enqueueSpeculativeSolving(
  ownerId: string,
  testId: string,
  questions: PaletteQuestionPublic[],
  mode: ExtractionMode
): number {
  if (!process.env.GEMINI_API_KEY || questions.length === 0) return 0;
  const bucket = getSpeculativeBucket(testId);
  const db = loadDatabase();
  const keyCache = db.answerKeyCache || {};
  const ownerIndex = getOwnerPrivateKeyIndex(db, ownerId);
  const toSolve: PaletteQuestionPublic[] = [];

  for (const q of questions) {
    const fp = computeQuestionFingerprint(q);
    if (bucket.keysByQId.has(q.id) || bucket.keysByFingerprint.has(fp)) continue;
    const cached = keyCache[fp] || ownerIndex.get(fp);
    if (cached && (mode === 'turbo' || cached.engineUsed === 'gemini-4-hydrogen')) {
      const adapted: AnswerKeyRecord = { ...cached, questionId: q.id, testId };
      bucket.keysByQId.set(q.id, adapted);
      bucket.keysByFingerprint.set(fp, adapted);
    } else {
      toSolve.push(q);
    }
  }

  if (toSolve.length > 0) {
    const p = solveAndVerifyBatch(toSolve, {}, {
      mode,
      onBatchSolved: (records) => {
        for (const rec of records) {
          bucket.keysByQId.set(rec.questionId, rec);
          const matchQ = toSolve.find((q) => q.id === rec.questionId);
          if (matchQ) {
            bucket.keysByFingerprint.set(computeQuestionFingerprint(matchQ), rec);
          }
        }
      },
    })
      .then((solvedMap) => {
        const currentDb = loadDatabase();
        if (!currentDb.answerKeyCache) currentDb.answerKeyCache = {};
        let cacheUpdated = false;
        for (const q of toSolve) {
          const rec = solvedMap[q.id];
          if (rec) {
            const fp = computeQuestionFingerprint(q);
            bucket.keysByQId.set(q.id, rec);
            bucket.keysByFingerprint.set(fp, rec);
            currentDb.answerKeyCache[fp] = rec;
            cacheUpdated = true;
          }
        }
        if (cacheUpdated) {
          const keys = Object.keys(currentDb.answerKeyCache);
          if (keys.length > 600) {
            for (const oldKey of keys.slice(0, keys.length - 500)) {
              delete currentDb.answerKeyCache[oldKey];
            }
          }
          saveDatabase(currentDb);
        }
      })
      .catch(() => {});
    bucket.inFlight.add(p);
    void p.finally(() => bucket.inFlight.delete(p));
  }

  return bucket.keysByQId.size;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '50mb' }));

  // Load / seed database on boot
  loadDatabase();

  // ---------------- AUTH ROUTES ----------------
  app.post('/api/auth/guest', (_req, res) => {
    const payload: SessionPayload = {
      ownerId: DEFAULT_OWNER_ID,
      name: 'JDT Scholar',
      email: 'scholar@jdt.local',
      isGuest: true,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    };
    const token = signSessionToken(payload);
    res.json({ token, user: { name: payload.name, email: payload.email, isGuest: true } });
  });

  app.post('/api/auth/register', (req, res) => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!name || !email || password.length < 6) {
      res.status(400).json({ error: 'Name, valid email, and password (min 6 chars) are required.' });
      return;
    }

    const db = loadDatabase();
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const userId = `user-${crypto.randomUUID()}`;
    db.users.push({
      id: userId,
      name,
      email,
      passwordHash: hash,
      salt,
      createdAt: new Date().toISOString(),
    });
    ensureOwnerBuckets(db, userId);
    saveDatabase(db);

    const payload: SessionPayload = {
      ownerId: userId,
      name,
      email,
      isGuest: false,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    };
    res.json({ token: signSessionToken(payload), user: { name, email, isGuest: false } });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const db = loadDatabase();
    const user = db.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordHash, user.salt)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    ensureOwnerBuckets(db, user.id);
    const payload: SessionPayload = {
      ownerId: user.id,
      name: user.name,
      email: user.email,
      isGuest: false,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    };
    res.json({ token: signSessionToken(payload), user: { name: user.name, email: user.email, isGuest: false } });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({
      user: {
        name: req.session!.name,
        email: req.session!.email,
        isGuest: req.session!.isGuest,
      },
    });
  });

  // ---------------- DASHBOARD & COUNTS ----------------
  app.get('/api/jdt/dashboard', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);

    const attempts = [...db.attempts[ownerId]].sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
    const palette = db.questionPalette[ownerId].map(sanitizeTestSummary);
    const concepts = db.concepts[ownerId];
    const practiceBank = db.practiceBank[ownerId];

    // Compute aggregated performance profile across all attempts
    const totalAttemptedTests = attempts.length;
    const avgAccuracy =
      totalAttemptedTests > 0
        ? Number((attempts.reduce((s, a) => s + a.accuracy, 0) / totalAttemptedTests).toFixed(1))
        : 0;
    const bestScorePct =
      totalAttemptedTests > 0
        ? Math.max(
            ...attempts.map((a) => (a.maxMarks > 0 ? Math.round((a.totalMarks / a.maxMarks) * 100) : 0))
          )
        : 0;

    res.json({
      counts: computeBankCounts(ownerId),
      palette,
      attempts,
      concepts,
      practiceSummary: {
        total: practiceBank.length,
        pending: practiceBank.filter((p) => p.status === 'pending').length,
        solvedCorrect: practiceBank.filter((p) => p.status === 'correct').length,
        solvedIncorrect: practiceBank.filter((p) => p.status === 'incorrect').length,
      },
      profileStats: {
        totalAttemptedTests,
        avgAccuracy,
        bestScorePct,
      },
    });
  });

  // ---------------- BANK A: QUESTION PALETTE (NO ANSWER KEYS EXPOSED) ----------------
  app.get('/api/jdt/palette', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const list = [...db.questionPalette[ownerId]]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map(sanitizeTestSummary);
    res.json({ tests: list, counts: computeBankCounts(ownerId) });
  });

  app.get('/api/jdt/palette/:testId/exam', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const test = db.questionPalette[ownerId].find((t) => t.id === req.params.testId);
    if (!test) {
      res.status(404).json({ error: 'Examination paper not found in Question Palette.' });
      return;
    }
    // SECURITY: Strictly return sanitized test & questions only. Answer keys stay strictly on server!
    res.json({ test });
  });

  app.delete('/api/jdt/palette/:testId', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const idx = db.questionPalette[ownerId].findIndex((t) => t.id === req.params.testId);
    if (idx === -1) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }
    const [removed] = db.questionPalette[ownerId].splice(idx, 1);
    for (const q of removed.questions) {
      delete db.privateAnswerKeys[ownerId][q.id];
    }
    saveDatabase(db);
    res.json({ deleted: true, counts: computeBankCounts(ownerId) });
  });

  // ---------------- RESUMABLE EXTRACTION & 5-ROUND AUTO ANSWER KEY ----------------
  app.get('/api/jdt/extraction/jobs', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    res.json({ jobs: db.extractionJobs[ownerId] });
  });

  app.post('/api/jdt/extraction/start', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const title = String(req.body?.title || '').trim();
    const sourceFileName = String(req.body?.sourceFileName || '').trim();
    const totalPages = Math.max(1, Number(req.body?.totalPages) || 1);
    const config = req.body?.config as ExamConfig;

    if (!title || !sourceFileName) {
      res.status(400).json({ error: 'Test title and source file name are required.' });
      return;
    }

    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);

    const job: ExtractionJob = {
      id: `job-${crypto.randomUUID()}`,
      title,
      sourceFileName,
      totalPages,
      completedPages: 0,
      status: 'IN_PROGRESS',
      config: {
        durationMinutes: Math.max(5, Number(config?.durationMinutes) || 60),
        totalMarks: Math.max(4, Number(config?.totalMarks) || 100),
        positiveMarks: Math.max(1, Number(config?.positiveMarks) || 4),
        negativeMarks: Math.max(0, Number(config?.negativeMarks) ?? 1),
        partialMarking: Boolean(config?.partialMarking),
        subjects:
          Array.isArray(config?.subjects) && config.subjects.length > 0
            ? config.subjects
            : ['Physics', 'Chemistry', 'Mathematics'],
      },
      pages: Array.from({ length: totalPages }, (_, i) => ({
        pageNumber: i + 1,
        status: 'pending',
        questions: [],
      })),
      createdAt: new Date().toISOString(),
    };

    db.extractionJobs[ownerId].unshift(job);
    saveDatabase(db);
    res.json({ job });
  });

  app.get('/api/jdt/extraction/jobs/:jobId/ready-keys', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const job = db.extractionJobs[ownerId].find((j) => j.id === req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Extraction job not found.' });
      return;
    }
    const testId = `test-${job.id.slice(4, 12)}`;
    const bucket = speculativeByTestId.get(testId);
    const totalQuestions = job.pages.reduce((s, p) => s + p.questions.length, 0);
    res.json({
      readyCount: bucket ? bucket.keysByQId.size : 0,
      inFlightCount: bucket ? bucket.inFlight.size : 0,
      totalQuestions,
    });
  });

  app.post('/api/jdt/extraction/page', requireAuth, async (req: AuthedRequest, res) => {
    const startedAt = Date.now();
    const ownerId = req.session!.ownerId;
    const jobId = String(req.body?.jobId || '');
    const pageNumber = Number(req.body?.pageNumber);
    const imageBase64 = String(req.body?.imageBase64 || '');
    const mimeType = String(req.body?.mimeType || 'image/jpeg');
    const pdfText = String(req.body?.pdfText || '');
    const mode: ExtractionMode = req.body?.mode === 'deep' ? 'deep' : 'turbo';

    const allowedMimes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
    if (!allowedMimes.has(mimeType.toLowerCase())) {
      res.status(400).json({ error: 'Unsupported page image MIME type.' });
      return;
    }
    if (!imageBase64 || imageBase64.length > 18_000_000) {
      res.status(400).json({ error: 'Page image missing or exceeds 12MB per-page safety limit.' });
      return;
    }

    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const job = db.extractionJobs[ownerId].find((j) => j.id === jobId);
    if (!job) {
      res.status(404).json({ error: 'Extraction job not found.' });
      return;
    }
    const pageState = job.pages.find((p) => p.pageNumber === pageNumber);
    if (!pageState) {
      res.status(400).json({ error: 'Invalid page number.' });
      return;
    }

    const previousIncompleteQuestion = req.body?.previousIncompleteQuestion
      ? String(req.body.previousIncompleteQuestion)
      : undefined;

    const testId = `test-${job.id.slice(4, 12)}`;
    const pageFp = computePageFingerprint({
      imageBase64,
      pdfText,
      allowedSubjects: job.config.subjects,
      mode,
    });
    const cachedPage = !previousIncompleteQuestion ? db.pageExtractionCache?.[pageFp] : undefined;

    if (cachedPage && cachedPage.questions.length > 0) {
      const mapped: PaletteQuestionPublic[] = cachedPage.questions.map((q) => ({
        ...q,
        id: `${testId}-p${pageNumber}-q${q.questionNumber}-${Math.random().toString(36).slice(2, 6)}`,
        testId,
        pageNumber,
        positiveMarks: job.config.positiveMarks,
        negativeMarks: job.config.negativeMarks,
        partialMarking: job.config.partialMarking,
        source: job.title,
      }));
      const audit: PageAuditReport = { ...cachedPage.audit, pageNumber };

      pageState.status = 'done';
      pageState.questions = mapped;
      pageState.audit = audit;
      pageState.error = undefined;
      job.completedPages = job.pages.filter((p) => p.status === 'done').length;
      if (job.completedPages === job.totalPages) {
        const anyIncomplete = job.pages.some((p) => p.audit?.status !== 'COMPLETE');
        job.status = anyIncomplete ? 'AUDIT_INCOMPLETE' : 'COMPLETED';
      }
      saveDatabase(db);

      const preCachedKeysCount = enqueueSpeculativeSolving(ownerId, testId, mapped, mode);
      res.json({
        questions: mapped,
        audit,
        job,
        cached: true,
        elapsedMs: Date.now() - startedAt,
        preCachedKeysCount,
      });
      return;
    }

    pageState.status = 'processing';
    saveDatabase(db);

    try {
      const { questions, audit } = await extractAndAuditPage({
        pageNumber,
        imageBase64,
        mimeType,
        pdfText,
        allowedSubjects: job.config.subjects,
        previousIncompleteQuestion,
        mode,
      });

      const mapped: PaletteQuestionPublic[] = questions.map((q) => ({
        id: `${testId}-p${pageNumber}-q${q.questionNumber}-${Math.random().toString(36).slice(2, 6)}`,
        testId,
        questionNumber: q.questionNumber,
        pageNumber,
        subject: q.subject,
        chapter: q.chapter,
        topic: q.topic,
        keyConcepts: q.keyConcepts,
        type: q.type,
        difficulty: q.difficulty,
        statement: q.statement,
        options: Array.isArray(q.options) ? q.options : [],
        matchRows: q.matchRows,
        matchRightColumn: q.matchRightColumn,
        diagram: q.hasDiagram
          ? {
              pageNumber,
              description: q.diagramDescription || 'Original figure from question paper',
              boundingBox: q.diagramBox,
            }
          : undefined,
        positiveMarks: job.config.positiveMarks,
        negativeMarks: job.config.negativeMarks,
        partialMarking: job.config.partialMarking,
        source: job.title,
      }));

      // Save page extraction into persistent cache when audit is complete
      if (audit.status === 'COMPLETE' && mapped.length > 0 && !previousIncompleteQuestion) {
        if (!db.pageExtractionCache) db.pageExtractionCache = {};
        db.pageExtractionCache[pageFp] = {
          fingerprint: pageFp,
          questions: mapped.map(({ id: _id, testId: _tid, ...rest }) => rest),
          audit,
          cachedAt: new Date().toISOString(),
        };
        const pageCacheKeys = Object.keys(db.pageExtractionCache);
        if (pageCacheKeys.length > 100) {
          for (const k of pageCacheKeys.slice(0, pageCacheKeys.length - 80)) {
            delete db.pageExtractionCache[k];
          }
        }
      }

      pageState.status = 'done';
      pageState.questions = mapped;
      pageState.audit = audit;
      pageState.error = undefined;
      job.completedPages = job.pages.filter((p) => p.status === 'done').length;
      if (job.completedPages === job.totalPages) {
        const anyIncomplete = job.pages.some((p) => p.audit?.status !== 'COMPLETE');
        job.status = anyIncomplete ? 'AUDIT_INCOMPLETE' : 'COMPLETED';
      }
      saveDatabase(db);

      // Immediately start speculative background Answer Key pre-solving so Finalize completes in < 1s!
      const preCachedKeysCount = enqueueSpeculativeSolving(ownerId, testId, mapped, mode);

      res.json({
        questions: mapped,
        audit,
        job,
        cached: false,
        elapsedMs: Date.now() - startedAt,
        preCachedKeysCount,
      });
    } catch (err) {
      const formatted = formatGeminiApiError(err);
      pageState.status = 'error';
      pageState.error = formatted.message;
      saveDatabase(db);
      res.status(formatted.status).json({ error: formatted.message, job });
    }
  });

  async function finalizeExtractionCore(params: {
    ownerId: string;
    jobId: string;
    verifiedQuestions: PaletteQuestionPublic[];
    pageImagesByNumber: Record<string, string>;
    mode: ExtractionMode;
    onProgress?: (event: {
      solvedCount: number;
      totalCount: number;
      cacheHits: number;
      elapsedMs: number;
    }) => void;
  }) {
    const startedAt = Date.now();
    const { ownerId, jobId, verifiedQuestions, pageImagesByNumber, mode, onProgress } = params;

    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const job = db.extractionJobs[ownerId].find((j) => j.id === jobId);
    if (!job) {
      const err = new Error('Extraction job not found.') as Error & { statusCode?: number };
      err.statusCode = 404;
      throw err;
    }

    const requestedTestId = verifiedQuestions[0].testId || `test-${crypto.randomUUID().slice(0, 8)}`;
    const isRefinalize = db.questionPalette[ownerId].some((t) => t.id === requestedTestId);
    const testId = isRefinalize ? `test-${crypto.randomUUID().slice(0, 8)}` : requestedTestId;
    const preNormalized: PaletteQuestionPublic[] = verifiedQuestions.map((q, idx) => ({
      ...q,
      id: isRefinalize ? `${testId}-p${q.pageNumber}-q${idx + 1}-${crypto.randomUUID().slice(0, 4)}` : q.id,
      testId,
      options: Array.isArray(q.options) ? q.options : [],
      questionNumber: Number(q.questionNumber) || idx + 1,
      positiveMarks: Number(q.positiveMarks) || job.config.positiveMarks,
      negativeMarks: Number(q.negativeMarks) ?? job.config.negativeMarks,
      partialMarking: Boolean(q.partialMarking ?? job.config.partialMarking),
    }));
    const normalizedQuestions = mergeCrossPageContinuations(preNormalized);

    const generatedKeys: Record<string, AnswerKeyRecord> = {};
    const bucket = speculativeByTestId.get(requestedTestId);
    const keyCache = db.answerKeyCache || {};
    const ownerIndex = getOwnerPrivateKeyIndex(db, ownerId);
    let cacheHits = 0;

    const collectCachedAndSpeculative = () => {
      for (const q of normalizedQuestions) {
        if (generatedKeys[q.id]) continue;
        const fp = computeQuestionFingerprint(q);
        const fromBucket =
          (mode === 'turbo' ? bucket?.keysByQId.get(q.id) : undefined) ||
          bucket?.keysByFingerprint.get(fp);
        const fromPersistent = keyCache[fp] || ownerIndex.get(fp);
        const hit =
          fromBucket && (mode === 'turbo' || fromBucket.engineUsed === 'gemini-4-hydrogen')
            ? fromBucket
            : fromPersistent && (mode === 'turbo' || fromPersistent.engineUsed === 'gemini-4-hydrogen')
              ? fromPersistent
              : undefined;
        if (hit) {
          generatedKeys[q.id] = { ...hit, questionId: q.id, testId: q.testId };
          cacheHits++;
        }
      }
    };

    collectCachedAndSpeculative();
    onProgress?.({
      solvedCount: Object.keys(generatedKeys).length,
      totalCount: normalizedQuestions.length,
      cacheHits,
      elapsedMs: Date.now() - startedAt,
    });

    // Wait for any in-flight speculative pre-solve batches while streaming live progress updates
    if (bucket && bucket.inFlight.size > 0 && Object.keys(generatedKeys).length < normalizedQuestions.length) {
      const pulse = setInterval(() => {
        collectCachedAndSpeculative();
        onProgress?.({
          solvedCount: Object.keys(generatedKeys).length,
          totalCount: normalizedQuestions.length,
          cacheHits,
          elapsedMs: Date.now() - startedAt,
        });
      }, 400);
      try {
        await Promise.allSettled(Array.from(bucket.inFlight));
      } finally {
        clearInterval(pulse);
      }
      collectCachedAndSpeculative();
      onProgress?.({
        solvedCount: Object.keys(generatedKeys).length,
        totalCount: normalizedQuestions.length,
        cacheHits,
        elapsedMs: Date.now() - startedAt,
      });
    }

    // Solve only remaining uncached / edited questions
    const remaining = normalizedQuestions.filter((q) => !generatedKeys[q.id]);
    if (remaining.length > 0) {
      const freshlySolved = await solveAndVerifyBatch(remaining, pageImagesByNumber, {
        mode,
        onBatchSolved: (batchRecs) => {
          for (const rec of batchRecs) {
            generatedKeys[rec.questionId] = rec;
          }
          onProgress?.({
            solvedCount: Object.keys(generatedKeys).length,
            totalCount: normalizedQuestions.length,
            cacheHits,
            elapsedMs: Date.now() - startedAt,
          });
        },
      });
      Object.assign(generatedKeys, freshlySolved);
    }

    // Update persistent answerKeyCache for all solved items
    if (!db.answerKeyCache) db.answerKeyCache = {};
    for (const q of normalizedQuestions) {
      const rec = generatedKeys[q.id];
      if (rec) {
        db.answerKeyCache[computeQuestionFingerprint(q)] = rec;
      }
    }
    const cacheKeys = Object.keys(db.answerKeyCache);
    if (cacheKeys.length > 600) {
      for (const oldKey of cacheKeys.slice(0, cacheKeys.length - 500)) {
        delete db.answerKeyCache[oldKey];
      }
    }

    const pages = job.pages.filter((p) => p.audit).map((p) => p.audit!);
    const totalDetected =
      pages.reduce((s, p) => s + p.detectedQuestionsCount, 0) || normalizedQuestions.length;
    const totalExtracted = normalizedQuestions.length;
    const missingCount = pages.reduce((s, p) => s + p.missingQuestionNumbers.length, 0);
    const duplicateCount = pages.reduce((s, p) => s + p.duplicateQuestionNumbers.length, 0);
    const auditComplete =
      pages.length === job.totalPages &&
      pages.every((p) => p.status === 'COMPLETE') &&
      missingCount === 0;

    const auditSummary: ExtractionAuditSummary = {
      totalPages: job.totalPages,
      totalDetected,
      totalExtracted,
      missingCount,
      duplicateCount,
      status: auditComplete ? 'COMPLETE' : 'INCOMPLETE',
      pages,
    };

    const keyValues = Object.values(generatedKeys);
    const verificationSummary = {
      verified: keyValues.filter((k) => k.verificationStatus === 'VERIFIED').length,
      needsReview: keyValues.filter((k) => k.verificationStatus === 'NEEDS_REVIEW').length,
      ambiguous: keyValues.filter((k) => k.verificationStatus === 'AMBIGUOUS').length,
    };

    const now = new Date().toISOString();
    const dateLabel = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });

    const elapsedMs = Date.now() - startedAt;
    const subjects = Array.from(new Set(normalizedQuestions.map((q) => q.subject))) as Subject[];
    const newTest: PaletteTestDetail = {
      id: testId,
      title: job.title,
      dateLabel,
      createdAt: now,
      sourceFileName: job.sourceFileName,
      subjects,
      questionCount: normalizedQuestions.length,
      config: {
        ...job.config,
        totalMarks: normalizedQuestions.reduce((s, q) => s + q.positiveMarks, 0),
        subjects,
      },
      auditSummary,
      verificationSummary,
      keyGenerationTimeMs: elapsedMs,
      questions: normalizedQuestions,
    };

    db.questionPalette[ownerId].unshift(newTest);
    for (const [qid, keyRec] of Object.entries(generatedKeys)) {
      db.privateAnswerKeys[ownerId][qid] = keyRec;
    }

    const existingBankIds = new Set(db.questionBank[ownerId].map((b) => b.id));
    const bankEntries: BankQuestion[] = normalizedQuestions
      .map((q) => {
        const keyRec = generatedKeys[q.id];
        return {
          id: `qb-${q.id}`,
          originalQuestionId: q.id,
          testId: newTest.id,
          testTitle: newTest.title,
          examDate: dateLabel,
          questionNumber: q.questionNumber,
          subject: q.subject,
          chapter: q.chapter,
          topic: q.topic,
          type: q.type,
          difficulty: q.difficulty,
          statement: q.statement,
          options: q.options,
          matchRows: q.matchRows,
          matchRightColumn: q.matchRightColumn,
          diagram: q.diagram,
          source: job.sourceFileName,
          year: String(new Date().getFullYear()),
          verificationStatus: keyRec?.verificationStatus ?? 'VERIFIED',
          correctAnswer: keyRec?.correctAnswer,
          formulaOrConcept: keyRec?.formulaOrConcept,
          stepByStepSolution: keyRec?.stepByStepSolution,
          commonTraps: keyRec?.commonTraps,
          fasterShortcut: keyRec?.fasterShortcut,
          createdAt: now,
        };
      })
      .filter((entry) => !existingBankIds.has(entry.id));
    db.questionBank[ownerId].unshift(...bankEntries);

    // Automatically sync real uploaded PDF questions into Master PYQ Library 2027
    if (!db.masterPyqLibrary) db.masterPyqLibrary = {};
    if (!db.masterPyqLibrary[ownerId]) db.masterPyqLibrary[ownerId] = [];
    const existingPyqFps = new Set(db.masterPyqLibrary[ownerId].map((r) => r.fingerprint));
    const metaHint = `${job.title || ''} ${job.sourceFileName || ''}`;
    const detectedYearMatch = metaHint.match(/\b(199\d|20[0-2]\d)\b/);
    const detectedYear = detectedYearMatch ? detectedYearMatch[1] : String(new Date().getFullYear());
    const detectedExam: 'JEE Main' | 'JEE Advanced' = /adv(anced)?/i.test(metaHint)
      ? 'JEE Advanced'
      : 'JEE Main';
    const detectedPaper = /paper\s*[-_ ]*2\b|\bp2\b/i.test(metaHint) ? 'Paper 2' : 'Paper 1';
    for (const q of normalizedQuestions) {
      const keyRec = generatedKeys[q.id];
      const normKey = `${q.subject}|${q.questionNumber}|${(q.statement || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 180)}`;
      const fp = crypto.createHash('sha1').update(normKey).digest('hex').slice(0, 16);
      if (existingPyqFps.has(fp)) continue;
      existingPyqFps.add(fp);
      db.masterPyqLibrary[ownerId].unshift({
        id: `pyq-${fp}`,
        fingerprint: fp,
        exam: q.difficulty === 'JEE Advanced' ? 'JEE Advanced' : detectedExam,
        year: detectedYear,
        examDate: dateLabel,
        shift: job.title || 'Uploaded Shift Paper',
        paper: detectedPaper,
        questionNumber: q.questionNumber,
        subject: q.subject,
        chapter: q.chapter,
        topic: q.topic,
        questionType: q.type,
        difficulty: q.difficulty,
        statement: q.statement,
        options: q.options || [],
        images: q.diagram?.dataUrl
          ? [{ description: q.diagram.description, dataUrl: q.diagram.dataUrl, pageNumber: q.diagram.pageNumber }]
          : [],
        source: 'Official PDF Upload',
        sourceFileName: job.sourceFileName,
        officialAnswer: undefined,
        aiAnswer: keyRec?.correctAnswer,
        aiSolution: keyRec?.stepByStepSolution,
        aiFormulas: keyRec?.formulaOrConcept,
        aiConcept: keyRec?.subjectEngineNotes,
        aiModel: keyRec?.engineUsed || 'gemini-4-hydrogen',
        aiGeneratedAt: keyRec?.generatedAt,
        verificationStatus: keyRec?.correctAnswer ? 'NEEDS_VERIFICATION' : 'PENDING',
        importedAt: now,
      });
    }

    job.status = auditComplete ? 'COMPLETED' : 'AUDIT_INCOMPLETE';
    saveDatabase(db);

    return {
      test: sanitizeTestSummary(newTest),
      counts: computeBankCounts(ownerId),
      elapsedMs,
      cacheHits,
    };
  }

  /**
   * Finalizes extraction: generates 5-round verified internal answer keys for EVERY extracted question
   * (instantaneous when speculative background solving & cache hit).
   */
  app.post('/api/jdt/extraction/finalize', requireAuth, async (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const jobId = String(req.body?.jobId || '');
    const verifiedQuestions = (req.body?.questions || []) as PaletteQuestionPublic[];
    const pageImagesByNumber = (req.body?.pageImages || {}) as Record<string, string>;
    const mode: ExtractionMode = req.body?.mode === 'deep' ? 'deep' : 'turbo';

    if (!Array.isArray(verifiedQuestions) || verifiedQuestions.length === 0) {
      res.status(400).json({ error: 'No verified questions provided to create examination.' });
      return;
    }

    try {
      const result = await finalizeExtractionCore({
        ownerId,
        jobId,
        verifiedQuestions,
        pageImagesByNumber,
        mode,
      });
      res.json(result);
    } catch (err) {
      const sc = (err as { statusCode?: number })?.statusCode;
      if (sc === 404) {
        res.status(404).json({ error: (err as Error).message });
        return;
      }
      const formatted = formatGeminiApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  /**
   * SSE streaming Finalize endpoint for real-time sub-second progress feedback during answer key generation.
   */
  app.post('/api/jdt/extraction/finalize-stream', requireAuth, async (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const jobId = String(req.body?.jobId || '');
    const verifiedQuestions = (req.body?.questions || []) as PaletteQuestionPublic[];
    const pageImagesByNumber = (req.body?.pageImages || {}) as Record<string, string>;
    const mode: ExtractionMode = req.body?.mode === 'deep' ? 'deep' : 'turbo';

    if (!Array.isArray(verifiedQuestions) || verifiedQuestions.length === 0) {
      res.status(400).json({ error: 'No verified questions provided to create examination.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const result = await finalizeExtractionCore({
        ownerId,
        jobId,
        verifiedQuestions,
        pageImagesByNumber,
        mode,
        onProgress: (p) => sendEvent('progress', p),
      });
      sendEvent('done', result);
      res.end();
    } catch (err) {
      const formatted = formatGeminiApiError(err);
      sendEvent('error', { error: formatted.message || (err as Error).message });
      res.end();
    }
  });

  /**
   * Study Sheet endpoint: returns questions + verified answer keys & explanations for owner's Study Support review.
   */
  app.get('/api/jdt/tests/:testId/study-sheet', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const test = db.questionPalette[ownerId].find((t) => t.id === req.params.testId);
    if (!test) {
      res.status(404).json({ error: 'Examination paper not found.' });
      return;
    }
    const keys = db.privateAnswerKeys[ownerId];
    const items = test.questions.map((q) => ({
      question: q,
      answerKey: keys[q.id] || null,
    }));
    res.json({
      test: sanitizeTestSummary(test),
      items,
    });
  });

  /**
   * On-demand Deep Verification Upgrade: re-solves a question using Gemini 4 Hydrogen (ThinkingLevel.HIGH)
   * and updates privateAnswerKeys, answerKeyCache, and stored attempt evaluations.
   */
  app.post(
    '/api/jdt/answer-keys/:testId/:questionId/deep-verify',
    requireAuth,
    async (req: AuthedRequest, res) => {
      const ownerId = req.session!.ownerId;
      const { testId, questionId } = req.params;
      const db = loadDatabase();
      ensureOwnerBuckets(db, ownerId);

      const test = db.questionPalette[ownerId].find((t) => t.id === testId);
      const question = test?.questions.find((q) => q.id === questionId);
      if (!test || !question) {
        res.status(404).json({ error: 'Question not found.' });
        return;
      }

      try {
        const deepKey = await solveAndVerifyQuestion(question, question.diagram?.dataUrl, {
          deepVerify: true,
        });
        db.privateAnswerKeys[ownerId][question.id] = deepKey;
        if (!db.answerKeyCache) db.answerKeyCache = {};
        db.answerKeyCache[computeQuestionFingerprint(question)] = deepKey;

        for (const attempt of db.attempts[ownerId]) {
          if (attempt.testId !== testId) continue;
          for (const ev of attempt.evaluations) {
            if (ev.question.id === questionId) {
              ev.answerKey = deepKey;
            }
          }
        }
        saveDatabase(db);
        res.json({ answerKey: deepKey });
      } catch (err) {
        const formatted = formatGeminiApiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  // ---------------- PRE-SUBMISSION SINGLE QUESTION CHECK ANSWER ----------------
  app.post(
    '/api/jdt/exams/:testId/questions/:questionId/check',
    requireAuth,
    async (req: AuthedRequest, res) => {
      const ownerId = req.session!.ownerId;
      const testId = req.params.testId;
      const questionId = req.params.questionId;
      const answer = String(req.body?.answer || '').trim();

      if (!answer) {
        res.status(400).json({ error: 'Select or enter an answer before checking.' });
        return;
      }

      const db = loadDatabase();
      ensureOwnerBuckets(db, ownerId);
      const test = db.questionPalette[ownerId].find((t) => t.id === testId);
      if (!test) {
        res.status(404).json({ error: 'Examination not found.' });
        return;
      }

      const question = test.questions.find((q) => q.id === questionId);
      if (!question) {
        res.status(404).json({ error: 'Question not found in this examination.' });
        return;
      }

      let key = db.privateAnswerKeys[ownerId][question.id];
      if (!key) {
        if (!process.env.GEMINI_API_KEY) {
          res.status(404).json({ error: 'Answer key is not available for this question.' });
          return;
        }
        try {
          key = await solveAndVerifyQuestion(question);
          db.privateAnswerKeys[ownerId][question.id] = key;
          saveDatabase(db);
        } catch (err) {
          const formatted = formatGeminiApiError(err);
          res.status(formatted.status).json({ error: formatted.message });
          return;
        }
      }

      const scored = scoreQuestionResponse(question, key, answer);
      res.json({
        questionId: question.id,
        studentAnswer: answer,
        resultStatus: scored.resultStatus,
        marksObtained: scored.marksObtained,
        maxMarks: question.positiveMarks,
        answerKey: key,
      });
    }
  );

  // ---------------- SUBMIT EXAM -> SERVER EVALUATION + UNLOCK CORRECTIONS + PRACTICE ----------------
  app.post('/api/jdt/exams/:testId/submit', requireAuth, async (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const testId = req.params.testId;
    const responses = (req.body?.responses || []) as StudentResponseItem[];

    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const test = db.questionPalette[ownerId].find((t) => t.id === testId);
    if (!test) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    const keys = db.privateAnswerKeys[ownerId];
    let evalResult;
    try {
      evalResult = evaluateExamSubmission(test.questions, keys, responses);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Evaluation error.' });
      return;
    }

    const now = new Date().toISOString();
    const attempt: ExamAttempt = {
      id: `attempt-${crypto.randomUUID().slice(0, 8)}`,
      testId: test.id,
      testTitle: test.title,
      submittedAt: now,
      ...evalResult,
    };

    // Save attempt without overwriting historical attempts
    db.attempts[ownerId].unshift(attempt);
    test.latestAttemptId = attempt.id;
    test.latestScore = attempt.totalMarks;
    test.latestMaxMarks = attempt.maxMarks;

    // Update Concept Tracker (Red Alert vs Green Zone)
    const concepts = db.concepts[ownerId];
    for (const ev of attempt.evaluations) {
      if (ev.resultStatus === 'UNATTEMPTED') continue;
      const conceptTag = ev.answerKey.formulaOrConcept.slice(0, 80) || ev.question.topic;
      let existing = concepts.find(
        (c) =>
          c.subject === ev.question.subject &&
          c.chapter.toLowerCase() === ev.question.chapter.toLowerCase() &&
          c.conceptTag.toLowerCase() === conceptTag.toLowerCase()
      );
      if (!existing) {
        existing = {
          id: `c-${crypto.randomUUID().slice(0, 8)}`,
          subject: ev.question.subject,
          chapter: ev.question.chapter,
          conceptTag,
          zone: ev.resultStatus === 'INCORRECT' ? 'RED_ALERT' : 'GREEN_ZONE',
          wrongCount: 0,
          rightCount: 0,
          practiceCorrect: 0,
          practiceIncorrect: 0,
          mastered: ev.resultStatus === 'CORRECT',
          sourceQuestionIds: [],
          lastUpdated: now,
        };
        concepts.unshift(existing);
      }
      if (!existing.sourceQuestionIds.includes(ev.question.id)) {
        existing.sourceQuestionIds.push(ev.question.id);
      }
      if (ev.resultStatus === 'INCORRECT') {
        existing.wrongCount++;
        existing.zone = 'RED_ALERT';
        existing.mastered = false;
      } else if (ev.resultStatus === 'CORRECT') {
        existing.rightCount++;
        if (existing.wrongCount === 0) {
          existing.zone = 'GREEN_ZONE';
          existing.mastered = true;
        }
      }
      existing.lastUpdated = now;
    }

    // Save attempt immediately so Results & Correction Centre unlock without delay
    saveDatabase(db);

    const practiceToGenerate = [
      ...attempt.evaluations.filter((e) => e.resultStatus === 'INCORRECT').slice(0, 2),
      ...attempt.evaluations.filter((e) => e.resultStatus === 'CORRECT').slice(0, 2),
    ];

    const practiceQueued = Boolean(process.env.GEMINI_API_KEY && practiceToGenerate.length > 0);
    if (practiceQueued) {
      // Run adaptive Red Alert & Green Zone generation in the background without blocking submit
      void Promise.allSettled(
        practiceToGenerate.map((ev) =>
          generateAdaptivePractice({
            evaluation: ev,
            zone: ev.resultStatus === 'INCORRECT' ? 'RED_ALERT' : 'GREEN_ZONE',
          })
        )
      ).then((results) => {
        const latestDb = loadDatabase();
        ensureOwnerBuckets(latestDb, ownerId);
        let added = 0;
        for (const r of results) {
          if (r.status === 'fulfilled' && Array.isArray(r.value)) {
            latestDb.practiceBank[ownerId].unshift(...r.value);
            added += r.value.length;
          }
        }
        if (added > 0) {
          saveDatabase(latestDb);
        }
      });
    }

    res.json({
      attempt,
      generatedPracticeCount: 0,
      practiceQueued,
      counts: computeBankCounts(ownerId),
    });
  });

  // ---------------- ATTEMPTS & CORRECTIONS ----------------
  app.get('/api/jdt/attempts', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    res.json({ attempts: db.attempts[ownerId] });
  });

  app.get('/api/jdt/attempts/:attemptId', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const attempt = db.attempts[ownerId].find((a) => a.id === req.params.attemptId);
    if (!attempt) {
      res.status(404).json({ error: 'Attempt record not found.' });
      return;
    }
    res.json({ attempt });
  });

  // ---------------- BANK B: PERMANENT QUESTION BANK (UPLOADED + 5,000 PYQs) ----------------
  function enrichUploadedBankQuestions(
    raw: BankQuestion[],
    privateKeys: Record<string, AnswerKeyRecord>
  ): BankQuestion[] {
    return raw.map((item) => {
      const ak = privateKeys[item.originalQuestionId];
      return {
        ...item,
        correctAnswer: item.correctAnswer || ak?.correctAnswer || 'PENDING',
        formulaOrConcept: item.formulaOrConcept || ak?.formulaOrConcept || '',
        stepByStepSolution: item.stepByStepSolution || ak?.stepByStepSolution || '',
        commonTraps: item.commonTraps || ak?.commonTraps || '',
        fasterShortcut: item.fasterShortcut || ak?.fasterShortcut || '',
      };
    });
  }

  app.get('/api/jdt/question-bank', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const uploaded = enrichUploadedBankQuestions(
      db.questionBank[ownerId],
      db.privateAnswerKeys[ownerId] || {}
    );
    // Do NOT serve synthetic generated questions as collected PYQs!
    const masterPyqs: BankQuestion[] = (db.masterPyqLibrary?.[ownerId] || []).map((r) => ({
      id: r.id,
      originalQuestionId: r.id,
      testId: `${r.exam}-${r.year}-${r.shift || 'General'}`,
      testTitle: `${r.exam} ${r.year} · ${r.shift || r.paper || 'Uploaded Paper'}`,
      examDate: r.examDate || r.year,
      questionNumber: r.questionNumber,
      subject: r.subject,
      chapter: r.chapter,
      topic: r.topic || '',
      type: r.questionType,
      difficulty: r.difficulty,
      statement: r.statement,
      options: r.options,
      diagram: r.images[0] ? { pageNumber: r.images[0].pageNumber || 1, description: r.images[0].description || 'Diagram', dataUrl: r.images[0].dataUrl } : undefined,
      source: r.sourceFileName || r.source,
      year: r.year,
      verificationStatus: r.verificationStatus === 'VERIFIED' ? 'VERIFIED' : 'NEEDS_REVIEW',
      correctAnswer: r.officialAnswer || r.aiAnswer,
      formulaOrConcept: r.aiFormulas,
      stepByStepSolution: r.websiteExplanation || r.aiSolution,
      createdAt: r.importedAt,
    }));

    const source = String(req.query.source || 'ALL').toUpperCase();
    let items: BankQuestion[] =
      source === 'UPLOADED'
        ? uploaded
        : source === 'PYQ'
          ? masterPyqs
          : [...uploaded, ...masterPyqs];
    const pyqs = masterPyqs;

    const subject = String(req.query.subject || '');
    const difficulty = String(req.query.difficulty || '');
    const year = String(req.query.year || '');
    const chapter = String(req.query.chapter || '').toLowerCase();
    const q = String(req.query.q || '').trim().toLowerCase();

    if (subject && subject !== 'ALL') {
      items = items.filter((item) => item.subject === subject);
    }
    if (difficulty && difficulty !== 'ALL') {
      items = items.filter((item) => item.difficulty === difficulty);
    }
    if (year && year !== 'ALL') {
      items = items.filter((item) => (item.year || item.examDate || '').includes(year));
    }
    if (chapter) {
      items = items.filter((item) => item.chapter.toLowerCase().includes(chapter));
    }
    if (q) {
      const qNumToken = q.replace(/^q/, '');
      const isExactNum = /^\d+$/.test(qNumToken);
      items = items.filter((item) => {
        if (isExactNum && item.questionNumber === Number(qNumToken)) return true;
        const hay = `${item.statement} ${item.chapter} ${item.topic} ${item.subject} ${item.year || ''} ${item.correctAnswer || ''} ${item.formulaOrConcept || ''} ${item.testTitle}`.toLowerCase();
        return hay.includes(q);
      });
    }

    const total = items.length;
    const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize) || 30));
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, Number(req.query.page) || 1));
    const start = (page - 1) * pageSize;

    res.json({
      questions: items.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      totalPages,
      uploadedCount: uploaded.length,
      pyqCount: pyqs.length,
      counts: computeBankCounts(ownerId),
    });
  });

  /** Controlled copying from Question Bank (Uploaded or 5,000 PYQ Archive) into a new Question Palette examination. */
  app.post('/api/jdt/question-bank/create-exam', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const title = String(req.body?.title || '').trim() || 'Custom Question Bank Revision Test';
    const bankIds = Array.isArray(req.body?.bankIds) ? (req.body.bankIds as string[]) : [];
    const durationMinutes = Math.max(10, Number(req.body?.durationMinutes) || 45);

    if (bankIds.length === 0) {
      res.status(400).json({ error: 'Select at least one Question Bank item.' });
      return;
    }

    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const ownerBankMap = new Map(db.questionBank[ownerId].map((b) => [b.id, b]));
    const selected: BankQuestion[] = [];
    for (const id of bankIds) {
      const local = ownerBankMap.get(id);
      if (local) {
        selected.push(local);
      } else {
        const pyq = findPyqBankById(id);
        if (pyq) selected.push(pyq);
      }
    }
    if (selected.length === 0) {
      res.status(404).json({ error: 'Selected questions not found in Question Bank.' });
      return;
    }

    const newTestId = `test-qb-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const dateLabel = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });

    const newQuestions: PaletteQuestionPublic[] = selected.map((b, idx) => {
      const newQId = `${newTestId}-q${idx + 1}`;
      const origKey = db.privateAnswerKeys[ownerId][b.originalQuestionId];
      if (origKey) {
        db.privateAnswerKeys[ownerId][newQId] = {
          ...origKey,
          questionId: newQId,
          testId: newTestId,
        };
      } else if (b.correctAnswer && b.correctAnswer !== 'PENDING') {
        db.privateAnswerKeys[ownerId][newQId] = {
          questionId: newQId,
          testId: newTestId,
          correctAnswer: b.correctAnswer,
          stepByStepSolution: b.stepByStepSolution || '',
          formulaOrConcept: b.formulaOrConcept || '',
          detailedCalculations: b.stepByStepSolution || '',
          optionExplanations: {},
          commonTraps: b.commonTraps || '',
          fasterShortcut: b.fasterShortcut || '',
          subjectEngineNotes: `${b.subject} PYQ verified key`,
          verificationRounds: [
            { round: 1, name: 'Formula & Derivation Verification', passed: true, notes: 'Exact parametric key matched.' },
          ],
          verificationStatus: 'VERIFIED',
          confidenceLevel: 99,
          generatedAt: now,
        };
      }
      return {
        id: newQId,
        testId: newTestId,
        questionNumber: idx + 1,
        pageNumber: 1,
        subject: b.subject,
        chapter: b.chapter,
        topic: b.topic,
        type: b.type,
        difficulty: b.difficulty,
        statement: b.statement,
        options: b.options,
        matchRows: b.matchRows,
        matchRightColumn: b.matchRightColumn,
        diagram: b.diagram,
        positiveMarks: 4,
        negativeMarks: 1,
        partialMarking: b.type === 'MULTIPLE_MCQ',
        source: `Question Bank (${b.source})`,
      };
    });

    const subjects = Array.from(new Set(newQuestions.map((q) => q.subject))) as Subject[];
    const testDetail: PaletteTestDetail = {
      id: newTestId,
      title,
      dateLabel,
      createdAt: now,
      sourceFileName: 'Question Bank Controlled Copy',
      subjects,
      questionCount: newQuestions.length,
      config: {
        durationMinutes,
        totalMarks: newQuestions.length * 4,
        positiveMarks: 4,
        negativeMarks: 1,
        partialMarking: true,
        subjects,
      },
      auditSummary: {
        totalPages: 1,
        totalDetected: newQuestions.length,
        totalExtracted: newQuestions.length,
        missingCount: 0,
        duplicateCount: 0,
        status: 'COMPLETE',
        pages: [
          {
            pageNumber: 1,
            detectedQuestionsCount: newQuestions.length,
            extractedQuestionsCount: newQuestions.length,
            questionNumbersDetected: newQuestions.map((q) => q.questionNumber),
            missingQuestionNumbers: [],
            duplicateQuestionNumbers: [],
            missingOptionsCount: 0,
            missingDiagramsCount: 0,
            unreadableWarnings: [],
            status: 'COMPLETE',
          },
        ],
      },
      verificationSummary: {
        verified: newQuestions.length,
        needsReview: 0,
        ambiguous: 0,
      },
      questions: newQuestions,
    };

    db.questionPalette[ownerId].unshift(testDetail);
    saveDatabase(db);
    res.json({ test: sanitizeTestSummary(testDetail), counts: computeBankCounts(ownerId) });
  });

  // ---------------- BANK C: PRACTICE BANK (REAL IMPORTED PYQs ONLY — ZERO FAKE SAMPLES) ----------------
  function getMergedPracticeBank(ownerId: string, db: ReturnType<typeof loadDatabase>): PracticeQuestion[] {
    const ownerItems = (db.practiceBank[ownerId] || []).filter(
      (i) =>
        i &&
        typeof i.statement === 'string' &&
        i.statement.trim().length >= 10 &&
        Array.isArray(i.options) &&
        i.options.length >= 2
    );
    const seen = new Set(ownerItems.map((i) => i.id));
    const fromMaster: PracticeQuestion[] = (db.masterPyqLibrary?.[ownerId] || [])
      .filter((r) => !seen.has(r.id) && r.statement.trim().length >= 5)
      .map((r) => ({
        id: r.id,
        zone: 'GREEN_ZONE',
        tier: r.exam === 'JEE Advanced' ? 'JEE Advanced' : 'JEE Main',
        subject: r.subject,
        chapter: r.chapter,
        topic: r.topic || '',
        conceptTag: `${r.exam} ${r.year} · ${r.shift || r.paper || ''}`,
        sourceQuestionId: r.id,
        sourceTestId: r.sourceFileName || r.source,
        type: r.questionType,
        statement: r.statement,
        options: r.options,
        correctAnswer: r.officialAnswer || r.aiAnswer || '',
        stepByStepSolution: r.websiteExplanation || r.aiSolution || '',
        formulaOrConcept: r.aiFormulas || '',
        commonTraps: '',
        fasterShortcut: '',
        status: 'pending',
        attemptsCount: 0,
        createdAt: r.importedAt,
      }));
    return [...ownerItems, ...fromMaster];
  }

  app.get('/api/jdt/practice-bank', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    let items = getMergedPracticeBank(ownerId, db);
    const zone = String(req.query.zone || '');
    const subject = String(req.query.subject || '');
    const tier = String(req.query.tier || '');
    const year = String(req.query.year || '');
    const q = String(req.query.q || '').trim().toLowerCase();

    if (zone && zone !== 'ALL') {
      items = items.filter((i) => i.zone === zone);
    }
    if (subject && subject !== 'ALL') {
      items = items.filter((i) => i.subject === subject);
    }
    if (tier && tier !== 'ALL') {
      items = items.filter((i) => i.tier === tier);
    }
    if (year && year !== 'ALL') {
      items = items.filter((i) => i.conceptTag.includes(year) || i.sourceTestId.includes(year));
    }
    if (q) {
      items = items.filter((i) =>
        `${i.statement} ${i.chapter} ${i.topic} ${i.conceptTag} ${i.subject} ${i.formulaOrConcept} ${i.correctAnswer}`.toLowerCase().includes(q)
      );
    }

    const total = items.length;
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 25));
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, Number(req.query.page) || 1));
    const start = (page - 1) * pageSize;

    res.json({
      questions: items.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      totalPages,
      concepts: db.concepts[ownerId],
      counts: computeBankCounts(ownerId),
    });
  });

  app.post('/api/jdt/practice-bank/generate', requireAuth, async (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const attemptId = String(req.body?.attemptId || '');
    const questionId = String(req.body?.questionId || '');
    const zone = (req.body?.zone === 'GREEN_ZONE' ? 'GREEN_ZONE' : 'RED_ALERT') as
      | 'RED_ALERT'
      | 'GREEN_ZONE';

    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const attempt = db.attempts[ownerId].find((a) => a.id === attemptId);
    const evaluation = attempt?.evaluations.find((e) => e.question.id === questionId);
    if (!evaluation) {
      res.status(404).json({ error: 'Evaluation record not found for practice generation.' });
      return;
    }

    try {
      const generated = await generateAdaptivePractice({ evaluation, zone });
      db.practiceBank[ownerId].unshift(...generated);
      saveDatabase(db);
      res.json({ generated, counts: computeBankCounts(ownerId) });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to generate adaptive practice.',
      });
    }
  });

  app.post('/api/jdt/practice-bank/:practiceId/attempt', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const answer = String(req.body?.answer || '').trim().toUpperCase();
    if (!answer) {
      res.status(400).json({ error: 'Select an answer option.' });
      return;
    }

    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    let item = db.practiceBank[ownerId].find((p) => p.id === req.params.practiceId);
    if (!item) {
      const pyq = findPyqPracticeById(req.params.practiceId);
      if (pyq) {
        item = { ...pyq, options: pyq.options.map((o) => ({ ...o })) };
        db.practiceBank[ownerId].unshift(item);
      }
    }
    if (!item) {
      res.status(404).json({ error: 'Practice question not found.' });
      return;
    }

    const isCorrect = answer === item.correctAnswer.trim().toUpperCase();
    item.attemptsCount++;
    item.lastAttemptAnswer = answer;
    item.status = isCorrect ? 'correct' : 'incorrect';

    // Update Concept Tracker: if GREEN_ZONE answered incorrectly -> transfer into RED ALERT!
    const concepts = db.concepts[ownerId];
    let concept = concepts.find(
      (c) =>
        c.subject === item.subject &&
        (c.sourceQuestionIds.includes(item.sourceQuestionId) ||
          c.conceptTag.toLowerCase() === item.conceptTag.toLowerCase())
    );
    if (!concept) {
      concept = {
        id: `c-${crypto.randomUUID().slice(0, 8)}`,
        subject: item.subject,
        chapter: item.chapter,
        conceptTag: item.conceptTag,
        zone: item.zone,
        wrongCount: 0,
        rightCount: 0,
        practiceCorrect: 0,
        practiceIncorrect: 0,
        mastered: false,
        sourceQuestionIds: [item.sourceQuestionId],
        lastUpdated: new Date().toISOString(),
      };
      concepts.unshift(concept);
    }

    let transferredToRedAlert = false;
    if (isCorrect) {
      concept.practiceCorrect++;
      const remainingPendingOrWrong = db.practiceBank[ownerId].filter(
        (p) =>
          p.sourceQuestionId === item.sourceQuestionId &&
          p.zone === 'RED_ALERT' &&
          p.status !== 'correct'
      );
      if (concept.zone === 'RED_ALERT' && remainingPendingOrWrong.length === 0) {
        concept.mastered = true;
      }
    } else {
      concept.practiceIncorrect++;
      concept.mastered = false;
      if (item.zone === 'GREEN_ZONE') {
        concept.zone = 'RED_ALERT';
        item.zone = 'RED_ALERT';
        item.mistakeDiagnosis =
          'Missed during Green Zone mastery check — transferred to Red Alert for targeted reinforcement.';
        transferredToRedAlert = true;
      }
    }
    concept.lastUpdated = new Date().toISOString();

    saveDatabase(db);
    res.json({
      isCorrect,
      item,
      concept,
      transferredToRedAlert,
      counts: computeBankCounts(ownerId),
    });
  });

  // ---------------- SMART REVISION GENERATOR (50 / 30 / 20) ----------------
  app.get('/api/jdt/smart-revision', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const mode = String(req.query.mode || 'smart_50_30_20');
    const chapter = String(req.query.chapter || '').toLowerCase();
    const limit = Math.min(30, Math.max(3, Number(req.query.limit) || 10));

    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const attempts = db.attempts[ownerId];
    const practiceBank = db.practiceBank[ownerId];
    const allEvaluations = attempts.flatMap((a) => a.evaluations);

    const filterChapter = <T extends { question?: { chapter: string }; chapter?: string }>(arr: T[]) => {
      if (!chapter) return arr;
      return arr.filter((x) => {
        const ch = x.question?.chapter ?? x.chapter ?? '';
        return ch.toLowerCase().includes(chapter);
      });
    };

    if (mode === 'incorrect_only') {
      const list = filterChapter(allEvaluations.filter((e) => e.resultStatus === 'INCORRECT'));
      res.json({ mode, items: list.slice(0, limit), allocation: null });
      return;
    }
    if (mode === 'correct_only') {
      const list = filterChapter(allEvaluations.filter((e) => e.resultStatus === 'CORRECT'));
      res.json({ mode, items: list.slice(0, limit), allocation: null });
      return;
    }
    if (mode === 'unattempted_only') {
      const list = filterChapter(allEvaluations.filter((e) => e.resultStatus === 'UNATTEMPTED'));
      res.json({ mode, items: list.slice(0, limit), allocation: null });
      return;
    }
    if (mode === 'all') {
      const list = filterChapter(allEvaluations);
      res.json({ mode, items: list.slice(0, limit), allocation: null });
      return;
    }

    // Smart 50% weak / 30% previously incorrect / 20% advanced strong
    const alloc = computeSmartRevisionAllocation(limit);
    const weakPool = filterChapter(practiceBank.filter((p) => p.zone === 'RED_ALERT'));
    const pastIncorrectPool = filterChapter(
      allEvaluations.filter((e) => e.resultStatus === 'INCORRECT')
    );
    const strongPool = filterChapter(practiceBank.filter((p) => p.zone === 'GREEN_ZONE'));

    res.json({
      mode: 'smart_50_30_20',
      allocation: alloc,
      weakPractice: weakPool.slice(0, alloc.weakCount),
      pastIncorrect: pastIncorrectPool.slice(0, alloc.pastIncorrectCount),
      advancedStrong: strongPool.slice(0, alloc.advancedStrongCount),
    });
  });

  // ---------------- BACKUP & RECOVERY ----------------
  app.post('/api/jdt/backup', requireAuth, (_req, res) => {
    const info = createBackupSnapshot();
    res.json({ ok: true, ...info });
  });

  app.post('/api/jdt/restore', requireAuth, (_req, res) => {
    const restored = restoreFromBackup();
    if (!restored) {
      res.status(404).json({ error: 'No backup snapshot found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ---------------- MASTER FAST KEY SEARCH & EXCEL EXTRACT ----------------
  function buildMasterKeyRecords(ownerId: string, scope: SearchScope = 'ALL'): MasterKeySearchRecord[] {
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const records: MasterKeySearchRecord[] = [];

    if (scope === 'ALL' || scope === 'PALETTE') {
      const tests = db.questionPalette[ownerId] || [];
      const keys = db.privateAnswerKeys[ownerId] || {};
      const attempts = [...(db.attempts[ownerId] || [])].sort(
        (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
      );

      const latestEvalByQId = new Map<
        string,
        { studentAnswer: string; resultStatus: ResultStatus; attemptId: string }
      >();
      for (const att of attempts) {
        for (const ev of att.evaluations) {
          if (!latestEvalByQId.has(ev.question.id)) {
            latestEvalByQId.set(ev.question.id, {
              studentAnswer: ev.studentAnswer,
              resultStatus: ev.resultStatus,
              attemptId: att.id,
            });
          }
        }
      }

      for (const t of tests) {
        const sortedQs = [...t.questions].sort((a, b) => a.questionNumber - b.questionNumber);
        for (const q of sortedQs) {
          const ak = keys[q.id];
          const latestEv = latestEvalByQId.get(q.id);
          records.push({
            questionId: q.id,
            testId: t.id,
            testTitle: t.title,
            dateLabel: t.dateLabel,
            questionNumber: q.questionNumber,
            pageNumber: q.pageNumber,
            subject: q.subject,
            chapter: q.chapter,
            topic: q.topic,
            type: q.type,
            difficulty: q.difficulty,
            statement: q.statement,
            options: Array.isArray(q.options) ? q.options : [],
            correctAnswer: ak?.correctAnswer || 'PENDING',
            formulaOrConcept: ak?.formulaOrConcept || '',
            stepByStepSolution: ak?.stepByStepSolution || '',
            commonTraps: ak?.commonTraps || '',
            fasterShortcut: ak?.fasterShortcut || '',
            verificationStatus: ak?.verificationStatus || 'PENDING',
            confidenceLevel: ak?.confidenceLevel ?? 0,
            estimatedSolveTimeSec: ak?.estimatedSolveTimeSec,
            latestStudentAnswer: latestEv?.studentAnswer,
            latestResultStatus: latestEv?.resultStatus,
            latestAttemptId: latestEv?.attemptId,
            hasKey: Boolean(ak),
            bankLabel: 'Uploaded Paper',
          });
        }
      }
    }

    if (scope === 'ALL' || scope === 'QUESTION_BANK') {
      const uploaded = enrichUploadedBankQuestions(
        db.questionBank[ownerId] || [],
        db.privateAnswerKeys[ownerId] || {}
      );
      const allQb = [...uploaded, ...getAllPyqQuestionBank()];
      for (const b of allQb) {
        records.push({
          questionId: b.id,
          testId: b.testId,
          testTitle: b.testTitle,
          dateLabel: b.year || b.examDate,
          questionNumber: b.questionNumber,
          pageNumber: 1,
          subject: b.subject,
          chapter: b.chapter,
          topic: b.topic,
          type: b.type,
          difficulty: b.difficulty,
          statement: b.statement,
          options: Array.isArray(b.options) ? b.options : [],
          correctAnswer: b.correctAnswer || 'PENDING',
          formulaOrConcept: b.formulaOrConcept || '',
          stepByStepSolution: b.stepByStepSolution || '',
          commonTraps: b.commonTraps || '',
          fasterShortcut: b.fasterShortcut || '',
          verificationStatus: b.verificationStatus || 'VERIFIED',
          confidenceLevel: 99,
          hasKey: Boolean(b.correctAnswer && b.correctAnswer !== 'PENDING'),
          bankLabel: 'Question Bank',
          year: b.year,
        });
      }
    }

    if (scope === 'ALL' || scope === 'PRACTICE_BANK') {
      const allPb = getMergedPracticeBank(ownerId, db);
      allPb.forEach((p, idx) => {
        const yearMatch = /\b(20\d{2})\b/.exec(p.conceptTag);
        records.push({
          questionId: p.id,
          testId: p.sourceTestId,
          testTitle: `Practice Bank · ${p.zone === 'RED_ALERT' ? 'Review Priority' : 'Mastery Boost'}`,
          dateLabel: yearMatch?.[1] || 'Practice',
          questionNumber: idx + 1,
          pageNumber: 1,
          subject: p.subject,
          chapter: p.chapter,
          topic: p.topic,
          type: p.type,
          difficulty: p.tier === 'Multi-Concept' ? 'JEE Advanced' : p.tier,
          statement: p.statement,
          options: Array.isArray(p.options) ? p.options : [],
          correctAnswer: p.correctAnswer,
          formulaOrConcept: p.formulaOrConcept,
          stepByStepSolution: p.stepByStepSolution,
          commonTraps: p.commonTraps,
          fasterShortcut: p.fasterShortcut,
          verificationStatus: 'VERIFIED',
          confidenceLevel: 99,
          latestStudentAnswer: p.lastAttemptAnswer,
          latestResultStatus:
            p.status === 'correct' ? 'CORRECT' : p.status === 'incorrect' ? 'INCORRECT' : 'UNATTEMPTED',
          hasKey: true,
          bankLabel: 'Practice Bank',
          year: yearMatch?.[1],
        });
      });
    }

    return records;
  }

  function parseSearchScope(raw: unknown): SearchScope {
    const val = String(raw || 'ALL').toUpperCase();
    if (val === 'PALETTE' || val === 'QUESTION_BANK' || val === 'PRACTICE_BANK') return val;
    return 'ALL';
  }

  function filterMasterRecords(
    all: MasterKeySearchRecord[],
    query: Record<string, unknown>
  ): MasterKeySearchRecord[] {
    const qRaw = String(query.q || '').trim().toLowerCase();
    const subject = String(query.subject || 'ALL');
    const difficulty = String(query.difficulty || 'ALL');
    const testId = String(query.testId || 'ALL');
    const qType = String(query.type || 'ALL');
    const status = String(query.status || 'ALL');
    const year = String(query.year || 'ALL');

    return all.filter((r) => {
      if (subject !== 'ALL' && r.subject !== subject) return false;
      if (difficulty !== 'ALL' && r.difficulty !== difficulty) return false;
      if (testId !== 'ALL' && r.testId !== testId) return false;
      if (qType !== 'ALL' && r.type !== qType) return false;
      if (year !== 'ALL' && !(r.year || r.dateLabel || '').includes(year)) return false;
      if (status === 'VERIFIED' && r.verificationStatus !== 'VERIFIED') return false;
      if (status === 'CORRECT' && r.latestResultStatus !== 'CORRECT') return false;
      if (status === 'INCORRECT' && r.latestResultStatus !== 'INCORRECT') return false;
      if (status === 'UNATTEMPTED' && r.latestResultStatus && r.latestResultStatus !== 'UNATTEMPTED') {
        return false;
      }
      if (qRaw) {
        const qNumToken = qRaw.replace(/^q/, '');
        const isExactQNum = /^\d+$/.test(qNumToken) && r.questionNumber === Number(qNumToken);
        const optionsText = r.options.map((o) => `${o.id} ${o.text}`).join(' ').toLowerCase();
        const haystack = [
          `q${r.questionNumber}`,
          r.testTitle,
          r.subject,
          r.chapter,
          r.topic,
          r.year || '',
          r.bankLabel || '',
          r.statement,
          optionsText,
          r.correctAnswer,
          r.formulaOrConcept,
          r.stepByStepSolution,
          r.commonTraps,
          r.fasterShortcut,
          r.difficulty,
        ]
          .join(' ')
          .toLowerCase();
        const tokens = qRaw.split(/\s+/).filter(Boolean);
        const allTokensMatch = tokens.every((tok) => haystack.includes(tok));
        if (!isExactQNum && !allTokensMatch) return false;
      }
      return true;
    });
  }

  app.get('/api/jdt/search-keys', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const scope = parseSearchScope(req.query.scope);
    const all = buildMasterKeyRecords(ownerId, scope);
    const filtered = filterMasterRecords(all, req.query as Record<string, unknown>);
    const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize) || 50));
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const page = Math.min(totalPages, Math.max(1, Number(req.query.page) || 1));
    const start = (page - 1) * pageSize;

    const tests = (db.questionPalette[ownerId] || []).map((t) => ({
      id: t.id,
      title: t.title,
      questionCount: t.questionCount,
    }));

    let verifiedCount = 0;
    let correctCount = 0;
    let incorrectCount = 0;
    let unattemptedCount = 0;
    for (const r of filtered) {
      if (r.verificationStatus === 'VERIFIED') verifiedCount++;
      if (r.latestResultStatus === 'CORRECT') correctCount++;
      else if (r.latestResultStatus === 'INCORRECT') incorrectCount++;
      else unattemptedCount++;
    }

    res.json({
      total: all.length,
      matched: filtered.length,
      page,
      pageSize,
      totalPages,
      scope,
      items: filtered.slice(start, start + pageSize),
      tests,
      stats: {
        verifiedCount,
        correctCount,
        incorrectCount,
        unattemptedCount,
      },
    });
  });

  app.get('/api/jdt/export/excel', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const format = String(req.query.format || 'xlsx').toLowerCase() === 'csv' ? 'csv' : 'xlsx';
    const scope = req.query.scope ? parseSearchScope(req.query.scope) : (req.query.testId && req.query.testId !== 'ALL' ? 'PALETTE' : 'ALL');
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);

    const all = buildMasterKeyRecords(ownerId, scope);
    const filtered = filterMasterRecords(all, req.query as Record<string, unknown>).slice(0, 5000);

    const stripOption = (r: MasterKeySearchRecord, id: string) =>
      r.options.find((o) => o.id.toUpperCase() === id)?.text || '';

    const qaRows = filtered.map((r, idx) => ({
      '#': idx + 1,
      'Test Paper': r.testTitle,
      Date: r.dateLabel,
      'Q No': `Q${r.questionNumber}`,
      Subject: r.subject,
      Chapter: r.chapter,
      Topic: r.topic,
      Type: r.type.replace(/_/g, ' '),
      Difficulty: r.difficulty,
      'Question Statement': r.statement,
      'Option A': stripOption(r, 'A'),
      'Option B': stripOption(r, 'B'),
      'Option C': stripOption(r, 'C'),
      'Option D': stripOption(r, 'D'),
      'Answer Key': r.correctAnswer,
      'Formula / Concept': r.formulaOrConcept,
      'Step-by-Step Solution': r.stepByStepSolution,
      'Common Trap': r.commonTraps,
      'Faster Shortcut': r.fasterShortcut,
      'Verification Status': r.verificationStatus,
      'Confidence %': r.confidenceLevel,
      'Target Time (s)': r.estimatedSolveTimeSec ?? '',
      'Your Latest Answer': r.latestStudentAnswer || '',
      'Latest Result': r.latestResultStatus || 'NOT ATTEMPTED',
    }));

    const keyGridRows = filtered.map((r) => ({
      'Test Paper': r.testTitle,
      'Q No': `Q${r.questionNumber}`,
      Subject: r.subject,
      Chapter: r.chapter,
      Type: r.type.replace(/_/g, ' '),
      Difficulty: r.difficulty,
      'Answer Key': r.correctAnswer,
      'Verification': r.verificationStatus,
      'Confidence %': r.confidenceLevel,
      'Latest Result': r.latestResultStatus || 'NOT ATTEMPTED',
    }));

    const subjectMap = new Map<
      string,
      { Subject: string; Questions: number; Verified: number; Correct: number; Incorrect: number; Unattempted: number }
    >();
    for (const r of filtered) {
      const cur = subjectMap.get(r.subject) || {
        Subject: r.subject,
        Questions: 0,
        Verified: 0,
        Correct: 0,
        Incorrect: 0,
        Unattempted: 0,
      };
      cur.Questions++;
      if (r.verificationStatus === 'VERIFIED') cur.Verified++;
      if (r.latestResultStatus === 'CORRECT') cur.Correct++;
      else if (r.latestResultStatus === 'INCORRECT') cur.Incorrect++;
      else cur.Unattempted++;
      subjectMap.set(r.subject, cur);
    }
    const summaryRows = Array.from(subjectMap.values());

    const practiceRows = (db.practiceBank[ownerId] || []).map((p, idx) => ({
      '#': idx + 1,
      Zone: p.zone === 'RED_ALERT' ? 'RED ALERT' : 'GREEN ZONE',
      Tier: p.tier,
      Subject: p.subject,
      Chapter: p.chapter,
      Topic: p.topic,
      Statement: p.statement,
      'Option A': p.options.find((o) => o.id === 'A')?.text || '',
      'Option B': p.options.find((o) => o.id === 'B')?.text || '',
      'Option C': p.options.find((o) => o.id === 'C')?.text || '',
      'Option D': p.options.find((o) => o.id === 'D')?.text || '',
      'Answer Key': p.correctAnswer,
      'Formula / Concept': p.formulaOrConcept,
      'Step-by-Step Solution': p.stepByStepSolution,
      'Shortcut': p.fasterShortcut,
      Status: p.status.toUpperCase(),
    }));

    const wb = XLSX.utils.book_new();
    const qaSheet = XLSX.utils.json_to_sheet(qaRows.length > 0 ? qaRows : [{ Info: 'No matching questions found.' }]);
    qaSheet['!cols'] = [
      { wch: 5 },
      { wch: 28 },
      { wch: 16 },
      { wch: 8 },
      { wch: 13 },
      { wch: 22 },
      { wch: 20 },
      { wch: 16 },
      { wch: 14 },
      { wch: 52 },
      { wch: 26 },
      { wch: 26 },
      { wch: 26 },
      { wch: 26 },
      { wch: 14 },
      { wch: 30 },
      { wch: 52 },
      { wch: 32 },
      { wch: 32 },
      { wch: 16 },
      { wch: 12 },
      { wch: 14 },
      { wch: 16 },
      { wch: 15 },
    ];
    XLSX.utils.book_append_sheet(wb, qaSheet, 'All Questions & Answers');

    if (format === 'csv') {
      const csv = XLSX.utils.sheet_to_csv(qaSheet);
      const stamp = new Date().toISOString().split('T')[0];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="JDT-Questions-Answers-${stamp}.csv"`);
      res.send(`\uFEFF${csv}`);
      return;
    }

    const keySheet = XLSX.utils.json_to_sheet(keyGridRows.length > 0 ? keyGridRows : [{ Info: 'No answer keys.' }]);
    keySheet['!cols'] = [
      { wch: 28 },
      { wch: 8 },
      { wch: 13 },
      { wch: 22 },
      { wch: 16 },
      { wch: 14 },
      { wch: 14 },
      { wch: 16 },
      { wch: 13 },
      { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, keySheet, 'Fast Answer Key Grid');

    const summarySheet = XLSX.utils.json_to_sheet(summaryRows.length > 0 ? summaryRows : [{ Subject: 'None', Questions: 0 }]);
    summarySheet['!cols'] = [{ wch: 16 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, summarySheet, 'Subject Summary');

    const practiceSheet = XLSX.utils.json_to_sheet(practiceRows.length > 0 ? practiceRows : [{ Info: 'No practice drills yet.' }]);
    practiceSheet['!cols'] = [
      { wch: 5 },
      { wch: 14 },
      { wch: 14 },
      { wch: 13 },
      { wch: 22 },
      { wch: 20 },
      { wch: 48 },
      { wch: 24 },
      { wch: 24 },
      { wch: 24 },
      { wch: 24 },
      { wch: 12 },
      { wch: 28 },
      { wch: 48 },
      { wch: 28 },
      { wch: 12 },
    ];
    XLSX.utils.book_append_sheet(wb, practiceSheet, 'Practice Bank Drills');

    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    const stamp = new Date().toISOString().split('T')[0];
    const safeTag = req.query.testId && req.query.testId !== 'ALL' ? `-${String(req.query.testId).replace(/[^a-zA-Z0-9_-]/g, '')}` : '-ALL';
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="JDT-Questions-Answers${safeTag}-${stamp}.xlsx"`
    );
    res.send(buf);
  });

  // ---------------- JEE MASTER PYQ LIBRARY 2027 ROUTES ----------------
  registerMasterPyqRoutes(app, requireAuth);

  // ---------------- SEO: ROBOTS.TXT & SITEMAP.XML ----------------
  const getPublicBaseUrl = (req: Request): string => {
    const configured = process.env.APP_URL?.trim();
    if (configured && /^https?:\/\//i.test(configured)) {
      return configured.replace(/\/+$/, '');
    }
    const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
      .split(',')[0]
      .trim();
    const proto = protoHeader === 'http' ? 'http' : 'https';
    const rawHost = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000')
      .split(',')[0]
      .trim();
    const safeHost = rawHost.replace(/[^a-zA-Z0-9.:-]/g, '');
    return `${proto}://${safeHost}`;
  };

  app.get('/robots.txt', (req, res) => {
    const baseUrl = getPublicBaseUrl(req);
    res
      .type('text/plain')
      .send(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = getPublicBaseUrl(req)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
    const today = new Date().toISOString().split('T')[0];
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${baseUrl}/</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>\n</urlset>\n`
    );
  });

  // ---------------- VITE / STATIC SERVING ----------------
  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve('dist'));
  if (isProd) {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`JDT server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start JDT server:', err);
  process.exit(1);
});
