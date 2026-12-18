import { firefox, chromium, expect } from '@playwright/test';
import { preview } from 'vite';
import { readFile, mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const server=await preview({configFile:false, preview:{host:'127.0.0.1',port:5195,strictPort:true}});
const browser=await (process.env.GB_BROWSER==='chromium'?chromium:firefox).launch();
try {
  const p=await browser.newPage({viewport:{width:1440,height:940}});
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
  await p.route('**/health',r=>r.fulfill({json:{status:'ready',visionReady:true,supportsLibraryChat:true,engines:['paddleocr']}}));
  await p.goto('http://127.0.0.1:5195/');
  await mkdir('test-results',{recursive:true});
  const shots=async name=>p.screenshot({path:'test-results/soft-'+name+'.png',animations:'disabled'});
  const items=await p.evaluate(()=>['SSD 1 TB','SSD 1 TB','Certificado de participação','Prova de matemática'].map((title,i)=>{
    const c=document.createElement('canvas');
    c.width=150+i;
    return {title,filename:'demo-'+i+'.png',image:c.toDataURL(),createdAt:'2026-12-0'+(i+1)+'T12:00:00Z',notes:'',
      text:['R$ 349,90','R$ 299,90','Certificado','Prova 15/03/2030'][i]};
  }));
  if(process.argv.includes('--demo')){
    const kit=JSON.parse(await readFile('.runtime/kit-go-beyond/demo-go-beyond.json','utf8'));
    items.forEach((row,i)=>{row.image=kit.items[i].image;});
  }
  items.forEach((item,i)=>{
    item.category=i<2?'Tecnologia':'Estudos';
    item.favorite=i===1||i===3;
    item.description=['Oferta à vista por R$ 349,90','Oferta à vista por R$ 299,90','Oficina de astronomia','Revisar matrizes e determinantes'][i];
    if (i<2) item.product='SSD 1 TB';
    if (i===2) item.filename='certificado - página 1.png';
  });
  await p.locator('#backup-file').setInputFiles({name:'demo.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({app:'recorte',version:1,items}))});
  await expect(p.locator('.card')).toHaveCount(4);
  await p.reload();
  await expect(p.locator('.card')).toHaveCount(4);
  const search=p.locator('#search');
  await expect(p.locator('#vision-state')).toContainText('produtos');
  await shots('claro');
  await p.locator('#theme-toggle').click();
  await shots('escuro');
  await p.locator('#menu-toggle').click();
  await p.reload();
  await expect(p.locator('#menu-toggle')).toHaveAttribute('aria-expanded','false');
  await expect(p.locator('#theme-toggle')).toHaveAttribute('aria-pressed','true');
  await p.locator('#open-library-chat').click();
  await expect(p.locator('#lib-intro')).toBeVisible();
  await shots('chat');
  await search.fill('ssd até R$ 300');
  await expect(p.locator('.card')).toHaveCount(1);
  await expect(p.locator('.card')).toContainText('299,90');
  await search.fill('matem');
  await search.press('ArrowDown');
  await p.keyboard.press('Enter');
  await expect(search).toHaveValue('Prova de matemática');
  await expect(p.locator('.card')).toHaveCount(1);
  await search.fill('');
  const filters=p.locator('#search-hints button');
  for(const [key,n] of [['PDFs',1],['Favoritos',2],['Com preço',2],['Lembretes',1],['Documentos',1]]){
    await filters.filter({hasText:key}).first().click();
    await expect(p.locator('.card')).toHaveCount(n);
    await p.locator('#search-hints [aria-pressed=true]').click();
  }
  await p.locator('.card-open').first().click();
  await expect(p.locator('#detail')).toBeVisible();
  await shots('detalhe');
  await p.locator('#detail .close').click();
  await p.locator('#library-chat .close').click();
  await p.locator('#menu-toggle').click();
  for(const width of [1100,850,390,320]){
    await p.setViewportSize({width,height:844});
    await p.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth,null,{timeout:1500});
    if(width===390) await shots('celular');
    await p.locator('#open-library-chat').click();
    if(width===1100) await shots('laptop');
    await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await p.locator('#library-chat .close').click();
  }
  await p.locator('#menu-toggle').click();
  await expect(p.locator('#navigation')).toBeHidden();
  await p.locator('#menu-toggle').click();
  await expect(p.locator('#navigation')).toBeVisible();
  assert.deepEqual(errors,[]);
  console.log('OK tema, menu, filtros, faixa de preço, sugestões, chat aberto e telas pequenas.');
}finally{await browser.close(); await new Promise(done=>server.httpServer.close(done));}
