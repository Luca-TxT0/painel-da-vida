// Virada do dia: tarefas de hoje não concluídas continuam no dia seguinte como "de ontem".
process.env.TZ = 'America/Cuiaba';

const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../js/nucleo.js');

function tarefa(texto, coluna, dia, extra) {
  return N.criarTarefa(texto, coluna, dia, Object.assign({ id: texto.replace(/\W+/g, '-') }, extra));
}

test('tarefa de hoje não concluída continua no dia seguinte com o rótulo "de ontem"', () => {
  const ontem = '2026-11-30';
  const hoje = '2026-12-01';
  const lista = [tarefa('estudar matemática', 'hoje', ontem)];
  const r = N.aplicarViradaDoDia(lista, hoje);
  const emHoje = N.tarefasDaColuna(r.tarefas, 'hoje', hoje);
  assert.equal(emHoje.length, 1, 'a tarefa não pode sumir');
  assert.equal(N.rotuloAtraso(emHoje[0], hoje), 'de ontem');
});

test('tarefa de vários dias atrás mostra a data de origem', () => {
  const t = tarefa('ligar para a avó', 'hoje', '2026-11-27');
  assert.equal(N.rotuloAtraso(t, '2026-12-01'), 'de 27/11');
  assert.equal(N.rotuloAtraso(tarefa('nova', 'hoje', '2026-12-01'), '2026-12-01'), '');
});

test('as tarefas que vêm de dias anteriores aparecem no topo de "Vou fazer hoje"', () => {
  const lista = [tarefa('nova', 'hoje', '2026-12-01'), tarefa('antiga', 'hoje', '2026-11-29')];
  const ordem = N.tarefasDaColuna(lista, 'hoje', '2026-12-01').map((t) => t.texto);
  assert.deepEqual(ordem, ['antiga', 'nova']);
});

test('"Fiz" mostra só o que foi concluído hoje; o resto fica no histórico', () => {
  const lista = [tarefa('feita ontem', 'fiz', '2026-11-30'), tarefa('feita hoje', 'fiz', '2026-12-01')];
  const fiz = N.tarefasDaColuna(lista, 'fiz', '2026-12-01').map((t) => t.texto);
  assert.deepEqual(fiz, ['feita hoje']);
  const ontem = N.atividadesDoDia({ tarefas: lista }, '2026-11-30');
  assert.equal(ontem.tarefas.length, 1);
});

test('plano com data que chegou vai para "Vou fazer hoje"; os outros ficam em "Planejo"', () => {
  const lista = [
    tarefa('consulta', 'planejo', '2026-11-20', { data: '2026-12-01' }),
    tarefa('viagem', 'planejo', '2026-11-20', { data: '2026-12-20' }),
    tarefa('algum dia', 'planejo', '2026-11-20')
  ];
  const r = N.aplicarViradaDoDia(lista, '2026-12-01');
  assert.equal(r.mudou, true);
  assert.deepEqual(N.tarefasDaColuna(r.tarefas, 'hoje', '2026-12-01').map((t) => t.texto), ['consulta']);
  assert.deepEqual(N.tarefasDaColuna(r.tarefas, 'planejo', '2026-12-01').map((t) => t.texto), ['viagem', 'algum dia']);
  assert.equal(N.aplicarViradaDoDia(r.tarefas, '2026-12-01').mudou, false, 'aplicar de novo não muda nada');
});

test('plano esquecido (data passada) chega a "hoje" marcado como "de ontem"', () => {
  const lista = [tarefa('pagar conta', 'planejo', '2026-11-20', { data: '2026-11-30' })];
  const r = N.aplicarViradaDoDia(lista, '2026-12-01');
  assert.equal(r.tarefas[0].coluna, 'hoje');
  assert.equal(N.rotuloAtraso(r.tarefas[0], '2026-12-01'), 'de ontem');
});

test('concluir e desmarcar devolve a tarefa à coluna de origem, mantendo o "de ontem"', () => {
  const t = tarefa('ler capítulo', 'hoje', '2026-11-30');
  const feita = N.alternarConclusao(t, '2026-12-01');
  assert.equal(feita.coluna, 'fiz');
  assert.equal(feita.concluidaEm, '2026-12-01');
  const desfeita = N.alternarConclusao(feita, '2026-12-01');
  assert.equal(desfeita.coluna, 'hoje');
  assert.equal(desfeita.concluidaEm, null);
  assert.equal(N.rotuloAtraso(desfeita, '2026-12-01'), 'de ontem');
});

test('mover para "Planejo" apaga data já vencida (senão voltaria sozinha para hoje)', () => {
  const t = tarefa('consulta', 'planejo', '2026-11-20', { data: '2026-12-01' });
  const emHoje = N.aplicarViradaDoDia([t], '2026-12-01').tarefas[0];
  const devolvida = N.moverTarefa(emHoje, 'planejo', '2026-12-01');
  assert.equal(devolvida.data, null);
  assert.equal(N.aplicarViradaDoDia([devolvida], '2026-12-02').mudou, false);
});

test('criarTarefa limpa espaços e recusa texto vazio', () => {
  assert.equal(N.criarTarefa('   ', 'hoje', '2026-12-01'), null);
  assert.equal(N.criarTarefa('  ler   um   livro ', 'hoje', '2026-12-01').texto, 'ler um livro');
});
