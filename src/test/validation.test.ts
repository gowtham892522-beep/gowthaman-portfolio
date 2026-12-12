import { describe, expect, it } from 'vitest';
import {
  MAX_IMAGE_SIZE_BYTES,
  MAX_PDF_SIZE_BYTES,
  formatDateRange,
  isValidEmail,
  isValidUrl,
  slugify,
  validateImageFile,
  validatePdfFile,
} from '../lib/validation';

describe('Validation helpers', () => {
  it('validates PDF format and size limits', () => {
    const validPdf = new File([new Uint8Array(100)], 'cert.pdf', { type: 'application/pdf' });
    expect(validatePdfFile(validPdf)).toEqual({ valid: true });

    const invalidType = new File(['hello'], 'cert.txt', { type: 'text/plain' });
    expect(validatePdfFile(invalidType)).toEqual({
      valid: false,
      error: 'Invalid file format.',
    });

    const tooLarge = new File(['x'], 'huge.pdf', { type: 'application/pdf' });
    Object.defineProperty(tooLarge, 'size', { value: MAX_PDF_SIZE_BYTES + 1 });
    expect(validatePdfFile(tooLarge)).toEqual({
      valid: false,
      error: 'File size exceeds the allowed limit.',
    });
  });

  it('validates image format and size limits', () => {
    const validPng = new File([new Uint8Array(64)], 'avatar.png', { type: 'image/png' });
    expect(validateImageFile(validPng)).toEqual({ valid: true });

    const invalidDoc = new File(['pdf'], 'avatar.pdf', { type: 'application/pdf' });
    expect(validateImageFile(invalidDoc)).toEqual({
      valid: false,
      error: 'Invalid file format.',
    });

    const tooLarge = new File(['x'], 'big.png', { type: 'image/png' });
    Object.defineProperty(tooLarge, 'size', { value: MAX_IMAGE_SIZE_BYTES + 1 });
    expect(validateImageFile(tooLarge)).toEqual({
      valid: false,
      error: 'File size exceeds the allowed limit.',
    });
  });

  it('slugifies category names cleanly', () => {
    expect(slugify('Human Resources & Ops!')).toBe('human-resources-ops');
    expect(slugify('  Leadership  ')).toBe('leadership');
  });

  it('validates emails and URLs', () => {
    expect(isValidEmail('hr@company.com')).toBe(true);
    expect(isValidEmail('invalid-email')).toBe(false);
    expect(isValidUrl('https://linkedin.com/in/gowthaman')).toBe(true);
    expect(isValidUrl('ftp://invalid.com')).toBe(false);
    expect(isValidUrl('')).toBe(true);
  });

  it('formats date ranges with Present when current', () => {
    expect(formatDateRange('2025-01-01', null, true)).toContain('2025 – Present');
  });
});
