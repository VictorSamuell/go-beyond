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
const stopwords = new Set('a o as os um uma uns umas de da do das dos e em no na nos nas para por com que aquele aquela print prints sobre me mostra mostrar encontre encontrar meu minha eu quero ver'.split(' '));
const synonyms = { pc: ['pc', 'computador'], computador: ['computador', 'pc'], receita: ['receita', 'ingredientes'], receitas: ['receita', 'ingredientes'] };
export function score(item, query) {
  const tokens = normalize(query).split(/\s+/).filter(t => t && !stopwords.has(t));
  if (!tokens.length) return 1;
  const title = normalize(item.title);
  const content = normalize([item.title, item.text, item.notes, item.category, item.filename].join(' '));
  let total = 0;
  for (const token of tokens) {
    const variants = synonyms[token] || [token];
    if (!variants.some(word => content.includes(word))) return 0;
    total += variants.some(word => title.includes(word)) ? 3 : 1;
  }
  return total;
}
export function titleFrom(text, filename) {
  return text.split('\n').map(line => line.trim()).find(line => line.length >= 4)?.slice(0, 90) || filename.replace(/\.[^.]+$/, '') || 'Novo print';
}
export async function digest(blob) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())), byte => byte.toString(16).padStart(2, '0')).join('');
}
export function validateBackup(data) {
  if (data?.app !== 'recorte' || data.version !== 1 || !Array.isArray(data.items) || data.items.length > 5000) throw new Error(`Este arquivo não é um backup válido do ${brand.name}.`);
  for (const item of data.items) {
    if (!item || !['title', 'text', 'notes', 'filename', 'category', 'createdAt', 'image'].every(key => typeof item[key] === 'string') || !categories.includes(item.category) || !Number.isFinite(Date.parse(item.createdAt)) || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(item.image) || item.image.length > 28_000_000 || typeof item.favorite !== 'boolean') throw new Error('O backup contém um print inválido. Nenhum item foi restaurado.');
  }
  return data.items;
}
