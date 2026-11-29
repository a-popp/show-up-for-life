import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  expect(results.violations).toEqual([]);
}

test.describe('accessibility smoke', () => {
  test('home page has no WCAG 2.x A/AA axe violations', async ({ page }) => {
    await page.goto('/');
    await expectNoViolations(page);
  });

  test('not-found page is titled and has no WCAG 2.x A/AA axe violations', async ({
    page,
  }) => {
    await page.goto('/this-page-does-not-exist');

    await expect(page).toHaveTitle(/Page not found/);
    await expectNoViolations(page);
  });

  for (const path of [
    '/sign-up',
    '/sign-in',
    '/forgot-password',
    '/reset-password',
    '/privacy',
  ]) {
    test(`${path} has no WCAG 2.x A/AA axe violations`, async ({ page }) => {
      await page.goto(path);
      await expectNoViolations(page);
    });
  }
});
