import { describe, it, expect } from 'vitest';
import { validateImageFile } from '../utils/fileStorage';

describe('FileStorage Utility Tests', () => {
  it('validateImageFile should accept valid image types and sizes', () => {
    const validFile = new File(['dummy content'], 'photo.jpg', { type: 'image/jpeg' });
    const res = validateImageFile(validFile);
    expect(res.valid).toBe(true);
  });

  it('validateImageFile should reject unsupported types', () => {
    const invalidFile = new File(['dummy content'], 'doc.pdf', { type: 'application/pdf' });
    const res = validateImageFile(invalidFile);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('Format file tidak didukung');
  });

  it('validateImageFile should reject oversized files (>10MB)', () => {
    const largeContent = new Uint8Array(11 * 1024 * 1024);
    const largeFile = new File([largeContent], 'huge.jpg', { type: 'image/jpeg' });
    const res = validateImageFile(largeFile);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('Ukuran file terlalu besar');
  });
});