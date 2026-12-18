import test from 'node:test';
import assert from 'node:assert/strict';
import { webLink, links, inspect, prices, dates, extras, calendar } from '../src/organize.js';

test('preço à vista, desconto e parcelas',()=>{
  assert.deepEqual(prices('De R$ 1.299,99 por R$ 950,90\n10x de R$ 95,09\nFrete R$ 10,00'),[95090,129999]);
  const offer = inspect({title:'SSD 1 TB',text:'R$ 299,99'});
  assert.equal(offer.product,'SSD 1 TB');
  assert.equal(offer.wish,true);
  assert.equal(inspect({title:'SSD 1 TB',text:'R$ 299,99',wish:false}).wish,false);
});
test('datas válidas e documentos sem lembretes e compras indevidas',()=>{
  assert.deepEqual(dates('Prova 03/08 · 29/02/2025 · 10 de março de 2027 · 2027-03-10','2026-10-20'),['2026-08-03','2027-03-10']);
  assert.deepEqual(inspect({title:'Prova',text:'10/12/2027'}).days,['2027-12-10']);
  assert.equal(inspect({title:'Diploma'}).document,'Certificado');
  const doc=inspect({title:'DANFE',text:'10/12/2027 R$ 299'});
  assert.equal(doc.document,'Nota fiscal');
  assert.deepEqual(doc.days,[]);
  assert.equal(doc.wish,false);
  assert.ok(!calendar('Teste\r\nBEGIN:VEVENT','2027-03-10','abc').includes('Teste\r\nBEGIN'));
});
test('extrai e valida somente URLs da web e opções conhecidas',()=>{
  assert.deepEqual(links('ifsp.edu.br e contato@exemplo.com'),['https://ifsp.edu.br/']);
  assert.equal(webLink('javascript:alert(1)'),'');
  assert.equal(webLink('https://user:pass@example.org/'),'');
  assert.deepEqual(links('Veja www.exemplo.com e https://teste.com/oi.'),['https://www.exemplo.com/','https://teste.com/oi']);
  assert.throws(()=>extras({source:'file:///C:/test'}));
  assert.throws(()=>extras({reminder:'2027-02-29'}));
  assert.throws(()=>extras({cents:-1}));
});

test('sugestões são verificadas contra o texto e respeitam correções',()=>{
  const item={title:'Pág. 2 · À vista',text:'SSD 1 TB\nR$ 299,90\n10x de R$ 35,00',
    context:{kind:'offer',product:'SSD NVMe 1 TB',cents:3500,days:['2030-02-29']}};
  assert.equal(inspect(item).cents,29990);
  assert.equal(inspect(item).product,'SSD NVMe 1 TB');
  assert.equal(inspect({...item,context:null}).product,'SSD 1 TB');
  assert.deepEqual(extras(item).context.days,[]);
  const manual=inspect({...item,cents:null,wish:false,product:'Modelo A'});
  assert.equal(manual.cents,null);
  assert.equal(manual.wish,false);
  assert.equal(manual.product,'Modelo A');
});
test('datas de publicação e lembretes desativados ficam fora da agenda',()=>{
  const item={title:'Prova',text:'Publicado em 01/02/2030. Prova 15/03/2030',
    context:{kind:'event',days:['2030-03-15','2030-03-30']}};
  assert.deepEqual(inspect(item).days,['2030-03-15']);
  assert.deepEqual(inspect({...item,reminder:''}).days,[]);
  assert.deepEqual(inspect({...item,context:{kind:'other',days:[]}}).days,[]);
  assert.deepEqual(inspect({...item,reminder:'2030-03-10'}).days,['2030-03-10']);
});
