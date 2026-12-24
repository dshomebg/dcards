import { fireEvent, render, screen, within } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { describe, expect, it } from 'vitest';

import { LinksFields } from './links-fields';
import { type ProfileFormValues, toFormValues } from './schema';
import { testProfile } from './test-fixtures';

function Harness({ maxLinks }: { readonly maxLinks?: number | null }) {
  const form = useForm<ProfileFormValues>({
    defaultValues: toFormValues(testProfile()),
  });
  return <LinksFields form={form} maxLinks={maxLinks} />;
}

const row = (index: number) =>
  within(screen.getByRole('group', { name: `Линк ${index}` }));
const field = (index: number, label: string) =>
  row(index).getByLabelText<HTMLInputElement>(label);
const LABEL = 'Надпис (по желание)';

describe('LinksFields', () => {
  it('renders a row per link with type, label, value and visibility', () => {
    render(<Harness />);
    expect(field(1, 'Вид').value).toBe('phone');
    expect(field(1, 'Телефонен номер').value).toBe('+359881234567');
    expect(field(1, LABEL).placeholder).toBe('например Служебен');
    expect(field(2, LABEL).value).toBe('Пиши ми');
    const switches = screen.getAllByRole<HTMLInputElement>('switch');
    expect(switches.map((s) => s.checked)).toEqual([true, false, true]);
  });

  it('renames the value field when the type changes', () => {
    render(<Harness />);
    fireEvent.change(field(1, 'Вид'), { target: { value: 'website' } });
    expect(field(1, 'Адрес на сайта').value).toBe('+359881234567');
  });

  it('warns above the plan cap and clears once enough rows are removed', () => {
    render(<Harness maxLinks={2} />);
    expect(screen.getByRole('alert').textContent).toContain('Премахни 1');

    fireEvent.click(screen.getAllByRole('button', { name: 'Премахни' })[2]!);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('never warns without a cap', () => {
    render(<Harness />);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('adds a row and removes it', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Добави линк' }));
    expect(screen.getByRole('group', { name: 'Линк 4' })).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Премахни' })[3]!);
    expect(screen.queryByRole('group', { name: 'Линк 4' })).toBeNull();
  });

  it('moves the first row down, swapping the two; edges are disabled', () => {
    render(<Harness />);
    const up1 = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Линк 1: нагоре',
    });
    const down3 = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Линк 3: надолу',
    });
    expect(up1.disabled).toBe(true);
    expect(down3.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Линк 1: надолу' }));
    expect(field(1, 'Имейл адрес').value).toBe('ivan@demo.bg');
    expect(field(2, 'Телефонен номер').value).toBe('+359881234567');
  });
});
