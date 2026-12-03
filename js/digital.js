/*
 * Painel da Vida — trava extra com a digital, o rosto ou o PIN do Windows Hello.
 *
 * Usa o WebAuthn (o mesmo das "chaves de acesso") com a extensão PRF: depois de conferir a
 * pessoa, o aparelho devolve 32 bytes secretos que só ele sabe calcular. O cofre (cofre.js)
 * mistura esses bytes com o usuário + PIN; sem este aparelho, o PIN sozinho não abre os dados.
 *
 * Não há servidor: o "desafio" é aleatório e a assinatura não é conferida, porque a proteção
 * vem do segredo PRF, não da assinatura. Só funciona em endereço seguro (https ou localhost).
 */
(function (raiz, fabrica) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrica();
  } else {
    raiz.PDV = raiz.PDV || {};
    raiz.PDV.digital = fabrica();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TEMPO = 120000;

  function erro(codigo, msg) {
    return Object.assign(new Error(msg), { codigo: codigo });
  }

  function paraBase64(bytes) {
    var b = new Uint8Array(bytes);
    var s = '';
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s);
  }

  function paraBase64Url(bytes) {
    return paraBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  /** Lê base64 comum ou base64url. */
  function deBase64(texto) {
    var s = String(texto).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bruto = atob(s);
    var bytes = new Uint8Array(bruto.length);
    for (var i = 0; i < bruto.length; i++) bytes[i] = bruto.charCodeAt(i);
    return bytes;
  }

  /**
   * Cria a trava sobre um ambiente (janela, credenciais, cripto, rpId). O padrão é o navegador;
   * os testes passam um ambiente falso.
   */
  function criar(ambiente) {
    function amb() {
      if (ambiente) return ambiente;
      var janela = typeof window !== 'undefined' ? window : null;
      return {
        janela: janela,
        credenciais: janela && janela.navigator ? janela.navigator.credentials : null,
        cripto: typeof crypto !== 'undefined' ? crypto : null,
        rpId: janela && janela.location ? janela.location.hostname : ''
      };
    }

    function aleatorio(n) {
      var b = new Uint8Array(n);
      amb().cripto.getRandomValues(b);
      return b;
    }

    /** O endereço e o navegador permitem tentar (https/localhost e WebAuthn presente)? */
    function ambienteOk() {
      var a = amb();
      return !!(a.janela && a.janela.isSecureContext === true && typeof a.janela.PublicKeyCredential === 'function' &&
        a.credenciais && typeof a.credenciais.create === 'function' && typeof a.credenciais.get === 'function' && a.cripto);
    }

    /** Há digital/rosto/Windows Hello que o site pode usar? (Não garante a PRF: só ativar() confirma.) */
    function suportado() {
      if (!ambienteOk()) return Promise.resolve(false);
      var P = amb().janela.PublicKeyCredential;
      if (typeof P.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') return Promise.resolve(false);
      return Promise.resolve(P.isUserVerifyingPlatformAuthenticatorAvailable()).then(function (sim) {
        if (!sim) return false;
        if (typeof P.getClientCapabilities !== 'function') return true;
        return Promise.resolve(P.getClientCapabilities()).then(function (c) {
          return !(c && c['extension:prf'] === false);
        }, function () { return true; });
      }, function () { return false; });
    }

    function traduzir(e) {
      if (e && e.codigo) return e;
      var nome = e && e.name;
      if (nome === 'NotAllowedError' || nome === 'AbortError') {
        return erro('cancelado', 'A confirmação da digital ou do Windows Hello não foi concluída.');
      }
      if (nome === 'SecurityError') return erro('indisponivel', 'Este endereço não permite usar a digital.');
      if (nome === 'NotSupportedError') return erro('sem-prf', 'Este aparelho não oferece a proteção necessária.');
      return erro('falhou', 'Não foi possível usar a digital ou o Windows Hello agora.');
    }

    function segredoDa(credencial) {
      var ext = credencial && typeof credencial.getClientExtensionResults === 'function' ? credencial.getClientExtensionResults() : null;
      var r = ext && ext.prf && ext.prf.results && ext.prf.results.first;
      if (!r) return null;
      var bytes = r instanceof Uint8Array ? r : new Uint8Array(r.buffer || r, r.byteOffset || 0, r.byteLength);
      return bytes.length >= 32 ? new Uint8Array(bytes) : null;
    }

    /** Pede ao aparelho que esqueça a chave criada (quando a trava não pôde ser ligada ou foi desligada). */
    function esquecer(id) {
      var a = amb();
      var P = a.janela && a.janela.PublicKeyCredential;
      if (!P || typeof P.signalUnknownCredential !== 'function' || !id || !a.rpId) return Promise.resolve(false);
      return Promise.resolve().then(function () {
        return P.signalUnknownCredential({ rpId: a.rpId, credentialId: id });
      }).then(function () { return true; }, function () { return false; });
    }

    /** Pede a digital/Windows Hello e devolve o segredo (32 bytes) da trava { id, sal, transportes }. */
    function obter(trava) {
      if (!ambienteOk()) {
        return Promise.reject(erro('indisponivel', 'Este navegador ou endereço não permite usar a digital.'));
      }
      return Promise.resolve().then(function () {
        var permitida = { type: 'public-key', id: deBase64(trava.id) };
        if (Array.isArray(trava.transportes) && trava.transportes.length) permitida.transports = trava.transportes.slice();
        return amb().credenciais.get({
          publicKey: {
            challenge: aleatorio(32),
            allowCredentials: [permitida],
            userVerification: 'required',
            timeout: TEMPO,
            extensions: { prf: { eval: { first: deBase64(trava.sal) } } }
          }
        });
      }).then(function (credencial) {
        if (!credencial) throw erro('cancelado', 'A confirmação da digital ou do Windows Hello não foi concluída.');
        var segredo = segredoDa(credencial);
        if (!segredo) throw erro('sem-prf', 'Este aparelho confirmou a digital, mas não devolveu o segredo da trava.');
        return segredo;
      }, function (e) {
        throw traduzir(e);
      });
    }

    /**
     * Liga a trava: cria uma chave de acesso neste aparelho e já testa a leitura do segredo
     * (são duas confirmações). Devolve { id, sal, transportes, prf }.
     */
    function ativar() {
      if (!ambienteOk()) {
        return Promise.reject(erro('indisponivel', 'Este navegador ou endereço não permite usar a digital.'));
      }
      var sal = aleatorio(32);
      var criada = null;
      return Promise.resolve().then(function () {
        return amb().credenciais.create({
          publicKey: {
            rp: { name: 'Painel da Vida' },
            user: { id: aleatorio(16), name: 'Painel da Vida', displayName: 'Painel da Vida' },
            challenge: aleatorio(32),
            pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
            authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged', requireResidentKey: false },
            hints: ['client-device'],
            attestation: 'none',
            timeout: TEMPO,
            extensions: { prf: { eval: { first: sal } } }
          }
        });
      }).then(null, function (e) {
        throw traduzir(e);
      }).then(function (credencial) {
        if (!credencial) throw erro('cancelado', 'A confirmação da digital ou do Windows Hello não foi concluída.');
        var ext = typeof credencial.getClientExtensionResults === 'function' ? credencial.getClientExtensionResults() : {};
        var transportes = credencial.response && typeof credencial.response.getTransports === 'function' ? credencial.response.getTransports() : [];
        criada = {
          id: paraBase64Url(credencial.rawId),
          sal: paraBase64(sal),
          transportes: Array.isArray(transportes) ? transportes.filter(function (t) { return typeof t === 'string'; }) : []
        };
        if (!ext || !ext.prf || ext.prf.enabled === false) {
          throw erro('sem-prf', 'Este aparelho ou navegador ainda não oferece a proteção necessária (extensão PRF).');
        }
        // A entrada usa sempre a leitura (get). Por isso o segredo vem dela, não da criação.
        return obter(criada);
      }).then(function (segredo) {
        return { id: criada.id, sal: criada.sal, transportes: criada.transportes, prf: segredo };
      }, function (e) {
        if (criada) esquecer(criada.id);
        throw e;
      });
    }

    return {
      ambienteOk: ambienteOk,
      suportado: suportado,
      ativar: ativar,
      obter: obter,
      esquecer: esquecer
    };
  }

  var padrao = criar(null);
  return {
    criar: criar,
    ambienteOk: padrao.ambienteOk,
    suportado: padrao.suportado,
    ativar: padrao.ativar,
    obter: padrao.obter,
    esquecer: padrao.esquecer,
    paraBase64Url: paraBase64Url,
    deBase64: deBase64
  };
});
