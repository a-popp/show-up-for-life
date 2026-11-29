import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppShell } from '@/components/layout/app-shell';

vi.mock('@/server/auth-session', () => ({
  getSession: vi.fn(async () => null),
}));

describe('AppShell', () => {
  it('renders semantic landmarks and a skip link', async () => {
    render(
      await AppShell({
        children: <p>Shell content</p>,
      }),
    );

    const skipLink = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skipLink).toHaveAttribute('href', '#main-content');
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(
      screen.getByRole('navigation', { name: 'Primary navigation' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveTextContent('Shell content');
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
  });

  it('shows sign-in and create-account links when signed out', async () => {
    render(
      await AppShell({
        children: <p>Shell content</p>,
      }),
    );

    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/sign-in',
    );
    expect(
      screen.getByRole('link', { name: 'Create account' }),
    ).toHaveAttribute('href', '/sign-up');
  });
});
