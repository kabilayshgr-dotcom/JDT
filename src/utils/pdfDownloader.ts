import { jsPDF } from 'jspdf';
import type { QuestionOption } from '../shared/jdtTypes';

export interface PdfQuestionItem {
  questionNumber: number;
  subject: string;
  chapter: string;
  topic?: string;
  year?: string;
  difficulty?: string;
  statement: string;
  options: QuestionOption[];
  correctAnswer?: string;
  formulaOrConcept?: string;
  stepByStepSolution?: string;
  fasterShortcut?: string;
  commonTraps?: string;
  diagramDataUrl?: string;
  /** Strictly controls whether answer key & explanation appear in the PDF. */
  unlocked?: boolean;
}

/**
 * Converts LaTeX math strings into crisp, readable plain-text + standard symbols
 * compatible with jsPDF's built-in font encoding.
 */
function latexToReadableText(input: string): string {
  if (!input) return '';
  let s = input;
  // Unwrap display and inline math delimiters
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, ' $1 ').replace(/\$([^$\n]+?)\$/g, '$1');
  s = s.replace(/\\\[([\s\S]+?)\\\]/g, ' $1 ').replace(/\\\(([\s\S]+?)\\\)/g, '$1');
  // Convert fractions \frac{a}{b} / \dfrac{a}{b} -> (a)/(b)
  for (let i = 0; i < 4; i++) {
    s = s.replace(/\\d?frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)');
    s = s.replace(/\\binom\{([^{}]+)\}\{([^{}]+)\}/g, 'C($1,$2)');
    s = s.replace(/\\sqrt\{([^{}]+)\}/g, 'sqrt($1)');
    s = s.replace(/\\text\{([^{}]*)\}/g, '$1');
    s = s.replace(/\\vec\{([^{}]+)\}/g, '$1_vec');
    s = s.replace(/\\hat\{([^{}]+)\}/g, '$1^');
    s = s.replace(/\\big\[|\\big\]|\\left|\\right/g, '');
  }
  s = s
    .replace(/\\begin\{vmatrix\}/g, '| ')
    .replace(/\\end\{vmatrix\}/g, ' |')
    .replace(/\\begin\{pmatrix\}/g, '( ')
    .replace(/\\end\{pmatrix\}/g, ' )')
    .replace(/\\\\/g, ' ; ')
    .replace(/&/g, ' ')
    .replace(/\\,/g, ' ')
    .replace(/\\quad/g, '   ')
    .replace(/\\circ/g, ' deg')
    .replace(/\\AA/g, ' Angstrom')
    .replace(/\\Omega/g, ' ohm')
    .replace(/\\mu/g, 'u')
    .replace(/\\alpha/g, 'alpha')
    .replace(/\\beta/g, 'beta')
    .replace(/\\gamma/g, 'gamma')
    .replace(/\\theta/g, 'theta')
    .replace(/\\lambda/g, 'lambda')
    .replace(/\\Delta/g, 'Delta')
    .replace(/\\eta/g, 'eta')
    .replace(/\\pi/g, 'pi')
    .replace(/\\times/g, ' x ')
    .replace(/\\cdot/g, '.')
    .replace(/\\approx/g, '~=')
    .replace(/\\implies/g, ' => ')
    .replace(/\\to/g, ' -> ')
    .replace(/\\propto/g, ' proportional to ')
    .replace(/\\int_\{?([^{}]+)\}?\^\{?([^{}]+)\}?/g, 'Integral[$1 to $2] ')
    .replace(/\\int/g, 'Integral ')
    .replace(/\\lim_\{([^}]+)\}/g, 'lim($1) ')
    .replace(/\\sin/g, 'sin')
    .replace(/\\cos/g, 'cos')
    .replace(/\\tan/g, 'tan')
    .replace(/\\log_\{?10\}?/g, 'log10')
    .replace(/\\ln/g, 'ln')
    .replace(/\\displaystyle/g, '')
    .replace(/\{|\}/g, '')
    .replace(/\\/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

function safeFileSlug(text: string): string {
  return text.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'JDT-Paper';
}

function renderQuestionBlock(
  doc: jsPDF,
  q: PdfQuestionItem,
  cursorY: number,
  includeAnswer: boolean,
  margin: number,
  maxWidth: number
): number {
  const pageH = doc.internal.pageSize.getHeight();
  const ensureSpace = (needed: number) => {
    if (cursorY + needed > pageH - 18) {
      doc.addPage();
      cursorY = 18;
    }
  };

  ensureSpace(36);

  // Header stripe
  doc.setFillColor(238, 244, 255);
  doc.roundedRect(margin, cursorY, maxWidth, 9, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  const metaParts = [`Q${q.questionNumber}`, q.subject, q.chapter];
  if (q.year) metaParts.push(`JEE Main ${q.year}`);
  if (q.difficulty) metaParts.push(q.difficulty);
  doc.text(metaParts.join('  |  '), margin + 3, cursorY + 6.2);
  cursorY += 13;

  // Statement
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11.5);
  doc.setTextColor(17, 24, 39);
  const stmtLines = doc.splitTextToSize(latexToReadableText(q.statement), maxWidth);
  ensureSpace(stmtLines.length * 6 + 6);
  doc.text(stmtLines, margin, cursorY);
  cursorY += stmtLines.length * 5.8 + 4;

  // Optional diagram image
  if (q.diagramDataUrl && q.diagramDataUrl.startsWith('data:image/')) {
    try {
      ensureSpace(58);
      const format = q.diagramDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(q.diagramDataUrl, format, margin, cursorY, Math.min(95, maxWidth * 0.55), 50);
      cursorY += 54;
    } catch {
      // ignore invalid image payload safely
    }
  }

  // Options A-D
  if (Array.isArray(q.options) && q.options.length > 0) {
    doc.setFontSize(10.8);
    for (const opt of q.options) {
      const optText = `(${opt.id})  ${latexToReadableText(opt.text)}`;
      const optLines = doc.splitTextToSize(optText, maxWidth - 6);
      ensureSpace(optLines.length * 5.5 + 3);
      const isRight =
        includeAnswer &&
        Boolean(q.correctAnswer) &&
        q.correctAnswer!
          .split(',')
          .map((x) => x.trim().toUpperCase())
          .includes(opt.id.toUpperCase());
      if (isRight) {
        doc.setFillColor(220, 252, 231);
        doc.roundedRect(margin, cursorY - 4, maxWidth, optLines.length * 5.5 + 3, 1.5, 1.5, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(6, 95, 70);
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(30, 41, 59);
      }
      doc.text(optLines, margin + 3, cursorY);
      cursorY += optLines.length * 5.5 + 3;
    }
  }

  cursorY += 3;

  // Strict Answer Gating: ONLY render Answer Key & Explanation if includeAnswer is true
  if (includeAnswer && q.correctAnswer) {
    ensureSpace(26);
    doc.setDrawColor(16, 185, 129);
    doc.setFillColor(236, 253, 245);
    doc.roundedRect(margin, cursorY, maxWidth, 9, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(6, 95, 70);
    doc.text(`Verified Answer Key: ${q.correctAnswer}`, margin + 3, cursorY + 6.2);
    cursorY += 13;

    if (q.formulaOrConcept) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(55, 48, 163);
      const fLines = doc.splitTextToSize(`Formula: ${latexToReadableText(q.formulaOrConcept)}`, maxWidth);
      ensureSpace(fLines.length * 5.5 + 3);
      doc.text(fLines, margin, cursorY);
      cursorY += fLines.length * 5.5 + 2;
    }

    if (q.stepByStepSolution) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.2);
      doc.setTextColor(30, 41, 59);
      const solLines = doc.splitTextToSize(`Explanation: ${latexToReadableText(q.stepByStepSolution)}`, maxWidth);
      ensureSpace(solLines.length * 5.3 + 4);
      doc.text(solLines, margin, cursorY);
      cursorY += solLines.length * 5.3 + 3;
    }

    if (q.fasterShortcut) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(10);
      doc.setTextColor(15, 118, 110);
      const scLines = doc.splitTextToSize(`Shortcut: ${latexToReadableText(q.fasterShortcut)}`, maxWidth);
      ensureSpace(scLines.length * 5.2 + 4);
      doc.text(scLines, margin, cursorY);
      cursorY += scLines.length * 5.2 + 4;
    }
  } else {
    ensureSpace(14);
    doc.setDrawColor(148, 163, 184);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(margin, cursorY, maxWidth, 9, 2, 2, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      'Answer Key & Explanation withheld — select the correct option in JDT to unlock the solution PDF.',
      margin + 3,
      cursorY + 6
    );
    cursorY += 13;
  }

  cursorY += 5;
  return cursorY;
}

/**
 * Downloads a single question as a real .pdf file.
 * STRICT RULE: Includes Answer Key & Explanation ONLY when `includeAnswer` is true
 * (i.e. student selected the correct option).
 */
export function downloadSingleQuestionPdf(
  item: PdfQuestionItem,
  includeAnswer: boolean
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 15;
  const maxWidth = pageW - margin * 2;

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 20, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text('JDT – JEE Digital Test | PYQ Practice Sheet', margin, 12.5);

  const cursorY = renderQuestionBlock(doc, item, 28, includeAnswer, margin, maxWidth);

  if (!includeAnswer) {
    doc.setDrawColor(203, 213, 225);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    const wsTop = Math.min(cursorY + 6, 215);
    doc.text('Rough Work / Solution Space:', margin, wsTop);
    for (let y = wsTop + 8; y < 276; y += 9) {
      doc.line(margin, y, pageW - margin, y);
    }
  }

  const suffix = includeAnswer ? 'With-Solution' : 'Question-Only';
  const name = `JDT-${safeFileSlug(item.subject)}-Q${item.questionNumber}-${suffix}.pdf`;
  doc.save(name);
}

/**
 * Downloads multiple questions (e.g., current PYQ page, chapter, or uploaded paper) as a real .pdf booklet.
 */
export function downloadQuestionSetPdf(
  title: string,
  items: PdfQuestionItem[],
  opts?: { includeAnswers?: boolean }
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  const maxWidth = pageW - margin * 2;

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 22, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(255, 255, 255);
  doc.text(title.slice(0, 72), margin, 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(186, 230, 253);
  doc.text(
    `JDT – JEE Digital Test  ·  ${items.length} Questions  ·  ${new Date().toLocaleDateString('en-GB')}`,
    margin,
    17
  );

  let y = 28;
  for (const item of items) {
    const allowAns = Boolean(opts?.includeAnswers || item.unlocked);
    y = renderQuestionBlock(doc, item, y, allowAns, margin, maxWidth);
  }

  doc.save(`JDT-${safeFileSlug(title)}.pdf`);
}
