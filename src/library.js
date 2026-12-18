import { brand } from './brand.js';
export const categories = ['Tecnologia', 'Estudos', 'Receitas', 'Compras', 'Ideias', 'Outros'];
export const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const terms = {
  Tecnologia: ['computador', 'pc', 'processador', 'placa', 'memoria', 'codigo', 'python', 'javascript', 'ssd', 'software'],
  Estudos: ['aula', 'curso', 'estudar', 'prova', 'matematica', 'exercicio', 'historia', 'resumo', 'aprender', 'certificado', 'olimpiada', 'astronomia', 'astronautica', 'medalha'],
  Receitas: ['receita', 'ingredientes', 'farinha', 'forno', 'cozinhar', 'xicara', 'colheres', 'acucar'],
  Compras: ['preco', 'comprar', 'frete', 'oferta', 'desconto', 'carrinho', 'parcelas', 'r$'],
  Ideias: ['ideia', 'inspiracao', 'projeto', 'design', 'referencia', 'decoracao'],
};
export function categorize(text) {
  const words = normalize(text).split(/[^a-z0-9$]+/);
  const ranking = Object.entries(terms).map(([category, tokens]) => [category, tokens.filter(t => words.includes(t)).length]);
  ranking.sort((a, b) => b[1] - a[1]);
  return ranking[0][1] ? ranking[0][0] : 'Outros';
}
const stopwords = new Set('a o as os um uma uns umas de da do das dos e em no na nos nas para por com que aquele aquela print prints imagem imagens foto fotos sobre me mostra mostrar encontre encontrar meu minha eu quero ver'.split(' '));
const synonyms = { pc: ['pc', 'computador'], computador: ['computador', 'pc'], receita: ['receita', 'ingredientes'], receitas: ['receita', 'ingredientes'], mangueira: ['mangueira', 'tubo'], mangueiras: ['mangueira', 'tubo'], tubo: ['tubo', 'mangueira'], tubos: ['tubo', 'mangueira'] };
export function compileScore(query) {
  const tokens = normalize(query).split(/[^\p{L}\p{N}$]+/u).filter(t => t && !stopwords.has(t))
    .map(token=>Object.hasOwn(synonyms,token) ? synonyms[token] : [token]);
  return (item, extra = '') => {
    if (!tokens.length) return 1;
    // Each edit replaces its item, so the GC also expires the old index.
    let indexed = index.get(item);
    if (!indexed) {
      const title = normalize(item.title);
      const content = normalize([item.title, item.text, item.notes, item.description || '', ...(item.tags || []), item.category, item.filename, item.product ?? item.context?.product, ...(item.context?.days || []), item.source, item.qr, item.docType, item.reminder].join(' '));
      indexed = {title,content};
      index.set(item,indexed);
    }
    const suffix = normalize(extra);
    let total = 0;
    for (const variants of tokens) {
      if (!variants.some(word=>indexed.content.includes(word) || suffix.includes(word))) return 0;
      total += variants.some(word=>indexed.title.includes(word)) ? 3 : 1;
    }
    return total;
  };
}
const index = new WeakMap();
export function score(item, query, extra = '') {
  return compileScore(query)(item,extra);
}
export function titleFrom(text, filename) {
  return text.split('\n').map(line => line.trim()).find(line => line.length >= 4)?.slice(0, 90) || filename.replace(/\.[^.]+$/, '') || 'Novo print';
}
export function parseTags(value) {
  return [...new Set(value.split(/[,;\n]/).map(tag => tag.trim().slice(0, 60)).filter(Boolean))].slice(0, 12);
}
export const needsDescription = item => !item.description?.trim();

export function addDescription(item, result, isNew = false) {
  if (!needsDescription(item)) return item;
  const { description, tags, suggestedTitle, context, ...vision } = result;
  if (!description.trim()) throw new Error('A descrição está vazia.');
  const merged = [...(item.tags || [])];
  const known = new Set(merged.map(normalize));
  for (const tag of tags) {
    if (merged.length >= 12) break;
    if (!known.has(normalize(tag))) {
      merged.push(tag);
      known.add(normalize(tag));
    }
  }
  const updated = { ...item, description: description.trim(), tags: merged, vision };
  if (context) updated.context = context;
  if (isNew && !item.text.trim() && suggestedTitle && item.title === titleFrom('', item.filename)) {
    updated.title = suggestedTitle;
  }
  return updated;
}

export async function digest(blob) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())), byte => byte.toString(16).padStart(2, '0')).join('');
}
export function validateBackup(data) {
  if (data?.app !== 'recorte' || data.version !== 1 || !Array.isArray(data.items) || data.items.length > 5000) throw new Error(`Este arquivo não é um backup válido do ${brand.name}.`);
  for (const item of data.items) {
    if (item && ((item.description !== undefined && (typeof item.description !== 'string' || item.description.length > 2000)) || (item.tags !== undefined && (!Array.isArray(item.tags) || item.tags.length > 12 || !item.tags.every(tag => typeof tag === 'string' && tag.length <= 60))))) throw new Error('O backup contém descrição ou etiquetas inválidas.');
    if (!item || !['title', 'text', 'notes', 'filename', 'category', 'createdAt', 'image'].every(key => typeof item[key] === 'string') || !categories.includes(item.category) || !Number.isFinite(Date.parse(item.createdAt)) || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(item.image) || item.image.length > 28_000_000 || typeof item.favorite !== 'boolean') throw new Error('O backup contém um print inválido. Nenhum item foi restaurado.');
  }
  return data.items;
}
