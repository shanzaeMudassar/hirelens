// Import the library file directly: the package's index.js runs a debug self-test when bundled.
const pdfParse = require('pdf-parse/lib/pdf-parse.js');
const { AppError } = require('../utils/helpers');

const MAX_TEXT = 60000;

const isPdf = (buffer) => Buffer.isBuffer(buffer) && buffer.length > 5 && buffer.subarray(0, 5).toString('latin1') === '%PDF-';

/** Extracts plain text from a PDF buffer using pdf-parse. */
async function extractPdfText(buffer) {
  if (!isPdf(buffer)) throw new AppError('The uploaded file is not a valid PDF.', 400);
  let data;
  try {
    // Pass a plain Uint8Array copy: pdf-parse's bundled pdf.js mis-reads small Node Buffers that
    // live inside Node's shared memory pool (byteOffset != 0), which breaks PDFs under ~4 KB.
    data = await pdfParse(new Uint8Array(buffer), { max: 15 }); // read at most 15 pages
  } catch {
    throw new AppError('Could not read this PDF. Please upload a text-based PDF that is not password protected.', 400);
  }
  const text = String(data.text || '')
    .replace(/\u0000/g, '')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_TEXT);
  return { text, pages: data.numpages || 0 };
}

module.exports = { extractPdfText, isPdf };
