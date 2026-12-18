import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import './pdf.css';

GlobalWorkerOptions.workerSrc = worker;
const base = new URL(import.meta.env.DEV ? '/node_modules/pdfjs-dist/' : '/assets/pdfjs/', location.origin).href;

function selection(text, total) {
  const pages = new Set();
  for (const part of text.split(',')) {
    const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) return [];
    const first = Number(match[1]), last = Number(match[2] || match[1]);
    if (first < 1 || last < first || last > total) return [];
    for (let n=first;n<=last;n++) pages.add(n);
  }
  return [...pages].sort((a,b)=>a-b);
}

async function render(page, canvas, edge) {
  const size = page.getViewport({scale:1});
  const viewport = page.getViewport({scale:edge/Math.max(size.width,size.height)});
  canvas.width = Math.max(1,Math.ceil(viewport.width));
  canvas.height = Math.max(1,Math.ceil(viewport.height));
  await page.render({canvas,viewport,background:'#fff'}).promise;
}

async function choosePages(pdf, name, settings) {
  const dialog = document.createElement('dialog');
  dialog.id = 'pdf-select';
  dialog.setAttribute('aria-labelledby','pdf-heading');
  dialog.innerHTML = `<form method="dialog">
    <div class="pdf-preview"><canvas aria-label="Prévia da primeira página"></canvas><small></small></div>
    <section><p class="eyebrow">IMPORTAR PDF</p><h2 id="pdf-heading">Quais páginas salvar?</h2>
    <p class="pdf-name"></p>
    <label>Páginas<input name="range" required autocomplete="off" placeholder="Ex. 1, 3-5"></label>
    <p>Separe por vírgulas ou indique um intervalo. Cada página vira um PNG pesquisável. O PDF original fica no seu dispositivo.</p>
    <label class="pdf-opt"><input type="checkbox" name="ocr">Usar OCR em páginas sem texto</label>
    <label class="pdf-opt"><input type="checkbox" name="vision">Descrever e organizar com Qwen</label>
    <p class="pdf-estimate" role="status"></p>
    <div class="actions"><button class="secondary" type="button">Cancelar</button>
    <button class="primary" type="submit">Importar</button></div></section></form>`;
  const form=dialog.querySelector('form');
  const { range, ocr, vision }=form.elements;
  const submit=form.querySelector('.primary');
  const count=pdf.numPages;
  dialog.querySelector('small').textContent=count===1?'1 página':'Página 1 de '+count;
  dialog.querySelector('.pdf-name').textContent=name;
  range.value=count===1?'1':'1-'+count;
  ocr.checked=settings.ocr;
  vision.checked=settings.vision;
  vision.disabled=!settings.ready;
  const estimate=dialog.querySelector('.pdf-estimate');
  let pages=[];
  function update() {
    pages=selection(range.value,count);
    submit.disabled=!pages.length;
    const calls=pages.length*(Number(vision.checked)+Number(ocr.checked));
    submit.textContent=pages.length?'Importar '+pages.length+(pages.length===1?' página':' páginas'):'Importar';
    estimate.textContent=!pages.length?'Escolha páginas de 1 a '+count+'.':
      (settings.cloud ? 'Os PNGs e textos vão para esta conta. ' : 'Processamento neste PC. ') +
      (settings.paid ? 'Até '+calls+' chamadas de IA pagas.' : 'O texto selecionável é aproveitado sem OCR.') +
      (!settings.ready?' Qwen indisponível.':'');
  }
  form.oninput=update;
  update();
  document.body.append(dialog);
  const canvas=dialog.querySelector('canvas');
  const preview = pdf.getPage(1).then(page=>render(page,canvas,420)).catch(()=>{canvas.hidden=true;});
  let chosen=null;
  form.onsubmit = event => {
    event.preventDefault();
    if (!pages.length) return;
    chosen={pages,ocr:ocr.checked,vision:vision.checked};
    dialog.close();
  };
  dialog.querySelector('.secondary').onclick=()=>dialog.close();
  const closed=new Promise(resolve=>dialog.onclose=resolve);
  if (settings.signal.aborted) {dialog.remove();await preview;return null;}
  dialog.showModal();
  const cancel = ()=>dialog.close();
  settings.signal.addEventListener('abort',cancel,{once:true});
  await closed;
  settings.signal.removeEventListener('abort',cancel);
  dialog.remove();
  await preview;
  return chosen;
}

async function convert(page, name, cloud) {
  const canvas=document.createElement('canvas');
  const max=(cloud?3:20)*1024*1024;
  try {
    const native = await page.getTextContent().catch(()=>null);
    const text = (native?.items || []).map(i=>(i.str||'')+(i.hasEOL?'\n':' ')).join('')
      .replace(/[ \t]+\n/g,'\n').trim().slice(0,40000);
    // Render a bounded canvas. For dense scans retry at lower resolutions without switching to JPEG.
    for (let side=2160;side>=640;side=Math.floor(side*.78)) {
      await render(page,canvas,side);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if (blob && blob.size<=max) {
        const file=new File([blob],name,{type:'image/png'});
        return {file,text};
      }
    }
    throw Error('Não foi possível gerar o PNG dentro do limite de tamanho.');
  } finally {
    canvas.width=canvas.height=0;
    page.cleanup();
  }
}

export async function* pdfPages(file, settings, progress, signal) {
  const task=getDocument({data:new Uint8Array(await file.arrayBuffer()),
    cMapUrl:base+'cmaps/',standardFontDataUrl:base+'standard_fonts/',
    wasmUrl:base+'wasm/',iccUrl:base+'iccs/',useWorkerFetch:true});
  try {
    const pdf=await task.promise;
    if (signal.aborted) return;
    const choices=await choosePages(pdf,file.name,{...settings,signal});
    if (!choices) return;
    const prefix=file.name.replace(/\.pdf$/i,'').slice(0,210);
    const digits=String(pdf.numPages).length;
    settings.begin(choices.pages.length);
    for (const n of choices.pages) {
      await settings.checkpoint();
      if (signal.aborted) break;
      const name=prefix+' - página '+String(n).padStart(digits,'0')+'.png';
      progress('Convertendo '+name+'…');
      try {
        const result=await convert(await pdf.getPage(n),name,settings.cloud);
        if (signal.aborted) break;
        yield {...result, page:n, ocr:choices.ocr, vision:choices.vision};
      } catch (error) { yield {error:name+' · '+error.message}; }
    }
  } catch (error) {
    throw Error(error.name==='PasswordException' ? 'PDF com senha. Importe uma cópia desbloqueada.' :
      'Não foi possível abrir este PDF. Confira se o arquivo está íntegro.');
  } finally { await task.destroy(); }
}
