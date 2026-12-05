import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SignInForm } from '@/app/(auth)/sign-in/sign-in-form';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const signInEmail = vi.fn();
const verifyTotp = vi.fn();

vi.mock('@/lib/auth-client', () => ({
  authClient: {
    signIn: { email: (...args: unknown[]) => signInEmail(...args) },
    twoFactor: { verifyTotp: (...args: unknown[]) => verifyTotp(...args) },
  },
}));

describe('SignInForm two-factor step', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('starts the authenticator-code input empty after the credentials step', async () => {
    signInEmail.mockResolvedValue({
      data: { twoFactorRedirect: true },
      error: null,
    });
    const password = 'correct horse battery staple';
    const user = userEvent.setup();
    render(<SignInForm />);

    await user.type(screen.getByLabelText(/Email address/), 'user@example.com');
    await user.type(screen.getByLabelText(/^Password/), password);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    const codeInput = await screen.findByLabelText(/Authenticator code/);
    expect(codeInput).toHaveValue('');
  });

  it('does not expose the typed password anywhere after the step change', async () => {
    signInEmail.mockResolvedValue({
      data: { twoFactorRedirect: true },
      error: null,
    });
    const password = 'correct horse battery staple';
    const user = userEvent.setup();
    const { container } = render(<SignInForm />);

    await user.type(screen.getByLabelText(/Email address/), 'user@example.com');
    await user.type(screen.getByLabelText(/^Password/), password);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await screen.findByLabelText(/Authenticator code/);

    const inputs = Array.from(container.querySelectorAll('input'));
    for (const input of inputs) {
      expect(input.value).not.toBe(password);
    }
    expect(container.textContent ?? '').not.toContain(password);
  });
});
