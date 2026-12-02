import { chromium, expect } from '@playwright/test';
import fs from 'node:fs';

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const baseURL=process.env.BASE_URL||'http://localhost:4173';
const errors = [], failed = [];
page.on('pageerror', error => errors.push(error.message));
page.on('response', response => {
  // A 304 reuses the browser's cached asset; only HTTP errors are failures.
  if (response.url().startsWith(baseURL) && response.status() >= 400) failed.push({url:response.url(),status:response.status()});
});
page.on('requestfailed', request => {
  if(request.url().startsWith(baseURL)) failed.push({url:request.url(),error:request.failure()?.errorText});
});
try {
  await page.goto(baseURL);
  const ocean = page.locator('.ocean-canvas').first();
  await expect(ocean).toHaveAttribute('data-ready', 'true', { timeout: 30000 });
  await expect(ocean).toHaveAttribute('data-fish-count', '8');
  await page.getByRole('button', { name: 'Bring a fish to life', exact: true }).click();
  await page.getByLabel('Upload coloured fish template').setInputFiles('output/verification/tropical-photograph.png');
  await expect(page.getByText('Tropical fish recognised')).toBeVisible();
  await expect(page.getByText('Page corners found. Check the alignment.')).toBeVisible();
  await page.getByRole('button', { name: 'Preview my fish' }).click();
  await expect(page.locator('.fish-preview')).toHaveAttribute('data-ready', 'true', { timeout: 30000 });
  await page.getByLabel('What’s your fish called?').fill('Mia Production');
  await page.getByRole('button', { name: 'Let my fish swim' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(ocean).toHaveAttribute('data-fish-count', '9');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'output/verification/production-aquarium.png' });
  await page.reload();
  await expect(ocean).toHaveAttribute('data-ready', 'true', { timeout: 30000 });
  await expect(ocean).toHaveAttribute('data-fish-count', '9');
  await page.getByRole('button', { name: 'Collection', exact: true }).click();
  await page.getByRole('button', { name: 'Your creations' }).click();
  await expect(page.getByRole('button', { name: /Mia Production/ })).toBeVisible();
  if (errors.length || failed.length) throw new Error(JSON.stringify({ errors, failed }));
  fs.writeFileSync('output/verification/production-result.json', JSON.stringify({ passed: true, url:baseURL, checks: ['3D scene loads', 'perspective photo upload', 'automatic QR identification', 'textured 3D preview', 'release into aquarium', 'reload persistence'], browserErrors: errors, failedLocalResponses: failed }, null, 2));
  console.log('PRODUCTION_OK: rendered scene, photo upload, 3D preview, release, persistence; no browser errors or failed local requests.');
} finally {
  await browser.close();
}
