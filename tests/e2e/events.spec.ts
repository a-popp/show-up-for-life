import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Same non-secret test credential pattern as tests/e2e/auth.spec.ts —
// a well-known public example string, not a real secret.
const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  expect(results.violations).toEqual([]);
}

const passphrase = 'e2e correct horse battery staple';

function uniqueEmail(tag: string): string {
  return `e2e-evt-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

async function signUp(page: Page, email: string, displayName: string) {
  await page.goto('/sign-up');
  await page.getByLabel(/^Display name/).fill(displayName);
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

  // Sign-up no longer creates a session: verify through the dev mailbox.
  // The mailbox page is a server-rendered snapshot, so reload until the
  // outbox write becomes visible. Verification auto-signs-in.
  const verifyLink = page
    .locator(`li:has-text("${email}") a[href*="verify-email"]`)
    .first();
  await expect(async () => {
    await page.goto('/dev/mailbox');
    await expect(verifyLink).toBeAttached();
  }).toPass({ timeout: 15_000, intervals: [500, 1_000, 2_000] });
  const href = await verifyLink.getAttribute('href');
  expect(href).toBeTruthy();
  // The verification link is absolute on the auth base URL host
  // (localhost), while the suite drives the app on 127.0.0.1. Rewrite the
  // host so the auto-sign-in session cookie lands on the same host the
  // rest of the test uses.
  const verifyUrl = new URL(href as string);
  verifyUrl.hostname = '127.0.0.1';
  await page.goto(verifyUrl.toString());
  await expect(page).toHaveURL(/\/account/);
}

async function deleteAccount(page: Page) {
  await page.goto('/account/privacy');
  await page
    .getByRole('button', { name: 'I want to delete my account' })
    .click();
  await page.getByLabel(/^Current password/).fill(passphrase);
  await page.getByLabel(/^Type DELETE/).fill('DELETE');
  await page
    .getByRole('button', { name: 'Delete my account permanently' })
    .click();
  await expect(page).toHaveURL(/\/$/, { timeout: 10_000 });
}

/** Dev-mode hydration race guard — see relationships.spec.ts. */
async function clickUntil(
  action: () => Promise<void>,
  evidence: () => Promise<void>,
) {
  await expect(async () => {
    await action();
    await evidence();
  }).toPass({ timeout: 15_000, intervals: [500, 1_000, 2_000] });
}

function futureLocalDatetime(hoursAhead: number): string {
  const date = new Date(Date.now() + hoursAhead * 3600 * 1000);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

test.describe('events lifecycle', () => {
  test('host creates an event, friend commits, dashboard reflects both sides', async ({
    browser,
  }) => {
    const emailA = uniqueEmail('host');
    const emailB = uniqueEmail('guest');
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    try {
      await signUp(pageA, emailA, 'Event Host');
      await signUp(pageB, emailB, 'Event Guest');

      // accessibility: new authenticated pages have no violations
      for (const path of [
        '/events',
        '/events/new',
        '/events/discover',
        '/notifications',
      ]) {
        await pageA.goto(path);
        await expectNoViolations(pageA);
      }

      // Connect via friend code — the proven pattern from relationships.spec.
      await pageA.goto('/friends');
      await pageA.getByRole('button', { name: 'Create a friend code' }).click();
      const codeElement = pageA.getByText(/^[A-Z2-9]{8}$/);
      await expect(codeElement).toBeVisible({ timeout: 10_000 });
      const code = await codeElement.textContent();
      expect(code).toBeTruthy();

      await pageB.goto('/friends');
      await pageB.getByLabel(/^Friend code/).fill(code as string);
      await clickUntil(
        async () => {
          await pageB.getByRole('button', { name: 'Use code' }).click();
        },
        async () => {
          await expect(pageB.getByText('You are now friends.')).toBeVisible({
            timeout: 2_000,
          });
        },
      );

      // A creates a friends-level event.
      await pageA.goto('/events/new');
      await pageA.getByLabel(/^Event title/).fill('E2E board game night');
      await pageA.getByLabel(/^Starts/).fill(futureLocalDatetime(48));
      await pageA
        .getByLabel(/^Commitment cutoff/)
        .fill(futureLocalDatetime(24));
      await pageA.getByLabel('Who can see this event').selectOption('friends');
      await pageA.getByRole('button', { name: 'Create event' }).click();
      await expect(pageA).toHaveURL(/\/events\/[0-9a-f-]{36}/);

      // The detail page shows host view with counts.
      await expect(
        pageA.getByRole('heading', { name: 'E2E board game night' }),
      ).toBeVisible();
      await expect(pageA.getByText(/1 committed/)).toBeVisible();
      await expectNoViolations(pageA);

      // B finds it in discovery and commits.
      await pageB.goto('/events/discover');
      await expect(
        pageB.getByRole('link', { name: 'E2E board game night' }),
      ).toBeVisible();
      await pageB.getByRole('link', { name: 'E2E board game night' }).click();
      await clickUntil(
        async () => {
          await pageB
            .getByRole('button', { name: 'Yes — count me in' })
            .click();
        },
        async () => {
          await expect(
            pageB.getByText('You are committed to attend.'),
          ).toBeVisible();
        },
      );

      // B's dashboard lists the commitment.
      await pageB.goto('/events');
      await expect(
        pageB.getByRole('link', { name: 'E2E board game night' }),
      ).toBeVisible();

      // A sees the count update to 2 committed.
      await pageA.reload();
      await expect(pageA.getByText(/2 committed/)).toBeVisible();
      await expect(pageA.getByText('Event Guest').first()).toBeVisible();
    } finally {
      await deleteAccount(pageA).catch(() => undefined);
      await deleteAccount(pageB).catch(() => undefined);
      await contextA.close();
      await contextB.close();
    }
  });

  test('public event is discoverable by a stranger and committable when direct', async ({
    browser,
  }) => {
    const emailA = uniqueEmail('phost');
    const emailB = uniqueEmail('pstranger');
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    try {
      await signUp(pageA, emailA, 'Public Host');
      await signUp(pageB, emailB, 'Public Stranger');

      await pageA.goto('/events/new');
      await pageA.getByLabel(/^Event title/).fill('E2E public park cleanup');
      await pageA.getByLabel(/^Starts/).fill(futureLocalDatetime(72));
      await pageA.getByLabel('Who can see this event').selectOption('public');
      await pageA.getByLabel('How strangers join').selectOption('direct_rsvp');
      await pageA.getByRole('button', { name: 'Create event' }).click();
      await expect(pageA).toHaveURL(/\/events\/[0-9a-f-]{36}/);

      await pageB.goto('/events/discover');
      await expect(
        pageB.getByRole('link', { name: 'E2E public park cleanup' }),
      ).toBeVisible();
      await pageB
        .getByRole('link', { name: 'E2E public park cleanup' })
        .click();
      await clickUntil(
        async () => {
          await pageB
            .getByRole('button', { name: 'Yes — count me in' })
            .click();
        },
        async () => {
          await expect(
            pageB.getByText('You are committed to attend.'),
          ).toBeVisible();
        },
      );
    } finally {
      await deleteAccount(pageA).catch(() => undefined);
      await deleteAccount(pageB).catch(() => undefined);
      await contextA.close();
      await contextB.close();
    }
  });
});
