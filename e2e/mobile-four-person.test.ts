import { test, expect } from '@playwright/test';

test('input 4 family members on mobile and capture tree', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.clear();
    const databases = await indexedDB.databases();
    await Promise.all(databases.map(db => db.name ? new Promise<void>(resolve => {
      const request = indexedDB.deleteDatabase(db.name!);
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    }) : Promise.resolve()));
  });
  await page.reload();

  const add = async (name: string, nickname: string, gender: 'male' | 'female', father?: string, mother?: string) => {
    await page.getByRole('button', { name: '➕ Tambah', exact: true }).click();
    await page.getByLabel('Nama *').fill(name);
    await page.getByLabel('Nama Panggilan').fill(nickname);
    await page.getByRole('button', { name: gender === 'male' ? /Laki-laki/ : /Perempuan/ }).click();
    if (father) await page.getByLabel('Ayah').selectOption({ label: new RegExp(father) });
    if (mother) await page.getByLabel('Ibu').selectOption({ label: new RegExp(mother) });
    await page.getByRole('button', { name: /^Tambah$/ }).click();
    await expect(page.getByRole('button', { name: '➕ Tambah', exact: true })).toBeVisible();
  };

  await add('Ayah Saya', 'Ayah', 'male');
  await add('Ibu Saya', 'Ibu', 'female');
  await add('Saya', 'Aku', 'male', 'Ayah Saya', 'Ibu Saya');

  await page.getByRole('button', { name: '➕ Tambah', exact: true }).click();
  await page.getByLabel('Nama *').fill('Istri Saya');
  await page.getByLabel('Nama Panggilan').fill('Istri');
  await page.getByRole('button', { name: /Perempuan/ }).click();
  await page.getByLabel('Pasangan').selectOption({ label: /Saya/ });
  await page.getByRole('button', { name: /^Tambah$/ }).click();
  await expect(page.locator('.modal')).toHaveCount(0);

  await page.screenshot({ path: 'artifacts/mobile-four-person-tree.png', fullPage: true });
  await expect(page.locator('body')).toContainText('Ayah Saya');
  await expect(page.locator('body')).toContainText('Ibu Saya');
  await expect(page.locator('body')).toContainText('Saya');
  await expect(page.locator('body')).toContainText('Istri Saya');
});
