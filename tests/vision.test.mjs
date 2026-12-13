import test from 'node:test';
import assert from 'node:assert/strict';
import { score, parseTags, validateBackup } from '../src/library.js';
const item = { title: 'Foto 1', text: '', notes: '', category: 'Outros', filename: 'foto.png', description: 'Um rolo de mangueira transparente.', tags: ['flexível', 'tubo'] };
test('busca por objetos sem OCR, acentos e frases com pontuação', () => {
  assert.ok(score(item, 'aquela foto de mangueira transparente!') > 0);
  assert.ok(score(item, 'tubo flexivel') > 0);
  assert.equal(score(item, 'mangueira vermelha'), 0);
  assert.ok(score({ ...item, description: 'Um tubo plástico transparente enrolado.', tags: ['tubo'] }, 'mangueira transparente') > 0);
  assert.equal(score({ ...item, description: 'Um fio transparente enrolado.', tags: ['fio'] }, 'mangueira transparente'), 0);
  assert.ok(score({ ...item, description: undefined, tags: undefined }, 'foto') > 0);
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
