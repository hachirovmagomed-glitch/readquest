import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const base = process.env.RQ_URL || 'http://127.0.0.1:8767/readquest/test/';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport({ width: 360, height: 720, isMobile: true, hasTouch: true });
  const ready = () => page.waitForFunction(() => window.__rqReady && document.getElementById('rqBoot').classList.contains('hidden'));
  const state = () => page.evaluate(() => ({
    skin: document.documentElement.dataset.skin || '', color: document.documentElement.dataset.skinColor || '',
    theme: SET.theme, gold: S.gold, owned: [...(S.owned || [])], settings: localStorage.getItem(RQ_K.set)
  }));
  const back = async () => {
    await page.click('#shopBack');
    await page.waitForSelector('#shopDetail', { hidden: true });
  };
  const open = async () => {
    await page.click('.shopcard[data-id="skin-starry"] .shopname');
    await page.waitForSelector('#shopDetail', { visible: true });
  };
  const choose = name => page.click(`.shopcol[data-id="color-starry-${name}"]`);
  const confirm = async expected => {
    await page.click('#shopDetail .shopbuy');
    await page.waitForSelector('#shopConfirm', { visible: true });
    assert.match(await page.$eval('#scTitle', node => node.textContent), expected);
    await page.click('#shopConfirm .scOk');
    await page.waitForSelector('#shopConfirm', { hidden: true });
  };

  await page.goto(base);
  await ready();
  await page.evaluate(() => { S.gold = 1000; S.appTheme = 'teal'; save(); });
  assert.equal(await page.evaluate(() => wear('skin-starry')), false);
  await page.click('#menuLib');
  await page.waitForFunction(() => document.getElementById('drawer').getBoundingClientRect().left >= -0.5);
  await page.click('#dLook');
  await page.waitForFunction(() => document.getElementById('drawer').getBoundingClientRect().right <= 0);
  await open();
  assert.equal(await page.$eval('#shopDetail .shopbuy', node => node.textContent), 'Купить скин за 500 монет');
  await page.$eval('.shopcard[data-id="skin-starry"] img', img => img.decode());

  const before = await state();
  const assets = ['skins/shop-covers/starry.webp', 'skins/starry-trails.webp'];
  for (const variant of ['base', 'chart', 'dawn']) {
    await choose(variant);
    const slug = variant === 'base' ? 'starry' : `starry-${variant}`;
    for (const screen of ['library', 'reader']) {
      await page.click(`button[data-preview-group="screen"][data-preview-value="${screen}"]`);
      for (const light of ['day', 'night']) {
        await page.click(`button[data-preview-group="light"][data-preview-value="${light}"]`);
        const path = `skins/shop-previews/${slug}-${screen}-${light}.webp`;
        assets.push(path);
        assert.deepEqual(await page.$eval('.sp-preview-image', async img => {
          await img.decode();
          return [img.getAttribute('src'), img.naturalWidth, img.naturalHeight];
        }), [path, 390, 470]);
      }
    }
  }
  await back();
  assert.deepEqual(await state(), before);
  assert.equal(await page.evaluate(() => shopTry()), null);
  console.log('PASS 12 day/night screen previews and the cover load; trying a colour writes nothing');

  await open();
  await confirm(/500 монет/);
  assert.equal((await state()).gold, 500);
  assert.equal(await page.evaluate(() => buy('skin-starry').reason), 'owned');
  await page.click('#shopDetail .shopbuy');
  assert.equal((await state()).color, 'color-starry-base');
  await choose('chart');
  await confirm(/Карта неба.*150 монет/);
  assert.equal((await state()).gold, 350);
  await choose('chart');
  await page.click('#shopDetail .shopbuy');
  assert.equal((await state()).color, 'color-starry-chart');
  await back();
  await page.reload();
  await ready();
  assert.equal((await state()).color, 'color-starry-chart');
  assert.equal((await state()).gold, 350);
  console.log('PASS buy once, wear bundled and bought colours, restore the selected colour after reload');

  await page.waitForSelector('#shelf .st-cover', { visible: true });
  assert.ok(await page.$eval('#shelf .st-cover-map', map => map.querySelectorAll('.st-point').length >= 5));
  const book = await page.$('#shelf .bookcard');
  await book.click();
  await page.waitForSelector('#content', { visible: true });
  await page.waitForSelector('#txtBack', { hidden: true });
  await page.evaluate(() => revealChrome());
  const paper = () => page.$eval('#reader', reader => [reader.dataset.page, getComputedStyle(reader).backgroundColor, getComputedStyle(reader).backgroundImage]);
  assert.deepEqual(await paper(), ['day', 'rgb(237, 242, 244)', 'none']);
  await page.click('#btnDayNight');
  assert.deepEqual(await paper(), ['night', 'rgb(21, 30, 38)', 'none']);
  assert.equal((await state()).color, 'color-starry-chart');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, { timeout: 35000 });
  const cached = await page.evaluate(paths => Promise.all(paths.map(async path => !!await caches.match(path))), assets);
  assert.ok(cached.every(Boolean));
  assert.deepEqual(errors, []);
  console.log('PASS 360px reader, clean day/night paper, retained colour, cover and reader art cached offline');
} finally {
  await browser.close();
}
