import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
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

  it('input hanya tahun dan tahun perkiraan tersimpan sebagai YYYY dan ~YYYY', async () => {
    const { onClose } = open();
    await userEvent.type(screen.getByLabelText('Nama lengkap'), 'Tahun Saja');
    const lahir = screen.getByLabelText('Tanggal lahir').closest('.pf-field') as HTMLElement;
    await userEvent.click(within(lahir).getByRole('button', { name: 'Hanya tahun' }));
    await userEvent.type(screen.getByLabelText('Tanggal lahir'), '19a65');
    expect(screen.getByLabelText('Tanggal lahir')).toHaveValue('1965');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect((await persistedRows()).find(r => r.name === 'Tahun Saja').birth_date).toBe('1965');
  });

  it('tahun perkiraan disimpan dengan awalan ~', async () => {
    const { onClose } = open();
    await userEvent.type(screen.getByLabelText('Nama lengkap'), 'Tahun Kira');
    const lahir = screen.getByLabelText('Tanggal lahir').closest('.pf-field') as HTMLElement;
    await userEvent.click(within(lahir).getByRole('button', { name: 'Tahun perkiraan' }));
    await userEvent.type(screen.getByLabelText('Tanggal lahir'), '1920');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect((await persistedRows()).find(r => r.name === 'Tahun Kira').birth_date).toBe('~1920');
  });

  it('tahun yang belum 4 angka ditolak', async () => {
    const { onClose } = open();
    await userEvent.type(screen.getByLabelText('Nama lengkap'), 'Tahun Pendek');
    const lahir = screen.getByLabelText('Tanggal lahir').closest('.pf-field') as HTMLElement;
    await userEvent.click(within(lahir).getByRole('button', { name: 'Hanya tahun' }));
    await userEvent.type(screen.getByLabelText('Tanggal lahir'), '196');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(await screen.findByText('Tahun harus 4 angka')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('nama yang sudah ada meminta konfirmasi; batal tidak menyimpan', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { onClose } = open();
    await userEvent.type(screen.getByLabelText('Nama lengkap'), 'sugiarto');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining('Sugiarto'));
    expect(onClose).not.toHaveBeenCalled();
    expect((await persistedRows()).filter(r => r.name.toLowerCase() === 'sugiarto')).toHaveLength(1);

    confirmSpy.mockReturnValue(true);
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect((await persistedRows()).filter(r => r.name.toLowerCase() === 'sugiarto')).toHaveLength(2);
    confirmSpy.mockRestore();
  });

  it('kolom Alamat tersimpan, dan muncul sebagai pembeda di peringatan nama kembar', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { onClose } = open();
    await userEvent.type(screen.getByLabelText('Nama lengkap'), 'Budi Baru');
    await userEvent.type(screen.getByLabelText(/Alamat/), 'Jl. Mawar 3, Pare');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect((await persistedRows()).find(r => r.name === 'Budi Baru').address).toBe('Jl. Mawar 3, Pare');
    confirmSpy.mockRestore();

    // Orang kedua bernama sama: peringatan menyebut alamat orang pertama.
    const spy2 = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await useFamilyStore.getState().loadAll();
    document.body.innerHTML = '';
    open();
    await userEvent.type(screen.getByLabelText('Nama lengkap'), 'budi baru');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(spy2).toHaveBeenCalledWith(expect.stringContaining('Jl. Mawar 3, Pare'));
    spy2.mockRestore();
  });
});
