"use client";

export interface PdfThumbnailResult {
  pageCount: number;
  thumbnailDataUrl?: string;
}

const TARGET_THUMBNAIL_WIDTH = 260;

/**
 * Extracts page count and renders page 1 of a PDF into a data URL thumbnail
 * using pdfjs-dist in the browser.
 */
export async function generatePdfThumbnail(
  blob: Blob
): Promise<PdfThumbnailResult> {
  const pdfjsLib = await import("pdfjs-dist");

  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  }

  const arrayBuffer = await blob.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
    useSystemFonts: true,
  });

  const pdfDoc = await loadingTask.promise;

  try {
    const pageCount = pdfDoc.numPages;
    const page = await pdfDoc.getPage(1);

    const baseViewport = page.getViewport({ scale: 1 });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = (TARGET_THUMBNAIL_WIDTH / Math.max(baseViewport.width, 1)) * dpr;
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    const context = canvas.getContext("2d");
    if (!context) {
      return { pageCount };
    }

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: context,
      canvas,
      viewport,
    }).promise;

    const thumbnailDataUrl = canvas.toDataURL("image/webp", 0.84);
    page.cleanup();

    return {
      pageCount,
      thumbnailDataUrl,
    };
  } finally {
    await loadingTask.destroy();
  }
}
