import crypto from 'node:crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { ensureOwnerBuckets, loadDatabase, saveDatabase } from './db.ts';
import type {
  CompletenessStats,
  MasterPyqRecord,
  PyqExamType,
  PyqImageAsset,
  PyqSourceType,
  ShiftPaperSummary,
} from '../src/shared/pyqLibraryTypes.ts';
import type { DifficultyLevel, QuestionOption, QuestionType, Subject } from '../src/shared/jdtTypes.ts';

interface AuthedRequest extends Request {
  session?: { ownerId: string; name: string; email: string; isGuest: boolean; exp: number };
}

function makeFingerprint(subject: string, exam: string, year: string, statement: string): string {
  const norm = `${subject}|${exam}|${year}|${statement.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 200)}`;
  return crypto.createHash('sha1').update(norm).digest('hex').slice(0, 16);
}

function computeCompleteness(records: MasterPyqRecord[], dbLog: {
  totalDiscovered: number;
  missingPages: string[];
  failedRecords: Array<{ id: string; source: string; reason: string; rawSnippet?: string; occurredAt: string }>;
}): CompletenessStats {
  const years = new Set<string>();
  const chapters = new Set<string>();
  const shifts = new Set<string>();
  const papers = new Set<string>();

  const bySubject: Record<Subject, number> = { Physics: 0, Chemistry: 0, Mathematics: 0 };
  const byExam: Record<PyqExamType, number> = { 'JEE Main': 0, 'JEE Advanced': 0 };

  let withOfficialAnswer = 0;
  let withWebsiteExplanation = 0;
  let withAiSolution = 0;
  let needsVerification = 0;

  for (const r of records) {
    if (r.year) years.add(r.year);
    if (r.chapter) chapters.add(r.chapter);
    if (r.shift) shifts.add(r.shift);
    if (r.paper) papers.add(r.paper);
    if (r.subject in bySubject) bySubject[r.subject]++;
    if (r.exam in byExam) byExam[r.exam]++;
    if (r.officialAnswer && r.officialAnswer.trim()) withOfficialAnswer++;
    if (r.websiteExplanation && r.websiteExplanation.trim()) withWebsiteExplanation++;
    if (r.aiSolution && r.aiSolution.trim()) withAiSolution++;
    if (r.verificationStatus !== 'VERIFIED') needsVerification++;
  }

  const totalExtracted = records.length;
  const totalDiscovered = Math.max(dbLog.totalDiscovered || 0, totalExtracted);

  return {
    totalDiscovered,
    totalExtracted,
    withOfficialAnswer,
    withWebsiteExplanation,
    withAiSolution,
    needsVerification,
    missingPagesCount: dbLog.missingPages.length,
    missingPages: dbLog.missingPages,
    failedRecordsCount: dbLog.failedRecords.length,
    failedRecords: dbLog.failedRecords.slice(0, 50),
    // Never claim complete until every discovered record is processed & verified with zero missing/failed items
    allCollectedClaimAllowed:
      totalExtracted > 0 &&
      totalExtracted >= totalDiscovered &&
      dbLog.missingPages.length === 0 &&
      dbLog.failedRecords.length === 0 &&
      needsVerification === 0,
    bySubject,
    byExam,
    availableYears: Array.from(years).sort((a, b) => b.localeCompare(a)),
    availableChapters: Array.from(chapters).sort((a, b) => a.localeCompare(b)),
    availableShifts: Array.from(shifts).sort((a, b) => a.localeCompare(b)),
    availablePapers: Array.from(papers).sort((a, b) => a.localeCompare(b)),
  };
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

export function registerMasterPyqRoutes(
  app: Express,
  requireAuth: (req: AuthedRequest, res: Response, next: NextFunction) => void
): void {
  // GET /api/pyq/library — Full 8-filter search + dynamic Completeness Tracker
  app.get('/api/pyq/library', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const all = db.masterPyqLibrary![ownerId];
    const log = db.pyqAuditLog![ownerId];

    const exam = String(req.query.exam || 'ALL');
    const year = String(req.query.year || 'ALL');
    const subject = String(req.query.subject || 'ALL');
    const chapter = String(req.query.chapter || 'ALL');
    const shift = String(req.query.shift || 'ALL');
    const paper = String(req.query.paper || 'ALL');
    const difficulty = String(req.query.difficulty || 'ALL');
    const questionType = String(req.query.questionType || 'ALL');
    const q = String(req.query.q || '').trim().toLowerCase();

    let items = all;
    if (exam !== 'ALL') items = items.filter((r) => r.exam === exam);
    if (year !== 'ALL') items = items.filter((r) => r.year === year);
    if (subject !== 'ALL') items = items.filter((r) => r.subject === subject);
    if (chapter !== 'ALL') items = items.filter((r) => r.chapter.toLowerCase() === chapter.toLowerCase());
    if (shift !== 'ALL') items = items.filter((r) => (r.shift || '') === shift);
    if (paper !== 'ALL') items = items.filter((r) => (r.paper || '') === paper);
    if (difficulty !== 'ALL') items = items.filter((r) => r.difficulty === difficulty);
    if (questionType !== 'ALL') items = items.filter((r) => r.questionType === questionType);
    if (q) {
      items = items.filter((r) => {
        const hay = `${r.statement} ${r.chapter} ${r.topic || ''} ${r.subject} ${r.year} ${r.shift || ''} ${r.paper || ''} ${r.officialAnswer || ''} ${r.aiAnswer || ''}`.toLowerCase();
        return hay.includes(q);
      });
    }

    const total = items.length;
    const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize) || 25));
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, Number(req.query.page) || 1));
    const start = (page - 1) * pageSize;

    res.json({
      questions: items.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      totalPages,
      completeness: computeCompleteness(all, log),
    });
  });

  // GET /api/pyq/shift-papers — Dedicated Shift-Wise Papers view
  app.get('/api/pyq/shift-papers', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const all = db.masterPyqLibrary![ownerId];

    const groups = new Map<string, ShiftPaperSummary>();
    for (const q of all) {
      const key = `${q.exam}::${q.year}::${q.examDate || ''}::${q.shift || 'General'}::${q.paper || 'Paper 1'}`;
      let g = groups.get(key);
      if (!g) {
        g = {
          key,
          exam: q.exam,
          year: q.year,
          examDate: q.examDate,
          shift: q.shift || 'General',
          paper: q.paper || 'Paper 1',
          sourceFileName: q.sourceFileName,
          sourceUrl: q.sourceUrl,
          totalQuestions: 0,
          withOfficialAnswer: 0,
          withAiSolution: 0,
          subjects: { Physics: 0, Chemistry: 0, Mathematics: 0 },
          questions: [],
        };
        groups.set(key, g);
      }
      g.totalQuestions++;
      if (q.officialAnswer && q.officialAnswer.trim()) g.withOfficialAnswer++;
      if (q.aiSolution && q.aiSolution.trim()) g.withAiSolution++;
      if (q.subject in g.subjects) g.subjects[q.subject]++;
      g.questions.push(q);
    }

    const papers = Array.from(groups.values()).sort((a, b) => b.year.localeCompare(a.year));
    res.json({ papers });
  });

  // POST /api/pyq/import — Authorized Import Workflow (JSON/CSV/Manual + Images)
  app.post('/api/pyq/import', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const lib = db.masterPyqLibrary![ownerId];
    const log = db.pyqAuditLog![ownerId];

    const rawRecords = Array.isArray(req.body?.records) ? req.body.records : [];
    const sourceLabel: PyqSourceType =
      req.body?.source === 'ExamSIDE Reference' || req.body?.source === 'Official PDF Upload'
        ? req.body.source
        : 'Authorized JSON/CSV Import';

    if (rawRecords.length === 0) {
      res.status(400).json({ error: 'Provide at least one question record to import.' });
      return;
    }

    const existingFps = new Set(lib.map((r) => r.fingerprint));
    let imported = 0;
    let duplicates = 0;
    let failed = 0;

    for (let i = 0; i < rawRecords.length; i++) {
      const item = rawRecords[i] as Record<string, unknown>;
      const statement = String(item.statement || '').trim();
      const subjectRaw = String(item.subject || 'Physics').trim();
      const subject: Subject =
        subjectRaw === 'Chemistry' || subjectRaw === 'Mathematics' ? subjectRaw : 'Physics';
      const exam: PyqExamType =
        String(item.exam || '').toLowerCase().includes('adv') ? 'JEE Advanced' : 'JEE Main';
      const year = String(item.year || '').match(/\d{4}/)?.[0] || String(new Date().getFullYear());

      if (statement.length < 5) {
        failed++;
        log.failedRecords.unshift({
          id: `fail-${crypto.randomUUID().slice(0, 8)}`,
          source: sourceLabel,
          reason: `Row ${i + 1}: missing or too short question statement.`,
          rawSnippet: JSON.stringify(item).slice(0, 120),
          occurredAt: new Date().toISOString(),
        });
        continue;
      }

      const fp = makeFingerprint(subject, exam, year, statement);
      if (existingFps.has(fp)) {
        duplicates++;
        continue;
      }
      existingFps.add(fp);

      const options: QuestionOption[] = Array.isArray(item.options)
        ? item.options
            .map((o: unknown, idx: number) => {
              if (typeof o === 'string') {
                return { id: String.fromCharCode(65 + idx), text: o.trim() };
              }
              const obj = o as { id?: string; text?: string };
              return { id: String(obj.id || String.fromCharCode(65 + idx)).toUpperCase(), text: String(obj.text || '').trim() };
            })
            .filter((o) => o.text.length > 0)
        : [];

      const images: PyqImageAsset[] = Array.isArray(item.images)
        ? item.images
            .filter((img: unknown) => {
              const obj = img as { dataUrl?: string };
              return typeof obj?.dataUrl === 'string' && obj.dataUrl.startsWith('data:image/');
            })
            .map((img: unknown) => {
              const obj = img as PyqImageAsset;
              return { dataUrl: obj.dataUrl, description: obj.description, pageNumber: obj.pageNumber };
            })
        : [];

      const officialAnswer = item.officialAnswer ? String(item.officialAnswer).trim() : undefined;
      const record: MasterPyqRecord = {
        id: `pyq-${fp}`,
        fingerprint: fp,
        exam,
        year,
        examDate: item.examDate ? String(item.examDate).trim() : undefined,
        shift: item.shift ? String(item.shift).trim() : undefined,
        paper: item.paper ? String(item.paper).trim() : 'Paper 1',
        questionNumber: Number(item.questionNumber) || lib.length + 1,
        subject,
        chapter: String(item.chapter || 'General').trim(),
        topic: item.topic ? String(item.topic).trim() : undefined,
        questionType: (item.questionType as QuestionType) || (options.length >= 2 ? 'SINGLE_MCQ' : 'NUMERICAL'),
        difficulty: (item.difficulty as DifficultyLevel) || (exam === 'JEE Advanced' ? 'JEE Advanced' : 'JEE Main'),
        statement,
        options,
        numericalRequirements: item.numericalRequirements ? String(item.numericalRequirements).trim() : undefined,
        images,
        source: sourceLabel,
        sourceFileName: item.sourceFileName ? String(item.sourceFileName).trim() : undefined,
        sourceUrl: item.sourceUrl ? String(item.sourceUrl).trim() : undefined,
        officialAnswer,
        websiteExplanation: item.websiteExplanation ? String(item.websiteExplanation).trim() : undefined,
        verificationStatus: officialAnswer ? 'VERIFIED' : 'NEEDS_VERIFICATION',
        importedAt: new Date().toISOString(),
      };

      lib.unshift(record);
      imported++;
    }

    log.totalDiscovered = Math.max(log.totalDiscovered + imported + failed, lib.length);
    log.lastUpdated = new Date().toISOString();
    saveDatabase(db);

    res.json({
      imported,
      duplicates,
      failed,
      completeness: computeCompleteness(lib, log),
    });
  });

  // POST /api/pyq/:id/generate-ai-solution — Independently labelled Gemini solution (NEVER overwrites officialAnswer)
  app.post('/api/pyq/:id/generate-ai-solution', requireAuth, async (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const record = db.masterPyqLibrary![ownerId].find((r) => r.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'PYQ record not found.' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const optionsText = record.options.length
      ? record.options.map((o) => `(${o.id}) ${o.text}`).join('\n')
      : 'Numerical / Integer question';

    const prompt = `You are a senior JEE Physics/Chemistry/Mathematics faculty member. Solve this question carefully and independently. Return ONLY valid JSON with keys: "aiAnswer", "aiFormulas", "aiConcept", "aiSolution". Use clear LaTeX math inside $...$ where helpful.

Subject: ${record.subject}
Chapter: ${record.chapter}
Exam: ${record.exam} (${record.year})
Question:
${record.statement}

Options:
${optionsText}`;

    try {
      const response = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        input: prompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              aiAnswer: { type: 'string' },
              aiFormulas: { type: 'string' },
              aiConcept: { type: 'string' },
              aiSolution: { type: 'string' },
            },
            required: ['aiAnswer', 'aiFormulas', 'aiConcept', 'aiSolution'],
          },
        },
      });

      const rawResp = response as unknown as {
        output?: { text?: string };
        outputs?: Array<{ text?: string }>;
        output_text?: string;
      };
      const outText =
        typeof rawResp.output_text === 'string' && rawResp.output_text.trim()
          ? rawResp.output_text
          : typeof rawResp.output?.text === 'string'
            ? rawResp.output.text
            : Array.isArray(rawResp.outputs)
              ? rawResp.outputs.map((o) => o.text || '').join('')
              : '';

      const parsed = JSON.parse(outText) as {
        aiAnswer?: string;
        aiFormulas?: string;
        aiConcept?: string;
        aiSolution?: string;
      };

      // Strictly keep AI fields separate from officialAnswer!
      record.aiAnswer = String(parsed.aiAnswer || '').trim();
      record.aiFormulas = String(parsed.aiFormulas || '').trim();
      record.aiConcept = String(parsed.aiConcept || '').trim();
      record.aiSolution = String(parsed.aiSolution || '').trim();
      record.aiModel = 'gemini-4-hydrogen';
      record.aiGeneratedAt = new Date().toISOString();
      saveDatabase(db);

      res.json({ record });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Gemini AI solution generation failed.',
      });
    }
  });

  // POST /api/pyq/:id/verify — User confirms official answer
  app.post('/api/pyq/:id/verify', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    const record = db.masterPyqLibrary![ownerId].find((r) => r.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'PYQ record not found.' });
      return;
    }
    const officialAnswer = String(req.body?.officialAnswer || '').trim();
    if (officialAnswer) {
      record.officialAnswer = officialAnswer;
      record.verificationStatus = 'VERIFIED';
    } else if (req.body?.status === 'NEEDS_VERIFICATION' || req.body?.status === 'VERIFIED') {
      record.verificationStatus = req.body.status;
    }
    saveDatabase(db);
    res.json({ record });
  });

  // DELETE /api/pyq/:id
  app.delete('/api/pyq/:id', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    db.masterPyqLibrary![ownerId] = db.masterPyqLibrary![ownerId].filter((r) => r.id !== req.params.id);
    saveDatabase(db);
    res.json({ deleted: true });
  });

  // DELETE /api/jdt/palette/clear-all — Wipe Question Palette clean
  app.delete('/api/jdt/palette/clear-all', requireAuth, (req: AuthedRequest, res) => {
    const ownerId = req.session!.ownerId;
    const db = loadDatabase();
    ensureOwnerBuckets(db, ownerId);
    db.questionPalette[ownerId] = [];
    saveDatabase(db);
    res.json({ cleared: true });
  });
}
