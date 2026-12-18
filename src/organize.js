import { normalize } from './library.js';

export const documents = ['Certificado', 'Nota fiscal', 'Comprovante', 'Boleto', 'Outro documento'];
const months = 'janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ');
export const money = cents => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const dayKey = (d = new Date()) => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
export const displayDate = date => date.split('-').reverse().join('/');

export function webLink(raw) {
  if (!raw || typeof raw !== 'string' || raw.length > 2048 || /[\s\\]/.test(raw)) return '';
  try {
    const url = new URL(/^www\./i.test(raw) ? 'https://' + raw : raw);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.href.length > 2048) return '';
    return url.href;
  } catch { return ''; }
}

export function links(text) {
  const matches = text.match(/(?<![\w@./-])(?:(?:https?:\/\/|www\.)[^\s<>"'’]+|(?:[a-z0-9-]+\.)+(?:com\.br|org\.br|gov\.br|edu\.br|net\.br|com|org|net|edu|io|dev|app|br)\b(?:\/[^\s<>"'’]*)?)/gi) || [];
    return [...new Set(matches.map(x => webLink((/^https?:/i.test(x) ? x : 'https://' + x).replace(/[.,;:!?)\]]+$/, ''))).filter(Boolean))].slice(0, 20);
}

export function price(value) {
  const raw = value.trim().replace(/^R\$\s*/i, '');
  if (!/^(?:\d{1,8}|\d{1,3}(?:\.\d{3}){1,2})(?:,\d{1,2})?$/.test(raw)) return null;
  const cents = Math.round(Number(raw.replaceAll('.', '').replace(',', '.')) * 100);
  return cents > 0 && cents <= 9999999999 ? cents : null;
}

export function prices(text) {
  const amounts = [];
  for (const m of text.matchAll(/(?:R\$\s*|\bpre[çc]o\s*:?\s*)(\d[\d.]*(?:,\d{1,2})?)(?![\d,])/gi)) {
    const before = normalize(text.slice(Math.max(0, m.index-36), m.index));
    if (/(?:\d+\s*x|parcela[s]?|frete|desconto|economize|cashback)\s*(?:de|:)?\s*$/.test(before)) continue;
    const cents = price(m[1].replace(/\.$/, ''));
    if (cents) amounts.push({ cents, order: /(?:por|pix|a vista)\s*:?\s*$/.test(before) ? 0 : /\bde\s*:?\s*$/.test(before) ? 2 : 1 });
  }
  return [...new Set(amounts.sort((a,b) => a.order-b.order).map(p => p.cents))].slice(0,10);
}

export function dates(text, reference) {
  const normalized = normalize(text);
  const result = new Set();
  const pattern = /\b(?:(20\d\d)-(\d\d)-(\d\d)|(\d{1,2})[./-](\d{1,2})(?:[./-](20\d\d|\d\d))?|(\d{1,2})\s+de\s+([a-z]+)(?:\s+de\s+(20\d\d))?)\b/g;
  for (const m of normalized.matchAll(pattern)) {
    const day = Number(m[3] || m[4] || m[7]);
    const month = Number(m[2] || m[5] || months.indexOf(m[8])+1);
    const year = m[1] || m[6] || m[9];
    const context = normalized.slice(Math.max(0,m.index-90),m.index+35);
    if (!year && (!/prova|inscri|entrega|evento|prazo|vencimento|consulta|ate |reuniao/.test(context) || m[0].includes('.'))) continue;
    if (!year && /[./-]\d/.test(normalized.slice(m.index + m[0].length,m.index + m[0].length+2))) continue;
    const y = year ? Number(year.length === 2 ? '20'+year : year) : new Date(reference).getFullYear();
    const date = new Date(y,month-1,day);
    if (month && date.getMonth() === month-1 && date.getDate() === day) result.add(dayKey(date));
    if (result.size >= 24) break;
  }
  return [...result].sort();
}

// Explicit edits live on the item. A new analysis only replaces its suggestions.
export function cleanContext(value) {
  if (!value || typeof value !== 'object') return {};
  const out = {};
  if (['offer','document','event','other'].includes(value.kind)) out.kind = value.kind;
  if (documents.includes(value.docType)) out.docType = value.docType;
  if (out.kind==='offer' && !out.docType && typeof value.product==='string' && usefulName(value.product)) {
    out.product = value.product.trim().slice(0,120);
    if (Number.isSafeInteger(value.cents) && value.cents>0 && value.cents<=9999999999) out.cents=value.cents;
  }
  if (Array.isArray(value.days)) {
    out.days=[...new Set(value.days.slice(0,24).filter(day=>typeof day==='string' &&
      /^20\d\d-\d\d-\d\d$/.test(day) && dates(day)[0]===day))].sort();
  }
  return out;
}

function usefulName(s) {
  return /[a-z]{2}/i.test(s) && !/^(?:a vista|no pix|pix|oferta|promocao|frete|comprar|preco|desconto|print|imagem|screenshot|captura)(?:\b|_)/i.test(normalize(s.trim()));
}

export function inspect(item) {
  const ai = cleanContext(item.context);
  const raw = [item.title, item.text, item.notes, item.description, item.filename].filter(Boolean).join('\n');
  const text = normalize(raw);
  const doc = /nota fiscal|\bnf-?e\b|\bdanfe\b|cupom fiscal/.test(text) ? 'Nota fiscal'
    : /comprovante|recibo|pix realizado/.test(text) ? 'Comprovante'
    : /\bcertificado\b|diploma|certidao/.test(text) ? 'Certificado'
    : /\bboleto\b/.test(text) ? 'Boleto' : '';
  const document = item.docType ?? ai.docType ?? doc;
  const amounts = prices(raw);
  const readPrices = prices(item.text || '');
  // Prefer an observed total if OCR and the visual model disagree.
  const suggested = ai.cents && (!readPrices.length || readPrices.includes(ai.cents)) ? ai.cents : readPrices[0];
  const cents = item.cents !== undefined ? item.cents : document ? null : suggested ?? amounts[0] ?? null;
  const names = [item.title, ...(item.text || '').split('\n')].map(s => s.replace(/^Pág\. \d+ · /,'').split(/(?:R\$|[|]| - (?:Loja|Amazon|Mercado Livre)|\b(?:por|de)\s+R\$)/i)[0].trim()).filter(usefulName);
  const name = names.find(s=>/\d/.test(s) && !/loja|parcelas|\d+x\b|%/i.test(s)) || names[0];
  const product = item.product ?? ai.product ?? (name || 'Produto sem nome').slice(0,120);
  const wish = item.wish ?? Boolean(!document && (ai.product || cents || item.category === 'Compras'));
  const found = dates(raw, item.createdAt);
  const relevant = /prova|inscri|entrega|evento|prazo|vencimento|consulta|reuniao|agendad|vestibular|concurso/.test(text);
  const readDates = dates(item.text || '', item.createdAt);
  const suggestedDays = ai.days?.filter(day=>!readDates.length || readDates.includes(day));
  // An explicit empty array means Qwen saw no commitment, even if the page contains other dates.
  const automatic = suggestedDays ?? (relevant ? found : []);
  const days = item.reminder !== undefined ? (item.reminder ? [item.reminder] : []) : automatic;
  const source = webLink(item.source);
  const urls = [...new Set([source, ...links(raw), webLink(item.qr)].filter(Boolean))];
  return { product, cents, amounts, wish, document, found, days, urls, source, qr: item.qr || '', done: Boolean(item.done) };
}

export function extras(item) {
  const out = {};
  if (item.context) out.context = cleanContext(item.context);
  for (const [key, size] of [['source',2048],['qr',2048],['product',120],['reminder',10],['docType',32]]) {
    if (item[key] === undefined) continue;
    if (typeof item[key] !== 'string' || item[key].length > size) throw Error('Campo inválido no print.');
    out[key] = item[key];
  }
  if (out.source && !webLink(out.source) || out.docType && !documents.includes(out.docType) ||
      out.reminder && (!/^20\d\d-\d\d-\d\d$/.test(out.reminder) || dates(out.reminder)[0] !== out.reminder)) throw Error('Confira a origem, o documento e a data do print.');
  if (item.cents !== undefined) {
    if (item.cents !== null && (!Number.isSafeInteger(item.cents) || item.cents < 1 || item.cents > 9999999999)) throw Error('Preço inválido.');
    out.cents = item.cents;
  }
  for (const key of ['wish','done']) {
    if (item[key] === undefined) continue;
    if (typeof item[key] !== 'boolean') throw Error('Opção inválida no print.');
    out[key] = item[key];
  }
  return out;
}
export function calendar(title, day, uid) {
  const stamp = new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  const safe = title.replace(/\\/g,'\\\\').replace(/\r?\n|\r/g,' ').replace(/[,;]/g,'\\$&');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Go Beyond//PT-BR','BEGIN:VEVENT',
    'UID:'+uid+'-'+day+'@go-beyond.local','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+day.replaceAll('-',''),
    'SUMMARY:'+safe,'BEGIN:VALARM','TRIGGER:-P1D','ACTION:DISPLAY','DESCRIPTION:'+safe,
    'END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
