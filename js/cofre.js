/*
 * Painel da Vida — cofre: entrada com nome de usuário + PIN e dados criptografados.
 *
 * Como funciona (tudo dentro do navegador, sem servidor), versão 2 do cofre:
 *  - os dados são cifrados com AES-GCM de 256 bits usando uma "chave dos dados" aleatória;
 *  - essa chave fica guardada duas vezes, sempre cifrada:
 *      1) com uma chave derivada do usuário + PIN (PBKDF2-SHA-256, 600 mil iterações);
 *      2) com uma chave derivada do CÓDIGO DE RECUPERAÇÃO (20 símbolos aleatórios, ~100 bits),
 *         que aparece uma única vez para a pessoa anotar. Com ele dá para criar um PIN novo
 *         se o antigo for esquecido;
 *  - usuário, PIN e código de recuperação nunca são gravados;
 *  - errar a chave = a descriptografia falha (o AES-GCM confere a integridade).
 *
 * Limite honesto: um PIN de 4 a 6 números protege bem contra quem tenta adivinhar na tela
 * (há espera crescente após erros). Quem copiar os arquivos do navegador ainda precisaria
 * acertar também o nome de usuário (ele entra no cálculo e não fica gravado) e pagar 600 mil
 * rodadas de PBKDF2 por tentativa. Por isso PINs óbvios são recusados.
 *
 * A versão 1 (chave derivada direto do usuário + PIN, sem recuperação) ainda abre e é
 * convertida para a versão 2 na primeira entrada.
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
  // O código de recuperação já tem ~100 bits aleatórios; não precisa de tantas rodadas.
  var ITERACOES_RECUPERACAO = 100000;
  var VERSAO_COFRE = 2;
  // 32 símbolos sem os que confundem (sem I, O, 0 e 1): 5 bits por símbolo.
  var ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var TAMANHO_CODIGO = 20;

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

  function erroDeCredenciais(msg) {
    return Object.assign(new Error(msg || 'Usuário ou PIN incorretos.'), { codigo: 'credenciais' });
  }

  function erroDanificado() {
    return Object.assign(new Error('Os dados protegidos estão danificados.'), { codigo: 'danificado' });
  }

  /* ---------------- usuário, PIN e código de recuperação ---------------- */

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

  var PINS_COMUNS = [
    '1212', '1122', '1313', '1010', '2020', '2580', '0852', '1004', '6969', '4321', '1342', '7777',
    '121212', '112233', '123123', '159753', '147258', '102030', '696969', '101010', '131313', '789456',
    '147852', '159357', '252525', '232323', '102938', '010203'
  ];

  /**
   * Diz por que um PIN é fácil de adivinhar (ou null se estiver bom): números repetidos,
   * sequências (1234, 9876, 123456), pares repetidos (1212, 123123), anos (1950–2035) e
   * os PINs mais usados.
   */
  function motivoPinFraco(pin) {
    var p = String(pin == null ? '' : pin);
    if (!pinValido(p)) return 'O PIN precisa ter de 4 a 6 números.';
    if (/^(\d)\1+$/.test(p)) return 'Todos os números são iguais.';
    var sobe = true;
    var desce = true;
    for (var i = 1; i < p.length; i++) {
      var d = p.charCodeAt(i) - p.charCodeAt(i - 1);
      if (d !== 1 && d !== -9) sobe = false;
      if (d !== -1 && d !== 9) desce = false;
    }
    if (sobe || desce) return 'É uma sequência (como 1234 ou 9876).';
    if (p.length === 4 && p.slice(0, 2) === p.slice(2)) return 'É um par repetido (como 1212).';
    if (p.length === 6 && (p.slice(0, 3) === p.slice(3) || p.slice(0, 2) === p.slice(2, 4) && p.slice(2, 4) === p.slice(4))) {
      return 'É um pedaço repetido (como 123123).';
    }
    if (p.length === 4 && +p >= 1950 && +p <= 2035) return 'Parece um ano.';
    if (PINS_COMUNS.indexOf(p) >= 0) return 'Está entre os PINs mais usados.';
    return null;
  }

  function pinFraco(pin) {
    return motivoPinFraco(pin) !== null;
  }

  function gerarCodigoDeRecuperacao() {
    var bytes = aleatorio(TAMANHO_CODIGO);
    var s = '';
    for (var i = 0; i < TAMANHO_CODIGO; i++) s += ALFABETO.charAt(bytes[i] & 31);
    return s.replace(/(.{5})(?=.)/g, '$1-');
  }

  /** Aceita o código com ou sem traços/espaços e em minúsculas. Devolve "" se o formato não bate. */
  function normalizarCodigo(codigo) {
    var s = String(codigo == null ? '' : codigo).toUpperCase().replace(/[\s-]/g, '');
    return new RegExp('^[' + ALFABETO + ']{' + TAMANHO_CODIGO + '}$').test(s) ? s : '';
  }

  /* ---------------- criptografia ---------------- */

  function derivarDeSegredo(segredo, sal, iteracoes) {
    var c = cripto();
    return c.subtle.importKey('raw', new TextEncoder().encode(segredo), 'PBKDF2', false, ['deriveKey']).then(function (material) {
      return c.subtle.deriveKey(
        { name: 'PBKDF2', salt: sal, iterations: iteracoes, hash: 'SHA-256' },
        material,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
    });
  }

  function derivarChave(usuario, pin, sal, iteracoes) {
    return derivarDeSegredo(normalizarUsuario(usuario) + '\u0000' + String(pin), sal, iteracoes || ITERACOES);
  }

  function importarChaveDosDados(bytes) {
    return cripto().subtle.importKey('raw', bytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  }

  function cifrarBytes(chave, bytes) {
    var iv = aleatorio(12);
    return cripto().subtle.encrypt({ name: 'AES-GCM', iv: iv }, chave, bytes).then(function (ct) {
      return { iv: paraBase64(iv), dados: paraBase64(ct) };
    });
  }

  function decifrarBytes(chave, pacote) {
    return cripto().subtle.decrypt({ name: 'AES-GCM', iv: deBase64(pacote.iv) }, chave, deBase64(pacote.dados)).then(function (claro) {
      return new Uint8Array(claro);
    });
  }

  function cifrarTexto(chave, texto) {
    return cifrarBytes(chave, new TextEncoder().encode(texto));
  }

  function decifrarTexto(chave, pacote) {
    return decifrarBytes(chave, pacote).then(function (bytes) {
      return new TextDecoder().decode(bytes);
    });
  }

  /** Guarda a chave dos dados cifrada com uma chave derivada de um segredo. */
  function embrulhar(segredo, chaveBruta, iteracoes) {
    var sal = aleatorio(16);
    return derivarDeSegredo(segredo, sal, iteracoes).then(function (chave) {
      return cifrarBytes(chave, chaveBruta);
    }).then(function (pacote) {
      return { iteracoes: iteracoes, sal: paraBase64(sal), iv: pacote.iv, dados: pacote.dados };
    });
  }

  function desembrulhar(segredo, embrulho) {
    return derivarDeSegredo(segredo, deBase64(embrulho.sal), embrulho.iteracoes).then(function (chave) {
      return decifrarBytes(chave, embrulho);
    });
  }

  function segredoDoPin(usuario, pin) {
    return normalizarUsuario(usuario) + '\u0000' + String(pin);
  }

  /* ---------------- registro gravado ---------------- */

  function embrulhoValido(e) {
    return !!e && typeof e === 'object' && typeof e.sal === 'string' && typeof e.iv === 'string' &&
      typeof e.dados === 'string' && typeof e.iteracoes === 'number' && e.iteracoes >= 1000;
  }

  function registroValido(r) {
    if (!r || typeof r !== 'object' || typeof r.iv !== 'string' || typeof r.dados !== 'string') return false;
    if (r.versao === 1) return typeof r.sal === 'string' && typeof r.iteracoes === 'number' && r.iteracoes >= 1000;
    if (r.versao === 2) return embrulhoValido(r.pin) && embrulhoValido(r.recuperacao);
    return false;
  }

  function temRecuperacao(r) {
    return !!r && r.versao === 2;
  }

  function novaSessao(chave, chaveBruta, registro, usuario, pin) {
    return {
      chave: chave,
      chaveBruta: chaveBruta,
      registro: registro,
      usuario: usuario == null ? null : normalizarUsuario(usuario),
      pin: pin == null ? null : String(pin)
    };
  }

  /**
   * Cria um cofre novo. Devolve { registro, sessao, codigoRecuperacao }.
   * A sessão guarda a chave só na memória.
   */
  function criar(usuario, pin, estado, opcoes) {
    if (!usuarioValido(usuario)) return Promise.reject(new Error('O nome de usuário precisa ter de 2 a 40 caracteres.'));
    if (!pinValido(pin)) return Promise.reject(new Error('O PIN precisa ter de 4 a 6 números.'));
    var iteracoes = (opcoes && opcoes.iteracoes) || ITERACOES;
    var iteracoesRec = (opcoes && (opcoes.iteracoesRecuperacao || opcoes.iteracoes)) || ITERACOES_RECUPERACAO;
    var chaveBruta = aleatorio(32);
    var codigo = gerarCodigoDeRecuperacao();
    return Promise.all([
      importarChaveDosDados(chaveBruta),
      embrulhar(segredoDoPin(usuario, pin), chaveBruta, iteracoes),
      embrulhar(normalizarCodigo(codigo), chaveBruta, iteracoesRec)
    ]).then(function (partes) {
      return cifrarTexto(partes[0], JSON.stringify(estado)).then(function (pacote) {
        var registro = { versao: VERSAO_COFRE, pin: partes[1], recuperacao: partes[2], iv: pacote.iv, dados: pacote.dados };
        return { registro: registro, sessao: novaSessao(partes[0], chaveBruta, registro, usuario, pin), codigoRecuperacao: codigo };
      });
    });
  }

  function abrirDados(chave, registro) {
    return decifrarTexto(chave, registro).then(function (texto) {
      return JSON.parse(texto);
    }, function () {
      throw erroDanificado();
    });
  }

  /**
   * Abre o cofre com usuário + PIN. Rejeita com codigo "credenciais" se estiverem errados.
   * Num cofre da versão 1 devolve também { antigo: true }: quem chama deve recriá-lo (criar).
   */
  function abrir(registro, usuario, pin) {
    if (!registroValido(registro)) return Promise.reject(erroDanificado());
    if (registro.versao === 1) {
      return derivarChave(usuario, pin, deBase64(registro.sal), registro.iteracoes).then(function (chave) {
        return decifrarTexto(chave, registro).then(function (texto) {
          return { estado: JSON.parse(texto), antigo: true, sessao: novaSessao(chave, null, registro, usuario, pin) };
        }, function () {
          throw erroDeCredenciais();
        });
      });
    }
    return desembrulhar(segredoDoPin(usuario, pin), registro.pin).then(null, function () {
      throw erroDeCredenciais();
    }).then(function (chaveBruta) {
      return importarChaveDosDados(chaveBruta).then(function (chave) {
        return abrirDados(chave, registro).then(function (estado) {
          return { estado: estado, sessao: novaSessao(chave, chaveBruta, registro, usuario, pin) };
        });
      });
    });
  }

  /** Abre o cofre com o código de recuperação (para criar um PIN novo depois). */
  function abrirComCodigo(registro, codigo) {
    if (!registroValido(registro)) return Promise.reject(erroDanificado());
    if (!temRecuperacao(registro)) {
      return Promise.reject(Object.assign(new Error('Este acesso foi criado antes do código de recuperação existir.'), { codigo: 'sem-recuperacao' }));
    }
    var limpo = normalizarCodigo(codigo);
    if (!limpo) return Promise.reject(erroDeCredenciais('Código de recuperação incorreto.'));
    return desembrulhar(limpo, registro.recuperacao).then(null, function () {
      throw erroDeCredenciais('Código de recuperação incorreto.');
    }).then(function (chaveBruta) {
      return importarChaveDosDados(chaveBruta).then(function (chave) {
        return abrirDados(chave, registro).then(function (estado) {
          return { estado: estado, sessao: novaSessao(chave, chaveBruta, registro, null, null) };
        });
      });
    });
  }

  /** Define usuário + PIN novos (troca de PIN ou depois da recuperação). Os dados não mudam. */
  function definirAcesso(sessao, usuario, pin, opcoes) {
    if (!usuarioValido(usuario)) return Promise.reject(new Error('O nome de usuário precisa ter de 2 a 40 caracteres.'));
    if (!pinValido(pin)) return Promise.reject(new Error('O PIN precisa ter de 4 a 6 números.'));
    if (!sessao || !sessao.chaveBruta || !temRecuperacao(sessao.registro)) return Promise.reject(new Error('Sessão inválida.'));
    var iteracoes = (opcoes && opcoes.iteracoes) || ITERACOES;
    return embrulhar(segredoDoPin(usuario, pin), sessao.chaveBruta, iteracoes).then(function (embrulho) {
      var registro = Object.assign({}, sessao.registro, { pin: embrulho });
      sessao.registro = registro;
      sessao.usuario = normalizarUsuario(usuario);
      sessao.pin = String(pin);
      return registro;
    });
  }

  /** Gera um código de recuperação novo; o antigo deixa de funcionar. */
  function novoCodigoDeRecuperacao(sessao, opcoes) {
    if (!sessao || !sessao.chaveBruta || !temRecuperacao(sessao.registro)) return Promise.reject(new Error('Sessão inválida.'));
    var iteracoes = (opcoes && (opcoes.iteracoesRecuperacao || opcoes.iteracoes)) || ITERACOES_RECUPERACAO;
    var codigo = gerarCodigoDeRecuperacao();
    return embrulhar(normalizarCodigo(codigo), sessao.chaveBruta, iteracoes).then(function (embrulho) {
      var registro = Object.assign({}, sessao.registro, { recuperacao: embrulho });
      sessao.registro = registro;
      return { registro: registro, codigo: codigo };
    });
  }

  /**
   * Lê um registro gravado por outra aba usando a chave da sessão atual (sem pedir PIN).
   * Só funciona se for o mesmo cofre; senão rejeita com codigo "outro-cofre".
   */
  function lerComSessao(sessao, registro) {
    if (!sessao || !sessao.chave || !registroValido(registro)) {
      return Promise.reject(Object.assign(new Error('Outro cofre.'), { codigo: 'outro-cofre' }));
    }
    return decifrarTexto(sessao.chave, registro).then(function (texto) {
      return JSON.parse(texto);
    }, function () {
      throw Object.assign(new Error('Outro cofre.'), { codigo: 'outro-cofre' });
    });
  }

  /** Confere usuário + PIN contra o registro gravado (sem guardar nada). */
  function conferirPin(registro, usuario, pin) {
    if (!pinValido(pin) || !registroValido(registro)) return Promise.resolve(false);
    if (registro.versao === 1) {
      return derivarChave(usuario, pin, deBase64(registro.sal), registro.iteracoes).then(function (chave) {
        return decifrarTexto(chave, registro).then(function () { return true; }, function () { return false; });
      });
    }
    return desembrulhar(segredoDoPin(usuario, pin), registro.pin).then(function () { return true; }, function () { return false; });
  }

  /** Grava o estado de novo, com a mesma chave e um IV novo. */
  function regravar(sessao, estado) {
    return cifrarTexto(sessao.chave, JSON.stringify(estado)).then(function (pacote) {
      var registro = Object.assign({}, sessao.registro, pacote);
      sessao.registro = registro;
      return registro;
    });
  }

  /* ---------------- backup protegido ---------------- */

  /**
   * Backup protegido (formato 3): o texto vai cifrado com a mesma chave dos dados e leva as
   * duas "fechaduras" do cofre. Abre com o mesmo usuário + PIN ou com o código de recuperação.
   */
  function protegerBackup(sessao, texto) {
    if (!sessao || !temRecuperacao(sessao.registro)) return Promise.reject(new Error('Sessão inválida.'));
    return cifrarTexto(sessao.chave, texto).then(function (pacote) {
      return { versao: VERSAO_COFRE, pin: sessao.registro.pin, recuperacao: sessao.registro.recuperacao, iv: pacote.iv, dados: pacote.dados };
    });
  }

  /**
   * Abre um backup protegido. "tentativas" pode ter: sessao (mesmo cofre), usuario + pin e codigo.
   * Formato 2 (antigo): só com usuário + PIN.
   */
  function abrirBackup(protegido, tentativas) {
    var t = tentativas || {};
    if (protegido && protegido.versao === VERSAO_COFRE && embrulhoValido(protegido.pin) && embrulhoValido(protegido.recuperacao)) {
      var caminho = Promise.reject(null);
      if (t.sessao && t.sessao.chave) {
        caminho = caminho.then(null, function () { return decifrarTexto(t.sessao.chave, protegido); });
      }
      if (t.usuario != null && t.pin != null) {
        caminho = caminho.then(null, function () {
          return desembrulhar(segredoDoPin(t.usuario, t.pin), protegido.pin).then(importarChaveDosDados).then(function (chave) {
            return decifrarTexto(chave, protegido);
          });
        });
      }
      if (t.codigo && normalizarCodigo(t.codigo)) {
        caminho = caminho.then(null, function () {
          return desembrulhar(normalizarCodigo(t.codigo), protegido.recuperacao).then(importarChaveDosDados).then(function (chave) {
            return decifrarTexto(chave, protegido);
          });
        });
      }
      return caminho.then(null, function () {
        throw erroDeCredenciais('Este backup não abre com este usuário e PIN.');
      });
    }
    if (protegido && typeof protegido.sal === 'string' && typeof protegido.iv === 'string' && typeof protegido.dados === 'string') {
      if (t.usuario == null || t.pin == null) return Promise.reject(erroDeCredenciais('Este backup não abre com este usuário e PIN.'));
      return abrirTexto(protegido, t.usuario, t.pin);
    }
    return Promise.reject(erroDanificado());
  }

  /** Formato antigo (2): texto protegido direto com usuário + PIN. */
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
      throw erroDeCredenciais('Usuário ou PIN incorretos para este arquivo.');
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
    ITERACOES_RECUPERACAO: ITERACOES_RECUPERACAO,
    VERSAO_COFRE: VERSAO_COFRE,
    disponivel: disponivel,
    normalizarUsuario: normalizarUsuario,
    usuarioValido: usuarioValido,
    pinValido: pinValido,
    motivoPinFraco: motivoPinFraco,
    pinFraco: pinFraco,
    gerarCodigoDeRecuperacao: gerarCodigoDeRecuperacao,
    normalizarCodigo: normalizarCodigo,
    registroValido: registroValido,
    temRecuperacao: temRecuperacao,
    criar: criar,
    abrir: abrir,
    abrirComCodigo: abrirComCodigo,
    definirAcesso: definirAcesso,
    novoCodigoDeRecuperacao: novoCodigoDeRecuperacao,
    lerComSessao: lerComSessao,
    conferirPin: conferirPin,
    regravar: regravar,
    protegerBackup: protegerBackup,
    abrirBackup: abrirBackup,
    protegerTexto: protegerTexto,
    abrirTexto: abrirTexto,
    esperaAposFalhas: esperaAposFalhas
  };
});
