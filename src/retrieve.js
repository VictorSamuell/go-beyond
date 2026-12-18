import { normalize } from './library.js';
import { displayDate, inspect, money } from './organize.js';

const ignored = new Set(`a o as os e um uma uns umas de da do das dos em no na nos nas para por com que
aquele aquela aqueles aquelas print prints imagem imagens foto fotos sobre me mostra mostre mostrar
encontre encontrar meu meus minha minhas eu quero ver qual quais quanto quantos quanta quantas como quando
onde quem e eh tem tenho tinha ha foi sao ser esta estao estavam estava seriam salvei salvo salvos
biblioteca toda todos todas tudo resuma resumo resumir compare comparar comparando explique diga liste
desses dessas esses essas esse essa este estes estas isso ele ela eles elas delas entre
mais menos melhor menor maior barato barata caro cara cada outro outra deles custaria custa custam
preco precos valor valores produtos produto total juntos junto juntas junta somar soma somando fica ficaria ao aos
pecas componentes montar comprar pesquisando procurando aparecem fale faca pode suas seus ultimos recentes
favoritos favorito anotacoes anotacao temas assuntos principais gerais geral base`.split(/\s+/));
const groups = [
  'pc computador computadores desktop hardware cpu gpu processador ram ssd memoria gabinete cooler ryzen intel geforce rtx ddr4 ddr5',
  'receita receitas ingredientes', 'mangueira mangueiras tubo tubos', 'estudo estudos aula aulas curso prova exercicio',
  'certificado certificados diploma', 'celular smartphone', 'notebook laptop',
].map(group => group.split(' '));
const words = value => normalize(value).match(/[\p{L}\p{N}]+/gu) || [];
const currency = /r\s*\$|\b(?:reais|preco|valor)\b|\d+,\d{2}\b/;
const clip = (str, n) => str.slice(0, n).toWellFormed();

// Prefer the passage containing the search terms, even on long OCR pages.
function excerpt(value, terms, price, size) {
  const raw = value.replace(/\s+/g, ' ').trim();
  if (raw.length <= size) return raw;
  const normal = normalize(raw);
  const hits = terms.map(word => normal.indexOf(word)).filter(i => i >= 0);
  const money = price ? normal.search(currency) : -1;
  const focus = money >= 0 ? money : hits.length ? Math.min(...hits) : 0;
  const start = Math.max(0, Math.min(raw.length - size, focus - Math.floor(size / 3)));
  return (start ? '…' : '') + raw.slice(start, start + size).toWellFormed() + '…';
}

export function retrieve(items, question, previous = []) {
  const query = normalize(question);
  const tokens = [...new Set(words(query).filter(t => !ignored.has(t) && (t.length > 1 || /\d/.test(t))))];
  if (!tokens.length && /\b(pecas|componentes)\b/.test(query)) tokens.push('pc');
  const variants = tokens.map(t => {
    const group = groups.find(g => g.includes(t));
    if (group && (group !== groups[0] || ['computador', 'pc', 'computadores', 'hardware'].includes(t))) return group;
    return t.length > 3 ? [t, t.endsWith('s') ? t.slice(0, -1) : t + 's'] : [t];
  });
  const price = /\b(precos?|cust\w*|valor|valores|barat\w*|car[oa]s?|somar|soma|quanto)\b/.test(query);
  const favorites = /\bfavorit[oa]s?\b/.test(query);
  const notes = /\banotac(ao|oes)\b/.test(query);
  const overview = /\b(biblioteca|geral|ultimos|recentes|todos|temas|assuntos)\b/.test(query);
  const follow = previous.length && !favorites && !notes && !overview && (!tokens.length || /\b(dess[ea]s?|del[ea]s?|el[ea]s?|esses|essas|ambos|isso)\b/.test(query));
  const ranked = [];
  for (const item of items) {
    if ((favorites && !item.favorite) || (notes && !item.notes.trim())) continue;
    const prior = previous.indexOf(item.id);
    if (follow && prior < 0) continue;
    const facts = inspect(item);
    const details = [
      (item.product || facts.wish || facts.cents) && facts.product,
      facts.cents && money(facts.cents),
      facts.document,
      facts.days.length && 'Lembrete'+(facts.done?' concluído':'')+' '+facts.days.map(displayDate).join(', '),
    ].filter(Boolean).join(' · ');
    const labels = [item.title, details, ...(item.tags || []), item.category, item.filename].join(' ');
    const headline = new Set(words(labels));
    const text = normalize([labels, item.text, item.notes, item.description].join(' '));
    const terms = new Set(words(text));
    let rank = 0, matchedWord = false;
    for (const [i, group] of variants.entries()) {
      if (group.some(t => terms.has(t))) {
        if (/[a-z]/.test(tokens[i])) matchedWord = true;
        rank += 2 + Number(terms.has(tokens[i])) + Number(group.some(t => headline.has(t)));
      }
    }
    const priced = price && currency.test(text);
    // A page number alone should not make an unrelated PDF a source for a product price.
    if (price && !follow && !priced && !matchedWord && tokens.some(t => /[a-z]/.test(t))) continue;
    if (!follow && (tokens.length ? !rank : price && !priced)) continue;
    if (follow) rank += 6 - prior;
    ranked.push({ item, details, rank: rank + Number(priced) });
  }
  ranked.sort((a, b) => b.rank - a.rank || b.item.createdAt.localeCompare(a.item.createdAt));
  const selected = ranked.slice(0, 6).map(({item,details}) => {
    const keys = variants.flat();
    const parts = [
      clip(item.title, 120), item.category, item.createdAt.slice(0, 10), item.favorite ? 'Favorito' : '',
      details && 'Organização salva: ' + clip(details, 210),
      'Arquivo: ' + clip(item.filename, 80),
      item.tags?.length ? 'Etiquetas: ' + excerpt(item.tags.join(', '), keys, false, 110) : '',
      item.notes ? 'Anotações: ' + excerpt(item.notes, keys, price, 210) : '',
      item.description ? 'Descrição: ' + excerpt(item.description, keys, price, 200) : '',
    ].filter(Boolean);
    const prefix = parts.join(' · ');
    const ocr = excerpt(item.text, keys, price, 1260 - prefix.length);
    return { id: item.id, title: item.title, passage: clip(prefix + (ocr ? '\nOCR: ' + ocr : ''), 1300) };
  });
  return { selected, matches: ranked.length, total: items.length };
}
