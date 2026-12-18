import * as pdfjsLib from 'pdfjs-dist';

// Configure Vite-bundled worker for pdfjs-dist
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export interface RenderedPagePayload {
  pageNumber: number;
  imageBase64: string;
  mimeType: string;
  pdfText: string;
  width: number;
  height: number;
}

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_FILE_BYTES = 35 * 1024 * 1024; // 35MB safety limit per file

export function validateQuestionPaperFiles(files: File[]): string | null {
  if (files.length === 0) return 'Please select at least one PDF or image file.';
  for (const file of files) {
    if (file.size > MAX_FILE_BYTES) {
      return `File "${file.name}" exceeds the 35 MB size limit.`;
    }
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImg =
      ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase()) ||
      /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!isPdf && !isImg) {
      return `Unsupported format "${file.name}". Upload PDF, JPG, JPEG, or PNG files.`;
    }
  }
  return null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function getImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 1200, height: 1600 });
    img.src = dataUrl;
  });
}

/**
 * Streams EVERY page of uploaded PDFs and/or images immediately as each page renders,
 * eliminating upfront waiting so Page 1 begins extracting within milliseconds.
 */
export async function streamFilesToPages(
  files: File[],
  callbacks?: {
    onTotalPages?: (total: number) => void;
    onPageReady?: (page: RenderedPagePayload) => void;
    onProgress?: (message: string) => void;
  }
): Promise<RenderedPagePayload[]> {
  const pages: RenderedPagePayload[] = [];
  const openedPdfs: Array<{ file: File; pdf: pdfjsLib.PDFDocumentProxy; numPages: number }> = [];
  let estimatedTotal = 0;

  for (const file of files) {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (isPdf) {
      callbacks?.onProgress?.(`Opening PDF "${file.name}"...`);
      const buffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
      openedPdfs.push({ file, pdf, numPages: pdf.numPages });
      estimatedTotal += pdf.numPages;
    } else {
      estimatedTotal += 1;
    }
  }
  callbacks?.onTotalPages?.(estimatedTotal);

  let pageCounter = 1;
  let pdfCursor = 0;

  for (const file of files) {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (isPdf) {
      const { pdf, numPages: total } = openedPdfs[pdfCursor++];
      const startCounter = pageCounter;
      pageCounter += total;

      const renderSinglePdfPage = async (pdfPageNum: number, globalPageNum: number) => {
        const page = await pdf.getPage(pdfPageNum);
        const baseViewport = page.getViewport({ scale: 1 });
        const maxDim = Math.max(baseViewport.width, baseViewport.height) || 1000;
        // High-speed + sharp clarity for circuits, organic structures & tiny math subscripts
        const scale = Math.min(1.5, Math.max(1.05, 1280 / maxDim));
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          page.cleanup?.();
          return null;
        }

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const textPromise = page
          .getTextContent()
          .then((textContent) => {
            const items = Array.isArray(textContent?.items) ? textContent.items : [];
            return items
              .map((item) => {
                if (!item || typeof item !== 'object' || !('str' in item)) return '';
                const str = String(item.str || '');
                const eol = 'hasEOL' in item && item.hasEOL ? '\n' : ' ';
                return str + eol;
              })
              .join('')
              .replace(/[ \t]+/g, ' ')
              .replace(/\n{3,}/g, '\n\n')
              .trim();
          })
          .catch(() => '');

        const [, pdfText] = await Promise.all([
          page.render({ canvasContext: ctx, viewport, canvas }).promise,
          textPromise,
        ]);

        const imageBase64 = canvas.toDataURL('image/jpeg', 0.80);
        const payload: RenderedPagePayload = {
          pageNumber: globalPageNum,
          imageBase64,
          mimeType: 'image/jpeg',
          pdfText,
          width: canvas.width,
          height: canvas.height,
        };
        page.cleanup?.();
        callbacks?.onPageReady?.(payload);
        return payload;
      };

      const renderedPdfPages: RenderedPagePayload[] = [];
      for (let i = 1; i <= total; i += 10) {
        const end = Math.min(total, i + 9);
        callbacks?.onProgress?.(`Fast-streaming PDF "${file.name}" pages ${i}–${end} of ${total}...`);
        const batchNums = Array.from({ length: end - i + 1 }, (_, k) => i + k);
        const batchResults = await Promise.all(
          batchNums.map((num) => renderSinglePdfPage(num, startCounter + num - 1))
        );
        for (const r of batchResults) {
          if (r) renderedPdfPages.push(r);
        }
      }
      renderedPdfPages.sort((a, b) => a.pageNumber - b.pageNumber);
      pages.push(...renderedPdfPages);
    } else {
      callbacks?.onProgress?.(`Loading image "${file.name}"...`);
      const dataUrl = await readFileAsDataUrl(file);
      const dims = await getImageDimensions(dataUrl);
      const mimeMatch = dataUrl.match(/^data:([^;]+);/);
      const payload: RenderedPagePayload = {
        pageNumber: pageCounter++,
        imageBase64: dataUrl,
        mimeType: mimeMatch?.[1] || file.type || 'image/jpeg',
        pdfText: '',
        width: dims.width,
        height: dims.height,
      };
      callbacks?.onPageReady?.(payload);
      pages.push(payload);
    }
  }

  return pages;
}

/**
 * Renders EVERY page of uploaded PDFs and/or images into page payloads (image + extracted text)
 * so the backend dual extraction engine processes 100% of the document.
 */
export async function renderFilesToPages(
  files: File[],
  onProgress?: (message: string) => void
): Promise<RenderedPagePayload[]> {
  return streamFilesToPages(files, { onProgress });
}

/**
 * Crops an original diagram region ([ymin, xmin, ymax, xmax] 0..1000) from a rendered page image
 * so diagrams from the uploaded paper are preserved directly inside JDT!
 */
export function cropDiagramFromPage(
  pageDataUrl: string,
  box?: [number, number, number, number]
): Promise<string | undefined> {
  if (!box || box.length !== 4) return Promise.resolve(undefined);
  const [ymin, xmin, ymax, xmax] = box;
  if (ymax <= ymin || xmax <= xmin) return Promise.resolve(undefined);

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const pad = 12;
      const sx = Math.max(0, Math.floor((xmin / 1000) * img.naturalWidth) - pad);
      const sy = Math.max(0, Math.floor((ymin / 1000) * img.naturalHeight) - pad);
      const ex = Math.min(img.naturalWidth, Math.ceil((xmax / 1000) * img.naturalWidth) + pad);
      const ey = Math.min(img.naturalHeight, Math.ceil((ymax / 1000) * img.naturalHeight) + pad);
      const sw = Math.max(40, ex - sx);
      const sh = Math.max(40, ey - sy);

      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(undefined);
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, sw, sh);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      resolve(canvas.toDataURL('image/jpeg', 0.92));
    };
    img.onerror = () => resolve(undefined);
    img.src = pageDataUrl;
  });
}
