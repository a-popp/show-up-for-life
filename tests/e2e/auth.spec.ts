import { expect, test } from '@playwright/test';

const passphrase = 'e2e correct horse battery staple';

function uniqueEmail(): string {
  return `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

test.describe('account lifecycle', () => {
  test('sign up, verify, update profile, export, and delete', async ({
    page,
  }) => {
    const email = uniqueEmail();

    // --- sign up ---
    await page.goto('/sign-up');
    await page.getByLabel(/^Display name/).fill('E2E Tester');
    await page.getByLabel(/^Email address/).fill(email);
    await page.getByLabel(/^Password/).fill(passphrase);
    await page.getByLabel(/^Confirm password/).fill(passphrase);
    await page
      .getByRole('checkbox', { name: /18 years of age or older/ })
      .check();
    await page.getByRole('checkbox', { name: /privacy notice/ }).check();
    await page.getByRole('button', { name: 'Create account' }).click();

    // --- sign-up does not create a session: verification comes first ---
    await expect(
      page.getByText(/verification link is on its way/i),
    ).toBeVisible({ timeout: 10_000 });

    // --- password sign-in is blocked until the email is verified ---
    await page.goto('/sign-in');
    await page.getByLabel(/^Email address/).fill(email);
    await page.getByLabel(/^Password/).fill(passphrase);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByText(/still needs verification/i)).toBeVisible({
      timeout: 10_000,
    });

    // --- verify email through the dev mailbox; auto-signs-in ---
    const verifyLink = page
      .locator(`li:has-text("${email}") a[href*="verify-email"]`)
      .first();
    await expect(async () => {
      await page.goto('/dev/mailbox');
      await expect(verifyLink).toBeAttached();
    }).toPass({ timeout: 15_000, intervals: [500, 1_000, 2_000] });
    const href = await verifyLink.getAttribute('href');
    expect(href).toBeTruthy();
    // Same localhost-vs-127.0.0.1 host rewrite as the shared sign-up
    // helpers: the session cookie must land on the host the test drives.
    const verifyUrl = new URL(href as string);
    verifyUrl.hostname = '127.0.0.1';
    await page.goto(verifyUrl.toString());

    await expect(page).toHaveURL(/\/account/);
    await expect(
      page.getByRole('heading', { name: 'Your account' }),
    ).toBeVisible();

    // --- profile update ---
    await page.goto('/account/profile');
    await page.getByLabel(/^Display name/).fill('E2E Renamed');
    await page.getByLabel(/^Time zone/).selectOption('America/Chicago');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText(/profile has been saved/i)).toBeVisible({
      timeout: 10_000,
    });

    // --- sign out and back in ---
    await page.goto('/account');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto('/sign-in');
    await page.getByLabel(/^Email address/).fill(email);
    await page.getByLabel(/^Password/).fill(passphrase);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/\/account/);
    await expect(page.getByText('E2E Renamed').first()).toBeVisible();

    // --- security page renders sessions and passkey sections ---
    await page.goto('/account/security');
    await expect(
      page.getByRole('heading', { name: 'Active sessions' }),
    ).toBeVisible();
    await expect(page.getByText(/This session/).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Passkeys' })).toBeVisible();

    // --- export produces a JSON download ---
    await page.goto('/account/privacy');
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('link', { name: /download/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.json$/);

    // --- delete account (self-cleaning) ---
    await page
      .getByRole('button', { name: 'I want to delete my account' })
      .click();
    await page.getByLabel(/^Current password/).fill(passphrase);
    await page.getByLabel(/^Type DELETE/).fill('DELETE');
    await page
      .getByRole('button', { name: 'Delete my account permanently' })
      .click();
    await expect(page).toHaveURL(/\/$/, { timeout: 10_000 });

    // --- sign-in after deletion fails ---
    await page.goto('/sign-in');
    await page.getByLabel(/^Email address/).fill(email);
    await page.getByLabel(/^Password/).fill(passphrase);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByText(/did not match an account/i)).toBeVisible({
      timeout: 10_000,
    });
  });
});
