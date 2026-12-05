import { expect, test, type Page } from '@playwright/test';

// Passkeys are bound to the relying-party host (localhost in dev), so
// this suite drives the app on localhost rather than the default
// 127.0.0.1 — the WebAuthn origin must match the rpID.
const appHost = 'http://localhost:3000';

const passphrase = 'e2e correct horse battery staple';

function uniqueEmail(): string {
  return `e2e-pk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

async function signUpAndVerify(page: Page, email: string) {
  await page.goto(`${appHost}/sign-up`);
  await page.getByLabel(/^Display name/).fill('Passkey Tester');
  await page.getByLabel(/^Email address/).fill(email);
  await page.getByLabel(/^Password/).fill(passphrase);
  await page.getByLabel(/^Confirm password/).fill(passphrase);
  await page
    .getByRole('checkbox', { name: /18 years of age or older/ })
    .check();
  await page.getByRole('checkbox', { name: /privacy notice/ }).check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(/verification link is on its way/i)).toBeVisible({
    timeout: 10_000,
  });

  const verifyLink = page
    .locator(`li:has-text("${email}") a[href*="verify-email"]`)
    .first();
  await expect(async () => {
    await page.goto(`${appHost}/dev/mailbox`);
    await expect(verifyLink).toBeAttached();
  }).toPass({ timeout: 15_000, intervals: [500, 1_000, 2_000] });
  const href = await verifyLink.getAttribute('href');
  expect(href).toBeTruthy();
  await page.goto(href as string);
  await expect(page).toHaveURL(/\/account/);
}

test.describe('passkey lifecycle', () => {
  test('register a passkey and sign in with it', async ({ page, context }) => {
    const email = uniqueEmail();
    await signUpAndVerify(page, email);

    // Virtual authenticator: internal platform transport, user verification
    // supported and satisfied — matches the server UV-required policy.
    const cdp = await context.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', {
      options: {
        protocol: 'ctap2',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });

    // --- register ---
    await page.goto(`${appHost}/account/security`);
    await page.getByRole('button', { name: /register a passkey/i }).click();
    await expect(page.getByText(/passkey registered/i)).toBeVisible({
      timeout: 10_000,
    });

    // --- sign out ---
    await page.goto(`${appHost}/account`);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/$/);

    // --- sign in with the passkey, no password ---
    await page.goto(`${appHost}/sign-in`);
    await page.getByRole('button', { name: /sign in with a passkey/i }).click();
    await expect(page).toHaveURL(/\/account/, { timeout: 15_000 });
    await expect(
      page.getByRole('heading', { name: 'Your account' }),
    ).toBeVisible();

    // --- cleanup: delete the account ---
    await page.goto(`${appHost}/account/privacy`);
    await page
      .getByRole('button', { name: 'I want to delete my account' })
      .click();
    await page.getByLabel(/^Current password/).fill(passphrase);
    await page.getByLabel(/^Type DELETE/).fill('DELETE');
    await page
      .getByRole('button', { name: 'Delete my account permanently' })
      .click();
    await expect(page).toHaveURL(/\/$/, { timeout: 10_000 });
  });
});
