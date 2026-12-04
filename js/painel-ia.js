/*
 * Painel da Vida — a gaveta da assistente (conversa, chave, jeito e memória).
 *
 * A lógica (pedidos, leitura das respostas, marcas, memória) fica em assistente.js.
 * A conversa vai direto do navegador para o Groq ou o Gemini com a chave que você colou.
 * Com as duas chaves salvas, se a primeira IA falhar (limite do plano grátis, chave recusada,
 * fora do ar), a outra responde na mesma hora.
 * As chaves, a memória e a conversa ficam no cofre criptografado do painel.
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
      ['Toque em "Create API key" (Criar chave de API) e copie a chave. Ela começa com AQ. (as mais antigas começam com AIza).'],
      ['Cole abaixo e toque em Conectar.']
    ]
  };

  var PRIVACIDADE = {
    groq: 'Grátis e sem cartão, mas só para maiores de 18 anos (regra do Groq). O Groq não usa as conversas para treinar IA, mas pode guardar registros por até 30 dias. Não mande senhas, documentos nem dados de outras pessoas.',
    gemini: 'Grátis e sem cartão, mas só para maiores de 18 anos (regra do Google). No plano grátis, o Google pode usar as conversas para melhorar os produtos dele, e pessoas podem revisar trechos. Não mande senhas, documentos nem dados de outras pessoas.'
  };

  var AVISO_DUAS = 'Com as duas chaves salvas, a conversa pode ir para qualquer um dos dois serviços.';

  var sessao = novaSessao();

  function novaSessao() {
    return {
      pedido: null, enviando: false, tentando: '', erro: null,
      descanso: {}, trocas: {},
      conectando: false, provedorForm: null,
      modelos: { groq: [], gemini: [] }, modelosDe: {}, buscando: {},
      acoes: {}, aprendeu: {}, abridor: null, assinatura: ''
    };
  }

  function $(id) { return document.getElementById(id); }
  function aberto() { return !!api && api.aberto(); }
  function gavetaAberta() { var g = $('painel-ia'); return !!g && !g.hidden; }
  function ia() { return api.estado().assistente; }
  function nomeDo(provedor) { return A.PROVEDORES[provedor] ? A.PROVEDORES[provedor].nome : provedor; }
  function curto(provedor) { return A.nomeCurto(provedor); }
  /** Ordem em que as IAs seriam tentadas agora (vazia = nenhuma conectada). */
  function ordem() { return A.ordemDeTentativa(ia(), sessao.descanso, Date.now()); }
  function conectada() { var a = ia(); return A.prontoPara(a, 'groq') || A.prontoPara(a, 'gemini'); }
  function duasProntas() { var a = ia(); return A.prontoPara(a, 'groq') && A.prontoPara(a, 'gemini'); }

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

  /** O serviço escolhido nos botões Groq/Gemini (é a chave que o formulário mostra e edita). */
  function provedorDoForm() {
    var p = sessao.provedorForm;
    return A.provedorValido(p) ? p : ia().provedor;
  }

  function renderStatus() {
    var s = $('ia-status');
    if (!s || !aberto()) return;
    var a = ia();
    var fila = ordem();
    if (!fila.length) {
      s.textContent = 'nenhuma IA conectada';
      return;
    }
    var agora = sessao.enviando && sessao.tentando ? sessao.tentando : fila[0];
    var reserva = fila.filter(function (p) { return p !== agora; })[0];
    s.textContent = (sessao.enviando ? 'pensando… · ' : '') + nomeDo(agora) + ' · ' + a.modelos[agora] +
      (reserva ? ' · reserva: ' + curto(reserva) : '');
  }

  function renderAjustes() {
    if (!aberto()) return;
    var a = ia();
    var prov = provedorDoForm();
    var duas = duasProntas();
    Array.prototype.forEach.call(document.querySelectorAll('input[name="ia-provedor"]'), function (r) {
      r.checked = r.value === prov;
    });
    $('ia-chaves-situacao').textContent = ['groq', 'gemini'].map(function (p) {
      return curto(p) + ': ' + (A.prontoPara(a, p) ? 'chave salva' + (a.provedor === p && duas ? ' (usada primeiro)' : '') : 'sem chave');
    }).join(' · ');

    var passos = $('ia-passos');
    limpar(passos);
    PASSOS[prov].forEach(function (partes) {
      passos.appendChild(el('li', null, partes.map(function (p) {
        return Array.isArray(p) ? el('a', { href: p[1], target: '_blank', rel: 'noopener noreferrer', texto: p[0] }) : p;
      })));
    });
    $('ia-privacidade').textContent = PRIVACIDADE[prov] + (duas ? ' ' + AVISO_DUAS : '');

    var salva = !!a.chaves[prov];
    var campo = $('ia-chave');
    $('ia-chave-rotulo').textContent = 'Chave do ' + curto(prov);
    campo.placeholder = salva ? 'Chave salva (cole outra para trocar)' : (prov === 'groq' ? 'gsk_…' : 'AQ.… ou AIza…');
    var esquecer = $('ia-esquecer');
    esquecer.hidden = !salva;
    esquecer.textContent = 'Esquecer a chave do ' + curto(prov);
    var conectar = $('ia-conectar');
    conectar.textContent = sessao.conectando ? 'Conectando…' : salva ? 'Reconectar' : 'Conectar';
    conectar.disabled = sessao.conectando;

    var faltam = ['groq', 'gemini'].filter(function (p) { return !A.prontoPara(a, p); });
    $('ia-duas-dica').textContent = duas
      ? 'As duas chaves estão salvas. Quando a primeira estourar o limite do plano grátis, recusar a chave ou sair do ar, a outra responde na hora.'
      : (faltam.length === 2 ? 'Salve a chave do Groq e a do Gemini' : 'Salve também a chave do ' + curto(faltam[0])) +
        ': quando uma IA estourar o limite do plano grátis, a outra responde na hora.';
    var principal = $('ia-principal');
    if (document.activeElement !== principal) principal.value = a.provedor;
    principal.disabled = !duas;
    $('ia-trocar').checked = a.trocar;
    $('ia-trocar').disabled = !duas;

    if (document.activeElement !== $('ia-estilo')) $('ia-estilo').value = a.estilo;
    $('ia-compartilhar').checked = a.compartilharDia;
    $('ia-diario').checked = a.lerDiario;
    $('ia-diario').disabled = !a.compartilharDia;
    renderModelos();
    renderMemorias();
  }

  /** Seletor de modelo do serviço escolhido no formulário. */
  function renderModelos() {
    var sel = $('ia-modelo');
    var a = ia();
    var prov = provedorDoForm();
    $('ia-modelo-rotulo').textContent = 'Modelo do ' + curto(prov);
    if (document.activeElement === sel) return;
    limpar(sel);
    var lista = sessao.modelosDe[prov] ? sessao.modelos[prov].slice() : [];
    var salvo = a.modelos[prov];
    if (salvo && lista.indexOf(salvo) < 0) lista.unshift(salvo);
    if (!a.chaves[prov] || !lista.length) {
      sel.appendChild(el('option', { value: '', texto: 'Conecte o ' + curto(prov) + ' primeiro' }));
      sel.disabled = true;
      return;
    }
    sel.disabled = false;
    var recomendado = A.escolherModelo(prov, lista);
    var preferidos = A.PROVEDORES[prov].preferidos;
    function posicao(id) { var i = preferidos.indexOf(id); return i < 0 ? 99 : i; }
    lista.sort(function (x, y) { return posicao(x) - posicao(y) || (x < y ? -1 : 1); }).forEach(function (id) {
      sel.appendChild(el('option', { value: id, texto: id + (id === recomendado ? ' (recomendado)' : '') }));
    });
    sel.value = salvo;
  }

  /** Busca a lista de modelos da chave salva do serviço do formulário (uma vez por sessão). */
  function carregarModelos() {
    var a = ia();
    var provedor = provedorDoForm();
    var chave = a.chaves[provedor];
    if (!chave || sessao.buscando[provedor] || sessao.modelosDe[provedor]) return;
    sessao.buscando[provedor] = true;
    var p = A.pedidoModelos(provedor, chave);
    buscar(p.url, p.opcoes, 15000).then(function (r) {
      if (!r.ok) return;
      var modelos = A.lerModelos(provedor, JSON.parse(r.corpo));
      if (!modelos.length || !aberto()) return;
      var atual = ia();
      if (atual.chaves[provedor] !== chave) return;
      sessao.modelos[provedor] = modelos;
      sessao.modelosDe[provedor] = true;
      if (modelos.indexOf(atual.modelos[provedor]) < 0) {
        atual.modelos[provedor] = A.escolherModelo(provedor, modelos);
        api.persistir();
        renderStatus();
      }
      renderModelos();
    }).catch(function () { /* sem lista: fica o modelo salvo */ }).then(function () {
      sessao.buscando[provedor] = false;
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
    if (!chave && a.chaves[provedor]) chave = a.chaves[provedor];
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
      atual.chaves[provedor] = chave;
      atual.modelos[provedor] = A.escolherModelo(provedor, modelos);
      // A primeira chave salva vira a IA usada primeiro; a segunda entra como reserva.
      if (!A.prontoPara(atual, A.outroProvedor(provedor))) atual.provedor = provedor;
      delete sessao.descanso[provedor];
      sessao.modelos[provedor] = modelos;
      sessao.modelosDe[provedor] = true;
      sessao.provedorForm = null;
      api.persistir();
      campo.value = '';
      sessao.conectando = false;
      renderStatus();
      var duas = duasProntas();
      api.avisar(curto(provedor) + ' conectado. Modelo: ' + atual.modelos[provedor] + '.' +
        (duas ? ' As duas chaves estão salvas: se ' + (atual.trocar ? 'uma falhar ou estourar o limite, a outra responde.' : 'quiser a troca automática, ligue nos ajustes.') : ''));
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
    var provedor = provedorDoForm();
    var outro = A.outroProvedor(provedor);
    if (!a.chaves[provedor]) return;
    pararPedido();
    a.chaves[provedor] = '';
    a.modelos[provedor] = '';
    if (a.provedor === provedor && A.prontoPara(a, outro)) a.provedor = outro;
    delete sessao.descanso[provedor];
    sessao.modelos[provedor] = [];
    sessao.modelosDe[provedor] = false;
    api.persistir();
    renderAjustes();
    renderStatus();
    $('ia-chave-erro').textContent = '';
    focar($('ia-chave'));
    api.avisar('Chave do ' + curto(provedor) + ' apagada do painel. Para desligar de vez, apague a chave também no site do ' + nomeDo(provedor) + '.' +
      (A.prontoPara(a, outro) ? ' A assistente continua com o ' + curto(outro) + '.' : ''));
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
      if (m.em && sessao.trocas[m.em]) filhos.push(el('p', { classe: 'dica', texto: sessao.trocas[m.em] }));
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
    var fila = A.ordemDeTentativa(a, {}, 0);
    var assinatura = [a.conversa.length, ultima ? ultima.em : 0, sessao.enviando, sessao.erro ? sessao.erro.texto : '', fila.join(','), a.compartilharDia, a.memorias.length].join('|');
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
      var destino = fila.length > 1
        ? 'o ' + curto(fila[0]) + ' (ou o ' + curto(fila[1]) + ', se o ' + curto(fila[0]) + ' falhar)'
        : 'o ' + nomeDo(fila[0]);
      var falta = fila.length === 1 && !A.prontoPara(a, A.outroProvedor(fila[0])) ? A.outroProvedor(fila[0]) : '';
      ol.appendChild(el('li', { classe: 'ia-boas-vindas' }, [
        el('p', { texto: 'Pergunte o que quiser: organizar o dia, treino, estudos, NBA… Eu também deixo tarefas, lembretes e datas prontos para você confirmar com um clique.' }),
        el('p', {
          classe: 'dica',
          texto: 'Vai para ' + destino + ': a sua mensagem, o que eu sei sobre você' +
            (a.compartilharDia ? ' e um resumo do dia' : '') + '. Dá para mudar isso nos ajustes.' +
            (falta ? ' Dica: salve também a chave do ' + curto(falta) + ' nos ajustes. Se o ' + curto(fila[0]) + ' estourar o limite, o ' + curto(falta) + ' responde.' : '')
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
    var p = sessao.pedido;
    if (p) {
      p.cancelado = true;
      if (p.controle) p.controle.abort();
    }
    sessao.pedido = null;
    sessao.enviando = false;
    sessao.tentando = '';
  }

  /**
   * Manda a conversa para a primeira IA da fila. Se ela falhar (limite, chave, fora do ar,
   * demora) e a troca estiver ligada, manda na hora para a outra. Quem falhou fica um tempo
   * no fim da fila, para a próxima mensagem não esperar outra falha.
   */
  function pedirResposta() {
    var e = api.estado();
    var a = e.assistente;
    var fila = ordem();
    if (!fila.length) {
      mostrarAjustes(true);
      return;
    }
    var sistema = A.montarSistema({
      nome: e.config.nome,
      estilo: a.estilo,
      memorias: a.memorias.map(function (m) { return m.texto; }),
      contexto: a.compartilharDia ? contexto() : ''
    });
    var pedido = { cancelado: false, controle: null };
    var falhas = [];
    var limiteMs = fila.length > 1 ? 45000 : 60000;
    sessao.pedido = pedido;
    sessao.enviando = true;
    sessao.tentando = fila[0];
    renderStatus();
    renderConversa(true);
    $('ia-anuncio').textContent = 'Mensagem enviada. Esperando a resposta.';

    function tentar(i) {
      var provedor = fila[i];
      var atual = ia();
      var p = A.pedidoConversa(provedor, atual.modelos[provedor], atual.chaves[provedor], sistema, atual.conversa);
      pedido.controle = typeof AbortController === 'function' ? new AbortController() : null;
      sessao.tentando = provedor;
      renderStatus();
      return buscar(p.url, p.opcoes, limiteMs, pedido.controle).then(function (r) {
        if (!r.ok) throw Object.assign(new Error(A.erroAmigavel(provedor, r.status, r.corpo)), { http: true, status: r.status });
        return { provedor: provedor, res: A.lerResposta(provedor, JSON.parse(r.corpo)) };
      }).catch(function (erro) {
        var f = A.classificarFalha(provedor, erro, pedido.cancelado);
        if (sessao.pedido !== pedido || f.codigo === 'cancelado') throw f;
        falhas.push(f);
        var pausa = A.tempoDeDescanso(f);
        if (pausa) sessao.descanso[provedor] = Date.now() + pausa;
        if (i + 1 < fila.length && A.erroTrocavel(f) && aberto()) {
          $('ia-anuncio').textContent = 'O ' + curto(provedor) + ' falhou. Tentando o ' + curto(fila[i + 1]) + '.';
          return tentar(i + 1);
        }
        throw f;
      });
    }

    tentar(0).then(function (ok) {
      if (sessao.pedido !== pedido || !aberto()) return;
      var res = ok.res;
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
      if (falhas.length) sessao.trocas[em] = A.avisoDeTroca(falhas[0], ok.provedor);
      api.persistir();
      $('ia-anuncio').textContent = (falhas.length ? sessao.trocas[em] + ' ' : '') +
        'Resposta: ' + (texto.length > 600 ? texto.slice(0, 599) + '…' : texto);
    }).catch(function (erro) {
      if (sessao.pedido !== pedido) return;
      // "erro" normalmente já é uma falha classificada; se não for, classifica aqui.
      var f = erro && erro.provedor && erro.codigo ? erro : A.classificarFalha(sessao.tentando || fila[0], erro, pedido.cancelado);
      var texto = f.codigo === 'cancelado' ? '' : A.textoDasFalhas(falhas.indexOf(f) >= 0 ? falhas : falhas.concat([f]));
      sessao.erro = texto ? { texto: texto } : null;
      if (texto) $('ia-anuncio').textContent = texto;
    }).then(function () {
      if (sessao.pedido === pedido) {
        sessao.pedido = null;
        sessao.enviando = false;
        sessao.tentando = '';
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
    sessao.trocas = {};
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
        if (!aberto() || !r.checked || !A.provedorValido(r.value)) return;
        sessao.provedorForm = r.value;
        $('ia-chave-erro').textContent = '';
        renderAjustes();
        carregarModelos();
      });
    });
    $('form-ia-chave').addEventListener('submit', conectar);
    $('ia-esquecer').addEventListener('click', esquecerChave);
    $('ia-principal').addEventListener('change', function (ev) {
      if (!aberto() || !A.prontoPara(ia(), ev.target.value)) return;
      ia().provedor = ev.target.value;
      api.persistir();
      renderStatus();
      renderAjustes();
    });
    $('ia-trocar').addEventListener('change', function (ev) {
      if (!aberto()) return;
      ia().trocar = ev.target.checked;
      api.persistir();
      renderStatus();
    });
    $('ia-estilo').addEventListener('change', function (ev) {
      if (!aberto() || !A.ESTILOS[ev.target.value]) return;
      ia().estilo = ev.target.value;
      api.persistir();
    });
    $('ia-modelo').addEventListener('change', function (ev) {
      var prov = provedorDoForm();
      if (!aberto() || !ev.target.value || !ia().chaves[prov]) return;
      ia().modelos[prov] = ev.target.value;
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
