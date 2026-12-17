import test from 'node:test';
import assert from 'node:assert/strict';
import { score, parseTags, validateBackup, needsDescription, addDescription } from '../src/library.js';
const item = { title: 'Foto 1', text: '', notes: '', category: 'Outros', filename: 'foto.png', description: 'Um rolo de mangueira transparente.', tags: ['flexível', 'tubo'] };
test('busca por objetos sem OCR, acentos e frases com pontuação', () => {
  assert.ok(score(item, 'aquela foto de mangueira transparente!') > 0);
  assert.ok(score(item, 'tubo flexivel') > 0);
  assert.equal(score(item, 'mangueira vermelha'), 0);
  assert.ok(score({ ...item, description: 'Um tubo plástico transparente enrolado.', tags: ['tubo'] }, 'mangueira transparente') > 0);
  assert.equal(score({ ...item, description: 'Um fio transparente enrolado.', tags: ['fio'] }, 'mangueira transparente'), 0);
  assert.ok(score({ ...item, description: undefined, tags: undefined }, 'foto') > 0);
});
test('descrição em lote respeita campos manuais e o limite de etiquetas', () => {
  const old = { ...item, description: '  ', tags: ['Flexível', 'minha etiqueta'], notes: 'Guardar', text: 'Texto original', favorite: true };
  const result = { description: 'Um tubo', tags: ['flexivel', 'tubo'], suggestedTitle: 'Outro título', engine: 'vision' };
  assert.ok(needsDescription(old));
  assert.ok(needsDescription({}));
  assert.equal(addDescription(item, result), item);
  assert.deepEqual(addDescription(old, result), {
    ...old, description: 'Um tubo', tags: ['Flexível', 'minha etiqueta', 'tubo'], vision: { engine: 'vision' },
  });
  const full = Array.from({ length: 12 }, (_, i) => String(i));
  assert.deepEqual(addDescription({ ...old, tags: full }, result).tags, full);
  assert.throws(() => addDescription(old, { ...result, description: ' ' }));
});
test('só a importação nova pode trocar um título gerado pelo nome do arquivo', () => {
  const file = { title: 'foto', filename: 'foto.png', text: '' };
  const result = { description: 'Um tubo', tags: [], suggestedTitle: 'Tubo' };
  assert.equal(addDescription(file, result).title, 'foto');
  assert.equal(addDescription(file, result, true).title, 'Tubo');
  assert.equal(addDescription({ ...file, title: 'Meu título' }, result, true).title, 'Meu título');
});
test('etiquetas editáveis têm limites e eliminam vazios', () => {
  assert.deepEqual(parseTags('mangueira, transparente; rolo\n, mangueira'), ['mangueira', 'transparente', 'rolo']);
  assert.equal(parseTags(Array.from({ length: 20 }, (_, i) => `tag${i}`).join(',')).length, 12);
});
test('backups antigos continuam válidos e campos visuais inválidos são rejeitados', () => {
  const entry = { ...item, createdAt: new Date().toISOString(), image: 'data:image/png;base64,YQ==', favorite: false };
  const backup = fields => ({ app: 'recorte', version: 1, items: [{ ...entry, ...fields }] });
  assert.equal(validateBackup(backup({}))[0].description, item.description);
  assert.equal(validateBackup(backup({ description: undefined, tags: undefined })).length, 1);
  for (const fields of [{ description: 5 }, { description: 'a'.repeat(2001) }, { tags: 'tubo' }, { tags: [3] }, { tags: ['a'.repeat(61)] }]) assert.throws(() => validateBackup(backup(fields)));
});
