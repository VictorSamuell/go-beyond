const webext = globalThis.browser ?? chrome;
const $ = s => document.querySelector(s);
const canvas = $('canvas'), box = $('#box'), statusLine = $('#status');
let selection, start;

function draw(rect) {
  selection = rect;
  const [x,y,r,b] = rect || [0,0,1,1];
  box.hidden = !rect;
  Object.assign(box.style,{left:x*100+'%',top:y*100+'%',width:(r-x)*100+'%',height:(b-y)*100+'%'});
  $('#size').textContent = Math.round(canvas.width*(r-x))+' × '+Math.round(canvas.height*(b-y))+' px';
}
function point(e) {
  const r=canvas.getBoundingClientRect();
  return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height].map(n=>Math.max(0,Math.min(1,n)));
}
canvas.onpointerdown = e => { start=point(e); canvas.setPointerCapture(e.pointerId); };
canvas.onpointermove = e => {
  if (!start) return;
  const [x,y]=point(e), [a,b]=start;
  draw([Math.min(x,a),Math.min(y,b),Math.max(x,a),Math.max(y,b)]);
};
canvas.onpointerup = canvas.onpointercancel = () => {
  start=null;
  if (selection && (selection[2]-selection[0]<.005 || selection[3]-selection[1]<.005)) draw(null);
};
$('#reset').onclick = () => draw(null);
$('#close').onclick = () => window.close();

async function review() {
  const key=location.hash.slice(1);
  const value=(await webext.storage.session.get(key))[key];
  await webext.storage.session.remove(key);
  if (!value || value.error) throw Error(value?.error || 'Prévia expirada. Capture a página novamente.');
  const img=new Image();
  img.src=value.data;
  await img.decode();
  canvas.width=img.width; canvas.height=img.height;
  canvas.getContext('2d').drawImage(img,0,0);
  $('#title').value=value.title || 'Captura do navegador';
  $('#source').value=value.source;
  if (value.hint) $('#hint').textContent=value.hint;
  draw(value.rect);
  $('#save').disabled=false;
}
review().catch(e=>statusLine.textContent=e.message);

function encode(cloud) {
  const [x,y,r,b] = selection || [0,0,1,1];
  const out=document.createElement('canvas');
  out.width=Math.max(1,Math.round((r-x)*canvas.width));
  out.height=Math.max(1,Math.round((b-y)*canvas.height));
  out.getContext('2d').drawImage(canvas,-Math.round(canvas.width*x),-Math.round(canvas.height*y));
  let data=out.toDataURL();
  if (cloud && data.length>4194304) data=out.toDataURL('image/jpeg',.85);
  if (!data.startsWith('data:image/') || data.length>(cloud ? 4194304 : 27000000)) throw Error('Recorte uma área menor e tente novamente.');
  return data;
}

// Executed in the browser's isolated world. Never pass the capture to an unrelated origin.
function deliver(origin, payload) {
  if (location.origin!==origin || location.pathname!=='/') return 'offline';
  const input=document.querySelector('#gb-capture[data-ready=true]');
  if (!input) return document.querySelector('#access-form') ? 'login' : 'wait';
  if (!payload) return input.dataset.state==='saving' ? 'busy' : 'ready';
  if (input.dataset.state==='saving') return 'busy';
  const [head,value]=payload.data.split(',');
  const bytes=Uint8Array.from(atob(value),c=>c.charCodeAt(0));
  const jpeg=head.includes('jpeg');
  const transfer=new DataTransfer();
  transfer.items.add(new File([bytes],jpeg?'captura.jpg':'captura.png',{type:jpeg?'image/jpeg':'image/png'}));
  input.files=transfer.files;
  input.dataset.source=payload.source;
  input.dataset.title=payload.title;
  input.dispatchEvent(new Event('change'));
  return input.dataset.state;
}
function readState(origin) {
  if (location.origin===origin) return document.querySelector('#gb-capture')?.dataset.state;
}

$('form').onsubmit = async e => {
  e.preventDefault();
  $('#save').disabled=true;
  try {
    const port=$('#dest').value;
    if (!['5180','5184'].includes(port)) throw Error('Destino inválido.');
    const source=$('#source').value.trim();
    if (source) {
      const url=new URL(source);
      if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw Error('Use uma URL HTTP ou HTTPS sem credenciais.');
    }
    const data=encode(port==='5184');
    const origin='http://127.0.0.1:'+port;
    const tabs=await webext.tabs.query({url:'http://127.0.0.1/*'});
    const matches=tabs.filter(t=>t.url===origin+'/');
    if (port==='5184' && matches.length>1) throw Error('Deixe aberta apenas a aba da conta Cloud que vai receber a captura.');
    const tab=matches[0] || await webext.tabs.create({url:origin+'/',active:false});
    const run=async (func,...args) => (await webext.scripting.executeScript({target:{tabId:tab.id},func,args:[origin,...args]}))[0]?.result;
    statusLine.textContent='Conectando à biblioteca…';
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    let state;
    for (let i=0; i<32; i++) {
      state=await run(deliver,null).catch(()=>null);
      if (state && state!=='wait') break;
      await wait(250);
    }
    if (state==='login') {
      await webext.tabs.update(tab.id,{active:true});
      throw Error('Entre na Cloud, volte a esta aba e clique em salvar novamente.');
    }
    if (state==='busy') throw Error('A biblioteca está ocupada. Aguarde e tente de novo.');
    if (state!=='ready') throw Error('Abra '+(port==='5184'?'iniciar-cloud.cmd':'iniciar.cmd')+' e tente novamente.');
    statusLine.textContent='Salvando e processando a imagem…';
    state=await run(deliver,{source,title:$('#title').value.trim(),data});
    for (let i=0;state==='saving' && i<1100;i++) {
      await wait(600);
      state=await run(readState);
    }
    if (state==='busy') throw Error('Feche os detalhes e aguarde a biblioteca ficar disponível.');
    if (state!=='ok' && state!=='duplicate') throw Error('Confira o resultado no Go Beyond antes de repetir o envio.');
    statusLine.textContent= state==='ok' ? 'Salvo na biblioteca.' : 'Esta captura já estava na biblioteca.';
    await webext.tabs.update(tab.id,{active:true});
  } catch(err) {
    statusLine.textContent=err.message;
    $('#save').disabled=false;
  }
};
