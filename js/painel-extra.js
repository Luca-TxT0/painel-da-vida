/*
 * Painel da Vida — a tela dos cartões de clima, lembretes, basquete e quadra.
 *
 * A lógica fica em clima.js, lembretes.js, basquete.js e arremesso.js. Os ajudantes do
 * app (estado, salvar, avisos, montar elementos) chegam em "preparar" e ficam só aqui
 * dentro: nada pessoal vai para "window". Só o resumo do clima e dos jogos, que são
 * dados públicos, fica em PDV.extrasDados para a assistente usar.
 */
(function (raiz) {
  'use strict';

  var PDV = raiz.PDV = raiz.PDV || {};
  var N = PDV.nucleo;
  var C = PDV.clima;
  var B = PDV.basquete;
  var L = PDV.lembretes;
  if (!N || !C || !B || !L || typeof document === 'undefined') return;

  var MINUTO = 60000;
  var HORA = 60 * MINUTO;
  var CENTRO = typeof B.CENTRO_DA_FAIXA === 'number' ? B.CENTRO_DA_FAIXA : 0.75;

  var api = null;
  var el, icone, botao, limpar, focar, plural;

  function $(id) { return document.getElementById(id); }
  function aberto() { return !!api && api.aberto(); }
  function tem(obj, k) { return !!obj && Object.prototype.hasOwnProperty.call(obj, k); }
  function virgula(n) { return String(n).replace('.', ','); }
  function citar(t) { return '“' + (t.length > 40 ? t.slice(0, 39) + '…' : t) + '”'; }
  function relogio() { return raiz.performance && performance.now ? performance.now() : Date.now(); }
  function menosMovimento() {
    if (!api) return false;
    return typeof api.menosMovimento === 'function' ? !!api.menosMovimento() : !!api.menosMovimento;
  }
  function minutosDe(data) { return data.getHours() * 60 + data.getMinutes(); }
  function focarSeletor(seletor) {
    var n = document.querySelector(seletor);
    if (n) focar(n);
  }

  /** "hoje às 14:05", "ontem às 21:30" ou "01/12 às 08:00". */
  function quando(ms) {
    var d = new Date(ms);
    var chave = N.chaveDoDia(d);
    var hoje = api.hoje();
    var dia = chave === hoje ? 'hoje' : chave === N.adicionarDias(hoje, -1) ? 'ontem' : N.dataCurta(chave);
    return dia + ' às ' + N.horaCurta(d);
  }

  /* ---------------------------- rede ---------------------------- */

  /** Busca JSON sem cookies e sem dizer de que página veio. Desiste depois de "limiteMs". */
  function buscarJson(url, limiteMs) {
    if (typeof fetch !== 'function') return Promise.reject(new Error('sem fetch'));
    var controle = typeof AbortController === 'function' ? new AbortController() : null;
    var tempo = controle ? setTimeout(function () { controle.abort(); }, limiteMs || 12000) : null;
    return fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: controle ? controle.signal : undefined
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (json) {
      clearTimeout(tempo);
      return json;
    }, function (erro) {
      clearTimeout(tempo);
      throw erro;
    });
  }

  /* ---------------------------- som e avisos ---------------------------- */

  var audio = null;

  /** Bipes curtos (respeita o "Som" das configurações). */
  function tocar(notas) {
    if (!api || !api.somLigado()) return;
    try {
      var Contexto = raiz.AudioContext || raiz.webkitAudioContext;
      if (!Contexto) return;
      if (!audio) audio = new Contexto();
      if (audio.state === 'suspended' && audio.resume) audio.resume();
      var t = audio.currentTime + 0.02;
      notas.forEach(function (f, i) {
        var t0 = t + i * 0.13;
        var o = audio.createOscillator();
        var g = audio.createGain();
        o.type = 'square';
        o.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
        o.connect(g);
        g.connect(audio.destination);
        o.start(t0);
        o.stop(t0 + 0.13);
      });
    } catch (e) { /* sem som neste navegador */ }
  }

  function notificacaoExiste() { return typeof raiz.Notification === 'function'; }
  function permissao() { return notificacaoExiste() ? raiz.Notification.permission : 'indisponivel'; }

  /**
   * Um aviso de lembrete: sempre dentro da página; também no sistema se o navegador deixar
   * e a aba não estiver na frente. O aviso do sistema dos lembretes pessoais não leva o texto
   * (o Windows guarda o histórico das notificações): o texto aparece só dentro do painel.
   */
  function notificar(a) {
    api.avisar(a.titulo + (a.corpo ? ': ' + a.corpo : ''), { duracao: 15000, acao: a.acao || null });
    var naFrente = document.visibilityState === 'visible' && (typeof document.hasFocus !== 'function' || document.hasFocus());
    if (!naFrente && permissao() === 'granted') {
      try {
        var s = a.sistema || a;
        var n = new raiz.Notification(s.titulo, { body: s.corpo || '', tag: a.tag, lang: 'pt-BR' });
        n.onclick = function () {
          try { raiz.focus(); } catch (e) { /* nada */ }
          n.close();
        };
      } catch (e) { /* alguns navegadores (Android) só notificam por service worker */ }
    }
    tocar([880, 1175]);
  }

  function pedirPermissao() {
    if (!notificacaoExiste() || raiz.Notification.permission !== 'default') return;
    try {
      var r = raiz.Notification.requestPermission(function () { renderPermissao(); });
      if (r && typeof r.then === 'function') r.then(renderPermissao, renderPermissao);
    } catch (e) {
      renderPermissao();
    }
  }

  /* ================================================================== */
  /* Clima                                                               */
  /* ================================================================== */

  var clima = { previsao: null, tentouEm: 0, carregando: false, falhou: false };
  var climaReserva;

  function previsaoDeReserva() {
    if (climaReserva === undefined) {
      var d = raiz.DADOS_DO_DIA;
      climaReserva = d && d.clima ? C.limpar(d.clima) : null;
    }
    return climaReserva;
  }

  /** A previsão mais nova entre a buscada agora e a cópia do arquivo do dia. */
  function previsao() {
    var reserva = previsaoDeReserva();
    if (clima.previsao && (!reserva || clima.previsao.geradoEm >= reserva.geradoEm)) return clima.previsao;
    return reserva;
  }

  function atualizarClima(pedido) {
    if (clima.carregando) return;
    clima.carregando = true;
    clima.tentouEm = Date.now();
    if (pedido) $('clima-atualizacao').textContent = 'buscando…';
    buscarJson(C.urlPrevisao(), 12000).then(function (json) {
      var p = C.normalizar(json, Date.now());
      if (!p) throw new Error('previsão vazia');
      clima.previsao = p;
      clima.falhou = false;
    }).catch(function () {
      clima.falhou = true;
    }).then(function () {
      clima.carregando = false;
      if (!aberto()) return;
      renderClima();
      if (!pedido) return;
      if (clima.falhou) api.avisar('Não deu para atualizar o clima agora. Confira a internet.', { tipo: 'erro' });
      else $('clima-anuncio').textContent = 'Clima atualizado. ' + C.resumo(clima.previsao, api.hoje(), api.agora().getTime());
    });
  }

  function iconeGrande(nome) {
    var svg = icone(nome);
    svg.setAttribute('class', 'icone icone-grande');
    return svg;
  }

  function renderClima() {
    var caixa = $('clima-conteudo');
    if (!caixa) return;
    var p = previsao();
    var agora = api.agora();
    var agoraMs = agora.getTime();
    var hoje = api.hoje();

    var info = $('clima-atualizacao');
    if (p) info.textContent = (p === clima.previsao ? 'ao vivo · ' : 'última cópia · ') + quando(p.geradoEm);
    else info.textContent = clima.carregando ? 'buscando a previsão…' : '';

    limpar(caixa);
    if (!p) {
      caixa.appendChild(el('p', {
        classe: 'vazio',
        texto: clima.carregando ? 'Buscando a previsão de Nova Mutum…' : 'Sem previsão agora. Confira a internet e toque em atualizar.'
      }));
      return;
    }

    var principal = el('div', { classe: 'clima-principal' });
    var a = C.condicaoAtual(p, agoraMs);
    var d = C.diaDe(p, hoje);

    if (a || d) {
      var desc = C.descrever(a ? a.codigo : d.codigo, a ? a.dia : true);
      var detalhes = [];
      if (!a) detalhes.push('máxima de hoje');
      if (a && a.sensacao !== null) detalhes.push('sensação ' + a.sensacao + '°');
      if (a && a.umidade !== null) detalhes.push('umidade ' + a.umidade + '%');
      if (a && a.vento !== null) detalhes.push('vento ' + a.vento + ' km/h');
      if (a && a.origem === 'previsao') detalhes.push('previsão para esta hora');
      principal.appendChild(el('div', { classe: 'clima-agora' }, [
        iconeGrande(desc.icone),
        el('div', null, [
          el('p', { classe: 'clima-temp', texto: (a ? a.temp : d.max) + '°' }),
          el('p', { classe: 'clima-desc', texto: desc.texto }),
          detalhes.length ? el('p', { classe: 'clima-detalhes', texto: detalhes.join(' · ') }) : null
        ])
      ]));
    }

    if (d) {
      var etiquetas = ['máx ' + d.max + '°', 'mín ' + d.min + '°'];
      if (d.chuva !== null) etiquetas.push('chuva ' + d.chuva + '%');
      if (d.uv !== null) etiquetas.push('UV ' + Math.round(d.uv));
      if (d.nascer) etiquetas.push('nascer ' + d.nascer);
      if (d.por) etiquetas.push('pôr ' + d.por);
      principal.appendChild(el('p', { classe: 'clima-hoje' }, etiquetas.map(function (t) {
        return el('span', { classe: 'etiqueta', texto: t });
      })));

      var melhor = C.melhorHoraParaTreinar(p, agoraMs, hoje);
      var sobramHoras = p.horas.some(function (h) {
        var hh = Number(h.hora.slice(0, 2));
        return h.chave === hoje && h.ms > agoraMs && hh >= 6 && hh <= 20;
      });
      if (melhor) {
        principal.appendChild(el('p', { classe: 'clima-treino' }, [
          icone('haltere'),
          el('span', {
            texto: 'Melhor hora para treinar ou jogar lá fora: ' + melhor.hora + ' (' + melhor.temp + '°' +
              (melhor.chuva !== null ? ', chuva ' + melhor.chuva + '%' : '') + ').'
          })
        ]));
      } else if (sobramHoras) {
        principal.appendChild(el('p', { classe: 'clima-treino' }, [
          icone('haltere'),
          el('span', { texto: 'Hoje não sobrou horário bom ao ar livre (chuva ou trovoada). Que tal treinar em casa?' })
        ]));
      }

      var dicas = C.dicas(p, hoje);
      if (dicas.length) {
        principal.appendChild(el('ul', { classe: 'clima-dicas' }, dicas.map(function (t) {
          return el('li', { texto: t });
        })));
      }
    }

    var lado = el('div', { classe: 'clima-lado' });
    var horas = C.proximasHoras(p, agoraMs, 8);
    if (horas.length) {
      lado.appendChild(el('h3', { classe: 'clima-subtitulo', texto: 'Próximas horas' }));
      lado.appendChild(el('ul', { classe: 'clima-horas' }, horas.map(function (h) {
        var dsc = C.descrever(h.codigo, h.dia);
        var ehAgora = h.ms <= agoraMs;
        return el('li', { classe: 'clima-hora' + (ehAgora ? ' agora' : ''), title: dsc.texto }, [
          el('small', { texto: ehAgora ? 'agora' : h.hora }),
          icone(dsc.icone),
          el('span', { classe: 'sr', texto: dsc.texto + ', ' }),
          el('b', { texto: h.temp + '°' }),
          h.chuva !== null ? el('small', null, [el('span', { classe: 'sr', texto: 'chuva ' }), h.chuva + '%']) : null
        ]);
      })));
    }

    var dias = C.proximosDias(p, hoje, 4);
    if (dias.length) {
      lado.appendChild(el('h3', { classe: 'clima-subtitulo', texto: 'Próximos dias' }));
      lado.appendChild(el('ul', { classe: 'clima-dias' }, dias.map(function (x) {
        var dsc = C.descrever(x.codigo, true);
        var nome = N.diferencaEmDias(hoje, x.dia) === 1 ? 'amanhã' : N.DIAS_CURTOS[N.diaDaSemana(x.dia)];
        var rodape = [el('span', { classe: 'sr', texto: 'mínima ' }), x.min + '°'];
        if (x.chuva !== null) rodape.push(' · ', el('span', { classe: 'sr', texto: 'chuva ' }), x.chuva + '%');
        return el('li', { classe: 'clima-dia', title: dsc.texto }, [
          el('small', { texto: nome }),
          icone(dsc.icone),
          el('span', { classe: 'sr', texto: dsc.texto + ', máxima ' }),
          el('b', { texto: x.max + '°' }),
          el('small', null, rodape)
        ]);
      })));
    }

    lado.appendChild(el('p', { classe: 'clima-fonte dica' }, [
      'Previsão do ',
      el('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener noreferrer', texto: 'Open-Meteo' }),
      p !== clima.previsao && clima.falhou ? '. Sem internet agora: esta é a última cópia salva.' : '.'
    ]));

    caixa.appendChild(principal);
    caixa.appendChild(lado);
  }

  function ligarClima() {
    var b = $('clima-atualizar');
    if (b) b.addEventListener('click', function () { if (aberto()) atualizarClima(true); });
  }

  /* ================================================================== */
  /* Lembretes                                                           */
  /* ================================================================== */

  /* Água e treino: sem texto pessoal, ficam fora do cofre e avisam até com o painel trancado. */
  function lerGerais() {
    try {
      var t = api.armazenamento.getItem(L.CHAVE_GERAIS);
      return L.normalizarGerais(t ? JSON.parse(t) : null);
    } catch (e) {
      return L.geraisPadrao();
    }
  }
  function gravarGerais(cfg) {
    try { api.armazenamento.setItem(L.CHAVE_GERAIS, JSON.stringify(cfg)); } catch (e) { /* sem espaço */ }
  }

  function avisosPessoais(agora) {
    var e = api.estado();
    var lem = e.lembretes;
    var hoje = api.hoje();
    if (!lem) return;
    var avisados = (lem.avisados[hoje] || []).slice();
    var mudou = false;
    L.devidos(lem.itens, avisados, hoje, agora).forEach(function (item) {
      avisados.push(item.id);
      mudou = true;
      notificar({
        titulo: 'Lembrete das ' + item.hora,
        corpo: item.texto,
        tag: 'painel-' + item.id,
        sistema: { titulo: 'Lembrete das ' + item.hora, corpo: 'Abra o Painel da Vida para ver.' },
        acao: { rotulo: 'Feito', executar: function () { marcarFeito(item.id); } }
      });
    });
    if (L.resumoDevido(lem.resumo, avisados, agora)) {
      avisados.push('resumo');
      mudou = true;
      notificar({
        titulo: 'Resumo do dia',
        corpo: L.textoDoResumo(e, hoje),
        tag: 'painel-resumo',
        sistema: { titulo: 'Resumo do dia pronto', corpo: 'Abra o Painel da Vida para ver.' }
      });
    }
    if (mudou) {
      lem.avisados[hoje] = avisados.slice(-120);
      api.persistir();
    }
  }

  /** Marca como "já avisado" o que vence agora, sem tocar (ao criar ou ligar algo atrasado). */
  function engolirAvisoPessoal(id) {
    var lem = api.estado().lembretes;
    var hoje = api.hoje();
    var lista = (lem.avisados[hoje] || []).slice();
    if (lista.indexOf(id) < 0) lista.push(id);
    lem.avisados[hoje] = lista.slice(-120);
  }

  function marcarFeito(id) {
    if (!aberto()) return;
    var lem = api.estado().lembretes;
    var hoje = api.hoje();
    var lista = (lem.feitos[hoje] || []).slice();
    if (lista.indexOf(id) >= 0) return;
    lista.push(id);
    lem.feitos[hoje] = lista;
    api.persistir();
    renderLembretes(true);
  }

  function alternarFeito(id) {
    var lem = api.estado().lembretes;
    var hoje = api.hoje();
    var lista = (lem.feitos[hoje] || []).slice();
    var i = lista.indexOf(id);
    if (i >= 0) lista.splice(i, 1);
    else lista.push(id);
    if (lista.length) lem.feitos[hoje] = lista;
    else delete lem.feitos[hoje];
    api.persistir();
    renderLembretes(true);
    focarSeletor('#lista-lembretes [data-id="' + id + '"] .botao-habito');
  }

  function apagarLembrete(id) {
    var lem = api.estado().lembretes;
    var i = -1;
    lem.itens.forEach(function (x, k) { if (x.id === id) i = k; });
    if (i < 0) return;
    var item = lem.itens.splice(i, 1)[0];
    api.persistir();
    renderLembretes(true);
    renderPermissao();
    var proximo = document.querySelectorAll('#lista-lembretes-todos .botao-acoes')[Math.min(i, lem.itens.length - 1)];
    focar(proximo || document.querySelector('#lembretes-todos summary'));
    api.avisar('Lembrete apagado.', {
      acao: {
        rotulo: 'Desfazer',
        executar: function () {
          if (!aberto()) return;
          var atual = api.estado().lembretes;
          if (atual.itens.some(function (x) { return x.id === item.id; })) return;
          atual.itens.splice(Math.min(i, atual.itens.length), 0, item);
          api.persistir();
          renderLembretes(true);
          renderPermissao();
        }
      }
    });
  }

  var assinaturaLembretes = '';

  /** Desenha os lembretes. Sem "forcar", só redesenha se algo mudou (para não tirar o foco à toa). */
  function renderLembretes(forcar) {
    if (!aberto() || !$('lista-lembretes')) return;
    var e = api.estado();
    var lem = e.lembretes;
    var hoje = api.hoje();
    var agora = api.agora();
    var feitos = lem.feitos[hoje] || [];
    var doDia = L.doDia(lem.itens, hoje);
    var todos = lem.itens.slice().sort(function (a, b) {
      return L.minutos(a.hora) - L.minutos(b.hora) || (a.texto < b.texto ? -1 : 1);
    });
    var situacoes = doDia.map(function (i) { return L.situacao(i, feitos, agora); });
    var assinatura = hoje + '|' + JSON.stringify(todos) + '|' + situacoes.join(',');
    if (!forcar && assinatura === assinaturaLembretes) return;
    assinaturaLembretes = assinatura;

    var ul = $('lista-lembretes');
    limpar(ul);
    if (!doDia.length) {
      ul.appendChild(el('li', {
        classe: 'vazio',
        texto: lem.itens.length ? 'Nenhum lembrete para hoje.' : 'Nenhum lembrete ainda. Escreva abaixo, escolha a hora e se repete.'
      }));
    }
    doDia.forEach(function (item, k) {
      var sit = situacoes[k];
      var feito = sit === 'feito';
      var extra = sit === 'agora' ? ' · agora' : sit === 'passou' ? ' · já passou' : '';
      ul.appendChild(el('li', { classe: 'lembrete', 'data-situacao': sit, 'data-id': item.id }, [
        el('span', { classe: 'lembrete-hora', texto: item.hora }),
        el('div', { classe: 'lembrete-info' }, [
          el('p', { classe: 'lembrete-texto', texto: item.texto }),
          el('p', { classe: 'lembrete-repete', texto: L.descreverRepeticao(item) + extra })
        ]),
        el('button', {
          type: 'button',
          classe: 'botao-habito',
          'aria-pressed': String(feito),
          'aria-label': item.texto + ' (' + item.hora + '): feito hoje',
          title: feito ? 'Feito hoje (toque para desmarcar)' : 'Marcar como feito hoje',
          onclick: function () { alternarFeito(item.id); }
        }, [icone('check')])
      ]));
    });
    var feitosHoje = situacoes.filter(function (s) { return s === 'feito'; }).length;
    $('lembretes-resumo').textContent = doDia.length
      ? doDia.length + ' hoje' + (feitosHoje ? ' · ' + feitosHoje + ' feito' + (feitosHoje === 1 ? '' : 's') : '')
      : '';

    var ut = $('lista-lembretes-todos');
    limpar(ut);
    $('lembretes-total').textContent = '(' + todos.length + ')';
    if (!todos.length) ut.appendChild(el('li', { classe: 'vazio', texto: 'Nenhum lembrete salvo.' }));
    todos.forEach(function (item) {
      ut.appendChild(el('li', { classe: 'lembrete', 'data-id': item.id }, [
        el('span', { classe: 'lembrete-hora', texto: item.hora }),
        el('div', { classe: 'lembrete-info' }, [
          el('p', { classe: 'lembrete-texto', texto: item.texto }),
          el('p', { classe: 'lembrete-repete', texto: L.descreverRepeticao(item) })
        ]),
        botao(null, {
          classe: 'botao-icone botao-acoes',
          icone: 'lixeira',
          ariaLabel: 'Apagar o lembrete ' + citar(item.texto),
          titulo: 'Apagar',
          clique: function () { apagarLembrete(item.id); }
        })
      ]));
    });
    renderAuto();
  }

  function valorSemAtrapalhar(id, valor) {
    var n = $(id);
    if (n && document.activeElement !== n) {
      if (n.type === 'checkbox') n.checked = !!valor;
      else n.value = valor;
    }
  }

  function renderAuto() {
    if (!aberto() || !$('auto-agua')) return;
    var cfg = lerGerais();
    var lem = api.estado().lembretes;
    valorSemAtrapalhar('auto-agua', cfg.agua.ligado);
    valorSemAtrapalhar('auto-agua-intervalo', String(cfg.agua.intervalo));
    valorSemAtrapalhar('auto-agua-inicio', cfg.agua.inicio);
    valorSemAtrapalhar('auto-agua-fim', cfg.agua.fim);
    valorSemAtrapalhar('auto-treino', cfg.treino.ligado);
    valorSemAtrapalhar('auto-treino-hora', cfg.treino.hora);
    valorSemAtrapalhar('auto-resumo', lem.resumo.ligado);
    valorSemAtrapalhar('auto-resumo-hora', lem.resumo.hora);
    var partes = [];
    if (cfg.agua.ligado) {
      var prox = L.proximaAgua(cfg, api.agora());
      partes.push(prox ? 'água às ' + prox : 'água');
    }
    if (cfg.treino.ligado) partes.push('treino ' + cfg.treino.hora);
    if (lem.resumo.ligado) partes.push('resumo ' + lem.resumo.hora);
    $('lembretes-auto-resumo').textContent = partes.length ? '(' + partes.join(' · ') + ')' : '(desligados)';
  }

  function renderPermissao() {
    var caixa = $('lembretes-permissao');
    if (!caixa || !aberto()) return;
    var cfg = lerGerais();
    var lem = api.estado().lembretes;
    var usa = lem.itens.length > 0 || cfg.agua.ligado || cfg.treino.ligado || lem.resumo.ligado;
    var p = permissao();
    limpar(caixa);
    if (!usa || p === 'granted' || p === 'indisponivel') {
      caixa.hidden = true;
      return;
    }
    caixa.hidden = false;
    if (p === 'denied') {
      caixa.appendChild(el('p', { texto: 'As notificações do navegador estão bloqueadas para este site. Os avisos aparecem só aqui dentro, com a aba aberta.' }));
      return;
    }
    caixa.appendChild(el('p', { texto: 'Quer receber os avisos mesmo com a aba em segundo plano? Permita as notificações do navegador.' }));
    caixa.appendChild(botao('Permitir notificações', { classe: 'botao-pequeno', icone: 'sino', clique: pedirPermissao }));
  }

  function atualizarCamposRepetir() {
    var r = $('lembrete-repetir').value;
    var semana = $('lembrete-dia-semana');
    var data = $('lembrete-data');
    semana.hidden = r !== 'semana';
    data.hidden = r !== 'uma-vez';
    if (r === 'semana') semana.value = String(N.diaDaSemana(api.hoje()));
    if (r === 'uma-vez') {
      data.min = api.hoje();
      if (!data.value || data.value < api.hoje()) data.value = api.hoje();
    }
  }

  function criarLembrete(ev) {
    ev.preventDefault();
    if (!aberto()) return;
    var lem = api.estado().lembretes;
    var hoje = api.hoje();
    var agora = api.agora();
    var texto = N.limparTextoCurto($('lembrete-texto').value, 120);
    var hora = $('lembrete-hora').value;
    var repetir = $('lembrete-repetir').value;
    if (!texto) {
      api.avisar('Escreva o que lembrar.', { tipo: 'erro' });
      focar($('lembrete-texto'));
      return;
    }
    if (!L.horaValida(hora)) {
      api.avisar('Escolha um horário válido.', { tipo: 'erro' });
      focar($('lembrete-hora'));
      return;
    }
    if (lem.itens.length >= 100) {
      api.avisar('Limite de 100 lembretes. Apague algum em "Todos os lembretes".', { tipo: 'erro' });
      return;
    }
    if (L.REPETICOES.indexOf(repetir) < 0) repetir = 'diario';
    var item = { id: N.gerarId('l'), texto: texto, hora: hora, repetir: repetir, diaSemana: null, data: null };
    if (repetir === 'semana') {
      var sem = Number($('lembrete-dia-semana').value);
      item.diaSemana = sem >= 0 && sem <= 6 ? sem : N.diaDaSemana(hoje);
    }
    if (repetir === 'uma-vez') {
      var data = $('lembrete-data').value || hoje;
      if (!N.chaveValida(data)) {
        api.avisar('Escolha a data do lembrete.', { tipo: 'erro' });
        focar($('lembrete-data'));
        return;
      }
      if (data < hoje || (data === hoje && L.minutos(hora) <= minutosDe(agora))) {
        api.avisar('Esse horário já passou. Escolha outro.', { tipo: 'erro' });
        focar($('lembrete-hora'));
        return;
      }
      item.data = data;
    }
    lem.itens.push(item);
    // criado depois da hora de hoje: não toca agora, só nos próximos dias
    if (L.ocorreNoDia(item, hoje) && L.minutos(hora) <= minutosDe(agora)) engolirAvisoPessoal(item.id);
    api.persistir();
    $('lembrete-texto').value = '';
    renderLembretes(true);
    renderPermissao();
    api.avisar('Lembrete criado: ' + hora + ', ' + L.descreverRepeticao(item).toLowerCase() + '.');
    pedirPermissao();
    focar($('lembrete-texto'));
  }

  /** Liga um campo de água ou treino: grava fora do cofre e não deixa tocar atrasado. */
  function campoGeral(id, aplicar) {
    var n = $(id);
    if (!n) return;
    n.addEventListener('change', function () {
      if (!aberto()) return;
      var cfg = lerGerais();
      var erro = aplicar(cfg, n);
      if (erro) {
        api.avisar(erro, { tipo: 'erro' });
        renderAuto();
        return;
      }
      cfg = L.normalizarGerais(cfg);
      cfg.ultimos = L.avisosGerais(cfg, api.agora()).ultimos;
      gravarGerais(cfg);
      renderAuto();
      renderPermissao();
      if (n.type === 'checkbox' && n.checked) pedirPermissao();
    });
  }

  function campoResumo(id, aplicar) {
    var n = $(id);
    if (!n) return;
    n.addEventListener('change', function () {
      if (!aberto()) return;
      var lem = api.estado().lembretes;
      if (!aplicar(lem.resumo, n)) {
        renderAuto();
        return;
      }
      var hoje = api.hoje();
      if (L.resumoDevido(lem.resumo, lem.avisados[hoje] || [], api.agora())) engolirAvisoPessoal('resumo');
      api.persistir();
      renderAuto();
      renderPermissao();
      if (n.type === 'checkbox' && n.checked) pedirPermissao();
    });
  }

  function ligarLembretes() {
    if (!$('form-lembrete')) return;
    $('form-lembrete').addEventListener('submit', criarLembrete);
    $('lembrete-repetir').addEventListener('change', atualizarCamposRepetir);

    var intervalo = $('auto-agua-intervalo');
    L.INTERVALOS.forEach(function (m) {
      var nome = m < 60 ? m + ' min' : m % 60 ? Math.floor(m / 60) + 'h' + (m % 60) : (m / 60) + ' h';
      intervalo.appendChild(el('option', { value: String(m), texto: nome }));
    });

    campoGeral('auto-agua', function (cfg, n) { cfg.agua.ligado = n.checked; });
    campoGeral('auto-agua-intervalo', function (cfg, n) { cfg.agua.intervalo = Number(n.value); });
    campoGeral('auto-agua-inicio', function (cfg, n) {
      if (!L.horaValida(n.value)) return 'Escolha um horário válido.';
      if (L.minutos(n.value) >= L.minutos(cfg.agua.fim)) return 'O início precisa ser antes do fim (' + cfg.agua.fim + ').';
      cfg.agua.inicio = n.value;
    });
    campoGeral('auto-agua-fim', function (cfg, n) {
      if (!L.horaValida(n.value)) return 'Escolha um horário válido.';
      if (L.minutos(n.value) <= L.minutos(cfg.agua.inicio)) return 'O fim precisa ser depois do início (' + cfg.agua.inicio + ').';
      cfg.agua.fim = n.value;
    });
    campoGeral('auto-treino', function (cfg, n) { cfg.treino.ligado = n.checked; });
    campoGeral('auto-treino-hora', function (cfg, n) {
      if (!L.horaValida(n.value)) return 'Escolha um horário válido.';
      cfg.treino.hora = n.value;
    });
    campoResumo('auto-resumo', function (r, n) { r.ligado = n.checked; return true; });
    campoResumo('auto-resumo-hora', function (r, n) {
      if (!L.horaValida(n.value)) return false;
      r.hora = n.value;
      return true;
    });
  }

  /* ================================================================== */
  /* Basquete: jogos reais da NBA e curiosidade                          */
  /* ================================================================== */

  var nba = { porDia: {}, atualizadoEm: 0, tentouEm: 0, carregando: false, falhou: false, dia: null, escolhido: null };

  function jogosDeReserva(chave) {
    var d = raiz.DADOS_DO_DIA;
    var lista = d && d.nba && d.nba.dias && Array.isArray(d.nba.dias[chave]) ? d.nba.dias[chave] : null;
    // cópia velha: o que estava "ao vivo" na hora da cópia aparece como placar parcial
    return lista ? B.marcarCopiaAntiga(B.limparJogos(lista), d.nba.atualizadoEm, Date.now()) : null;
  }
  function temJogosDe(chave) { return !!(nba.porDia[chave] || jogosDeReserva(chave)); }
  function jogosDe(chave) { return nba.porDia[chave] || jogosDeReserva(chave) || []; }

  function algumAoVivo() {
    var agoraMs = Date.now();
    var hoje = api.hoje();
    return jogosDe(hoje).concat(jogosDe(N.adicionarDias(hoje, -1))).some(function (j) {
      return j.estado === 'in' || (j.estado === 'pre' && j.inicio <= agoraMs + 5 * MINUTO && j.inicio > agoraMs - 4 * HORA);
    });
  }
  /** Com jogo rolando, atualiza a cada minuto; senão, a cada 10. */
  function intervaloDosJogos() { return algumAoVivo() ? MINUTO : 10 * MINUTO; }

  function atualizarJogos(pedido) {
    if (nba.carregando) return;
    var hoje = api.hoje();
    var ontem = N.adicionarDias(hoje, -1);
    var dias = [hoje];
    var deOntem = nba.porDia[ontem];
    if (pedido || !deOntem || deOntem.some(function (j) { return j.estado !== 'post'; })) dias.push(ontem);
    nba.carregando = true;
    nba.tentouEm = Date.now();
    if (pedido) $('nba-atualizacao').textContent = 'buscando…';
    Promise.all(dias.map(function (k) {
      return buscarJson(B.urlPlacar(k), 12000).then(function (json) {
        return { dia: k, placar: B.normalizarPlacar(json, Date.now()) };
      }, function () { return null; });
    })).then(function (respostas) {
      var ok = false;
      respostas.forEach(function (x) {
        if (!x) return;
        nba.porDia[x.dia] = x.placar.jogos;
        ok = true;
      });
      Object.keys(nba.porDia).forEach(function (k) { if (k !== hoje && k !== ontem) delete nba.porDia[k]; });
      nba.falhou = !ok;
      if (ok) nba.atualizadoEm = Date.now();
      nba.carregando = false;
      if (!aberto()) return;
      renderBasquete();
      if (pedido && !ok) api.avisar('Não deu para buscar os jogos agora. Confira a internet.', { tipo: 'erro' });
    });
  }

  function ehDoTime(j, time) { return !!time && (j.casa.sigla === time || j.fora.sigla === time); }

  function quandoComeca(j) {
    var d = new Date(j.inicio);
    var chave = N.chaveDoDia(d);
    var hoje = api.hoje();
    var dia = chave === hoje ? 'Hoje' : chave === N.adicionarDias(hoje, 1) ? 'Amanhã' : chave === N.adicionarDias(hoje, -1) ? 'Ontem' : N.dataCurta(chave);
    var falta = j.inicio - Date.now();
    var em = '';
    if (falta > 0 && falta < 3 * HORA) {
      var min = Math.max(1, Math.round(falta / MINUTO));
      em = ' · começa em ' + (min < 60 ? min + ' min' : Math.floor(min / 60) + ' h' + (min % 60 ? ' ' + (min % 60) + ' min' : ''));
    }
    return dia + ' às ' + N.horaCurta(d) + em;
  }

  function textoDaSituacao(j) {
    if (j.estado === 'pre' && j.situacao !== 'adiado' && j.situacao !== 'cancelado') return quandoComeca(j);
    return B.situacaoDoJogo(j, N.horaCurta);
  }

  function linhaDoTime(j, t, lado, time) {
    var classe = 'placar-time' + (j.estado === 'post' ? (t.venceu ? ' venceu' : ' perdeu') : '');
    var cor = el('span', { classe: 'placar-cor', 'aria-hidden': 'true' });
    if (t.cor) cor.style.setProperty('--cor-time', t.cor);
    var semPlacar = j.estado === 'pre' || t.placar === null;
    var nome = [t.nome];
    if (t.sigla === time) nome.push(' ', icone('estrela'), el('span', { classe: 'sr', texto: ' (seu time)' }));
    nome.push(el('small', { texto: (lado === 'casa' ? 'em casa' : 'visitante') + (t.recorde ? ' · ' + t.recorde : '') }));
    return el('div', { classe: classe }, [
      cor,
      el('span', { classe: 'placar-sigla', 'aria-hidden': 'true', texto: t.sigla }),
      el('span', { classe: 'placar-nome' }, nome),
      semPlacar
        ? el('span', { classe: 'placar-pontos', 'aria-hidden': 'true', texto: '–' })
        : el('span', { classe: 'placar-pontos' }, [el('span', { classe: 'sr', texto: 'placar ' }), String(t.placar)])
    ]);
  }

  function renderDestaque(dest, time, jogos) {
    var caixa = $('nba-destaque');
    limpar(caixa);
    if (!dest) {
      // Tem jogos, mas nenhum para destacar (ex.: cópia antiga, sem placar): explica em vez de deixar vazio.
      if (jogos && jogos.length) {
        var semPlacar = jogos.every(function (j) { return j.estado === 'parcial'; });
        caixa.appendChild(el('p', {
          classe: 'placar-situacao',
          texto: semPlacar
            ? 'Sem placar atualizado agora: a lista abaixo é da última cópia guardada. Toque num jogo para ver os detalhes.'
            : 'Nenhum jogo em destaque agora. Toque num jogo da lista para ver os detalhes.'
        }));
      }
      return;
    }
    var j = dest.jogo;
    caixa.appendChild(el('span', { classe: 'placar-motivo', texto: dest.motivo }));
    caixa.appendChild(el('div', { classe: 'placar-times' }, [
      linhaDoTime(j, j.fora, 'fora', time),
      linhaDoTime(j, j.casa, 'casa', time)
    ]));
    caixa.appendChild(el('p', { classe: 'placar-situacao', texto: textoDaSituacao(j) }));
    var emocoes = B.emocoes(j);
    if (emocoes.length) {
      caixa.appendChild(el('div', { classe: 'placar-emocoes' }, emocoes.map(function (t) { return el('p', { texto: t }); })));
    }
    if (j.estado !== 'pre') {
      var cestinhas = [j.fora, j.casa].filter(function (t) { return t.cestinha; }).map(function (t) {
        return t.sigla + ': ' + t.cestinha.nome + ' (' + t.cestinha.pontos + ')';
      });
      if (cestinhas.length) caixa.appendChild(el('p', { classe: 'placar-cestinhas', texto: 'Cestinhas · ' + cestinhas.join(' · ') }));
    }
    var links = [];
    if (j.link) {
      links.push(el('a', { href: j.link, target: '_blank', rel: 'noopener noreferrer' }, [
        icone('link'), j.estado === 'in' ? 'Acompanhar na ESPN' : 'Ver na ESPN'
      ]));
    }
    if (j.destaques) {
      links.push(el('a', { href: j.destaques, target: '_blank', rel: 'noopener noreferrer' }, [icone('play'), 'Melhores momentos']));
    }
    if (links.length) caixa.appendChild(el('div', { classe: 'placar-links' }, links));
  }

  function renderBasquete() {
    if (!aberto() || !$('nba-destaque')) return;
    var b = api.estado().basquete;
    var hoje = api.hoje();
    var ontem = N.adicionarDias(hoje, -1);

    var sel = $('nba-time');
    if (!sel.options.length) {
      sel.appendChild(el('option', { value: '', texto: 'Sem time favorito' }));
      B.TIMES.slice().sort(function (x, y) { return x.nome.localeCompare(y.nome, 'pt-BR'); }).forEach(function (t) {
        sel.appendChild(el('option', { value: t.sigla, texto: t.nome }));
      });
    }
    if (document.activeElement !== sel) sel.value = b.time || '';

    var at = $('nba-atualizacao');
    var reserva = raiz.DADOS_DO_DIA && raiz.DADOS_DO_DIA.nba;
    if (nba.atualizadoEm) at.textContent = (algumAoVivo() ? 'ao vivo · ' : '') + 'atualizado ' + quando(nba.atualizadoEm);
    else if (nba.carregando) at.textContent = 'buscando os jogos…';
    else if ((temJogosDe(hoje) || temJogosDe(ontem)) && reserva && reserva.atualizadoEm) at.textContent = 'última cópia · ' + quando(reserva.atualizadoEm);
    else at.textContent = '';

    var deHoje = jogosDe(hoje);
    var deOntem = jogosDe(ontem);
    var dia = nba.dia || (deHoje.length || !deOntem.length ? 'hoje' : 'ontem');

    var chips = $('nba-dias');
    limpar(chips);
    [['hoje', 'Hoje', deHoje.length], ['ontem', 'Ontem', deOntem.length]].forEach(function (o) {
      chips.appendChild(el('button', {
        type: 'button',
        classe: 'filtro',
        'aria-pressed': String(dia === o[0]),
        onclick: function () {
          nba.dia = o[0];
          renderBasquete();
          focarSeletor('#nba-dias [aria-pressed="true"]');
        }
      }, [o[1] + ' ', el('span', { classe: 'num', texto: '(' + o[2] + ')' })]));
    });

    var todos = deHoje.concat(deOntem);
    var escolhido = nba.escolhido ? todos.filter(function (j) { return j.id === nba.escolhido; })[0] : null;
    if (!escolhido) nba.escolhido = null;
    renderDestaque(escolhido ? { jogo: escolhido, motivo: 'Jogo escolhido' } : B.jogoEmDestaque(todos, b.time, Date.now()), b.time, todos);

    var lista = dia === 'hoje' ? deHoje : deOntem;
    var ul = $('lista-jogos');
    limpar(ul);
    if (!lista.length) {
      var vazio;
      if (nba.carregando && !nba.atualizadoEm) vazio = 'Buscando os jogos…';
      else if (nba.falhou && !temJogosDe(dia === 'hoje' ? hoje : ontem)) vazio = 'Não deu para buscar os jogos agora. Toque em atualizar.';
      else vazio = 'Sem jogos da NBA ' + (dia === 'hoje' ? 'hoje' : 'ontem') + '.';
      ul.appendChild(el('li', { classe: 'vazio', texto: vazio }));
    }
    lista.forEach(function (j) {
      var fav = ehDoTime(j, b.time);
      var comPlacar = j.estado !== 'pre' && j.casa.placar !== null && j.fora.placar !== null;
      function lado(t) {
        return el('span', {
          classe: j.estado === 'post' ? (t.venceu ? 'ganhou' : 'perdeu') : null,
          texto: t.sigla + (comPlacar ? ' ' + t.placar : '')
        });
      }
      var situacao = j.estado === 'pre' && j.situacao !== 'adiado' && j.situacao !== 'cancelado'
        ? N.horaCurta(new Date(j.inicio)) : B.situacaoDoJogo(j, N.horaCurta);
      var times = [lado(j.fora), ' @ ', lado(j.casa)];
      if (fav) times.push(' ', el('span', { classe: 'jogo-favorito' }, [icone('estrela')]));
      ul.appendChild(el('li', null, [el('button', {
        type: 'button',
        classe: 'jogo-botao',
        'aria-pressed': String(nba.escolhido === j.id),
        'data-estado': j.estado,
        'data-id': j.id,
        'aria-label': B.resumoDoJogo(j, N.horaCurta) + (fav ? ', seu time' : ''),
        onclick: function () {
          nba.escolhido = nba.escolhido === j.id ? null : j.id;
          renderBasquete();
          focarSeletor('#lista-jogos [data-id="' + j.id + '"]');
          var dest = $('nba-destaque');
          if (dest.getBoundingClientRect().top < 0) {
            dest.scrollIntoView({ block: 'nearest', behavior: menosMovimento() ? 'auto' : 'smooth' });
          }
        }
      }, [
        el('span', { classe: 'jogo-times' }, times),
        el('span', { classe: 'jogo-situacao', texto: situacao })
      ])]));
    });

    $('curiosidade-texto').textContent = B.CURIOSIDADES[B.curiosidadeDoDia(hoje, b.trocas[hoje] || 0)];
  }

  function ligarBasquete() {
    if (!$('nba-time')) return;
    $('nba-time').addEventListener('change', function (ev) {
      if (!aberto()) return;
      var v = ev.target.value;
      api.estado().basquete.time = B.timeValido(v) ? v : null;
      api.persistir();
      renderBasquete();
    });
    $('nba-atualizar').addEventListener('click', function () { if (aberto()) atualizarJogos(true); });
    $('curiosidade-outra').addEventListener('click', function () {
      if (!aberto()) return;
      var b = api.estado().basquete;
      var hoje = api.hoje();
      b.trocas[hoje] = Math.min(999, (b.trocas[hoje] || 0) + 1);
      api.persistir();
      $('curiosidade-texto').textContent = B.CURIOSIDADES[B.curiosidadeDoDia(hoje, b.trocas[hoje])];
    });
  }

  /* ================================================================== */
  /* Quadra: desafio de arremesso e quiz                                 */
  /* ================================================================== */

  var tela = null;
  var jogo = novoJogo();
  var cliqueDoGesto = false;

  function novoJogo() {
    return {
      dia: '', modo: 'desafio', tentativa: 0, pontos: 0, segurando: false, animando: false,
      inicio: 0, periodo: 1500, quadro: 0, livre: 0, livreCestas: 0, livreTentativas: 0, msg: '', espera: 0
    };
  }

  function desafioFeito() { return tem(api.estado().basquete.arremesso.dias, api.hoje()); }

  function posicaoAtual() {
    var lista = B.desafioDoDia(api.hoje());
    if (jogo.modo === 'livre') return lista[jogo.livre % lista.length];
    return lista[Math.min(jogo.tentativa, lista.length - 1)];
  }

  function descreverPosicao(pos) {
    return virgula(pos.distancia) + ' m' + (pos.distancia === 4.57 ? ' (lance livre)' : '') +
      ', vale ' + pos.pontos + (pos.pontos === 3 ? ' (de três)' : '');
  }

  function ajustarBarra(pos) {
    var largura = B.larguraDaFaixa(pos.distancia);
    var faixa = $('forca-faixa');
    faixa.style.setProperty('--largura', String(largura));
    faixa.style.setProperty('--inicio', String(CENTRO - largura / 2));
  }

  function moverCursor(v) { $('forca-cursor').style.setProperty('--pos', String(v)); }

  function cancelarArremesso() {
    if (jogo.quadro && raiz.cancelAnimationFrame) cancelAnimationFrame(jogo.quadro);
    clearTimeout(jogo.espera);
    if (tela) tela.cancelar();
    jogo.segurando = false;
    jogo.animando = false;
    jogo.quadro = 0;
  }

  /** Textos e botões da quadra; com "desenhar" diferente de false, também a cena parada. */
  function renderQuadra(desenhar) {
    if (!aberto() || !$('arremesso-tela')) return;
    var hoje = api.hoje();
    if (jogo.dia !== hoje && !jogo.segurando && !jogo.animando) {
      cancelarArremesso();
      jogo = novoJogo();
      jogo.dia = hoje;
    }
    if (!tela && PDV.arremesso) tela = PDV.arremesso.criar($('arremesso-tela'));
    var a = api.estado().basquete.arremesso;

    var recorde = $('arremesso-recorde');
    recorde.textContent = a.recorde ? 'recorde ' + a.recorde + ' pts' : '';
    recorde.hidden = !a.recorde;

    var feito = jogo.modo === 'desafio' && desafioFeito();
    var pos = posicaoAtual();
    var placar = $('arremesso-placar');
    if (jogo.modo === 'livre') placar.textContent = 'treino livre · ' + jogo.livreCestas + '/' + jogo.livreTentativas;
    else if (feito) placar.textContent = 'hoje: ' + a.dias[hoje] + ' pts';
    else placar.textContent = 'arremesso ' + (jogo.tentativa + 1) + '/10 · ' + jogo.pontos + ' pts';

    $('arremesso-botao').hidden = feito;
    $('arremesso-livre').hidden = !feito;
    var info = $('arremesso-info');
    if (feito) info.textContent = jogo.msg || 'Desafio de hoje feito: ' + plural(a.dias[hoje], 'ponto', 'pontos') + '. Posições novas amanhã; até lá, treine à vontade.';
    else info.textContent = jogo.msg || 'Primeiro arremesso: ' + descreverPosicao(pos) + '.';

    if (desenhar !== false && !jogo.segurando && !jogo.animando) {
      ajustarBarra(pos);
      if (tela) tela.parado(feito ? null : pos.distancia);
    }
  }

  function comecar() {
    if (!aberto() || jogo.segurando || jogo.animando) return;
    if (jogo.modo === 'desafio' && desafioFeito()) return;
    clearTimeout(jogo.espera);
    var pos = posicaoAtual();
    ajustarBarra(pos);
    if (tela) tela.parado(pos.distancia);
    jogo.segurando = true;
    jogo.inicio = relogio();
    jogo.periodo = B.periodoDaBarra(pos.distancia);
    var passo = function () {
      if (!jogo.segurando) return;
      moverCursor(B.forcaNoTempo(relogio() - jogo.inicio, jogo.periodo));
      jogo.quadro = requestAnimationFrame(passo);
    };
    moverCursor(0);
    jogo.quadro = requestAnimationFrame(passo);
  }

  function soltar() {
    if (!jogo.segurando) return;
    jogo.segurando = false;
    if (jogo.quadro) cancelAnimationFrame(jogo.quadro);
    jogo.quadro = 0;
    var forca = B.forcaNoTempo(relogio() - jogo.inicio, jogo.periodo);
    moverCursor(forca);
    var pos = posicaoAtual();
    var r = B.simularArremesso(pos.distancia, forca);
    var pts = B.pontosDoArremesso(pos, r);
    jogo.animando = true;
    var terminar = function () {
      jogo.animando = false;
      if (aberto()) registrar(pos, r, pts, forca);
    };
    if (tela) tela.animar(pos.distancia, r, terminar, menosMovimento());
    else terminar();
  }

  function registrar(pos, r, pts, forca) {
    var largura = B.larguraDaFaixa(pos.distancia);
    var desvio = forca - CENTRO;
    var texto;
    if (r.swish) texto = 'Swish! +' + pts + '.';
    else if (r.cesta) texto = (r.tocouTabela ? 'Cesta com tabela! +' : 'Cesta! +') + pts + '.';
    else if (Math.abs(desvio) <= largura / 2) texto = r.tocouAro ? 'Rodou no aro e saiu. Quase!' : 'Passou raspando. Quase!';
    else texto = desvio > 0 ? 'Forte demais.' : 'Fraco demais.';
    if (r.cesta) tocar(r.swish ? [784, 988, 1319] : [784, 1047]);

    var a = api.estado().basquete.arremesso;
    var hoje = api.hoje();
    var acabou = false;
    if (jogo.modo === 'livre') {
      jogo.livreTentativas += 1;
      if (r.cesta) jogo.livreCestas += 1;
      jogo.livre += 3; // passo que percorre as 10 posições
      jogo.msg = texto + ' Agora: ' + descreverPosicao(posicaoAtual()) + '.';
    } else {
      jogo.tentativa += 1;
      jogo.pontos += pts;
      if (jogo.tentativa >= 10) {
        acabou = true;
        var antes = a.recorde;
        a.dias[hoje] = Math.min(60, jogo.pontos);
        var novo = jogo.pontos > antes;
        if (novo) a.recorde = Math.min(60, jogo.pontos);
        api.persistir();
        jogo.msg = texto + ' Fim do desafio: ' + plural(jogo.pontos, 'ponto', 'pontos') + '.' +
          (novo ? ' Novo recorde!' : ' Recorde: ' + antes + '.');
        if (novo && antes > 0) api.avisar('Novo recorde no arremesso: ' + jogo.pontos + ' pontos!');
        if (novo) tocar([523, 659, 784, 1047]);
      } else {
        jogo.msg = texto + ' Próximo: ' + descreverPosicao(posicaoAtual()) + '.';
      }
    }
    $('arremesso-anuncio').textContent = jogo.msg;
    renderQuadra(false);
    if (acabou) focar($('arremesso-livre'));
    clearTimeout(jogo.espera);
    jogo.espera = setTimeout(function () {
      if (!jogo.segurando && !jogo.animando && aberto()) renderQuadra();
    }, menosMovimento() ? 0 : 900);
  }

  function ligarQuadra() {
    var bt = $('arremesso-botao');
    if (!bt) return;
    function fimDoGesto() {
      cliqueDoGesto = true;
      setTimeout(function () { cliqueDoGesto = false; }, 0);
      soltar();
    }
    bt.addEventListener('pointerdown', function (ev) {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      ev.preventDefault();
      try { bt.setPointerCapture(ev.pointerId); } catch (e) { /* sem captura */ }
      comecar();
    });
    bt.addEventListener('pointerup', fimDoGesto);
    bt.addEventListener('pointercancel', fimDoGesto);
    bt.addEventListener('keydown', function (ev) {
      if (ev.key !== ' ' && ev.key !== 'Enter') return;
      ev.preventDefault();
      if (!ev.repeat) comecar();
    });
    bt.addEventListener('keyup', function (ev) {
      if (ev.key !== ' ' && ev.key !== 'Enter') return;
      ev.preventDefault();
      fimDoGesto();
    });
    bt.addEventListener('blur', function () { if (jogo.segurando) soltar(); });
    bt.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    // Clique sem segurar (leitor de tela, por exemplo): um clique começa, o outro solta.
    bt.addEventListener('click', function () {
      if (cliqueDoGesto) {
        cliqueDoGesto = false;
        return;
      }
      if (jogo.segurando) {
        soltar();
        return;
      }
      comecar();
      if (jogo.segurando) $('arremesso-anuncio').textContent = 'Marcador andando. Clique de novo para soltar.';
    });
    $('arremesso-livre').addEventListener('click', function () {
      if (!aberto()) return;
      cancelarArremesso();
      jogo.modo = 'livre';
      jogo.livre = 0;
      jogo.msg = '';
      renderQuadra();
      $('arremesso-info').textContent = 'Treino livre: ' + descreverPosicao(posicaoAtual()) + '. Não conta para o recorde.';
      focar(bt);
    });
  }

  /* ---------------------------- quiz ---------------------------- */

  var quiz = { dia: '', mostrando: null };

  function respostasDoDia(hoje, total) {
    var lista = (api.estado().basquete.quiz[hoje] || []).slice(0, total);
    while (lista.length < total) lista.push(-1);
    return lista;
  }

  function renderQuiz(focarEm) {
    var caixa = $('quiz');
    if (!caixa || !aberto()) return;
    var hoje = api.hoje();
    if (quiz.dia !== hoje) quiz = { dia: hoje, mostrando: null };
    var idxs = B.perguntasDoDia(hoje, 3);
    var resp = respostasDoDia(hoje, idxs.length);
    var certas = 0;
    var respondidas = 0;
    idxs.forEach(function (q, i) {
      if (resp[i] < 0) return;
      respondidas += 1;
      var o = B.opcoesDaPergunta(q, hoje)[resp[i]];
      if (o && o.certa) certas += 1;
    });
    var atual = quiz.mostrando !== null ? quiz.mostrando : resp.indexOf(-1);

    limpar(caixa);
    caixa.appendChild(el('div', { classe: 'quiz-topo' }, [
      el('h3', { classe: 'quiz-titulo', texto: 'Quiz do dia' }),
      el('span', {
        classe: 'etiqueta-mono',
        texto: atual >= 0
          ? 'pergunta ' + (atual + 1) + ' de ' + idxs.length + (respondidas ? ' · ' + certas + ' certa' + (certas === 1 ? '' : 's') : '')
          : certas + ' de ' + idxs.length
      })
    ]));

    if (atual < 0) {
      var frases = ['Amanhã tem revanche: as explicações ajudam.', 'Uma certa. Amanhã tem mais.', 'Boa! Faltou pouco para gabaritar.', 'Gabaritou! Você manja de basquete.'];
      var res = el('p', { classe: 'quiz-resultado', tabindex: '-1', texto: 'Você acertou ' + certas + ' de ' + idxs.length + '. ' + frases[Math.min(certas, 3)] });
      caixa.appendChild(res);
      caixa.appendChild(el('p', { classe: 'dica', texto: 'Três perguntas novas amanhã.' }));
      if (focarEm === 'resultado') focar(res);
      return;
    }

    var qi = idxs[atual];
    var q = B.PERGUNTAS[qi];
    var opcoes = B.opcoesDaPergunta(qi, hoje);
    var escolhida = resp[atual];
    caixa.appendChild(el('p', { classe: 'quiz-pergunta', id: 'quiz-pergunta', texto: q.pergunta }));
    var grupo = el('div', { classe: 'quiz-opcoes', role: 'group', 'aria-labelledby': 'quiz-pergunta' });
    opcoes.forEach(function (o, k) {
      var classe = 'quiz-opcao';
      var marca = null;
      var nota = null;
      if (escolhida >= 0 && o.certa) {
        classe += ' certa';
        marca = icone('check');
        nota = el('span', { classe: 'sr', texto: ' (resposta certa)' });
      } else if (escolhida >= 0 && k === escolhida) {
        classe += ' errada';
        marca = icone('fechar');
        nota = el('span', { classe: 'sr', texto: ' (sua resposta)' });
      }
      grupo.appendChild(el('button', {
        type: 'button',
        classe: classe,
        disabled: escolhida >= 0 ? true : null,
        onclick: function () { responder(atual, k); }
      }, [marca, el('span', { texto: o.texto }), nota]));
    });
    caixa.appendChild(grupo);

    if (escolhida >= 0) {
      var acertou = !!(opcoes[escolhida] && opcoes[escolhida].certa);
      caixa.appendChild(el('p', { classe: 'quiz-explicacao', id: 'quiz-explicacao' }, [
        el('strong', { texto: acertou ? 'Acertou! ' : 'Não foi dessa vez. ' }), q.explicacao
      ]));
      var ultima = resp.indexOf(-1) < 0;
      var prox = botao(ultima ? 'Ver resultado' : 'Próxima pergunta', {
        classe: 'botao-pequeno',
        icone: 'dir',
        clique: function () {
          quiz.mostrando = null;
          renderQuiz(ultima ? 'resultado' : 'opcao');
        }
      });
      prox.setAttribute('aria-describedby', 'quiz-explicacao');
      caixa.appendChild(prox);
      if (focarEm === 'proxima') focar(prox);
    } else if (focarEm === 'opcao') {
      focar(grupo.querySelector('button'));
    }
  }

  function responder(i, k) {
    if (!aberto()) return;
    var b = api.estado().basquete;
    var hoje = api.hoje();
    var idxs = B.perguntasDoDia(hoje, 3);
    var lista = respostasDoDia(hoje, idxs.length);
    if (lista[i] >= 0) return;
    lista[i] = k;
    b.quiz[hoje] = lista;
    api.persistir();
    quiz.mostrando = i;
    var o = B.opcoesDaPergunta(idxs[i], hoje)[k];
    tocar(o && o.certa ? [988, 1319] : [330]);
    renderQuiz('proxima');
  }

  /* ================================================================== */
  /* Relógio, limpeza e ganchos do app                                   */
  /* ================================================================== */

  var podadoEm = '';

  /** Uma vez por dia: tira registros velhos de avisos, trocas e quiz. */
  function podarSeNovoDia() {
    var hoje = api.hoje();
    if (podadoEm === hoje) return;
    podadoEm = hoje;
    var e = api.estado();
    function contar() {
      return Object.keys(e.lembretes.avisados).length + Object.keys(e.lembretes.feitos).length + e.lembretes.itens.length +
        Object.keys(e.basquete.trocas).length + Object.keys(e.basquete.quiz).length;
    }
    var antes = contar();
    L.podar(e.lembretes, hoje);
    var limite = N.adicionarDias(hoje, -60);
    ['trocas', 'quiz'].forEach(function (campo) {
      Object.keys(e.basquete[campo]).forEach(function (dia) { if (dia < limite) delete e.basquete[campo][dia]; });
    });
    if (contar() !== antes) api.persistir();
  }

  function tique() {
    if (!api) return;
    var agora = api.agora();
    var cfg = lerGerais();
    var r = L.avisosGerais(cfg, agora);
    if (r.avisos.length) {
      cfg.ultimos = r.ultimos;
      gravarGerais(cfg);
      r.avisos.forEach(function (a) {
        notificar({
          titulo: a.titulo,
          corpo: a.corpo,
          tag: 'painel-' + a.tipo,
          acao: a.tipo === 'agua' && aberto()
            ? { rotulo: 'Bebi 1 copo', executar: function () { if (aberto()) api.mudarAgua(1); } }
            : null
        });
      });
    }
    if (!aberto()) return;
    avisosPessoais(agora);
    renderLembretes(false);
    if (document.visibilityState === 'hidden') return;
    if (Date.now() - clima.tentouEm > 25 * MINUTO) atualizarClima(false);
    if (Date.now() - nba.tentouEm > intervaloDosJogos()) atualizarJogos(false);
    else if (nba.atualizadoEm && !document.querySelector('#basquete :focus')) renderBasquete(); // "começa em X min" anda com o relógio
  }

  function renderizar() {
    if (!api || !aberto()) return;
    podarSeNovoDia();
    renderClima();
    renderLembretes(true);
    renderPermissao();
    renderBasquete();
    renderQuadra();
    renderQuiz();
    if (Date.now() - clima.tentouEm > 25 * MINUTO) atualizarClima(false);
    if (Date.now() - nba.tentouEm > intervaloDosJogos()) atualizarJogos(false);
  }

  /** O painel trancou: tira da tela o que é pessoal e zera o jogo em andamento. */
  function reiniciar() {
    cancelarArremesso();
    jogo = novoJogo();
    quiz = { dia: '', mostrando: null };
    nba.escolhido = null;
    nba.dia = null;
    assinaturaLembretes = '';
    podadoEm = '';
    ['lista-lembretes', 'lista-lembretes-todos', 'quiz', 'lembretes-permissao'].forEach(function (id) {
      var n = $(id);
      if (n) limpar(n);
    });
    ['lembretes-resumo', 'lembretes-total', 'arremesso-info', 'arremesso-anuncio', 'clima-anuncio'].forEach(function (id) {
      var n = $(id);
      if (n) n.textContent = '';
    });
    var texto = $('lembrete-texto');
    if (texto) texto.value = '';
  }

  /** "Apagar tudo": também some a configuração de água e treino (fica fora do cofre). */
  function aoApagar() {
    reiniciar();
    try { api.armazenamento.removeItem(L.CHAVE_GERAIS); } catch (e) { /* nada a apagar */ }
  }

  function preparar(a) {
    api = a;
    el = a.el;
    icone = a.icone;
    botao = a.botao;
    limpar = a.limpar;
    focar = a.focar;
    plural = a.plural;
    ligarClima();
    ligarLembretes();
    ligarBasquete();
    ligarQuadra();
    setInterval(tique, 30000);
    setTimeout(tique, 3000);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') tique();
    });
  }

  /* Só dados públicos (clima e placares), para a assistente. Nada do cofre fica aqui. */
  PDV.extrasDados = {
    climaResumo: function () {
      if (!api) return '';
      var p = previsao();
      return p ? C.resumo(p, api.hoje(), api.agora().getTime()) : '';
    },
    /** Linhas curtas dos jogos de hoje e de ontem; os do time indicado e os ao vivo vêm antes. */
    jogosResumo: function (time) {
      if (!api) return [];
      var hoje = api.hoje();
      function peso(j) { return (ehDoTime(j, time) ? 4 : 0) + (j.estado === 'in' ? 2 : 0); }
      var linhas = jogosDe(hoje).map(function (j) { return { j: j, t: 'hoje: ' + B.resumoDoJogo(j, N.horaCurta) }; })
        .concat(jogosDe(N.adicionarDias(hoje, -1)).map(function (j) { return { j: j, t: 'ontem: ' + B.resumoDoJogo(j, N.horaCurta) }; }));
      linhas.sort(function (x, y) { return peso(y.j) - peso(x.j); });
      return linhas.slice(0, 8).map(function (x) { return x.t; });
    }
  };

  PDV.extras = Array.isArray(PDV.extras) ? PDV.extras : [];
  PDV.extras.push({ preparar: preparar, renderizar: renderizar, reiniciar: reiniciar, aoApagar: aoApagar });
})(typeof self !== 'undefined' ? self : this);
