import { test, expect } from '@playwright/test';

test.describe('Silsilah Keluarga E2E Tests', () => {
  test('should load application and show header', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('h1')).toContainText('🌳 Silsilah Keluarga');
  });

  test('should show empty state when no data exists', async ({ page }) => {
    await page.goto('/');
    // Depend on the initial view (default is tree)
    await expect(page.locator('.empty-state h2')).toContainText('Belum ada data untuk divisualisasikan');
  });

  test('should open add member form when clicking Tambah', async ({ page }) => {
    await page.goto('/');
    await page.click('button:has-text("➕ Tambah")');
    await expect(page.locator('.modal-header h2')).toContainText('Tambah Anggota Keluarga');
  });

  test('should switch view modes', async ({ page }) => {
    await page.goto('/');
    
    // Switch to List
    await page.click('button[title="Daftar"]');
    await expect(page.locator('.empty-state h2')).toContainText('Belum ada data keluarga');
    
    // Switch to Fan
    await page.click('button[title="Kipas (Fan/Radial)"]');
    await expect(page.locator('.empty-state h2')).toContainText('Belum ada data untuk divisualisasikan');
  });

  test('should have a working search bar placeholder', async ({ page }) => {
    await page.goto('/');
    const searchInput = page.locator('.search-input');
    await expect(searchInput).toHaveAttribute('placeholder', 'Cari nama anggota keluarga...');
  });
});