import { chromium, firefox, expect } from '@playwright/test';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';

// Generate a small digital PDF with an image-only page. No private test files.
async function fixture() {
  const b=await chromium.launch();
  try {
    const p=await b.newPage();
    await p.setContent('<style>section{break-after:page}body{font:26px Arial}</style><section>SSD 1 TB<br>R$ 349,90</section><section><img></section><section>Prova final<br>15/03/2030<br>Publicado em 01/02/2030</section>');
    await p.evaluate(async()=>{
      const c=document.createElement('canvas'); c.width=400;c.height=150;
      const ctx=c.getContext('2d');ctx.font='36px Arial';ctx.fillText('R$ 299,90',20,80);
      document.images[0].src=c.toDataURL();await document.images[0].decode();
    });
    return {name:'agenda.pdf',mimeType:'application/pdf',buffer:await p.pdf({width:'650px',height:'400px'})};
  } finally {await b.close();}
}
await mkdir('test-results',{recursive:true});
const sample=await fixture();
const server=await preview({configFile:false,preview:{host:'127.0.0.1',port:5193,strictPort:true}});
const origin='http://127.0.0.1:5193/';
try {
  for (const engine of [firefox,chromium]) {
    const browser=await engine.launch();
    try {
      const p=await browser.newPage({viewport:{width:390,height:844}});
      const errors=[];
      let ocr=0, vision=0;
      p.on('pageerror',e=>errors.push(e.message));
      await p.route('**/*',r=>{
        const url=r.request().url();
        if (url.startsWith('http')&&!url.startsWith(origin)) { errors.push(url); return r.abort(); }
        if (url.endsWith('/health')) return r.fulfill({json:{status:'ready',visionReady:true,engines:['paddleocr']}});
        if (!url.endsWith('/recognize')) return r.continue();
        if (!r.request().postDataBuffer().toString().includes('\r\nvision\r\n')) {
          ocr++; return r.fulfill({json:{text:'À vista\nR$ 299,90',engine:'paddleocr'}});
        }
        vision++;
        const context=vision===3 ? {kind:'event',days:['2030-03-15']} :
          {kind:'offer',product:vision>3?'Outro modelo':'SSD 1 TB',cents:vision===1?34990:29990,days:[]};
        return r.fulfill({json:{engine:'vision',description:'Item de teste',tags:['teste'],context}});
      });
      await p.goto(origin);
      const file=p.locator('#files'),dialog=p.locator('#pdf-select'),status=p.locator('#status');
      await expect(p.locator('#vision-state')).toContainText('Qwen');
      await file.setInputFiles({name:'erro.pdf',mimeType:'application/pdf',buffer:Buffer.from('abc')});
      await expect(status).toContainText('Não foi possível abrir');
      await file.setInputFiles(sample);
      const range=dialog.locator('[name=range]');
      await expect(range).toHaveValue('1-3');
      await range.fill('1-4');
      await expect(dialog.locator('.primary')).toBeDisabled();
      await range.fill('1, 3');
      await expect(dialog.locator('.primary')).toHaveText('Importar 2 páginas');
      assert.ok(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth));
      await dialog.locator('.secondary').click();
      await expect(p.locator('#import')).toBeEnabled();
      await expect(p.locator('.card')).toHaveCount(0);
      await file.setInputFiles(sample);
      await dialog.locator('.primary').click();
      await expect(status).toContainText('3 print(s) adicionado',{timeout:45000});
      assert.equal(ocr,1);
      assert.equal(vision,3);
      const nav=k=>p.locator('[data-category="'+k+'"]').click();
      await nav('reminders');
      await expect(p.locator('.tool-row')).toHaveCount(1);
      await expect(p.locator('.tool-row')).toContainText('15/03/2030');
      await nav('shopping');
      await expect(p.locator('.tool-list h3')).toContainText('50,00');
      await p.locator('.tool-open').first().click();
      const download=p.waitForEvent('download');
      await p.getByText('Baixar PNG').click();
      const result=await download;
      assert.ok(result.suggestedFilename().endsWith('página 2.png'));
      assert.equal((await readFile(await result.path())).subarray(0,8).toString('hex'),'89504e470d0a1a0a');
      await p.locator('.organizer summary').click();
      await expect(p.locator('[name=product]')).toHaveValue('SSD 1 TB');
      await p.locator('[name=product]').fill('Meu SSD');
      await p.locator('[name=amount]').fill('199,00');
      await p.locator('#describe-image').click();
      await expect(p.locator('#visual-status')).toContainText('Descrição pronta');
      await expect(p.locator('[name=product]')).toHaveValue('Meu SSD');
      await p.locator('#edit [type=submit]').click();
      await expect(p.locator('.tool-list')).toContainText('199,00');
      await nav('all');
      await file.setInputFiles(sample);
      await range.fill('1, 3');
      await dialog.locator('.primary').click();
      await expect(status).toContainText('2 repetido',{timeout:30000});
      assert.equal(vision,4);
      const backup=p.waitForEvent('download');
      await p.locator('#export').click();
      const data=JSON.parse(await readFile(await (await backup).path(),'utf8'));
      assert.equal(data.items.find(i=>i.product==='Meu SSD').cents,19900);
      assert.equal(data.items.filter(i=>i.context).length,3);
      assert.deepEqual(errors,[]);
      console.log(engine.name(),'OK PDF, PNG, texto, OCR, Qwen, edição, duplicatas e backup.');
    } finally { await browser.close(); }
  }
} finally {await new Promise(resolve=>server.httpServer.close(resolve));}
