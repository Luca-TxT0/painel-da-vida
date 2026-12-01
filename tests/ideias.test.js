// Sorteio da ideia do dia: ordem fixa, sem repetir até o ciclo acabar, "trocar" mostra a próxima.
const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../js/nucleo.js');
const ID = require('../js/ideias.js');

test('biblioteca tem pelo menos 150 ideias, nas 6 categorias, todas de até 30 minutos', () => {
  assert.ok(ID.IDEIAS.length >= 150, 'tem ' + ID.IDEIAS.length);
  const categorias = new Set(ID.IDEIAS.map((i) => i.categoria));
  assert.deepEqual([...categorias].sort(), Object.keys(ID.CATEGORIAS).sort());
  for (const i of ID.IDEIAS) {
    assert.ok(i.minutos > 0 && i.minutos <= 30, i.id + ' passa de 30 min');
    assert.ok(i.titulo && i.detalhe, i.id + ' incompleta');
  }
  assert.equal(new Set(ID.IDEIAS.map((i) => i.id)).size, ID.IDEIAS.length, 'ids repetidos');
  assert.equal(new Set(ID.IDEIAS.map((i) => i.titulo)).size, ID.IDEIAS.length, 'títulos repetidos');
});

test('nenhuma ideia é citação atribuída a alguém famoso', () => {
  for (const i of ID.IDEIAS) {
    assert.ok(!/(já dizia|como disse|segundo [A-Z]| — [A-Z][a-z]+ [A-Z])/.test(i.titulo + ' ' + i.detalhe), i.id);
  }
});

test('embaralhar com a mesma semente dá sempre a mesma ordem (e é uma permutação)', () => {
  const lista = Array.from({ length: 50 }, (_, i) => i);
  const a = N.embaralhar(lista, 123);
  const b = N.embaralhar(lista, 123);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, lista, 'a ordem deveria mudar');
  assert.deepEqual([...a].sort((x, y) => x - y), lista);
  assert.notDeepEqual(N.embaralhar(lista, 124), a, 'outra semente, outra ordem');
});

test('a mesma data dá a mesma ideia', () => {
  const x = N.ideiaDoDia(ID.IDEIAS, '2026-12-01', {});
  const y = N.ideiaDoDia(ID.IDEIAS, '2026-12-01', {});
  assert.equal(x.ideia.id, y.ideia.id);
});

test('nenhuma ideia se repete até o ciclo inteiro acabar', () => {
  const total = ID.IDEIAS.length;
  const vistos = new Set();
  let dia = '2026-12-01';
  for (let i = 0; i < total; i++) {
    vistos.add(N.ideiaDoDia(ID.IDEIAS, dia, {}).ideia.id);
    dia = N.adicionarDias(dia, 1);
  }
  assert.equal(vistos.size, total);
  // depois do ciclo, recomeça na mesma ordem
  const primeiro = N.ideiaDoDia(ID.IDEIAS, '2026-12-01', {}).ideia.id;
  assert.equal(N.ideiaDoDia(ID.IDEIAS, N.adicionarDias('2026-12-01', total), {}).ideia.id, primeiro);
});

test('"trocar" mostra a próxima ideia da ordem e não faz repetir depois', () => {
  const hoje = '2026-12-01';
  const amanha = '2026-12-02';
  const semTroca = N.ideiaDoDia(ID.IDEIAS, hoje, {});
  const proximaNaOrdem = N.ideiaDoDia(ID.IDEIAS, amanha, {});
  const trocada = N.ideiaDoDia(ID.IDEIAS, hoje, { [hoje]: 1 });
  assert.equal(trocada.posicao, (semTroca.posicao + 1) % semTroca.total);
  assert.equal(trocada.ideia.id, proximaNaOrdem.ideia.id);
  // amanhã continua de onde parou: não mostra de novo a que apareceu na troca
  const amanhaDepoisDaTroca = N.ideiaDoDia(ID.IDEIAS, amanha, { [hoje]: 1 });
  assert.notEqual(amanhaDepoisDaTroca.ideia.id, trocada.ideia.id);
  assert.equal(amanhaDepoisDaTroca.posicao, (trocada.posicao + 1) % trocada.total);
});

test('mesmo trocando muito, a sequência mostrada não repete dentro do ciclo', () => {
  const total = ID.IDEIAS.length;
  const trocas = {};
  const vistos = [];
  let dia = '2026-12-01';
  while (vistos.length < total) {
    vistos.push(N.ideiaDoDia(ID.IDEIAS, dia, trocas).ideia.id);
    if (vistos.length % 3 === 0 && vistos.length < total) {
      trocas[dia] = (trocas[dia] || 0) + 1; // troca uma vez neste dia
      vistos.push(N.ideiaDoDia(ID.IDEIAS, dia, trocas).ideia.id);
    }
    dia = N.adicionarDias(dia, 1);
  }
  assert.equal(new Set(vistos.slice(0, total)).size, total);
});

test('trocas de dias futuros não contam; valores estranhos são ignorados', () => {
  assert.equal(N.totalDeTrocas({ '2026-12-01': 2, '2026-12-05': 9, lixo: 3, '2026-11-30': -4 }, '2026-12-01'), 2);
});

test('perguntas de reflexão: 3 por dia, sem repetir no mesmo dia', () => {
  const p = N.perguntasDoDia(ID.PERGUNTAS_REFLEXAO, '2026-12-01', 3);
  assert.equal(p.length, 3);
  assert.equal(new Set(p).size, 3);
  assert.deepEqual(N.perguntasDoDia(ID.PERGUNTAS_REFLEXAO, '2026-12-01', 3), p);
});
