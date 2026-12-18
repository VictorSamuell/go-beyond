import { chromium, firefox, expect } from '@playwright/test';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
const hasTheme = existsSync('.runtime/soundtrack.mp3');

// A short silent PCM file exercises playback without needing a recording.
const wav=Buffer.alloc(44+16000);
wav.write('RIFF'); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVEfmt ',8);
wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
wav.writeUInt32LE(8000,24); wav.writeUInt32LE(16000,28);
wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34);
wav.write('data',36); wav.writeUInt32LE(wav.length-44,40);

await mkdir('test-results',{recursive:true});
const server=await preview({configFile:false,preview:{host:'127.0.0.1',port:5187,strictPort:true}});
try {
  for(const engine of [firefox,chromium]) {
    const browser=await engine.launch();
    try {
      const p=await browser.newPage({viewport:{width:1360,height:860}});
      const name='test-results/spin-'+engine.name();
      const external=[];
      await p.route('**/*',route=>{
        const url=route.request().url();
        if (url.startsWith('http')&&!url.startsWith('http://127.0.0.1:5187/')) {
          external.push(url);
          return route.abort();
        }
        return route.continue();
      });
      await p.goto('http://127.0.0.1:5187/');
      const orb=p.locator('.spin-orb'),audio=p.locator('#spin-audio'),toggle=p.locator('#sound-toggle');
      const silentFile={name:'teste.wav',mimeType:'audio/wav',buffer:wav};
      await expect(orb).toBeVisible();
      await expect(toggle).toBeHidden();
      await expect(p.locator('iframe,#spin-player,#spin-track,audio[controls]')).toHaveCount(0);
      await p.locator('.heading').screenshot({path:name+'.png'});
      if (hasTheme) {
        await expect(audio).toHaveAttribute('src','/soundtrack.mp3');
        assert.equal(await audio.evaluate(e=>e.paused),true);
        await audio.evaluate(e=>{ e.muted = true; });
        await orb.click();
        await expect.poll(()=>audio.evaluate(e=>!e.paused && e.currentTime>0 && e.duration>0 && e.loop)).toBe(true);
        console.log(engine.name(), 'MP3',await audio.evaluate(e=>e.duration));
        await p.locator('[data-category="shopping"]').click();
        assert.equal(await audio.evaluate(e=>e.paused),false);
        await toggle.click();
        await expect.poll(()=>audio.evaluate(e=>e.paused)).toBe(true);
        await p.locator('[data-category="all"]').click();
      }
      const chooser=p.waitForEvent('filechooser');
      await (hasTheme ? p.locator('#sound-change') : orb).click();
      await (await chooser).setFiles(silentFile);
      await expect.poll(()=>audio.evaluate(e=>!e.paused && e.currentTime>0 && e.loop && !e.controls)).toBe(true);
      await expect(orb).toHaveAttribute('aria-pressed','true');
      await expect(toggle).toBeVisible();
      await p.locator('.sound-options input').fill('20');
      await p.locator('.heading').screenshot({path:name+'-track.png'});
      await p.locator('[data-category="shopping"]').click();
      await expect(toggle).toBeVisible();
      assert.equal(await audio.evaluate(e=>e.paused),false);
      await toggle.click();
      await expect.poll(()=>audio.evaluate(e=>e.paused)).toBe(true);
      await p.reload();
      await expect(toggle).toBeVisible();
      assert.ok(await audio.evaluate(e=>e.paused && e.volume===0.2));
      await orb.press('Enter');
      await expect.poll(()=>audio.evaluate(e=>!e.paused && e.currentTime>0)).toBe(true);
      await orb.click();
      await expect(orb).toHaveAttribute('aria-pressed','false');
      const replace=p.waitForEvent('filechooser');
      await p.locator('#sound-change').click();
      await (await replace).setFiles({...silentFile,name:'outra.wav'});
      await expect(orb).toHaveAttribute('aria-label',/Pausar música · outra.wav/);
      await p.emulateMedia({reducedMotion:'reduce'});
      assert.equal(await p.locator('.threads').evaluate(e=>getComputedStyle(e).animationName),'none');
      for(const width of [1024,780,390,320]){
        await p.setViewportSize({width,height:844});
        await p.locator('.heading').screenshot({path:name+'-'+width+'.png'});
        await orb.click();
        await expect(toggle).toBeVisible();
        await expect(p.locator('iframe,#spin-player,#spin-track,audio[controls]')).toHaveCount(0);
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
      }
      await p.locator('#sound-clear').click();
      await expect(toggle).toBeHidden();
      await expect.poll(()=>audio.evaluate(e=>e.paused)).toBe(true);
      await p.reload();
      await expect(orb).toHaveAttribute('aria-label',hasTheme ? /Tocar música/ : /Escolher música/);
      await expect(toggle).toBeHidden();
      await orb.evaluate((target,bytes)=>{
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(new File([Uint8Array.from(bytes)],'drop.wav',{type:'audio/wav'}));
        target.dispatchEvent(new DragEvent('drop',{dataTransfer,bubbles:true,cancelable:true}));
      },Array.from(wav));
      await expect(orb).toHaveAttribute('aria-label',/Pausar música · drop.wav/);
      assert.deepEqual(external,[]);
      console.log(engine.name(),'OK: bolhas, música de fundo, volume, persistência, arrastar e soltar, teclado, movimento reduzido e celular.');
    } finally { await browser.close(); }
  }
} finally {await new Promise(resolve=>server.httpServer.close(resolve));}
