import { expect, type Page } from '@playwright/test';

export interface ErrorGuard {
  assertClean: () => void;
  errors: string[];
}

const FATAL_ERROR_PATTERNS = [
  /\bTypeError\b/,
  /\bReferenceError\b/,
  /\bSyntaxError\b/,
  /\bRangeError\b/,
  /\bUncaught\b/i,
  /\bReact\b/,
  /Minified React error/i,
  /Cannot read properties/i,
  /Cannot access .* before initialization/i,
  /is not a function/i,
  /Maximum update depth exceeded/i,
];

const BENIGN_CONSOLE_PATTERNS = [
  /firestore\.googleapis\.com/i,
  /Failed to load resource: the server responded with a status of 403/i,
  /\bFirestore\b.*(permission|offline|unavailable|denied|skipped)/i,
  /Missing or insufficient permissions/i,
  /\bnetwork\b.*(error|offline|unavailable)/i,
  /Failed to fetch/i,
  /net::ERR_/i,
];

function isBenignConsoleError(text: string): boolean {
  if (FATAL_ERROR_PATTERNS.some((pattern) => pattern.test(text))) {
    return false;
  }
  return BENIGN_CONSOLE_PATTERNS.some((pattern) => pattern.test(text));
}

export function attachErrorGuards(page: Page): ErrorGuard {
  const errors: string[] = [];

  page.on('pageerror', (err) => {
    const detail = err.stack ? `${err.message}\n${err.stack}` : err.message;
    errors.push(`[pageerror] ${detail}`);
  });

  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (!isBenignConsoleError(text)) {
      errors.push(`[console.error] ${text}`);
    }
  });

  return {
    errors,
    assertClean: () => {
      expect(
        errors,
        `Unexpected runtime/console errors detected:\n${errors.join('\n---\n')}`
      ).toEqual([]);
    },
  };
}

export async function skipPreloader(page: Page): Promise<void> {
  const guestCta = page.getByRole('button', {
    name: /Entrar como visitante|Entrar com a visitant/i,
  });
  const preloaderButton = page.getByRole('button', {
    name: /Mollet\s*·\s*Gallecs/i,
  });

  await expect(guestCta.or(preloaderButton).first()).toBeVisible({ timeout: 15_000 });

  if (!(await guestCta.isVisible())) {
    if (await preloaderButton.isVisible()) {
      await preloaderButton.click();
    }
  }

  await expect(guestCta).toBeVisible({ timeout: 15_000 });
}

export async function openDemoAccordion(page: Page): Promise<void> {
  const demoOption = page.getByRole('button', { name: /Miembro Shaleta/i });
  if (await demoOption.isVisible()) {
    return;
  }

  const accordionTrigger = page.getByRole('button', {
    name: /Acceso demo r[aá]pido|Acc[eé]s demo r[aà]pid/i,
  });
  await expect(accordionTrigger).toBeVisible({ timeout: 10_000 });
  await accordionTrigger.click();
  await expect(demoOption).toBeVisible({ timeout: 10_000 });
}

export async function enterProtectedDemo(
  page: Page,
  labelRegex: RegExp,
  pin = '2027'
): Promise<void> {
  await openDemoAccordion(page);

  const profileButton = page.getByRole('button', { name: labelRegex });
  await expect(profileButton).toBeVisible({ timeout: 10_000 });
  await profileButton.click();

  const pinInput = page.locator('form input[type="password"][inputmode="numeric"]');
  await expect(pinInput).toBeVisible({ timeout: 10_000 });

  const pinForm = pinInput.locator('xpath=ancestor::form[1]');
  const submitButton = pinForm.getByRole('button', { name: /^Entrar$/i });

  await pinInput.fill('0000');
  await submitButton.click();
  await expect(
    pinForm.getByText(/C[oó]digo incorrecto|Codi incorrecte/i)
  ).toBeVisible({ timeout: 10_000 });

  await pinInput.fill(pin);
  await submitButton.click();
  await expect(pinInput).toBeHidden({ timeout: 10_000 });
}

export async function enterDirectDemo(
  page: Page,
  labelRegex: RegExp
): Promise<void> {
  await openDemoAccordion(page);

  const profileButton = page.getByRole('button', { name: labelRegex });
  await expect(profileButton).toBeVisible({ timeout: 10_000 });
  await profileButton.click();

  const pinInput = page.locator('form input[type="password"][inputmode="numeric"]');
  await expect(pinInput).toHaveCount(0);

  const guestCta = page.getByRole('button', {
    name: /Entrar como visitante|Entrar com a visitant/i,
  });
  await expect(guestCta).toBeHidden({ timeout: 15_000 });
}

export async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    scrollWidth,
    `Horizontal overflow detected: scrollWidth=${scrollWidth}px > innerWidth=${innerWidth}px`
  ).toBeLessThanOrEqual(innerWidth + 2);
}
