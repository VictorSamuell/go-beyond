import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';
import path from 'node:path';
import assert from 'node:assert/strict';

const folder = path.resolve('extension');
const server = await preview({configFile:false,preview:{host:'127.0.0.1',port:5181,strictPort:true}});
let ctx;
try {
  ctx=await chromium.launchPersistentContext('',{ channel:'chromium',headless:true,
    args:['--disable-extensions-except='+folder,'--load-extension='+folder] });
  const worker = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker',{timeout:8000});
  const errors=[];
  ctx.on('page', p=>p.on('pageerror',err=>errors.push(err.message)));
  await ctx.route('http://127.0.0.1:5180/**', async r=>{
    const url=r.request().url();
    if (url.endsWith('/health')) return r.fulfill({json:{status:'ready',engines:['paddleocr']}});
    if (url.endsWith('/recognize')) return r.fulfill({json:{text:'SSD 1 TB\nR$ 399,90'}});
    return r.continue({url:url.replace(':5180/',':5181/')});
  });
  const site=ctx.pages()[0];
  await site.goto('http://127.0.0.1:5181/?sku=10&utm_source=test&token=x');
  await site.evaluate(()=>{
    const c=document.createElement('canvas');
    c.width=600;c.height=300;
    const g=c.getContext('2d');
    g.fillStyle='#4937cb';g.fillRect(0,0,600,300);g.font='bold 46px Arial';g.fillStyle='#fff';g.fillText('SSD 1 TB',40,140);g.fillText('R$ 399,90',40,210);
    document.title='SSD 1 TB';
    document.body.replaceChildren();
    const img=document.createElement('img');img.src=c.toDataURL();document.body.append(img);
    return img.decode();
  });
  const src=await site.locator('img').getAttribute('src');
  const capture=async (image)=>{
    await site.bringToFront();
    const opened=ctx.waitForEvent('page',{timeout:5000});
    await worker.evaluate(async src=>{
      const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});
      await capture(tab,src ? {srcUrl:src}:null);
    },image);
    const page=await opened;
    await page.waitForLoadState();
    await expect(page.locator('#status')).toHaveText('');
    await expect(page.locator('#save')).toBeEnabled();
    return page;
  };
  const review=await capture(src);
  await expect(review.locator('#size')).toContainText('600 × 300');
  await expect(review.locator('#source')).toHaveValue('http://127.0.0.1:5181/?sku=10');
  await review.screenshot({path:'test-results/extension.png'});
  const opened=ctx.waitForEvent('page');
  await review.locator('#save').click();
  const library=await opened;
  await expect(review.locator('#status')).toContainText('Salvo na biblioteca',{timeout:15000});
  await expect(library.locator('.card')).toHaveCount(1);
  await library.locator('.card-open').click();
  await expect(library.locator('.found-links a')).toHaveAttribute('href','http://127.0.0.1:5181/?sku=10');
  await library.locator('#detail .close').click();
  const second=await capture(src);
  const bounds=await second.locator('canvas').boundingBox();
  await second.mouse.move(bounds.x+5,bounds.y+10);await second.mouse.down();
  await second.mouse.move(bounds.x+200,bounds.y+110);await second.mouse.up();
  await expect(second.locator('#box')).toBeVisible();
  await second.locator('#save').click();
  await expect(second.locator('#status')).toContainText('Salvo na biblioteca',{timeout:12000});
  await expect(library.locator('.card')).toHaveCount(2);
  assert.deepEqual(errors,[]);
  console.log('OK: extensão carregada no Chromium, imagem, recorte, origem e envio à biblioteca local.');
} finally {
  await ctx?.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
