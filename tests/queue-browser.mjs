import { firefox, chromium, expect } from '@playwright/test';
import { preview } from 'vite';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const origin='http://127.0.0.1:5192';
const server=await preview({configFile:false,preview:{host:'127.0.0.1',port:5192,strictPort:true}});
await mkdir('test-results',{recursive:true});
try {
  for (const engine of [firefox,chromium]) {
    const browser=await engine.launch();
    try {
      const p=await browser.newPage({viewport:{width:1366,height:868}});
      p.setDefaultTimeout(7000);
      const errors=[],calls=[];
      let held, canceled=0;
      p.on('pageerror',error=>errors.push(error.message));
      await p.route('**/health',r=>r.fulfill({json:{status:'ready',engines:['paddleocr'],visionReady:true,defaultEngine:'paddleocr'}}));
      await p.route('**/cancel',async r=>{
        canceled++;
        const request=held;
        held=null;
        if (request) await request.abort().catch(()=>{});
        await r.fulfill({json:{cancelled:true}});
      });
      await p.route('**/recognize',r=>{
        if (held) errors.push('Concurrent request');
        calls.push(r.request().postDataBuffer().toString().includes('\r\nvision\r\n')?'vision':'ocr');
        held=r;
      });
      async function waitFor(n){
        await expect.poll(()=>calls.length).toBe(n);
        assert.ok(held);
      }
      async function complete(){
        const request=held;
        held=null;
        await request.fulfill({json:calls.at(-1)==='ocr'?
          {text:'SSD 1 TB\nR$ 299,90',engine:'paddleocr'}:
          {description:'Um SSD com etiqueta',tags:['hardware'],engine:'vision',context:{kind:'offer',product:'SSD 1 TB',cents:29990}}});
      }
      await p.goto(origin);
      const files=(await p.evaluate(()=>Array.from({length:7},(_,index)=>{
        const c=document.createElement('canvas'); c.width=300+index;c.height=200;
        const ctx=c.getContext('2d');ctx.fillStyle='#d8e8ff';ctx.fillRect(0,0,c.width,c.height);
        ctx.fillStyle='#323778';ctx.font='22px Arial';ctx.fillText('Print '+(index+1),105,100);
        return c.toDataURL().split(',')[1];
      }))).map((s,i)=>({name:'captura-'+(i+1)+'.png',mimeType:'image/png',buffer:Buffer.from(s,'base64')}));
      const filesInput=p.locator('#files'),panel=p.locator('#processing-queue'),pause=p.locator('#queue-pause');
      await filesInput.setInputFiles(files.slice(0,3));
      await waitFor(1);
      await expect(panel).toHaveAttribute('data-step','ocr');
      await expect(panel.locator('.queue-caption span')).toHaveText('PaddleOCR');
      await expect(panel.locator('.gb-spin ellipse')).toHaveCount(15);
      await expect(panel.locator('.queue-thumb img')).toHaveCount(1);
      await panel.locator('.queue-brand').click();
      await expect(p.locator('.beyond-flight')).toHaveCount(1);
      const star=panel.locator('.queue-star:visible').first();
      await star.click();
      await expect(p.locator('.favorite')).toHaveAttribute('aria-pressed','true');
      await star.click();
      await expect(p.locator('.favorite')).toHaveAttribute('aria-pressed','false');
      await expect(panel.locator('li')).toHaveCount(3);
      await expect(p.locator('#import')).toBeEnabled();
      await pause.click();
      await complete();
      await expect(panel.locator('strong')).toHaveText('Fila pausada');
      await expect(panel).toHaveAttribute('data-step','pause');
      await expect(panel.locator('.gb-rest')).toBeVisible();
      await expect(panel.locator('.gb-spin')).toHaveCSS('animation-play-state','paused');
      await expect(panel.locator('progress')).toHaveAttribute('max','3');
      assert.ok(await panel.locator('progress').evaluate(el=>el.position>0 && el.position<1));
      await p.locator('#theme-toggle').click();
      await p.screenshot({path:'test-results/queue-'+engine.name()+'.png',animations:'disabled'});
      await p.locator('#queue-toggle').click();
      await p.locator('[data-category=favorites]').click();
      await p.locator('[data-category=all]').click();
      await p.locator('.favorite').click();
      await expect(p.locator('.favorite')).toHaveAttribute('aria-pressed','true');
      await filesInput.setInputFiles(files[3]);
      await expect(panel.locator('li')).toHaveCount(4);
      assert.deepEqual(calls,['ocr']);
      await p.locator('#queue-toggle').click();
      await panel.getByRole('button',{name:'Cancelar captura-3.png'}).click();
      await pause.click();
      await waitFor(2);
      await complete();
      await waitFor(3);
      await expect(panel).toHaveAttribute('data-step','vision');
      await expect(panel.locator('.gb-core')).toBeVisible();
      await expect(star).toHaveAttribute('aria-pressed','true');
      await panel.screenshot({path:'test-results/queue-vision-'+engine.name()+'.png'});
      await p.locator('.card-open').last().click();
      await p.locator('#edit [name=notes]').fill('Correção pessoal');
      await complete();
      await waitFor(4);
      await p.locator('#edit [type=submit]').click();
      await expect(p.locator('#detail')).toBeHidden();
      await p.locator('#search').fill('correcao pessoal');
      await expect(p.locator('.card')).toHaveCount(1);
      await p.locator('.card-open').click();
      await expect(p.locator('#edit [name=description]')).toHaveValue('Um SSD com etiqueta');
      await expect(p.locator('#edit [name=product]')).toHaveValue('SSD 1 TB');
      await p.locator('#detail .close').click();
      await p.locator('#search').fill('');
      await complete();
      await waitFor(5);
      await complete();
      await waitFor(6);
      await complete();
      await expect(panel).toHaveClass(/finished/);
      assert.deepEqual(calls,['ocr','ocr','vision','vision','ocr','vision']);
      await expect(p.locator('.card')).toHaveCount(3);
      await panel.locator('#queue-close').click();
      await filesInput.setInputFiles([files[4],files[5]]);
      await waitFor(7);
      await p.setViewportSize({width:390,height:844});
      await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      await p.screenshot({path:'test-results/queue-mobile-'+engine.name()+'.png',animations:'disabled'});
      await p.locator('#queue-cancel').click();
      await expect(panel).toHaveAttribute('data-step','canceled');
      await expect.poll(()=>canceled).toBe(1);
      await expect(panel).toHaveClass(/finished/);
      await expect(p.locator('.card')).toHaveCount(4);
      await p.setViewportSize({width:1366,height:868});
      await filesInput.setInputFiles(files[6]);
      await waitFor(8);
      await p.locator('.card-open').first().click();
      await p.locator('#delete').click();
      await p.locator('#confirm-delete .danger').click();
      await expect(p.locator('#detail')).toBeHidden();
      await complete();
      await expect(panel).toHaveClass(/finished/);
      await expect(panel).toHaveAttribute('data-step','done');
      await expect(panel.locator('.gb-check')).toBeVisible();
      await p.reload();
      await expect(p.locator('.card')).toHaveCount(4);
      assert.equal(calls.length,8);
      // A malformed file must not block the next item. Append while OCR is
      // actually in flight, then cancel the entire queue at a paused boundary.
      const broken={name:'erro.png',mimeType:'image/png',buffer:Buffer.from('bad')};
      await filesInput.setInputFiles([broken,files[5]]);
      await waitFor(9);
      await expect(panel.locator('li.warning')).toHaveCount(1);
      await filesInput.setInputFiles(files[2]);
      await expect(panel.locator('li')).toHaveCount(3);
      await pause.click();
      await complete();
      await expect(panel.locator('strong')).toHaveText('Fila pausada');
      await p.locator('#queue-cancel').click();
      await expect(panel).toHaveClass(/finished/);
      await expect(panel.locator('li.canceled')).toHaveCount(2);
      await expect(p.locator('.card')).toHaveCount(5);
      assert.equal(calls.length,9);
      await p.emulateMedia({reducedMotion:'reduce'});
      await filesInput.setInputFiles(broken);
      await expect(panel).toHaveAttribute('data-step','error');
      await expect(panel.locator('.gb-error')).toBeVisible();
      await expect(panel.locator('li.warning')).toContainText('Não foi possível abrir a imagem');
      await expect(panel.locator('.gb-spin')).toHaveCSS('animation-name','none');
      await p.locator('.brand').click();
      await expect(p.locator('.beyond-flight')).toHaveCount(0);
      assert.deepEqual(errors,[]);
      console.log(engine.name(),'OK FIFO, pausa, retomar, adicionar, minimizar, editar, cancelar, excluir.');
    } finally {await browser.close();}
  }
} finally {await new Promise(resolve=>server.httpServer.close(resolve));}
