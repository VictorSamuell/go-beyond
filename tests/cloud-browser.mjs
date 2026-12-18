import { chromium, firefox, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { mkdir } from 'node:fs/promises';

const port = 5186, origin = 'http://127.0.0.1:' + port;
const id = randomUUID().replaceAll('-', '');
const proc = spawn('.venv-ocr/Scripts/python.exe', ['-m','uvicorn','cloud.preview:app','--host','127.0.0.1','--port',String(port),'--no-access-log'],
  {windowsHide:true,stdio:'inherit',env:{...process.env,GB_TEST_DB:id,PYTHONUTF8:'1',GO_BEYOND_PARENT_PID:String(process.pid)}});
let browser;
try {
  await mkdir('test-results', {recursive:true});
  for (let i=0; i<70; i++) {
    assert.equal(proc.exitCode, null);
    if (await fetch(origin+'/cloud-config.json').then(r=>r.ok).catch(()=>false)) break;
    await wait(200);
  }
  assert.equal(proc.exitCode,null);
  browser = await (process.env.GB_BROWSER === 'firefox' ? firefox : chromium).launch();
  const errors = [];
  async function session(email, register) {
    const page = await browser.newPage({viewport:{width:1360,height:880}});
    page.on('pageerror', err=>{errors.push(err.message);console.log(err.message)});
    await page.route('**/*', r=>{
      if (/^https?:/.test(r.request().url()) && !r.request().url().startsWith(origin+'/')) {
        errors.push(r.request().url()); return r.abort();
      }
      return r.continue();
    });
    await page.goto(origin);
    await expect(page.locator('#access-form')).toBeVisible();
    await page.screenshot({path:'test-results/cloud-login.png'});
    if (register) await page.locator('#access-form .text-button').click();
    await page.locator('[name=email]').fill(email+'@example.test');
    await page.locator('[name=password]').fill(id);
    await page.locator('#access-form .primary').click();
    await expect(page.locator('#cloud-quota')).toContainText('0/300');
    await expect(page.locator('#sync')).toBeEnabled();
    return page;
  }
  const first = await session('ana',true), second = await session('ana',false);
  const other = await session('bia',true);
  if (await first.locator('#spin-audio').getAttribute('src')) {
    const audio = first.locator('#spin-audio');
    await audio.evaluate(el=>{el.muted=true;});
    await first.locator('.spin-orb').click();
    await expect.poll(()=>audio.evaluate(el=>el.loop && !el.paused && el.duration>0 && el.currentTime>0)).toBe(true);
    console.log('Cloud preview MP3',await audio.evaluate(el=>el.duration));
    await first.locator('.spin-orb').click();
    await expect.poll(()=>audio.evaluate(el=>el.paused)).toBe(true);
  }
  const img = await first.evaluate(()=>{const c=document.createElement('canvas');c.width=700;c.height=400;
    const ctx=c.getContext('2d');ctx.fillStyle='#fbf6ff';ctx.fillRect(0,0,700,400);
    ctx.fillStyle='#4937cb';ctx.font='bold 40px Arial';ctx.fillText('SSD 1 TB',80,150);ctx.fillText('R$ 299,00',80,225);
    return c.toDataURL().split(',')[1]});
  await first.locator('#files').setInputFiles({name:'SSD.png',mimeType:'image/png',buffer:Buffer.from(img,'base64')});
  await expect(first.locator('#status')).toContainText('1 print(s) adicionado');
  await first.screenshot({path:'test-results/cloud-library.png',fullPage:true});
  await second.locator('#sync').click();
  await expect(second.locator('.card')).toHaveCount(1);
  await other.locator('#sync').click();
  await expect(other.locator('.card')).toHaveCount(0);
  assert.deepEqual(await other.evaluate(()=>indexedDB.databases()), []);
  const key=await first.locator('.card-open').getAttribute('data-open');
  const forbidden=await other.evaluate(async key=>(await fetch('/api/cloud',{method:'POST',
    headers:{Authorization:'Bearer '+sessionStorage.getItem('gb-cloud-token'),'X-Go-Beyond':'cloud','Content-Type':'application/json'},
    body:JSON.stringify({op:'image',id:key})})).status,key);
  assert.equal(forbidden,404);
  await first.locator('.card-open').click();
  await second.locator('.card-open').click();
  await expect(second.locator('#detail')).toBeVisible();
  await first.locator('.organizer summary').click();
  await first.locator('[name=source]').fill('https://loja.example.org/teste');
  await first.locator('[name=amount]').fill('299,00');
  await first.locator('[name=product]').fill('SSD 1 TB');
  await first.locator('[name=dateMode]').selectOption('manual');
  await first.locator('[name=reminder]').fill('2030-10-15');
  await first.locator('[name=notes]').fill('Memória do projeto');
  await first.locator('#edit [type=submit]').click();
  await expect(first.locator('#detail')).toBeHidden();
  await second.locator('[name=notes]').fill('edição atrasada');
  await second.locator('#edit [type=submit]').click();
  await expect(second.locator('#detail-status')).toContainText('Outra sessão');
  await second.locator('#detail .close').click();
  await second.locator('#sync').click();
  await expect(second.locator('.card p')).toHaveText('Memória do projeto');
  await second.setViewportSize({width:390,height:844});
  await second.screenshot({path:'test-results/cloud-mobile.png',fullPage:true});
  assert.ok(await second.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if (process.argv.includes('--qwen')) {
    await first.locator('.card-open').click();
    await first.locator('#show-chat').click();
    await first.locator('#chat-question').fill('Qual o preço na imagem? Responda só com o valor.');
    await first.locator('#chat-question').press('Enter');
    await expect(first.locator('.chat-answer p')).toContainText('299',{timeout:160000});
    await first.locator('#detail .close').click();
    await first.locator('#open-library-chat').click();
    await first.locator('#lib-form textarea').fill('O que anotei no print do SSD?');
    await first.locator('#lib-form textarea').press('Enter');
    await expect(first.locator('#lib-log .chat-answer > p')).toContainText(/projeto/i,{timeout:120000});
    await first.locator('#library-chat .close').click();
    await expect(first.locator('#cloud-quota')).toContainText('2/300');
  }
  await first.locator('.favorite').click();
  await expect(first.locator('.favorite')).toHaveAttribute('aria-pressed','true');
  const done = first.waitForEvent('download');
  await first.locator('#export').click();
  const file = await done;
  await first.locator('.card-open').click();
  await first.locator('#delete').click();
  await first.locator('#confirm-delete .danger').click();
  await expect(first.locator('.card')).toHaveCount(0);
  await first.locator('#backup-file').setInputFiles(await file.path());
  await expect(first.locator('.favorite')).toHaveAttribute('aria-pressed','true');
  await first.locator('[data-category=shopping]').click();
  await expect(first.locator('.tool-row')).toContainText('299,00');
  await first.locator('[data-category=links]').click();
  await expect(first.locator('.tool-row a')).toHaveAttribute('href','https://loja.example.org/teste');
  await first.locator('[data-category=reminders]').click();
  await expect(first.locator('.tool-row')).toContainText('15/10/2030');
  // Simulate only the paid analysis. PDF rendering and cross-session persistence use the preview API.
  const writer = await chromium.launch();
  let pdf;
  try {
    const sheet = await writer.newPage();
    await sheet.setContent('<h1>Oferta especial</h1><p>R$ 199,90</p>');
    pdf = await sheet.pdf();
  } finally { await writer.close(); }
  await first.route('**/api/cloud',route=>{
    const req=route.request().postDataJSON();
    if (req.op!=='ai') return route.fallback();
    assert.equal(req.mode,'describe');
    return route.fulfill({json:{description:'Periférico',tags:[],context:{kind:'offer',product:'Teclado K10',cents:19990,days:[]}}});
  });
  await first.locator('#files').setInputFiles({name:'loja.pdf',mimeType:'application/pdf',buffer:pdf});
  await expect(first.locator('#pdf-select')).toBeVisible({timeout:10000});
  await first.locator('#pdf-select [name=vision]').check();
  await first.locator('#pdf-select .primary').click();
  await expect(first.locator('#processing-queue')).toHaveClass(/finished/,{timeout:30000});
  await second.locator('#sync').click();
  await second.locator('[data-category=shopping]').click();
  await expect(second.locator('.tool-row').filter({hasText:'Teclado K10'})).toContainText('199,90');
  await first.locator('#logout').click();
  await expect(first.locator('#access-form')).toBeVisible();
  assert.deepEqual(errors,[]);
  console.log('OK: contas isoladas, mesma conta em duas sessões, conflito, backup, exclusão, restauração, mobile e saída.',process.argv.includes('--qwen')?'Qwen real nos dois chats.':'');
} finally { await browser?.close(); proc.kill(); }
