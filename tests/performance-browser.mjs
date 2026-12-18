import {chromium, firefox, expect} from '@playwright/test';
import {preview} from 'vite';
import assert from 'node:assert/strict';

const origin='http://127.0.0.1:5194';
const server=await preview({configFile:false,preview:{host:'127.0.0.1',port:5194,strictPort:true}});
try {
  for (const engine of [chromium,firefox]) {
    const browser=await engine.launch();
    try {
      const context=await browser.newContext();
      const calls=[],errors=[];
      let interrupt=true;
      await context.route('**/health',r=>r.fulfill({json:{status:'ready',engines:['paddleocr'],defaultEngine:'paddleocr',visionReady:true}}));
      await context.route('**/recognize',r=>{
        const vision=r.request().postDataBuffer().toString().includes('\r\nvision\r\n');
        calls.push(vision?'vision':'ocr');
        if (interrupt && calls.length===2) return;
        return r.fulfill({json:vision?{description:'Teclado',tags:[],engine:'vision'}:{text:'Teclado novo',engine:'paddleocr'}});
      });
      async function open() {
        const p=await context.newPage();
        p.on('pageerror',e=>errors.push(e.message));
        await p.goto(origin);
        await expect(p.locator('#gb-capture')).toHaveAttribute('data-ready','true');
        return p;
      }
      const first=await open();
      const files=(await first.evaluate(()=>Array.from({length:4},(_,i)=>{
        const c=document.createElement('canvas'); c.width=960+i;c.height=300;
        return c.toDataURL().split(',')[1];
      }))).map((data,i)=>({name:'teste-'+i+'.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')}));
      await first.locator('#files').setInputFiles(files.slice(0,3));
      await expect.poll(()=>calls.length).toBe(2);
      const other=await open();
      await expect(other.locator('#recover-imports')).toBeHidden();
      await other.close();
      await first.close();
      interrupt=false;
      const p=await open();
      await p.locator('#recover-resume').click({timeout:5000});
      await expect(p.locator('#processing-queue')).toHaveClass(/finished/);
      await expect(p.locator('.card')).toHaveCount(3);
      // First OCR committed, second was interrupted, third file still queued.
      assert.deepEqual(calls,['ocr','ocr','ocr','ocr','vision','vision','vision']);
      await expect.poll(()=>p.locator('.card img').first().evaluate(img=>img.naturalWidth)).toBe(480);
      await p.locator('.card-open').first().click();
      await expect.poll(()=>p.locator('.detail-image img').evaluate(img=>img.naturalWidth)).toBe(962);
      await p.locator('#detail .close').click();
      const kept=await p.locator('.card').first().elementHandle();
      await p.locator('.favorite').last().click();
      await expect(p.locator('.favorite').last()).toHaveAttribute('aria-pressed','true');
      assert.ok(await kept.evaluate(node=>node.isConnected));
      await p.locator('#files').setInputFiles([files[3]]);
      await expect(p.locator('#status')).toContainText('1 print(s) adicionado');
      await p.reload();
      await expect(p.locator('.card')).toHaveCount(4);
      await expect(p.locator('#recover-imports')).toBeHidden();
      // Use a fresh context to check schema migration and pagination.
      const lib=await browser.newPage();
      await lib.route(origin+'/seed',r=>r.fulfill({contentType:'text/html',body:'<title>seed</title>'}));
      await lib.goto(origin+'/seed');
      await lib.evaluate(async()=>{
        const req=indexedDB.open('recorte-library',1);
        req.onupgradeneeded=()=>req.result.createObjectStore('prints',{keyPath:'id'});
        const db=await new Promise(resolve=>{req.onsuccess=()=>resolve(req.result);});
        const blob=await fetch('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=').then(r=>r.blob());
        const write=db.transaction('prints','readwrite');
        for (let i=0;i<90;i++) write.objectStore('prints').put({id:String(i),blob,title:'Produto '+i,filename:i+'.png',category:'Outros',text:'',notes:'',createdAt:new Date(2020,0,i+1).toISOString()});
        await new Promise(resolve=>{write.oncomplete=resolve;});
        db.close();
      });
      await lib.goto(origin);
      await expect(lib.locator('.card')).toHaveCount(32);
      await lib.locator('#gallery-more').scrollIntoViewIfNeeded();
      await expect(lib.locator('.card')).toHaveCount(64);
      await lib.locator('#search').fill('Produto 11');
      await expect(lib.locator('.card')).toHaveCount(1);
      assert.deepEqual(errors,[]);
      console.log(engine.name(),'OK recuperação, isolamento por aba, miniatura, original, atualização parcial e busca além da primeira página.');
    } finally {await browser.close();}
  }
} finally {await new Promise(resolve=>server.httpServer.close(resolve));}
