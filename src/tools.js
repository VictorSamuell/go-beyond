import { cleanContext, inspect, documents, webLink, dayKey, displayDate, money, calendar, price, extras } from './organize.js';
import { normalize } from './library.js';
import { icon } from './icons.js';
import { qrText } from './pixels.js';
import './tools.css';

const esc = str => String(str).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
const $ = selector => document.querySelector(selector);
const anchor = (url, label) => webLink(url) ? `<a href="${esc(webLink(url))}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${esc(label)} ↗</a>` : '';
const name = url => url && new URL(webLink(url)).hostname.replace(/^www\./,'');
const actions = {
  shopping: ['Compras', 'bag', 'Compare preços dos prints salvos. Use o mesmo nome de produto nas ofertas que quiser agrupar.'],
  reminders: ['Lembretes', 'calendar', 'Revise as datas detectadas. Importe o arquivo de calendário para receber um aviso um dia antes.'],
  documents: ['Documentos', 'folder', 'Certificados, comprovantes e notas organizados por tipo. Esta seção usa o mesmo armazenamento da biblioteca.'],
  links: ['Links e QR', 'link', 'Páginas de origem, endereços encontrados no texto e QR Codes. Confira o destino antes de abrir.'],
};
export const tools = Object.keys(actions);
export const toolName = key => actions[key]?.[0];
export const toolIcon = key => icon(actions[key][1]);
export function belongs(key, facts, item) {
  switch (key) {
    case 'shopping': return Boolean(facts.wish || facts.cents || item.category === 'Compras' || item.product);
    case 'reminders': return facts.days.length > 0;
    case 'documents': return Boolean(facts.document);
    case 'links': return Boolean(facts.urls.length || facts.qr);
  }
}

const sections = {
  shopping: [['wish','Lista de desejos'],['compare','Comparar preços'],['Compras','Coleção Compras']],
  reminders: [['open','Pendentes'],['done','Concluídos']],
  documents: documents.map(x => [x,x]),
  links: [['source','Páginas de origem'],['qr','QR Codes']],
};

function row(item, title, description, actions, badge='') {
  const src = item.thumbnail || item.preview;
  return `<article class="tool-row">
    <button class="tool-open" data-open="${item.id}"><img src="${esc(src)}" alt="" loading="lazy" decoding="async"><span>
    ${badge && `<small>${esc(badge)}</small>`}<strong>${esc(title)}</strong><small>${esc(description)}</small></span></button>
    <div class="tool-actions">${actions}</div></article>`;
}
const btn = (op, id, label, day='') => `<button type="button" class="secondary" data-day="${day}" data-op="${op}" data-id="${id}">${esc(label)}</button>`;
export function panel(key, tab, list, facts, preview, pendingQR) {
  const today = dayKey();
  const entries = list.map(i => [{ ...i, preview:preview(i) }, facts.get(i.id)]);
  const filters = [['all','Todos'], ...sections[key]];
  $('#tool-info').innerHTML = `<p>${actions[key][2]}</p><div class="tool-tabs">${filters.map(([k,l]) =>
    `<button data-filter="${k}" aria-pressed="${k===tab}">${l}</button>`).join('')}</div>`;
  const html = [];
  if (key === 'links') {
    const pending = pendingQR;
    if (pending) $('#tool-info').insertAdjacentHTML('beforeend', '<button class="text-button" id="index-qr">Procurar QR Codes em '+pending+' print(s) antigo(s)</button>');
  }
  if (key === 'shopping') {
    const groups = new Map();
    for (const [item,f] of entries) {
      if (tab==='wish' && !f.wish || tab==='compare' && !f.cents || tab==='Compras' && item.category!=='Compras') continue;
      const k = f.product === 'Produto sem nome' ? item.id : normalize(f.product).replace(/[^a-z0-9]/g,'') || item.id;
      if (!groups.has(k)) groups.set(k,[]);
      groups.get(k).push([item,f]);
    }
    for (const group of groups.values()) {
      group.sort((a,b) => (a[1].cents || Infinity) - (b[1].cents || Infinity));
      const offers = group.filter(([,f])=>f.cents);
      const diff = offers.length > 1 && offers.at(-1)[1].cents - offers[0][1].cents;
      if (tab==='compare' || group.length>1) html.push(`<h3>${esc(group[0][1].product)} <small>${offers.length} preço(s) ${diff ? ' · Diferença de '+money(diff) : ''}</small></h3>`);
      for (const [item,f] of group) {
        const best = offers.length > 1 && f.cents === offers[0][1].cents;
        html.push(row(item,f.product, [name(f.source), item.createdAt.length===10 ? displayDate(item.createdAt) : new Date(item.createdAt).toLocaleDateString('pt-BR')].filter(Boolean).join(' · '),
          `<strong class="amount">${f.cents ? money(f.cents) : 'Sem preço'}</strong>${anchor(f.source,'Loja')}
          ${btn('wish',item.id,f.wish ? 'Remover dos desejos' : 'Adicionar aos desejos')}`, best ? 'Menor preço salvo' : ''));
      }
    }
  } else if (key === 'reminders') {
    const events = entries.flatMap(([item,f]) => f.days.map(day => ({ item, f, day }))).sort((a,b)=>a.day.localeCompare(b.day));
    for (const {item,f,day} of events) {
      if (tab==='done' && !f.done || tab==='open' && f.done) continue;
      const state = f.done ? 'Concluído' : day === today ? 'Hoje' : day < today ? 'Data passada' : 'Próximo';
      html.push(row(item,item.title, displayDate(day),btn('ics',item.id,'Calendário',day)+
        btn('done',item.id,f.done ? 'Reabrir' : 'Concluir print'),state));
    }
  } else if (key === 'documents') {
    for (const [item,f] of entries) if (tab==='all' || tab===f.document)
      html.push(row(item,item.title,f.found.map(displayDate).join(' · ') || item.filename,anchor(f.source,'Origem'),f.document));
  } else {
    for (const [item,f] of entries) {
      if (tab==='qr' && !f.qr || tab==='source' && !f.source) continue;
      const urls = tab==='qr' ? [webLink(f.qr)].filter(Boolean) : tab==='source' ? [f.source] : f.urls;
      for (const url of urls) html.push(row(item,item.title,url,anchor(url,'Abrir '+name(url)),url===f.source?'Origem':url===webLink(f.qr)?'QR Code':'Texto'));
      if (tab!=='source' && f.qr && !webLink(f.qr)) html.push(row(item,item.title,f.qr,'','QR Code'));
    }
  }
  return html.join('') || '<div class="empty"><h3>Nenhum resultado neste filtro</h3><p>Abra um print e ajuste os campos em Organizar ou tente outra busca.</p></div>';
}

export function exportDay(item,day) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([calendar(item.title,day,item.id)], { type:'text/calendar;charset=utf-8' }));
  link.download = 'go-beyond-'+day+'.ics';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),10000);
}

export function bindOrganizer(form, item) {
  let f = inspect(item);
  let context = item.context;
  const amount = cents => cents ? (cents/100).toFixed(2).replace('.',',') : '';
  const option = (value,label) => `<option value="${esc(value)}">${esc(label)}</option>`;
  const box = document.createElement('div');
  box.className = 'organizer';
  box.innerHTML = `<div class="found-links"></div>
    <details><summary>Organizar · compras, lembretes e documentos</summary>
    <small class="ai-fields" role="status"></small>
    <label>Link de origem<input name="source" maxlength="2048" placeholder="https://…" value="${esc(f.source)}"></label>
    <label>Produto para comparar<input name="product" maxlength="120" placeholder="Mesmo nome para todas as ofertas" value="${esc(item.product || (f.wish || f.cents ? f.product : ''))}"></label>
    <label>Preço em reais<input name="amount" inputmode="decimal" list="price-list" value="${amount(f.cents)}" placeholder="Ex. 1.299,90"></label>
    <datalist id="price-list">${f.amounts.map(c=>option(amount(c),money(c))).join('')}</datalist>
    <label class="flag"><input type="checkbox" name="wish" ${f.wish?'checked':''}>Na lista de desejos</label>
    <label>Documento<select name="docType">${option('auto','Automático'+(f.document?' · '+f.document:''))}${option('','Não é documento')}${documents.map(t=>option(t,t)).join('')}</select></label>
    <label>Lembrete<select name="dateMode">${option('auto','Automático')}${option('manual','Escolher data')}${option('off','Não lembrar')}</select></label>
    <label class="manual-day">Data<input type="date" min="2000-01-01" max="2099-12-31" name="reminder" value="${item.reminder || f.days[0] || f.found[0] || ''}"></label>
    <small class="found-dates"></small>
    </details>`;
  form.querySelector('h2').after(box);
  const fields = form.elements;
  fields.docType.value = item.docType ?? 'auto';
  fields.dateMode.value = item.reminder === undefined ? 'auto' : item.reminder ? 'manual' : 'off';
  fields.dateMode.onchange = () => {
    const manual = fields.dateMode.value === 'manual';
    box.querySelector('.manual-day').hidden = !manual;
    fields.reminder.disabled = !manual;
    fields.reminder.required = manual;
  };
  fields.dateMode.onchange();
  let qr = item.qr;
  function showLinks() {
    const info = inspect({ ...item, qr, source:fields.source.value.trim(), text:fields.text.value, notes:fields.notes.value });
    box.querySelector('.found-links').innerHTML = info.urls.map(u=>anchor(u,(u===info.source?'Origem · ':u===webLink(qr)?'QR · ':'')+name(u))).join('')+
      (qr && !webLink(qr) ? `<small>QR Code · ${esc(qr)}</small>` : '');
  }
  showLinks();
  fields.source.addEventListener('change',showLinks);
  fields.text.addEventListener('change',showLinks);
  if (qr === undefined) void qrText(item.blob).then(value => {qr = value; showLinks();});
  const changed = new Set();
  box.addEventListener('input', e => changed.add(e.target.name));
  function syncSuggestions() {
    const info = box.querySelector('.ai-fields');
    const hints = [context?.product, context?.cents && money(context.cents),context?.docType,...(context?.days || []).map(displayDate)].filter(Boolean);
    info.textContent = hints.length ? 'Qwen sugeriu · '+hints.join(' · ')+'. Confira antes de salvar.' : '';
    box.querySelector('.found-dates').textContent = f.found.length ? 'Datas encontradas · '+f.found.map(displayDate).join(' · ') : 'Confira a data e o preço antes de salvar.';
    fields.docType.options[0].textContent = 'Automático'+(f.document?' · '+f.document:'');
    fields.dateMode.options[0].textContent = 'Automático'+(f.days.length?' · '+f.days.map(displayDate).join(', '):'');
    if (!changed.has('product') && item.product === undefined) fields.product.value = f.wish || f.cents || context?.product ? f.product : '';
    if (!changed.has('amount') && item.cents === undefined) fields.amount.value = amount(f.cents);
    if (!changed.has('wish') && item.wish === undefined) fields.wish.checked = f.wish;
    if (!changed.has('reminder') && !changed.has('dateMode') && item.reminder === undefined)
      fields.reminder.value = f.days[0] || f.found[0] || '';
  }
  syncSuggestions();
  function suggest(result) {
    if (!result.context) return;
    context = cleanContext(result.context);
    f = inspect({...item,context,description:result.description,text:fields.text.value,notes:fields.notes.value});
    syncSuggestions();
    box.querySelector('details').open = true;
  }
  function read() {
    const data = { ...extras(item), qr, source:fields.source.value.trim() };
    if (context) data.context = context;
    if (changed.has('product')) data.product = fields.product.value.trim();
    if (changed.has('amount')) {
      const value = fields.amount.value.trim();
      data.cents = price(value);
      if (value && !data.cents) throw Error('Preço inválido. Use um valor como 199,90.');
    }
    if (changed.has('wish')) data.wish = fields.wish.checked;
    data.docType = fields.docType.value === 'auto' ? undefined : fields.docType.value;
    data.reminder = fields.dateMode.value === 'auto' ? undefined : fields.dateMode.value==='off' ? '' : fields.reminder.value;
    if (data.reminder !== item.reminder) data.done = false;
    extras(data);
    return data;
  }
  return {read, suggest};
}
