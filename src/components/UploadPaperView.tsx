import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Cpu,
  Edit3,
  FileText,
  FileUp,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  Loader2,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { mergeCrossPageContinuations } from '../shared/extractionHelpers';
import type {
  AnswerKeyRecord,
  ExamConfig,
  ExtractionJob,
  ExtractionMode,
  PageAuditReport,
  PaletteQuestionPublic,
  PaletteTestSummary,
  Subject,
} from '../shared/jdtTypes';
import { jdtApi } from '../utils/apiClient';
import {
  cropDiagramFromPage,
  streamFilesToPages,
  validateQuestionPaperFiles,
  type RenderedPagePayload,
} from '../utils/pdfProcessor';
import { MathText } from './MathText';

interface UploadPaperViewProps {
  onPaperCreated: (test: PaletteTestSummary) => void;
  onStartExam: (testId: string) => void;
  onOpenShiftPapers?: () => void;
}

type BatchItemStatus = 'queued' | 'rendering' | 'extracting' | 'solving' | 'done' | 'error';

interface BatchQueueItem {
  id: string;
  file: File;
  title: string;
  status: BatchItemStatus;
  completedPages: number;
  totalPages: number;
  extractedCount: number;
  solvedCount: number;
  message: string;
  error?: string;
  createdTest?: PaletteTestSummary;
}

function cleanTitleFromFileName(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || 'Uploaded JEE Paper';
}

export const UploadPaperView: React.FC<UploadPaperViewProps> = ({
  onPaperCreated,
  onStartExam,
  onOpenShiftPapers,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadMode, setUploadMode] = useState<'single' | 'batch'>('single');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [batchQueue, setBatchQueue] = useState<BatchQueueItem[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchFinished, setBatchFinished] = useState(false);
  const [testTitle, setTestTitle] = useState(
    `${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })} – Daily JEE Paper`
  );
  const [config, setConfig] = useState<ExamConfig>({
    durationMinutes: 60,
    totalMarks: 100,
    positiveMarks: 4,
    negativeMarks: 1,
    partialMarking: true,
    subjects: ['Physics', 'Chemistry', 'Mathematics'],
  });

  const [extractionMode, setExtractionMode] = useState<ExtractionMode>('turbo');
  const [autoGenerateKey, setAutoGenerateKey] = useState(true);
  const [phase, setPhase] = useState<'setup' | 'extracting' | 'verify' | 'solving' | 'done'>('setup');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [renderedPages, setRenderedPages] = useState<RenderedPagePayload[]>([]);
  const [currentJob, setCurrentJob] = useState<ExtractionJob | null>(null);
  const [pageAudits, setPageAudits] = useState<PageAuditReport[]>([]);
  const [failedPageNumbers, setFailedPageNumbers] = useState<number[]>([]);
  const [extractedQuestions, setExtractedQuestions] = useState<PaletteQuestionPublic[]>([]);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [createdTest, setCreatedTest] = useState<PaletteTestSummary | null>(null);
  const [savedJobs, setSavedJobs] = useState<ExtractionJob[]>([]);

  const [preSolvedInfo, setPreSolvedInfo] = useState<{ ready: number; total: number }>({
    ready: 0,
    total: 0,
  });
  const [solveProgress, setSolveProgress] = useState<{
    solvedCount: number;
    totalCount: number;
    elapsedMs: number;
  } | null>(null);
  const [lastPipelineMs, setLastPipelineMs] = useState<number | null>(null);
  const [studySheetItems, setStudySheetItems] = useState<
    Array<{ question: PaletteQuestionPublic; answerKey: AnswerKeyRecord | null }>
  >([]);
  const [showStudySheet, setShowStudySheet] = useState(false);
  const [loadingStudySheet, setLoadingStudySheet] = useState(false);

  useEffect(() => {
    jdtApi
      .getExtractionJobs()
      .then((res) => setSavedJobs(Array.isArray(res?.jobs) ? res.jobs : []))
      .catch(() => {});
  }, []);

  // Poll speculative pre-solved answer-key readiness while user inspects extracted questions
  useEffect(() => {
    if (phase !== 'verify' || !currentJob) return;
    let active = true;
    const poll = async () => {
      try {
        const info = await jdtApi.getExtractionReadyKeys(currentJob.id);
        if (!active) return;
        setPreSolvedInfo({ ready: info.readyCount, total: info.totalQuestions });
      } catch {
        // ignore transient polling error
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 700);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [phase, currentJob]);

  const toggleSubject = (subj: Subject) => {
    setConfig((prev) => {
      const exists = prev.subjects.includes(subj);
      const next = exists ? prev.subjects.filter((s) => s !== subj) : [...prev.subjects, subj];
      return { ...prev, subjects: next.length > 0 ? next : [subj] };
    });
  };

  const handleFilesChosen = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const arr = Array.from(files);
    const err = validateQuestionPaperFiles(arr);
    if (err) {
      setErrorMessage(err);
      return;
    }
    setErrorMessage(null);

    const pdfCount = arr.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    ).length;

    // Auto-switch to Batch Upload mode when user picks 2+ PDFs at once
    if (uploadMode === 'batch' || pdfCount >= 2) {
      setUploadMode('batch');
      setBatchFinished(false);
      setBatchQueue((prev) => {
        const existingKeys = new Set(prev.map((i) => `${i.file.name}:${i.file.size}`));
        const additions: BatchQueueItem[] = arr
          .filter((f) => !existingKeys.has(`${f.name}:${f.size}`))
          .map((f, idx) => ({
            id: `batch-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
            file: f,
            title: cleanTitleFromFileName(f.name),
            status: 'queued',
            completedPages: 0,
            totalPages: 0,
            extractedCount: 0,
            solvedCount: 0,
            message: 'Ready to process',
          }));
        return [...prev, ...additions];
      });
      return;
    }

    setSelectedFiles(arr);
  };

  const updateBatchItem = (id: string, patch: Partial<BatchQueueItem>) => {
    setBatchQueue((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeBatchItem = (id: string) => {
    setBatchQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const processSingleBatchItem = async (item: BatchQueueItem) => {
    updateBatchItem(item.id, {
      status: 'rendering',
      error: undefined,
      completedPages: 0,
      extractedCount: 0,
      solvedCount: 0,
      message: 'Rendering PDF pages...',
    });

    const allQuestions: PaletteQuestionPublic[] = [];
    let completedCount = 0;
    let totalPageCount = 1;
    let activeJob: ExtractionJob | null = null;
    let jobPromise: Promise<ExtractionJob> | null = null;
    const pageTasks: Promise<void>[] = [];
    let failedPages = 0;
    let lastPageError: string | null = null;

    const MAX_IN_FLIGHT = 6;
    let inFlight = 0;
    const waitQueue: Array<() => void> = [];
    const acquireSlot = () =>
      inFlight < MAX_IN_FLIGHT
        ? Promise.resolve().then(() => {
            inFlight++;
          })
        : new Promise<void>((resolve) => {
            waitQueue.push(() => {
              inFlight++;
              resolve();
            });
          });
    const releaseSlot = () => {
      inFlight--;
      const next = waitQueue.shift();
      if (next) next();
    };

    const pages = await streamFilesToPages([item.file], {
      onProgress: (msg) => updateBatchItem(item.id, { message: msg }),
      onTotalPages: (total) => {
        totalPageCount = Math.max(1, total);
        updateBatchItem(item.id, { totalPages: totalPageCount, status: 'extracting' });
        jobPromise = jdtApi
          .startExtraction({
            title: item.title.trim() || cleanTitleFromFileName(item.file.name),
            sourceFileName: item.file.name,
            totalPages: totalPageCount,
            config,
          })
          .then(({ job }) => {
            activeJob = job;
            return job;
          });
      },
      onPageReady: (page) => {
        const task = (async () => {
          const job = activeJob ?? (await jobPromise!);
          await acquireSlot();
          try {
            const pageResult = await extractSinglePageWithEnrichment(job.id, page);
            allQuestions.push(...pageResult.questions);
          } catch (err) {
            failedPages++;
            lastPageError = err instanceof Error ? err.message : `Page ${page.pageNumber} failed.`;
          } finally {
            releaseSlot();
            completedCount++;
            updateBatchItem(item.id, {
              completedPages: completedCount,
              extractedCount: allQuestions.length,
              message: `Extracted ${completedCount}/${totalPageCount} pages · ${allQuestions.length} Qs`,
            });
          }
        })();
        pageTasks.push(task);
      },
    });

    await Promise.all(pageTasks);

    if (pages.length === 0 || !activeJob) {
      throw new Error('Could not render any pages from this PDF.');
    }
    if (allQuestions.length === 0) {
      throw new Error(lastPageError || 'No questions were extracted from this file.');
    }

    const sortedQuestions = [...allQuestions].sort((a, b) => a.pageNumber - b.pageNumber);
    const mergedQuestions = mergeCrossPageContinuations(sortedQuestions);

    updateBatchItem(item.id, {
      status: 'solving',
      extractedCount: mergedQuestions.length,
      message: `Generating & verifying ${mergedQuestions.length} answer keys...`,
    });

    const diagramPageNums = new Set(
      mergedQuestions.filter((q) => Boolean(q.diagram)).map((q) => q.pageNumber)
    );
    const pageImages: Record<string, string> = {};
    for (const p of pages) {
      if (diagramPageNums.has(p.pageNumber)) {
        pageImages[String(p.pageNumber)] = p.imageBase64;
      }
    }

    const res = await jdtApi.finalizeExtractionStream(
      {
        jobId: (activeJob as ExtractionJob).id,
        questions: mergedQuestions,
        pageImages,
        mode: extractionMode,
      },
      (progress) => {
        updateBatchItem(item.id, {
          solvedCount: progress.solvedCount,
          message: `Solved ${progress.solvedCount}/${progress.totalCount} keys...`,
        });
      }
    );

    const partialWarn = failedPages > 0 ? ` (${failedPages} page(s) skipped)` : '';
    updateBatchItem(item.id, {
      status: 'done',
      extractedCount: res.test.questionCount,
      solvedCount: res.test.questionCount,
      createdTest: res.test,
      message: `Saved ${res.test.questionCount} questions & keys${partialWarn}`,
    });
    onPaperCreated(res.test);
  };

  const runBatchExtractionPipeline = async (onlyFailed = false) => {
    const targets = batchQueue.filter((item) =>
      onlyFailed ? item.status === 'error' : item.status === 'queued' || item.status === 'error'
    );
    if (targets.length === 0) return;

    setErrorMessage(null);
    setBatchRunning(true);
    setBatchFinished(false);

    // Run sequentially (1 PDF at a time, parallel pages inside each PDF) for reliability
    for (const item of targets) {
      try {
        await processSingleBatchItem(item);
      } catch (err) {
        updateBatchItem(item.id, {
          status: 'error',
          error: err instanceof Error ? err.message : 'Extraction failed for this PDF.',
          message: 'Failed',
        });
      }
    }

    setBatchRunning(false);
    setBatchFinished(true);
  };

  const extractSinglePageWithEnrichment = async (
    jobId: string,
    page: RenderedPagePayload,
    previousIncompleteQuestion?: string
  ): Promise<{
    questions: PaletteQuestionPublic[];
    audit: PageAuditReport;
    job: ExtractionJob;
    preCachedKeysCount?: number;
  }> => {
    const res = await jdtApi.processExtractionPage({
      jobId,
      pageNumber: page.pageNumber,
      imageBase64: page.imageBase64,
      mimeType: page.mimeType,
      pdfText: page.pdfText,
      previousIncompleteQuestion,
      mode: extractionMode,
    });

    const rawQuestions = Array.isArray(res?.questions) ? res.questions : [];
    const enriched = await Promise.all(
      rawQuestions.map(async (q) => {
        const safeOptions = Array.isArray(q?.options) ? q.options : [];
        if (q?.diagram?.boundingBox) {
          const cropped = await cropDiagramFromPage(page.imageBase64, q.diagram.boundingBox);
          if (cropped) {
            return { ...q, options: safeOptions, diagram: { ...q.diagram, dataUrl: cropped } };
          }
        }
        if (q?.diagram && !q.diagram.dataUrl) {
          return {
            ...q,
            options: safeOptions,
            diagram: { ...q.diagram, dataUrl: page.imageBase64 },
          };
        }
        return { ...q, options: safeOptions };
      })
    );

    const safeAudit: PageAuditReport = res?.audit || {
      pageNumber: page.pageNumber,
      detectedQuestionsCount: enriched.length,
      extractedQuestionsCount: enriched.length,
      questionNumbersDetected: enriched.map((q) => q.questionNumber),
      missingQuestionNumbers: [],
      duplicateQuestionNumbers: [],
      missingOptionsCount: 0,
      missingDiagramsCount: 0,
      unreadableWarnings: [],
      status: 'COMPLETE',
    };

    return {
      questions: enriched,
      audit: {
        ...safeAudit,
        missingQuestionNumbers: Array.isArray(safeAudit.missingQuestionNumbers)
          ? safeAudit.missingQuestionNumbers
          : [],
        unreadableWarnings: Array.isArray(safeAudit.unreadableWarnings)
          ? safeAudit.unreadableWarnings
          : [],
      },
      job: res.job,
      preCachedKeysCount: res.preCachedKeysCount,
    };
  };

  const finalizeQuestionsWithStream = async (
    jobObj: ExtractionJob,
    questionsList: PaletteQuestionPublic[],
    pagesList: RenderedPagePayload[],
    pipelineStartMs: number
  ) => {
    setPhase('solving');
    setSolveProgress({ solvedCount: 0, totalCount: questionsList.length, elapsedMs: 0 });
    setStatusMessage(
      extractionMode === 'turbo'
        ? `Finalizing instant verified Answer Keys & Study Support for ${questionsList.length} questions...`
        : `Running Deep 5-Round Verification for all ${questionsList.length} questions...`
    );

    const diagramPageNums = new Set(
      questionsList.filter((q) => Boolean(q.diagram)).map((q) => q.pageNumber)
    );
    const pageImages: Record<string, string> = {};
    for (const p of pagesList) {
      if (diagramPageNums.has(p.pageNumber)) {
        pageImages[String(p.pageNumber)] = p.imageBase64;
      }
    }

    const res = await jdtApi.finalizeExtractionStream(
      {
        jobId: jobObj.id,
        questions: questionsList,
        pageImages,
        mode: extractionMode,
      },
      (progress) => {
        setSolveProgress({
          solvedCount: progress.solvedCount,
          totalCount: progress.totalCount,
          elapsedMs: progress.elapsedMs,
        });
      }
    );

    setLastPipelineMs(res.elapsedMs ?? Date.now() - pipelineStartMs);
    setCreatedTest(res.test);
    setShowStudySheet(false);
    setStudySheetItems([]);
    setPhase('done');
    setStatusMessage('');
    setSolveProgress(null);
    onPaperCreated(res.test);
  };

  const runExtractionPipeline = async () => {
    const err = validateQuestionPaperFiles(selectedFiles);
    if (err) {
      setErrorMessage(err);
      return;
    }
    if (!testTitle.trim()) {
      setErrorMessage('Please enter an examination title.');
      return;
    }

    const pipelineStart = performance.now();
    setErrorMessage(null);
    setPhase('extracting');
    setPageAudits([]);
    setFailedPageNumbers([]);
    setExtractedQuestions([]);
    setPreSolvedInfo({ ready: 0, total: 0 });
    setStudySheetItems([]);
    setShowStudySheet(false);

    try {
      const allQuestions: PaletteQuestionPublic[] = [];
      const audits: PageAuditReport[] = [];
      const failedPages: number[] = [];
      const renderedMap = new Map<number, RenderedPagePayload>();
      let lastErrorMsg: string | null = null;
      let completedCount = 0;
      let activeJob: ExtractionJob | null = null;
      let jobPromise: Promise<ExtractionJob> | null = null;
      const pageTasks: Promise<void>[] = [];
      let totalPageCount = 1;

      // Turbo semaphore of 10 concurrent page extractions started immediately as each PDF page renders
      const MAX_IN_FLIGHT = 10;
      let inFlight = 0;
      const waitQueue: Array<() => void> = [];
      const acquireSlot = () =>
        inFlight < MAX_IN_FLIGHT
          ? Promise.resolve().then(() => {
              inFlight++;
            })
          : new Promise<void>((resolve) => {
              waitQueue.push(() => {
                inFlight++;
                resolve();
              });
            });
      const releaseSlot = () => {
        inFlight--;
        const next = waitQueue.shift();
        if (next) next();
      };

      const pages = await streamFilesToPages(selectedFiles, {
        onProgress: (msg) => setStatusMessage(msg),
        onTotalPages: (total) => {
          totalPageCount = Math.max(1, total);
          jobPromise = jdtApi
            .startExtraction({
              title: testTitle.trim(),
              sourceFileName: selectedFiles.map((f) => f.name).join(', '),
              totalPages: totalPageCount,
              config,
            })
            .then(({ job }) => {
              activeJob = job;
              setCurrentJob(job);
              return job;
            });
        },
        onPageReady: (page) => {
          renderedMap.set(page.pageNumber, page);
          const task = (async () => {
            const job = activeJob ?? (await jobPromise!);
            await acquireSlot();
            try {
              setStatusMessage(
                `Streaming AI Extraction & Speculative Key Solving: Page ${page.pageNumber} of ${totalPageCount}...`
              );
              const pageResult = await extractSinglePageWithEnrichment(job.id, page);
              allQuestions.push(...pageResult.questions);
              audits.push(pageResult.audit);
              setCurrentJob(pageResult.job);
              if (typeof pageResult.preCachedKeysCount === 'number') {
                setPreSolvedInfo({
                  ready: pageResult.preCachedKeysCount,
                  total: allQuestions.length,
                });
              }
            } catch (pageErr) {
              failedPages.push(page.pageNumber);
              lastErrorMsg =
                pageErr instanceof Error
                  ? pageErr.message
                  : `Page ${page.pageNumber} extraction failed.`;
              audits.push({
                pageNumber: page.pageNumber,
                detectedQuestionsCount: 0,
                extractedQuestionsCount: 0,
                questionNumbersDetected: [],
                missingQuestionNumbers: [],
                duplicateQuestionNumbers: [],
                missingOptionsCount: 0,
                missingDiagramsCount: 0,
                unreadableWarnings: [lastErrorMsg],
                status: 'INCOMPLETE',
              });
            } finally {
              releaseSlot();
              completedCount++;
              const sortedAudits = [...audits].sort((a, b) => a.pageNumber - b.pageNumber);
              const sortedQuestions = [...allQuestions].sort(
                (a, b) => a.pageNumber - b.pageNumber
              );
              setPageAudits(sortedAudits);
              const mergedSoFar = mergeCrossPageContinuations(sortedQuestions);
              setExtractedQuestions(mergedSoFar);
              setStatusMessage(
                `Extracted ${completedCount}/${totalPageCount} page(s) · ${mergedSoFar.length} questions captured...`
              );
            }
          })();
          pageTasks.push(task);
        },
      });

      await Promise.all(pageTasks);
      setRenderedPages(pages);

      if (pages.length === 0 || !activeJob) {
        throw new Error('No pages could be rendered from the selected file(s).');
      }

      const sortedAllQuestions = [...allQuestions].sort((a, b) => a.pageNumber - b.pageNumber);
      const sortedAudits = [...audits].sort((a, b) => a.pageNumber - b.pageNumber);
      setPageAudits(sortedAudits);

      const incompleteOrFailed = sortedAudits
        .filter((a) => a.status !== 'COMPLETE')
        .map((a) => a.pageNumber);
      const failedUnique = Array.from(new Set([...failedPages, ...incompleteOrFailed]));
      setFailedPageNumbers(failedUnique);

      if (failedPages.length === pages.length) {
        setErrorMessage(lastErrorMsg || 'Question paper extraction failed on all pages.');
        setPhase('setup');
        return;
      }

      if (failedPages.length > 0 && lastErrorMsg) {
        setErrorMessage(
          `Pages [${failedPages.join(', ')}] encountered an error: ${lastErrorMsg}. You can retry those failed pages below without losing already-extracted questions.`
        );
      }

      const mergedQuestions = mergeCrossPageContinuations(sortedAllQuestions);
      setExtractedQuestions(mergedQuestions);

      if (autoGenerateKey && failedPages.length === 0 && mergedQuestions.length > 0) {
        await finalizeQuestionsWithStream(activeJob, mergedQuestions, pages, pipelineStart);
        return;
      }

      setPhase('verify');
      setStatusMessage('');
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : 'Question paper extraction failed.');
      setPhase('setup');
    }
  };

  const handleRetryFailedPages = async () => {
    if (!currentJob || failedPageNumbers.length === 0 || renderedPages.length === 0) return;
    setErrorMessage(null);
    setPhase('extracting');

    const stillFailed: number[] = [];
    let updatedQuestions = [...extractedQuestions];
    let updatedAudits = [...pageAudits];
    let lastErr: string | null = null;

    setStatusMessage(`Retrying Page(s) ${failedPageNumbers.join(', ')} in parallel...`);
    await Promise.all(
      failedPageNumbers.map(async (pNum) => {
        const page = renderedPages.find((p) => p.pageNumber === pNum);
        if (!page) return;
        try {
          const res = await extractSinglePageWithEnrichment(currentJob.id, page);
          updatedQuestions = updatedQuestions
            .filter((q) => q.pageNumber !== pNum)
            .concat(res.questions);
          updatedAudits = updatedAudits.filter((a) => a.pageNumber !== pNum).concat(res.audit);
          setCurrentJob(res.job);
          if (res.audit.status !== 'COMPLETE') {
            stillFailed.push(pNum);
          }
        } catch (e) {
          stillFailed.push(pNum);
          lastErr = e instanceof Error ? e.message : `Retry failed on Page ${pNum}.`;
        }
      })
    );

    updatedQuestions.sort((a, b) => a.pageNumber - b.pageNumber);
    updatedAudits.sort((a, b) => a.pageNumber - b.pageNumber);
    setFailedPageNumbers(stillFailed.sort((a, b) => a - b));
    setPageAudits(updatedAudits);
    setExtractedQuestions(mergeCrossPageContinuations(updatedQuestions));
    if (stillFailed.length > 0 && lastErr) {
      setErrorMessage(lastErr);
    }
    setPhase('verify');
    setStatusMessage('');
  };

  const handleResumeJob = (job: ExtractionJob) => {
    const pagesList = Array.isArray(job?.pages) ? job.pages : [];
    const questions = pagesList.flatMap((p) =>
      Array.isArray(p?.questions)
        ? p.questions.map((q) => ({ ...q, options: Array.isArray(q?.options) ? q.options : [] }))
        : []
    );
    const audits = pagesList
      .filter((p) => Boolean(p?.audit))
      .map((p) => ({
        ...p.audit!,
        missingQuestionNumbers: Array.isArray(p.audit?.missingQuestionNumbers)
          ? p.audit!.missingQuestionNumbers
          : [],
        unreadableWarnings: Array.isArray(p.audit?.unreadableWarnings)
          ? p.audit!.unreadableWarnings
          : [],
      }));
    setCurrentJob(job);
    setExtractedQuestions(mergeCrossPageContinuations(questions));
    setPageAudits(audits);
    setFailedPageNumbers(pagesList.filter((p) => p.status === 'error').map((p) => p.pageNumber));
    setTestTitle(job.title);
    setPhase('verify');
  };

  const updateQuestionField = (
    id: string,
    patch: Partial<PaletteQuestionPublic>
  ) => {
    setExtractedQuestions((prev) =>
      prev.map((q) => (q.id === id ? { ...q, ...patch } : q))
    );
  };

  const handleGenerateKeysAndSave = async () => {
    if (!currentJob || extractedQuestions.length === 0) return;
    setErrorMessage(null);
    try {
      await finalizeQuestionsWithStream(
        currentJob,
        extractedQuestions,
        renderedPages,
        performance.now()
      );
    } catch (e) {
      setErrorMessage(
        e instanceof Error
          ? e.message
          : 'Failed to generate and verify internal answer keys.'
      );
      setSolveProgress(null);
      setPhase('verify');
    }
  };

  const handleToggleStudySheet = async () => {
    if (!createdTest) return;
    if (showStudySheet) {
      setShowStudySheet(false);
      return;
    }
    if (studySheetItems.length > 0) {
      setShowStudySheet(true);
      return;
    }
    setLoadingStudySheet(true);
    try {
      const sheet = await jdtApi.getStudySheet(createdTest.id);
      setStudySheetItems(sheet.items);
      setShowStudySheet(true);
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : 'Unable to load study answer sheet.');
    } finally {
      setLoadingStudySheet(false);
    }
  };

  const totalDetected = pageAudits.reduce((s, a) => s + (Number(a?.detectedQuestionsCount) || 0), 0);
  const totalExtracted = extractedQuestions.length;
  const totalMissing = pageAudits.reduce(
    (s, a) => s + (Array.isArray(a?.missingQuestionNumbers) ? a.missingQuestionNumbers.length : 0),
    0
  );
  const auditAllComplete =
    pageAudits.length > 0 &&
    failedPageNumbers.length === 0 &&
    pageAudits.every((a) => a.status === 'COMPLETE') &&
    totalMissing === 0;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="jdt-glass rounded-3xl p-6 border-2 border-violet-200/80 dark:border-violet-500/40 jdt-glow-violet">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="jdt-block-title jdt-text-glow text-2xl sm:text-3xl text-slate-900 dark:text-white">
              UPLOAD QUESTION PAPER
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1 max-w-2xl font-medium">
              Upload ONLY your question paper (PDF, scanned PDF, JPG, JPEG, PNG, or multiple page images).
              Never upload an answer key — JDT automatically extracts every page, audits counts,
              and generates a 5-round verified internal answer key.
            </p>
          </div>
          <div className="jdt-block-title flex items-center gap-2 text-xs text-teal-800 dark:text-emerald-300 bg-teal-50 dark:bg-emerald-950/80 px-4 py-2.5 rounded-xl border border-teal-300 dark:border-emerald-500/50 jdt-glow-emerald">
            <ShieldCheck className="w-4 h-4" />
            AUTO ANSWER KEY
          </div>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 dark:bg-rose-950/80 border border-rose-300 dark:border-rose-500/50 p-4 flex items-start gap-3 text-rose-900 dark:text-rose-200"
        >
          <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="text-sm sm:text-base font-medium">{errorMessage}</div>
        </div>
      )}

      {/* PHASE 1: SETUP & UPLOAD */}
      {phase === 'setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 jdt-glass rounded-3xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="jdt-block-title text-lg sm:text-xl text-slate-900 dark:text-white">
                1. SELECT QUESTION PAPER FILES
              </h2>
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-700 text-xs">
                <button
                  type="button"
                  disabled={batchRunning}
                  onClick={() => setUploadMode('single')}
                  className={`px-3 py-1.5 rounded-lg font-medium transition ${
                    uploadMode === 'single'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Single Paper
                </button>
                <button
                  type="button"
                  disabled={batchRunning}
                  onClick={() => setUploadMode('batch')}
                  className={`px-3 py-1.5 rounded-lg font-medium transition ${
                    uploadMode === 'batch'
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Batch PDFs (10+)
                </button>
              </div>
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!batchRunning) handleFilesChosen(e.dataTransfer.files);
              }}
              className="rounded-2xl border-2 border-dashed border-sky-400 dark:border-cyan-500/60 bg-gradient-to-br from-sky-50/80 via-white to-violet-50/80 dark:from-sky-950/50 dark:via-slate-900/70 dark:to-violet-950/50 p-8 text-center space-y-3"
            >
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-sky-500 to-violet-500 text-white flex items-center justify-center mx-auto jdt-glow-sky">
                <FileUp className="w-7 h-7" />
              </div>
              <div>
                <p className="jdt-block-title text-lg text-slate-900 dark:text-white">
                  {uploadMode === 'batch'
                    ? 'DROP 10+ PDF PAPERS HERE AT ONCE'
                    : 'DROP PDF OR PAPER IMAGES HERE'}
                </p>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
                  {uploadMode === 'batch'
                    ? 'Each PDF is extracted separately into its own shift paper, answer key, Question Bank & Master PYQ Library'
                    : 'Select 2+ PDFs to automatically start Batch Queue mode (up to 35 MB per file)'}
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,image/jpeg,image/jpg,image/png,image/webp"
                onChange={(e) => {
                  handleFilesChosen(e.target.files);
                  e.target.value = '';
                }}
                className="sr-only"
                id="jdt-paper-upload"
              />
              <button
                type="button"
                disabled={batchRunning}
                onClick={() => fileInputRef.current?.click()}
                className="jdt-block-btn px-6 py-3 rounded-xl bg-white dark:bg-slate-900 border-2 border-sky-400 dark:border-cyan-500/60 text-sky-700 dark:text-cyan-300 text-sm hover:bg-sky-50 dark:hover:bg-slate-800 min-h-[44px] disabled:opacity-50"
              >
                {uploadMode === 'batch' ? 'ADD PDF FILES TO QUEUE' : 'BROWSE FILES'}
              </button>
            </div>

            {uploadMode === 'single' && selectedFiles.length > 0 && (
              <div className="space-y-2">
                <div className="jdt-block-title text-xs text-slate-600 dark:text-slate-300">
                  SELECTED FILES ({selectedFiles.length})
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {selectedFiles.map((f, idx) => (
                    <div
                      key={`${f.name}-${idx}`}
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-sm"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {f.name.toLowerCase().endsWith('.pdf') ? (
                          <FileText className="w-4 h-4 text-rose-500 shrink-0" />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-sky-500 shrink-0" />
                        )}
                        <span className="truncate font-semibold text-slate-800 dark:text-slate-100">{f.name}</span>
                      </span>
                      <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400 shrink-0 ml-2">
                        {(f.size / 1024 / 1024).toFixed(2)} MB
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {uploadMode === 'batch' && batchQueue.length > 0 && (() => {
              const doneCount = batchQueue.filter((i) => i.status === 'done').length;
              const errorCount = batchQueue.filter((i) => i.status === 'error').length;
              const totalQs = batchQueue.reduce(
                (acc, i) => acc + (i.status === 'done' ? i.extractedCount : 0),
                0
              );
              const pct = Math.round(((doneCount + errorCount) / batchQueue.length) * 100);
              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="jdt-block-title text-slate-700 dark:text-cyan-300">
                      BATCH QUEUE ({doneCount}/{batchQueue.length} DONE · {totalQs} QUESTIONS)
                    </span>
                    {!batchRunning && (
                      <button
                        type="button"
                        onClick={() => {
                          setBatchQueue([]);
                          setBatchFinished(false);
                        }}
                        className="text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-300"
                      >
                        Clear Queue
                      </button>
                    )}
                  </div>

                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-sky-500 via-emerald-500 to-violet-500 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {batchQueue.map((item) => (
                      <div
                        key={item.id}
                        className={`p-3 rounded-xl border text-xs sm:text-sm space-y-2 ${
                          item.status === 'done'
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700/60'
                            : item.status === 'error'
                              ? 'bg-rose-50/70 dark:bg-rose-950/35 border-rose-300 dark:border-rose-700/60'
                              : item.status === 'queued'
                                ? 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                                : 'bg-sky-50/80 dark:bg-sky-950/40 border-sky-300 dark:border-cyan-500/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            {item.status === 'done' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            ) : item.status === 'error' ? (
                              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                            ) : item.status === 'queued' ? (
                              <FileText className="w-4 h-4 text-sky-500 shrink-0" />
                            ) : (
                              <Loader2 className="w-4 h-4 text-sky-600 dark:text-cyan-300 animate-spin shrink-0" />
                            )}
                            <input
                              type="text"
                              value={item.title}
                              disabled={batchRunning || item.status === 'done'}
                              aria-label={`Paper title for ${item.file.name}`}
                              onChange={(e) => updateBatchItem(item.id, { title: e.target.value })}
                              className="min-w-0 flex-1 bg-transparent border-b border-transparent focus:border-sky-500 focus:outline-none font-medium text-slate-900 dark:text-white truncate"
                            />
                          </div>
                          <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                            {(item.file.size / 1024 / 1024).toFixed(2)} MB
                          </span>
                          {!batchRunning && item.status !== 'done' && (
                            <button
                              type="button"
                              aria-label={`Remove ${item.file.name}`}
                              onClick={() => removeBatchItem(item.id)}
                              className="p-1 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                          <span className="truncate">
                            {item.error ? item.error : item.message}
                          </span>
                          {item.createdTest && (
                            <button
                              type="button"
                              onClick={() => onStartExam(item.createdTest!.id)}
                              className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-medium hover:underline shrink-0"
                            >
                              <PlayCircle className="w-3.5 h-3.5" />
                              Open Exam
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {batchFinished && onOpenShiftPapers && doneCount > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700/60 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
                      <span>
                        Batch complete: <strong>{doneCount}</strong> PDF(s) saved ({totalQs} questions) into Shift-Wise Papers &amp; Master PYQ Library.
                      </span>
                      <button
                        type="button"
                        onClick={onOpenShiftPapers}
                        className="jdt-block-btn px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs hover:bg-emerald-500"
                      >
                        VIEW SHIFT-WISE PAPERS
                      </button>
                    </div>
                  )}

                  {!batchRunning && errorCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void runBatchExtractionPipeline(true)}
                      className="jdt-block-btn w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs sm:text-sm"
                    >
                      RETRY {errorCount} FAILED PDF(S)
                    </button>
                  )}
                </div>
              );
            })()}

            {uploadMode === 'batch' ? (
              <button
                type="button"
                onClick={() => void runBatchExtractionPipeline(false)}
                disabled={
                  batchRunning ||
                  batchQueue.filter((i) => i.status === 'queued' || i.status === 'error').length === 0
                }
                className="jdt-block-btn w-full py-4 rounded-xl bg-gradient-to-r from-sky-500 via-violet-500 to-fuchsia-500 text-white text-sm sm:text-base jdt-glow-btn disabled:opacity-50 disabled:cursor-not-allowed min-h-[50px]"
              >
                {batchRunning
                  ? `PROCESSING BATCH (${batchQueue.filter((i) => i.status === 'done' || i.status === 'error').length}/${batchQueue.length})...`
                  : `EXTRACT ALL ${batchQueue.filter((i) => i.status === 'queued' || i.status === 'error').length} PDF(S) INTO LIBRARY`}
              </button>
            ) : (
              <button
                type="button"
                onClick={runExtractionPipeline}
                disabled={selectedFiles.length === 0}
                className="jdt-block-btn w-full py-4 rounded-xl bg-gradient-to-r from-sky-500 via-violet-500 to-fuchsia-500 text-white text-sm sm:text-base jdt-glow-btn disabled:opacity-50 disabled:cursor-not-allowed min-h-[50px]"
              >
                {autoGenerateKey
                  ? 'EXTRACT & GENERATE ANSWER KEY'
                  : 'EXTRACT & AUDIT QUESTION PAPER'}
              </button>
            )}
          </div>

          {/* Custom Exam Settings */}
          <div className="lg:col-span-5 jdt-glass rounded-3xl p-6 space-y-4">
            <h2 className="jdt-block-title text-lg sm:text-xl text-slate-900 dark:text-white">
              2. EXAM CONFIGURATION
            </h2>

            <div className="space-y-1.5">
              <label htmlFor="jdt-test-title" className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                Examination Title
              </label>
              <input
                id="jdt-test-title"
                type="text"
                value={testTitle}
                onChange={(e) => setTestTitle(e.target.value)}
                className="jdt-glow-input w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm sm:text-base text-slate-900 dark:text-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="jdt-duration" className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                  Duration (min)
                </label>
                <input
                  id="jdt-duration"
                  type="number"
                  min={5}
                  max={240}
                  value={config.durationMinutes}
                  onChange={(e) =>
                    setConfig((p) => ({ ...p, durationMinutes: Number(e.target.value) || 60 }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm sm:text-base font-mono-tabular"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="jdt-total-marks" className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                  Target Total Marks
                </label>
                <input
                  id="jdt-total-marks"
                  type="number"
                  min={4}
                  value={config.totalMarks}
                  onChange={(e) =>
                    setConfig((p) => ({ ...p, totalMarks: Number(e.target.value) || 100 }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm sm:text-base font-mono-tabular"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="jdt-pos-marks" className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                  Positive Marks (+)
                </label>
                <input
                  id="jdt-pos-marks"
                  type="number"
                  min={1}
                  value={config.positiveMarks}
                  onChange={(e) =>
                    setConfig((p) => ({ ...p, positiveMarks: Number(e.target.value) || 4 }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm sm:text-base font-mono-tabular"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="jdt-neg-marks" className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                  Negative Marks (-)
                </label>
                <input
                  id="jdt-neg-marks"
                  type="number"
                  min={0}
                  step={0.5}
                  value={config.negativeMarks}
                  onChange={(e) =>
                    setConfig((p) => ({ ...p, negativeMarks: Number(e.target.value) || 0 }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm sm:text-base font-mono-tabular"
                />
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">Subjects Included</span>
              <div className="flex flex-wrap gap-2">
                {(['Physics', 'Chemistry', 'Mathematics'] as Subject[]).map((subj) => {
                  const active = config.subjects.includes(subj);
                  return (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => toggleSubject(subj)}
                      className={`jdt-block-btn px-4 py-2 rounded-xl text-xs sm:text-sm border transition min-h-[40px] ${
                        active
                          ? subj === 'Physics'
                            ? 'bg-sky-600 text-white border-sky-500 jdt-glow-sky'
                            : subj === 'Chemistry'
                              ? 'bg-emerald-600 text-white border-emerald-500 jdt-glow-emerald'
                              : 'bg-violet-600 text-white border-violet-500 jdt-glow-violet'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {subj}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <span className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                Extraction &amp; Key Speed Engine
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setExtractionMode('turbo')}
                  className={`p-3 rounded-xl border-2 text-left transition ${
                    extractionMode === 'turbo'
                      ? 'bg-sky-50 dark:bg-sky-950/80 border-sky-500 dark:border-cyan-400 text-sky-950 dark:text-cyan-100 jdt-glow-sky'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <div className="jdt-block-title text-xs flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-sky-600 dark:text-cyan-400" />
                    TURBO MODE
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Sub-second pre-solve + escalation
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setExtractionMode('deep')}
                  className={`p-3 rounded-xl border-2 text-left transition ${
                    extractionMode === 'deep'
                      ? 'bg-violet-50 dark:bg-violet-950/80 border-violet-500 dark:border-violet-400 text-violet-950 dark:text-violet-100 jdt-glow-violet'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <div className="jdt-block-title text-xs flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                    DEEP VERIFY
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Full 5-round reasoning on all items
                  </div>
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={autoGenerateKey}
                onChange={(e) => setAutoGenerateKey(e.target.checked)}
                className="w-4 h-4 rounded accent-sky-600"
              />
              Auto-generate Answer Key &amp; Study Sheet immediately (1-Click)
            </label>

            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={config.partialMarking}
                onChange={(e) => setConfig((p) => ({ ...p, partialMarking: e.target.checked }))}
                className="w-4 h-4 rounded accent-violet-600"
              />
              Enable JEE Advanced partial marking for Multiple-Correct MCQs
            </label>

            {savedJobs.length > 0 && (
              <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
                <div className="jdt-block-title text-xs text-slate-500 dark:text-slate-400">
                  RESUMABLE EXTRACTION JOBS
                </div>
                {savedJobs.slice(0, 2).map((job) => (
                  <div
                    key={job.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-xs sm:text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">{job.title}</div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {job.completedPages}/{job.totalPages} pages · {job.status}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleResumeJob(job)}
                      className="jdt-block-btn px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0 text-xs"
                    >
                      <RefreshCw className="w-3.5 h-3.5 inline mr-1" />
                      OPEN
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PHASE 2: EXTRACTING PROGRESS */}
      {(phase === 'extracting' || phase === 'solving') && (
        <div className="jdt-glass rounded-3xl p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-sky-500 to-violet-600 text-white flex items-center justify-center mx-auto jdt-glow-violet">
            {phase === 'extracting' ? (
              <Loader2 className="w-8 h-8 animate-spin" />
            ) : (
              <Cpu className="w-8 h-8 animate-pulse" />
            )}
          </div>
          <div className="space-y-1.5">
            <h2 className="jdt-block-title text-2xl text-slate-900 dark:text-white">
              {phase === 'extracting'
                ? 'STREAMING PARALLEL EXTRACTION'
                : 'GENERATING VERIFIED ANSWER KEYS'}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-xl mx-auto">{statusMessage}</p>
            {phase === 'solving' && solveProgress && solveProgress.totalCount > 0 && (
              <div className="max-w-md mx-auto pt-2 space-y-1.5">
                <div className="flex justify-between text-xs sm:text-sm font-mono-tabular font-bold text-slate-700 dark:text-cyan-300">
                  <span>
                    {solveProgress.solvedCount}/{solveProgress.totalCount} keys verified
                  </span>
                  <span>{(solveProgress.elapsedMs / 1000).toFixed(2)}s</span>
                </div>
                <div className="h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-200"
                    style={{
                      width: `${Math.min(100, Math.round((solveProgress.solvedCount / solveProgress.totalCount) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {pageAudits.length > 0 && (
            <div className="max-w-2xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left pt-2">
              {pageAudits.map((a) => (
                <div
                  key={a.pageNumber}
                  className={`p-3 rounded-xl border text-xs sm:text-sm ${
                    a.status === 'COMPLETE'
                      ? 'bg-emerald-50 dark:bg-emerald-950/80 border-emerald-300 dark:border-emerald-500/50 text-emerald-900 dark:text-emerald-200'
                      : 'bg-amber-50 dark:bg-amber-950/80 border-amber-300 dark:border-amber-500/50 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  <div className="font-bold">
                    PAGE {a.pageNumber}: {a.extractedQuestionsCount}/{a.detectedQuestionsCount} questions extracted
                  </div>
                  <div className="mt-0.5">Status: {a.status}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PHASE 3: PAGE-BY-PAGE AUDIT REPORT + QUESTION VERIFICATION */}
      {phase === 'verify' && (
        <div className="space-y-5">
          {/* Page-by-Page Audit Report */}
          <div className="jdt-glass rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="jdt-block-title text-xl text-slate-900 dark:text-white">
                  EXTRACTION AUDIT REPORT
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                  Detected: <strong className="font-mono-tabular">{totalDetected}</strong> · Extracted:{' '}
                  <strong className="font-mono-tabular">{totalExtracted}</strong> · Missing:{' '}
                  <strong className="font-mono-tabular">{totalMissing}</strong> · Status:{' '}
                  <strong className={auditAllComplete ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                    {auditAllComplete ? 'COMPLETE' : 'INCOMPLETE — REVIEW FLAGGED'}
                  </strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {failedPageNumbers.length > 0 && renderedPages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleRetryFailedPages}
                    className="jdt-block-btn inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-amber-500 text-white text-xs sm:text-sm hover:bg-amber-600 min-h-[44px]"
                  >
                    <RefreshCw className="w-4 h-4" />
                    RETRY PAGES ({failedPageNumbers.join(', ')})
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleGenerateKeysAndSave}
                  disabled={extractedQuestions.length === 0}
                  className="jdt-block-btn jdt-glow-emerald inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs sm:text-sm hover:brightness-110 disabled:opacity-50 min-h-[44px]"
                >
                  <Sparkles className="w-4 h-4" />
                  {preSolvedInfo.total > 0 && preSolvedInfo.ready > 0
                    ? `GENERATE KEY (${preSolvedInfo.ready}/${preSolvedInfo.total} READY)`
                    : 'GENERATE KEY & ENTER STUDY MODE'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {pageAudits.map((a) => {
                const missingList = Array.isArray(a?.missingQuestionNumbers)
                  ? a.missingQuestionNumbers
                  : [];
                const warningList = Array.isArray(a?.unreadableWarnings)
                  ? a.unreadableWarnings
                  : [];
                return (
                  <div
                    key={a.pageNumber}
                    className={`p-3.5 rounded-2xl border text-xs sm:text-sm space-y-1 ${
                      a.status === 'COMPLETE'
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/75 border-emerald-300 dark:border-emerald-500/50 text-emerald-950 dark:text-emerald-200'
                        : 'bg-amber-50/90 dark:bg-amber-950/75 border-amber-300 dark:border-amber-500/50 text-amber-950 dark:text-amber-200'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>PAGE {a.pageNumber}</span>
                      <span>{a.status}</span>
                    </div>
                    <div className="font-mono-tabular">
                      {a.extractedQuestionsCount}/{a.detectedQuestionsCount} extracted
                    </div>
                    {missingList.length > 0 && (
                      <div className="text-rose-700 dark:text-rose-300 font-semibold">
                        Missing Q#: {missingList.join(', ')}
                      </div>
                    )}
                    {warningList.length > 0 && (
                      <div className="text-amber-800 dark:text-amber-300">{warningList[0]}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Extracted Questions Verification List */}
          <div className="space-y-3">
            <h3 className="jdt-block-title text-lg text-slate-900 dark:text-white">
              VERIFY EXTRACTED QUESTIONS ({extractedQuestions.length})
            </h3>
            {extractedQuestions.map((q) => {
              const isEditing = editingQuestionId === q.id;
              const safeOptions = Array.isArray(q?.options) ? q.options : [];
              return (
                <div
                  key={q.id}
                  className="jdt-glass rounded-2xl p-5 space-y-3 border border-slate-200/80 dark:border-cyan-500/25"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-1.5">
                      <span className="font-mono-tabular text-slate-900 dark:text-cyan-300 font-extrabold">
                        Q{q.questionNumber}
                      </span>
                      <span>·</span>
                      <span
                        className={
                          q.subject === 'Physics'
                            ? 'text-sky-700 dark:text-sky-300'
                            : q.subject === 'Chemistry'
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-violet-700 dark:text-violet-300'
                        }
                      >
                        {q.subject}
                      </span>
                      <span>·</span>
                      <span>{q.chapter}</span>
                      <span>·</span>
                      <span>{q.type}</span>
                      <span>·</span>
                      <span>Page {q.pageNumber}</span>
                      {q.keyConcepts && q.keyConcepts.length > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-cyan-200 border border-indigo-200 dark:border-indigo-500/40">
                          {q.keyConcepts.join(' · ')}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingQuestionId(isEditing ? null : q.id)}
                      className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-indigo-700 dark:text-cyan-300 hover:underline"
                    >
                      <Edit3 className="w-4 h-4" />
                      {isEditing ? 'Done Editing' : 'Edit Question'}
                    </button>
                  </div>

                  {isEditing ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          aria-label={`Subject for question ${q.questionNumber}`}
                          value={q.subject}
                          onChange={(e) =>
                            updateQuestionField(q.id, { subject: e.target.value as Subject })
                          }
                          className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-xs sm:text-sm font-semibold"
                        >
                          <option value="Physics">Physics</option>
                          <option value="Chemistry">Chemistry</option>
                          <option value="Mathematics">Mathematics</option>
                        </select>
                        <input
                          aria-label={`Chapter for question ${q.questionNumber}`}
                          value={q.chapter}
                          onChange={(e) => updateQuestionField(q.id, { chapter: e.target.value })}
                          className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-xs sm:text-sm"
                        />
                        <input
                          aria-label={`Topic for question ${q.questionNumber}`}
                          value={q.topic}
                          onChange={(e) => updateQuestionField(q.id, { topic: e.target.value })}
                          className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-xs sm:text-sm"
                        />
                      </div>
                      <textarea
                        rows={3}
                        aria-label={`Statement for question ${q.questionNumber}`}
                        value={q.statement}
                        onChange={(e) => updateQuestionField(q.id, { statement: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm sm:text-base"
                      />
                    </div>
                  ) : (
                    <>
                      <div className="text-sm sm:text-base text-slate-900 dark:text-white leading-relaxed whitespace-pre-line">
                        <MathText text={q.statement} />
                      </div>
                      {q.diagram && (
                        <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/60 border border-sky-200/70 dark:border-cyan-500/40 space-y-2">
                          <div className="text-xs sm:text-sm font-semibold text-sky-800 dark:text-cyan-200">
                            Preserved Diagram: {q.diagram.description}
                          </div>
                          {q.diagram.dataUrl && (
                            <img
                              src={q.diagram.dataUrl}
                              alt={`Question ${q.questionNumber} diagram`}
                              className="max-h-56 rounded-lg border border-sky-200 bg-white"
                              referrerPolicy="no-referrer"
                            />
                          )}
                        </div>
                      )}
                      {safeOptions.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          {safeOptions.map((opt) => (
                            <div
                              key={opt.id}
                              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100"
                            >
                              <strong className="mr-1.5">({opt.id})</strong>
                              <MathText text={opt.text} />
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PHASE 4: DONE + STUDY SHEET */}
      {phase === 'done' && createdTest && (
        <div className="space-y-5">
          <div className="jdt-glass rounded-3xl p-8 border-2 border-emerald-300 dark:border-emerald-500/50 jdt-glow-emerald space-y-5 text-center">
            <div className="w-16 h-16 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <div className="space-y-1.5">
              <h2 className="jdt-block-title text-2xl sm:text-3xl text-slate-900 dark:text-white">
                STUDY MODE &amp; VERIFIED KEY READY
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-xl mx-auto">
                <strong className="text-slate-900 dark:text-white">{createdTest.title}</strong> ({createdTest.questionCount} questions) has been
                solved and verified with option-by-option explanations, shortcuts, and trap alerts.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 text-xs sm:text-sm font-bold">
              <span className="px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-500/50 text-emerald-800 dark:text-emerald-200">
                Verified: {createdTest.verificationSummary.verified}
              </span>
              <span className="px-4 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-500/50 text-amber-800 dark:text-amber-200">
                Flagged:{' '}
                {createdTest.verificationSummary.needsReview +
                  createdTest.verificationSummary.ambiguous}
              </span>
              <span className="px-4 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/80 border border-sky-300 dark:border-cyan-500/50 text-sky-800 dark:text-cyan-200">
                Audit: {createdTest.auditSummary.status}
              </span>
              {(createdTest.keyGenerationTimeMs ?? lastPipelineMs) != null && (
                <span className="px-4 py-2 rounded-xl bg-violet-50 dark:bg-violet-950/80 border border-violet-300 dark:border-violet-500/50 text-violet-800 dark:text-violet-200 font-mono-tabular">
                  Speed:{' '}
                  {((createdTest.keyGenerationTimeMs ?? lastPipelineMs ?? 0) / 1000).toFixed(2)}s
                </span>
              )}
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onStartExam(createdTest.id)}
                className="jdt-block-btn jdt-glow-emerald inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 text-white text-sm min-h-[46px]"
              >
                <PlayCircle className="w-5 h-5" />
                ENTER STUDY &amp; PRACTICE MODE
              </button>
              <button
                type="button"
                onClick={handleToggleStudySheet}
                disabled={loadingStudySheet}
                className="jdt-block-btn inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/80 border border-indigo-300 dark:border-cyan-500/50 text-indigo-800 dark:text-cyan-200 text-sm hover:bg-indigo-100 dark:hover:bg-indigo-900 min-h-[46px]"
              >
                {loadingStudySheet ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <BookOpen className="w-4 h-4" />
                )}
                {showStudySheet ? 'HIDE KEY SHEET' : 'VIEW KEY SHEET'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhase('setup');
                  setSelectedFiles([]);
                  setExtractedQuestions([]);
                  setPageAudits([]);
                  setFailedPageNumbers([]);
                  setCreatedTest(null);
                  setShowStudySheet(false);
                  setStudySheetItems([]);
                }}
                className="jdt-block-btn inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[46px]"
              >
                <Layers className="w-4 h-4" />
                UPLOAD ANOTHER
              </button>
            </div>
          </div>

          {showStudySheet && studySheetItems.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="jdt-block-title text-xl text-slate-900 dark:text-white">
                  STUDY SUPPORT KEY SHEET ({studySheetItems.length} QUESTIONS)
                </h3>
              </div>
              {studySheetItems.map(({ question: q, answerKey: ak }) => (
                <div
                  key={q.id}
                  className="jdt-glass rounded-2xl p-5 border border-slate-200/90 dark:border-cyan-500/25 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular text-slate-900 dark:text-cyan-300">Q{q.questionNumber}</span>
                      <span>·</span>
                      <span>{q.subject}</span>
                      <span>·</span>
                      <span>{q.chapter}</span>
                      {q.keyConcepts && q.keyConcepts.length > 0 && (
                        <span className="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-cyan-200 border border-indigo-200 dark:border-indigo-500/40">
                          {q.keyConcepts.join(' · ')}
                        </span>
                      )}
                    </div>
                    {ak && (
                      <div className="flex items-center gap-2 text-xs sm:text-sm font-mono-tabular font-bold">
                        <span className="px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-500/50 text-emerald-800 dark:text-emerald-200">
                          Answer: {ak.correctAnswer}
                        </span>
                        {ak.estimatedSolveTimeSec && (
                          <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                            Target: {ak.estimatedSolveTimeSec}s
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="text-base text-slate-900 dark:text-white">
                    <MathText text={q.statement} />
                  </div>
                  {ak && (
                    <div className="p-4 rounded-xl bg-slate-50/90 dark:bg-slate-950/85 border border-slate-200 dark:border-slate-700 space-y-2.5 text-sm text-slate-800 dark:text-slate-100">
                      <div className="font-bold text-indigo-800 dark:text-cyan-300">
                        Formula / Concept: <MathText text={ak.formulaOrConcept} />
                      </div>
                      <div className="leading-relaxed">
                        <MathText text={ak.stepByStepSolution} />
                      </div>
                      {Object.keys(ak.optionExplanations).length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs sm:text-sm">
                          {Object.entries(ak.optionExplanations).map(([optId, expl]) => (
                            <div
                              key={optId}
                              className={`p-2.5 rounded-lg border ${
                                ak.correctAnswer.split(',').includes(optId)
                                  ? 'bg-emerald-50 dark:bg-emerald-950/75 border-emerald-300 dark:border-emerald-500/50 text-emerald-900 dark:text-emerald-100'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              <strong>({optId})</strong> <MathText text={expl} />
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 text-xs sm:text-sm">
                        <div className="text-rose-800 dark:text-rose-300 flex items-start gap-1.5">
                          <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>
                            <strong>Trap:</strong> <MathText text={ak.commonTraps} />
                          </span>
                        </div>
                        <div className="text-teal-800 dark:text-teal-300 flex items-start gap-1.5">
                          <Zap className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>
                            <strong>Shortcut:</strong> <MathText text={ak.fasterShortcut} />
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
