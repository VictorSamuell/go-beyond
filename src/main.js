import './beyond.css';
import { createGallery } from './gallery.js';
import { bindSearch } from './search.js';
import { setupSpin } from './spin.js';
import { tools, toolName, toolIcon, belongs, panel, bindOrganizer, exportDay } from './tools.js';
import { inspect, extras, webLink } from './organize.js';
import { qrText, similarities } from './pixels.js';
import { cloud } from './edition.js';
import './ocr-controls.css';
import './readers.css';
import './vision.css';
import './library-layout.css';
import * as db from './db.js';
import { categories, categorize, titleFrom, digest, validateBackup, parseTags, needsDescription, addDescription } from './library.js';
import { recognizeDetailed, describeImage, localStatus, releaseLocalReader, preferredEngine, engineLabels } from './ocr.js';
import { brand } from './brand.js';
import { icon, logo } from './icons.js';
import { bindLibraryChat } from './library-chat.js';
import { chatPanel, bindChat } from './chat.js';
import { visualFields, bindVisualFields } from './vision-ui.js';
import { createQueue } from './queue.js';
import { beyond } from './queue-orb.js';
import { appearance } from './appearance.js';

const icons = { all: icon('library'), favorites: icon('star'), Tecnologia: icon('tech'), Estudos: icon('book'), Receitas: icon('recipe'), Compras: icon('bag'), Ideias: icon('bulb'), Outros: icon('folder') };
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
let visionReady = false, pendingDescriptions = [];
let items = [], active = 'all', busy = false, selected, urls = [];
const app = document.querySelector('#app');
document.title = `${brand.name} ${cloud ? 'Cloud' : 'Local'} — sua biblioteca de prints`;
app.innerHTML = `
  <aside class="sidebar">
    <div class="brand-row"><a class="brand" href="/" aria-label="${brand.name}, início">${logo}<span>${brand.wordmark}<span class="brand-dot">.</span></span></a><button id="menu-toggle" class="chrome-button" aria-controls="navigation">${icon('sidebar')}</button></div>
    <div class="workspace"><span class="avatar">${icon('folder')}</span><div>Meu espaço<small>Biblioteca pessoal</small></div></div>
    <p class="nav-label">Biblioteca</p><nav id="navigation" aria-label="Categorias"></nav>
    <div class="sidebar-bottom"><div class="privacy-note">${icon('lock')}<div><strong>Seu espaço, de verdade.</strong><p>Salvo neste navegador.<br>Gratuito e sem conta.</p></div></div><div class="backup-actions"><button id="export" class="quiet" title="Exportar backup" aria-label="Exportar backup">${icon('download')} Exportar backup</button><button id="restore" class="quiet" title="Restaurar backup" aria-label="Restaurar backup">${icon('upload')} Restaurar backup</button></div><small>Guarde um backup antes de limpar os dados do navegador.</small></div>
  </aside>
  <main>
    <header class="topbar"><div class="breadcrumb">Meu espaço <span>/</span> <strong>Biblioteca</strong></div><div class="library-tools"><span class="local-badge"><i></i> ${cloud ? 'Cloud' : 'Local e gratuito'}</span><button id="theme-toggle" class="chrome-button" aria-label="Modo escuro"></button><button aria-controls="library-chat" aria-expanded="false" id="open-library-chat" class="primary">${icon('chat')} Conversar com a biblioteca</button></div></header>
    ${cloud ? `<div class="cloud-panel"><strong>Go Beyond Cloud</strong><span id="cloud-quota">Conectando…</span><button id="sync" class="text-button">${icon('refresh')} Sincronizar</button><button id="logout" class="secondary">Sair</button></div>` : ''}
    <section class="heading" id="dropzone" aria-label="Importar prints e PDFs">
      <div class="hero-copy">
        <p class="eyebrow"><span></span> SUA BIBLIOTECA PESSOAL</p>
        <h1>Boas ideias<br>merecem <span>ir além.</span></h1>
        <div class="import-line">
          <button class="primary" id="import">${icon('plus')} Adicionar prints ou PDF</button>
          <div class="import-hint">Arraste aqui ou cole com <kbd>Ctrl</kbd> + <kbd>V</kbd>
            <small>PDF, PNG, JPG ou WebP · até ${cloud ? 3 : 20} MB por imagem</small>
          </div>
        </div>
      </div>
    </section>
    <section class="vision-bar" aria-label="Análise visual automática">
      <label><input id="auto-describe" type="checkbox" checked>Descrever e organizar com Qwen</label>
      <span id="vision-state">Verificando a descrição visual local…</span>
      ${cloud ? '' : `<button id="reader-toggle" aria-controls="reader-options" aria-expanded="false" class="text-button">${icon('settings')} Ajustes do leitor</button>`}
    </section>
    <section id="reader-options" hidden class="reader-bar" aria-label="Leitor de imagens"><label>Leitor<select id="reader-engine"><option value="auto">Automático</option><option value="paddleocr">PaddleOCR</option><option value="paddleocr-vl">PaddleOCR-VL</option><option value="tesseract">Leitor leve (navegador)</option></select></label><span id="reader-state">Verificando os leitores locais…</span><button id="release-reader" class="text-button">Liberar memória da IA</button></section>
    <div id="recover-imports" hidden><section class="vision-bar">
      <span>Há prints de uma importação interrompida neste navegador.</span>
      <button class="secondary" id="recover-resume">Retomar fila</button>
      <button class="text-button" id="recover-discard">Descartar pendências</button>
    </section></div>
    <div id="status" class="status" role="status" aria-live="polite" hidden></div>
    <button type="button" id="stop-pages" class="secondary" hidden>Parar após esta página</button>
    <button type="button" id="skip-descriptions" class="secondary" hidden>Pular descrições restantes</button>
    <section class="collection"><div class="collection-heading"><h2 id="collection-title">Todos os prints <span>0</span></h2><label class="sort-label">Ordenar <select id="sort" aria-label="Ordenar prints"><option value="new">Mais recentes</option><option value="old">Mais antigos</option><option value="title">Título A–Z</option></select></label></div>
    <div id="tool-info" hidden></div>
    <div class="search-line"><label class="search">${icon('search')}<input id="search" type="search" placeholder="Buscar na biblioteca" aria-label="Buscar prints" autocomplete="off"><kbd>/</kbd></label>
    <button class="secondary" id="visual-search" aria-label="Buscar por imagem" title="Buscar por imagem">${icon('image')}<span>Buscar por imagem</span></button>
    <input id="visual-file" type="file" accept="image/png,image/jpeg,image/webp" hidden></div>
    <div id="search-hints" role="group" aria-label="Filtros e sugestões de busca" hidden></div>
    <div id="visual-mode" hidden>Por semelhança de cores e formas · A foto não foi salva.<button class="text-button" id="visual-reset">Limpar busca visual</button></div>
    <div id="batch-vision" hidden>
      <div><strong id="pending-count"></strong><small>Somente nos resultados atuais. Seus títulos e etiquetas serão mantidos.</small></div>
      <button type="button" id="describe-pending" class="secondary" aria-describedby="pending-count">${icon('image')} Descrever pendentes</button>
    </div>
    <div id="grid" class="grid"></div></section>
    <footer><span>${logo} Salvar é só o começo.</span><span>${brand.name} · Biblioteca pessoal</span></footer>
  </main>
  <input id="files" type="file" accept="image/png,image/jpeg,image/webp,application/pdf,.pdf" multiple hidden>
  <input id="backup-file" type="file" accept="application/json,.json" hidden>
  <dialog id="library-chat" aria-label="Conversar com a biblioteca"></dialog>
  <dialog id="detail" aria-label="Editar print"></dialog>
  <dialog id="confirm-delete"><form method="dialog"><h2>Excluir este print?</h2><p>O print e suas anotações serão removidos da biblioteca.</p><div class="actions"><button value="cancel" class="secondary">Cancelar</button><button value="delete" class="danger">Excluir print</button></div></form></dialog>
  <dialog id="compare" class="compare-dialog" aria-label="Comparar leitores"></dialog>
`;
const $ = selector => document.querySelector(selector);
appearance();
const search = bindSearch(render);
const restoreMusic = setupSpin($('.heading'));
if (!cloud) void restoreMusic('local');
if (cloud) {
  $('.privacy-note p').textContent = cloud.preview ? 'Conta de teste neste PC. Sem custos de AWS.' : 'Salvo na sua conta AWS. IA cobrada por uso.';
  $('.sidebar-bottom>small').textContent = 'Restaurar um backup envia seus prints para esta conta.';
  $('.vision-bar').insertAdjacentHTML('afterbegin', '<label><input type="checkbox" id="auto-ocr">Extrair texto</label>');
  $('#logout').onclick = () => void cloud.logout();
  $('#sync').onclick = () => void syncLibrary(true);
  // Let the file chooser dispatch its change event before a focus sync locks uploads.
  let syncTimer;
  window.addEventListener('focus', () => {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => void syncLibrary(false), 500);
  });
}
async function syncLibrary(manual) {
  if (busy || document.querySelector('dialog:modal')) return;
  try {
    lock(true);
    await refresh();
    await updateReaderState();
    if (manual) notice('Biblioteca sincronizada.');
  } catch (error) { handle(error); }
  finally { lock(false); }
}
function ocrMetadata({ text, suggestedTitle, ...metadata }) { return metadata; }
function visionMetadata({ description, tags, suggestedTitle, context, ...metadata }) { return metadata; }
$('#auto-describe').checked = !cloud;
if (!cloud) {
  try { $('#auto-describe').checked = localStorage.getItem('go-beyond-auto-describe') !== '0'; } catch { /* Optional preference. */ }
  $('#auto-describe').onchange = event => { try { localStorage.setItem('go-beyond-auto-describe', event.target.checked ? '1' : '0'); } catch { /* Optional preference. */ } };
}
if (!cloud) $('#reader-toggle').onclick = event => {
  const panel = $('#reader-options');
  panel.hidden = !panel.hidden;
  event.currentTarget.setAttribute('aria-expanded', String(!panel.hidden));
};
$('#reader-engine').value = Object.hasOwn(engineLabels, preferredEngine()) ? preferredEngine() : 'auto';
$('#reader-engine').onchange = event => { try { localStorage.setItem('go-beyond-reader', event.target.value); } catch { /* Private profiles may deny persistence. */ } };
async function updateReaderState() {
  const status = await localStatus();
  if (cloud) {
    void restoreMusic(status?.profileId || status?.user);
    if (status?.user) $('.workspace small').textContent = status.user;
    visionReady = Boolean(status?.ready);
    updateBatchAction();
    $('#vision-state').textContent = !visionReady ? 'Qwen indisponível. Confira o limite e a configuração da IA.' :
      (cloud.preview ? 'IA local de teste. ' : 'Bedrock por consumo. Cancelar pode gerar cobrança. ') +
      'Cada descrição, leitura de texto ou pergunta usa uma chamada. Selecione o que fazer ao importar.';
    return;
  }
  $('#reader-state').textContent = status?.engines.length ? `Automático: ${engineLabels[status.defaultEngine] || 'leitor local'}. Os modelos saem da memória após ${status.idleUnloadSeconds}s sem uso.` : 'Leitor leve disponível. Abra iniciar.cmd para usar os leitores locais.';
  $('#release-reader').disabled = busy || queueActive || !status;
  visionReady = Boolean(status?.visionReady);
  updateBatchAction();
  $('#vision-state').textContent = status?.visionReady ? 'O Qwen sugere produtos, preços e lembretes.' : 'Qwen indisponível. Confira a instalação local.';
}
$('#release-reader').onclick = async () => { try { await releaseLocalReader(); notice('Modelos descarregados. A memória será usada novamente na próxima leitura.'); } catch (error) { handle(error); } };
if (!cloud) void updateReaderState();
function notice(message, error = false) { $('#status').hidden = false; $('#status').textContent = message; $('#status').classList.toggle('error', error); }
function handle(error) { console.error(error); notice(error.message || 'Algo deu errado. Tente novamente.', true); }
function lock(value) {
  busy = value;
  if (cloud) $('#sync').disabled = $('#logout').disabled = $('#auto-ocr').disabled = value;
  for (const selector of ['#visual-search', '#import', '#restore', '#export', '#reader-engine', '#release-reader', '#auto-describe', '#describe-pending', '#open-library-chat']) $(selector).disabled = value;
  if (queueActive) $('#describe-pending').disabled = $('#restore').disabled = $('#release-reader').disabled = true;
  if (selected) for (const button of $('#detail').querySelectorAll('button')) button.disabled = value;
}
const updateChat = bindLibraryChat({
  getItems: () => items,
  openPrint(id) {
    if (busy || !items.some(item => item.id === id)) return false;
    openDetail(id);
    return true;
  },
});
let facts = new Map(), tab = 'all', visual = null;
function matches(key, item) {
  return key === 'all' || (key === 'favorites' ? item.favorite :
    tools.includes(key) ? belongs(key, facts.get(item.id), item) : item.category === key);
}
function navigation() {
  const groups = [['all','Todos os prints'],['favorites','Favoritos'], ...tools.map(t=>[t,toolName(t)]),
    ...categories.filter(c=>c!=='Compras').map(c=>[c,c])];
  $('#navigation').innerHTML = groups.map(([key,label], index) => {
    const header = index===2 ? '<p class="nav-label tools-label">Organizar</p>' :
      index===2+tools.length ? '<p class="nav-label categories-label">Coleções</p>' : '';
    return `${header}<button class="nav-item ${active===key?'active':''}" data-category="${key}" title="${label}" aria-label="${label}" aria-pressed="${active===key}">
      <span class="nav-icon">${icons[key] || toolIcon(key)}</span><span class="nav-name">${label}</span><span class="count">${items.filter(i=>matches(key,i)).length}</span></button>`;
  }).join('');
}
function previewUrl(item) {
  if (cloud) return item.thumbnail;
  const url = URL.createObjectURL(item.previewBlob || item.blob);
  urls.push(url);
  return url;
}
const gallery=createGallery($('#grid'),(item,url)=>{
    return `<article class="card"><button class="card-open" data-open="${item.id}" aria-label="Abrir ${escape(item.title)}"><div class="card-image"><img src="${url}" alt="${escape(item.title)}" loading="lazy" decoding="async"></div><div class="card-body"><span class="tag">${icons[item.category]} ${item.category}</span><h3>${escape(item.title)}</h3><p>${escape((item.notes || item.description || item.text || 'Sem descrição. Abra a imagem para descrevê-la.').slice(0, 110))}</p><small>${new Date(item.createdAt).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}${item.ocrStatus === 'error' ? ' · Leitura pendente' : ''}</small></div></button><button class="favorite ${item.favorite ? 'is-favorite' : ''}" data-favorite="${item.id}" aria-label="${item.favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}" aria-pressed="${item.favorite}">${icon('star')}</button></article>`;
});
function selectView(key) {
  if (!busy) $('#status').hidden = true;
  active = key; tab = 'all'; visual = null;
  search.reset();
  render();
}
$('.brand').addEventListener('click',event=>{
  if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  selectView('all');
  window.scrollTo(0,0);
  beyond();
});
function updateBatchAction() {
  const count = pendingDescriptions.length;
  $('#batch-vision').hidden = queueActive || !visionReady || count === 0;
  $('#pending-count').textContent = count === 1 ? '1 print sem descrição' : `${count} prints sem descrição`;
}
const analysis = new WeakMap();
let navigationKey;
function libraryChanged() {
  queue.sync(items);
  facts = new Map(items.map(i => {
    if (!analysis.has(i)) analysis.set(i,inspect(i));
    return [i.id,analysis.get(i)];
  }));
  navigationKey=null;
  render();
}
function render() {
  if (active!==navigationKey) {navigation();navigationKey=active;}
  const tool = tools.includes(active);
  $('main').classList.toggle('tool-view', tool);
  $('#tool-info').hidden = !tool;
  $('#visual-mode').hidden = !visual;
  $('.sort-label').hidden = Boolean(visual) || tool;
  $('.breadcrumb strong').textContent = toolName(active) || 'Biblioteca';
  $('#grid').className = tool ? 'tool-list' : 'grid';
  urls.forEach(url => URL.revokeObjectURL(url)); urls = [];
  const rank = search.plan(), ranks = new Map();
  const filtered = items.filter(item => {
    if (!matches(active,item) || (visual && !visual.has(item.id))) return false;
    const value = rank(item, facts.get(item.id));
    ranks.set(item,value);
    return value > 0;
  });
  const sort = $('#sort').value;
  filtered.sort((a, b) => (visual ? visual.get(a.id)-visual.get(b.id) : 0) || (ranks.get(b) - ranks.get(a)) || (sort === 'title' ? a.title.localeCompare(b.title, 'pt-BR') : sort === 'old' ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt)));
  search.update(filtered);
  updateChat();
  pendingDescriptions = filtered.filter(needsDescription);
  updateBatchAction();
  $('#collection-title').innerHTML = `${active === 'all' ? 'Todos os prints' : active === 'favorites' ? 'Favoritos' : toolName(active) || active} <span>${filtered.length}</span>`;
  if (tool || !filtered.length) gallery.clear();
  if (tool) {
    $('#grid').innerHTML = panel(active,tab,filtered,facts,previewUrl,items.filter(i=>i.qr===undefined).length);
    return;
  }
  if (!filtered.length) {
    $('#grid').innerHTML = `<div class="empty"><div class="empty-art" aria-hidden="true"><span class="empty-orbit"></span><span class="mini-bubble"></span><div class="empty-icon">${items.length ? icon('search') : icon('image')}</div></div><h3>${items.length ? 'Nenhum print por aqui' : 'Toda coleção começa com um print.'}</h3><p>${items.length ? 'Tente outras palavras ou escolha uma coleção diferente.' : 'Adicione uma imagem ou um PDF para começar.<br>Depois, encontre tudo pela busca.'}</p>${items.length ? '<button class="secondary" id="reset-search">Ver todos os prints</button>' : `<button class="text-button" id="first-import">Adicionar meu primeiro print ${icon('arrow')}</button>`}</div>`;
    $('#first-import')?.addEventListener('click', () => $('#files').click());
    $('#reset-search')?.addEventListener('click', () => { selectView('all'); });
    return;
  }
  gallery.show(filtered,JSON.stringify([active,sort,$('#search').value,search.filter(),Boolean(visual)]));
}
function refresh() { return write(async()=>{items=await db.all();libraryChanged();}); }
function checkFile(blob) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(blob.type)) throw new Error('Use imagens PNG, JPG ou WebP.');
  if (cloud && blob.size > 3 * 1024 * 1024) throw new Error('A Cloud aceita até 3 MB por imagem.');
  if (blob.size > 20 * 1024 * 1024) throw new Error('Cada imagem pode ter no máximo 20 MB.');
}

async function verifyImage(blob, thumbnail=false) {
  checkFile(blob);
  let bitmap;
  try { bitmap = await createImageBitmap(blob); }
  catch { throw new Error('Não foi possível abrir a imagem. Confira se o arquivo está íntegro.'); }
  try {
    const {width,height}=bitmap;
    if (width * height > 40_000_000) throw new Error('Esta imagem é muito grande. Use uma versão com até 40 megapixels.');
    const scale=480/Math.max(width,height);
    if (!thumbnail || cloud || scale>=1) return;
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(width*scale));
    canvas.height=Math.max(1,Math.round(height*scale));
    const context=canvas.getContext('2d');
    context.imageSmoothingQuality='high';
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    return await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.82));
  } finally { bitmap.close(); }
}
// Only serialize commits, never the time spent waiting for the models. In the
// Cloud this also chains the versions returned by our own tab's writes.
let writing = Promise.resolve();
function write(operation) {
  const result = writing.then(operation);
  writing = result.catch(()=>{});
  return result;
}
function change(id, update) {
  return write(async()=>{
    const index = items.findIndex(row=>row.id===id);
    if (index<0) return;
    const next = await db.updateExisting(id, update, items[index]);
    if (next) {
      items[index] = next;
      libraryChanged();
    } else if (!cloud) {
      // A concurrent edit or deletion in another tab may have won the transaction.
      items = await db.all();
      libraryChanged();
    }
    return next;
  });
}

const skip = $('#skip-descriptions');
const stopPages = $('#stop-pages');
let queueActive = false;
const queue = createQueue(active=>{
  if (queueActive===active) return;
  queueActive=active;
  updateBatchAction();
  $('#describe-pending').disabled = $('#restore').disabled = busy || active;
  $('#release-reader').disabled = busy || active;
  if (!active) {
    skip.hidden = stopPages.hidden = true;
    if (!cloud) void updateReaderState();
  }
}, toggleFavorite);

async function toggleFavorite(id) {
  if (busy) return;
  try {await change(id,current=>({...current,favorite:!current.favorite}));}
  catch (error) {handle(error);}
}

async function describe(id, task, isNew) {
  await task.checkpoint();
  const entry = items.find(i=>i.id===id);
  if (!entry || !needsDescription(entry)) return false;
  const blob = await db.original(entry);
  task.signal.throwIfAborted();
  const result = await describeImage(blob, task.stage, {signal:task.signal});
  task.signal.throwIfAborted();
  const updated = await change(id, current=>task.signal.aborted ? current : addDescription(current,result,isNew));
  if (updated && selected?.id===id && !busy) {
    $('#detail-status').textContent='O Qwen terminou a análise. Suas alterações terão prioridade. Reabra o print para ver as sugestões.';
  }
  return Boolean(updated);
}

async function describePending() {
  if (busy || queueActive || !pendingDescriptions.length) return;
  const batch = pendingDescriptions;
  if (cloud && !cloud.preview && batch.length>1 &&
    !window.confirm(`Descrever ${batch.length} prints usa até ${batch.length} chamadas pagas à AWS. Continuar?`)) return;
  let saved=0;
  const group = {};
  const results = await queue.add(batch.map((item,index)=>({
    name:item.filename,group,
    async run(task) {
      skip.hidden=false;
      skip.textContent='Parar lote';
      skip.onclick=()=>queue.cancelGroup(group);
      notice(`${index+1}/${batch.length} · ${item.filename}`);
      try {
        const current=items.find(row=>row.id===item.id);
        if (current) task.link(current);
        task.stage('Descrevendo com Qwen…',0,'vision');
        if (await describe(item.id,{...task,stage:message=>task.stage(message,0,'vision')},false)) saved++;
        else task.done('Já descrito ou removido');
      } finally { skip.hidden=true; }
    },
  })));
  const failed=results.filter(r=>r.warning).length;
  const stopped=results.some(r=>r.stopped);
  const summary = saved === 1 ? '1 descrição salva.' : `${saved} descrições salvas.`;
  const retry = failed ? ` Falhas: ${failed}. Tente novamente em Descrever pendentes.` : '';
  notice(`${stopped ? 'Lote interrompido.' : 'Lote concluído.'} ${summary}${retry}`, failed > 0);
}
$('#describe-pending').onclick = () => void describePending().catch(handle);

async function processPrint(entry, task, batch, capture, progress) {
  const {file,page} = entry;
  const {signal,checkpoint}=task;
  const warnings=[];
  await checkpoint();
  progress('Preparando original…',0);
  checkFile(file);
  const id = await digest(file);
  signal.throwIfAborted();
  const exists = items.find(i=>i.id===id);
  if (exists) {
    if (capture?.source && !exists.source) {
      await change(id,current=>({...current,source:current.source || capture.source}));
    }
    batch.duplicates++;
    task.done('Duplicado ignorado');
    return warnings;
  }
  const previewBlob = await verifyImage(file,true);
  const text = entry.text || '';
  const read = !text && entry.ocr;
  const prefix = page ? 'Pág. '+page+' · ' : '';
  const title = capture?.title || (prefix+titleFrom(text,file.name)).slice(0,160);
  const item = {id,blob:file,previewBlob,filename:file.name,title,text,notes:'',category:categorize(text),
    favorite:false,createdAt:new Date().toISOString(),qr:await qrText(file),
    // If interrupted, the saved original can be read again from Details.
    ocrStatus:read?'error':'done',ocr:text?{engine:'pdf',needsReview:false}:undefined};
  if (capture) item.source=capture.source;
  const saved = await write(async()=>{
    signal.throwIfAborted();
    if (items.some(i=>i.id===id) || !await db.insert(item,entry.record)) return false;
    items.push(item);
    batch.added++;
    libraryChanged();
    return true;
  });
  if (!saved) {
    if (!cloud) await refresh();
    batch.duplicates++;
    task.done('Duplicado ignorado');
    return warnings;
  }
  return analyzePrint(item,entry,task,batch,capture,progress);
}

async function analyzePrint(item,entry,task,batch,capture,progress) {
  const {id,title,blob:file}=item;
  if (!entry.page) task.link(item);
  const {signal,checkpoint}=task;
  const warnings=entry.page && entry.text?.length>=40000 ? ['Texto limitado a 40 mil caracteres.'] : [];
  const prefix=entry.page ? 'Pág. '+entry.page+' · ' : '';
  const read=entry.ocr && item.ocrStatus!=='done';
  const stages=1+Number(read)+Number(entry.vision);
  if (read) {
    progress('Original salvo · Aguardando leitura',1/stages);
    await checkpoint();
    if (!items.some(i=>i.id===id)) {task.done('Removido da biblioteca');return warnings;}
    try {
      const result=await recognizeDetailed(file,(message,engine)=>progress(message,1/stages,'ocr',engineLabels[engine]),{engine:batch.engine,signal});
      signal.throwIfAborted();
      const suggested = result.suggestedTitle || titleFrom(result.needsReview?'':result.text,file.name);
      await change(id,current=>{
        if (signal.aborted || current.ocrStatus==='done') return current;
        return {...current, ocrStatus:'done',ocr:ocrMetadata(result),
          text:current.text || result.text,
          title:!capture?.title && !entry.record?.savedId && current.title===title ? (prefix+suggested).slice(0,160) : current.title,
          category:current.category===item.category ? categorize(current.text||result.text) : current.category};
      });
    } catch(error) {
      signal.throwIfAborted();
      batch.failedOcr++;
      warnings.push('Leitura pendente · '+error.message);
    }
  }
  async function finishPrint() {
    if (entry.vision && !batch.skip.signal.aborted) {
      const fraction = (stages-1)/stages;
      progress('Aguardando o Qwen…',fraction);
      await checkpoint();
      skip.hidden=false;
      skip.textContent='Pular descrições restantes';
      skip.onclick=()=>batch.skip.abort();
      try {
        const combined=AbortSignal.any([signal,batch.skip.signal]);
        await describe(id,{signal:combined,checkpoint,stage:message=>progress(message,fraction,'vision')},true);
      } catch(error) {
        signal.throwIfAborted();
        if (!batch.skip.signal.aborted) {
          batch.failedVision++;
          warnings.push('Descrição pendente · '+error.message);
        }
      } finally { skip.hidden=true; }
    }
    if (!items.some(i=>i.id===id)) task.done('Removido da biblioteca');
    else if (entry.vision && batch.skip.signal.aborted) task.done('Salvo sem descrição');
    return warnings;
  }
  if (entry.grouped && entry.vision && !batch.skip.signal.aborted) {
    progress('Aguardando o Qwen…',(stages-1)/stages);
    task.defer(async()=> (await finishPrint()).join(' '));
    return [];
  }
  return finishPrint();
}

async function processFile(file,task,batch,capture,record,grouped) {
  const {signal,stage}=task;
  const settings={engine:batch.engine,ocr:batch.ocr,cloud:Boolean(cloud),paid:Boolean(cloud && !cloud.preview)};
  const pdf=file && isPdf(file);
  const ready=visionReady || ((pdf || batch.auto) && (await localStatus())?.visionReady);
  signal.throwIfAborted();
  settings.ready=Boolean(ready);
  settings.vision=Boolean(ready && batch.auto);
  if (record.savedId) {
    const saved=items.find(item=>item.id===record.savedId);
    if (!saved) {task.done('Removido da biblioteca');return;}
    batch.added++;
    return (await analyzePrint(saved,{...settings,record,grouped},task,batch,capture,stage)).join(' ');
  }
  if (!pdf) return (await processPrint({file,...settings,record,grouped},task,batch,capture,stage)).join(' ');
  stage('Abrindo PDF…');
  const {pdfPages}=await import('./pdf.js');
  signal.throwIfAborted();
  const warnings=[];
  let processed=0, count=0, stop=false;
  stopPages.onclick=()=>{stop=true;stopPages.disabled=true;};
  stopPages.disabled=false;
  settings.begin=total=>{count=total;stopPages.hidden=false;};
  settings.checkpoint=task.checkpoint;
  const progress=(message,part=0,phase,engine)=>stage(`Página ${processed+1}/${count} · ${message}`,(processed+part)/count,phase,engine);
  try {
    for await (const entry of pdfPages(file,settings,stage,signal)) {
      if (entry.error) warnings.push(entry.error);
      else {
        try {warnings.push(...await processPrint(entry,task,batch,capture,progress));}
        catch(error) {signal.throwIfAborted();warnings.push(entry.file.name+' · '+error.message);}
      }
      processed++;
      stage(`${processed}/${count} páginas`,processed/count);
      if (stop) {warnings.push('Importação interrompida após esta página.');break;}
    }
    task.done(count ? processed+' página(s) processada(s)' : 'Seleção cancelada');
    return warnings.join(' ');
  } finally {stopPages.hidden=true;stopPages.onclick=null;}
}

const isPdf=file=>file.type==='application/pdf' || /\.pdf$/i.test(file.name);

async function importFiles(files, capture = null) {
  if (!files.length) return;
  if (!queueActive) $('#status').hidden=true;
  const options={engine:$('#reader-engine').value,ocr:!cloud || $('#auto-ocr').checked,auto:$('#auto-describe').checked};
  const records=files.map(file=>({name:file.name,file,capture,options,
    persist:!cloud && !isPdf(file) && /^image\/(png|jpeg|webp)$/.test(file.type) && file.size<=20*1024*1024}));
  if (cloud) return runImport(records);
  return db.recovery.start(records,runImport,()=>notice('Sem espaço para recuperar a fila. Mantenha esta aba aberta.',true));
}

async function runImport(records) {
  const batch={added:0,duplicates:0,failedOcr:0,failedVision:0,skip:new AbortController(),...records[0].options};
  let group, size=0;
  const results=await queue.add(records.map(record=>{
    const {file,capture,name,key}=record;
    // Bound the wait for the first full description. A PDF has its own page
    // selection and checkpoints, so it always starts a new boundary.
    const grouped=!cloud && batch.auto && batch.engine!=='tesseract' && (!file || !isPdf(file));
    if (!grouped || !size || size===6) {group={};size=0;}
    size=grouped ? size+1 : 0;
    return {
      name,group,cleanup:key ? ()=>db.recovery.clear(key) : null,
      run:task=>processFile(file,task,batch,capture,record,grouped),
    };
  }));
  const {added,duplicates,failedOcr,failedVision}=batch;
  const errors=results.flatMap((r,i)=>r.warning?[records[i].name+' · '+r.warning]:[]);
  if (results.some(r=>r.stopped)) errors.push('Processamento cancelado. Os prints já salvos foram mantidos.');
  if (batch.skip.signal.aborted) errors.push('Descrição interrompida. As imagens e os textos já salvos foram mantidos.');
  if (!added && !duplicates && !errors.length) notice('Importação cancelada.');
  else notice(`${added} print(s) adicionado(s).${duplicates ? ` ${duplicates} repetido(s) ignorado(s).` : ''}${failedOcr ? ` ${failedOcr} salvo(s) sem leitura.` : ''}${failedVision ? ` ${failedVision} sem descrição visual.` : ''}${errors.length ? ' '+errors.slice(0,3).join(' ') : ''}`, errors.length>0);
  if (!cloud && added && navigator.storage?.persist) void navigator.storage.persist().catch(()=>{});
  return {added, duplicates, errors};
}
$('#navigation').addEventListener('click', event => { const button = event.target.closest('[data-category]'); if (button) { selectView(button.dataset.category); window.scrollTo(0,0); } });
$('#tool-info').onclick = async event => {
  if (event.target.id==='index-qr' && !busy) {
    const pending = items.filter(item => item.qr === undefined);
    if (cloud && !confirm('Baixar '+pending.length+' originais desta conta e salvar os resultados dos QR Codes na Cloud?')) return;
    lock(true);
    try {
      let scanned=0, found=0;
      for (const item of pending) {
        notice('Procurando QR Codes… '+(++scanned)+'/'+pending.length);
        const qr=await qrText(await db.original(item));
        if (qr) found++;
        await change(item.id,current=>({...current,qr}));
      }
      notice('Busca concluída. QR Codes encontrados em '+found+' print(s).');
    } catch(error) { handle(error); }
    finally { await refresh().catch(handle); lock(false); }
    return;
  }
  const button = event.target.closest('[data-filter]');
  if (button) { tab = button.dataset.filter; render(); }
};
$('#visual-reset').onclick = () => { visual = null; render(); };
$('#visual-search').onclick = () => $('#visual-file').click();
$('#visual-file').onchange = async event => {
  const file = event.target.files[0];
  if (!file || busy) return;
  lock(true);
  try {
    await verifyImage(file);
    notice('Comparando as imagens neste navegador…');
    visual = await similarities(file, items, n=>notice('Comparando imagens… '+n+'/'+items.length));
    active = 'all'; search.reset();
    render();
    notice(visual.size ? 'Resultados em ordem de semelhança visual.' : 'Adicione imagens à sua biblioteca para comparar.');
    $('.collection').scrollIntoView();
  } catch(error) { handle(error); }
  finally { lock(false); event.target.value=''; }
};
$('#sort').addEventListener('change', render);
$('#import').onclick = () => $('#files').click();
$('#files').onchange = event => {
  const files = [...event.target.files];
  event.target.value = '';
  void importFiles(files).catch(handle);
};
// The Chrome extension places the capture in this input only after review.
const clip = document.createElement('input');
clip.type = 'file'; clip.hidden = true; clip.id = 'gb-capture';
clip.onchange = async () => {
  const source = webLink(clip.dataset.source);
  const title = (clip.dataset.title || '').trim().slice(0,160);
  if (busy || document.querySelector('dialog:modal') || !clip.files[0] || (clip.dataset.source && !source)) {
    clip.dataset.state = 'busy'; return;
  }
  clip.dataset.state = 'saving';
  selectView('all');
  try {
    const result = await importFiles([clip.files[0]],{source,title});
    clip.dataset.state = result?.added ? 'ok' : result?.duplicates ? 'duplicate' : 'error';
  } catch(error) { handle(error); clip.dataset.state = 'error'; }
  finally { clip.value=''; $('#status').scrollIntoView({block:'center'}); }
};
document.body.append(clip);
document.addEventListener('paste', event => {
  if (event.target.closest('input, textarea, [contenteditable]') || document.querySelector('dialog:modal')) return;
  const files = [...event.clipboardData.files];
  if (files.length) { event.preventDefault(); void importFiles(files).catch(handle); }
});
document.addEventListener('keydown', event => { if (event.key === '/' && !event.target.closest('input,textarea,select') && !document.querySelector('dialog:modal')) { event.preventDefault(); $('#search').focus(); } });
for (const name of ['dragenter', 'dragover']) $('#dropzone').addEventListener(name, event => { event.preventDefault(); $('#dropzone').classList.add('dragging'); });
for (const name of ['dragleave', 'drop']) $('#dropzone').addEventListener(name, event => { event.preventDefault(); $('#dropzone').classList.remove('dragging'); });
$('#dropzone').addEventListener('drop', event => void importFiles([...event.dataTransfer.files]).catch(handle));
$('#grid').addEventListener('click', async event => {
  try {
    const button = event.target.closest('[data-op]');
    if (button && !busy) {
      const { op, id, day } = button.dataset;
      const item = items.find(i=>i.id===id);
      if (op==='ics') return exportDay(item,day);
      lock(true);
      try {
        await change(id,current=>({...current,[op]:!inspect(current)[op]}));
      } finally {lock(false);}
      return;
    }
    const favorite = event.target.closest('[data-favorite]');
    if (favorite) await toggleFavorite(favorite.dataset.favorite);
    const open = event.target.closest('[data-open]'); if (open && !busy) openDetail(open.dataset.open);
  } catch (error) { handle(error); }
});
let detailUrl;
async function openDetail(id) {
  const entry = items.find(item => item.id === id);
  if (!entry || busy) return;
  let item = entry;
  if (cloud) {
    lock(true);
    try { item = { ...entry, blob: await db.original(entry) }; }
    catch (error) { handle(error); return; }
    finally { lock(false); }
  }
  selected = item;
  detailUrl = URL.createObjectURL(item.blob);
  $('#detail').innerHTML = `<button class="close" aria-label="Fechar">${icon('close')}</button><div class="detail-layout"><div class="detail-image"><img src="${detailUrl}" alt="${escape(item.title)}"><a href="${detailUrl}" download="${escape(item.filename)}" class="secondary">${icon('download')} ${/ - página \d+\.png$/i.test(item.filename) ? 'Baixar PNG' : 'Baixar original'}</a></div><div class="detail-content">${chatPanel()}<form id="edit"><p class="eyebrow">SUA BIBLIOTECA, EM DETALHES</p><h2>Um print. Suas ideias.</h2><label>Título<input name="title" maxlength="160" required value="${escape(item.title)}"></label><label>Coleção<select name="category">${categories.map(c => `<option ${c === item.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label><label>Suas anotações<textarea name="notes" rows="3" placeholder="O que você quer lembrar sobre este print?">${escape(item.notes)}</textarea></label>${visualFields(item, escape)}<label>Texto reconhecido<textarea name="text" rows="6" placeholder="Nenhum texto encontrado. Você pode escrever aqui.">${escape(item.text)}</textarea></label><p class="field-help">A leitura e a coleção sugerida podem errar. Você pode corrigir tudo aqui.</p><label>Leitor para esta imagem<select id="detail-engine"><option value="auto">Automático</option><option value="paddleocr">PaddleOCR</option><option value="paddleocr-vl">PaddleOCR-VL</option><option value="tesseract">Leitor leve (navegador)</option></select></label><p class="reader-feedback">Última leitura: ${escape(item.ocr?.engine === 'pdf' ? 'Texto do PDF' : engineLabels[item.ocr?.engine] || 'Leitor leve')}</p><div class="ocr-controls"><label>Tipo de imagem<select id="ocr-mode"><option value="auto">Automático</option><option value="document">Documento / certificado</option><option value="print">Print / texto espalhado</option></select></label><label>Girar para leitura<select id="ocr-rotation"><option value="auto">Automático</option><option value="0">Manter orientação</option><option value="90">90° à direita</option><option value="180">180°</option><option value="270">90° à esquerda</option></select></label></div><p class="field-help">Fotos, letras pequenas, assinaturas e fórmulas podem precisar de revisão. A imagem original é preservada.</p>${item.ocr?.needsReview ? '<p class="ocr-review">Alguns trechos desta leitura precisam de revisão. Confira com a imagem.</p>' : ''}<p id="detail-status" role="status"></p><button type="button" id="retry" class="text-button">${icon('refresh')} Ler imagem novamente</button><button type="button" id="compare-readers" class="text-button">Comparar PaddleOCR e PaddleOCR-VL</button><div class="actions"><button type="button" class="danger-subtle" id="delete">Excluir</button><button type="submit" class="primary">Salvar alterações</button></div></form></div></div>`;
  if (cloud) {
    $('#detail-engine').closest('label').style.display = 'none';
    $('#edit [name=notes]').maxLength = 12000;
    $('#edit [name=text]').maxLength = 40000;
    $('#edit [name=description]').placeholder = 'Descreva a imagem ou use o Qwen.';
    $('#edit [name=text]').placeholder = 'Escreva aqui ou clique em Extrair texto.';
    $('#retry').lastChild.textContent = ' Extrair texto · 1 chamada';
  }
  if (cloud) $('#detail .visual-section>p').textContent = 'Uma descrição usa uma chamada de IA. Revise e salve antes de fechar.';
  const organization = bindOrganizer($('#edit'),item);
  $('#detail').showModal();
  bindChat($('#detail'), item, lock);
  bindVisualFields({ item, lock, form: $('#edit'), onResult: result => { organization.suggest(result); selected = { ...selected, vision: visionMetadata(result) }; } });
  $('#detail .close').onclick = () => $('#detail').close();
  $('#edit').onsubmit = async event => {
    event.preventDefault();
    const fields = new FormData(event.target);
    if (!fields.get('title').trim()) return;
    try {
      // Only apply edits relative to the form snapshot. A background read may have
      // filled in the title, category, text or suggestions while the form was open.
      const draft={...selected,...organization.read(),title:fields.get('title').trim(),
        notes:fields.get('notes'),text:fields.get('text'),description:fields.get('description').trim(),
        tags:parseTags(fields.get('tags')),category:fields.get('category')};
      const changes={};
      for (const [key,value] of Object.entries(draft)) {
        if (key==='blob' || key==='previewBlob') continue;
        const before = item[key] ?? (key==='tags'?[]:key==='description'?'':undefined);
        if (JSON.stringify(value)!==JSON.stringify(before)) changes[key]=value;
      }
      const saved=await change(id,current=>({...current,...changes}));
      if (!saved) throw Error('Este print foi excluído. Feche os detalhes e atualize a biblioteca.');
      $('#detail').close();
      notice('Alterações salvas.');
    }
    catch (error) { $('#detail-status').textContent = error.message; }
  };
  $('#retry').onclick = async () => {
    lock(true);
    try {
      const result = await recognizeDetailed(item.blob, message => { $('#detail-status').textContent = message; }, { mode: $('#ocr-mode').value, rotation: $('#ocr-rotation').value, engine: $('#detail-engine').value });
      if (!result.text && $('#edit [name=text]').value.trim()) {
        $('#detail-status').textContent = 'Não encontrei texto legível. Mantive o texto anterior; tente outra orientação ou uma imagem mais nítida.';
        return;
      }
      selected = { ...selected, ocrStatus: 'done', ocr: ocrMetadata(result) };
      $('#edit [name=text]').value = result.text;
      const titleField = $('#edit [name=title]');
      if (result.suggestedTitle && titleField.value === titleFrom(item.text, item.filename)) titleField.value = result.suggestedTitle;
      if ($('#edit [name=category]').value === 'Outros') $('#edit [name=category]').value = categorize(result.text);
      $('#detail-status').textContent = `Leitura concluída com ${engineLabels[result.engine] || 'leitor local'}.${result.rotation ? ` Orientação ajustada em ${result.rotation}°.` : ''}${result.needsReview ? ' Revise o texto com a imagem.' : ''} Salve para manter as alterações.`;
    } catch (error) { $('#detail-status').textContent = error.message || 'Não foi possível ler. Tente novamente.'; }
    finally { lock(false); }
  };
  $('#delete').onclick = () => { $('#confirm-delete').returnValue = 'cancel'; $('#confirm-delete').showModal(); };
  $('#detail-engine').value = $('#reader-engine').value;
  $('#compare-readers').onclick = () => void compareReaders(item);
}
async function compareReaders(item) {
  if (busy) return;
  const dialog = $('#compare');
  const controller = new AbortController();
  dialog.innerHTML = '<h2>Qual leitor capturou melhor o seu print?</h2><p>Os leitores rodam um de cada vez, neste computador. Compare nomes, números e fórmulas antes de escolher.</p><p id="compare-status" role="status"></p><div class="compare-grid"><section class="compare-result" id="result-paddleocr"><h3>PaddleOCR</h3><p>Aguardando…</p></section><section class="compare-result" id="result-paddleocr-vl"><h3>PaddleOCR-VL</h3><p>Aguardando…</p></section></div><div class="actions"><button id="close-compare" class="secondary">Cancelar comparação</button></div>';
  dialog.showModal(); lock(true);
  const stop = () => { controller.abort(); dialog.close(); };
  $('#close-compare').onclick = stop;
  dialog.oncancel = () => controller.abort();
  try {
    for (const engine of ['paddleocr', 'paddleocr-vl']) {
      if (controller.signal.aborted) break;
      const panel = $(`#result-${engine}`);
      try {
        const result = await recognizeDetailed(item.blob, message => { $('#compare-status').textContent = message; }, { engine, rotation: $('#ocr-rotation').value, signal: controller.signal });
        panel.innerHTML = `<h3>${engineLabels[engine]}</h3><small>${result.elapsedSeconds ?? result.seconds ?? '—'}s · ${result.confidence === null ? 'Revise nomes, números e fórmulas.' : 'Confira a transcrição com a imagem.'}</small><textarea readonly aria-label="Resultado ${engineLabels[engine]}"></textarea><button class="primary" disabled>Usar este resultado</button>`;
        panel.querySelector('textarea').value = result.text;
        panel.querySelector('button').onclick = () => {
          selected = { ...selected, ocrStatus: 'done', ocr: ocrMetadata(result) };
          $('#edit [name=text]').value = result.text;
          $('#detail-status').textContent = `${engineLabels[engine]} escolhido. Salve para manter as alterações.`;
          $('#detail-engine').value = engine;
          dialog.close();
        };
      } catch (error) {
        if (!controller.signal.aborted) panel.querySelector('p')?.replaceChildren(document.createTextNode(error.message));
      }
    }
  } finally {
    lock(false);
    if (dialog.open) {
      $('#compare-status').textContent = 'Comparação concluída. Sua transcrição atual só muda se você escolher um resultado.';
      $('#close-compare').textContent = 'Fechar';
      dialog.querySelectorAll('.primary').forEach(button => { button.disabled = false; });
    }
  }
}
$('#detail').addEventListener('cancel', event => { if (busy) event.preventDefault(); });
$('#detail').addEventListener('close', () => { if (detailUrl) URL.revokeObjectURL(detailUrl); selected = undefined; $('#detail').replaceChildren(); });
$('#confirm-delete').addEventListener('close', async () => {
  if ($('#confirm-delete').returnValue !== 'delete' || !selected) return;
  const id = selected.id;
  try {
    await write(async()=>{
      const entry = items.find(i=>i.id===id);
      if (entry) await db.remove(id,entry.version);
      items=items.filter(i=>i.id!==id);
      libraryChanged();
    });
    $('#detail').close();
    notice('Print excluído.');
  } catch (error) { handle(error); }
});
function toDataUrl(blob) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('Não foi possível preparar o backup.')); reader.readAsDataURL(blob); }); }
function download(blob, filename) { const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000); }
$('#export').onclick = async () => {
  if (busy) return; lock(true);
  try {
    notice('Preparando backup com as imagens e anotações…');
    const records = [];
    for (const entry of await db.all()) {
      const { blob, previewBlob, thumbnail, version, mime, ...item } = entry;
      records.push({ ...item, image: await toDataUrl(await db.original(entry)) });
    }
    download(new Blob([JSON.stringify({ app: 'recorte', version: 1, items: records })], { type: 'application/json' }), `${brand.backupPrefix}-backup-${new Date().toISOString().slice(0, 10)}.json`);
    notice('Backup preparado. Guarde o arquivo em um lugar seguro: ele contém seus prints.');
  } catch (error) { handle(error); } finally { lock(false); }
};
$('#restore').onclick = () => $('#backup-file').click();
$('#backup-file').onchange = async event => {
  const file = event.target.files[0]; if (!file || busy) return; lock(true);
  try {
    if (file.size > 250 * 1024 * 1024) throw new Error('O limite de restauração é 250 MB por backup.');
    notice('Conferindo o backup…');
    const records = validateBackup(JSON.parse(await file.text()));
    const restored = [], known = new Set(items.map(item => item.id));
    for (const record of records) {
      const blob = await (await fetch(record.image)).blob(); const previewBlob=await verifyImage(blob,true);
      const id = await digest(blob);
      if (known.has(id)) continue;
      known.add(id);
      restored.push({ id, blob, previewBlob, ...extras(record), qr:record.qr ?? await qrText(blob), description: record.description || '', tags: record.tags || [], title: record.title, notes: record.notes, text: record.text, category: record.category, filename: record.filename, favorite: record.favorite, createdAt: record.createdAt, ocrStatus: record.ocrStatus === 'error' ? 'error' : 'done' });
    }
    await db.saveMany(restored); await refresh(); notice(`${restored.length} print(s) restaurado(s). Os prints existentes foram mantidos.`);
  } catch (error) {
    if (cloud) await refresh().catch(handle);
    handle(error);
  } finally { lock(false); event.target.value = ''; }
};
async function offerRecovery() {
  const ids=await db.recovery.pending();
  const panel=$('#recover-imports');
  panel.hidden=!ids.length;
  if (!ids.length) return;
  async function choose(resume) {
    if (busy || panel.hidden) return;
    if (!resume && !window.confirm('Descartar os arquivos pendentes? Os prints já salvos serão mantidos.')) return;
    panel.hidden=true;
    try {
      if (resume) await refresh();
      await db.recovery.recover(ids,resume ? runImport : null);
      await offerRecovery();
    } catch (error) { panel.hidden=false;handle(error); }
  }
  $('#recover-resume').onclick=()=>void choose(true);
  $('#recover-discard').onclick=()=>void choose(false);
}
(cloud ? syncLibrary(false) : refresh()).then(() => {
  clip.dataset.ready = 'true';
  if (!cloud) return offerRecovery();
}).catch(handle);
