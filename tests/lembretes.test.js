// Lembretes: água e treino (fora do cofre) e os lembretes pessoais (no cofre).
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/lembretes.js');

const em = (dia, hora) => new Date(dia + 'T' + hora + ':00'); // hora local do computador

function gerais(mudar) {
  const cfg = L.geraisPadrao();
  cfg.agua.ligado = true;
  cfg.agua.inicio = '08:00';
  cfg.agua.fim = '10:00';
  cfg.agua.intervalo = 60;
  cfg.treino.ligado = true;
  cfg.treino.hora = '18:00';
  if (mudar) mudar(cfg);
  return cfg;
}

test('normalizarGerais: padrão para lixo, corrige fim antes do início e intervalo estranho', () => {
  assert.deepEqual(L.normalizarGerais(null), L.geraisPadrao());
  const n = L.normalizarGerais({
    agua: { ligado: true, inicio: '21:00', fim: '07:00', intervalo: 7 },
    treino: { ligado: 'sim', hora: '25:00' },
    ultimos: { agua: 'x'.repeat(40), treino: '2026-12-03' }
  });
  assert.equal(n.agua.ligado, true);
  assert.equal(n.agua.inicio, '08:00');
  assert.equal(n.agua.fim, '22:00');
  assert.equal(n.agua.intervalo, 60);
  assert.equal(n.treino.ligado, false);
  assert.equal(n.treino.hora, '18:00');
  assert.equal(n.ultimos.agua, '');
  assert.equal(n.ultimos.treino, '2026-12-03');
});

test('horários da água vão do início ao fim no intervalo escolhido', () => {
  assert.deepEqual(L.horariosDaAgua({ inicio: '08:00', fim: '10:00', intervalo: 60 }), ['08:00', '09:00', '10:00']);
  assert.deepEqual(L.horariosDaAgua({ inicio: '08:00', fim: '09:30', intervalo: 45 }), ['08:00', '08:45', '09:30']);
});

test('água avisa uma vez por horário, dentro da tolerância de 20 minutos', () => {
  const cfg = gerais((c) => { c.treino.ligado = false; });
  const r1 = L.avisosGerais(cfg, em('2026-12-03', '09:05'));
  assert.deepEqual(r1.avisos.map((a) => a.tipo), ['agua']);
  assert.equal(r1.ultimos.agua, '2026-12-03 09:00');

  cfg.ultimos = r1.ultimos;
  assert.equal(L.avisosGerais(cfg, em('2026-12-03', '09:10')).avisos.length, 0); // não repete
  assert.equal(L.avisosGerais(cfg, em('2026-12-03', '09:25')).avisos.length, 0); // passou da hora
  assert.equal(L.avisosGerais(cfg, em('2026-12-03', '10:00')).avisos.length, 1); // próximo horário
  assert.equal(L.avisosGerais(cfg, em('2026-12-03', '07:59')).avisos.length, 0);
});

test('treino avisa uma vez por dia', () => {
  const cfg = gerais((c) => { c.agua.ligado = false; });
  const r = L.avisosGerais(cfg, em('2026-12-03', '18:02'));
  assert.equal(r.avisos.length, 1);
  assert.equal(r.avisos[0].titulo, 'Hora do treino');
  cfg.ultimos = r.ultimos;
  assert.equal(L.avisosGerais(cfg, em('2026-12-03', '18:10')).avisos.length, 0);
  assert.equal(L.avisosGerais(cfg, em('2026-12-04', '18:10')).avisos.length, 1);
});

test('avisos gerais não levam texto pessoal', () => {
  const r = L.avisosGerais(gerais(), em('2026-12-03', '08:00'));
  r.avisos.forEach((a) => {
    assert.ok(a.titulo.length > 0 && a.corpo.length > 0);
  });
  assert.equal(L.avisosGerais(L.geraisPadrao(), em('2026-12-03', '08:00')).avisos.length, 0); // desligados
});

test('próxima água', () => {
  assert.equal(L.proximaAgua(gerais(), em('2026-12-03', '08:30')), '09:00');
  assert.equal(L.proximaAgua(gerais(), em('2026-12-03', '10:30')), null);
  assert.equal(L.proximaAgua(L.geraisPadrao(), em('2026-12-03', '08:30')), null);
});

/* ---------------------------- pessoais ---------------------------- */

const ITENS = [
  { id: 'a', texto: 'Remédio', hora: '08:00', repetir: 'diario' },
  { id: 'b', texto: 'Reunião', hora: '14:00', repetir: 'uteis' },
  { id: 'c', texto: 'Feira', hora: '07:30', repetir: 'semana', diaSemana: 6 },
  { id: 'd', texto: 'Dentista', hora: '10:00', repetir: 'uma-vez', data: '2026-12-01' }
];

test('ocorreNoDia: diário, dias úteis, semanal e uma vez', () => {
  // 2026-12-01 é terça; 2026-12-05 é sábado
  assert.deepEqual(L.doDia(ITENS, '2026-12-01').map((i) => i.id), ['a', 'd', 'b']);
  assert.deepEqual(L.doDia(ITENS, '2026-12-05').map((i) => i.id), ['c', 'a']);
  assert.equal(L.ocorreNoDia(ITENS[0], 'lixo'), false);
});

test('devidos: só os que chegaram agora e ainda não avisaram', () => {
  const agora = em('2026-12-01', '10:05');
  assert.deepEqual(L.devidos(ITENS, [], '2026-12-01', agora).map((i) => i.id), ['d']);
  assert.deepEqual(L.devidos(ITENS, ['d'], '2026-12-01', agora), []);
  assert.deepEqual(L.devidos(ITENS, [], '2026-12-01', em('2026-12-01', '10:30')), []);
});

test('situação: depois, agora, passou, feito', () => {
  const item = ITENS[1];
  assert.equal(L.situacao(item, [], em('2026-12-01', '13:59')), 'depois');
  assert.equal(L.situacao(item, [], em('2026-12-01', '14:05')), 'agora');
  assert.equal(L.situacao(item, [], em('2026-12-01', '15:00')), 'passou');
  assert.equal(L.situacao(item, ['b'], em('2026-12-01', '13:00')), 'feito');
});

test('resumo da manhã toca uma vez, só se estiver ligado', () => {
  const cfg = { ligado: true, hora: '08:00' };
  assert.equal(L.resumoDevido(cfg, [], em('2026-12-01', '08:10')), true);
  assert.equal(L.resumoDevido(cfg, ['resumo'], em('2026-12-01', '08:10')), false);
  assert.equal(L.resumoDevido({ ligado: false, hora: '08:00' }, [], em('2026-12-01', '08:10')), false);
  assert.equal(L.resumoDevido(cfg, [], em('2026-12-01', '08:30')), false);
});

test('texto do resumo junta tarefas, datas, lembretes e água', () => {
  const estado = {
    tarefas: [{ coluna: 'hoje' }, { coluna: 'planejo', data: '2026-12-01' }, { coluna: 'feito' }],
    datas: [{ titulo: 'Fulano de Teste', data: '2000-12-01', tipo: 'aniversario', anual: true }],
    lembretes: { itens: ITENS },
    agua: { meta: 8 }
  };
  assert.equal(L.textoDoResumo(estado, '2026-12-01'),
    '2 tarefas para hoje · Aniversário: Fulano de Teste · 3 lembretes (o primeiro às 08:00) · meta de água: 8 copos');
  assert.equal(L.textoDoResumo({}, '2026-12-01'), 'Dia livre. Que tal escolher o foco do dia?');
});

test('podar apaga registros com mais de 14 dias e lembretes únicos antigos', () => {
  const l = {
    itens: [ITENS[0], { id: 'v', texto: 'Velho', hora: '09:00', repetir: 'uma-vez', data: '2026-11-01' }, ITENS[3]],
    avisados: { '2026-11-01': ['a'], '2026-12-01': ['a'] },
    feitos: { '2026-11-10': ['a'], '2026-11-25': ['a'] }
  };
  L.podar(l, '2026-12-03');
  assert.deepEqual(l.itens.map((i) => i.id), ['a', 'd']);
  assert.deepEqual(Object.keys(l.avisados), ['2026-12-01']);
  assert.deepEqual(Object.keys(l.feitos), ['2026-11-25']);
});

test('descrição da repetição', () => {
  assert.equal(L.descreverRepeticao({ repetir: 'semana', diaSemana: 1 }), 'Toda segunda');
  assert.equal(L.descreverRepeticao({ repetir: 'semana', diaSemana: 6 }), 'Todo sábado');
  assert.equal(L.descreverRepeticao({ repetir: 'uteis' }), 'Seg a sex');
  assert.equal(L.descreverRepeticao({ repetir: 'uma-vez', data: '2026-12-01' }), '1º de dezembro');
  assert.equal(L.descreverRepeticao({ repetir: '???' }), 'Todo dia');
});
