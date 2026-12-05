import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SignInForm } from '@/app/(auth)/sign-in/sign-in-form';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const signInEmail = vi.fn();
const signInPasskey = vi.fn();
const verifyTotp = vi.fn();

vi.mock('@/lib/auth-client', () => ({
  authClient: {
    signIn: {
      email: (...args: unknown[]) => signInEmail(...args),
      passkey: (...args: unknown[]) => signInPasskey(...args),
    },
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

  it('shows verification guidance instead of the generic error for unverified email', async () => {
    signInEmail.mockResolvedValue({
      data: null,
      error: { code: 'EMAIL_NOT_VERIFIED', message: 'Email not verified' },
    });
    const user = userEvent.setup();
    render(<SignInForm />);

    await user.type(screen.getByLabelText(/Email address/), 'user@example.com');
    await user.type(screen.getByLabelText(/^Password/), 'a long passphrase');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(
      await screen.findByText(/still needs verification/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/did not match an account/i),
    ).not.toBeInTheDocument();
  });

  it('keeps the generic error for ordinary credential failures', async () => {
    signInEmail.mockResolvedValue({
      data: null,
      error: { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid' },
    });
    const user = userEvent.setup();
    render(<SignInForm />);

    await user.type(screen.getByLabelText(/Email address/), 'user@example.com');
    await user.type(screen.getByLabelText(/^Password/), 'a long passphrase');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(
      await screen.findByText(/did not match an account/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/still needs verification/i),
    ).not.toBeInTheDocument();
  });
});

describe('SignInForm passkey sign-in', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('offers a passkey sign-in button and signs in on success', async () => {
    signInPasskey.mockResolvedValue({
      data: { session: { id: 's' }, user: { id: 'u' } },
      error: null,
    });
    const user = userEvent.setup();
    render(<SignInForm />);

    await user.click(
      screen.getByRole('button', { name: /sign in with a passkey/i }),
    );
    expect(signInPasskey).toHaveBeenCalled();
  });

  it('stays quiet when the passkey ceremony is cancelled', async () => {
    signInPasskey.mockResolvedValue({
      data: null,
      error: { code: 'AUTH_CANCELLED', message: 'cancelled' },
    });
    const user = userEvent.setup();
    render(<SignInForm />);

    await user.click(
      screen.getByRole('button', { name: /sign in with a passkey/i }),
    );

    // Give the promise a chance to resolve, then assert no alarm copy.
    await screen.findByRole('button', { name: /sign in with a passkey/i });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText(/did not complete/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/something went wrong/i)).not.toBeInTheDocument();
  });

  it('points unverified accounts at the password path for a fresh link', async () => {
    signInPasskey.mockResolvedValue({
      data: null,
      error: { code: 'EMAIL_NOT_VERIFIED', message: 'Email not verified' },
    });
    const user = userEvent.setup();
    render(<SignInForm />);

    await user.click(
      screen.getByRole('button', { name: /sign in with a passkey/i }),
    );

    expect(
      await screen.findByText(/sign in with your password/i),
    ).toBeInTheDocument();
  });
});
