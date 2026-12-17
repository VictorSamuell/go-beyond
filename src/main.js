import './beyond.css';
import { cloud } from './edition.js';
import './ocr-controls.css';
import './readers.css';
import './vision.css';
import * as db from './db.js';
import { categories, categorize, score, titleFrom, digest, validateBackup, parseTags, needsDescription, addDescription } from './library.js';
import { recognizeDetailed, describeImage, localStatus, releaseLocalReader, preferredEngine, engineLabels } from './ocr.js';
import { brand } from './brand.js';
import { icon, logo } from './icons.js';
import { bindLibraryChat } from './library-chat.js';
import { chatPanel, bindChat } from './chat.js';
import { visualFields, bindVisualFields } from './vision-ui.js';

const icons = { all: icon('library'), favorites: icon('star'), Tecnologia: icon('tech'), Estudos: icon('book'), Receitas: icon('recipe'), Compras: icon('bag'), Ideias: icon('bulb'), Outros: icon('folder') };
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
let visionReady = false, pendingDescriptions = [];
let items = [], active = 'all', query = '', busy = false, selected, urls = [];
const app = document.querySelector('#app');
document.title = `${brand.name} ${cloud ? 'Cloud' : 'Local'} — sua biblioteca de prints`;
app.innerHTML = `
  <aside class="sidebar">
    <a class="brand" href="/" aria-label="${brand.name}, início">${logo}<span>${brand.wordmark}<span class="brand-dot">.</span></span></a>
    <div class="workspace"><span class="avatar">${icon('folder')}</span><div>Meu espaço<small>Biblioteca pessoal</small></div><span class="workspace-chevron">⌄</span></div>
    <p class="nav-label">Biblioteca</p><nav id="navigation" aria-label="Categorias"></nav>
    <div class="sidebar-bottom"><div class="privacy-note">${icon('lock')}<div><strong>Seu espaço, de verdade.</strong><p>Salvo neste navegador.<br>Gratuito e sem conta.</p></div></div><div class="backup-actions"><button id="export" class="quiet">${icon('download')} Exportar backup</button><button id="restore" class="quiet">${icon('upload')} Restaurar backup</button></div><small>Guarde um backup antes de limpar os dados do navegador.</small></div>
  </aside>
  <main>
    <header class="topbar"><div class="breadcrumb">Meu espaço <span>/</span> <strong>Biblioteca</strong></div><div class="library-tools"><span class="local-badge"><i></i> ${cloud ? 'Cloud' : 'Local e gratuito'}</span><button id="open-library-chat" class="primary">${icon('chat')} Conversar com a biblioteca</button></div></header>
    ${cloud ? `<div class="cloud-panel"><strong>Go Beyond Cloud</strong><span id="cloud-quota">Conectando…</span><button id="sync" class="text-button">${icon('refresh')} Sincronizar</button><button id="logout" class="secondary">Sair</button></div>` : ''}
    <section class="heading"><div class="hero-art" aria-hidden="true"><div class="ribbon ribbon-one"></div><div class="ribbon ribbon-two"></div><div class="bubble bubble-large"></div><div class="bubble bubble-small"></div><div class="bubble bubble-tiny"></div><span class="orbital-line"></span></div><div class="hero-copy"><p class="eyebrow"><span></span> UM LUGAR PARA IR ALÉM</p><h1>Boas ideias<br>merecem <span>ir além.</span></h1><p>Salve o que te inspira.<br>Encontre quando precisar.</p><span class="hero-caption">Seus prints. Novas possibilidades.</span></div></section>
    <section class="dropzone" id="dropzone" aria-label="Importar prints"><div class="upload-icon">${icon('upload')}</div><div><strong>Do seu print para a sua biblioteca.</strong><p>Arraste imagens ou cole com <kbd>Ctrl</kbd> + <kbd>V</kbd></p><small>PNG, JPG ou WebP · até ${cloud ? 3 : 20} MB por imagem</small></div><button class="primary" id="import">${icon('plus')} Adicionar prints</button></section>
    <section class="reader-bar" aria-label="Leitor de imagens"><label>Leitor<select id="reader-engine"><option value="auto">Automático</option><option value="paddleocr">PaddleOCR</option><option value="paddleocr-vl">PaddleOCR-VL</option><option value="tesseract">Leitor leve (navegador)</option></select></label><span id="reader-state">Verificando os leitores locais…</span><button id="release-reader" class="text-button">Liberar memória da IA</button></section>
    <section class="vision-bar" aria-label="Análise visual automática"><label><input id="auto-describe" type="checkbox" checked>Descrever novas imagens</label><span id="vision-state">Verificando a descrição visual local…</span></section>
    <div id="status" class="status" role="status" aria-live="polite" hidden></div>
    <button type="button" id="skip-descriptions" class="secondary" hidden>Pular descrições restantes</button>
    <section class="collection"><div class="collection-heading"><h2 id="collection-title">Todos os prints <span>0</span></h2><label class="sort-label">Ordenar <select id="sort" aria-label="Ordenar prints"><option value="new">Mais recentes</option><option value="old">Mais antigos</option><option value="title">Título A–Z</option></select></label></div>
    <label class="search">${icon('search')}<input id="search" type="search" placeholder="O que você quer encontrar?" aria-label="Buscar prints" autocomplete="off"><kbd>/</kbd></label><p class="search-tip">Busque texto, descrições e etiquetas. Ex.: “mangueira transparente” ou “receita de bolo”.</p>
    <div id="batch-vision" hidden>
      <div><strong id="pending-count"></strong><small>Somente nos resultados atuais. Seus títulos e etiquetas serão mantidos.</small></div>
      <button type="button" id="describe-pending" class="secondary" aria-describedby="pending-count">${icon('image')} Descrever pendentes</button>
    </div>
    <div id="grid" class="grid"></div></section>
    <footer><span>${logo} Salvar é só o começo.</span><span>${brand.name} · Biblioteca pessoal</span></footer>
  </main>
  <input id="files" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden>
  <input id="backup-file" type="file" accept="application/json,.json" hidden>
  <dialog id="library-chat" aria-label="Conversar com a biblioteca"></dialog>
  <dialog id="detail" aria-label="Editar print"></dialog>
  <dialog id="confirm-delete"><form method="dialog"><h2>Excluir este print?</h2><p>O print e suas anotações serão removidos da biblioteca.</p><div class="actions"><button value="cancel" class="secondary">Cancelar</button><button value="delete" class="danger">Excluir print</button></div></form></dialog>
  <dialog id="compare" class="compare-dialog" aria-label="Comparar leitores"></dialog>
`;
const $ = selector => document.querySelector(selector);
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
  if (busy || document.querySelector('dialog[open]')) return;
  try {
    lock(true);
    await refresh();
    await updateReaderState();
    if (manual) notice('Biblioteca sincronizada.');
  } catch (error) { handle(error); }
  finally { lock(false); }
}
function ocrMetadata({ text, suggestedTitle, ...metadata }) { return metadata; }
function visionMetadata({ description, tags, suggestedTitle, ...metadata }) { return metadata; }
$('#auto-describe').checked = !cloud;
if (!cloud) {
  try { $('#auto-describe').checked = localStorage.getItem('go-beyond-auto-describe') !== '0'; } catch { /* Optional preference. */ }
  $('#auto-describe').onchange = event => { try { localStorage.setItem('go-beyond-auto-describe', event.target.checked ? '1' : '0'); } catch { /* Optional preference. */ } };
}
$('#reader-engine').value = Object.hasOwn(engineLabels, preferredEngine()) ? preferredEngine() : 'auto';
$('#reader-engine').onchange = event => { try { localStorage.setItem('go-beyond-reader', event.target.value); } catch { /* Private profiles may deny persistence. */ } };
async function updateReaderState() {
  const status = await localStatus();
  if (cloud) {
    if (status?.user) $('.workspace small').textContent = status.user;
    visionReady = Boolean(status?.ready);
    updateBatchAction();
    $('#vision-state').textContent = !visionReady ? 'Qwen indisponível. Confira o limite e a configuração da IA.' :
      (cloud.preview ? 'IA local de teste. ' : 'Bedrock por consumo. Cancelar pode gerar cobrança. ') +
      'Cada descrição, leitura de texto ou pergunta usa uma chamada. Selecione o que fazer ao importar.';
    return;
  }
  $('#reader-state').textContent = status?.engines.length ? `Automático: ${engineLabels[status.defaultEngine] || 'leitor local'}. Os modelos saem da memória após ${status.idleUnloadSeconds}s sem uso.` : 'Leitor leve disponível. Abra iniciar.cmd para usar os leitores locais.';
  $('#release-reader').disabled = busy || !status;
  visionReady = Boolean(status?.visionReady);
  updateBatchAction();
  $('#vision-state').textContent = status?.visionReady ? 'Descrição e etiquetas em português, neste PC. Você pode revisar tudo.' : 'Descrição visual indisponível. Execute instalar-descricao.cmd e reinicie o app.';
}
$('#release-reader').onclick = async () => { try { await releaseLocalReader(); notice('Modelos descarregados. A memória será usada novamente na próxima leitura.'); } catch (error) { handle(error); } };
if (!cloud) void updateReaderState();
function notice(message, error = false) { $('#status').hidden = false; $('#status').textContent = message; $('#status').classList.toggle('error', error); }
function handle(error) { console.error(error); notice(error.message || 'Algo deu errado. Tente novamente.', true); }
function lock(value) {
  busy = value;
  if (cloud) $('#sync').disabled = $('#logout').disabled = $('#auto-ocr').disabled = value;
  for (const selector of ['#import', '#restore', '#export', '#reader-engine', '#release-reader', '#auto-describe', '#describe-pending', '#open-library-chat']) $(selector).disabled = value;
  if (selected) for (const button of $('#detail').querySelectorAll('button')) button.disabled = value;
}
bindLibraryChat({
  getItems: () => items,
  openPrint(id) {
    if (busy || !items.some(item => item.id === id)) return false;
    openDetail(id);
    return true;
  },
  lock,
});
function navigation() {
  $('#navigation').innerHTML = [['all', 'Todos os prints'], ['favorites', 'Favoritos'], ...categories.map(c => [c, c])].map(([key, label], index) => `${index === 2 ? '<p class="nav-label categories-label">Coleções</p>' : ''}<button class="nav-item ${active === key ? 'active' : ''}" data-category="${key}" aria-pressed="${active === key}"><span class="nav-icon">${icons[key]}</span>${label}<span class="count">${items.filter(item => key === 'all' || (key === 'favorites' ? item.favorite : item.category === key)).length}</span></button>`).join('');
}
function updateBatchAction() {
  const count = pendingDescriptions.length;
  $('#batch-vision').hidden = !visionReady || count === 0;
  $('#pending-count').textContent = count === 1 ? '1 print sem descrição' : `${count} prints sem descrição`;
}
function render() {
  navigation();
  urls.forEach(url => URL.revokeObjectURL(url)); urls = [];
  const filtered = items.filter(item => (active === 'all' || (active === 'favorites' ? item.favorite : item.category === active)) && score(item, query) > 0);
  const sort = $('#sort').value;
  filtered.sort((a, b) => (query ? score(b, query) - score(a, query) : 0) || (sort === 'title' ? a.title.localeCompare(b.title, 'pt-BR') : sort === 'old' ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt)));
  pendingDescriptions = filtered.filter(needsDescription);
  updateBatchAction();
  $('#collection-title').innerHTML = `${active === 'all' ? 'Todos os prints' : active === 'favorites' ? 'Favoritos' : active} <span>${filtered.length}</span>`;
  if (!filtered.length) {
    $('#grid').innerHTML = `<div class="empty"><div class="empty-art" aria-hidden="true"><span class="empty-orbit"></span><span class="mini-bubble"></span><div class="empty-icon">${items.length ? icon('search') : icon('image')}</div></div><h3>${items.length ? 'Nenhum print por aqui' : 'Toda coleção começa com um print.'}</h3><p>${items.length ? 'Tente outras palavras ou escolha uma coleção diferente.' : 'Uma referência, uma receita, uma ideia para depois.<br>Adicione um print e deixe o texto fácil de encontrar.'}</p>${items.length ? '<button class="secondary" id="reset-search">Ver todos os prints</button>' : `<button class="text-button" id="first-import">Adicionar meu primeiro print ${icon('arrow')}</button>`}</div>`;
    $('#first-import')?.addEventListener('click', () => $('#files').click());
    $('#reset-search')?.addEventListener('click', () => { active = 'all'; query = ''; $('#search').value = ''; render(); });
    return;
  }
  $('#grid').innerHTML = filtered.map(item => {
    const url = cloud ? item.thumbnail : URL.createObjectURL(item.blob);
    if (!cloud) urls.push(url);
    return `<article class="card"><button class="card-open" data-open="${item.id}" aria-label="Abrir ${escape(item.title)}"><div class="card-image"><img src="${url}" alt="${escape(item.title)}" loading="lazy"></div><div class="card-body"><span class="tag">${icons[item.category]} ${item.category}</span><h3>${escape(item.title)}</h3><p>${escape((item.notes || item.description || item.text || 'Sem descrição. Abra a imagem para descrevê-la.').slice(0, 110))}</p><small>${new Date(item.createdAt).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}${item.ocrStatus === 'error' ? ' · Leitura pendente' : ''}</small></div></button><button class="favorite ${item.favorite ? 'is-favorite' : ''}" data-favorite="${item.id}" aria-label="${item.favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}" aria-pressed="${item.favorite}">${icon('star')}</button></article>`;
  }).join('');
}
async function refresh() { items = await db.all(); render(); }
async function verifyImage(blob) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(blob.type)) throw new Error('Use imagens PNG, JPG ou WebP.');
  if (cloud && blob.size > 3 * 1024 * 1024) throw new Error('A Cloud aceita até 3 MB por imagem.');
  if (blob.size > 20 * 1024 * 1024) throw new Error('Cada imagem pode ter no máximo 20 MB.');
  const bitmap = await createImageBitmap(blob);
  const pixels = bitmap.width * bitmap.height; bitmap.close();
  if (pixels > 40_000_000) throw new Error('Esta imagem é muito grande. Use uma versão com até 40 megapixels.');
}
async function describeQueue(queue, { isNew = false } = {}) {
  const controller = new AbortController();
  const { signal } = controller;
  const skip = $('#skip-descriptions');
  skip.hidden = !queue.length;
  skip.disabled = false;
  skip.textContent = isNew ? (queue.length > 1 ? 'Pular descrições restantes' : 'Pular descrição') : 'Parar lote';
  skip.onclick = () => {
    skip.disabled = true;
    controller.abort();
    notice('Interrompendo a análise…');
  };
  let saved = 0, failed = 0;
  try {
    for (const [index, item] of queue.entries()) {
      if (signal.aborted) break;
      try {
        const progress = message => notice(`${index + 1}/${queue.length} · ${item.filename} · ${message} A imagem já está salva.`);
        const result = await describeImage(await db.original(item), progress, { signal });
        if (signal.aborted) break;
        const updated = await db.updateExisting(item.id, current => addDescription(current, result, isNew), item);
        if (updated) {
          saved++;
          const position = items.findIndex(entry => entry.id === item.id);
          if (position !== -1) items[position] = updated;
        }
      } catch {
        if (signal.aborted) break;
        failed++;
      }
    }
    if (queue.length) await refresh();
    return { saved, failed, stopped: signal.aborted };
  } finally {
    skip.hidden = true;
    skip.onclick = null;
  }
}
async function describePending() {
  if (busy || !pendingDescriptions.length) return;
  lock(true);
  try {
    const queue = pendingDescriptions;
    const status = await localStatus();
    if (cloud && !cloud.preview && queue.length > 1 &&
        !window.confirm(`Descrever ${queue.length} prints usa até ${queue.length} chamadas pagas à AWS. Continuar?`)) return;
    if (!status?.visionReady) {
      notice('Descrição visual indisponível. Confira o serviço e tente novamente.', true);
      return;
    }
    const { saved, failed, stopped } = await describeQueue(queue);
    const summary = saved === 1 ? '1 descrição salva.' : `${saved} descrições salvas.`;
    const retry = failed ? ` Falhas: ${failed}. Tente novamente em Descrever pendentes.` : '';
    notice(`${stopped ? 'Lote interrompido.' : 'Lote concluído.'} ${summary}${retry}`, failed > 0);
  } finally { lock(false); }
}
$('#describe-pending').onclick = () => void describePending().catch(handle);
async function importFiles(files) {
  if (busy || !files.length) return;
  lock(true);
  let added = 0, duplicates = 0, failedOcr = 0; const errors = [], visualQueue = [];
  try {
    const describeNew = $('#auto-describe').checked && (await localStatus())?.visionReady;
    for (const file of files) {
      try {
        notice(`Preparando ${file.name}…`);
        await verifyImage(file);
        const id = await digest(file);
        if (items.some(item => item.id === id)) { duplicates++; continue; }
        let text = '', ocrStatus = 'done', reading;
        if (!cloud || $('#auto-ocr').checked) {
          try { reading = await recognizeDetailed(file, message => notice(`${file.name}: ${message}`)); text = reading.text; }
          catch { ocrStatus = 'error'; failedOcr++; }
        }
        const item = { id, blob: file, filename: file.name, title: reading?.suggestedTitle || titleFrom(reading?.needsReview ? '' : text, file.name), text, notes: '', category: categorize(text), favorite: false, createdAt: new Date().toISOString(), ocrStatus, ocr: reading ? ocrMetadata(reading) : undefined };
        await db.save(item); items.push(item); added++; render();
        if (describeNew) visualQueue.push(item);
      } catch (error) { errors.push(`${file.name}: ${error.message}`); }
    }
    // Finish OCR first, then describe the batch: only one GPU model is loaded.
    const { failed: failedVision, stopped } = await describeQueue(visualQueue, { isNew: true });
    if (stopped) errors.push('Descrição interrompida. As imagens e os textos já salvos foram mantidos.');
    notice(`${added} print(s) adicionado(s).${duplicates ? ` ${duplicates} repetido(s) ignorado(s).` : ''}${failedOcr ? ` ${failedOcr} salvo(s) sem leitura: abra o print para tentar novamente ou anotar.` : ''}${failedVision ? ` ${failedVision} sem descrição visual: abra a imagem e tente Descrever imagem.` : ''}${errors.length ? ` ${errors.join(' ')}` : ''}`, errors.length > 0 || failedOcr > 0 || failedVision > 0);
    if (!cloud && added && navigator.storage?.persist) void navigator.storage.persist().catch(() => {});
  } finally { lock(false); $('#files').value = ''; }
}
$('#navigation').addEventListener('click', event => { const button = event.target.closest('[data-category]'); if (button) { active = button.dataset.category; render(); } });
$('#search').addEventListener('input', event => { query = event.target.value; render(); });
$('#sort').addEventListener('change', render);
$('#import').onclick = () => $('#files').click();
$('#files').onchange = event => void importFiles([...event.target.files]).catch(handle);
document.addEventListener('paste', event => {
  if (event.target.closest('input, textarea, [contenteditable]') || $('#detail').open || $('#library-chat').open) return;
  const files = [...event.clipboardData.files];
  if (files.length) { event.preventDefault(); void importFiles(files).catch(handle); }
});
document.addEventListener('keydown', event => { if (event.key === '/' && !event.target.closest('input,textarea,select') && !$('#detail').open && !$('#library-chat').open) { event.preventDefault(); $('#search').focus(); } });
for (const name of ['dragenter', 'dragover']) $('#dropzone').addEventListener(name, event => { event.preventDefault(); $('#dropzone').classList.add('dragging'); });
for (const name of ['dragleave', 'drop']) $('#dropzone').addEventListener(name, event => { event.preventDefault(); $('#dropzone').classList.remove('dragging'); });
$('#dropzone').addEventListener('drop', event => void importFiles([...event.dataTransfer.files]).catch(handle));
$('#grid').addEventListener('click', async event => {
  try {
    const favorite = event.target.closest('[data-favorite]');
    if (favorite) {
      if (busy) return;
      const item = items.find(item => item.id === favorite.dataset.favorite);
      await db.save({ ...item, favorite: !item.favorite }); await refresh();
    }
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
  $('#detail').innerHTML = `<button class="close" aria-label="Fechar">${icon('close')}</button><div class="detail-layout"><div class="detail-image"><img src="${detailUrl}" alt="${escape(item.title)}"><a href="${detailUrl}" download="${escape(item.filename)}" class="secondary">${icon('download')} Baixar original</a></div><div class="detail-content">${chatPanel()}<form id="edit"><p class="eyebrow">SUA BIBLIOTECA, EM DETALHES</p><h2>Um print. Suas ideias.</h2><label>Título<input name="title" maxlength="160" required value="${escape(item.title)}"></label><label>Coleção<select name="category">${categories.map(c => `<option ${c === item.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label><label>Suas anotações<textarea name="notes" rows="3" placeholder="O que você quer lembrar sobre este print?">${escape(item.notes)}</textarea></label>${visualFields(item, escape)}<label>Texto reconhecido<textarea name="text" rows="6" placeholder="Nenhum texto encontrado. Você pode escrever aqui.">${escape(item.text)}</textarea></label><p class="field-help">A leitura e a coleção sugerida podem errar. Você pode corrigir tudo aqui.</p><label>Leitor para esta imagem<select id="detail-engine"><option value="auto">Automático</option><option value="paddleocr">PaddleOCR</option><option value="paddleocr-vl">PaddleOCR-VL</option><option value="tesseract">Leitor leve (navegador)</option></select></label><p class="reader-feedback">Última leitura: ${escape(engineLabels[item.ocr?.engine] || 'Leitor leve')}</p><div class="ocr-controls"><label>Tipo de imagem<select id="ocr-mode"><option value="auto">Automático</option><option value="document">Documento / certificado</option><option value="print">Print / texto espalhado</option></select></label><label>Girar para leitura<select id="ocr-rotation"><option value="auto">Automático</option><option value="0">Manter orientação</option><option value="90">90° à direita</option><option value="180">180°</option><option value="270">90° à esquerda</option></select></label></div><p class="field-help">Fotos, letras pequenas, assinaturas e fórmulas podem precisar de revisão. A imagem original é preservada.</p>${item.ocr?.needsReview ? '<p class="ocr-review">Alguns trechos desta leitura precisam de revisão. Confira com a imagem.</p>' : ''}<p id="detail-status" role="status"></p><button type="button" id="retry" class="text-button">${icon('refresh')} Ler imagem novamente</button><button type="button" id="compare-readers" class="text-button">Comparar PaddleOCR e PaddleOCR-VL</button><div class="actions"><button type="button" class="danger-subtle" id="delete">Excluir</button><button type="submit" class="primary">Salvar alterações</button></div></form></div></div>`;
  if (cloud) {
    $('#detail-engine').closest('label').style.display = 'none';
    $('#edit [name=notes]').maxLength = 12000;
    $('#edit [name=text]').maxLength = 40000;
    $('#edit [name=description]').placeholder = 'Descreva a imagem ou use o Qwen.';
    $('#edit [name=text]').placeholder = 'Escreva aqui ou clique em Extrair texto.';
    $('#retry').lastChild.textContent = ' Extrair texto · 1 chamada';
  }
  if (cloud) $('#detail .visual-section>p').textContent = 'Uma descrição usa uma chamada de IA. Revise e salve antes de fechar.';
  $('#detail').showModal();
  bindChat($('#detail'), item, lock);
  bindVisualFields({ item, lock, form: $('#edit'), onResult: result => { selected = { ...selected, vision: visionMetadata(result) }; } });
  $('#detail .close').onclick = () => $('#detail').close();
  $('#edit').onsubmit = async event => {
    event.preventDefault();
    const fields = new FormData(event.target);
    if (!fields.get('title').trim()) return;
    try { await db.save({ ...selected, title: fields.get('title').trim(), notes: fields.get('notes'), text: fields.get('text'), description: fields.get('description').trim(), tags: parseTags(fields.get('tags')), category: fields.get('category') }); await refresh(); $('#detail').close(); notice('Alterações salvas.'); }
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
  try { await db.remove(selected.id, selected.version); $('#detail').close(); await refresh(); notice('Print excluído.'); } catch (error) { handle(error); }
});
function toDataUrl(blob) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('Não foi possível preparar o backup.')); reader.readAsDataURL(blob); }); }
function download(blob, filename) { const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000); }
$('#export').onclick = async () => {
  if (busy) return; lock(true);
  try {
    notice('Preparando backup com as imagens e anotações…');
    const records = [];
    for (const entry of await db.all()) {
      const { blob, thumbnail, version, mime, ...item } = entry;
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
      const blob = await (await fetch(record.image)).blob(); await verifyImage(blob);
      const id = await digest(blob);
      if (known.has(id)) continue;
      known.add(id);
      restored.push({ id, blob, description: record.description || '', tags: record.tags || [], title: record.title, notes: record.notes, text: record.text, category: record.category, filename: record.filename, favorite: record.favorite, createdAt: record.createdAt, ocrStatus: record.ocrStatus === 'error' ? 'error' : 'done' });
    }
    await db.saveMany(restored); await refresh(); notice(`${restored.length} print(s) restaurado(s). Os prints existentes foram mantidos.`);
  } catch (error) {
    if (cloud) await refresh().catch(handle);
    handle(error);
  } finally { lock(false); event.target.value = ''; }
};
if (cloud) void syncLibrary(false);
else void refresh().catch(handle);
