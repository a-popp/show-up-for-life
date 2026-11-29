import { describe, expect, it } from 'vitest';
import { renderPasswordResetEmail } from '@/server/email/templates/password-reset';
import { renderVerificationEmail } from '@/server/email/templates/verification';

describe('email templates', () => {
  it('verification email includes the url in text and html', () => {
    const url = 'http://localhost:3000/api/auth/verify-email?token=abc';
    const rendered = renderVerificationEmail(url);
    expect(rendered.text).toContain(url);
    expect(rendered.html).toContain(`href="${url}"`);
    expect(rendered.subject).toBeTruthy();
    expect(rendered.text).toContain('ignore this email');
  });

  it('password reset email includes the url and reassurance copy', () => {
    const url = 'http://localhost:3000/reset-password?token=xyz';
    const rendered = renderPasswordResetEmail(url);
    expect(rendered.text).toContain(url);
    expect(rendered.html).toContain(`href="${url}"`);
    expect(rendered.text).toContain('your password will stay the same');
  });
});
