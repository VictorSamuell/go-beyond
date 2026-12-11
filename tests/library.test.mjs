import test from 'node:test';
import assert from 'node:assert/strict';
import { categorize, score, titleFrom, validateBackup } from '../src/library.js';
const sample = { title: 'Montar um computador', text: 'Memória RAM e placa de vídeo', notes: 'orçamento para dezembro', category: 'Tecnologia', filename: 'captura.png' };
test('busca natural ignora palavras comuns, acentos e encontra PC como computador', () => {
  assert.ok(score(sample, 'aquele print sobre montar um PC') > 0);
  assert.ok(score(sample, 'MEMORIA') > 0);
  assert.ok(score(sample, 'orcamento') > 0);
  assert.equal(score(sample, 'computador receita'), 0);
});
test('classificação tem fallback e não confunde partes de palavras', () => {
  assert.equal(categorize('Ingredientes: farinha, açúcar. Levar ao forno.'), 'Receitas');
  assert.equal(categorize('Placa e processador para o computador'), 'Tecnologia');
  assert.equal(categorize(''), 'Outros');
  assert.equal(categorize('qualquer palavra aleatória'), 'Outros');
});
test('título usa texto útil e tem fallback para arquivo', () => {
  assert.equal(titleFrom('\n!\n Receita de bolo\npassos', 'print.png'), 'Receita de bolo');
  assert.equal(titleFrom('', 'captura.png'), 'captura');
});
test('backup rejeita versões, categorias e tipos de imagem inesperados', () => {
  const entry = { ...sample, createdAt: new Date().toISOString(), image: 'data:image/png;base64,YQ==', favorite: false };
  assert.equal(validateBackup({ app: 'recorte', version: 1, items: [entry] }).length, 1);
  for (const change of [{ image: 'data:image/svg+xml;base64,YQ==' }, { category: '<script>' }, { favorite: 'false' }, { createdAt: 'ontem' }]) {
    assert.throws(() => validateBackup({ app: 'recorte', version: 1, items: [{ ...entry, ...change }] }));
  }
  assert.throws(() => validateBackup({ app: 'recorte', version: 2, items: [] }));
});
