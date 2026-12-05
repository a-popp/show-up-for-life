export function renderExistingAccountSignUpEmail(): {
  subject: string;
  text: string;
  html: string;
} {
  const subject = 'Someone tried to sign up with your email address';
  const text = [
    'Hello,',
    '',
    'Someone just tried to create a Show Up For Life account using this email address, which already belongs to an account.',
    '',
    'If this was you, you can simply sign in — or use the password reset link on the sign-in page if you have forgotten your password.',
    '',
    'If this was not you, you do not need to do anything. Your account is unchanged, and the person who tried was not told whether an account exists for this address.',
    '',
    '— Show Up For Life',
  ].join('\n');
  const html =
    '<p>Hello,</p>' +
    '<p>Someone just tried to create a Show Up For Life account using this email address, which already belongs to an account.</p>' +
    '<p>If this was you, you can simply sign in — or use the password reset link on the sign-in page if you have forgotten your password.</p>' +
    '<p>If this was not you, you do not need to do anything. Your account is unchanged, and the person who tried was not told whether an account exists for this address.</p>' +
    '<p>— Show Up For Life</p>';

  return { subject, text, html };
}
