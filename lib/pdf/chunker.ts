import { PDFDocument } from "pdf-lib";

export interface PdfChunk {
  index: number;
  totalChunks: number;
  startPage: number; // 1-based inclusive
  endPage: number; // 1-based inclusive
  pageRange: string;
  base64: string;
  byteSize: number;
}

/**
 * Keep each chunk comfortably below Anthropic's 32 MB request / 100-page PDF limits
 * (base64 encoding adds ~33% overhead, so 18 MB raw <= ~24 MB encoded).
 */
export const MAX_CHUNK_BYTES = 18 * 1024 * 1024;
export const MAX_CHUNK_PAGES = 80;

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(""));
}

/**
 * Splits a PDF Blob into Anthropic-safe chunks using pdf-lib when the file
 * exceeds MAX_CHUNK_BYTES or MAX_CHUNK_PAGES.
 */
export async function chunkPdfBlob(
  blob: Blob,
  onProgress?: (currentChunk: number, estimatedTotal: number) => void
): Promise<{ totalPages: number; chunks: PdfChunk[]; wasChunked: boolean }> {
  const arrayBuffer = await blob.arrayBuffer();
  const rawBytes = new Uint8Array(arrayBuffer);
  const srcDoc = await PDFDocument.load(rawBytes, { ignoreEncryption: true });
  const totalPages = srcDoc.getPageCount();

  if (totalPages === 0) {
    throw new Error("PDF contains no readable pages.");
  }

  if (rawBytes.byteLength <= MAX_CHUNK_BYTES && totalPages <= MAX_CHUNK_PAGES) {
    onProgress?.(1, 1);
    return {
      totalPages,
      wasChunked: false,
      chunks: [
        {
          index: 0,
          totalChunks: 1,
          startPage: 1,
          endPage: totalPages,
          pageRange: `1-${totalPages}`,
          base64: uint8ArrayToBase64(rawBytes),
          byteSize: rawBytes.byteLength,
        },
      ],
    };
  }

  const avgBytesPerPage = Math.max(1, rawBytes.byteLength / totalPages);
  const initialPageBatch = Math.max(
    1,
    Math.min(
      MAX_CHUNK_PAGES,
      Math.floor((MAX_CHUNK_BYTES * 0.85) / avgBytesPerPage)
    )
  );
  const estimatedTotal = Math.max(1, Math.ceil(totalPages / initialPageBatch));

  const rawChunks: Array<{
    startPage: number;
    endPage: number;
    bytes: Uint8Array;
  }> = [];

  let cursor = 0;
  while (cursor < totalPages) {
    let batchSize = Math.min(initialPageBatch, totalPages - cursor);

    // Shrink batch if a single slice exceeds MAX_CHUNK_BYTES
    while (true) {
      const subDoc = await PDFDocument.create();
      const pageIndices = Array.from(
        { length: batchSize },
        (_, i) => cursor + i
      );
      const copiedPages = await subDoc.copyPages(srcDoc, pageIndices);
      for (const page of copiedPages) {
        subDoc.addPage(page);
      }
      const chunkBytes = await subDoc.save();

      if (chunkBytes.byteLength <= MAX_CHUNK_BYTES || batchSize === 1) {
        rawChunks.push({
          startPage: cursor + 1,
          endPage: cursor + batchSize,
          bytes: chunkBytes,
        });
        onProgress?.(rawChunks.length, Math.max(estimatedTotal, rawChunks.length));
        cursor += batchSize;
        break;
      }

      batchSize = Math.max(1, Math.floor(batchSize / 2));
    }
  }

  const totalChunks = rawChunks.length;
  const chunks: PdfChunk[] = rawChunks.map((chunk, idx) => ({
    index: idx,
    totalChunks,
    startPage: chunk.startPage,
    endPage: chunk.endPage,
    pageRange: `${chunk.startPage}-${chunk.endPage}`,
    base64: uint8ArrayToBase64(chunk.bytes),
    byteSize: chunk.bytes.byteLength,
  }));

  return {
    totalPages,
    wasChunked: totalChunks > 1,
    chunks,
  };
}
