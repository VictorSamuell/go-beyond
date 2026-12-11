import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, cleanText, resultFrom } from '../src/ocr-quality.js';
import { categorize } from '../src/library.js';
test('limpa linhas decorativas sem inventar palavras ou apagar equações', () => {
  assert.equal(cleanText('|\nCERTIFICADO\n---\nx = 2 + 3\nMeda de Ouro'), 'CERTIFICADO\nx = 2 + 3\nMeda de Ouro');
});
test('texto confiável vence ruído e vazio não tem pontuação', () => {
  assert.ok(evaluate({ text: 'Folha de exercícios de matemática', confidence: 92 }).score > evaluate({ text: 'E ==]\nnm\n18 3', confidence: 20 }).score);
  assert.equal(evaluate({ text: '', confidence: 99 }).score, 0);
});
test('título favorece linha de destaque e mantém aviso de revisão', () => {
  const data = { text: '89997 instituto\nCERTIFICADO\nVictor Samuel dos Santos', confidence: 68, blocks: [{ paragraphs: [{ lines: [
    { text: '89997 instituto', confidence: 40, bbox: { y0: 0, y1: 12 } },
    { text: 'CERTIFICADO', confidence: 95, bbox: { y0: 40, y1: 80 } },
    { text: 'Victor Samuel dos Santos', confidence: 80, bbox: { y0: 90, y1: 110 } },
  ] }] }] };
  const result = resultFrom(data, 270, 5);
  assert.equal(result.suggestedTitle, 'CERTIFICADO'); assert.equal(result.needsReview, true); assert.equal(result.rotation, 270);
  assert.equal(categorize(result.text), 'Estudos');
});
