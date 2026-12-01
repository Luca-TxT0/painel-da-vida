// Progressão do treino e biblioteca de exercícios.
const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../js/nucleo.js');
const EX = require('../js/exercicios.js');

function avaliar(inicio, ...avaliacoes) {
  return avaliacoes.reduce((p, a) => N.aplicarAvaliacao(p, a), inicio);
}

test('dois "fácil" seguidos sobem um nível e zeram a contagem', () => {
  const r = avaliar({ nivel: 'iniciante', faceisSeguidos: 0 }, 'facil', 'facil');
  assert.equal(r.nivel, 'intermediario');
  assert.equal(r.faceisSeguidos, 0);
  assert.equal(r.mudanca, 'subiu');
});

test('um "fácil" sozinho não sobe', () => {
  const r = avaliar({ nivel: 'iniciante', faceisSeguidos: 0 }, 'facil');
  assert.equal(r.nivel, 'iniciante');
  assert.equal(r.faceisSeguidos, 1);
  assert.equal(r.mudanca, null);
});

test('"ok" no meio interrompe a sequência de "fácil"', () => {
  const r = avaliar({ nivel: 'iniciante', faceisSeguidos: 0 }, 'facil', 'ok', 'facil');
  assert.equal(r.nivel, 'iniciante');
  assert.equal(r.faceisSeguidos, 1);
});

test('um "difícil" desce um nível', () => {
  const r = avaliar({ nivel: 'avancado', faceisSeguidos: 1 }, 'dificil');
  assert.equal(r.nivel, 'intermediario');
  assert.equal(r.faceisSeguidos, 0);
  assert.equal(r.mudanca, 'desceu');
});

test('limites: não passa do avançado nem fica abaixo do iniciante', () => {
  assert.equal(avaliar({ nivel: 'avancado' }, 'facil', 'facil').nivel, 'avancado');
  const baixo = avaliar({ nivel: 'iniciante' }, 'dificil');
  assert.equal(baixo.nivel, 'iniciante');
  assert.equal(baixo.mudanca, null);
});

test('caminho completo: sobe duas vezes e desce uma', () => {
  const r = avaliar({ nivel: 'iniciante' }, 'facil', 'facil', 'facil', 'facil', 'dificil');
  assert.equal(r.nivel, 'intermediario');
});

test('nível inválido vira iniciante', () => {
  assert.equal(N.aplicarAvaliacao({ nivel: 'ninja' }, 'ok').nivel, 'iniciante');
});

test('biblioteca: pelo menos 30 exercícios sem equipamento, todos completos', () => {
  const semEquipamento = EX.EXERCICIOS.filter((e) => e.grupo !== 'basquete');
  assert.ok(semEquipamento.length >= 30, 'tem ' + semEquipamento.length);
  for (const e of EX.EXERCICIOS) {
    for (const campo of ['nome', 'musculos', 'erro', 'facil', 'dificil']) assert.ok(e[campo], e.id + ' sem ' + campo);
    assert.equal(e.passos.length, 3, e.id + ' precisa de 3 passos');
    assert.equal(e.dose.valores.length, 3, e.id + ' precisa de dose para os 3 níveis');
    assert.ok(e.dose.valores.every((v) => v > 0), e.id + ' com dose inválida');
  }
  assert.equal(new Set(EX.EXERCICIOS.map((e) => e.id)).size, EX.EXERCICIOS.length);
});

test('nenhum texto do treino fala de calorias ou de peso corporal', () => {
  const textos = JSON.stringify(EX.EXERCICIOS) + JSON.stringify(EX.PLANO);
  assert.ok(!/caloria|emagre|perder peso|quilos|kcal/i.test(textos));
});

test('a semana segue o plano pedido', () => {
  const titulos = [0, 1, 2, 3, 4, 5, 6].map((d) => EX.montarTreino(d, 'iniciante').titulo);
  assert.deepEqual(titulos, [
    'Descanso e alongamento',
    'Força: pernas e core',
    'Mobilidade e caminhada',
    'Força: empurrar e costas',
    'Cardio de baixo impacto',
    'Corpo inteiro',
    'Treino livre ou basquete'
  ]);
});

test('todo treino tem aquecimento, parte principal e volta à calma, em todos os níveis', () => {
  for (let d = 0; d < 7; d++) {
    for (const nivel of EX.NIVEIS) {
      for (const opcao of ['livre', 'basquete']) {
        const t = EX.montarTreino(d, nivel, opcao);
        assert.deepEqual(t.blocos.map((b) => b.id), ['aquecimento', 'principal', 'volta']);
        t.blocos.forEach((b) => assert.ok(b.itens.length > 0 && b.itens.every((i) => i.exercicio), `dia ${d} ${b.id}`));
        assert.ok(t.etapas.length > 0 && t.etapas.every((e) => e.segundos > 0));
      }
    }
  }
});

test('sábado oferece treino livre ou basquete (drible, agilidade e arremesso)', () => {
  const basquete = EX.montarTreino(6, 'iniciante', 'basquete');
  const ids = basquete.blocos[1].itens.map((i) => i.exercicio.id);
  assert.ok(ids.includes('drible-parado'));
  assert.ok(ids.includes('defesa-lateral'));
  assert.ok(ids.includes('arremesso-forma'));
  assert.equal(EX.montarTreino(6, 'iniciante', 'livre').opcao, 'livre');
});

test('o nível muda as doses e o cronômetro', () => {
  const ini = EX.montarTreino(1, 'iniciante');
  const ava = EX.montarTreino(1, 'avancado');
  assert.equal(EX.textoDose(EX.porId('agachamento'), 'iniciante'), '10 repetições');
  assert.equal(EX.textoDose(EX.porId('agachamento'), 'avancado'), '20 repetições');
  assert.equal(EX.textoDose(EX.porId('prancha-lateral'), 'iniciante'), '15 s por lado');
  assert.ok(ava.duracaoMin > ini.duracaoMin);
  assert.equal(ini.voltas, 2);
  assert.equal(ava.voltas, 3);
});
