import { normalize, compileScore } from './library.js';
import { price, money, displayDate } from './organize.js';

const filters = {
  PDFs: item => item.ocr?.engine === 'pdf' || / - página \d+\.png$/i.test(item.filename),
  Favoritos: item => item.favorite,
  'Com preço': (_, info) => Boolean(info.cents),
  Lembretes: (_, info) => info.days.length > 0 && !info.done,
  Documentos: (_, info) => Boolean(info.document),
};

export function searchPlan(query, filter = '') {
  let max;
  const terms = query.replace(/\bat[ée]\s*(?:r\$\s*)?(\d[\d.]*(?:,\d{1,2})?)(?:\s+reais)?(?=\s|$)/i, (full, raw) => {
    max = price(raw);
    return max ? '' : full;
  }).trim();
  const rank=compileScore(terms);
  const currency = /r\$|\d+,\d\d\b/i.test(terms);
  return (item, info) => {
    if (filter && !filters[filter](item, info)) return 0;
    if (max && (!info.cents || info.cents > max)) return 0;
    if (!terms) return 1;
    const extra = [info.document, currency && info.cents && money(info.cents), ...info.days.map(displayDate),
      filters.PDFs(item) && 'PDF', info.wish && info.product].filter(Boolean).join(' ');
    return rank(item, extra);
  };
}

export function bindSearch(render) {
  const input = document.querySelector('#search');
  const bar = document.querySelector('#search-hints');
  let active = '';
  function update(items) {
    bar.replaceChildren();
    function chip(label, selected, click) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.title = label;
      if (selected !== null) button.setAttribute('aria-pressed', String(selected));
      button.onclick = () => { click(); input.focus({preventScroll:true}); render(); };
      bar.append(button);
    }
    if (active) chip(active+' ×',true,()=>{active='';});
    const needle = normalize(input.value.trim());
    if (!needle && !active) {
      for (const key of Object.keys(filters)) chip(key,false,()=>{active=key;});
    } else if (needle) {
      const values = new Map();
      for (const item of items) {
        for (const value of [item.product ?? item.context?.product, ...(item.tags || []), item.title, item.category]) {
          if (!value?.trim()) continue;
          const key = normalize(value.trim());
          if (key!==needle && key.includes(needle)) values.set(key,value.trim());
        }
        if (values.size >= 12) break;
      }
      for (const value of [...values.values()].slice(0,4)) chip(value,null,()=>{input.value=value;});
    }
    bar.hidden = !bar.childElementCount;
  }
  input.addEventListener('input',render);
  input.addEventListener('focus',()=>{bar.hidden=!bar.childElementCount;});
  function keyboard(event) {
    const index = [...bar.children].indexOf(document.activeElement);
    if (event.key === 'Escape' && !bar.hidden) {
      event.preventDefault();
      if (active) {active='';render();}
      input.focus();
      bar.hidden=true;
    } else if (['ArrowDown','ArrowUp'].includes(event.key) && !bar.hidden) {
      event.preventDefault();
      const next = index + (event.key==='ArrowDown'?1:-1);
      (bar.children[next] || input).focus();
    }
  }
  input.addEventListener('keydown',keyboard);
  bar.addEventListener('keydown',keyboard);
  return {
    update, filter:()=>active, plan:()=>searchPlan(input.value,active),
    reset(){ active=''; input.value=''; },
  };
}
