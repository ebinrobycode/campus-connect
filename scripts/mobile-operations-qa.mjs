import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/USER/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const outputDirectory = resolve('tmp/mobile-operations-qa');
await mkdir(outputDirectory, { recursive: true });
const previewPort = 4174;
const preview = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(previewPort), '--strictPort'], {
  cwd: process.cwd(),
  env: { ...process.env, VITE_DEMO_MODE: 'true' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

const previewReady = new Promise((resolveReady, rejectReady) => {
  let output = '';
  const timeout = setTimeout(() => rejectReady(new Error(`Preview did not start. ${output}`)), 15_000);
  const onData = (chunk) => {
    output += chunk.toString();
    if (output.includes(`127.0.0.1:${previewPort}`)) {
      clearTimeout(timeout);
      resolveReady();
    }
  };
  preview.stdout.on('data', onData);
  preview.stderr.on('data', onData);
  preview.once('exit', (code) => {
    clearTimeout(timeout);
    rejectReady(new Error(`Preview exited with code ${code}. ${output}`));
  });
});

await previewReady;

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
});

const roles = [
  { key: 'admissions', account: /Admissions Anita Joseph/i, heading: /Welcome, Anita/i },
  { key: 'placement', account: /Placement Rahul Menon/i, heading: /Welcome, Rahul/i },
  { key: 'store', account: /Store.*Priya Nair/i, heading: /Welcome, Priya/i },
];

const results = [];

try {
  for (const role of roles) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    await page.goto(`http://127.0.0.1:${previewPort}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: role.account }).click();
    await page.getByRole('button', { name: /sign in/i }).click();
    await page.getByRole('heading', { name: role.heading }).waitFor();
    await page.locator('.admin-responsive-table tbody tr').first().waitFor();

    const measurements = await page.evaluate(() => {
      const actionButtons = [...document.querySelectorAll('.admin-responsive-table tbody button')];
      return {
        innerWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        cardCount: document.querySelectorAll('.admin-responsive-table tbody tr').length,
        labelledCells: document.querySelectorAll('.admin-responsive-table td[data-label]').length,
        minimumActionHeight: actionButtons.length
          ? Math.min(...actionButtons.map((button) => Math.round(button.getBoundingClientRect().height)))
          : null,
      };
    });

    if (measurements.documentWidth > measurements.innerWidth + 1) {
      throw new Error(`${role.key} page overflows horizontally: ${measurements.documentWidth}px > ${measurements.innerWidth}px`);
    }
    if (!measurements.cardCount || !measurements.labelledCells) {
      throw new Error(`${role.key} page did not render responsive operation cards.`);
    }
    if (measurements.minimumActionHeight !== null && measurements.minimumActionHeight < 40) {
      throw new Error(`${role.key} page has an action shorter than 40px.`);
    }

    await page.screenshot({ path: resolve(outputDirectory, `${role.key}.png`), fullPage: true });
    const overlays = [];

    if (role.key === 'placement') {
      await page.getByRole('button', { name: 'Add company drive' }).click();
      await page.getByRole('heading', { name: 'Add a company drive' }).waitFor();
      overlays.push(await page.locator('.placement-drive-dialog').evaluate((element) => ({
        name: 'create drive',
        width: Math.round(element.getBoundingClientRect().width),
        inputFontSize: element.ownerDocument.defaultView.getComputedStyle(element.querySelector('input')).fontSize,
      })));
      await page.screenshot({ path: resolve(outputDirectory, 'placement-create-drive.png'), fullPage: false });
      await page.getByRole('button', { name: 'Close', exact: true }).click();

      await page.getByRole('button', { name: 'Notify students' }).first().click();
      await page.getByRole('heading', { name: 'Notify matched students' }).waitFor();
      await page.locator('.candidate-row').first().waitFor();
      overlays.push(await page.locator('.placement-notify-drawer').evaluate((element) => ({
        name: 'candidate drawer',
        width: Math.round(element.getBoundingClientRect().width),
        candidates: element.querySelectorAll('.candidate-row').length,
      })));
      await page.screenshot({ path: resolve(outputDirectory, 'placement-candidates.png'), fullPage: false });
    }

    if (role.key === 'store') {
      await page.getByRole('button', { name: 'Inventory', exact: true }).click();
      await page.getByRole('button', { name: 'Update stock' }).first().click();
      await page.getByRole('heading', { name: 'Update available stock' }).waitFor();
      overlays.push(await page.locator('.stock-dialog').evaluate((element) => ({
        name: 'stock dialog',
        width: Math.round(element.getBoundingClientRect().width),
        height: Math.round(element.getBoundingClientRect().height),
      })));
      await page.screenshot({ path: resolve(outputDirectory, 'store-stock-dialog.png'), fullPage: false });
    }

    const finalDocumentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    if (finalDocumentWidth > measurements.innerWidth + 1) {
      throw new Error(`${role.key} overlay overflows horizontally: ${finalDocumentWidth}px > ${measurements.innerWidth}px`);
    }

    results.push({ role: role.key, ...measurements, overlays });
    await page.close();
  }

  console.log(JSON.stringify({ viewport: '390x844', results, screenshots: outputDirectory }, null, 2));
} finally {
  await browser.close();
  preview.kill();
}
