import { icon } from './icons.js';
import { queueOrb, queueMark, beyond } from './queue-orb.js';
import { brand } from './brand.js';
import { cloud } from './edition.js';
import './queue.css';

const labels={
  wait:['Preparando arquivos','Na fila'],
  ocr:['Lendo os textos','Extraindo texto'],
  vision:['Descrevendo imagens','Qwen · Análise visual'],
  pause:['Fila pausada','Análise suspensa'],
  done:['Tudo pronto','Biblioteca atualizada'],
  canceled:['Fila encerrada','Processamento cancelado'],
  error:['Confira a fila','Há arquivos com aviso'],
};

// A single consumer per tab. Pause at a stage boundary, so resuming never
// repeats an OCR or a paid request. Cancellation also aborts the current call.
export function createQueue(onActive, onFavorite) {
  const panel = document.createElement('aside');
  panel.id = 'processing-queue';
  panel.hidden = true;
  panel.setAttribute('aria-label','Fila de processamento');
  panel.innerHTML = `
    <div class="queue-head">
      <button type="button" class="queue-brand" aria-label="Go Beyond · efeito de bolha">${queueMark}<span>${brand.wordmark}<i>.</i></span></button>
      <span class="queue-edition">${cloud?'Cloud':'Local'}</span>
      <button id="queue-toggle" type="button" aria-controls="queue-body" aria-expanded="true"><span aria-hidden="true">⌄</span></button>
      <button id="queue-close" aria-label="Fechar fila" hidden>${icon('close')}</button>
    </div>
    ${queueOrb}
    <div class="queue-summary">
      <div><strong role="status"></strong><output aria-live="off"></output></div>
      <progress aria-label="Progresso da fila" max="1" value="0"></progress>
      <div class="queue-caption"><span></span><small></small></div>
    </div>
    <div id="queue-body">
      <ol aria-label="Arquivos"></ol>
      <div class="queue-controls">
        <button id="queue-pause" class="primary">Pausar</button>
        <button id="queue-cancel">Cancelar fila</button>
      </div>
      <p>Deixe a aba aberta. Os prints salvos serão mantidos.</p>
    </div>`;
  document.body.append(panel);
  const get = selector => panel.querySelector(selector);
  const list = get('ol'), progress = get('progress');
  const fold = get('#queue-toggle'), pause = get('#queue-pause');
  let current, paused = false, resume, timer, total = 0, finished = 0, canceled = 0, warnings = 0;
  const pending = [];
  let deferredProgress = 0;
  const previews = new Map();
  get('.queue-brand').onclick=beyond;

  function updatePreview(view,item) {
    const {button,thumb}=view;
    if (!item) {
      button.hidden=true;
      thumb.replaceChildren();
      if (view.url) URL.revokeObjectURL(view.url);
      view.url=null;
      view.item=null;
      return;
    }
    if (view.item===item) return;
    view.item=item;
    if (!thumb.firstElementChild) {
      const image=document.createElement('img');
      image.alt='';
      image.loading='lazy';
      image.decoding='async';
      image.src=item.thumbnail || (view.url=URL.createObjectURL(item.previewBlob || item.blob));
      thumb.append(image);
    }
    button.hidden=false;
    button.setAttribute('aria-pressed',String(item.favorite));
    button.setAttribute('aria-label',(item.favorite?'Remover dos favoritos · ':'Favoritar · ')+item.title);
  }
  function link(row,item) {
    const button=row.querySelector('.queue-star');
    const view={button,thumb:row.querySelector('.queue-thumb')};
    const id=item.id;
    button.onclick=()=>onFavorite(id);
    previews.set(row,{id,view});
    updatePreview(view,item);
  }
  function sync(items) {
    if (!previews.size) return;
    const byId=new Map(items.map(item=>[item.id,item]));
    for (const {id,view} of previews.values()) updatePreview(view,byId.get(id));
  }
  function expand(open) {
    get('#queue-body').hidden = !open;
    fold.setAttribute('aria-expanded',String(open));
    panel.classList.toggle('folded',!open);
    fold.title = open ? 'Minimizar fila' : 'Mostrar fila';
    fold.setAttribute('aria-label',fold.title);
  }
  function hide() {
    clearTimeout(timer);
    panel.hidden = true;
    for (const {view} of previews.values()) if (view.url) URL.revokeObjectURL(view.url);
    previews.clear();
    list.replaceChildren();
  }
  function update() {
    const active = Boolean(current || pending.length);
    const stopped=paused && Boolean(resume || !current);
    const step=active ? stopped ? 'pause' : current?.phase || 'wait' :
      warnings ? 'error' : canceled ? 'canceled' : 'done';
    const [title,caption]=labels[step];
    panel.dataset.step=step;
    const status=active && paused && !stopped ? 'Pausando após esta etapa' : title;
    if (get('strong').textContent!==status) get('strong').textContent=status;
    progress.max = total || 1;
    progress.value = finished + (current?.fraction || 0) + deferredProgress;
    progress.title = Math.floor(progress.position*100)+'%';
    get('output').textContent=progress.title;
    get('.queue-caption span').textContent=step==='ocr' && current.engine ? current.engine : caption;
    get('.queue-caption small').textContent=finished+' de '+total;
    get('#queue-close').hidden = active;
    get('.queue-controls').hidden = !active;
    panel.classList.toggle('paused',paused);
    panel.classList.toggle('finished',!active);
    pause.textContent = paused ? 'Retomar' : 'Pausar';
    get('p').textContent = active ? 'Deixe a aba aberta. Os prints salvos serão mantidos.' :
      [canceled && canceled+' cancelado(s)',warnings && warnings+' com aviso','Os prints salvos foram mantidos.'].filter(Boolean).join(' · ');
    onActive(active);
    if (!active) {
      paused = false;
      if (!warnings && !canceled) {
        timer = setTimeout(hide,4200);
      }
    }
  }
  function wake() {
    const resolve = resume;
    resume = undefined;
    resolve?.();
  }
  function finish(job, warning) {
    const stopped = job.controller.signal.aborted;
    job.row.className = stopped ? 'canceled' : warning ? 'warning' : 'done';
    job.row.querySelector('.queue-stop').remove();
    job.detail.textContent = stopped ? 'Cancelado' : warning || job.result || 'Concluído';
    if (stopped) canceled++;
    else {
      finished++;
      if (warning) warnings++;
    }
    const result = {stopped,warning};
    if (job.cleanup) {
      job.resolve(job.cleanup().then(()=>result,()=>({...result,warning:'Não foi possível limpar a fila salva.'})));
      job.cleanup = null;
    } else job.resolve(result);
    job.run = null;
  }
  function cancel(job) {
    job.controller.abort();
    if (job === current) {
      job.detail.textContent = 'Cancelando…';
      wake();
    } else {
      const index = pending.indexOf(job);
      if (index < 0) return;
      pending.splice(index,1);
      deferredProgress -= job.fraction || 0;
      finish(job);
      if (!pending.length && !current) wake();
    }
    update();
  }
  async function pump() {
    if (current) return;
    while (pending.length) {
      if (paused) {update(); return;}
      const job = current = pending.shift();
      deferredProgress -= job.fraction || 0;
      const signal = job.controller.signal;
      job.row.className = 'running';
      list.scrollTop = Math.max(0,job.row.offsetTop - 10);
      const stage = (label, fraction, phase='wait', engine) => {
        if (signal.aborted) return;
        job.phase=phase;
        job.engine=engine;
        job.detail.textContent = label;
        if (fraction !== undefined) job.fraction = fraction;
        update();
      };
      async function checkpoint() {
        signal.throwIfAborted();
        if (paused) {
          const wait = new Promise(resolve=>{resume=resolve;});
          const label=job.detail.textContent;
          job.detail.textContent='Pausado';
          update();
          await wait;
          if (!signal.aborted) stage(label,job.fraction,job.phase,job.engine);
        }
        signal.throwIfAborted();
      }
      if (!job.deferred) stage('Preparando…',0);
      let next;
      // A second stage keeps the same row, signal, progress and completion promise.
      function defer(run) { next = run; }
      let warning;
      try {
        warning = await job.run({signal,stage,checkpoint,defer,link:item=>link(job.row,item),done:message=>{job.result=message;}});
      } catch (error) {
        if (!signal.aborted) warning = error.message || 'Não foi possível processar.';
      }
      if (next && !signal.aborted && !warning) {
        job.run = next;
        job.deferred = true;
        job.row.className = '';
        // Stop at the next group (including PDFs), even if more files arrive.
        let index = 0;
        while (index < pending.length && pending[index].group === job.group) index++;
        pending.splice(index,0,job);
        deferredProgress += job.fraction || 0;
      } else finish(job,warning);
      current = null;
    }
    update();
  }
  function add(entries) {
    if (!entries.length) return Promise.resolve([]);
    if (!current && !pending.length) {
      hide();
      deferredProgress = total = finished = canceled = warnings = 0;
      panel.hidden = false;
      expand(true);
    }
    const tasks = entries.map(({name,run,group,cleanup})=>new Promise(resolve=>{
      const row = document.createElement('li');
      row.innerHTML = `<span class="queue-thumb" aria-hidden="true"></span><div><b></b><small>Na fila</small></div>
        <button class="queue-star" hidden>${icon('star')}</button><button class="queue-stop">${icon('close')}</button>`;
      row.querySelector('b').textContent = name;
      row.title = name;
      const job = {row,run,group,cleanup,resolve,detail:row.querySelector('small'),controller:new AbortController()};
      const button = row.querySelector('.queue-stop');
      button.setAttribute('aria-label','Cancelar '+name);
      button.onclick = () => cancel(job);
      list.append(row);
      pending.push(job);
      total++;
    }));
    update();
    void pump();
    return Promise.all(tasks);
  }
  fold.onclick = () => expand(get('#queue-body').hidden);
  get('#queue-close').onclick = hide;
  pause.onclick = () => {
    paused = !paused;
    if (!paused) {wake(); void pump();}
    update();
  };
  get('#queue-cancel').onclick = () => {
    deferredProgress = 0;
    for (const job of pending.splice(0)) {job.controller.abort(); finish(job);}
    paused = false;
    if (current) cancel(current);
    else update();
  };
  window.addEventListener('beforeunload',event=>{
    if (current || pending.length) {event.preventDefault();event.returnValue='';}
  });
  function cancelGroup(group) {
    for (const job of [...pending]) if (job.group===group) cancel(job);
    if (current?.group===group) cancel(current);
  }
  return {add,cancelGroup,sync};
}
