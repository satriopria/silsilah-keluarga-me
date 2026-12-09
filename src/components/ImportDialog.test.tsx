import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ImportDialog } from './ImportDialog';

describe('ImportDialog', () => {
  it('menempel teks JSON lalu mengimpor', async () => {
    const onImport = vi.fn().mockResolvedValue(null);
    render(<ImportDialog onImport={onImport} onClose={() => {}} />);
    await userEvent.click(screen.getByLabelText('Atau tempel teks JSON'));
    await userEvent.paste('{"persons":[]}');
    await userEvent.click(screen.getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(onImport).toHaveBeenCalledWith('{"persons":[]}'));
  });

  it('memilih file mengisi teks dan galat impor ditampilkan', async () => {
    const onImport = vi.fn().mockResolvedValue('Import gagal: contoh');
    const { container } = render(<ImportDialog onImport={onImport} onClose={() => {}} />);
    const file = new File(['{"persons":[1]}'], 'cadangan.json', { type: 'application/json' });
    await userEvent.upload(container.querySelector('input[type=file]') as HTMLInputElement, file);
    expect(await screen.findByText('File: cadangan.json')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Import gagal: contoh');
    expect(onImport).toHaveBeenCalledWith('{"persons":[1]}');
  });

  it('menolak import bila kosong', async () => {
    const onImport = vi.fn();
    render(<ImportDialog onImport={onImport} onClose={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onImport).not.toHaveBeenCalled();
  });
});
