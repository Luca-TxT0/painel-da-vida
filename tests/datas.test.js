// Datas locais. Fuso de Cuiabá (UTC-4) para reproduzir o problema da noite.
process.env.TZ = 'America/Cuiaba';

const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../js/nucleo.js');

test('chaveDoDia usa a data LOCAL, não a UTC (22h30 em Cuiabá continua sendo o mesmo dia)', () => {
  const noite = new Date(2026, 11, 1, 22, 30); // 1º/12 às 22h30 locais = 2/12 02h30 UTC
  assert.equal(N.chaveDoDia(noite), '2026-12-01');
  assert.equal(noite.toJSON().slice(0, 10), '2026-12-02', 'em UTC já seria o dia seguinte');
});

test('chaveDoDia: 23h59 e meia-noite ficam em dias diferentes', () => {
  assert.equal(N.chaveDoDia(new Date(2026, 11, 1, 23, 59, 59)), '2026-12-01');
  assert.equal(N.chaveDoDia(new Date(2026, 11, 2, 0, 0, 0)), '2026-12-02');
});

test('chaveDoDia rejeita data inválida', () => {
  assert.throws(() => N.chaveDoDia(new Date('não é data')), TypeError);
});

test('chaveValida aceita só datas que existem', () => {
  assert.equal(N.chaveValida('2026-12-01'), true);
  assert.equal(N.chaveValida('2028-02-29'), true);
  assert.equal(N.chaveValida('2026-02-29'), false);
  assert.equal(N.chaveValida('2026-13-01'), false);
  assert.equal(N.chaveValida('2026-12-1'), false);
  assert.equal(N.chaveValida(null), false);
});

test('adicionarDias atravessa fim de mês, de ano e ano bissexto', () => {
  assert.equal(N.adicionarDias('2026-12-31', 1), '2027-01-01');
  assert.equal(N.adicionarDias('2027-01-01', -1), '2026-12-31');
  assert.equal(N.adicionarDias('2028-02-28', 1), '2028-02-29');
  assert.equal(N.adicionarDias('2026-02-28', 1), '2026-03-01');
  assert.equal(N.adicionarDias('2026-12-01', 30), '2026-12-31');
});

test('adicionarMeses usa o último dia quando o mês é mais curto', () => {
  assert.equal(N.adicionarMeses('2026-06-30', -4), '2026-02-28');
  assert.equal(N.adicionarMeses('2026-12-01', -4), '2026-08-01');
  assert.equal(N.adicionarMeses('2026-01-31', 1), '2026-02-28');
  assert.equal(N.adicionarMeses('2026-11-15', 2), '2027-01-15');
});

test('diferencaEmDias conta dias de calendário', () => {
  assert.equal(N.diferencaEmDias('2026-11-30', '2026-12-01'), 1);
  assert.equal(N.diferencaEmDias('2026-12-01', '2026-11-30'), -1);
  assert.equal(N.diferencaEmDias('2026-01-01', '2027-01-01'), 365);
  assert.equal(N.diferencaEmDias('2028-01-01', '2029-01-01'), 366);
});

test('dia da semana e data por extenso em português', () => {
  assert.equal(N.diaDaSemana('2026-12-01'), 2); // terça
  assert.equal(N.diaDaSemana('2026-12-06'), 0); // domingo
  assert.equal(N.dataPorExtenso('2026-12-01'), 'terça-feira, 1º de dezembro de 2026');
  assert.equal(N.dataPorExtenso('2026-12-25', true), 'sexta-feira, 25 de dezembro');
  assert.equal(N.dataCurta('2026-03-07'), '07/03');
});

test('saudação conforme a hora local', () => {
  assert.equal(N.saudacao(6), 'Bom dia');
  assert.equal(N.saudacao(13), 'Boa tarde');
  assert.equal(N.saudacao(19), 'Boa noite');
  assert.equal(N.saudacao(2), 'Boa noite');
});

test('descreverMomento usa hoje/ontem no horário local', () => {
  const agora = new Date(2026, 11, 1, 21, 0);
  assert.equal(N.descreverMomento(new Date(2026, 11, 1, 8, 5).getTime(), agora), 'hoje, 08:05');
  assert.equal(N.descreverMomento(new Date(2026, 10, 30, 23, 50).getTime(), agora), 'ontem, 23:50');
  assert.equal(N.descreverMomento(new Date(2026, 10, 28, 14, 0).getTime(), agora), '28/11, 14:00');
});

test('nenhum arquivo do site usa toISOString() para saber o dia', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const pasta = path.join(__dirname, '..', 'js');
  for (const arquivo of fs.readdirSync(pasta)) {
    const codigo = fs.readFileSync(path.join(pasta, arquivo), 'utf8')
      .split('\n').filter((linha) => !/^\s*(\*|\/\/|\/\*)/.test(linha)).join('\n');
    assert.ok(!codigo.includes('toISOString('), arquivo + ' usa toISOString()');
  }
});
