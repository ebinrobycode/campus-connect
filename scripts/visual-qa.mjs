import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/USER/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const outputDirectory = resolve('tmp/visual-qa');
await mkdir(outputDirectory, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });

try {
  await page.goto('http://127.0.0.1:5173', { waitUntil: 'networkidle' });
  await page.screenshot({ path: resolve(outputDirectory, '01-login.png'), fullPage: true });

  await page.getByRole('button', { name: /sign in/i }).click();
  await page.getByRole('heading', { name: /good (morning|afternoon)/i }).waitFor();
  await page.screenshot({ path: resolve(outputDirectory, '02-dashboard.png'), fullPage: true });

  await page.getByRole('button', { name: 'Placements' }).click();
  await page.getByRole('heading', { name: 'Find your next opportunity' }).waitFor();
  await page.getByText('Tata Consultancy Services').first().waitFor();
  const placementOverflow = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    elements: [...document.querySelectorAll('*')]
      .map((element) => ({
        tag: element.tagName,
        className: element.className,
        left: Math.round(element.getBoundingClientRect().left),
        right: Math.round(element.getBoundingClientRect().right),
        width: Math.round(element.getBoundingClientRect().width),
      }))
      .filter((element) => element.right > window.innerWidth + 2 || element.left < -2)
      .slice(0, 12),
  }));
  await page.screenshot({ path: resolve(outputDirectory, '03-placements.png'), fullPage: true });

  await page.getByRole('button', { name: 'Campus store' }).click();
  await page.getByRole('heading', { name: 'Everything you need, without the queue' }).waitFor();
  await page.getByRole('button', { name: /Add/i }).first().click();
  await page.screenshot({ path: resolve(outputDirectory, '04-store.png'), fullPage: true });

  await page.getByRole('button', { name: 'Print center' }).click();
  await page.getByRole('heading', { name: 'Send it now. Pick it up later.' }).waitFor();
  await page.getByText('data-structures-assignment.pdf').waitFor();
  await page.screenshot({ path: resolve(outputDirectory, '05-print-center.png'), fullPage: true });

  await page.getByRole('button', { name: 'Admission' }).click();
  await page.getByRole('heading', { name: 'Your admission journey' }).waitFor();
  await page.getByText('Application progress').waitFor();
  await page.screenshot({ path: resolve(outputDirectory, '06-admission.png'), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.getByRole('heading', { name: /good (morning|afternoon)/i }).waitFor();
  await page.screenshot({ path: resolve(outputDirectory, '07-mobile-dashboard.png'), fullPage: true });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('navigation', { name: 'Main navigation' }).waitFor();
  await page.waitForTimeout(350);
  await page.screenshot({ path: resolve(outputDirectory, '08-mobile-navigation.png'), fullPage: false });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Admissions Anita Joseph/i }).click();
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.getByRole('heading', { name: /Welcome, Anita/i }).waitFor();
  await page.getByText('Admissions waiting').waitFor();
  await page.screenshot({ path: resolve(outputDirectory, '09-staff-operations.png'), fullPage: true });

  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Placement Rahul Menon/i }).click();
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.getByRole('heading', { name: /Welcome, Rahul/i }).waitFor();
  await page.getByRole('button', { name: 'Add company drive' }).click();
  await page.getByLabel('Company').fill('Acme Cloud Labs');
  await page.getByLabel('Role title').fill('Platform Engineer');
  await page.getByLabel('Location').fill('Kochi / Hybrid');
  await page.getByLabel('Description').fill('Build reliable campus-scale cloud services with a collaborative product engineering team.');
  await page.getByLabel(/Required skills/i).fill('TypeScript, React, SQL');
  await page.getByRole('button', { name: 'Publish drive' }).click();
  await page.getByText(/Acme Cloud Labs placement drive published/i).waitFor();
  await page.getByRole('row').filter({ hasText: 'Acme Cloud Labs' }).waitFor();
  await page.screenshot({ path: resolve(outputDirectory, '10-company-drive-created.png'), fullPage: true });
  const zohoRow = page.getByRole('row').filter({ hasText: 'Zoho' });
  await zohoRow.getByRole('button', { name: /Notify students/i }).click();
  await page.getByRole('heading', { name: 'Notify matched students' }).waitFor();
  await page.getByText('Skill exception policy').waitFor();
  await page.getByRole('button', { name: 'Include exceptions' }).click();
  await page.getByRole('button', { name: /Send to 3 students/i }).waitFor();
  await page.screenshot({ path: resolve(outputDirectory, '10-placement-audience.png'), fullPage: false });
  await page.getByRole('button', { name: /Send to 3 students/i }).click();
  await page.getByText(/Notification sent to 3 students/i).waitFor();
  await page.screenshot({ path: resolve(outputDirectory, '11-placement-notified.png'), fullPage: false });

  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Store.*Priya Nair/i }).click();
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.getByRole('heading', { name: /Welcome, Priya/i }).waitFor();
  await page.getByText('Active reservations').waitFor();
  const aaronReservation = page.getByRole('row').filter({ hasText: 'Aaron George' });
  await aaronReservation.getByRole('button', { name: 'Accept reservation' }).click();
  await page.getByText(/Reservation moved to Preparing/i).waitFor();
  await page.screenshot({ path: resolve(outputDirectory, '12-store-reservations.png'), fullPage: true });

  await page.getByRole('button', { name: /unread notifications/i }).click();
  await page.getByText('Reservations need attention').waitFor();
  if (await page.getByText('Admission document review').count()) throw new Error('Store manager received a student-only notification.');
  await page.screenshot({ path: resolve(outputDirectory, '13-role-notifications.png'), fullPage: false });
  await page.getByRole('button', { name: 'Close', exact: true }).click();

  await page.getByRole('button', { name: 'Inventory', exact: true }).click();
  const calculatorRow = page.getByRole('row').filter({ hasText: 'Scientific Calculator' });
  await calculatorRow.getByRole('button', { name: 'Update stock' }).click();
  await page.getByRole('heading', { name: 'Update available stock' }).waitFor();
  await page.getByLabel('Available units').fill('12');
  await page.screenshot({ path: resolve(outputDirectory, '14-stock-dialog.png'), fullPage: false });
  await page.getByRole('button', { name: 'Save stock' }).click();
  await page.getByText(/Scientific Calculator stock updated to 12/i).waitFor();
  await calculatorRow.getByText('12 units').waitFor();
  await page.screenshot({ path: resolve(outputDirectory, '15-stock-updated.png'), fullPage: true });

  console.log(JSON.stringify({
    title: await page.title(),
    placementOverflow,
    screenshots: ['01-login.png', '02-dashboard.png', '03-placements.png', '04-store.png', '05-print-center.png', '06-admission.png', '07-mobile-dashboard.png', '08-mobile-navigation.png', '09-staff-operations.png', '10-company-drive-created.png', '10-placement-audience.png', '11-placement-notified.png', '12-store-reservations.png', '13-role-notifications.png', '14-stock-dialog.png', '15-stock-updated.png'],
    errors: [],
  }, null, 2));
} finally {
  await browser.close();
}
