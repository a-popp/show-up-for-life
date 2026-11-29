export function renderPasswordResetEmail(url: string): {
  subject: string;
  text: string;
  html: string;
} {
  const subject = 'Reset your Show Up For Life password';
  const text = [
    'Hello,',
    '',
    'A password reset was requested for your Show Up For Life account. You can choose a new password here:',
    '',
    url,
    '',
    'The link expires in 1 hour. If you did not request this, you can ignore this email — your password will stay the same.',
    '',
    '— Show Up For Life',
  ].join('\n');
  const html = `<p>Hello,</p><p>A password reset was requested for your Show Up For Life account. You can choose a new password here:</p><p><a href="${url}">Reset my password</a></p><p>The link expires in 1 hour. If you did not request this, you can ignore this email — your password will stay the same.</p><p>— Show Up For Life</p>`;

  return { subject, text, html };
}
