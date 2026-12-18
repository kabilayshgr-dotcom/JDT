import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AnswerKeyRecord,
  BankQuestion,
  ConceptTrackerItem,
  ExamAttempt,
  ExtractionJob,
  PageAuditReport,
  PaletteQuestionPublic,
  PaletteTestDetail,
  PracticeQuestion,
} from '../src/shared/jdtTypes.ts';
import type { MasterPyqRecord, PyqAuditLog } from '../src/shared/pyqLibraryTypes.ts';
import { createSeedDatabase } from './seedData.ts';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  salt: string;
  createdAt: string;
}

export interface CachedPageExtraction {
  fingerprint: string;
  questions: Array<Omit<PaletteQuestionPublic, 'id' | 'testId'>>;
  audit: PageAuditReport;
  cachedAt: string;
}

export interface JdtDatabase {
  version: number;
  users: UserAccount[];
  questionPalette: Record<string, PaletteTestDetail[]>; // keyed by ownerId
  privateAnswerKeys: Record<string, Record<string, AnswerKeyRecord>>; // ownerId -> questionId -> AnswerKeyRecord
  questionBank: Record<string, BankQuestion[]>; // keyed by ownerId
  practiceBank: Record<string, PracticeQuestion[]>; // keyed by ownerId
  attempts: Record<string, ExamAttempt[]>; // keyed by ownerId
  concepts: Record<string, ConceptTrackerItem[]>; // keyed by ownerId
  extractionJobs: Record<string, ExtractionJob[]>; // keyed by ownerId
  masterPyqLibrary?: Record<string, MasterPyqRecord[]>; // keyed by ownerId
  pyqAuditLog?: Record<string, PyqAuditLog>; // keyed by ownerId
  answerKeyCache?: Record<string, AnswerKeyRecord>; // fingerprint -> verified AnswerKeyRecord template
  pageExtractionCache?: Record<string, CachedPageExtraction>; // fingerprint -> extracted questions + audit
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'jdt-database.json');
const BACKUP_PATH = path.join(DATA_DIR, 'jdt-database.backup.json');

let dbCache: JdtDatabase | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function loadDatabase(): JdtDatabase {
  if (dbCache) return dbCache;
  ensureDataDir();

  const tryRead = (filePath: string): JdtDatabase | null => {
    try {
      if (!fs.existsSync(filePath)) return null;
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as JdtDatabase;
      if (parsed && typeof parsed === 'object' && parsed.questionPalette) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  };

  let loaded = tryRead(DB_PATH) ?? tryRead(BACKUP_PATH);
  if (!loaded) {
    loaded = createSeedDatabase();
    dbCache = loaded;
    saveDatabase(loaded);
  } else {
    dbCache = loaded;
  }
  return dbCache;
}

export function saveDatabase(db: JdtDatabase): void {
  ensureDataDir();
  dbCache = db;
  const serialized = JSON.stringify(db, null, 2);

  // Rolling backup of previous valid database
  if (fs.existsSync(DB_PATH)) {
    try {
      fs.copyFileSync(DB_PATH, BACKUP_PATH);
    } catch {
      // Ignore backup copy failure if primary is fresh
    }
  }

  const tmpPath = path.join(DATA_DIR, `jdt-database.${process.pid}.tmp`);
  fs.writeFileSync(tmpPath, serialized, 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function ensureOwnerBuckets(db: JdtDatabase, ownerId: string): void {
  if (!db.questionPalette[ownerId]) db.questionPalette[ownerId] = [];
  if (!db.privateAnswerKeys[ownerId]) db.privateAnswerKeys[ownerId] = {};
  if (!db.questionBank[ownerId]) db.questionBank[ownerId] = [];
  if (!db.practiceBank[ownerId]) db.practiceBank[ownerId] = [];
  if (!db.attempts[ownerId]) db.attempts[ownerId] = [];
  if (!db.concepts[ownerId]) db.concepts[ownerId] = [];
  if (!db.extractionJobs[ownerId]) db.extractionJobs[ownerId] = [];
  if (!db.masterPyqLibrary) db.masterPyqLibrary = {};
  if (!db.masterPyqLibrary[ownerId]) db.masterPyqLibrary[ownerId] = [];
  if (!db.pyqAuditLog) db.pyqAuditLog = {};
  if (!db.pyqAuditLog[ownerId]) {
    db.pyqAuditLog[ownerId] = {
      totalDiscovered: 0,
      missingPages: [],
      failedRecords: [],
      lastUpdated: new Date().toISOString(),
    };
  }
  if (!db.answerKeyCache) db.answerKeyCache = {};
  if (!db.pageExtractionCache) db.pageExtractionCache = {};
}

export function createBackupSnapshot(): { backupCreatedAt: string; sizeBytes: number } {
  const db = loadDatabase();
  saveDatabase(db);
  const stats = fs.statSync(BACKUP_PATH);
  return {
    backupCreatedAt: new Date().toISOString(),
    sizeBytes: stats.size,
  };
}

export function restoreFromBackup(): boolean {
  if (!fs.existsSync(BACKUP_PATH)) return false;
  try {
    const raw = fs.readFileSync(BACKUP_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as JdtDatabase;
    if (!parsed || !parsed.questionPalette) return false;
    dbCache = parsed;
    fs.copyFileSync(BACKUP_PATH, DB_PATH);
    return true;
  } catch {
    return false;
  }
}
