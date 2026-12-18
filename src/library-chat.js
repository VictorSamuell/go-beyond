import './library-chat.css';
import { cloud } from './edition.js';
import { icon } from './icons.js';
import { localStatus, askLibrary } from './ocr.js';
import { retrieve } from './retrieve.js';

export function bindLibraryChat({ getItems, openPrint }) {
  const dialog = document.querySelector('#library-chat');
  const launcher = document.querySelector('#open-library-chat');
  let sync;
  launcher.onclick = () => {
    if (dialog.open) { dialog.close(); return; }
    const count = getItems().length;
    dialog.innerHTML = `
      <header><strong><span class="chat-sigil" aria-hidden="true">✦</span> Assistente da biblioteca</strong>
        <button class="text-button" id="lib-clear" hidden>Limpar</button>
        <button class="close" aria-label="Fechar conversa">${icon('close')}</button>
      </header>
      <div id="lib-intro">
        <div class="lib-mark" aria-hidden="true">✦</div>
        <h2></h2>
        <p></p>
        <div id="lib-examples" ${count ? '' : 'hidden'}>
          <button>Resuma meus prints recentes</button>
          <button>Compare os preços das peças de PC</button>
          <button>Quais são os temas dos meus favoritos?</button>
        </div>
      </div>
      <div id="lib-log" role="log" tabindex="0" aria-label="Conversa" hidden></div>
      <p id="lib-status" role="status"></p>
      <form id="lib-form" ${count ? '' : 'hidden'}>
        <textarea rows="2" maxlength="1000" aria-label="Pergunta sobre a biblioteca" placeholder="Pergunte sobre seus prints…" required></textarea>
        <button type="submit" class="primary" aria-label="Perguntar ao Qwen">${icon('send')}</button>
        <button type="button" id="lib-stop" class="secondary" hidden>Cancelar</button>
      </form>
      <footer>${icon('lock')} ${cloud?.label ?? 'Qwen local'} · <span id="lib-count"></span> · A conversa é apagada ao fechar.</footer>`;
    const get = selector => dialog.querySelector(selector);
    const log = get('#lib-log'), status = get('#lib-status'), form = get('form');
    const input = get('textarea'), clear = get('#lib-clear'), stop = get('#lib-stop');
    sync = () => {
      const n = getItems().length;
      get('#lib-count').textContent = n + (n === 1 ? ' print' : ' prints');
      get('#lib-intro h2').textContent = n ? 'O que vamos descobrir?' : 'Sua biblioteca está vazia';
      get('#lib-intro p').textContent = n ? 'O Qwen consulta até seis trechos da sua biblioteca por pergunta. Confira os originais nas fontes.' : 'Adicione um print ou PDF para começar a conversar.';
      get('#lib-examples').hidden = form.hidden = !n;
    };
    sync();
    const history = [];
    let previous = [], controller;

    function update() {
      log.hidden = clear.hidden = !log.childElementCount;
      get('#lib-intro').hidden = !log.hidden;
    }
    function message(type, body) {
      const div = document.createElement('div');
      div.className = 'chat-' + type;
      const text = document.createElement('p');
      text.textContent = body;
      div.append(text);
      log.append(div);
      update();
      return div;
    }
    function showSources(bubble, { selected, matches, total }) {
      const heading = document.createElement('small');
      heading.textContent = `Fontes enviadas ao Qwen · ${selected.length} de ${matches} · Biblioteca com ${total} ${total === 1 ? 'print' : 'prints'}`;
      bubble.append(heading);
      for (const [index, source] of selected.entries()) {
        const row = document.createElement('details');
        const title = document.createElement('summary');
        title.textContent = `[${index + 1}] ${source.title}`;
        const excerpt = document.createElement('p');
        excerpt.textContent = source.passage;
        const open = document.createElement('button');
        open.textContent = 'Abrir print original';
        open.className = 'text-button';
        open.onclick = () => {
          if (!controller && !openPrint(source.id)) status.textContent = 'Este print foi excluído da biblioteca.';
        };
        row.append(title, excerpt, open);
        bubble.append(row);
      }
    }
    get('.close').onclick = () => dialog.close();
    dialog.oncancel = event => { if (controller) event.preventDefault(); };
    dialog.onclose = () => {
      if (dialog.open) return;
      controller?.abort();
      sync = undefined;
      launcher.setAttribute('aria-expanded','false');
      document.documentElement.classList.remove('chat-side');
      dialog.replaceChildren();
      dialog.oncancel = dialog.onclose = null;
    };
    clear.onclick = () => {
      previous = [];
      history.length = 0;
      log.replaceChildren();
      status.textContent = input.value = '';
      update();
      input.focus();
    };
    get('#lib-examples').onclick = event => {
      if (event.target.matches('button')) {
        input.value = event.target.textContent;
        form.requestSubmit();
      }
    };
    input.onkeydown = event => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        form.requestSubmit();
      }
    };
    stop.onclick = () => {
      controller?.abort();
      stop.disabled = true;
      status.textContent = 'Cancelando…';
    };
    form.onsubmit = async event => {
      event.preventDefault();
      const prompt = input.value.trim();
      if (!prompt || controller) return;
      const context = retrieve(getItems(), prompt, previous);
      if (!context.selected.length) {
        status.textContent = 'Nenhum print encontrado. Tente outra palavra, confira as etiquetas ou descreva os prints pendentes.';
        return;
      }
      controller = new AbortController();
      const { signal } = controller;
      const buttons = dialog.querySelectorAll('button:not(#lib-stop)');
      buttons.forEach(button => { button.disabled = true; });
      input.readOnly = get('[type=submit]').hidden = true;
      stop.hidden = stop.disabled = false;
      input.value = '';
      const pending = message('question', prompt);
      log.scrollTop = log.scrollHeight;
      status.textContent = 'Verificando o Qwen…';
      try {
        const service = await localStatus();
        signal.throwIfAborted();
        if (cloud && !service?.visionReady) throw new Error('Qwen indisponível. Confira a configuração da Cloud.');
        if (!service?.supportsLibraryChat) throw new Error('Reinicie o Go Beyond pelo iniciar.cmd para conversar com a biblioteca.');
        if (!service.visionReady) throw new Error('Execute instalar-descricao.cmd para preparar o Qwen neste computador.');
        const { total, selected, matches } = context;
        status.textContent = `O Qwen está consultando ${selected.length} de ${matches} resultados…`;
        const result = await askLibrary({
          question: prompt, total, matches, history, sources: selected.map(s => s.passage),
        }, signal);
        signal.throwIfAborted();
        const answer = result.answer.trim();
        history.push({ question: prompt, answer: answer.slice(0, 1200).toWellFormed() });
        if (history.length > 3) history.shift();
        previous = selected.map(s => s.id);
        const bubble = message('answer', answer);
        showSources(bubble, context);
        status.textContent = result.truncated ? 'Resposta limitada. Peça para continuar.' : '';
        log.scrollTop = pending.offsetTop - log.offsetTop;
      } catch (error) {
        pending.remove();
        update();
        input.value = prompt;
        status.textContent = signal.aborted ? 'Resposta cancelada. Você pode reenviar a pergunta.' : error.message;
      } finally {
        controller = undefined;
        buttons.forEach(button => { button.disabled = false; });
        input.readOnly = get('[type=submit]').hidden = false;
        stop.hidden = true;
        input.focus({ preventScroll: true });
      }
    };
    launcher.setAttribute('aria-expanded','true');
    if (matchMedia('(min-width: 1100px)').matches) {
      document.documentElement.classList.add('chat-side');
      dialog.show();
    } else dialog.showModal();
    if (count) input.focus({preventScroll:true});
  };
  document.addEventListener('keydown',event=>{
    if (event.key==='Escape' && dialog.open && !event.defaultPrevented &&
        !document.querySelector('dialog:modal') && !dialog.querySelector('.close').disabled &&
        !event.target.closest('input[type=search]')) dialog.close();
  });
  return () => { if (dialog.open) sync?.(); };
}
