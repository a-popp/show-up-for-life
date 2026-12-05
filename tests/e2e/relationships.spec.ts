import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  expect(results.violations).toEqual([]);
}

// Same non-secret test credential pattern as tests/e2e/auth.spec.ts —
// a well-known public example string, not a real secret.
const passphrase = 'e2e correct horse battery staple';

function uniqueEmail(tag: string): string {
  return `e2e-rel-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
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

/**
 * Dev-mode hydration race guard: server-rendered pages are visible before
 * client handlers attach, so a single click can silently no-op. Retrying
 * the click until the expected mutation evidence appears is harmless
 * because the UI state change removes or disables the control.
 */
async function clickUntil(
  action: () => Promise<void>,
  evidence: () => Promise<void>,
) {
  await expect(async () => {
    await action();
    await evidence();
  }).toPass({ timeout: 15_000, intervals: [500, 1_000, 2_000] });
}

test.describe('relationships and groups lifecycle', () => {
  test('two users connect, form a group, and owner deletion archives it', async ({
    browser,
  }) => {
    const emailA = uniqueEmail('a');
    const emailB = uniqueEmail('b');
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    try {
      await signUp(pageA, emailA, 'E2E User A');
      await signUp(pageB, emailB, 'E2E User B');

      // --- accessibility: new authenticated pages have no violations ---
      await pageA.goto('/friends');
      await expectNoViolations(pageA);
      await pageA.goto('/groups');
      await expectNoViolations(pageA);
      await pageA.goto('/groups/discover');
      await expectNoViolations(pageA);
      await pageA.goto('/friends/blocked');
      await expectNoViolations(pageA);

      // --- A creates a friend code; B redeems it ---
      await pageA.goto('/friends');
      await pageA.getByRole('button', { name: 'Create a friend code' }).click();
      const codeElement = pageA.getByText(/^[A-Z2-9]{8}$/);
      await expect(codeElement).toBeVisible({ timeout: 10_000 });
      const code = await codeElement.textContent();
      expect(code).toBeTruthy();

      await pageB.goto('/friends');
      await pageB.getByLabel(/^Friend code/).fill(code as string);
      await clickUntil(
        () => pageB.getByRole('button', { name: 'Use code' }).click(),
        () =>
          expect(pageB.getByText('You are now friends.')).toBeVisible({
            timeout: 2_000,
          }),
      );

      // --- both see the friendship ---
      await pageA.reload();
      await expect(pageA.getByText('E2E User B').first()).toBeVisible();
      await expect(pageB.getByText('E2E User A').first()).toBeVisible();

      // --- A creates a group and invites B ---
      await pageA.goto('/groups');
      await pageA.getByLabel(/^Group name/).fill('E2E Test Group');
      await pageA.getByRole('button', { name: 'Create group' }).click();
      await expect(pageA).toHaveURL(/\/groups\/[0-9a-f-]{36}/);

      await clickUntil(
        () => pageA.getByRole('button', { name: 'Invite' }).first().click(),
        () =>
          expect(pageA.getByText('Invited').first()).toBeVisible({
            timeout: 2_000,
          }),
      );

      // --- B sees and accepts the invitation ---
      await pageB.goto('/groups');
      await expect(pageB.getByText(/invited you to/).first()).toBeVisible({
        timeout: 10_000,
      });
      await clickUntil(
        () => pageB.getByRole('button', { name: 'Accept' }).first().click(),
        () =>
          expect(pageB.getByText(/invited you to/)).not.toBeVisible({
            timeout: 2_000,
          }),
      );
      await expect(
        pageB.getByRole('link', { name: 'E2E Test Group' }),
      ).toBeVisible({ timeout: 10_000 });

      // --- both see two members ---
      const groupUrl = pageA.url();
      await pageA.reload();
      await expect(
        pageA.getByRole('heading', { name: 'Members (2)' }),
      ).toBeVisible({ timeout: 10_000 });

      await pageB.goto(groupUrl);
      await expect(
        pageB.getByRole('heading', { name: 'Members (2)' }),
      ).toBeVisible();

      // --- B blocks A (the owner). The governance-conflict warning must
      // appear, and inside the group B still sees the owner. ---
      await pageB.getByRole('button', { name: 'Block' }).first().click();
      await expect(pageB.getByRole('dialog')).toBeVisible();
      await expect(
        pageB.getByText(/share group responsibilities/),
      ).toBeVisible();
      await pageB.getByRole('button', { name: 'Block them' }).click();
      await expect(pageB.getByRole('dialog')).not.toBeVisible({
        timeout: 10_000,
      });

      await pageB.reload();
      await expect(pageB.getByText('E2E User A').first()).toBeVisible();
      await pageB.goto('/friends');
      await expect(pageB.getByText('No friends yet')).toBeVisible();

      // --- A deletes their account; group archives (no successor) ---
      await deleteAccount(pageA);

      // --- B still sees the group, marked archived ---
      await pageB.goto('/groups');
      await expect(pageB.getByText('E2E Test Group').first()).toBeVisible();
      await expect(pageB.getByText('Archived').first()).toBeVisible();

      await deleteAccount(pageB);
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });

  test('group discovery exposes count only and invite-only stays hidden', async ({
    browser,
  }) => {
    const emailOwner = uniqueEmail('owner');
    const emailSearcher = uniqueEmail('searcher');
    const contextOwner = await browser.newContext();
    const contextSearcher = await browser.newContext();
    const pageOwner = await contextOwner.newPage();
    const pageSearcher = await contextSearcher.newPage();

    try {
      await signUp(pageOwner, emailOwner, 'E2E Owner');
      await signUp(pageSearcher, emailSearcher, 'E2E Searcher');

      // Owner creates an invite-only and a public group with a shared marker.
      const marker = `e2etok${Math.random().toString(36).slice(2, 8)}`;
      for (const [name, visibility] of [
        [`${marker} hidden`, 'Invite only'],
        [`${marker} open`, 'Public, join instantly'],
      ] as const) {
        await pageOwner.goto('/groups');
        await pageOwner.getByLabel(/^Group name/).fill(name);
        await pageOwner
          .getByRole('radio', { name: new RegExp(visibility) })
          .check();
        await pageOwner.getByRole('button', { name: 'Create group' }).click();
        await expect(pageOwner).toHaveURL(/\/groups\/[0-9a-f-]{36}/);
      }

      // Searcher finds only the public one, with a member count.
      await pageSearcher.goto('/groups/discover');
      await pageSearcher.getByLabel(/^Search groups/).fill(marker);
      await pageSearcher.getByRole('button', { name: 'Search' }).click();
      await expect(pageSearcher.getByText(`${marker} open`)).toBeVisible({
        timeout: 10_000,
      });
      await expect(pageSearcher.getByText('1 member')).toBeVisible();
      await expect(
        pageSearcher.getByText(`${marker} hidden`),
      ).not.toBeVisible();

      // Joining the public group is instant.
      await clickUntil(
        () => pageSearcher.getByRole('button', { name: 'Join group' }).click(),
        () =>
          expect(
            pageSearcher.getByText('You have joined the group.'),
          ).toBeVisible({ timeout: 2_000 }),
      );

      await deleteAccount(pageOwner);
      await deleteAccount(pageSearcher);
    } finally {
      await contextOwner.close();
      await contextSearcher.close();
    }
  });
});
