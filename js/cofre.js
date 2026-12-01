/*
 * Painel da Vida — cofre: entrada com nome de usuário + PIN e dados criptografados.
 *
 * Como funciona (tudo dentro do navegador, sem servidor):
 *  - a chave AES-GCM de 256 bits é derivada do usuário + PIN com PBKDF2-SHA-256
 *    (600 mil iterações e sal aleatório), usando a Web Crypto API do próprio navegador;
 *  - os dados pessoais ficam gravados só criptografados (chave "painel.cofre");
 *  - usuário ou PIN errado = a descriptografia falha (o AES-GCM confere a integridade);
 *  - o usuário e o PIN nunca são gravados. Sem eles não há como abrir: não existe
 *    "recuperar senha". Por isso o backup existe.
 *
 * Limite honesto: um PIN de 4 a 6 números protege bem contra quem pega o aparelho e
 * tenta adivinhar na tela (há espera crescente após erros), mas alguém com acesso direto
 * aos arquivos do navegador e muito tempo de computação poderia testar todos os PINs.
 * O nome de usuário entra no cálculo da chave e torna isso mais difícil.
 */
(function (raiz, fabrica) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrica();
  } else {
    raiz.PDV = raiz.PDV || {};
    raiz.PDV.cofre = fabrica();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CHAVE_COFRE = 'painel.cofre';
  var CHAVE_TENTATIVAS = 'painel.cofre.tentativas';
  var ITERACOES = 600000;
  var VERSAO_COFRE = 1;

  function cripto() {
    var c = typeof crypto !== 'undefined' ? crypto : (typeof globalThis !== 'undefined' ? globalThis.crypto : null);
    if (!c || !c.subtle || typeof c.getRandomValues !== 'function') {
      throw new Error('Este navegador não oferece criptografia segura (Web Crypto). Atualize o navegador.');
    }
    return c;
  }

  function disponivel() {
    try {
      cripto();
      return true;
    } catch (e) {
      return false;
    }
  }

  function paraBase64(bytes) {
    var texto = '';
    var b = new Uint8Array(bytes);
    for (var i = 0; i < b.length; i++) texto += String.fromCharCode(b[i]);
    return btoa(texto);
  }

  function deBase64(texto) {
    var bruto = atob(String(texto));
    var bytes = new Uint8Array(bruto.length);
    for (var i = 0; i < bruto.length; i++) bytes[i] = bruto.charCodeAt(i);
    return bytes;
  }

  function aleatorio(n) {
    var bytes = new Uint8Array(n);
    cripto().getRandomValues(bytes);
    return bytes;
  }

  function normalizarUsuario(usuario) {
    return String(usuario == null ? '' : usuario).normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function usuarioValido(usuario) {
    var n = normalizarUsuario(usuario);
    return n.length >= 2 && n.length <= 40;
  }

  function pinValido(pin) {
    return /^\d{4,6}$/.test(String(pin == null ? '' : pin));
  }

  function derivarChave(usuario, pin, sal, iteracoes) {
    var c = cripto();
    var segredo = new TextEncoder().encode(normalizarUsuario(usuario) + '\u0000' + String(pin));
    return c.subtle.importKey('raw', segredo, 'PBKDF2', false, ['deriveKey']).then(function (material) {
      return c.subtle.deriveKey(
        { name: 'PBKDF2', salt: sal, iterations: iteracoes || ITERACOES, hash: 'SHA-256' },
        material,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
    });
  }

  function cifrarTexto(chave, texto) {
    var iv = aleatorio(12);
    return cripto().subtle.encrypt({ name: 'AES-GCM', iv: iv }, chave, new TextEncoder().encode(texto)).then(function (ct) {
      return { iv: paraBase64(iv), dados: paraBase64(ct) };
    });
  }

  function decifrarTexto(chave, pacote) {
    return cripto().subtle.decrypt({ name: 'AES-GCM', iv: deBase64(pacote.iv) }, chave, deBase64(pacote.dados)).then(function (claro) {
      return new TextDecoder().decode(claro);
    });
  }

  function registroValido(r) {
    return !!r && typeof r === 'object' && r.versao === VERSAO_COFRE && typeof r.sal === 'string' &&
      typeof r.iv === 'string' && typeof r.dados === 'string' && typeof r.iteracoes === 'number' && r.iteracoes >= 1000;
  }

  /** Cria um cofre novo. Devolve { registro, sessao } (a sessão guarda a chave só na memória). */
  function criar(usuario, pin, estado, opcoes) {
    if (!usuarioValido(usuario)) return Promise.reject(new Error('O nome de usuário precisa ter de 2 a 40 caracteres.'));
    if (!pinValido(pin)) return Promise.reject(new Error('O PIN precisa ter de 4 a 6 números.'));
    var iteracoes = (opcoes && opcoes.iteracoes) || ITERACOES;
    var sal = aleatorio(16);
    return derivarChave(usuario, pin, sal, iteracoes).then(function (chave) {
      return cifrarTexto(chave, JSON.stringify(estado)).then(function (pacote) {
        var registro = { versao: VERSAO_COFRE, iteracoes: iteracoes, sal: paraBase64(sal), iv: pacote.iv, dados: pacote.dados };
        return { registro: registro, sessao: { chave: chave, registro: registro, usuario: normalizarUsuario(usuario), pin: String(pin) } };
      });
    });
  }

  /** Abre o cofre. Rejeita com codigo "credenciais" se usuário ou PIN estiverem errados. */
  function abrir(registro, usuario, pin) {
    if (!registroValido(registro)) return Promise.reject(Object.assign(new Error('Os dados protegidos estão danificados.'), { codigo: 'danificado' }));
    return derivarChave(usuario, pin, deBase64(registro.sal), registro.iteracoes).then(function (chave) {
      return decifrarTexto(chave, registro).then(function (texto) {
        return { estado: JSON.parse(texto), sessao: { chave: chave, registro: registro, usuario: normalizarUsuario(usuario), pin: String(pin) } };
      }, function () {
        throw Object.assign(new Error('Usuário ou PIN incorretos.'), { codigo: 'credenciais' });
      });
    });
  }

  /** Grava o estado de novo, com a mesma chave e um IV novo. */
  function regravar(sessao, estado) {
    return cifrarTexto(sessao.chave, JSON.stringify(estado)).then(function (pacote) {
      var registro = Object.assign({}, sessao.registro, pacote);
      sessao.registro = registro;
      return registro;
    });
  }

  /** Protege um texto qualquer (ex.: backup) com usuário + PIN e um sal novo. */
  function protegerTexto(usuario, pin, texto, opcoes) {
    var iteracoes = (opcoes && opcoes.iteracoes) || ITERACOES;
    var sal = aleatorio(16);
    return derivarChave(usuario, pin, sal, iteracoes).then(function (chave) {
      return cifrarTexto(chave, texto).then(function (pacote) {
        return { iteracoes: iteracoes, sal: paraBase64(sal), iv: pacote.iv, dados: pacote.dados };
      });
    });
  }

  function abrirTexto(protegido, usuario, pin) {
    return derivarChave(usuario, pin, deBase64(protegido.sal), protegido.iteracoes).then(function (chave) {
      return decifrarTexto(chave, protegido);
    }).catch(function () {
      throw Object.assign(new Error('Usuário ou PIN incorretos para este arquivo.'), { codigo: 'credenciais' });
    });
  }

  /** Espera (ms) depois de N erros seguidos: 0 até 4 erros, depois 30 s, 1 min, 2 min... até 15 min. */
  function esperaAposFalhas(falhas) {
    if (falhas < 5) return 0;
    return Math.min(15 * 60, 30 * Math.pow(2, falhas - 5)) * 1000;
  }

  return {
    CHAVE_COFRE: CHAVE_COFRE,
    CHAVE_TENTATIVAS: CHAVE_TENTATIVAS,
    ITERACOES: ITERACOES,
    disponivel: disponivel,
    normalizarUsuario: normalizarUsuario,
    usuarioValido: usuarioValido,
    pinValido: pinValido,
    registroValido: registroValido,
    criar: criar,
    abrir: abrir,
    regravar: regravar,
    protegerTexto: protegerTexto,
    abrirTexto: abrirTexto,
    esperaAposFalhas: esperaAposFalhas
  };
});
