// Cofre: entrada com usuário + PIN e dados criptografados (AES-GCM com chave PBKDF2).
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/cofre.js');

const RAPIDO = { iteracoes: 2000 }; // menos iterações só para o teste não demorar

test('usuário e PIN: regras de formato', () => {
  assert.equal(C.pinValido('1234'), true);
  assert.equal(C.pinValido('123456'), true);
  assert.equal(C.pinValido('123'), false);
  assert.equal(C.pinValido('1234567'), false);
  assert.equal(C.pinValido('12a4'), false);
  assert.equal(C.usuarioValido(' Luca '), true);
  assert.equal(C.usuarioValido('L'), false);
  assert.equal(C.normalizarUsuario('  LUCA  Silva '), 'luca silva');
});

test('criar e abrir: os dados voltam iguais e nada fica em texto claro', async () => {
  const estado = { config: { nome: 'Luca' }, diario: { '2026-12-01': { nota: 'segredo do dia' } } };
  const { registro } = await C.criar('Luca', '4821', estado, RAPIDO);
  assert.ok(C.registroValido(registro));
  const gravado = JSON.stringify(registro);
  assert.ok(!gravado.includes('segredo'), 'o texto não pode aparecer gravado');
  assert.ok(!gravado.includes('4821') && !/luca/i.test(gravado), 'usuário e PIN não são gravados');
  const aberto = await C.abrir(registro, 'luca', '4821');
  assert.deepEqual(aberto.estado, estado);
});

test('PIN ou usuário errado não abre', async () => {
  const { registro } = await C.criar('Luca', '4821', { a: 1 }, RAPIDO);
  await assert.rejects(C.abrir(registro, 'Luca', '4822'), (e) => e.codigo === 'credenciais');
  await assert.rejects(C.abrir(registro, 'Lucas', '4821'), (e) => e.codigo === 'credenciais');
});

test('regravar troca o IV a cada gravação e continua abrindo', async () => {
  const { registro, sessao } = await C.criar('Luca', '123456', { n: 1 }, RAPIDO);
  const novo = await C.regravar(sessao, { n: 2 });
  assert.notEqual(novo.iv, registro.iv);
  assert.equal(novo.sal, registro.sal);
  assert.deepEqual((await C.abrir(novo, 'Luca', '123456')).estado, { n: 2 });
});

test('dados adulterados são recusados', async () => {
  const { registro } = await C.criar('Luca', '4821', { a: 1 }, RAPIDO);
  const bytes = Buffer.from(registro.dados, 'base64');
  bytes[0] ^= 1;
  await assert.rejects(C.abrir(Object.assign({}, registro, { dados: bytes.toString('base64') }), 'Luca', '4821'));
  await assert.rejects(C.abrir({ versao: 1 }, 'Luca', '4821'), (e) => e.codigo === 'danificado');
});

test('criar recusa PIN ou usuário fora do formato', async () => {
  await assert.rejects(C.criar('Luca', '12', {}, RAPIDO), /PIN/);
  await assert.rejects(C.criar('x', '1234', {}, RAPIDO), /usuário/);
});

test('backup protegido: só abre com o mesmo usuário e PIN', async () => {
  const p = await C.protegerTexto('Luca', '4821', '{"app":"painel-da-vida"}', RAPIDO);
  assert.equal(await C.abrirTexto(p, 'Luca', '4821'), '{"app":"painel-da-vida"}');
  await assert.rejects(C.abrirTexto(p, 'Luca', '0000'), (e) => e.codigo === 'credenciais');
});

test('a chave padrão usa 600 mil iterações', () => {
  assert.equal(C.ITERACOES, 600000);
});

test('espera cresce depois de 5 erros seguidos, até 15 minutos', () => {
  assert.equal(C.esperaAposFalhas(4), 0);
  assert.equal(C.esperaAposFalhas(5), 30000);
  assert.equal(C.esperaAposFalhas(6), 60000);
  assert.equal(C.esperaAposFalhas(20), 15 * 60 * 1000);
});
