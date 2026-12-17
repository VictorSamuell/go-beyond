import '../src/beyond.css';
import './style.css';
import { icon, logo } from '../src/icons.js';
import { authenticate, config, login } from './access.js';

const app = document.querySelector('#app');
document.body.classList.add('cloud');
function welcome() {
  const preview = config.preview;
  app.innerHTML = `<div class="access-shell">
    <div class="access-art">
      <div class="brand">${logo}<span>go beyond<span class="brand-dot">.</span></span> <b>Cloud</b></div>
      <div class="glass-orb" aria-hidden="true"></div><div class="small-orb" aria-hidden="true"></div>
      <div class="access-copy"><h1>Seus prints,<br>sempre à mão.</h1>
        <p>Encontre aquele print esquecido e faça perguntas sobre o que você guardou.</p></div>
    </div>
    <div class="access-side">
      <form id="access-form">
        <span class="mode-label">${icon('lock')} ${preview ? 'Prévia local · Sem AWS' : 'Acesso por convite'}</span>
        <h2>Entrar na biblioteca</h2>
        <p>${preview ? 'Use uma conta de teste. Seus prints ficam neste PC, separados do Go Beyond Local.' : 'Acesse com sua conta do Go Beyond Cloud. Seus prints ficam na AWS e a IA é cobrada por uso.'}</p>
        ${preview ? `<label>E-mail<input name="email" type="email" autocomplete="username" placeholder="voce@exemplo.com" required maxlength="254"></label>
          <label>Senha de teste<input name="password" type="password" autocomplete="current-password" placeholder="Mínimo de 10 caracteres" required minlength="10" maxlength="128"></label>` : ''}
        <p id="login-status" role="alert"></p>
        <button class="primary" type="submit">${preview ? 'Entrar' : 'Entrar com Amazon Cognito'} ${icon('arrow')}</button>
        ${preview ? '<button class="text-button" type="button">Criar conta de teste</button>' : ''}
      </form>
    </div></div>`;
  const form = document.querySelector('#access-form');
  let register = false;
  const toggle = form.querySelector('.text-button');
  const feedback = document.querySelector('#login-status');
  if (toggle) toggle.onclick = () => {
    register = !register;
    form.querySelector('h2').textContent = register ? 'Criar conta de teste' : 'Entrar na biblioteca';
    toggle.textContent = register ? 'Já tenho conta. Entrar' : 'Criar conta de teste';
    form.querySelector('.primary').textContent = register ? 'Criar conta' : 'Entrar';
    form.elements.password.autocomplete = register ? 'new-password' : 'current-password';
    form.elements.password.value = feedback.textContent = '';
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector('.primary');
    button.disabled = true;
    feedback.textContent = '';
    try { await login({ op: register ? 'register' : 'login', ...Object.fromEntries(new FormData(form)) }); }
    catch (err) { feedback.textContent = err.message; button.disabled = false; }
  };
}

async function start() {
  if (await authenticate()) await import('../src/main.js');
  else welcome();
}
start().catch(err => {
  app.textContent = 'Não foi possível iniciar a Cloud. ' + err.message;
  const retry = document.createElement('button');
  retry.className = 'secondary';
  retry.textContent = 'Voltar ao início';
  retry.onclick = () => location.replace('/');
  app.append(retry);
});
