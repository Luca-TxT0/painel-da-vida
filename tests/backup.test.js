// Armazenamento: migração de esquema, validação de backup e tolerância a falhas.
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../js/armazenamento.js');

function armazenamentoFalso(inicial) {
  const dados = Object.assign({}, inicial);
  return {
    dados,
    getItem: (k) => (Object.prototype.hasOwnProperty.call(dados, k) ? dados[k] : null),
    setItem: (k, v) => { dados[k] = String(v); },
    removeItem: (k) => { delete dados[k]; }
  };
}

function backupDe(dados) {
  return JSON.stringify({ app: 'painel-da-vida', formatoBackup: 1, exportadoEm: 1764633600000, versaoEsquema: dados.versaoEsquema, dados });
}

test('a chave é versionada', () => {
  assert.equal(A.CHAVE, 'painel.v1');
  assert.equal(A.estadoPadrao().versaoEsquema, A.VERSAO_ESQUEMA);
});

test('migração: dados sem versão (esquema 0) viram esquema atual com padrões preenchidos', () => {
  const antigo = { config: { nome: 'Ana' }, tarefas: [{ texto: 'ler', coluna: 'hoje', dia: '2026-11-30' }] };
  const e = A.prepararEstado(antigo);
  assert.equal(e.versaoEsquema, A.VERSAO_ESQUEMA);
  assert.equal(e.config.nome, 'Ana');
  assert.equal(e.config.tema, 'claro');
  assert.equal(e.tarefas.length, 1);
  assert.ok(e.tarefas[0].id, 'ganha um id');
  assert.deepEqual(e.habitos, []);
});

test('migração 1 -> 2 -> 3 -> 4: dados da primeira versão ganham datas, anotações, água, bloqueio, lembretes, basquete e assistente', () => {
  const v1 = { versaoEsquema: 1, config: { nome: 'Luca', tema: 'escuro' }, tarefas: [], diario: { '2026-12-01': { aprendi: 'x', nota: '' } } };
  const e = A.prepararEstado(v1);
  assert.equal(e.versaoEsquema, 4);
  assert.deepEqual(e.lembretes, { itens: [], resumo: { ligado: false, hora: '08:00' }, avisados: {}, feitos: {} });
  assert.deepEqual(e.basquete, { time: null, trocas: {}, quiz: {}, arremesso: { recorde: 0, dias: {} } });
  assert.equal(e.assistente.provedor, 'groq');
  assert.deepEqual(e.assistente.chaves, { groq: '', gemini: '' });
  assert.deepEqual(e.assistente.modelos, { groq: '', gemini: '' });
  assert.equal(e.assistente.trocar, true, 'a troca automática já vem ligada');
  assert.equal(e.assistente.lerDiario, false, 'o diário fica fora da IA até você ligar');
  assert.deepEqual(e.datas, []);
  assert.deepEqual(e.notas, []);
  assert.deepEqual(e.agua, { meta: 8, dias: {} });
  assert.equal(e.config.bloqueioMin, 10);
  assert.equal(e.config.tema, 'escuro');
  assert.equal(e.diario['2026-12-01'].humor, null);
});

// Chaves falsas, só com o formato certo (nenhuma chave de verdade nos testes).
const CHAVE_GROQ = 'gsk_' + 'a'.repeat(40);
const CHAVE_GEMINI = 'AQ.' + 'b'.repeat(40);

test('migração 3 -> 4: a chave única vira a chave do serviço que estava escolhido', () => {
  const v3 = {
    versaoEsquema: 3,
    assistente: { provedor: 'gemini', chave: CHAVE_GEMINI, modelo: 'gemini-3.5-flash', estilo: 'curto', memorias: [{ texto: 'gosta de NBA' }] }
  };
  const e = A.prepararEstado(v3);
  assert.equal(e.versaoEsquema, 4);
  assert.equal(e.assistente.provedor, 'gemini');
  assert.deepEqual(e.assistente.chaves, { groq: '', gemini: CHAVE_GEMINI });
  assert.deepEqual(e.assistente.modelos, { groq: '', gemini: 'gemini-3.5-flash' });
  assert.equal(e.assistente.trocar, true);
  assert.equal(e.assistente.estilo, 'curto');
  assert.equal(e.assistente.memorias[0].texto, 'gosta de NBA');
  assert.equal('chave' in e.assistente, false, 'o campo antigo some');
  assert.equal('modelo' in e.assistente, false);

  const semChave = A.prepararEstado({ versaoEsquema: 3, assistente: { provedor: 'groq', chave: '', modelo: '' } });
  assert.deepEqual(semChave.assistente.chaves, { groq: '', gemini: '' });
});

test('assistente: duas chaves, chave inválida descartada e a primeira IA sempre com chave', () => {
  const e = A.normalizar({
    assistente: {
      provedor: 'groq',
      chaves: { groq: 'curta', gemini: CHAVE_GEMINI, outra: CHAVE_GROQ },
      modelos: { groq: 'llama-3.3-70b-versatile', gemini: 'gemini 3 <script>' },
      trocar: false
    }
  });
  assert.deepEqual(e.assistente.chaves, { groq: '', gemini: CHAVE_GEMINI }, 'só groq e gemini, e só chaves com formato válido');
  assert.equal(e.assistente.modelos.groq, '', 'sem chave, sem modelo');
  assert.equal(e.assistente.modelos.gemini, '', 'modelo com caracteres estranhos é descartado');
  assert.equal(e.assistente.provedor, 'gemini', 'o Groq ficou sem chave: o Gemini passa a ser o primeiro');
  assert.equal(e.assistente.trocar, false);

  const duas = A.normalizar({ assistente: { provedor: 'gemini', chaves: { groq: CHAVE_GROQ, gemini: CHAVE_GEMINI }, modelos: { groq: 'openai/gpt-oss-120b', gemini: 'gemini-3.5-flash' } } });
  assert.equal(duas.assistente.provedor, 'gemini');
  assert.equal(duas.assistente.modelos.groq, 'openai/gpt-oss-120b');
  assert.equal(duas.assistente.trocar, true);
});

test('datas, anotações e água inválidas são descartadas', () => {
  const e = A.normalizar({
    datas: [{ titulo: 'ok', data: '2026-12-25', tipo: 'evento' }, { titulo: '', data: '2026-12-25' }, { titulo: 'data ruim', data: '2026-02-30' }],
    notas: [{ titulo: '', texto: '   ' }, { titulo: 'Nota', texto: 'abc' }],
    agua: { meta: 99, dias: { '2026-12-01': 3, lixo: 4, '2026-12-02': -1 } },
    config: { bloqueioMin: 7 }
  });
  assert.equal(e.datas.length, 1);
  assert.equal(e.datas[0].anual, false);
  assert.equal(e.notas.length, 1);
  assert.equal(e.agua.meta, 20);
  assert.deepEqual(e.agua.dias, { '2026-12-01': 3 });
  assert.equal(e.config.bloqueioMin, 10);
});

test('migração aplica os passos em sequência até a versão alvo', () => {
  const passos = [];
  const migracoes = {
    0: (d) => { passos.push('0->1'); return Object.assign({}, d, { a: 1 }); },
    1: (d) => { passos.push('1->2'); return Object.assign({}, d, { b: d.a + 1 }); },
    2: (d) => { passos.push('2->3'); return Object.assign({}, d, { c: d.b + 1 }); }
  };
  const r = A.migrar({}, { versaoAlvo: 3, migracoes });
  assert.deepEqual(passos, ['0->1', '1->2', '2->3']);
  assert.equal(r.versaoEsquema, 3);
  assert.equal(r.c, 3);
  const meio = A.migrar({ versaoEsquema: 2, b: 10 }, { versaoAlvo: 3, migracoes });
  assert.equal(meio.c, 11);
});

test('migração recusa versão do futuro e falta de passo', () => {
  assert.throws(() => A.migrar({ versaoEsquema: 99 }), (e) => e.codigo === 'versao-futura');
  assert.throws(() => A.migrar({ versaoEsquema: 1 }, { versaoAlvo: 3, migracoes: {} }), (e) => e.codigo === 'migracao');
  assert.throws(() => A.migrar([]), (e) => e.codigo === 'formato');
  assert.throws(() => A.migrar({ versaoEsquema: '1' }), (e) => e.codigo === 'formato');
});

test('backup válido: exporta e importa de volta sem perder dados', () => {
  const e = A.estadoPadrao();
  e.config.nome = 'Luca';
  e.tarefas.push({ id: 't-1', texto: 'estudar', coluna: 'fiz', criadaEm: '2026-12-01', dia: '2026-12-01', data: null, concluidaEm: '2026-12-01', origem: 'hoje', veioDoPlano: false });
  e.habitos.push({ id: 'h-1', nome: 'ler', criadoEm: '2026-11-01', marcas: { '2026-12-01': true } });
  e.diario['2026-12-01'] = { aprendi: 'algo novo', nota: 'dia bom', humor: 4 };
  e.metas.push({ id: 'm-1', titulo: 'correr 5 km', progresso: 40, criadaEm: '2026-11-01' });
  e.datas.push({ id: 'd-1', titulo: 'Aniversário da Ana', data: '2012-03-15', tipo: 'aniversario', anual: true });
  e.notas.push({ id: 'n-1', titulo: 'Ideias', texto: 'linha 1\nlinha 2', fixada: true, atualizadaEm: 1764633600000 });
  e.agua.dias['2026-12-01'] = 6;
  const texto = JSON.stringify(A.criarBackup(e, 1764633600000));
  const r = A.validarBackup(texto);
  assert.equal(r.ok, true);
  assert.deepEqual(r.estado, e);
  assert.equal(r.resumo.tarefas, 1);
  assert.equal(r.resumo.diasDeDiario, 1);
  assert.equal(r.exportadoEm, 1764633600000);
  assert.equal(r.ignorados, 0);
});

test('backup inválido é recusado com mensagem clara', () => {
  assert.equal(A.validarBackup('').ok, false);
  assert.match(A.validarBackup('{ isso não é json').erro, /JSON/);
  assert.match(A.validarBackup(JSON.stringify({ app: 'outro-app', dados: {} })).erro, /não é um backup/);
  assert.match(A.validarBackup(JSON.stringify({ app: 'painel-da-vida' })).erro, /dados/);
  assert.match(A.validarBackup(backupDe({ tarefas: 'texto' })).erro, /tarefas/);
  assert.match(A.validarBackup(backupDe({ versaoEsquema: 7 })).erro, /versão mais nova/);
  assert.match(A.validarBackup('x'.repeat(A.TAMANHO_MAXIMO_BACKUP + 1)).erro, /grande demais/);
});

test('itens danificados dentro de um backup válido são descartados e contados', () => {
  const r = A.validarBackup(backupDe({
    versaoEsquema: 1,
    tarefas: [{ texto: 'boa', coluna: 'hoje', dia: '2026-12-01' }, { texto: '', coluna: 'hoje' }, { texto: 'coluna errada', coluna: 'lixo' }, 42],
    habitos: [{ nome: 'ler', marcas: { '2026-12-01': true, 'data-ruim': true } }],
    metas: [{ titulo: 'meta', progresso: 250 }],
    diario: { '2026-12-01': { aprendi: 'x', nota: '' }, 'ontem': { aprendi: 'y' } },
    noticias: { lidas: {}, salvas: [{ titulo: 'golpe', link: 'javascript:alert(1)' }] }
  }));
  assert.equal(r.ok, true);
  assert.equal(r.estado.tarefas.length, 1);
  assert.deepEqual(Object.keys(r.estado.habitos[0].marcas), ['2026-12-01']);
  assert.equal(r.estado.metas[0].progresso, 100);
  assert.deepEqual(Object.keys(r.estado.diario), ['2026-12-01']);
  assert.equal(r.estado.noticias.salvas.length, 0, 'link javascript: não entra');
  assert.ok(r.ignorados >= 5);
});

test('carregar: armazenamento vazio começa do zero', () => {
  const r = A.carregar(armazenamentoFalso());
  assert.equal(r.situacao, 'novo');
  assert.deepEqual(r.estado, A.estadoPadrao());
});

test('carregar: JSON corrompido não quebra e guarda uma cópia do que estava lá', () => {
  const s = armazenamentoFalso({ 'painel.v1': '{quebrado' });
  const r = A.carregar(s);
  assert.equal(r.situacao, 'corrompido');
  assert.equal(s.dados['painel.v1.copia-corrompida'], '{quebrado');
});

test('carregar: dados de versão futura bloqueiam a gravação (para não estragar)', () => {
  const r = A.carregar(armazenamentoFalso({ 'painel.v1': JSON.stringify({ versaoEsquema: 5 }) }));
  assert.equal(r.situacao, 'versao-futura');
  assert.equal(r.bloquearGravacao, true);
});

test('carregar e salvar sobrevivem a um localStorage que lança erro', () => {
  const quebrado = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('QuotaExceededError'); },
    removeItem() { throw new Error('SecurityError'); }
  };
  assert.equal(A.carregar(quebrado).situacao, 'indisponivel');
  assert.equal(A.salvar(quebrado, A.estadoPadrao()), false);
  assert.equal(A.apagarTudo(quebrado), false);
});

test('salvar e carregar de volta mantém tudo', () => {
  const s = armazenamentoFalso();
  const e = A.estadoPadrao();
  e.config.tema = 'escuro';
  e.ideias.trocas['2026-12-01'] = 2;
  assert.equal(A.salvar(s, e), true);
  const r = A.carregar(s);
  assert.equal(r.situacao, 'ok');
  assert.deepEqual(r.estado, e);
});

test('apagarTudo remove os dados e as cópias de segurança', () => {
  const s = armazenamentoFalso({ 'painel.v1': '{}', 'painel.v1.antes-da-importacao': '{}', 'painel.v1.copia-corrompida': 'x', 'outra.chave': 'fica' });
  assert.equal(A.apagarTudo(s), true);
  assert.deepEqual(Object.keys(s.dados), ['outra.chave']);
});
