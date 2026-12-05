/**
 * Captures screenshots of key pages into ui-snapshots/ for visual review.
 *
 * Snapshots are ephemeral working artifacts: fixed filenames are overwritten
 * on every run (no timestamped accumulation), and ui-snapshots/ is gitignored
 * so images never reach the remote. Requires a dev server already running
 * (npm run dev) or PLAYWRIGHT_BASE_URL pointing at one.
 *
 * Usage: node scripts/capture-pages.mjs [route-filter]
 */

import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:3000';
const outDir = path.resolve('ui-snapshots');
const filter = process.argv[2];

// Non-secret test credential — same well-known example pattern as the e2e
// specs; only ever used against the local dev server.
const passphrase = 'e2e correct horse battery staple';
const runId = Date.now();

const publicPages = [
  { route: '/', name: 'home' },
  { route: '/sign-in', name: 'sign-in' },
  { route: '/sign-up', name: 'sign-up' },
];

const authedPages = [
  { route: '/events', name: 'events' },
  { route: '/events/new', name: 'events-new' },
  { route: '/events/discover', name: 'events-discover' },
  { route: '/friends', name: 'friends' },
  { route: '/groups', name: 'groups' },
  { route: '/account', name: 'account' },
];

const viewports = [
  { width: 1280, height: 900, tag: 'desktop' },
  { width: 390, height: 844, tag: 'mobile' },
];

async function signUp(page, viewportTag) {
  // Unique email per viewport: desktop and mobile runs share one database,
  // so a single constant would collide on the second sign-up.
  const email = `snapshot-${runId}-${viewportTag}@example.test`;
  await page.goto('/sign-up');
  await page.getByLabel(/^Display name/).fill('Snapshot Reviewer');
  await page.getByLabel(/^Email address/).fill(email);
  await page.getByLabel(/^Password/).fill(passphrase);
  await page.getByLabel(/^Confirm password/).fill(passphrase);
  await page
    .getByRole('checkbox', { name: /18 years of age or older/ })
    .check();
  await page.getByRole('checkbox', { name: /privacy notice/ }).check();

  // Dev-mode hydration race: the first click can land before hydration.
  // Retry the click until the check-your-email state appears (same
  // pattern as the e2e specs' clickUntil guard). Sign-up no longer
  // creates a session — verification is required first.
  let submitted = false;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    await page.getByRole('button', { name: 'Create account' }).click();
    try {
      await page
        .getByText(/verification link is on its way/i)
        .waitFor({ timeout: 4_000 });
      submitted = true;
      break;
    } catch {
      // success state did not appear yet — retry the click
    }
  }
  if (!submitted) {
    throw new Error('sign-up success state did not appear after retries');
  }

  // Verify through the dev mailbox; verification auto-signs-in.
  const verifyLink = page
    .locator(`li:has-text("${email}") a[href*="verify-email"]`)
    .first();
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await page.goto('/dev/mailbox');
    if ((await verifyLink.count()) > 0) {
      break;
    }
    await page.waitForTimeout(1_000);
  }
  const href = await verifyLink.getAttribute('href');
  if (!href) {
    throw new Error('verification email did not appear in the dev mailbox');
  }
  // The verification link is absolute on the auth base URL host
  // (localhost); rewrite it so the session cookie lands on the host this
  // script drives (127.0.0.1 by default).
  const verifyUrl = new URL(href);
  verifyUrl.hostname = new URL(baseURL).hostname;
  await page.goto(verifyUrl.toString());
  await page.waitForURL(/\/account/, { timeout: 10_000 });
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.launch();
  let captured = 0;
  let failed = 0;

  try {
    for (const viewport of viewports) {
      const context = await browser.newContext({
        baseURL,
        viewport: { width: viewport.width, height: viewport.height },
      });
      const page = await context.newPage();
      page.setDefaultTimeout(15_000);

      let authed = false;
      const isAuthedTarget = (target) =>
        authedPages.some((t) => t.name === target.name);

      for (const target of [...publicPages, ...authedPages]) {
        if (filter && target.name !== filter) continue;
        try {
          if (isAuthedTarget(target) && !authed) {
            await signUp(page, viewport.tag);
            authed = true;
          }
          await page.goto(target.route, { waitUntil: 'networkidle' });
          const file = path.join(outDir, `${target.name}-${viewport.tag}.png`);
          await page.screenshot({ path: file, fullPage: true });
          captured += 1;
          console.log(`captured ${target.name}-${viewport.tag}.png`);
        } catch (error) {
          failed += 1;
          const firstLine = String(error).split('\n')[0];
          console.error(`FAILED ${target.name}-${viewport.tag}: ${firstLine}`);
        }
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }

  console.log(
    `done: ${captured} snapshots in ui-snapshots/ (${failed} failed)`,
  );
  if (captured === 0) {
    console.error(
      'nothing captured — is the dev server running? (npm run dev, or set PLAYWRIGHT_BASE_URL)',
    );
    process.exit(1);
  }
}

main();
