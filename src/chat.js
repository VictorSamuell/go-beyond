import './chat.css';
import { cloud } from './edition.js';
import { icon } from './icons.js';
import { localStatus, recognizeDetailed } from './ocr.js';

export function chatPanel() {
  return `<div class="detail-switch" role="group" aria-label="Visualização do print">
    <button type="button" id="show-editor" aria-controls="edit" aria-pressed="true">${icon('image')} Detalhes</button>
    <button type="button" id="show-chat" aria-controls="print-chat" aria-pressed="false">${icon('chat')} Conversar com o print</button>
  </div>
  <section id="print-chat" aria-label="Conversa com o print" hidden>
    <header><strong>${icon('lock')} ${cloud?.label ?? 'Qwen local'}</strong><button type="button" id="chat-clear" class="text-button" hidden>Limpar conversa</button></header>
    <div id="chat-welcome">
      <h2>O que você quer saber?</h2>
      <p>Vou usar este print e o texto reconhecido. Confira os detalhes na imagem.</p>
      <div id="chat-suggestions">
        <button type="button">Resuma este print em três pontos.</button>
        <button type="button">O que aparece na imagem?</button>
        <button type="button">Explique o conteúdo de um jeito simples.</button>
      </div>
    </div>
    <div id="chat-log" role="log" aria-label="Mensagens" aria-live="polite" tabindex="0" hidden></div>
    <p id="chat-status" role="status"></p>
    <form id="chat-form">
      <textarea id="chat-question" rows="2" maxlength="1000" aria-label="Pergunta sobre o print" placeholder="Pergunte sobre este print…" required></textarea>
      <button id="chat-send" type="submit" class="primary" aria-label="Enviar pergunta">${icon('send')}</button>
      <button id="chat-stop" type="button" class="secondary" hidden>Cancelar</button>
    </form>
    <small>Ao fechar o print, a conversa é apagada. Você pode guardar respostas nas anotações.</small>
  </section>`;
}

// Keep the conversation in this dialog only. No chat transcript in IndexedDB or backups.
export function bindChat(dialog, item, lock) {
  const get = selector => dialog.querySelector(selector);
  const edit = get('#edit'), panel = get('#print-chat'), form = get('#chat-form');
  const log = get('#chat-log'), question = get('#chat-question'), status = get('#chat-status');
  const send = get('#chat-send'), stop = get('#chat-stop'), clear = get('#chat-clear');
  const history = [];
  let controller;

  function switchView(chat) {
    get('#show-chat').setAttribute('aria-pressed', String(chat));
    get('#show-editor').setAttribute('aria-pressed', String(!chat));
    edit.hidden = chat;
    panel.hidden = !chat;
    dialog.classList.toggle('chat-active', chat);
    dialog.scrollTop = 0;
    if (chat) question.focus({ preventScroll: true });
  }
  get('#show-chat').onclick = () => switchView(true);
  get('#show-editor').onclick = () => switchView(false);
  dialog.addEventListener('close', () => {
    controller?.abort();
    dialog.classList.remove('chat-active');
  }, { once: true });

  function updateLog() {
    const empty = !log.childElementCount;
    log.hidden = empty;
    get('#chat-welcome').hidden = !empty;
    clear.hidden = empty;
    log.scrollTop = log.scrollHeight;
  }
  function message(type, value) {
    const bubble = document.createElement('div');
    bubble.className = 'chat-' + type;
    const text = document.createElement('p');
    text.textContent = value;
    bubble.append(text);
    log.append(bubble);
    return bubble;
  }
  function showAnswer(prompt, result) {
    const answer = result.answer.trim();
    history.push({ question: prompt, answer });
    if (history.length > 3) history.shift();
    const bubble = message('answer', answer);
    if (result.truncated) {
      const hint = document.createElement('small');
      hint.textContent = 'A resposta atingiu o limite. Peça para continuar.';
      bubble.append(hint);
    }
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'text-button';
    save.textContent = 'Adicionar às anotações';
    save.onclick = () => {
      const notes = edit.elements.notes;
      notes.value += (notes.value ? '\n\n' : '') + prompt + '\n' + answer;
      get('#detail-status').textContent = 'Resposta adicionada às anotações. Clique em Salvar alterações para guardar.';
      save.hidden = true;
      switchView(false);
      notes.focus();
      notes.setSelectionRange(notes.value.length, notes.value.length);
      notes.scrollTop = notes.scrollHeight;
    };
    bubble.append(save);
  }
  clear.onclick = () => {
    history.length = 0;
    log.replaceChildren();
    status.textContent = '';
    updateLog();
    question.focus();
  };
  get('#chat-suggestions').onclick = event => {
    const button = event.target.closest('button');
    if (button && !controller) {
      question.value = button.textContent;
      form.requestSubmit();
    }
  };
  question.onkeydown = event => {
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
    const prompt = question.value.trim();
    if (controller || !prompt) return;
    controller = new AbortController();
    const { signal } = controller;
    lock(true);
    question.value = '';
    question.readOnly = send.hidden = true;
    stop.disabled = stop.hidden = false;
    const pending = message('question', prompt);
    status.textContent = 'Verificando o Qwen…';
    updateLog();
    try {
      const service = await localStatus();
      signal.throwIfAborted();
      if (cloud && !service?.visionReady) throw new Error('Qwen indisponível. Confira a configuração da Cloud.');
      if (!service) throw new Error('Abra iniciar.cmd para usar o Qwen local e tente novamente.');
      if (!service.supportsChat) throw new Error('Reinicie o Go Beyond pelo iniciar.cmd para ativar a conversa.');
      if (!service.visionReady) throw new Error('Execute instalar-descricao.cmd neste PC e reinicie o app para usar o Qwen.');
      const result = await recognizeDetailed(item.blob, text => { status.textContent = text; }, {
        signal, engine: 'vision', rotation: get('#ocr-rotation').value,
        chat: {
          question: prompt,
          ocr: edit.elements.text.value.slice(0, 4000).toWellFormed(),
          history: history.map(turn => ({ ...turn, answer: turn.answer.slice(0, 1500).toWellFormed() })),
        },
      });
      signal.throwIfAborted();
      showAnswer(prompt, result);
      status.textContent = '';
    } catch (error) {
      pending.remove();
      question.value = prompt;
      status.textContent = signal.aborted ? 'Resposta cancelada. Você pode editar e reenviar a pergunta.' : error.message;
    } finally {
      controller = undefined;
      question.readOnly = send.hidden = false;
      stop.hidden = true;
      lock(false);
      updateLog();
      question.focus({ preventScroll: true });
    }
  };
}
