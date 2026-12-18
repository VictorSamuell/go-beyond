import test from 'node:test';
import assert from 'node:assert/strict';
import { retrieve } from '../src/retrieve.js';

const data = [
  { title: 'SSD 1 TB', text: 'R$ 299,00' },
  { title: 'Outro', description: 'Memória RAM', notes: 'R$ 189,00', favorite: true },
  { title: 'Bolo', text: 'Farinha', category: 'Receitas' },
  { title: 'Foto', description: 'Um tubo enrolado', tags: ['transparente'] },
].map((fields, id) => ({
  id, filename: 'foto.png', category: 'Outros', notes: '', text: '', createdAt: '2026-12-0' + (id + 1), ...fields,
}));
const ids = (query, previous) => retrieve(data, query, previous).selected.map(x => x.id);

test('pesquisa em descrição, texto, etiquetas, anotações e títulos de todas as coleções', () => {
  assert.deepEqual(ids('Compare os preços das peças de PC').sort(), [0, 1]);
  assert.deepEqual(ids('Qual delas é mais barata?', [1, 0]), [1, 0]);
  assert.deepEqual(ids('Quais são os temas dos meus favoritos?'), [1]);
  assert.deepEqual(ids('O que está nas minhas anotações?'), [1]);
  assert.deepEqual(ids('Quais receitas salvei?', [1, 0]), [2]);
  assert.deepEqual(ids('mangueira transparente'), [3]);
  assert.deepEqual(ids('Zebras'), []);
  assert.deepEqual(ids('Resuma meus prints recentes'), [3, 2, 1, 0]);
});

test('seleciona até seis fontes, preserva contagens e encontra termos no fim do OCR', () => {
  const records = Array.from({ length: 10 }, (_, id) => ({
    ...data[0], id, text: 'linha '.repeat(3000) + 'Chave: saturno', blob: 'segredo',
  }));
  const result = retrieve(records, 'saturno');
  assert.equal(result.total, 10);
  assert.equal(result.matches, 10);
  assert.equal(result.selected.length, 6);
  for (const source of result.selected) {
    assert.match(source.passage, /saturno/);
    assert.ok(source.passage.length <= 1300);
    assert.ok(!('blob' in source));
  }
});

test('chat da biblioteca consulta os campos salvos e prioriza o valor corrigido',()=>{
  const record={...data[3],context:{kind:'offer',product:'Teclado K10',cents:29990,days:['2030-03-15']},cents:19990};
  const [source]=retrieve([record],'Quanto custa o teclado?').selected;
  assert.match(source.passage,/Teclado K10/);
  assert.match(source.passage,/199,90/);
  assert.doesNotMatch(source.passage,/299,90/);
  assert.match(source.passage,/15\/03\/2030/);
});

test('número da página não inclui certificado em uma consulta de preço do SSD',()=>{
  const doc={...data[2], title:'Certificado', filename:'certificado - página 1.png'};
  const result=retrieve([data[0],doc],'Qual o menor preço do SSD 1 TB?');
  assert.deepEqual(result.selected.map(i=>i.id),[0]);
});
