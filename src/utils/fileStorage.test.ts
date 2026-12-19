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
    expect(res.error).toContain('bukan gambar');
  });

  it('validateImageFile menerima foto kamera HP yang besar (akan dikecilkan saat dipotong)', () => {
    const big = new File([new Uint8Array(12 * 1024 * 1024)], 'IMG_1234.heic', { type: 'image/heic' });
    expect(validateImageFile(big).valid).toBe(true);
  });

  it('validateImageFile should reject oversized files (>40MB)', () => {
    const largeContent = new Uint8Array(41 * 1024 * 1024);
    const largeFile = new File([largeContent], 'huge.jpg', { type: 'image/jpeg' });
    const res = validateImageFile(largeFile);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('terlalu besar');
  });
});