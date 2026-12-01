// Sequência atual e recorde dos hábitos.
const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../js/nucleo.js');

function marcas(...dias) {
  const m = {};
  dias.forEach((d) => { m[d] = true; });
  return m;
}

test('sem marcas: sequência 0 e recorde 0', () => {
  assert.equal(N.sequenciaAtual({}, '2026-12-01'), 0);
  assert.equal(N.recordeDeSequencia({}), 0);
});

test('conta dias seguidos terminando hoje', () => {
  const m = marcas('2026-11-29', '2026-11-30', '2026-12-01');
  assert.equal(N.sequenciaAtual(m, '2026-12-01'), 3);
});

test('hoje ainda não marcado não quebra a sequência (conta até ontem)', () => {
  const m = marcas('2026-11-29', '2026-11-30');
  assert.equal(N.sequenciaAtual(m, '2026-12-01'), 2);
});

test('um dia inteiro sem marca quebra a sequência', () => {
  const m = marcas('2026-11-27', '2026-11-28', '2026-11-29');
  assert.equal(N.sequenciaAtual(m, '2026-12-01'), 0);
});

test('a sequência atravessa a virada do mês e do ano', () => {
  assert.equal(N.sequenciaAtual(marcas('2026-11-30', '2026-12-01'), '2026-12-01'), 2);
  assert.equal(N.sequenciaAtual(marcas('2026-12-30', '2026-12-31', '2027-01-01'), '2027-01-01'), 3);
});

test('recorde é a maior sequência já feita, mesmo que antiga', () => {
  const m = marcas('2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-11-30', '2026-12-01');
  assert.equal(N.recordeDeSequencia(m), 4);
  assert.equal(N.sequenciaAtual(m, '2026-12-01'), 2);
});

test('marcas inválidas ou desmarcadas são ignoradas', () => {
  const m = { '2026-12-01': true, '2026-11-30': false, 'lixo': true, '2026-02-30': true };
  assert.equal(N.sequenciaAtual(m, '2026-12-01'), 1);
  assert.equal(N.recordeDeSequencia(m), 1);
});
