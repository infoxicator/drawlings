import {chromium, expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {CHRISTMAS_TYPES} from '../../src/templateCodes.js';

// Compare the small signature separately from the three saturated panel marks.
// Use the same two-pixel tolerance and rendered pose as the original crayon test.
const directory = process.argv[2] || 'output/verification/christmas/round-six';
const base = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5173';
const browser = await chromium.launch({channel: 'chrome'});
const measurements = [];
try {
  for (const type of CHRISTMAS_TYPES) {
    const page = await browser.newPage();
    await page.goto(base);
    const village = page.getByRole('button', {name: 'Christmas', exact: true});
    await village.click();
    const {jpeg, reference} = await page.evaluate(async type => {
      const {winterPhonePhoto} = await import('/tests/fixtures/winterPhone.js');
      return winterPhonePhoto(type, 'combined');
    }, type);
    await page.getByRole('button', {name: 'Bring a friend to life'}).click();
    await page.getByLabel('Upload coloured Christmas template').setInputFiles({
      name: type + '.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpeg.split(',')[1], 'base64'),
    });
    await expect(page.getByText('Automatically aligned from all four corner markers.')).toBeVisible();
    const name = 'Signature ' + type;
    await page.locator('#fish-name').fill(name);
    await page.getByRole('button', {name: 'Visit Little North Pole'}).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.reload();
    await village.click();
    await page.waitForFunction(name => window.__littleChristmas?.animals.some(a => a.f.name === name && a.texture), name);
    const {paper, model, crop} = await page.evaluate(async ({name, reference}) => {
      const {measurePrintedPose} = await import('/tests/fixtures/crayonZoo.js');
      const {compareTransferredInk} = await import('/tests/fixtures/zooTransfer.js');
      const {measureSignature} = await import('/tests/fixtures/crayonChristmas.js');
      const {animals, renderer} = window.__littleChristmas;
      const animal = animals.find(a => a.f.name === name);
      return compareTransferredInk(animal, reference, renderer, pose =>
        measurePrintedPose(pose, (...pixels) => measureSignature(animal.f.type, ...pixels)).handwriting);
    }, {name, reference});
    await writeFile(join(directory, type + '-signature.png'), Buffer.from(crop.split(',')[1], 'base64'));
    measurements.push({type, paper, model});
    await page.close();
  }
  await writeFile(join(directory, 'phone-signatures.json'), JSON.stringify(measurements, null, 2) + '\n');
} finally {
  await browser.close();
}
