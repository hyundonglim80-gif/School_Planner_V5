// tools/gen-icons.mjs (V4 그대로)
// public/favicon.svg로 앱 아이콘 PNG를 만든다 (안드로이드가 '앱'으로 설치하려면 PNG 아이콘이 있어야 안전하다 -
// SVG만 있으면 홈 화면 바로가기로만 깔려 공유 목록(Web Share Target)에 나오지 않을 수 있다).
//   node tools/gen-icons.mjs   → public/icon-192.png · icon-512.png · icon-maskable-512.png
//   node tools/gen-icons.mjs lite → SPL5(라이트, P66-2) public/favicon-lite.svg로 icon-lite-192.png · icon-lite-512.png · icon-lite-maskable-512.png
// favicon.svg를 바꾸면 다시 돌린다. 설치한 앱은 아이콘을 늦게 받는다 - 사용자에게 '지우고 크롬에서 다시 설치'를 함께 알린다.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { browserOptions } from './lib/probe.mjs';

const lite = process.argv[2] === 'lite';
const svg = readFileSync(lite ? 'public/favicon-lite.svg' : 'public/favicon.svg', 'utf-8');
/** maskable 바탕 = 아이콘 바탕색 */
const bg = lite ? '#059669' : '#2563EB';
const pre = lite ? 'icon-lite-' : 'icon-';
const browser = await chromium.launch(browserOptions());
const page = await browser.newPage();

const shot = async (size, file, maskable = false) => {
  await page.setViewportSize({ width: size, height: size });
  // maskable: 바탕을 끝까지 채우고 그림은 가운데 80% 안에 (안드로이드가 원·물방울 모양으로 잘라도 남게)
  const inner = maskable ? Math.round(size * 0.8) : size;
  await page.setContent(
    `<html><body style="margin:0;background:${maskable ? bg : 'transparent'};display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px">
      <div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body></html>`,
  );
  await page.screenshot({ path: `public/${file}`, omitBackground: !maskable });
  console.log(`public/${file}`);
};

await shot(192, `${pre}192.png`);
await shot(512, `${pre}512.png`);
await shot(512, `${pre}maskable-512.png`, true);
await browser.close();
