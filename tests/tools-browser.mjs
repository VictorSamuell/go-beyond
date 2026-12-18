import { chromium, firefox, expect } from '@playwright/test';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import qrcode from 'qrcode-generator';

const server=await preview({ configFile:false,preview:{host:'127.0.0.1',port:5181,strictPort:true} });
const browser=await (process.env.GB_BROWSER === 'firefox' ? firefox : chromium).launch();
try {
  const p=await browser.newPage({viewport:{width:1340,height:855}});
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message); console.log(e.message)});
  await p.goto('http://127.0.0.1:5181/');
  const qr=qrcode(0,'M');
  qr.addData('https://go.example.org/prova');
  qr.make();
  const items=await p.evaluate(async url=>{
    const img=new Image();img.src=url;await img.decode();
    return ['SSD 1 TB','SSD 1 TB','Certificado OBA','Prova de matemática'].map((title,i)=>{
      const c=document.createElement('canvas');
      c.width=480;c.height=300;
      const g=c.getContext('2d');
      g.fillStyle=['#5834ca','#123055','#ffaa57','#fff'][i];g.fillRect(0,0,480,300);
      g.fillStyle='#fff';g.font='bold 36px Arial';
      const text=['R$ 349,90','R$ 299,90','1 de outubro de 2025','Prova 15/03/2030 www.escola.com'][i];
      if (i===3) g.drawImage(img,80,0);
      else {g.fillText(title,35,120);g.fillText(text,35,172);}
      return {title,image:c.toDataURL(),text,category:'Outros',createdAt:'2026-12-0'+(i+1),notes:'',filename:'print.png',favorite:false,
        source:i<2?'https://loja'+i+'.example.com/ssd':''};
    });
  },qr.createDataURL(7,28));
  const upload=async data=>p.locator('#backup-file').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({app:'recorte',version:1,items:data}))});
  await upload(items);
  await expect(p.locator('.card')).toHaveCount(4);
  const nav=key=>p.locator('[data-category="'+key+'"]').click();
  await nav('shopping');
  await p.locator('[data-filter=compare]').click();
  await expect(p.locator('.tool-list h3')).toContainText('50,00');
  await expect(p.locator('.tool-row').first()).toContainText('299,90');
  await p.locator('.tool-open img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
  await p.screenshot({path:'test-results/compras.png'});
  await p.locator('[data-op=wish]').first().click();
  await expect(p.locator('[data-op=wish]').first()).toContainText('Adicionar');
  await p.locator('[data-filter=wish]').click();
  await expect(p.locator('.tool-row')).toHaveCount(1);
  await p.locator('.tool-open').click();
  await p.locator('.organizer summary').click();
  await p.locator('[name=amount]').fill('219,90');
  await p.locator('[name=product]').fill('SSD 1 TB');
  await p.locator('#edit [type=submit]').click();
  await expect(p.locator('.amount')).toContainText('219,90');
  await nav('documents');
  await expect(p.locator('.tool-row')).toHaveCount(1);
  await nav('reminders');
  await expect(p.locator('.tool-row')).toContainText('15/03/2030');
  const download=p.waitForEvent('download');
  await p.locator('[data-op=ics]').click();
  assert.ok((await download).suggestedFilename().endsWith('.ics'));
  await p.locator('[data-op=done]').click();
  await expect(p.locator('.tool-row')).toContainText('Concluído');
  await nav('links');
  await p.locator('[data-filter=qr]').click();
  await expect(p.locator('.tool-actions a')).toHaveAttribute('href','https://go.example.org/prova');
  await p.locator('#visual-file').setInputFiles({name:'query.png',mimeType:'image/png',buffer:Buffer.from(items[2].image.split(',')[1],'base64')});
  await expect(p.locator('#visual-mode')).toBeVisible();
  await expect(p.locator('.card h3').first()).toHaveText('Certificado OBA');
  await expect(p.locator('.card')).toHaveCount(4);
  await p.reload();
  await p.setViewportSize({width:375,height:833});
  for (const k of ['shopping','links','documents','reminders']) {
    await nav(k);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),k);
    if (k==='shopping') await p.screenshot({path:'test-results/compras-mobile.png'});
  }
  await expect(p.locator('.tool-row')).toContainText('Concluído');
  assert.deepEqual(errors,[]);
  console.log('OK: preços, desejos, documentos, lembretes, calendário, QR real, links, busca visual e celular.');
} finally {await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
