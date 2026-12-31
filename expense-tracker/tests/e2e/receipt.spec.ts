import { expect, test, type Page } from '@playwright/test';

// A plain shop receipt, photographed: rendered in a page and screenshotted.
async function receiptPhoto(page: Page, font = "'DejaVu Sans Mono', monospace"): Promise<Buffer> {
  const shot = await page.context().newPage();
  await shot.setViewportSize({ width: 420, height: 560 });
  await shot.setContent(`<body style="margin:0;background:#fff;font:22px/1.5 ${font};padding:28px;color:#111">
    <div style="font-weight:bold;font-size:26px">CAFE MOCHA</div>
    <div>Indiranagar, Bengaluru</div>
    <div>Date: 22/10/2026</div>
    <div>Cappuccino 2 x 140.00</div>
    <div>Sub Total 280.00</div>
    <div>GST 5% 14.00</div>
    <div style="font-weight:bold">Grand Total 294.00</div>
    <div>Thank you!</div></body>`);
  const image = await shot.screenshot({ type: 'png' });
  await shot.close();
  return image;
}

test.beforeEach(async ({ page }) => {
  // After the receipt's date, which must not be in the future.
  await page.clock.install({ time: new Date('2026-10-23T10:00:00+05:30') });
});

test('scans a receipt photo into a new expense', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('./');
  await page.getByRole('button', { name: 'Add transaction' }).click();
  const sheet = page.getByRole('dialog', { name: 'Add expense' });
  await expect(sheet.getByRole('button', { name: 'Scan receipt' })).toBeVisible();
  await sheet.getByLabel('Receipt photo from gallery').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: await receiptPhoto(page) });
  await expect(sheet.getByRole('status')).toContainText('Filled in from the receipt', { timeout: 90_000 });
  await expect(sheet.getByLabel('Amount')).toHaveValue('294');
  await expect(sheet.getByRole('button', { name: 'Food & dining', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.getByLabel('Date')).toHaveValue('2026-10-22');
  await expect(sheet.getByLabel('Note')).toHaveValue(/CAFE MOCHA/i);
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Spent ₹294 · Food & dining');
});

test('a receipt shared to the installed app opens as a new expense', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  // What Android's share sheet sends to the Web Share Target in the manifest.
  const photo = [...(await receiptPhoto(page))];
  const landed = await page.evaluate(async (bytes) => {
    const form = new FormData();
    form.append('receipt', new File([new Uint8Array(bytes)], 'receipt.png', { type: 'image/png' }));
    await fetch('./share-receipt', { method: 'POST', body: form });
    return (await (await caches.open('shared-receipt')).keys()).map((key) => new URL(key.url).pathname);
  }, photo);
  expect(landed).toEqual(['/shared-receipt']);
  await page.goto('./?receipt=shared');
  const sheet = page.getByRole('dialog', { name: 'Add expense' });
  await expect(sheet.getByRole('status')).toContainText('Filled in from the receipt', { timeout: 90_000 });
  await expect(sheet.getByLabel('Amount')).toHaveValue('294');
  expect(new URL(page.url()).search).toBe('');
});

// Print on real receipts varies; the reading should hold across typefaces.
for (const font of ['monospace', 'sans-serif', 'serif']) {
  test(`reads the total in ${font} print`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('./');
    await page.getByRole('button', { name: 'Add transaction' }).click();
    const sheet = page.getByRole('dialog', { name: 'Add expense' });
    await sheet.getByLabel('Receipt photo from gallery').setInputFiles({ name: 'r.png', mimeType: 'image/png', buffer: await receiptPhoto(page, font) });
    await expect(sheet.getByRole('status')).toContainText('Filled in from the receipt', { timeout: 90_000 });
    await expect(sheet.getByLabel('Amount')).toHaveValue('294');
  });
}
