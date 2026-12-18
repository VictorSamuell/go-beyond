import test from 'node:test';
import assert from 'node:assert/strict';
import { searchPlan } from '../src/search.js';
import { inspect } from '../src/organize.js';

const item = {title:'Memória', filename:'foto.png', product:'SSD 1 TB', cents:29990, text:'Frete grátis'};
const matches = query => searchPlan(query)(item,inspect(item))>0;
test('limite de preço em reais pode ser combinado com texto e considera o valor manual',()=>{
  assert.ok(matches('ssd até R$ 299,90'));
  assert.ok(matches('até 1.000 reais memória'));
  assert.ok(!matches('ssd ate 299'));
  assert.ok(!matches('teclado até 500'));
  assert.ok(!matches('foto 0'));
  assert.ok(matches('ssd R$ 299,90'));
});
test('filtro de PDF reconhece páginas recuperadas do backup e mantém os termos da busca',()=>{
  const page={...item,filename:'loja - página 10.png'};
  const match=searchPlan('ssd','PDFs');
  assert.ok(match(page,inspect(page)));
  assert.equal(match(item,inspect(item)),0);
  assert.equal(searchPlan('prova','PDFs')(page,inspect(page)),0);
});
