import { icon } from './icons.js';
import './queue.css';

// A single consumer per tab. Pause at a stage boundary, so resuming never
// repeats an OCR or a paid request. Cancellation also aborts the current call.
export function createQueue(onActive) {
  const panel = document.createElement('aside');
  panel.id = 'processing-queue';
  panel.hidden = true;
  panel.setAttribute('aria-label','Fila de processamento');
  panel.innerHTML = `
    <div class="queue-head">
      <button id="queue-toggle" type="button" aria-controls="queue-body" aria-expanded="true">
        <span class="queue-orb"></span><strong role="status"></strong><small></small><span class="queue-fold">⌄</span>
      </button>
      <button id="queue-close" aria-label="Fechar fila" hidden>${icon('close')}</button>
    </div>
    <progress aria-label="Progresso da fila" max="1" value="0"></progress>
    <div id="queue-body">
      <ol aria-label="Arquivos"></ol>
      <div class="queue-controls">
        <button id="queue-pause" class="secondary">Pausar</button>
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
  function expand(open) {
    get('#queue-body').hidden = !open;
    fold.setAttribute('aria-expanded',String(open));
    fold.title = open ? 'Minimizar fila' : 'Mostrar fila';
  }
  function hide() {
    clearTimeout(timer);
    panel.hidden = true;
    list.replaceChildren();
  }
  function update() {
    const active = Boolean(current || pending.length);
    const title = active ? paused ? (resume || !current ? 'Fila pausada' : 'Pausando após esta etapa') : 'Processando' :
      canceled ? 'Fila encerrada' : warnings ? 'Confira a fila' : 'Tudo pronto';
    get('strong').textContent = title;
    progress.max = total || 1;
    progress.value = finished + (current?.fraction || 0) + deferredProgress;
    progress.title = Math.floor(progress.position*100)+'%';
    get('small').textContent = finished+' de '+total+(active?' · '+progress.title:'');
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
        expand(false);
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
    job.row.querySelector('button').remove();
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
      const stage = (label, fraction) => {
        if (signal.aborted) return;
        job.detail.textContent = label;
        if (fraction !== undefined) job.fraction = fraction;
        update();
      };
      async function checkpoint() {
        signal.throwIfAborted();
        if (paused) {
          const wait = new Promise(resolve=>{resume=resolve;});
          stage('Pausado');
          await wait;
        }
        signal.throwIfAborted();
      }
      if (!job.deferred) stage('Preparando…',0);
      let next;
      // A second stage keeps the same row, signal, progress and completion promise.
      function defer(run) { next = run; }
      let warning;
      try {
        warning = await job.run({signal,stage,checkpoint,defer,done:message=>{job.result=message;}});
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
      row.innerHTML = `<span class="queue-dot"></span><div><b></b><small>Na fila</small></div><button>${icon('close')}</button>`;
      row.querySelector('b').textContent = name;
      row.title = name;
      const job = {row,run,group,cleanup,resolve,detail:row.querySelector('small'),controller:new AbortController()};
      const button = row.querySelector('button');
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
  return {add,cancelGroup};
}
