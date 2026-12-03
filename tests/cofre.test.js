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
  assert.deepEqual(novo.pin, registro.pin);
  assert.deepEqual(novo.recuperacao, registro.recuperacao);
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

test('código de recuperação: formato, e o cofre abre com ele', async () => {
  const estado = { diario: { '2026-12-02': { nota: 'abre com o código' } } };
  const { registro, codigoRecuperacao } = await C.criar('Luca', '4821', estado, RAPIDO);
  assert.match(codigoRecuperacao, /^[A-HJ-NP-Z2-9]{5}(-[A-HJ-NP-Z2-9]{5}){3}$/);
  assert.ok(!JSON.stringify(registro).includes(codigoRecuperacao.replace(/-/g, '')), 'o código não é gravado');
  // Aceita minúsculas, espaços e sem traços.
  const digitado = codigoRecuperacao.toLowerCase().replace(/-/g, ' ');
  const aberto = await C.abrirComCodigo(registro, digitado);
  assert.deepEqual(aberto.estado, estado);
  await assert.rejects(C.abrirComCodigo(registro, 'AAAAA-AAAAA-AAAAA-AAAAA'), (e) => e.codigo === 'credenciais');
  await assert.rejects(C.abrirComCodigo(registro, 'curto'), (e) => e.codigo === 'credenciais');
});

test('esqueci o PIN: com o código, define usuário e PIN novos sem perder nada', async () => {
  const estado = { metas: [{ id: 'm1', titulo: 'Correr 5 km' }] };
  const { registro, codigoRecuperacao } = await C.criar('Luca', '4821', estado, RAPIDO);
  const { sessao } = await C.abrirComCodigo(registro, codigoRecuperacao);
  const novo = await C.definirAcesso(sessao, 'Luca', '739215', RAPIDO);
  await assert.rejects(C.abrir(novo, 'Luca', '4821'), (e) => e.codigo === 'credenciais');
  assert.deepEqual((await C.abrir(novo, 'luca', '739215')).estado, estado);
  // O mesmo código continua valendo depois da troca de PIN.
  assert.deepEqual((await C.abrirComCodigo(novo, codigoRecuperacao)).estado, estado);
});

test('código novo: o antigo para de funcionar', async () => {
  const { registro, sessao, codigoRecuperacao } = await C.criar('Luca', '4821', { a: 1 }, RAPIDO);
  const { registro: novo, codigo } = await C.novoCodigoDeRecuperacao(sessao, RAPIDO);
  assert.notEqual(codigo, codigoRecuperacao);
  await assert.rejects(C.abrirComCodigo(novo, codigoRecuperacao), (e) => e.codigo === 'credenciais');
  assert.deepEqual((await C.abrirComCodigo(novo, codigo)).estado, { a: 1 });
  assert.deepEqual((await C.abrir(novo, 'Luca', '4821')).estado, { a: 1 });
  assert.ok(registro);
});

test('cofre antigo (versão 1) ainda abre e avisa que precisa ser convertido', async () => {
  const p = await C.protegerTexto('Luca', '4821', JSON.stringify({ velho: true }), RAPIDO);
  const antigo = Object.assign({ versao: 1 }, p);
  assert.ok(C.registroValido(antigo));
  assert.equal(C.temRecuperacao(antigo), false);
  const aberto = await C.abrir(antigo, 'Luca', '4821');
  assert.equal(aberto.antigo, true);
  assert.deepEqual(aberto.estado, { velho: true });
  await assert.rejects(C.abrirComCodigo(antigo, 'ABCDE-FGHJK-LMNPQ-RSTUV'), (e) => e.codigo === 'sem-recuperacao');
});

test('backup protegido novo: abre no mesmo cofre, com usuário + PIN ou com o código', async () => {
  const texto = '{"app":"painel-da-vida","dados":{}}';
  const { sessao, codigoRecuperacao } = await C.criar('Luca', '4821', {}, RAPIDO);
  const pacote = JSON.parse(JSON.stringify(await C.protegerBackup(sessao, texto)));
  assert.ok(!JSON.stringify(pacote).includes('painel-da-vida'));
  assert.equal(await C.abrirBackup(pacote, { sessao }), texto);
  // Em outro aparelho, com outro cofre:
  const { sessao: outra } = await C.criar('Outra', '582913', {}, RAPIDO);
  assert.equal(await C.abrirBackup(pacote, { sessao: outra, usuario: 'Luca', pin: '4821' }), texto);
  assert.equal(await C.abrirBackup(pacote, { sessao: outra, usuario: 'outra', pin: '582913', codigo: codigoRecuperacao }), texto);
  await assert.rejects(C.abrirBackup(pacote, { sessao: outra, usuario: 'outra', pin: '582913' }), (e) => e.codigo === 'credenciais');
  // Formato antigo (2) continua abrindo com usuário + PIN.
  const velho = await C.protegerTexto('Luca', '4821', texto, RAPIDO);
  assert.equal(await C.abrirBackup(velho, { usuario: 'Luca', pin: '4821' }), texto);
});

test('duas abas: a outra aba lê o registro novo com a mesma chave e não desfaz a troca de PIN', async () => {
  const { registro, sessao } = await C.criar('Luca', '4821', { n: 1 }, RAPIDO);
  // A aba B abre o mesmo cofre.
  const abaB = (await C.abrir(registro, 'Luca', '4821')).sessao;
  // A aba A troca o PIN e grava.
  const comPinNovo = await C.definirAcesso(sessao, 'Luca', '739215', RAPIDO);
  // A aba B recebe o registro novo, lê com a própria chave e adota as fechaduras.
  assert.deepEqual(await C.lerComSessao(abaB, comPinNovo), { n: 1 });
  abaB.registro = comPinNovo;
  const gravadoPelaB = await C.regravar(abaB, { n: 2 });
  assert.deepEqual((await C.abrir(gravadoPelaB, 'Luca', '739215')).estado, { n: 2 });
  await assert.rejects(C.abrir(gravadoPelaB, 'Luca', '4821'), (e) => e.codigo === 'credenciais');
  // Um cofre diferente não abre com a chave desta sessão.
  const outro = await C.criar('Outra', '582913', {}, RAPIDO);
  await assert.rejects(C.lerComSessao(abaB, outro.registro), (e) => e.codigo === 'outro-cofre');
});

test('conferirPin confere com o que está gravado', async () => {
  const { registro } = await C.criar('Luca', '4821', {}, RAPIDO);
  assert.equal(await C.conferirPin(registro, 'luca', '4821'), true);
  assert.equal(await C.conferirPin(registro, 'luca', '4822'), false);
  assert.equal(await C.conferirPin(registro, 'luca', 'abc'), false);
  const antigo = Object.assign({ versao: 1 }, await C.protegerTexto('Luca', '4821', '{}', RAPIDO));
  assert.equal(await C.conferirPin(antigo, 'Luca', '4821'), true);
  assert.equal(await C.conferirPin(antigo, 'Luca', '0000'), false);
});

test('PINs fáceis de adivinhar são reconhecidos', () => {
  ['0000', '1111', '999999', '1234', '4567', '7890', '9876', '3210', '123456', '654321', '1212', '4545',
    '123123', '121212', '112233', '1990', '2008', '2580', '147258'].forEach((pin) => {
    assert.ok(C.pinFraco(pin), pin + ' deveria ser fraco');
  });
  ['4821', '739215', '5093', '82615', '1949', '2036', '3172'].forEach((pin) => {
    assert.equal(C.motivoPinFraco(pin), null, pin + ' deveria ser aceito');
  });
});

/* ---------------- trava da digital (segredo PRF do aparelho) ---------------- */

const segredoDoAparelho = () => new Uint8Array(require('node:crypto').randomBytes(32));
const travaFalsa = (prf) => ({ id: 'Y3JlZGVuY2lhbC10ZXN0ZQ', sal: Buffer.from(require('node:crypto').randomBytes(32)).toString('base64'), transportes: ['internal'], prf });

test('trava da digital: sem o segredo do aparelho, o PIN certo não abre', async () => {
  const estado = { diario: { '2026-12-02': { nota: 'só com a digital' } } };
  const { sessao, codigoRecuperacao } = await C.criar('Luca', '4821', estado, RAPIDO);
  const prf = segredoDoAparelho();
  const trava = travaFalsa(prf);
  const registro = await C.definirAcesso(sessao, 'Luca', '4821', Object.assign({ digital: trava }, RAPIDO));
  assert.ok(C.registroValido(registro));
  assert.deepEqual(C.digitalDoRegistro(registro), { id: trava.id, sal: trava.sal, transportes: ['internal'] });
  const gravado = JSON.stringify(registro);
  assert.ok(!gravado.includes(Buffer.from(prf).toString('base64')), 'o segredo do aparelho não é gravado');
  // PIN certo sem a digital: pede a digital.
  await assert.rejects(C.abrir(registro, 'Luca', '4821'), (e) => e.codigo === 'precisa-digital');
  // PIN certo com o segredo de outro aparelho: não abre.
  await assert.rejects(C.abrir(registro, 'Luca', '4821', segredoDoAparelho()), (e) => e.codigo === 'credenciais');
  // PIN errado com o segredo certo: não abre.
  await assert.rejects(C.abrir(registro, 'Luca', '4822', prf), (e) => e.codigo === 'credenciais');
  // Os dois certos: abre, e a sessão guarda a trava em uso.
  const aberto = await C.abrir(registro, 'luca', '4821', prf);
  assert.deepEqual(aberto.estado, estado);
  assert.equal(aberto.sessao.digital.id, trava.id);
  assert.deepEqual(Array.from(aberto.sessao.digital.prf), Array.from(prf));
  // O código de recuperação continua abrindo sem a digital (para quem troca de aparelho).
  assert.deepEqual((await C.abrirComCodigo(registro, codigoRecuperacao)).estado, estado);
});

test('trava da digital: trocar o PIN mantém a trava; recuperar com o código desliga', async () => {
  const { sessao, codigoRecuperacao } = await C.criar('Luca', '4821', { a: 1 }, RAPIDO);
  const prf = segredoDoAparelho();
  await C.definirAcesso(sessao, 'Luca', '4821', Object.assign({ digital: travaFalsa(prf) }, RAPIDO));
  // Troca de PIN na mesma sessão: a trava continua.
  const trocado = await C.definirAcesso(sessao, 'Luca', '739215', RAPIDO);
  assert.ok(C.digitalDoRegistro(trocado));
  await assert.rejects(C.abrir(trocado, 'Luca', '739215'), (e) => e.codigo === 'precisa-digital');
  assert.deepEqual((await C.abrir(trocado, 'Luca', '739215', prf)).estado, { a: 1 });
  // Sessão aberta pelo código não tem o segredo: trocar o PIN sem dizer o que fazer com a trava é recusado.
  const pelaRecuperacao = (await C.abrirComCodigo(trocado, codigoRecuperacao)).sessao;
  await assert.rejects(C.definirAcesso(pelaRecuperacao, 'Luca', '582913', RAPIDO), (e) => e.codigo === 'precisa-digital');
  // Na recuperação a trava é desligada de propósito.
  const recuperado = await C.definirAcesso(pelaRecuperacao, 'Luca', '582913', Object.assign({ digital: null }, RAPIDO));
  assert.equal(C.digitalDoRegistro(recuperado), null);
  assert.deepEqual((await C.abrir(recuperado, 'Luca', '582913')).estado, { a: 1 });
});

test('trava da digital: desligar volta a abrir só com usuário + PIN', async () => {
  const { sessao } = await C.criar('Luca', '4821', { b: 2 }, RAPIDO);
  const prf = segredoDoAparelho();
  const ligado = await C.definirAcesso(sessao, 'Luca', '4821', Object.assign({ digital: travaFalsa(prf) }, RAPIDO));
  assert.equal(await C.conferirPin(ligado, 'Luca', '4821', prf), true);
  assert.equal(await C.conferirPin(ligado, 'Luca', '4821'), false);
  assert.equal(await C.conferirPin(ligado, 'Luca', '4822', prf), false);
  const desligado = await C.definirAcesso(sessao, 'Luca', '4821', Object.assign({ digital: null }, RAPIDO));
  assert.equal(C.digitalDoRegistro(desligado), null);
  assert.equal(sessao.digital, null);
  assert.deepEqual((await C.abrir(desligado, 'Luca', '4821')).estado, { b: 2 });
});

test('trava da digital: regravar, outra aba e backup continuam funcionando', async () => {
  const { sessao, codigoRecuperacao } = await C.criar('Luca', '4821', { n: 1 }, RAPIDO);
  const prf = segredoDoAparelho();
  const ligado = await C.definirAcesso(sessao, 'Luca', '4821', Object.assign({ digital: travaFalsa(prf) }, RAPIDO));
  const regravado = await C.regravar(sessao, { n: 2 });
  assert.deepEqual(regravado.pin, ligado.pin);
  assert.deepEqual((await C.abrir(regravado, 'Luca', '4821', prf)).estado, { n: 2 });
  // A outra aba (sem o segredo na sessão) lê com a chave dos dados.
  const abaB = (await C.abrir(ligado, 'Luca', '4821', prf)).sessao;
  abaB.digital = null;
  assert.deepEqual(await C.lerComSessao(abaB, regravado), { n: 2 });
  // Backup: com a trava ligada, usuário + PIN sozinhos não abrem; com o segredo ou com o código, sim.
  const pacote = JSON.parse(JSON.stringify(await C.protegerBackup(sessao, '{"x":1}')));
  await assert.rejects(C.abrirBackup(pacote, { usuario: 'Luca', pin: '4821' }), (e) => e.codigo === 'credenciais');
  assert.equal(await C.abrirBackup(pacote, { usuario: 'Luca', pin: '4821', prf }), '{"x":1}');
  assert.equal(await C.abrirBackup(pacote, { codigo: codigoRecuperacao }), '{"x":1}');
});

test('trava da digital: registro com trava malformada é recusado; segredo curto também', async () => {
  const { registro, sessao } = await C.criar('Luca', '4821', {}, RAPIDO);
  assert.equal(C.registroValido(Object.assign({}, registro, { pin: Object.assign({}, registro.pin, { digital: { id: '' , sal: 'x' } }) })), false);
  assert.equal(C.registroValido(Object.assign({}, registro, { pin: Object.assign({}, registro.pin, { digital: { id: 'a', sal: 'b', transportes: [1] } }) })), false);
  assert.equal(C.registroValido(Object.assign({}, registro, { recuperacao: Object.assign({}, registro.recuperacao, { digital: { id: 'a', sal: 'b' } }) })), false);
  await assert.rejects(C.definirAcesso(sessao, 'Luca', '4821', Object.assign({ digital: travaFalsa(new Uint8Array(8)) }, RAPIDO)), /digital/);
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
