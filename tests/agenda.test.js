// Calendário até 2035, datas importantes, água, busca e vídeos dos exercícios.
process.env.TZ = 'America/Cuiaba';

const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../js/nucleo.js');
const EX = require('../js/exercicios.js');

test('janela do calendário: 4 meses inteiros, inclusive dias futuros, até dezembro de 2035', () => {
  const semanas = N.semanasDaJanela('2035-12', 4);
  const dias = semanas.flat().filter(Boolean);
  assert.equal(dias[0], '2035-09-01');
  assert.equal(dias[dias.length - 1], '2035-12-31');
  assert.equal(dias.length, 30 + 31 + 30 + 31);
  assert.ok(semanas.every((s) => s.length === 7));
  assert.equal(N.ANO_MAXIMO, 2035);
  assert.equal(N.ultimoDiaDoMes('2028-02'), '2028-02-29');
});

test('data importante anual se repete todo ano; a única aparece só no dia', () => {
  const aniversario = { titulo: 'Ana', data: '2012-03-15', anual: true, tipo: 'aniversario' };
  const consulta = { titulo: 'Dentista', data: '2026-12-10', anual: false, tipo: 'lembrete' };
  assert.ok(N.ocorreNoDia(aniversario, '2031-03-15'));
  assert.ok(!N.ocorreNoDia(aniversario, '2011-03-15'), 'não aparece antes da data original');
  assert.ok(N.ocorreNoDia(consulta, '2026-12-10'));
  assert.ok(!N.ocorreNoDia(consulta, '2027-12-10'));
  assert.deepEqual(N.datasDoDia([aniversario, consulta], '2026-03-15').map((d) => d.titulo), ['Ana']);
});

test('aniversário em 29/02 aparece em 28/02 nos anos que não são bissextos', () => {
  const bissexto = { titulo: 'Leo', data: '2008-02-29', anual: true, tipo: 'aniversario' };
  assert.ok(N.ocorreNoDia(bissexto, '2027-02-28'));
  assert.ok(N.ocorreNoDia(bissexto, '2028-02-29'));
  assert.ok(!N.ocorreNoDia(bissexto, '2028-02-28'));
});

test('próximas datas: ordem, "hoje/amanhã/em N dias" e idade no aniversário', () => {
  const datas = [
    { titulo: 'Ana', data: '2012-12-03', anual: true, tipo: 'aniversario' },
    { titulo: 'Prova', data: '2026-12-01', anual: false, tipo: 'evento' },
    { titulo: 'Velha', data: '2026-11-20', anual: false, tipo: 'evento' },
    { titulo: 'Longe', data: '2027-06-01', anual: false, tipo: 'evento' }
  ];
  const p = N.proximasDatas(datas, '2026-12-01', 30);
  assert.deepEqual(p.map((x) => x.item.titulo), ['Prova', 'Ana']);
  assert.equal(N.quandoAcontece(p[0].emDias), 'hoje');
  assert.equal(N.quandoAcontece(p[1].emDias), 'em 2 dias');
  assert.equal(p[1].anos, 14);
  assert.equal(N.proximaOcorrencia(datas[0], '2026-12-04'), '2027-12-03', 'depois do dia, vai para o ano seguinte');
});

test('água: sequência de dias batendo a meta', () => {
  const agua = { meta: 8, dias: { '2026-11-29': 8, '2026-11-30': 9, '2026-12-01': 3 } };
  assert.equal(N.sequenciaAgua(agua, '2026-12-01'), 2, 'hoje ainda aberto não quebra');
  agua.dias['2026-12-01'] = 8;
  assert.equal(N.sequenciaAgua(agua, '2026-12-01'), 3);
  assert.equal(N.sequenciaAgua({ meta: 8, dias: {} }, '2026-12-01'), 0);
});

test('busca rápida encontra sem ligar para acentos e maiúsculas', () => {
  const estado = {
    tarefas: [{ id: 't1', texto: 'Estudar matemática', coluna: 'hoje' }],
    notas: [{ id: 'n1', titulo: 'Compras', texto: 'pão, café e maçã' }],
    diario: { '2026-11-30': { aprendi: 'Aprendi sobre a Lua', nota: '' } },
    datas: [{ id: 'd1', titulo: 'Aniversário da Mãe', data: '1980-05-10', anual: true }],
    habitos: [{ id: 'h1', nome: 'Meditar', marcas: {} }],
    metas: [{ id: 'm1', titulo: 'Ler 12 livros', progresso: 25 }]
  };
  assert.deepEqual(N.buscar(estado, 'MATEMATICA').map((r) => r.tipo), ['tarefa']);
  assert.deepEqual(N.buscar(estado, 'maca').map((r) => r.id), ['n1']);
  assert.equal(N.buscar(estado, 'lua')[0].tipo, 'diario');
  assert.equal(N.buscar(estado, 'mae')[0].tipo, 'data');
  assert.equal(N.buscar(estado, 'medit')[0].tipo, 'habito');
  assert.equal(N.buscar(estado, 'livros')[0].tipo, 'meta');
  assert.deepEqual(N.buscar(estado, 'a'), [], 'termo curto não busca');
});

test('todo exercício tem vídeo do YouTube conferido', () => {
  for (const e of EX.EXERCICIOS) assert.match(e.video || '', /^[\w-]{11}$/, e.id + ' sem vídeo');
  assert.equal(new Set(EX.EXERCICIOS.map((e) => e.video)).size, EX.EXERCICIOS.length, 'vídeos repetidos');
});

test('todos os exercícios dão para fazer em casa (nenhum pede corrida ou espaço externo)', () => {
  const textos = EX.EXERCICIOS.map((e) => e.passos.join(' ')).join(' ');
  assert.ok(!/corra de um ponto|na rua\b|academia|barra fixa|halter/i.test(textos));
});
