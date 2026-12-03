// Trava da digital (WebAuthn + PRF) com um autenticador falso, sem navegador.
const test = require('node:test');
const assert = require('node:assert/strict');
const nodeCrypto = require('node:crypto');
const D = require('../js/digital.js');

/** Autenticador falso: guarda um segredo por chave e responde a PRF com HMAC(segredo, sal). */
function aparelhoFalso(opcoes) {
  const o = Object.assign({ prf: true, uvpaa: true }, opcoes);
  const chaves = new Map();
  const chamadas = { create: [], get: [], esquecidas: [] };
  function PublicKeyCredential() {}
  PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = () => Promise.resolve(o.uvpaa);
  PublicKeyCredential.signalUnknownCredential = (x) => { chamadas.esquecidas.push(x.credentialId); return Promise.resolve(); };
  const credenciais = {
    create({ publicKey }) {
      chamadas.create.push(publicKey);
      if (o.cancelarCriacao) return Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' }));
      const id = nodeCrypto.randomBytes(16);
      chaves.set(id.toString('hex'), nodeCrypto.randomBytes(32));
      return Promise.resolve({
        rawId: id.buffer.slice(id.byteOffset, id.byteOffset + id.length),
        response: { getTransports: () => ['internal'] },
        getClientExtensionResults: () => (o.prf ? { prf: { enabled: true } } : {})
      });
    },
    get({ publicKey }) {
      chamadas.get.push(publicKey);
      if (o.cancelarLeitura) return Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' }));
      const id = Buffer.from(publicKey.allowCredentials[0].id).toString('hex');
      const segredo = chaves.get(id);
      if (!segredo) return Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' }));
      const first = nodeCrypto.createHmac('sha256', segredo).update(Buffer.from(publicKey.extensions.prf.eval.first)).digest();
      return Promise.resolve({
        getClientExtensionResults: () => (o.prf ? { prf: { results: { first: first.buffer.slice(first.byteOffset, first.byteOffset + 32) } } } : {})
      });
    }
  };
  const janela = { isSecureContext: o.seguro !== false, PublicKeyCredential };
  return { trava: D.criar({ janela, credenciais, cripto: nodeCrypto.webcrypto, rpId: 'localhost' }), chamadas };
}

test('ativar cria a chave do aparelho, testa a leitura e devolve o segredo', async () => {
  const { trava, chamadas } = aparelhoFalso();
  assert.equal(trava.ambienteOk(), true);
  assert.equal(await trava.suportado(), true);
  const ligada = await trava.ativar();
  assert.equal(chamadas.create.length, 1);
  assert.equal(chamadas.get.length, 1, 'confere a leitura logo depois de criar');
  const pedido = chamadas.create[0];
  assert.equal(pedido.authenticatorSelection.userVerification, 'required');
  assert.equal(pedido.authenticatorSelection.authenticatorAttachment, 'platform');
  assert.equal(pedido.user.name, 'Painel da Vida', 'não usa o nome de usuário secreto');
  assert.match(ligada.id, /^[A-Za-z0-9_-]+$/);
  assert.equal(D.deBase64(ligada.sal).length, 32);
  assert.deepEqual(ligada.transportes, ['internal']);
  assert.equal(ligada.prf.length, 32);
  // Ler de novo dá o mesmo segredo (é o que a entrada faz).
  const outraVez = await trava.obter({ id: ligada.id, sal: ligada.sal, transportes: ligada.transportes });
  assert.deepEqual(Array.from(outraVez), Array.from(ligada.prf));
  assert.equal(chamadas.get[1].userVerification, 'required');
  assert.deepEqual(chamadas.get[1].allowCredentials[0].transports, ['internal']);
});

test('sem PRF no aparelho: recusa e pede para esquecer a chave criada', async () => {
  const { trava, chamadas } = aparelhoFalso({ prf: false });
  await assert.rejects(trava.ativar(), (e) => e.codigo === 'sem-prf');
  assert.equal(chamadas.esquecidas.length, 1);
});

test('cancelar a confirmação vira o código "cancelado"', async () => {
  const a = aparelhoFalso({ cancelarCriacao: true });
  await assert.rejects(a.trava.ativar(), (e) => e.codigo === 'cancelado');
  const b = aparelhoFalso({ cancelarLeitura: true });
  await assert.rejects(b.trava.ativar(), (e) => e.codigo === 'cancelado');
  assert.equal(b.chamadas.esquecidas.length, 1, 'a chave criada sem teste é esquecida');
});

test('fora de endereço seguro (arquivo aberto direto) não tenta', async () => {
  const { trava } = aparelhoFalso({ seguro: false });
  assert.equal(trava.ambienteOk(), false);
  assert.equal(await trava.suportado(), false);
  await assert.rejects(trava.obter({ id: 'AA', sal: 'AA' }), (e) => e.codigo === 'indisponivel');
});

test('sem digital/Windows Hello no aparelho: suportado() é falso', async () => {
  const { trava } = aparelhoFalso({ uvpaa: false });
  assert.equal(await trava.suportado(), false);
});

test('base64url ida e volta', () => {
  const bytes = new Uint8Array([251, 255, 0, 62, 63, 1]);
  const t = D.paraBase64Url(bytes);
  assert.ok(!/[+/=]/.test(t));
  assert.deepEqual(Array.from(D.deBase64(t)), Array.from(bytes));
});
