import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@capacitor-community/sqlite', async () => (await import('../test/sqliteShim')).createSqliteMock());

type Dbm = typeof import('../db/database');
let dbm: Dbm;
let PersonForm: typeof import('./PersonForm').PersonForm;
let useFamilyStore: typeof import('../store/useFamilyStore').useFamilyStore;

const persistedRows = async () =>
  (await (await dbm.initDatabase()).query('SELECT * FROM persons')).values as any[];

beforeEach(async () => {
  vi.resetModules();
  dbm = await import('../db/database');
  await dbm.initDatabase();
  ({ PersonForm } = await import('./PersonForm'));
  ({ useFamilyStore } = await import('../store/useFamilyStore'));
  await useFamilyStore.getState().loadAll();
});

const open = () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();
  render(<PersonForm person={null} onClose={onClose} onSuccess={onSuccess} />);
  return { onClose, onSuccess };
};

describe('PersonForm', () => {
  it('dropdown Ayah dan Ibu langsung tampil sebelum memilih apa pun', () => {
    open();
    expect(screen.getByLabelText('Ayah')).toBeInTheDocument();
    expect(screen.getByLabelText('Ibu')).toBeInTheDocument();
    expect(screen.queryByLabelText(/father id|mother id/i)).toBeNull();
  });

  it('Ayah hanya menampilkan laki-laki, Ibu hanya perempuan', () => {
    open();
    const opts = (id: string) => Array.from((screen.getByLabelText(id) as HTMLSelectElement).options).map(o => o.text);
    expect(opts('Ayah').join('|')).toMatch(/Sugiarto/);
    expect(opts('Ayah').join('|')).not.toMatch(/Ririn/);
    expect(opts('Ibu').join('|')).toMatch(/Ririn/);
    expect(opts('Ibu').join('|')).not.toMatch(/Sugiarto/);
  });

  it('menyimpan tanpa orang tua → father_id/mother_id NULL, tidak ada galat FK', async () => {
    const { onClose, onSuccess } = open();
    await userEvent.type(screen.getByLabelText('Nama lengkap'), 'Budi Baru');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onSuccess).toHaveBeenCalled();
    const row = (await persistedRows()).find(r => r.name === 'Budi Baru');
    expect(row.father_id).toBeNull();
    expect(row.mother_id).toBeNull();
  });

  it('memilih Ayah dan Ibu dari dropdown tersimpan sebagai relasi valid', async () => {
    const { onClose } = open();
    const all = useFamilyStore.getState().persons;
    const ayah = all.find(p => p.name.includes('Sugiarto'))!;
    const ibu = all.find(p => p.name.includes('Ririn'))!;
    await userEvent.type(screen.getByLabelText('Nama lengkap'), 'Anak Uji');
    await userEvent.selectOptions(screen.getByLabelText('Ayah'), ayah.id);
    await userEvent.selectOptions(screen.getByLabelText('Ibu'), ibu.id);
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const row = (await persistedRows()).find(r => r.name === 'Anak Uji');
    expect(row.father_id).toBe(ayah.id);
    expect(row.mother_id).toBe(ibu.id);
  });

  it('galat validasi ditampilkan dan form tidak tertutup', async () => {
    const { onClose } = open();
    await userEvent.type(screen.getByLabelText('Nama lengkap'), 'Kakek Palsu');
    await userEvent.click(screen.getByRole('button', { name: 'Wafat' }));
    await userEvent.type(screen.getByLabelText('Tanggal lahir'), '2000-01-01');
    await userEvent.type(screen.getByLabelText('Tanggal wafat'), '1990-01-01');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(await screen.findByText(/sebelum tanggal lahir/i)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('pasangan bisa ditandai Cerai dan tersimpan di kedua sisi', async () => {
    const { onClose } = open();
    const all = useFamilyStore.getState().persons;
    const ririn = all.find(p => p.name.includes('Ririn'))!;
    await userEvent.type(screen.getByLabelText('Nama lengkap'), 'Mantan Suami');
    await userEvent.type(screen.getByLabelText('Cari Pasangan'), 'Ririn');
    await userEvent.click(await screen.findByRole('button', { name: /^Ririn/ }));
    // Ririn sudah menikah dengan Sugiarto; hubungan tambahan tetap diperbolehkan (multi pasangan)
    await userEvent.click(screen.getByRole('button', { name: 'Cerai' }));
    expect(screen.getByRole('button', { name: 'Cerai' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const rowsNow = await persistedRows();
    const me = rowsNow.find(r => r.name === 'Mantan Suami');
    const her = rowsNow.find(r => r.id === ririn.id);
    expect(JSON.parse(me.divorced_ids)).toEqual([ririn.id]);
    expect(JSON.parse(her.divorced_ids)).toEqual([me.id]);
    expect(JSON.parse(her.spouse_ids)).toContain(me.id);
  });
});
