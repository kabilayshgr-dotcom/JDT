import { jsPDF } from 'jspdf';
import type { MasterPyqRecord, PyqPdfExportType } from '../shared/pyqLibraryTypes';

function cleanMathText(input?: string): string {
  if (!input) return '';
  let s = input;
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, ' $1 ').replace(/\$([^$\n]+?)\$/g, '$1');
  s = s.replace(/\\\[([\s\S]+?)\\\]/g, ' $1 ').replace(/\\\(([\s\S]+?)\\\)/g, '$1');
  for (let i = 0; i < 4; i++) {
    s = s.replace(/\\d?frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)');
    s = s.replace(/\\binom\{([^{}]+)\}\{([^{}]+)\}/g, 'C($1,$2)');
    s = s.replace(/\\sqrt\{([^{}]+)\}/g, 'sqrt($1)');
    s = s.replace(/\\text\{([^{}]*)\}/g, '$1');
    s = s.replace(/\\left|\\right/g, '');
  }
  return s
    .replace(/\\,/g, ' ')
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
    .replace(/\\pi/g, 'pi')
    .replace(/\\times/g, ' x ')
    .replace(/\\cdot/g, '.')
    .replace(/\\approx/g, '~=')
    .replace(/\\implies/g, ' => ')
    .replace(/\\to/g, ' -> ')
    .replace(/\\propto/g, ' proportional to ')
    .replace(/\{|\}/g, '')
    .replace(/\\/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function fileSlug(text: string): string {
  return text.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'JEE-Master-PYQ';
}

function getImageFormat(dataUrl: string): 'PNG' | 'JPEG' {
  return dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
}

/**
 * Generates one of the four study document types:
 * A. QUESTIONS  — Original Question Collection (no answers)
 * B. ANSWER_KEY — Official + AI-Generated Answer Key table
 * C. SOLUTIONS  — Detailed Solutions (clearly distinguishing Official vs AI)
 * D. COMBINED   — Complete Question + Answer + Solution Book
 */
export function exportMasterPyqPdf(
  title: string,
  records: MasterPyqRecord[],
  exportType: PyqPdfExportType,
  subtitle?: string
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const maxW = pageW - margin * 2;

  const docTypeLabel: Record<PyqPdfExportType, string> = {
    QUESTIONS: 'A. Original Question Collection',
    ANSWER_KEY: 'B. Answer Key (Official vs AI Labelled)',
    SOLUTIONS: 'C. Detailed Solutions Book',
    COMBINED: 'D. Combined Question + Answer + Solution Book',
  };

  let y = 18;
  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - 16) {
      doc.addPage();
      y = 16;
    }
  };

  // Cover Header
  doc.setFillColor(240, 249, 255);
  doc.roundedRect(margin, y - 6, maxW, 24, 3, 3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text('JEE MASTER PYQ LIBRARY 2027', margin + 4, y + 2);
  doc.setFontSize(11);
  doc.setTextColor(2, 132, 199);
  doc.text(`${docTypeLabel[exportType]}  —  ${title}`, margin + 4, y + 9);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const subText = subtitle || `${records.length} question(s) · JDT – JEE Digital Test · Study export`;
  doc.text(subText.slice(0, 110), margin + 4, y + 14.5);
  y += 26;

  if (exportType === 'ANSWER_KEY') {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setFillColor(226, 232, 240);
    doc.rect(margin, y, maxW, 8, 'F');
    doc.setTextColor(15, 23, 42);
    doc.text('Q#', margin + 2, y + 5.5);
    doc.text('Exam / Year / Shift', margin + 16, y + 5.5);
    doc.text('Subject / Chapter', margin + 62, y + 5.5);
    doc.text('Official Answer', margin + 124, y + 5.5);
    doc.text('AI Answer', margin + 158, y + 5.5);
    y += 10;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    records.forEach((q, idx) => {
      ensureSpace(8);
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y - 4.2, maxW, 7, 'F');
      }
      doc.setTextColor(15, 23, 42);
      doc.text(`Q${q.questionNumber || idx + 1}`, margin + 2, y);
      const examMeta = [q.exam, q.year, q.shift || q.paper].filter(Boolean).join(' ');
      doc.text(examMeta.slice(0, 26), margin + 16, y);
      doc.text(`${q.subject} · ${q.chapter}`.slice(0, 34), margin + 62, y);
      doc.setTextColor(5, 150, 105);
      doc.text((q.officialAnswer || 'Not Available').slice(0, 18), margin + 124, y);
      doc.setTextColor(124, 58, 237);
      doc.text((q.aiAnswer || '—').slice(0, 14), margin + 158, y);
      y += 7;
    });
  } else {
    records.forEach((q, idx) => {
      ensureSpace(32);

      // Subject Pastel Stripe
      if (q.subject === 'Physics') doc.setFillColor(224, 242, 254);
      else if (q.subject === 'Chemistry') doc.setFillColor(209, 250, 229);
      else doc.setFillColor(237, 233, 254);

      doc.roundedRect(margin, y, maxW, 9, 1.5, 1.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      const meta = [
        `Q${q.questionNumber || idx + 1}`,
        q.exam,
        q.year,
        q.shift || q.paper || '',
        q.subject,
        q.chapter,
      ].filter(Boolean).join('  ·  ');
      doc.text(meta.slice(0, 96), margin + 3, y + 6);
      y += 12.5;

      // Statement (included for QUESTIONS & COMBINED, brief prompt for SOLUTIONS)
      if (exportType === 'QUESTIONS' || exportType === 'COMBINED') {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(15, 23, 42);
        const stmtLines = doc.splitTextToSize(cleanMathText(q.statement), maxW - 2);
        for (const line of stmtLines) {
          ensureSpace(5);
          doc.text(line, margin + 1, y);
          y += 4.6;
        }
        y += 2;

        // Embedded Diagrams / Images
        for (const img of q.images || []) {
          if (img.dataUrl && img.dataUrl.startsWith('data:image/')) {
            try {
              ensureSpace(46);
              doc.addImage(img.dataUrl, getImageFormat(img.dataUrl), margin + 2, y, 76, 40, undefined, 'FAST');
              y += 43;
            } catch {
              // Skip unreadable image bytes gracefully
            }
          }
        }

        // Options
        if (q.options && q.options.length > 0) {
          doc.setFontSize(9);
          for (const opt of q.options) {
            ensureSpace(5.5);
            const optText = `(${opt.id})  ${cleanMathText(opt.text)}`;
            const optLines = doc.splitTextToSize(optText, maxW - 6);
            for (const line of optLines) {
              ensureSpace(4.8);
              doc.text(line, margin + 4, y);
              y += 4.4;
            }
          }
          y += 2;
        } else if (q.numericalRequirements) {
          doc.setFontSize(8.5);
          doc.setTextColor(71, 85, 105);
          doc.text(`Numerical input: ${q.numericalRequirements}`, margin + 4, y);
          y += 5;
        }
      }

      // Answers & Solutions (SOLUTIONS & COMBINED)
      if (exportType === 'SOLUTIONS' || exportType === 'COMBINED') {
        ensureSpace(16);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(5, 150, 105);
        doc.text(
          `Official Answer: ${q.officialAnswer || 'Not Provided (Verification Needed)'}`,
          margin + 2,
          y
        );
        y += 5;

        if (q.websiteExplanation) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.5);
          doc.setTextColor(30, 41, 59);
          const webLines = doc.splitTextToSize(`Source Explanation: ${cleanMathText(q.websiteExplanation)}`, maxW - 4);
          for (const line of webLines) {
            ensureSpace(4.6);
            doc.text(line, margin + 2, y);
            y += 4.2;
          }
          y += 1.5;
        }

        if (q.aiAnswer || q.aiSolution) {
          ensureSpace(10);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.8);
          doc.setTextColor(124, 58, 237);
          doc.text(
            `AI-Generated Answer (NOT Official): ${q.aiAnswer || 'See steps below'}`,
            margin + 2,
            y
          );
          y += 4.6;

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.5);
          doc.setTextColor(30, 41, 59);
          if (q.aiFormulas) {
            const fLines = doc.splitTextToSize(`Formulas: ${cleanMathText(q.aiFormulas)}`, maxW - 4);
            for (const line of fLines) {
              ensureSpace(4.5);
              doc.text(line, margin + 2, y);
              y += 4.2;
            }
          }
          if (q.aiSolution) {
            const sLines = doc.splitTextToSize(`AI Step-by-Step: ${cleanMathText(q.aiSolution)}`, maxW - 4);
            for (const line of sLines) {
              ensureSpace(4.5);
              doc.text(line, margin + 2, y);
              y += 4.2;
            }
          }
        }
      }

      // Source Attribution Footer Line
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      const attr = `Source: ${q.source}${q.sourceFileName ? ` (${q.sourceFileName})` : ''}${q.sourceUrl ? ` · ${q.sourceUrl}` : ''}`;
      ensureSpace(5);
      doc.text(attr.slice(0, 110), margin + 2, y + 1);
      y += 6;
    });
  }

  // Page numbering footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `JEE Master PYQ Library 2027 · Authorized Export · Page ${i} of ${pageCount}`,
      pageW / 2,
      pageH - 7,
      { align: 'center' }
    );
  }

  doc.save(`${fileSlug(title)}-${exportType}.pdf`);
}
