import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PersonList } from './PersonList';
import type { Person } from '../db/database';

const mk = (id: string, name: string, extra: Partial<Person> = {}): Person => ({
  id, name, gender: 'male', isAlive: true, spouseIds: [], divorcedIds: [], childIds: [], generation: 0,
  createdAt: 't', updatedAt: 't', ...extra,
});

describe('PersonList', () => {
  it('menandai anggota wafat dengan Alm./Almh. dan rentang tahun', () => {
    render(<PersonList onSelect={() => {}} persons={[
      mk('a', 'Hidup', { birthDate: '1990-01-01' }),
      mk('b', 'Wafat', { isAlive: false, birthDate: '1920-01-01', deathDate: '2001-02-03' }),
    ]} />);
    expect(screen.getByText('Alm.')).toBeInTheDocument();
    expect(screen.queryByText('†')).toBeNull();
    expect(screen.getByText('1920–2001')).toBeInTheDocument();
    expect(screen.getByText('Wafat').closest('button')).toHaveClass('wafat');
    expect(screen.getByText('Hidup').closest('button')).not.toHaveClass('wafat');
  });

  it('urut abjad dan memanggil onSelect dengan id', async () => {
    const onSelect = vi.fn();
    render(<PersonList onSelect={onSelect} persons={[mk('z', 'Zainal'), mk('a', 'Adi')]} />);
    const rows = screen.getAllByRole('button');
    expect(rows[0]).toHaveTextContent('Adi');
    await userEvent.click(rows[1]);
    expect(onSelect).toHaveBeenCalledWith('z');
  });
});
