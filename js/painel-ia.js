/*
 * Painel da Vida — a gaveta da assistente (conversa, chave, jeito e memória).
 *
 * A lógica (pedidos, leitura das respostas, marcas, memória) fica em assistente.js.
 * A conversa vai direto do navegador para o Groq ou o Gemini com a chave que você colou;
 * a chave, a memória e a conversa ficam no cofre criptografado do painel.
 * As ações que a IA sugere (tarefa, lembrete, data, meta, hábito) só acontecem com o seu clique.
 */
(function (raiz) {
  'use strict';

  var PDV = raiz.PDV = raiz.PDV || {};
  var N = PDV.nucleo;
  var A = PDV.assistente;
  if (!N || !A || typeof document === 'undefined') return;

  var api = null;
  var el, icone, botao, limpar, focar;

  var SUGESTOES = [
    'Como organizo meu dia hoje?',
    'Monta um treino rápido para agora',
    'Quais jogos da NBA valem a pena hoje?',
    'Me conta uma curiosidade de basquete',
    'Me ajuda a estudar melhor'
  ];

  var PASSOS = {
    groq: [
      ['Entre em ', ['console.groq.com/keys', 'https://console.groq.com/keys'], ' e faça login (dá para usar a conta Google).'],
      ['Toque em "Create API Key", dê um nome (ex.: painel) e copie a chave. Ela começa com gsk_.'],
      ['Cole abaixo e toque em Conectar.']
    ],
    gemini: [
      ['Entre em ', ['aistudio.google.com/apikey', 'https://aistudio.google.com/apikey'], ' com a sua conta Google.'],
      ['Toque em "Create API key" (Criar chave de API) e copie a chave. Ela começa com AIza.'],
      ['Cole abaixo e toque em Conectar.']
    ]
  };

  var PRIVACIDADE = {
    groq: 'Grátis e sem cartão, mas só para maiores de 18 anos (regra do Groq). O Groq não usa as conversas para treinar IA, mas pode guardar registros por até 30 dias. Não mande senhas, documentos nem dados de outras pessoas.',
    gemini: 'Grátis e sem cartão, mas só para maiores de 18 anos (regra do Google). No plano grátis, o Google pode usar as conversas para melhorar os produtos dele, e pessoas podem revisar trechos. Não mande senhas, documentos nem dados de outras pessoas.'
  };

  var sessao = novaSessao();

  function novaSessao() {
    return {
      controle: null, enviando: false, cancelado: false, erro: null,
      conectando: false, provedorForm: null, modelos: [], modelosDe: '', buscandoModelos: false,
      acoes: {}, aprendeu: {}, abridor: null, assinatura: ''
    };
  }

  function $(id) { return document.getElementById(id); }
  function aberto() { return !!api && api.aberto(); }
  function gavetaAberta() { var g = $('painel-ia'); return !!g && !g.hidden; }
  function ia() { return api.estado().assistente; }
  function nomeDo(provedor) { return A.PROVEDORES[provedor] ? A.PROVEDORES[provedor].nome : provedor; }
  function conectada() { var a = ia(); return !!(a.chave && a.modelo); }

  function buscar(url, opcoes, limiteMs, controleExterno) {
    var controle = controleExterno || (typeof AbortController === 'function' ? new AbortController() : null);
    var tempo = controle ? setTimeout(function () { controle.abort(); }, limiteMs) : null;
    var o = Object.assign({}, opcoes, controle ? { signal: controle.signal } : {});
    return fetch(url, o).then(function (r) {
      return r.text().then(function (corpo) {
        clearTimeout(tempo);
        return { ok: r.ok, status: r.status, corpo: corpo };
      });
    }, function (erro) {
      clearTimeout(tempo);
      throw erro;
    });
  }

  /* ---------------------------- abrir e fechar ---------------------------- */

  function marcarBotoes(abertoAgora) {
    ['botao-ia', 'barra-ia'].forEach(function (id) {
      var b = $(id);
      if (b) b.setAttribute('aria-expanded', String(abertoAgora));
    });
  }

  function abrir(abridor) {
    if (!aberto()) return;
    sessao.abridor = abridor || $('botao-ia');
    if (api.fecharMenu) api.fecharMenu();
    var notas = $('painel-notas');
    if (notas && !notas.hidden && $('fechar-notas')) $('fechar-notas').click();
    $('painel-ia').hidden = false;
    marcarBotoes(true);
    sessao.provedorForm = null;
    renderStatus();
    if (!conectada()) {
      mostrarAjustes(true);
      return;
    }
    mostrarAjustes(false, true);
    renderConversa(true);
    focar($('ia-mensagem'));
  }

  function fechar(devolverFoco) {
    var g = $('painel-ia');
    if (!g || g.hidden) return;
    g.hidden = true;
    marcarBotoes(false);
    if (devolverFoco) focar(sessao.abridor && document.body.contains(sessao.abridor) && sessao.abridor.offsetParent !== null ? sessao.abridor : $('botao-ia'));
  }

  function mostrarAjustes(mostrar, semFoco) {
    $('ia-ajustes').hidden = !mostrar;
    $('ia-chat').hidden = mostrar;
    $('ia-ajustes-botao').setAttribute('aria-expanded', String(mostrar));
    if (mostrar) {
      renderAjustes();
      carregarModelos();
      if (!semFoco) {
        var marcado = document.querySelector('input[name="ia-provedor"]:checked');
        focar(conectada() ? $('ia-estilo') : (marcado || $('ia-chave')));
      }
    } else {
      renderConversa(true);
      if (!semFoco) focar($('ia-mensagem'));
    }
  }

  /* ---------------------------- ajustes ---------------------------- */

  function provedorDoForm() {
    var marcado = document.querySelector('input[name="ia-provedor"]:checked');
    return marcado && A.provedorValido(marcado.value) ? marcado.value : ia().provedor;
  }

  function renderStatus() {
    var s = $('ia-status');
    if (!s || !aberto()) return;
    var a = ia();
    if (!conectada()) s.textContent = 'nenhuma IA conectada';
    else s.textContent = (sessao.enviando ? 'pensando… · ' : '') + nomeDo(a.provedor) + ' · ' + a.modelo;
  }

  function renderAjustes() {
    if (!aberto()) return;
    var a = ia();
    var prov = sessao.provedorForm || a.provedor;
    Array.prototype.forEach.call(document.querySelectorAll('input[name="ia-provedor"]'), function (r) {
      r.checked = r.value === prov;
    });

    var passos = $('ia-passos');
    limpar(passos);
    PASSOS[prov].forEach(function (partes) {
      passos.appendChild(el('li', null, partes.map(function (p) {
        return Array.isArray(p) ? el('a', { href: p[1], target: '_blank', rel: 'noopener noreferrer', texto: p[0] }) : p;
      })));
    });
    $('ia-privacidade').textContent = PRIVACIDADE[prov];

    var mesma = !!a.chave && a.provedor === prov;
    var campo = $('ia-chave');
    campo.placeholder = mesma ? 'Chave salva (cole outra para trocar)' : (prov === 'groq' ? 'gsk_…' : 'AIza…');
    $('ia-esquecer').hidden = !a.chave;
    var conectar = $('ia-conectar');
    conectar.textContent = sessao.conectando ? 'Conectando…' : mesma ? 'Reconectar' : 'Conectar';
    conectar.disabled = sessao.conectando;

    if (document.activeElement !== $('ia-estilo')) $('ia-estilo').value = a.estilo;
    $('ia-compartilhar').checked = a.compartilharDia;
    $('ia-diario').checked = a.lerDiario;
    $('ia-diario').disabled = !a.compartilharDia;
    renderModelos();
    renderMemorias();
  }

  function renderModelos() {
    var sel = $('ia-modelo');
    var a = ia();
    if (document.activeElement === sel) return;
    limpar(sel);
    var lista = sessao.modelosDe === a.provedor ? sessao.modelos.slice() : [];
    if (a.modelo && lista.indexOf(a.modelo) < 0) lista.unshift(a.modelo);
    if (!a.chave || !lista.length) {
      sel.appendChild(el('option', { value: '', texto: 'Conecte uma IA primeiro' }));
      sel.disabled = true;
      return;
    }
    sel.disabled = false;
    var recomendado = A.escolherModelo(a.provedor, lista);
    var preferidos = A.PROVEDORES[a.provedor].preferidos;
    function ordem(id) { var i = preferidos.indexOf(id); return i < 0 ? 99 : i; }
    lista.sort(function (x, y) { return ordem(x) - ordem(y) || (x < y ? -1 : 1); }).forEach(function (id) {
      sel.appendChild(el('option', { value: id, texto: id + (id === recomendado ? ' (recomendado)' : '') }));
    });
    sel.value = a.modelo;
  }

  /** Busca a lista de modelos da chave salva (uma vez por sessão), para o seletor. */
  function carregarModelos() {
    var a = ia();
    if (!a.chave || sessao.buscandoModelos || sessao.modelosDe === a.provedor) return;
    sessao.buscandoModelos = true;
    var provedor = a.provedor;
    var chave = a.chave;
    var p = A.pedidoModelos(provedor, chave);
    buscar(p.url, p.opcoes, 15000).then(function (r) {
      if (!r.ok) return;
      var modelos = A.lerModelos(provedor, JSON.parse(r.corpo));
      if (!modelos.length || !aberto()) return;
      var atual = ia();
      if (atual.provedor !== provedor || atual.chave !== chave) return;
      sessao.modelos = modelos;
      sessao.modelosDe = provedor;
      if (modelos.indexOf(atual.modelo) < 0) {
        atual.modelo = A.escolherModelo(provedor, modelos);
        api.persistir();
        renderStatus();
      }
      renderModelos();
    }).catch(function () { /* sem lista: fica o modelo salvo */ }).then(function () {
      sessao.buscandoModelos = false;
    });
  }

  function conectar(ev) {
    ev.preventDefault();
    if (!aberto() || sessao.conectando) return;
    var a = ia();
    var provedor = provedorDoForm();
    var campo = $('ia-chave');
    var erroEl = $('ia-chave-erro');
    var chave = campo.value.trim();
    if (!chave && a.chave && a.provedor === provedor) chave = a.chave;
    var aviso = A.conferirChave(provedor, chave);
    if (aviso && !/costumam começar/.test(aviso)) {
      erroEl.textContent = aviso;
      focar(campo);
      return;
    }
    erroEl.textContent = '';
    sessao.conectando = true;
    renderAjustes();
    var p = A.pedidoModelos(provedor, chave);
    buscar(p.url, p.opcoes, 15000).then(function (r) {
      if (!r.ok) throw Object.assign(new Error(A.erroAmigavel(provedor, r.status, r.corpo)), { http: true });
      var modelos = A.lerModelos(provedor, JSON.parse(r.corpo));
      if (!modelos.length) throw Object.assign(new Error('A chave funcionou, mas não veio nenhum modelo de conversa. Tente mais tarde.'), { http: true });
      if (!aberto()) return;
      var atual = ia();
      atual.provedor = provedor;
      atual.chave = chave;
      atual.modelo = A.escolherModelo(provedor, modelos);
      sessao.modelos = modelos;
      sessao.modelosDe = provedor;
      sessao.provedorForm = null;
      api.persistir();
      campo.value = '';
      sessao.conectando = false;
      renderStatus();
      api.avisar('Assistente conectada ao ' + nomeDo(provedor) + '. Modelo: ' + atual.modelo + '.');
      mostrarAjustes(false);
    }).catch(function (erro) {
      sessao.conectando = false;
      if (!aberto()) return;
      var texto = erro && erro.http ? erro.message
        : erro instanceof SyntaxError ? 'A resposta veio num formato estranho. Tente de novo.'
          : A.erroAmigavel(provedor, 0);
      erroEl.textContent = texto + (aviso ? ' ' + aviso : '');
      renderAjustes();
      focar(campo);
    });
  }

  function esquecerChave() {
    if (!aberto()) return;
    var a = ia();
    var provedor = a.provedor;
    pararPedido();
    a.chave = '';
    a.modelo = '';
    sessao.modelos = [];
    sessao.modelosDe = '';
    api.persistir();
    renderAjustes();
    renderStatus();
    $('ia-chave-erro').textContent = '';
    focar($('ia-chave'));
    api.avisar('Chave apagada do painel. Para desligar de vez, apague a chave também no site do ' + nomeDo(provedor) + '.');
  }

  /* ---------------------------- memória ---------------------------- */

  function renderMemorias() {
    var ul = $('ia-memorias');
    if (!ul || !aberto()) return;
    var a = ia();
    limpar(ul);
    if (!a.memorias.length) {
      ul.appendChild(el('li', { classe: 'vazio', texto: 'Nada ainda. Converse e ela vai aprendendo, ou ensine algo abaixo.' }));
    }
    a.memorias.slice().reverse().forEach(function (m) {
      ul.appendChild(el('li', { 'data-id': m.id }, [
        el('span', { texto: m.texto }),
        botao(null, {
          classe: 'botao-icone botao-acoes',
          icone: 'lixeira',
          ariaLabel: 'Esquecer: ' + m.texto,
          titulo: 'Esquecer',
          clique: function () { esquecerMemoria(m.id, true); }
        })
      ]));
    });
    $('ia-apagar-memoria').disabled = !a.memorias.length;
  }

  function esquecerMemoria(id, comFoco) {
    if (!aberto()) return;
    var a = ia();
    var i = -1;
    a.memorias.forEach(function (m, k) { if (m.id === id) i = k; });
    if (i < 0) return;
    var m = a.memorias.splice(i, 1)[0];
    api.persistir();
    renderMemorias();
    renderConversa(true);
    if (comFoco) focar(document.querySelector('#ia-memorias .botao-acoes') || $('ia-nova-memoria'));
    api.avisar('Esquecido: ' + (m.texto.length > 50 ? m.texto.slice(0, 49) + '…' : m.texto), {
      acao: {
        rotulo: 'Desfazer',
        executar: function () {
          if (!aberto()) return;
          var atual = ia();
          if (atual.memorias.some(function (x) { return x.id === m.id; })) return;
          atual.memorias.splice(Math.min(i, atual.memorias.length), 0, m);
          api.persistir();
          renderMemorias();
          renderConversa(true);
        }
      }
    });
  }

  function ensinar(ev) {
    ev.preventDefault();
    if (!aberto()) return;
    var campo = $('ia-nova-memoria');
    var texto = N.limparTextoCurto(campo.value, A.LIMITE_MEMORIA);
    if (!texto) {
      focar(campo);
      return;
    }
    var entraram = A.guardarMemorias(ia().memorias, [texto], api.hoje());
    if (!entraram.length) {
      api.avisar('Isso já está na memória.');
      return;
    }
    api.persistir();
    campo.value = '';
    renderMemorias();
    focar(campo);
  }

  function apagarMemoriaToda() {
    if (!aberto()) return;
    var a = ia();
    if (!a.memorias.length) return;
    var copia = a.memorias.slice();
    a.memorias.length = 0;
    api.persistir();
    renderMemorias();
    renderConversa(true);
    focar($('ia-nova-memoria'));
    api.avisar('Memória apagada (' + copia.length + (copia.length === 1 ? ' item).' : ' itens).'), {
      duracao: 12000,
      acao: {
        rotulo: 'Desfazer',
        executar: function () {
          if (!aberto()) return;
          var atual = ia();
          atual.memorias.length = 0;
          copia.forEach(function (m) { atual.memorias.push(m); });
          api.persistir();
          renderMemorias();
          renderConversa(true);
        }
      }
    });
  }

  /* ---------------------------- texto das mensagens ---------------------------- */

  /** **negrito** e `código`, sempre como texto (nada de HTML vindo da IA). */
  function emLinha(texto) {
    var partes = [];
    var re = /\*\*([^*\n]+)\*\*|`([^`\n]+)`/g;
    var i = 0;
    var m;
    while ((m = re.exec(texto))) {
      if (m.index > i) partes.push(texto.slice(i, m.index));
      partes.push(m[1] !== undefined ? el('strong', { texto: m[1] }) : el('code', { texto: m[2] }));
      i = re.lastIndex;
    }
    if (i < texto.length) partes.push(texto.slice(i));
    return partes;
  }

  /** Parágrafos e listas simples ("- " e "1. ") a partir do texto da IA. */
  function blocos(texto) {
    var saida = [];
    var paragrafo = [];
    var lista = null;
    var tipo = '';
    function fecharParagrafo() {
      if (!paragrafo.length) return;
      var filhos = [];
      paragrafo.forEach(function (linha, k) {
        if (k) filhos.push(el('br'));
        filhos = filhos.concat(emLinha(linha));
      });
      saida.push(el('p', null, filhos));
      paragrafo = [];
    }
    function abrirLista(t, inicio) {
      if (tipo === t) return;
      fecharParagrafo();
      lista = el(t, t === 'ol' && inicio > 1 ? { start: inicio } : null);
      tipo = t;
      saida.push(lista);
    }
    String(texto).replace(/\r\n?/g, '\n').split('\n').forEach(function (bruta) {
      var l = bruta.trim();
      var m;
      if (!l) {
        fecharParagrafo();
        tipo = '';
        return;
      }
      if ((m = /^[-*•]\s+(.+)$/.exec(l))) {
        abrirLista('ul');
        lista.appendChild(el('li', null, emLinha(m[1])));
        return;
      }
      if ((m = /^(\d{1,2})[.)]\s+(.+)$/.exec(l))) {
        abrirLista('ol', Number(m[1]));
        lista.appendChild(el('li', null, emLinha(m[2])));
        return;
      }
      if ((m = /^#{1,6}\s+(.+)$/.exec(l))) {
        fecharParagrafo();
        tipo = '';
        saida.push(el('p', null, [el('strong', null, emLinha(m[1]))]));
        return;
      }
      tipo = '';
      paragrafo.push(l);
    });
    fecharParagrafo();
    return saida;
  }

  /* ---------------------------- ações sugeridas ---------------------------- */

  var NOMES_ACAO = { tarefa: 'Criar tarefa', lembrete: 'Criar lembrete', data: 'Marcar no calendário', meta: 'Criar meta', habito: 'Criar hábito' };

  function rotuloDaAcao(acao) {
    if (acao.tipo === 'lembrete') return NOMES_ACAO.lembrete + ': ' + acao.hora + ' ' + acao.texto;
    if (acao.tipo === 'data') return NOMES_ACAO.data + ': ' + N.dataCurta(acao.data) + ' ' + acao.titulo;
    return NOMES_ACAO[acao.tipo] + ': ' + acao.texto;
  }

  function executarAcao(em, k) {
    if (!aberto()) return;
    var grupo = sessao.acoes[em];
    if (!grupo || grupo.feitas[k]) return;
    var acao = grupo.lista[k];
    var e = api.estado();
    var hoje = api.hoje();
    var msg = '';
    if (acao.tipo === 'tarefa') {
      var t = N.criarTarefa(acao.texto, 'hoje', hoje, {});
      if (!t) return;
      e.tarefas.push(t);
      msg = 'Tarefa criada em "Vou fazer hoje".';
    } else if (acao.tipo === 'lembrete') {
      if (e.lembretes.itens.length >= 100) {
        api.avisar('Limite de 100 lembretes. Apague algum antes.', { tipo: 'erro' });
        return;
      }
      var agora = api.agora();
      var minutos = Number(acao.hora.slice(0, 2)) * 60 + Number(acao.hora.slice(3, 5));
      var dia = minutos > agora.getHours() * 60 + agora.getMinutes() ? hoje : N.adicionarDias(hoje, 1);
      e.lembretes.itens.push({ id: N.gerarId('l'), texto: acao.texto, hora: acao.hora, repetir: 'uma-vez', diaSemana: null, data: dia });
      msg = 'Lembrete criado para ' + (dia === hoje ? 'hoje' : 'amanhã') + ' às ' + acao.hora + '.';
    } else if (acao.tipo === 'data') {
      if (e.datas.length >= 500) {
        api.avisar('Limite de 500 datas importantes.', { tipo: 'erro' });
        return;
      }
      e.datas.push({ id: N.gerarId('d'), titulo: acao.titulo, data: acao.data, tipo: 'evento', anual: false });
      msg = 'Marcado no calendário: ' + N.dataCurta(acao.data) + ', ' + acao.titulo + '.';
    } else if (acao.tipo === 'meta') {
      if (e.metas.length >= 50) {
        api.avisar('Limite de 50 metas.', { tipo: 'erro' });
        return;
      }
      e.metas.push({ id: N.gerarId('m'), titulo: acao.texto, progresso: 0, criadaEm: hoje });
      msg = 'Meta criada.';
    } else if (acao.tipo === 'habito') {
      if (e.habitos.length >= 50) {
        api.avisar('Limite de 50 hábitos.', { tipo: 'erro' });
        return;
      }
      e.habitos.push({ id: N.gerarId('h'), nome: acao.texto, criadoEm: hoje, marcas: {} });
      msg = 'Hábito criado.';
    } else {
      return;
    }
    grupo.feitas[k] = true;
    api.persistir();
    api.renderTudo();
    renderConversa(true);
    var feito = document.querySelector('#ia-conversa [data-acao-de="' + em + '"][data-indice="' + k + '"]');
    var proximo = document.querySelector('#ia-conversa [data-acao-de="' + em + '"]:not([disabled])');
    focar(proximo || feito || $('ia-mensagem'));
    api.avisar(msg);
  }

  /* ---------------------------- conversa ---------------------------- */

  function renderSugestoes(mostrar) {
    var caixa = $('ia-sugestoes');
    limpar(caixa);
    if (!mostrar) return;
    SUGESTOES.forEach(function (s) {
      caixa.appendChild(botao(s, { classe: 'botao-pequeno', clique: function () { enviar(s); } }));
    });
  }

  function mensagemNaTela(m) {
    var eu = m.papel === 'eu';
    var filhos = [el('span', { classe: 'ia-quem', texto: eu ? 'Você' : 'Assistente' })];
    if (eu) {
      filhos.push(el('p', { texto: m.texto }));
    } else {
      filhos = filhos.concat(blocos(m.texto));
      var grupo = m.em ? sessao.acoes[m.em] : null;
      if (grupo) {
        filhos.push(el('div', { classe: 'ia-acoes', role: 'group', 'aria-label': 'Sugestões para confirmar' }, grupo.lista.map(function (acao, k) {
          var feita = !!grupo.feitas[k];
          var b = botao(feita ? 'Feito: ' + rotuloDaAcao(acao).replace(/^[^:]+: /, '') : rotuloDaAcao(acao), {
            classe: 'botao-pequeno',
            icone: feita ? 'check' : 'mais',
            clique: function () { executarAcao(m.em, k); }
          });
          b.setAttribute('data-acao-de', String(m.em));
          b.setAttribute('data-indice', String(k));
          if (feita) b.disabled = true;
          return b;
        })));
      }
      var ids = m.em ? sessao.aprendeu[m.em] : null;
      if (ids) {
        ia().memorias.filter(function (x) { return ids.indexOf(x.id) >= 0; }).forEach(function (mem) {
          filhos.push(el('p', { classe: 'ia-aprendeu' }, [
            icone('brilho'),
            el('span', { texto: 'Guardei na memória: ' + mem.texto }),
            botao('Esquecer', {
              ariaLabel: 'Esquecer: ' + mem.texto,
              clique: function () { esquecerMemoria(mem.id, false); focar($('ia-mensagem')); }
            })
          ]));
        });
      }
    }
    return el('li', { classe: 'ia-msg ' + (eu ? 'ia-msg-eu' : 'ia-msg-ia') }, filhos);
  }

  /** Desenha a conversa. Sem "forcar", só se mudou algo (para não tirar o foco à toa). */
  function renderConversa(forcar) {
    var ol = $('ia-conversa');
    if (!ol || !aberto() || !gavetaAberta()) return;
    var a = ia();
    var ultima = a.conversa[a.conversa.length - 1];
    var assinatura = [a.conversa.length, ultima ? ultima.em : 0, sessao.enviando, sessao.erro ? sessao.erro.texto : '', conectada(), a.memorias.length].join('|');
    if (!forcar && assinatura === sessao.assinatura) return;
    sessao.assinatura = assinatura;
    limpar(ol);

    if (!conectada()) {
      ol.appendChild(el('li', { classe: 'ia-boas-vindas' }, [
        el('p', { texto: 'Oi! Eu sou a assistente do painel. Para conversar, conecte uma IA grátis (Groq ou Gemini) com a sua própria chave. Leva uns 2 minutos.' }),
        botao('Conectar uma IA', { classe: 'botao-primario', icone: 'engrenagem', clique: function () { mostrarAjustes(true); } })
      ]));
      renderSugestoes(false);
      return;
    }

    if (!a.conversa.length && !sessao.enviando) {
      ol.appendChild(el('li', { classe: 'ia-boas-vindas' }, [
        el('p', { texto: 'Pergunte o que quiser: organizar o dia, treino, estudos, NBA… Eu também deixo tarefas, lembretes e datas prontos para você confirmar com um clique.' }),
        el('p', {
          classe: 'dica',
          texto: 'Vai para o ' + nomeDo(a.provedor) + ': a sua mensagem, o que eu sei sobre você' +
            (a.compartilharDia ? ' e um resumo do dia' : '') + '. Dá para mudar isso nos ajustes.'
        })
      ]));
    }
    a.conversa.forEach(function (m) { ol.appendChild(mensagemNaTela(m)); });

    if (sessao.enviando) {
      ol.appendChild(el('li', { classe: 'ia-msg ia-msg-ia', 'aria-busy': 'true' }, [
        el('span', { classe: 'ia-quem', texto: 'Assistente' }),
        el('p', { classe: 'ia-pensando', texto: 'Pensando' })
      ]));
    }
    if (sessao.erro) {
      var podeRepetir = !!ultima && ultima.papel === 'eu';
      ol.appendChild(el('li', { classe: 'ia-erro' }, [
        el('p', { texto: sessao.erro.texto }),
        podeRepetir ? botao('Tentar de novo', { classe: 'botao-pequeno', icone: 'reiniciar', clique: tentarDeNovo }) : null
      ]));
    }
    renderSugestoes(!a.conversa.length && !sessao.enviando);
    ol.scrollTop = ol.scrollHeight;
  }

  function contexto() {
    var e = api.estado();
    var b = e.basquete || {};
    var dados = PDV.extrasDados || {};
    var nomeDoTime = '';
    if (b.time && PDV.basquete) {
      var t = PDV.basquete.TIMES.filter(function (x) { return x.sigla === b.time; })[0];
      nomeDoTime = t ? t.nome : '';
    }
    var treino = '';
    try { treino = api.resumoDoTreino(); } catch (x) { treino = ''; }
    return A.montarContexto({
      estado: e,
      hoje: api.hoje(),
      agora: api.agora(),
      clima: typeof dados.climaResumo === 'function' ? dados.climaResumo() : '',
      treino: treino,
      jogos: typeof dados.jogosResumo === 'function' ? dados.jogosResumo(b.time) : [],
      incluirDiario: e.assistente.lerDiario,
      nomeDoTime: nomeDoTime
    });
  }

  function enviar(texto) {
    if (!aberto() || sessao.enviando) return;
    if (!conectada()) {
      mostrarAjustes(true);
      return;
    }
    var limpo = String(texto || '').trim().slice(0, 4000);
    if (!limpo) return;
    var a = ia();
    a.conversa.push({ papel: 'eu', texto: limpo, em: Date.now() });
    A.podarConversa(a.conversa);
    api.persistir();
    sessao.erro = null;
    pedirResposta();
  }

  function tentarDeNovo() {
    if (!aberto() || sessao.enviando) return;
    sessao.erro = null;
    pedirResposta();
    focar($('ia-mensagem'));
  }

  function pararPedido() {
    if (sessao.controle) {
      sessao.cancelado = true;
      sessao.controle.abort();
    }
    sessao.controle = null;
    sessao.enviando = false;
  }

  function pedirResposta() {
    var e = api.estado();
    var a = e.assistente;
    var provedor = a.provedor;
    var sistema = A.montarSistema({
      nome: e.config.nome,
      estilo: a.estilo,
      memorias: a.memorias.map(function (m) { return m.texto; }),
      contexto: a.compartilharDia ? contexto() : ''
    });
    var pedido = A.pedidoConversa(provedor, a.modelo, a.chave, sistema, a.conversa);
    var controle = typeof AbortController === 'function' ? new AbortController() : null;
    sessao.controle = controle;
    sessao.cancelado = false;
    sessao.enviando = true;
    renderStatus();
    renderConversa(true);
    $('ia-anuncio').textContent = 'Mensagem enviada. Esperando a resposta.';

    buscar(pedido.url, pedido.opcoes, 60000, controle).then(function (r) {
      if (!r.ok) throw Object.assign(new Error(A.erroAmigavel(provedor, r.status, r.corpo)), { http: true });
      return A.lerResposta(provedor, JSON.parse(r.corpo));
    }).then(function (res) {
      if (sessao.controle !== controle || !aberto()) return;
      var bruto = res.texto.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
      var marcas = A.extrairMarcas(bruto);
      var texto = marcas.texto || (marcas.acoes.length ? 'Deixei pronto para você confirmar:' : 'Anotado!');
      if (res.cortada) texto += '\n\n(A resposta foi cortada por ser longa. Peça "continue" para ver o resto.)';
      var em = Date.now();
      var atual = ia();
      atual.conversa.push({ papel: 'ia', texto: texto, em: em });
      A.podarConversa(atual.conversa);
      var entraram = A.guardarMemorias(atual.memorias, marcas.memorias, api.hoje());
      if (marcas.acoes.length) sessao.acoes[em] = { lista: marcas.acoes, feitas: {} };
      if (entraram.length) sessao.aprendeu[em] = entraram.map(function (m) { return m.id; });
      api.persistir();
      $('ia-anuncio').textContent = 'Resposta: ' + (texto.length > 600 ? texto.slice(0, 599) + '…' : texto);
    }).catch(function (erro) {
      if (sessao.controle !== controle) return;
      var texto;
      if (erro && erro.name === 'AbortError') texto = sessao.cancelado ? '' : 'A IA demorou demais para responder. Tente de novo.';
      else if (erro && (erro.http || erro.codigo)) texto = erro.message;
      else if (erro instanceof SyntaxError) texto = 'A resposta veio num formato estranho. Tente de novo.';
      else texto = A.erroAmigavel(provedor, 0);
      sessao.erro = texto ? { texto: texto } : null;
      if (texto) $('ia-anuncio').textContent = texto;
    }).then(function () {
      if (sessao.controle === controle) {
        sessao.controle = null;
        sessao.enviando = false;
      }
      if (!aberto()) return;
      renderStatus();
      renderConversa(true);
      renderMemorias();
    });
  }

  function apagarConversa() {
    if (!aberto()) return;
    var a = ia();
    if (!a.conversa.length && !sessao.erro) return;
    pararPedido();
    var copia = a.conversa.slice();
    a.conversa.length = 0;
    sessao.erro = null;
    sessao.acoes = {};
    sessao.aprendeu = {};
    api.persistir();
    renderStatus();
    renderConversa(true);
    focar($('ia-mensagem'));
    if (!copia.length) return;
    api.avisar('Conversa apagada. A memória continua.', {
      acao: {
        rotulo: 'Desfazer',
        executar: function () {
          if (!aberto()) return;
          var atual = ia();
          if (atual.conversa.length) return;
          copia.forEach(function (m) { atual.conversa.push(m); });
          api.persistir();
          renderConversa(true);
        }
      }
    });
  }

  function ajustarAltura() {
    var t = $('ia-mensagem');
    t.style.height = 'auto';
    t.style.height = Math.min(t.scrollHeight + 4, 160) + 'px';
  }

  /* ---------------------------- ligar a tela ---------------------------- */

  function ligar() {
    if (!$('painel-ia')) return;
    ['botao-ia', 'barra-ia'].forEach(function (id) {
      var b = $(id);
      if (!b) return;
      b.addEventListener('click', function () {
        if (gavetaAberta()) fechar(true);
        else abrir(b);
      });
    });
    $('fechar-ia').addEventListener('click', function () { fechar(true); });
    $('painel-ia').addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        fechar(true);
      }
    });
    // Uma gaveta por vez: abriu as anotações, a assistente fecha.
    var notas = $('painel-notas');
    if (notas && typeof MutationObserver === 'function') {
      new MutationObserver(function () {
        if (!notas.hidden && gavetaAberta()) fechar(false);
      }).observe(notas, { attributes: true, attributeFilter: ['hidden'] });
    }

    $('ia-ajustes-botao').addEventListener('click', function () {
      mostrarAjustes($('ia-ajustes').hidden);
    });
    $('ia-voltar').addEventListener('click', function () { mostrarAjustes(false); });

    Array.prototype.forEach.call(document.querySelectorAll('input[name="ia-provedor"]'), function (r) {
      r.addEventListener('change', function () {
        sessao.provedorForm = provedorDoForm();
        $('ia-chave-erro').textContent = '';
        renderAjustes();
      });
    });
    $('form-ia-chave').addEventListener('submit', conectar);
    $('ia-esquecer').addEventListener('click', esquecerChave);
    $('ia-estilo').addEventListener('change', function (ev) {
      if (!aberto() || !A.ESTILOS[ev.target.value]) return;
      ia().estilo = ev.target.value;
      api.persistir();
    });
    $('ia-modelo').addEventListener('change', function (ev) {
      if (!aberto() || !ev.target.value) return;
      ia().modelo = ev.target.value;
      api.persistir();
      renderStatus();
    });
    $('ia-compartilhar').addEventListener('change', function (ev) {
      if (!aberto()) return;
      ia().compartilharDia = ev.target.checked;
      api.persistir();
      $('ia-diario').disabled = !ev.target.checked;
    });
    $('ia-diario').addEventListener('change', function (ev) {
      if (!aberto()) return;
      ia().lerDiario = ev.target.checked;
      api.persistir();
    });
    $('form-ia-memoria').addEventListener('submit', ensinar);
    $('ia-apagar-memoria').addEventListener('click', apagarMemoriaToda);

    $('form-ia').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var t = $('ia-mensagem');
      if (sessao.enviando || !t.value.trim()) return;
      var texto = t.value;
      t.value = '';
      ajustarAltura();
      enviar(texto);
    });
    $('ia-mensagem').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
        ev.preventDefault();
        if (typeof $('form-ia').requestSubmit === 'function') $('form-ia').requestSubmit();
        else $('form-ia').dispatchEvent(new Event('submit', { cancelable: true }));
      }
    });
    $('ia-mensagem').addEventListener('input', ajustarAltura);
    $('ia-limpar').addEventListener('click', apagarConversa);
  }

  /* ---------------------------- ganchos do app ---------------------------- */

  function preparar(a) {
    api = a;
    el = a.el;
    icone = a.icone;
    botao = a.botao;
    limpar = a.limpar;
    focar = a.focar;
    ligar();
  }

  function renderizar() {
    if (!aberto() || !gavetaAberta()) return;
    renderStatus();
    if (!$('ia-ajustes').hidden) renderAjustes();
    else renderConversa(false);
  }

  /** O painel trancou (ou apagou tudo): fecha a gaveta e tira da tela tudo o que é pessoal. */
  function reiniciar() {
    pararPedido();
    fechar(false);
    sessao = novaSessao();
    ['ia-conversa', 'ia-memorias', 'ia-sugestoes', 'ia-passos'].forEach(function (id) {
      var n = $(id);
      if (n) limpar(n);
    });
    ['ia-status', 'ia-anuncio', 'ia-chave-erro'].forEach(function (id) {
      var n = $(id);
      if (n) n.textContent = '';
    });
    ['ia-chave', 'ia-mensagem', 'ia-nova-memoria'].forEach(function (id) {
      var n = $(id);
      if (n) n.value = '';
    });
    var aj = $('ia-ajustes');
    if (aj) aj.hidden = true;
    var chat = $('ia-chat');
    if (chat) chat.hidden = false;
  }

  PDV.extras = Array.isArray(PDV.extras) ? PDV.extras : [];
  PDV.extras.push({ preparar: preparar, renderizar: renderizar, reiniciar: reiniciar, aoApagar: reiniciar });
})(typeof self !== 'undefined' ? self : this);
