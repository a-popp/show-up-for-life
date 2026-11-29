export function renderVerificationEmail(url: string): {
  subject: string;
  text: string;
  html: string;
} {
  const subject = 'Verify your email for Show Up For Life';
  const text = [
    'Hello,',
    '',
    'Please verify your email address for Show Up For Life by opening this link:',
    '',
    url,
    '',
    'The link expires in 1 hour. If you did not create an account, you can ignore this email.',
    '',
    '— Show Up For Life',
  ].join('\n');
  const html = `<p>Hello,</p><p>Please verify your email address for Show Up For Life:</p><p><a href="${url}">Verify my email address</a></p><p>The link expires in 1 hour. If you did not create an account, you can ignore this email.</p><p>— Show Up For Life</p>`;

  return { subject, text, html };
}
