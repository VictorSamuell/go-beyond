import './spin.css';

// Thin, rotated meridians trace the soap film without a frame-by-frame render loop.
function meridians() {
  return Array.from({ length: 44 }, (_, i) => {
    const t = i / 43;
    const radius = 96 * Math.sin(Math.PI * t / 2);
    return `<ellipse cx="100" cy="100" rx="${radius.toFixed(2)}" ry="96" transform="rotate(${(45*t-25).toFixed(1)} 100 100)" />`;
  }).join('');
}
const wind = Array.from({length:19}, (_,i) => {
  const t = i/18;
  return `<path d="M -15 ${302-186*t} C 205 ${375-140*t}, 280 ${46+155*t}, 491 ${118+54*t} S 717 ${288-215*t}, 907 ${18+195*t}"/>`;
}).join('');
const spark = '<path d="M0 -12 Q.8 -1 9 0 Q.8 .8 0 12 Q-.8 .8 -9 0 Q-.8 -.8 0 -12Z"/>';
const star = `<svg class="birth-star" viewBox="-56 -56 112 112" aria-hidden="true">
  <defs>
    <linearGradient id="spin-star" x1="0" y1=".2" x2=".9" y2="1">
      <stop stop-color="#f8c4ec"/><stop offset=".25" stop-color="#cc72e8"/><stop offset=".6" stop-color="#6654d4"/><stop offset="1" stop-color="#246daf"/>
    </linearGradient>
  </defs>
  <path d="M0 -52 12 -16 50 -16 19 6 31 43 0 20 -31 43 -19 6 -50 -16 -12 -16Z" fill="url(#spin-star)" stroke="#fff" stroke-opacity=".7"/>
  <path fill="#fff" opacity=".38" d="M0 0 0 -52 -12 -16ZM0 0 50 -16 12 -16ZM0 0 31 43 19 6ZM0 0 -31 43 0 20ZM0 0 -50 -16 -19 6Z"/>
</svg>`;

const art = `<div class="spin-art">
  <svg class="wind" viewBox="0 0 880 330" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="flow">
      <stop stop-color="#67cedc" stop-opacity="0"/><stop offset=".29" stop-color="#71d1e2" stop-opacity=".45"/>
      <stop offset=".56" stop-color="#fff"/><stop offset=".93" stop-color="#fff" stop-opacity=".8"/>
    </linearGradient></defs>
    <g stroke="url(#flow)" stroke-width=".72" fill="none">${wind}</g>
  </svg>
  <div class="foam foam-near"></div><div class="foam foam-far"></div><div class="foam foam-drop"></div>
  <button class="spin-orb foam" type="button" aria-label="Escolher música de fundo" aria-pressed="false">
    <svg class="threads" viewBox="0 0 200 200" fill="none" aria-hidden="true">
      <defs><linearGradient id="thread-ink" x1="0" x2=".7" y2="1">
        <stop stop-color="#fff"/><stop offset=".38" stop-color="#078fa8" stop-opacity=".77"/>
        <stop offset=".75" stop-color="#4447b5" stop-opacity=".71"/><stop offset="1" stop-color="#fff"/>
      </linearGradient></defs>
      <g stroke="url(#thread-ink)" stroke-width=".37">${meridians()}</g>
    </svg>
    ${star}
  </button>
  <svg class="glints" viewBox="0 0 500 330" aria-hidden="true">
    <g fill="white"><g transform="translate(186 70) scale(1.4)">${spark}</g>
    <g transform="translate(363 226)">${spark}</g>
    <g transform="translate(399 68) scale(.72)">${spark}</g></g>
    <g transform="translate(67 202) scale(.75)" fill="#7065da">${spark}</g>
  </svg>
</div>
<input id="spin-file" type="file" accept="audio/*" hidden>
<audio id="spin-audio" loop preload="none" hidden></audio>`;

// Audio stays in this browser, outside the print database and its backups.
const musicDB = 'go-beyond-music';
async function trackStore(key, file) {
  const reading = file === undefined;
  if (reading && indexedDB.databases && !(await indexedDB.databases()).some(db => db.name === musicDB)) return;
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(musicDB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('tracks');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('tracks', reading ? 'readonly' : 'readwrite');
      const store = tx.objectStore('tracks');
      const request = reading ? store.get(key) : file ? store.put(file, key) : store.delete(key);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
}

export function setupSpin(hero) {
  hero.insertAdjacentHTML('beforeend', art);
  hero.querySelector('.hero-copy').insertAdjacentHTML('beforeend', `
    <div class="sound-options" hidden>
      <input type="range" min="0" max="100" value="35" aria-label="Volume da música">
      <button type="button" id="sound-change">Trocar música</button>
      <button type="button" id="sound-clear" aria-label="Remover música deste navegador" title="Remover música">×</button>
    </div>
    <small id="sound-message" role="status"></small>`);
  const orb = hero.querySelector('.spin-orb');
  const picker = hero.querySelector('#spin-file');
  const audio = hero.querySelector('audio');
  const options = hero.querySelector('.sound-options');
  const volume = options.querySelector('input');
  const message = hero.querySelector('#sound-message');
  const tools = document.querySelector('.library-tools');
  tools.insertAdjacentHTML('afterbegin', `<button type="button" id="sound-toggle" hidden>
    <i></i><i></i><i></i><i></i><i></i></button>`);
  const toggle = tools.querySelector('#sound-toggle');
  const theme = ['127.0.0.1','localhost'].includes(location.hostname) ? import.meta.env.GB_TRACK : '';
  let key, source, track, revision = 0, started = false;
  audio.volume = 0.35;

  function update() {
    const playing = !audio.paused && Boolean(source);
    const action = !source ? 'Escolher música de fundo ou arrastar áudio para a estrela'
      : (playing ? 'Pausar música' : 'Tocar música') + ' · ' + (track?.name || 'Prince · Soft & Wet (JJBA)');
    options.hidden = toggle.hidden = !source || (!track && !started);
    const clear = hero.querySelector('#sound-clear');
    clear.hidden = !track;
    clear.title = theme ? 'Voltar à música padrão' : 'Remover música';
    clear.setAttribute('aria-label',clear.title);
    for (const button of [orb, toggle]) {
      button.title = action;
      button.setAttribute('aria-label', action);
      button.setAttribute('aria-pressed', String(playing));
    }
  }

  function setTrack(file) {
    revision++;
    audio.pause();
    if (track) URL.revokeObjectURL(source);
    started = false;
    track = file;
    source = file ? URL.createObjectURL(file) : theme;
    if (source) {
      audio.preload = file ? 'metadata' : 'none';
      audio.src = source;
    }
    else {
      audio.removeAttribute('src');
      audio.load();
    }
    message.textContent = '';
    update();
  }

  async function play() {
    started = true;
    update();
    const current = revision;
    try { await audio.play(); }
    catch (error) {
      if (current !== revision || error.name === 'AbortError') return;
      message.textContent = error.name === 'NotAllowedError'
        ? 'Clique na estrela para tocar.' : 'Não consegui tocar este arquivo. Tente um MP3 ou WAV.';
    }
  }

  async function remember(file) {
    const current = revision;
    try {
      if (!key) throw Error();
      await trackStore(key, file);
    } catch {
      if (revision === current) message.textContent = 'O navegador só conseguiu manter o áudio nesta sessão.';
    }
  }

  function choose(file) {
    if (!file) return;
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|flac|opus|m4a)$/i.test(file.name)) {
      message.textContent = 'Escolha um arquivo de áudio.';
      return;
    }
    setTrack(file);
    audio.onloadedmetadata = () => {
      audio.onloadedmetadata = null;
      if (file === track) void remember(file);
    };
    void play();
  }

  audio.onplay = audio.onpause = update;
  audio.onerror = () => {
    if (source) {
      message.textContent = 'Não consegui ler o áudio. Use Trocar música para escolher outro.';
      options.hidden = false;
    }
  };
  orb.onclick = toggle.onclick = () => {
    if (!source) picker.click();
    else if (audio.paused) void play();
    else audio.pause();
  };
  orb.ondragover = event => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; };
  orb.ondrop = event => {
    const file = event.dataTransfer.files[0];
    if (!file || file.type.startsWith('image/') || /\.pdf$/i.test(file.name)) return;
    event.preventDefault();
    event.stopPropagation();
    hero.classList.remove('dragging');
    choose(file);
  };
  picker.onchange = () => { choose(picker.files[0]); picker.value = ''; };
  volume.oninput = () => {
    audio.volume = Number(volume.value) / 100;
    try { if (key) localStorage.setItem('gb-volume-' + key, volume.value); } catch { /* Session only. */ }
  };
  hero.querySelector('#sound-change').onclick = () => picker.click();
  hero.querySelector('#sound-clear').onclick = async () => {
    const current = revision;
    audio.pause();
    audio.onloadedmetadata = null;
    // Complete the deletion before showing the default track again.
    if (key) {
      try { await trackStore(key, null); }
      catch {
        if (current === revision) message.textContent = 'Não foi possível apagar o áudio salvo no navegador.';
        return;
      }
    }
    if (current !== revision) return;
    setTrack(null);
    orb.focus({preventScroll:true});
  };
  setTrack(null);

  // Restore once per session, never start playback just because a page was opened.
  return async account => {
    if (key || !account) return;
    key = account;
    if (track) {
      if (audio.readyState >= 1) void remember(track);
      return;
    }
    const current = revision;
    try {
      const file = await trackStore(key);
      if (current !== revision) return;
      if (file && !started) setTrack(file);
      volume.value = localStorage.getItem('gb-volume-' + key) ?? '35';
      audio.volume = Number(volume.value) / 100;
    } catch { /* Allow music even if storage is unavailable. */ }
  };
}
