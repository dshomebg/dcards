import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const actions = vi.hoisted(() => ({
  changeLoginEmailAction: vi.fn(),
  createPasswordLinkAction: vi.fn(),
  sendPasswordLinkAction: vi.fn(),
}));
vi.mock('./actions', () => actions);

const { LoginEmailHelp, PasswordHelp } = await import('./account-support');

beforeEach(() => vi.resetAllMocks());

const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));

describe('PasswordHelp', () => {
  it('shows the link and hides it once a newer one is sent', async () => {
    actions.createPasswordLinkAction.mockResolvedValue({
      ok: true,
      url: 'https://x.bg/r',
    });
    actions.sendPasswordLinkAction.mockResolvedValue({
      ok: true,
      message: 'Изпратен.',
    });
    render(<PasswordHelp userId="u" email="a@x.bg" />);
    press('Покажи линк');
    expect(await screen.findByDisplayValue('https://x.bg/r')).toBeTruthy();
    press(/Изпрати линк/);
    expect(await screen.findByText('Изпратен.')).toBeTruthy();
    expect(screen.queryByDisplayValue('https://x.bg/r')).toBeNull();
  });

  it('says so when the server is unreachable', async () => {
    actions.createPasswordLinkAction.mockRejectedValue(new Error('net'));
    render(<PasswordHelp userId="u" email="a@x.bg" />);
    press('Покажи линк');
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Няма връзка',
    );
  });
});

describe('LoginEmailHelp', () => {
  it('changes nothing before the confirmation', async () => {
    actions.changeLoginEmailAction.mockResolvedValue({
      ok: true,
      message: 'Готово.',
    });
    render(<LoginEmailHelp userId="u" email="a@x.bg" />);
    fireEvent.change(screen.getByLabelText('Нов имейл за вход'), {
      target: { value: 'b@x.bg' },
    });
    press('Смени имейла');
    expect(actions.changeLoginEmailAction).not.toHaveBeenCalled();
    const confirm = screen.getAllByRole('button', { name: 'Смени имейла' })[1];
    if (confirm !== undefined) fireEvent.click(confirm);
    await waitFor(() =>
      expect(actions.changeLoginEmailAction).toHaveBeenCalledWith(
        'u',
        'b@x.bg',
      ),
    );
  });
});
