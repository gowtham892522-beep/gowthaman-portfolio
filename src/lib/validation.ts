export const MAX_PDF_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

export function validatePdfFile(file: File | null | undefined): FileValidationResult {
  if (!file) {
    return { valid: false, error: 'Please select a PDF file.' };
  }
  const isPdfMime = file.type === 'application/pdf';
  const hasPdfExt = file.name.toLowerCase().endsWith('.pdf');
  if (!isPdfMime && !hasPdfExt) {
    return { valid: false, error: 'Invalid file format.' };
  }
  if (file.size > MAX_PDF_SIZE_BYTES) {
    return { valid: false, error: 'File size exceeds the allowed limit.' };
  }
  return { valid: true };
}

export function validateImageFile(file: File | null | undefined): FileValidationResult {
  if (!file) {
    return { valid: false, error: 'Please select an image file.' };
  }
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
  const allowedExts = ['.jpg', '.jpeg', '.png', '.webp'];
  const lower = file.name.toLowerCase();
  const extMatch = allowedExts.some((ext) => lower.endsWith(ext));
  if (!allowedMimes.includes(file.type) && !extMatch) {
    return { valid: false, error: 'Invalid file format.' };
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return { valid: false, error: 'File size exceeds the allowed limit.' };
  }
  return { valid: true };
}

export function validateDocumentFile(file: File | null | undefined): FileValidationResult {
  if (!file) {
    return { valid: false, error: 'Please select a document.' };
  }
  const allowedMimes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
  const allowedExts = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'];
  const lower = file.name.toLowerCase();
  const extMatch = allowedExts.some((ext) => lower.endsWith(ext));
  if (!allowedMimes.includes(file.type) && !extMatch) {
    return { valid: false, error: 'Invalid file format.' };
  }
  if (file.size > MAX_PDF_SIZE_BYTES) {
    return { valid: false, error: 'File size exceeds the allowed limit.' };
  }
  return { valid: true };
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function isValidUrl(url: string): boolean {
  if (!url.trim()) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidEmail(email: string): boolean {
  if (!email.trim()) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function parseCommaSeparated(input: string): string[] {
  return input
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function parseLines(input: string): string[] {
  return input
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function formatMonthYear(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function formatDateRange(
  startDate: string | null | undefined,
  endDate: string | null | undefined,
  isCurrent: boolean
): string {
  const start = formatMonthYear(startDate);
  if (!start) return '';
  if (isCurrent) return `${start} – Present`;
  const end = formatMonthYear(endDate);
  return end ? `${start} – ${end}` : start;
}

export function mapSupabaseError(err: unknown): string {
  if (err === null || err === undefined) {
    return 'Database operation failed.';
  }
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && 'message' in err
        ? String((err as { message: unknown }).message)
        : String(err);

  const lower = msg.toLowerCase();
  if (lower.includes('permission denied') || lower.includes('row-level security') || lower.includes('42501')) {
    return 'Permission denied.';
  }
  if (lower.includes('payload too large') || lower.includes('exceeded the maximum allowed size')) {
    return 'File size exceeds the allowed limit.';
  }
  if (lower.includes('invalid') && lower.includes('mime')) {
    return 'Invalid file format.';
  }
  return msg || 'Database operation failed.';
}
