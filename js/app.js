/*
 * Painel da Vida — interface.
 * Liga os dados pessoais (localStorage) e os dados do dia (data/dia.js) às seções da página.
 *
 * Segurança: todo texto que vem de fora (notícias, Wikipédia, backup) entra com
 * textContent, nunca innerHTML. Links só http/https, abertos em nova aba com
 * rel="noopener noreferrer".
 */
(function () {
  'use strict';

  var PDV = window.PDV || {};
  var N = PDV.nucleo;
  var A = PDV.armazenamento;
  var EX = PDV.exercicios;
  var ID = PDV.ideias;
  var SVGNS = 'http://www.w3.org/2000/svg';
  var XLINK = 'http://www.w3.org/1999/xlink';

  function $(id) { return document.getElementById(id); }

  if (!N || !A || !EX || !ID) {
    var faixaErro = $('faixa-aviso');
    if (faixaErro) {
      faixaErro.hidden = false;
      faixaErro.textContent = 'Não foi possível carregar os arquivos do painel (pasta js). Confira se a pasta do site está completa.';
    }
    return;
  }

  /* ================================================================== */
  /* Relógio (com modo simulação para testes: ?simular=2026-12-06T20:30)  */
  /* ================================================================== */

  var parametros = {};
  try {
    new URLSearchParams(window.location.search).forEach(function (v, k) { parametros[k] = v; });
  } catch (e) { /* navegador muito antigo: sem parâmetros */ }

  var deslocamentoMs = 0;
  var simulando = false;
  (function configurarSimulacao() {
    var m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{1,2}):(\d{2}))?$/.exec(parametros.simular || '');
    if (!m || !N.chaveValida(m[1])) return;
    var p = N.partesDaChave(m[1]);
    var real = new Date();
    var alvo = new Date(p.ano, p.mes - 1, p.dia,
      m[2] ? Math.min(23, +m[2]) : real.getHours(), m[3] ? Math.min(59, +m[3]) : real.getMinutes(), real.getSeconds());
    deslocamentoMs = alvo.getTime() - real.getTime();
    simulando = true;
  })();

  function agora() { return new Date(Date.now() + deslocamentoMs); }
  function relogioMonotonico() {
    return window.performance && performance.now ? performance.now() : Date.now();
  }

  var CHAVE = simulando ? A.CHAVE + '.simulacao' : A.CHAVE;
  var prefereMenosMovimento = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ================================================================== */
  /* Armazenamento                                                       */
  /* ================================================================== */

  var memoria = {
    dados: {},
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(this.dados, k) ? this.dados[k] : null; },
    setItem: function (k, v) { this.dados[k] = String(v); },
    removeItem: function (k) { delete this.dados[k]; }
  };

  function obterArmazenamento() {
    try {
      var s = window.localStorage;
      var teste = '__painel_teste__';
      s.setItem(teste, '1');
      s.removeItem(teste);
      return s;
    } catch (e) {
      return null;
    }
  }

  var armazenamento = obterArmazenamento();
  var semArmazenamento = !armazenamento;
  if (!armazenamento) armazenamento = memoria;

  var carga = A.carregar(armazenamento, CHAVE);
  var estado = carga.estado;
  var gravacaoBloqueada = !!carga.bloquearGravacao;
  var hoje = N.chaveDoDia(agora());
  var ultimaHora = agora().getHours();

  var temporizadorSalvar = null;
  var avisouFalha = false;

  function salvarAgora() {
    if (temporizadorSalvar) {
      clearTimeout(temporizadorSalvar);
      temporizadorSalvar = null;
    }
    if (gravacaoBloqueada) return;
    if (!A.salvar(armazenamento, estado, CHAVE) && !avisouFalha) {
      avisouFalha = true;
      avisar('Não foi possível salvar: o armazenamento do navegador está cheio ou bloqueado. Exporte um backup em Configurações.', { tipo: 'erro', duracao: 12000 });
    }
  }

  function persistir() {
    if (temporizadorSalvar) clearTimeout(temporizadorSalvar);
    temporizadorSalvar = setTimeout(salvarAgora, 250);
  }

  window.addEventListener('pagehide', salvarAgora);

  /* ================================================================== */
  /* Utilidades de DOM                                                   */
  /* ================================================================== */

  function adicionar(pai, filhos) {
    (filhos || []).forEach(function (f) {
      if (f === null || f === undefined || f === false) return;
      pai.appendChild(typeof f === 'string' ? document.createTextNode(f) : f);
    });
    return pai;
  }

  /** Cria um elemento. "texto" vira textContent (nunca HTML). */
  function el(tag, props, filhos) {
    var n = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'texto') n.textContent = v;
        else if (k === 'classe') n.className = v;
        else if (k.indexOf('on') === 0 && typeof v === 'function') n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? '' : String(v));
      });
    }
    return adicionar(n, filhos);
  }

  function icone(nome) {
    var svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'icone');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    var use = document.createElementNS(SVGNS, 'use');
    use.setAttribute('href', '#i-' + nome);
    use.setAttributeNS(XLINK, 'xlink:href', '#i-' + nome);
    svg.appendChild(use);
    return svg;
  }

  function trocarIcone(elemento, nome) {
    var use = elemento.querySelector('use');
    if (!use) return;
    use.setAttribute('href', '#i-' + nome);
    use.setAttributeNS(XLINK, 'xlink:href', '#i-' + nome);
  }

  function limpar(n) {
    while (n.firstChild) n.removeChild(n.firstChild);
  }

  function botao(rotulo, opcoes) {
    opcoes = opcoes || {};
    var b = el('button', {
      type: 'button',
      classe: 'botao' + (opcoes.classe ? ' ' + opcoes.classe : ''),
      'aria-label': opcoes.ariaLabel,
      'aria-pressed': opcoes.pressionado === undefined ? null : String(!!opcoes.pressionado),
      'data-acao': opcoes.acao,
      title: opcoes.titulo,
      onclick: opcoes.clique
    });
    if (opcoes.icone) b.appendChild(icone(opcoes.icone));
    if (rotulo) b.appendChild(el('span', { texto: rotulo }));
    return b;
  }

  function focar(alvo) {
    var n = typeof alvo === 'string' ? document.querySelector(alvo) : alvo;
    if (n && typeof n.focus === 'function') n.focus();
  }

  function seletorAtributo(nome, valor) {
    var v = window.CSS && CSS.escape ? CSS.escape(valor) : String(valor).replace(/["\\]/g, '\\$&');
    return '[' + nome + '="' + v + '"]';
  }

  function citar(texto) {
    return '“' + (texto.length > 40 ? texto.slice(0, 39) + '…' : texto) + '”';
  }

  function plural(n, um, varios) {
    return n + ' ' + (n === 1 ? um : varios);
  }

  /* ================================================================== */
  /* Avisos (toasts) e faixa de aviso                                    */
  /* ================================================================== */

  function avisar(mensagem, opcoes) {
    opcoes = opcoes || {};
    var caixa = $('avisos');
    var item = el('div', { classe: 'aviso' + (opcoes.tipo === 'erro' ? ' aviso-erro' : '') });
    function fechar() {
      if (item.parentNode) item.parentNode.removeChild(item);
    }
    item.appendChild(el('span', { classe: 'aviso-texto', texto: mensagem }));
    if (opcoes.acao) {
      item.appendChild(botao(opcoes.acao.rotulo, {
        classe: 'botao-pequeno',
        clique: function () { fechar(); opcoes.acao.executar(); }
      }));
    }
    item.appendChild(el('button', { type: 'button', classe: 'aviso-fechar', 'aria-label': 'Fechar aviso', onclick: fechar }, [icone('fechar')]));
    caixa.appendChild(item);
    while (caixa.children.length > 3) caixa.removeChild(caixa.firstChild);
    setTimeout(fechar, opcoes.duracao || 7000);
  }

  function renderFaixa() {
    var mensagens = [];
    if (simulando) {
      mensagens.push('Modo simulação: o painel finge que agora é ' + N.dataPorExtenso(hoje) + ', ' +
        N.horaCurta(agora()) + ', e usa dados separados dos seus. Tire "?simular=..." do endereço para voltar.');
    }
    if (semArmazenamento) mensagens.push('Este navegador não deixa salvar dados: o que você fizer agora some ao fechar a página.');
    if (carga.situacao === 'corrompido') {
      mensagens.push('Os dados salvos estavam danificados. Uma cópia foi guardada e o painel recomeçou do zero. Se tiver um backup, importe em Configurações.');
    }
    if (carga.situacao === 'versao-futura') mensagens.push(carga.mensagem + ' Por segurança, nada será salvo até lá.');
    var faixa = $('faixa-aviso');
    faixa.hidden = !mensagens.length;
    faixa.textContent = mensagens.join(' ');
  }

  /* ================================================================== */
  /* Cabeçalho e tema                                                    */
  /* ================================================================== */

  function renderCabecalho() {
    $('saudacao').textContent = N.saudacao(agora().getHours()) + ', ' + estado.config.nome + '!';
    $('data-hoje').textContent = N.dataPorExtenso(hoje);
  }

  function aplicarTema() {
    var escuro = estado.config.tema === 'escuro';
    document.documentElement.setAttribute('data-tema', escuro ? 'escuro' : 'claro');
    var b = $('botao-tema');
    b.setAttribute('aria-pressed', String(escuro));
    trocarIcone(b, escuro ? 'sol' : 'lua');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', escuro ? '#0E0F12' : '#FBF4EC');
    var radios = document.querySelectorAll('input[name="config-tema"]');
    for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === estado.config.tema;
    if (PDV.globo) PDV.globo.atualizarCores();
  }

  $('botao-tema').addEventListener('click', function () {
    estado.config.tema = estado.config.tema === 'escuro' ? 'claro' : 'escuro';
    aplicarTema();
    persistir();
  });

  /* ================================================================== */
  /* Foco do dia                                                         */
  /* ================================================================== */

  function focoDoDia(criar) {
    var f = estado.foco[hoje];
    if (!f && criar) {
      f = estado.foco[hoje] = {
        frase: '',
        prioridades: [{ texto: '', feita: false }, { texto: '', feita: false }, { texto: '', feita: false }]
      };
    }
    return f || { frase: '', prioridades: [] };
  }

  function limparFocoVazio() {
    var f = estado.foco[hoje];
    if (f && !f.frase.trim() && f.prioridades.every(function (p) { return !p.texto.trim(); })) delete estado.foco[hoje];
  }

  function renderFoco() {
    var f = focoDoDia(false);
    var frase = $('foco-frase');
    if (document.activeElement !== frase) frase.value = f.frase || '';
    for (var i = 0; i < 3; i++) {
      var p = f.prioridades[i] || { texto: '', feita: false };
      var campo = $('foco-p' + i);
      var caixa = $('foco-c' + i);
      if (document.activeElement !== campo) campo.value = p.texto;
      var temTexto = !!p.texto.trim();
      caixa.disabled = !temTexto;
      caixa.checked = temTexto && p.feita;
      campo.classList.toggle('riscado', caixa.checked);
    }
  }

  $('foco-frase').addEventListener('input', function (e) {
    focoDoDia(true).frase = e.target.value.slice(0, 200);
    limparFocoVazio();
    persistir();
  });

  [0, 1, 2].forEach(function (i) {
    $('foco-p' + i).addEventListener('input', function (e) {
      var f = focoDoDia(true);
      var p = f.prioridades[i];
      p.texto = e.target.value.slice(0, 120);
      if (!p.texto.trim()) p.feita = false;
      var caixa = $('foco-c' + i);
      caixa.disabled = !p.texto.trim();
      caixa.checked = p.feita;
      e.target.classList.toggle('riscado', p.feita);
      limparFocoVazio();
      persistir();
    });
    $('foco-c' + i).addEventListener('change', function (e) {
      var f = focoDoDia(true);
      f.prioridades[i].feita = e.target.checked;
      $('foco-p' + i).classList.toggle('riscado', e.target.checked);
      persistir();
    });
  });

  /* ================================================================== */
  /* Tarefas                                                             */
  /* ================================================================== */

  var pilhaDesfazer = [];
  var tarefaAberta = null;
  var tarefaEditando = null;
  var arrastandoId = null;

  var TEXTOS_VAZIOS = {
    fiz: 'Nada marcado como feito hoje. Conclua uma tarefa ou anote aqui algo que você já fez: conta como vitória.',
    hoje: 'Nenhuma tarefa para hoje ainda. Escreva abaixo o que você quer fazer e aperte Enter.',
    planejo: 'Sem planos por enquanto. Anote ideias para depois; com data, elas passam para “Vou fazer hoje” no dia certo.'
  };
  var NOMES_DESTINO = { fiz: 'Fiz', hoje: 'Hoje', planejo: 'Planejo' };

  function guardarParaDesfazer(descricao) {
    pilhaDesfazer.push({ tarefas: JSON.parse(JSON.stringify(estado.tarefas)), descricao: descricao });
    if (pilhaDesfazer.length > 30) pilhaDesfazer.shift();
    atualizarBotaoDesfazer();
  }

  function atualizarBotaoDesfazer() {
    var b = $('tarefas-desfazer');
    var ultimo = pilhaDesfazer[pilhaDesfazer.length - 1];
    b.disabled = !ultimo;
    if (ultimo) {
      b.setAttribute('aria-label', 'Desfazer: ' + ultimo.descricao);
      b.title = 'Desfazer: ' + ultimo.descricao;
    } else {
      b.removeAttribute('aria-label');
      b.title = 'Nada para desfazer';
    }
  }

  function desfazer() {
    var ultimo = pilhaDesfazer.pop();
    if (!ultimo) return;
    estado.tarefas = ultimo.tarefas;
    tarefaAberta = null;
    tarefaEditando = null;
    persistir();
    aposMudarTarefas();
    avisar('Desfeito: ' + ultimo.descricao + '.');
  }

  $('tarefas-desfazer').addEventListener('click', desfazer);

  function indiceDaTarefa(id) {
    for (var i = 0; i < estado.tarefas.length; i++) if (estado.tarefas[i].id === id) return i;
    return -1;
  }

  function aplicarVirada() {
    var r = N.aplicarViradaDoDia(estado.tarefas, hoje);
    if (r.mudou) {
      estado.tarefas = r.tarefas;
      persistir();
    }
    return r.mudou;
  }

  function aposMudarTarefas() {
    renderTarefas();
    renderHistorico();
    renderRevisao();
  }

  function seletorTarefa(id) {
    return '.tarefa' + seletorAtributo('data-id', id);
  }

  function posicaoNaColuna(tarefa) {
    var coluna = tarefa.coluna;
    var lista = N.tarefasDaColuna(estado.tarefas, coluna, hoje);
    for (var i = 0; i < lista.length; i++) if (lista[i].id === tarefa.id) return i;
    return 0;
  }

  function focoNaColuna(coluna, posicao) {
    var caixas = $('lista-' + coluna).querySelectorAll('.tarefa .caixa');
    if (caixas.length) caixas[Math.min(posicao, caixas.length - 1)].focus();
    else focar($('nova-' + coluna));
  }

  function renderTarefas() {
    N.COLUNAS.forEach(function (coluna) {
      var lista = N.tarefasDaColuna(estado.tarefas, coluna, hoje);
      var ul = $('lista-' + coluna);
      limpar(ul);
      $('conta-' + coluna).textContent = String(lista.length);
      if (!lista.length) {
        ul.appendChild(el('li', { classe: 'vazio', texto: TEXTOS_VAZIOS[coluna] }));
        return;
      }
      lista.forEach(function (t) { ul.appendChild(itemTarefa(t)); });
    });
    atualizarBotaoDesfazer();
  }

  function itemTarefa(t) {
    var feita = t.coluna === 'fiz';
    var li = el('li', { classe: 'tarefa' + (feita ? ' feita' : ''), 'data-id': t.id });
    if (tarefaEditando === t.id) {
      li.appendChild(formularioEdicao(t));
      return li;
    }
    li.setAttribute('draggable', 'true');

    var caixa = el('input', { type: 'checkbox', classe: 'caixa', 'aria-label': (feita ? 'Desmarcar: ' : 'Concluir: ') + t.texto });
    caixa.checked = feita;
    caixa.addEventListener('change', function () { concluir(t.id); });

    var corpo = el('div', { classe: 'tarefa-corpo' }, [el('span', { classe: 'tarefa-texto', texto: t.texto })]);
    var etiquetas = [];
    var atraso = N.rotuloAtraso(t, hoje);
    if (atraso) etiquetas.push(el('span', { classe: 'etiqueta etiqueta-alerta', texto: atraso }));
    if (t.coluna === 'hoje' && t.veioDoPlano && !atraso) etiquetas.push(el('span', { classe: 'etiqueta', texto: 'planejada' }));
    if (t.coluna === 'planejo' && t.data) etiquetas.push(el('span', { classe: 'etiqueta', texto: N.rotuloPlano(t, hoje) }));
    if (etiquetas.length) corpo.appendChild(el('span', { classe: 'tarefa-etiquetas' }, etiquetas));

    var aberta = tarefaAberta === t.id;
    var botaoAcoes = el('button', {
      type: 'button',
      classe: 'botao botao-icone botao-acoes',
      'aria-expanded': String(aberta),
      'aria-controls': 'acoes-' + t.id,
      'aria-label': 'Ações: ' + t.texto,
      title: 'Editar, mover ou excluir'
    }, [icone('opcoes')]);
    botaoAcoes.addEventListener('click', function () {
      tarefaAberta = aberta ? null : t.id;
      renderTarefas();
      focar(seletorTarefa(t.id) + ' .botao-acoes');
    });

    li.appendChild(el('div', { classe: 'tarefa-linha' }, [el('label', { classe: 'alvo-caixa' }, [caixa]), corpo, botaoAcoes]));
    if (aberta) li.appendChild(painelAcoes(t));

    li.addEventListener('dragstart', function (e) {
      arrastandoId = t.id;
      li.classList.add('arrastando');
      try {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', t.texto);
      } catch (erro) { /* alguns navegadores não deixam */ }
    });
    li.addEventListener('dragend', function () {
      arrastandoId = null;
      li.classList.remove('arrastando');
      var colunas = document.querySelectorAll('.coluna.alvo-arrasto');
      for (var i = 0; i < colunas.length; i++) colunas[i].classList.remove('alvo-arrasto');
    });
    return li;
  }

  function painelAcoes(t) {
    var botoes = [botao('Editar', {
      icone: 'lapis',
      clique: function () {
        tarefaEditando = t.id;
        tarefaAberta = null;
        renderTarefas();
        focar($('editar-texto-' + t.id));
      }
    })];
    N.COLUNAS.forEach(function (destino) {
      if (destino === t.coluna) return;
      botoes.push(botao('Mover para ' + NOMES_DESTINO[destino], { icone: 'setas', clique: function () { mover(t.id, destino); } }));
    });
    botoes.push(botao('Excluir', { icone: 'lixeira', classe: 'botao-perigo', clique: function () { excluir(t.id); } }));
    var painel = el('div', { classe: 'tarefa-acoes', id: 'acoes-' + t.id, role: 'group', 'aria-label': 'Ações para ' + t.texto }, botoes);
    painel.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      tarefaAberta = null;
      renderTarefas();
      focar(seletorTarefa(t.id) + ' .botao-acoes');
    });
    return painel;
  }

  function formularioEdicao(t) {
    var campo = el('input', { id: 'editar-texto-' + t.id, classe: 'campo', type: 'text', maxlength: 300, 'aria-label': 'Texto da tarefa', autocomplete: 'off' });
    campo.value = t.texto;
    var data = null;
    if (t.coluna === 'planejo') {
      data = el('input', { id: 'editar-data-' + t.id, classe: 'campo campo-data', type: 'date', 'aria-label': 'Data do plano (opcional)' });
      data.value = t.data || '';
    }
    function cancelar() {
      tarefaEditando = null;
      renderTarefas();
      focar(seletorTarefa(t.id) + ' .botao-acoes');
    }
    var form = el('form', { classe: 'tarefa-edicao' }, [
      campo,
      data,
      el('div', { classe: 'linha-botoes' }, [
        el('button', { type: 'submit', classe: 'botao botao-primario botao-pequeno' }, [icone('check'), el('span', { texto: 'Salvar' })]),
        botao('Cancelar', { classe: 'botao-pequeno', clique: cancelar })
      ])
    ]);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var texto = N.limparTextoCurto(campo.value, 300);
      if (!texto) {
        avisar('A tarefa precisa de um texto. Para apagar, use Excluir.');
        campo.focus();
        return;
      }
      var novaData = data ? (N.chaveValida(data.value) ? data.value : null) : undefined;
      tarefaEditando = null;
      var i = indiceDaTarefa(t.id);
      if (i >= 0 && (texto !== t.texto || (data && novaData !== t.data))) {
        guardarParaDesfazer('editar ' + citar(t.texto));
        var nova = Object.assign({}, estado.tarefas[i], { texto: texto });
        if (data) nova.data = novaData;
        estado.tarefas[i] = nova;
        persistir();
      }
      var moveu = aplicarVirada();
      aposMudarTarefas();
      focar(seletorTarefa(t.id) + ' .botao-acoes');
      if (moveu) avisar('Com a data de hoje, o plano foi para “Vou fazer hoje”.');
    });
    form.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelar();
      }
    });
    return form;
  }

  function concluir(id) {
    var i = indiceDaTarefa(id);
    if (i < 0) return;
    var t = estado.tarefas[i];
    var colunaAntes = t.coluna;
    var posicao = posicaoNaColuna(t);
    guardarParaDesfazer((colunaAntes === 'fiz' ? 'desmarcar ' : 'concluir ') + citar(t.texto));
    estado.tarefas[i] = N.alternarConclusao(t, hoje);
    tarefaAberta = null;
    persistir();
    aposMudarTarefas();
    focoNaColuna(colunaAntes, posicao);
    if (colunaAntes !== 'fiz') {
      avisar('Feito: ' + citar(t.texto) + ' foi para “Fiz”.', { acao: { rotulo: 'Desfazer', executar: desfazer }, duracao: 5000 });
    }
  }

  function mover(id, destino) {
    var i = indiceDaTarefa(id);
    if (i < 0 || estado.tarefas[i].coluna === destino) return;
    var t = estado.tarefas[i];
    guardarParaDesfazer('mover ' + citar(t.texto) + ' para ' + NOMES_DESTINO[destino]);
    estado.tarefas[i] = N.moverTarefa(t, destino, hoje);
    tarefaAberta = null;
    persistir();
    aposMudarTarefas();
    focar(seletorTarefa(id) + ' .botao-acoes');
    avisar('Movida para “' + N.NOMES_COLUNAS[destino] + '”.', { acao: { rotulo: 'Desfazer', executar: desfazer }, duracao: 5000 });
  }

  function excluir(id) {
    var i = indiceDaTarefa(id);
    if (i < 0) return;
    var t = estado.tarefas[i];
    var coluna = t.coluna;
    var posicao = posicaoNaColuna(t);
    guardarParaDesfazer('excluir ' + citar(t.texto));
    estado.tarefas.splice(i, 1);
    tarefaAberta = null;
    persistir();
    aposMudarTarefas();
    focoNaColuna(coluna, posicao);
    avisar('Tarefa excluída: ' + citar(t.texto) + '.', { acao: { rotulo: 'Desfazer', executar: desfazer } });
  }

  var formsNovaTarefa = document.querySelectorAll('.nova-tarefa');
  for (var f = 0; f < formsNovaTarefa.length; f++) {
    (function (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var coluna = form.getAttribute('data-coluna');
        var campo = $('nova-' + coluna);
        var campoData = coluna === 'planejo' ? $('nova-planejo-data') : null;
        var t = N.criarTarefa(campo.value, coluna, hoje, { data: campoData ? campoData.value : null });
        if (!t) {
          campo.focus();
          return;
        }
        guardarParaDesfazer('adicionar ' + citar(t.texto));
        estado.tarefas.push(t);
        campo.value = '';
        if (campoData) campoData.value = '';
        var moveu = aplicarVirada();
        persistir();
        aposMudarTarefas();
        campo.focus();
        if (moveu) avisar('Com a data de hoje, o plano foi direto para “Vou fazer hoje”.');
      });
    })(formsNovaTarefa[f]);
  }

  var colunasArrasto = document.querySelectorAll('.coluna');
  for (var c = 0; c < colunasArrasto.length; c++) {
    (function (coluna) {
      coluna.addEventListener('dragover', function (e) {
        if (!arrastandoId) return;
        e.preventDefault();
        coluna.classList.add('alvo-arrasto');
      });
      coluna.addEventListener('dragleave', function (e) {
        if (!coluna.contains(e.relatedTarget)) coluna.classList.remove('alvo-arrasto');
      });
      coluna.addEventListener('drop', function (e) {
        e.preventDefault();
        coluna.classList.remove('alvo-arrasto');
        var id = arrastandoId;
        arrastandoId = null;
        if (id) mover(id, coluna.getAttribute('data-coluna'));
      });
    })(colunasArrasto[c]);
  }

  /* ================================================================== */
  /* Hábitos                                                             */
  /* ================================================================== */

  var habitoAberto = null;
  var habitoEditando = null;

  function indicePorId(lista, id) {
    for (var i = 0; i < lista.length; i++) if (lista[i].id === id) return i;
    return -1;
  }

  function seletorHabito(id) {
    return '.habito' + seletorAtributo('data-id', id);
  }

  function renderHabitos() {
    var ul = $('lista-habitos');
    limpar(ul);
    if (!estado.habitos.length) {
      ul.appendChild(el('li', { classe: 'vazio', texto: 'Nenhum hábito ainda. Adicione abaixo algo pequeno para repetir todo dia, como “ler 10 páginas” ou “beber água ao acordar”.' }));
      $('habitos-resumo').textContent = '';
      return;
    }
    var feitos = 0;
    estado.habitos.forEach(function (h) {
      if (h.marcas[hoje]) feitos += 1;
      ul.appendChild(itemHabito(h));
    });
    $('habitos-resumo').textContent = feitos + '/' + estado.habitos.length + ' hoje';
  }

  function itemHabito(h) {
    var li = el('li', { classe: 'habito', 'data-id': h.id });
    if (habitoEditando === h.id) {
      li.appendChild(formularioRenomear(h.nome, 60, 'Nome do hábito', function (novo) {
        if (novo) h.nome = novo;
        habitoEditando = null;
        persistir();
        renderHabitos();
        renderRevisao();
        focar(seletorHabito(h.id) + ' .botao-acoes');
      }, function () {
        habitoEditando = null;
        renderHabitos();
        focar(seletorHabito(h.id) + ' .botao-acoes');
      }));
      return li;
    }
    var feito = h.marcas[hoje] === true;
    var sequencia = N.sequenciaAtual(h.marcas, hoje);
    var recorde = N.recordeDeSequencia(h.marcas);
    var marcar = el('button', {
      type: 'button',
      classe: 'botao-habito',
      'aria-pressed': String(feito),
      'aria-label': h.nome + ': feito hoje',
      title: feito ? 'Feito hoje (toque para desmarcar)' : 'Marcar como feito hoje'
    }, [icone('check')]);
    marcar.addEventListener('click', function () {
      alternarMarca(h.id, hoje);
      focar(seletorHabito(h.id) + ' .botao-habito');
    });

    var mini = el('span', { classe: 'semana-mini', 'aria-hidden': 'true' });
    var naSemana = 0;
    for (var i = 6; i >= 0; i--) {
      var d = N.adicionarDias(hoje, -i);
      if (h.marcas[d]) naSemana += 1;
      mini.appendChild(el('i', { classe: h.marcas[d] ? 'ok' : null, title: N.DIAS_CURTOS[N.diaDaSemana(d)] + ', ' + N.dataCurta(d) }));
    }

    var info = el('div', { classe: 'habito-info' }, [
      el('p', { classe: 'habito-nome', texto: h.nome }),
      el('p', { classe: 'habito-numeros', texto: 'sequência ' + plural(sequencia, 'dia', 'dias') + ' · recorde ' + recorde }),
      mini,
      el('span', { classe: 'sr', texto: 'Feito em ' + naSemana + ' dos últimos 7 dias.' })
    ]);

    var aberto = habitoAberto === h.id;
    var acoes = el('button', {
      type: 'button',
      classe: 'botao botao-icone botao-acoes',
      'aria-expanded': String(aberto),
      'aria-label': 'Ações: ' + h.nome,
      title: 'Mais opções'
    }, [icone('opcoes')]);
    acoes.addEventListener('click', function () {
      habitoAberto = aberto ? null : h.id;
      renderHabitos();
      focar(seletorHabito(h.id) + ' .botao-acoes');
    });

    li.appendChild(el('div', { classe: 'habito-linha' }, [marcar, info, acoes]));

    if (aberto) {
      var ontem = N.adicionarDias(hoje, -1);
      var painel = el('div', { classe: 'habito-acoes', role: 'group', 'aria-label': 'Ações para ' + h.nome }, [
        botao(h.marcas[ontem] ? 'Desmarcar ontem' : 'Marcar ontem', {
          icone: 'check',
          clique: function () {
            alternarMarca(h.id, ontem);
            focar(seletorHabito(h.id) + ' .habito-acoes .botao');
          }
        }),
        botao('Renomear', {
          icone: 'lapis',
          clique: function () {
            habitoEditando = h.id;
            habitoAberto = null;
            renderHabitos();
            focar(seletorHabito(h.id) + ' input');
          }
        }),
        botao('Excluir', { icone: 'lixeira', classe: 'botao-perigo', clique: function () { excluirHabito(h.id); } })
      ]);
      painel.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        habitoAberto = null;
        renderHabitos();
        focar(seletorHabito(h.id) + ' .botao-acoes');
      });
      li.appendChild(painel);
    }
    return li;
  }

  function formularioRenomear(valor, maximo, rotulo, salvar, cancelar) {
    var campo = el('input', { classe: 'campo', type: 'text', maxlength: maximo, 'aria-label': rotulo, autocomplete: 'off' });
    campo.value = valor;
    var form = el('form', { classe: 'tarefa-edicao' }, [
      campo,
      el('div', { classe: 'linha-botoes' }, [
        el('button', { type: 'submit', classe: 'botao botao-primario botao-pequeno' }, [icone('check'), el('span', { texto: 'Salvar' })]),
        botao('Cancelar', { classe: 'botao-pequeno', clique: cancelar })
      ])
    ]);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      salvar(N.limparTextoCurto(campo.value, maximo));
    });
    form.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelar();
      }
    });
    return form;
  }

  function alternarMarca(id, dia) {
    var i = indicePorId(estado.habitos, id);
    if (i < 0) return;
    var h = estado.habitos[i];
    if (h.marcas[dia]) delete h.marcas[dia];
    else h.marcas[dia] = true;
    persistir();
    renderHabitos();
    renderHistorico();
    renderRevisao();
  }

  function excluirHabito(id) {
    var i = indicePorId(estado.habitos, id);
    if (i < 0) return;
    var removido = estado.habitos.splice(i, 1)[0];
    habitoAberto = null;
    persistir();
    renderHabitos();
    renderHistorico();
    renderRevisao();
    focar($('novo-habito'));
    avisar('Hábito excluído: ' + citar(removido.nome) + '.', {
      acao: {
        rotulo: 'Desfazer',
        executar: function () {
          estado.habitos.splice(Math.min(i, estado.habitos.length), 0, removido);
          persistir();
          renderHabitos();
          renderHistorico();
          renderRevisao();
        }
      }
    });
  }

  $('form-habito').addEventListener('submit', function (e) {
    e.preventDefault();
    var campo = $('novo-habito');
    var nome = N.limparTextoCurto(campo.value, 60);
    if (!nome) {
      campo.focus();
      return;
    }
    if (estado.habitos.length >= 50) {
      avisar('Limite de 50 hábitos. Que tal focar nos mais importantes?');
      return;
    }
    estado.habitos.push({ id: N.gerarId('h'), nome: nome, criadoEm: hoje, marcas: {} });
    campo.value = '';
    persistir();
    renderHabitos();
    renderRevisao();
    campo.focus();
  });

  /* ================================================================== */
  /* Treino do dia e cronômetro                                          */
  /* ================================================================== */

  var treinoAtual = null;
  var perguntandoAvaliacao = false;
  var mensagemTreino = '';

  function renderTreino() {
    var dds = N.diaDaSemana(hoje);
    var nivel = estado.progressao.nivel;
    var t = EX.montarTreino(dds, nivel, estado.config.opcaoSabado);
    var mudou = !treinoAtual || treinoAtual.id !== t.id || treinoAtual.nivel !== t.nivel;
    treinoAtual = t;

    $('treino-nivel').textContent = N.NOMES_NIVEIS[nivel];
    var conteudo = $('treino-conteudo');
    limpar(conteudo);
    conteudo.appendChild(el('p', { classe: 'treino-dia', texto: N.DIAS_SEMANA[dds] + ' · cerca de ' + t.duracaoMin + ' min' }));
    conteudo.appendChild(el('h3', { classe: 'treino-titulo', texto: t.subtitulo ? t.titulo + ': ' + t.subtitulo.toLowerCase() : t.titulo }));
    conteudo.appendChild(el('p', { classe: 'treino-resumo', texto: t.resumo }));
    if (t.temOpcoes) conteudo.appendChild(seletorSabado(t.opcao));
    if (t.aviso) conteudo.appendChild(el('p', { classe: 'aviso-discreto treino-aviso', texto: t.aviso }));
    t.blocos.forEach(function (b) { conteudo.appendChild(blocoDoTreino(b)); });

    if (mudou && !crono.rodando) prepararCronometro();
    renderConclusaoTreino();
  }

  function seletorSabado(opcao) {
    var grupo = el('fieldset', { classe: 'treino-opcoes' }, [el('legend', { classe: 'rotulo-campo', texto: 'Hoje eu quero' })]);
    var segmentado = el('div', { classe: 'segmentado' });
    [['livre', 'Treino livre'], ['basquete', 'Basquete (com bola)']].forEach(function (o) {
      var input = el('input', { type: 'radio', name: 'opcao-sabado', value: o[0] });
      input.checked = opcao === o[0];
      input.addEventListener('change', function () {
        estado.config.opcaoSabado = o[0];
        persistir();
        renderTreino();
        focar('input[name="opcao-sabado"][value="' + o[0] + '"]');
      });
      segmentado.appendChild(el('label', { classe: 'opcao' }, [input, el('span', { texto: o[1] })]));
    });
    grupo.appendChild(segmentado);
    return grupo;
  }

  function blocoDoTreino(b) {
    var lista = el('ul', { classe: 'lista-exercicios' }, b.itens.map(function (it) {
      return el('li', null, [detalhesDoExercicio(it.exercicio, it.dose)]);
    }));
    if (b.id !== 'principal') {
      // Aquecimento e volta à calma começam recolhidos para o cartão não ficar enorme.
      var segundos = b.itens.reduce(function (s, it) { return s + it.segundos; }, 0);
      return el('details', { classe: 'bloco bloco-recolhivel' }, [
        el('summary', { classe: 'bloco-titulo' }, [
          b.nome,
          el('span', { texto: plural(b.itens.length, 'exercício', 'exercícios') + ' · cerca de ' + Math.max(1, Math.round(segundos / 60)) + ' min' })
        ]),
        lista
      ]);
    }
    var detalhe = b.voltas > 1
      ? plural(b.voltas, 'volta', 'voltas') + ' · descanso de ' + b.descanso + ' s'
      : '1 volta';
    return el('section', { classe: 'bloco', 'aria-label': b.nome }, [
      el('h4', { classe: 'bloco-titulo' }, [b.nome, el('span', { texto: detalhe })]),
      lista
    ]);
  }

  function detalhesDoExercicio(ex, dose) {
    var detalhes = el('details', { classe: 'exercicio' });
    detalhes.appendChild(el('summary', null, [
      el('span', { classe: 'exercicio-nome', texto: ex.nome }),
      dose ? el('span', { classe: 'exercicio-dose', texto: dose }) : null
    ]));
    var lista = el('dl', null, [
      el('div', null, [el('dt', { texto: 'Músculos' }), el('dd', { texto: ex.musculos })]),
      el('div', null, [el('dt', { texto: 'Como fazer' }), el('dd', null, [el('ol', null, ex.passos.map(function (p) { return el('li', { texto: p }); }))])]),
      el('div', null, [el('dt', { texto: 'Erro comum' }), el('dd', { texto: ex.erro })]),
      el('div', null, [el('dt', { texto: 'Mais fácil' }), el('dd', { texto: ex.facil })]),
      el('div', null, [el('dt', { texto: 'Mais difícil' }), el('dd', { texto: ex.dificil })])
    ]);
    detalhes.appendChild(el('div', { classe: 'exercicio-detalhe' }, [lista]));
    return detalhes;
  }

  function renderConclusaoTreino() {
    var area = $('treino-conclusao');
    limpar(area);
    var registro = estado.treinos[hoje];
    if (registro) {
      area.appendChild(el('p', { classe: 'treino-feito' }, [
        icone('check'),
        el('span', { texto: 'Treino de hoje concluído' + (registro.avaliacao ? ' (foi ' + N.NOMES_AVALIACOES[registro.avaliacao] + ')' : '') + '.' })
      ]));
      if (mensagemTreino) area.appendChild(el('p', { classe: 'dica', texto: mensagemTreino }));
      area.appendChild(botao('Desfazer conclusão', { classe: 'botao-pequeno', icone: 'desfazer', clique: desfazerTreino }));
      return;
    }
    if (perguntandoAvaliacao) {
      area.appendChild(el('p', { classe: 'pergunta-avaliacao', id: 'pergunta-avaliacao', texto: 'Como foi o treino?' }));
      var grupo = el('div', { classe: 'grupo-avaliacao', role: 'group', 'aria-labelledby': 'pergunta-avaliacao' });
      [['facil', 'Fácil'], ['ok', 'Ok'], ['dificil', 'Difícil']].forEach(function (a) {
        grupo.appendChild(botao(a[1], { clique: function () { registrarTreino(a[0]); } }));
      });
      grupo.appendChild(botao('Cancelar', {
        classe: 'botao-discreto',
        clique: function () {
          perguntandoAvaliacao = false;
          renderConclusaoTreino();
          focar($('botao-concluir-treino'));
        }
      }));
      area.appendChild(grupo);
      return;
    }
    var concluirBotao = botao('Concluído', {
      classe: 'botao-primario',
      icone: 'check',
      clique: function () {
        perguntandoAvaliacao = true;
        renderConclusaoTreino();
        focar('#treino-conclusao .grupo-avaliacao .botao');
      }
    });
    concluirBotao.id = 'botao-concluir-treino';
    area.appendChild(concluirBotao);
  }

  function registrarTreino(avaliacao) {
    var antes = { nivel: estado.progressao.nivel, faceisSeguidos: estado.progressao.faceisSeguidos };
    var r = N.aplicarAvaliacao(estado.progressao, avaliacao);
    estado.treinos[hoje] = {
      tipo: treinoAtual.id,
      titulo: treinoAtual.subtitulo || treinoAtual.titulo,
      nivel: antes.nivel,
      avaliacao: avaliacao,
      progressaoAntes: antes
    };
    estado.progressao = { nivel: r.nivel, faceisSeguidos: r.faceisSeguidos };
    perguntandoAvaliacao = false;
    if (r.mudanca === 'subiu') mensagemTreino = 'Dois “fácil” seguidos: o nível subiu para ' + N.NOMES_NIVEIS[r.nivel] + '.';
    else if (r.mudanca === 'desceu') mensagemTreino = 'O nível voltou para ' + N.NOMES_NIVEIS[r.nivel] + '. Respeitar o ritmo também é progresso.';
    else if (avaliacao === 'facil' && r.faceisSeguidos === 1) mensagemTreino = 'Mais um “fácil” seguido e o nível sobe.';
    else mensagemTreino = 'Registrado. Bom trabalho!';
    persistir();
    renderTreino();
    renderHistorico();
    renderRevisao();
    renderConfig();
    focar('#treino-conclusao .botao');
    avisar(mensagemTreino);
  }

  function desfazerTreino() {
    var registro = estado.treinos[hoje];
    if (!registro) return;
    if (registro.progressaoAntes) {
      estado.progressao = { nivel: registro.progressaoAntes.nivel, faceisSeguidos: registro.progressaoAntes.faceisSeguidos };
    }
    delete estado.treinos[hoje];
    mensagemTreino = '';
    persistir();
    renderTreino();
    renderHistorico();
    renderRevisao();
    renderConfig();
    focar($('botao-concluir-treino'));
  }

  var crono = { etapas: [], indice: 0, restanteMs: 0, rodando: false, ultimo: 0, temporizador: null, fim: false, ultimoAviso: null };
  var contextoAudio = null;
  var travaDeTela = null;
  var NOMES_FASE = { aquecimento: 'Aquecimento', trabalho: 'Trabalho', descanso: 'Descanso', calma: 'Volta à calma' };

  function prepararCronometro() {
    pararCronometro();
    crono.etapas = treinoAtual ? treinoAtual.etapas : [];
    crono.indice = 0;
    crono.fim = false;
    crono.restanteMs = crono.etapas.length ? crono.etapas[0].segundos * 1000 : 0;
    renderCrono(true);
  }

  function pararCronometro() {
    crono.rodando = false;
    if (crono.temporizador) clearInterval(crono.temporizador);
    crono.temporizador = null;
    liberarTela();
  }

  function iniciarOuPausar() {
    if (crono.rodando) {
      pararCronometro();
      renderCrono(true);
      anunciar('Cronômetro pausado.');
      return;
    }
    if (crono.fim || !crono.etapas.length) prepararCronometro();
    if (!crono.etapas.length) return;
    crono.rodando = true;
    crono.ultimo = relogioMonotonico();
    crono.temporizador = setInterval(tique, 250);
    prepararAudio();
    manterTelaLigada();
    bipe(660, 0.12);
    anunciarEtapa();
    renderCrono(true);
  }

  function tique() {
    var t = relogioMonotonico();
    crono.restanteMs -= t - crono.ultimo;
    crono.ultimo = t;
    var trocou = false;
    while (crono.restanteMs <= 0) {
      crono.indice += 1;
      if (crono.indice >= crono.etapas.length) {
        terminarCronometro();
        return;
      }
      crono.restanteMs += crono.etapas[crono.indice].segundos * 1000;
      trocou = true;
    }
    if (trocou) {
      var etapa = crono.etapas[crono.indice];
      bipe(etapa.fase === 'descanso' ? 440 : 880, 0.16);
      anunciarEtapa();
      renderCrono(true);
      return;
    }
    var segundos = Math.ceil(crono.restanteMs / 1000);
    if (segundos <= 3 && segundos !== crono.ultimoAviso) {
      crono.ultimoAviso = segundos;
      bipe(520, 0.05);
    }
    renderCrono(false);
  }

  function terminarCronometro() {
    pararCronometro();
    crono.fim = true;
    crono.indice = crono.etapas.length - 1;
    crono.restanteMs = 0;
    bipe(988, 0.2);
    setTimeout(function () { bipe(1318, 0.3); }, 220);
    anunciar('Fim do treino! Marque Concluído e diga como foi.');
    renderCrono(true);
  }

  function pularEtapa() {
    if (!crono.etapas.length || crono.fim) return;
    if (crono.indice >= crono.etapas.length - 1) {
      terminarCronometro();
      return;
    }
    crono.indice += 1;
    crono.restanteMs = crono.etapas[crono.indice].segundos * 1000;
    crono.ultimo = relogioMonotonico();
    anunciarEtapa();
    renderCrono(true);
  }

  function formatarRelogio(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
  }

  function renderCrono(tudo) {
    var etapa = crono.etapas[crono.indice];
    $('crono-tempo').textContent = formatarRelogio(crono.restanteMs);
    var total = etapa ? etapa.segundos * 1000 : 1;
    var progresso = crono.fim ? 100 : (etapa ? Math.min(100, Math.max(0, 100 - (crono.restanteMs / total) * 100)) : 0);
    $('crono-progresso').style.width = progresso.toFixed(1) + '%';
    if (!tudo) return;

    var fase = $('crono-fase');
    var nome = $('crono-nome');
    var proximo = $('crono-proximo');
    var volta = $('crono-volta');
    var botaoIniciar = $('crono-iniciar');
    var iniciado = crono.rodando || crono.indice > 0 || (etapa && crono.restanteMs < etapa.segundos * 1000);

    if (!etapa) {
      fase.textContent = 'Sem etapas';
      fase.setAttribute('data-fase', 'pronto');
      nome.textContent = '';
      proximo.textContent = '';
      volta.textContent = '';
    } else if (crono.fim) {
      fase.textContent = 'Fim';
      fase.setAttribute('data-fase', 'fim');
      nome.textContent = 'Treino completo!';
      proximo.textContent = 'Marque “Concluído” abaixo e diga como foi.';
      volta.textContent = '';
    } else {
      fase.textContent = iniciado ? NOMES_FASE[etapa.fase] : 'Pronto para começar';
      fase.setAttribute('data-fase', iniciado ? etapa.fase : 'pronto');
      nome.textContent = etapa.nome + (etapa.dica ? ' · ' + etapa.dica : '') + (etapa.trocaDeLado ? ' (troque de lado na metade)' : '');
      proximo.textContent = etapa.proximo ? 'Depois: ' + etapa.proximo : 'Última etapa';
      volta.textContent = 'Etapa ' + (crono.indice + 1) + '/' + crono.etapas.length + (etapa.volta ? ' · volta ' + etapa.volta + '/' + etapa.voltas : '');
    }
    trocarIcone(botaoIniciar, crono.rodando ? 'pause' : 'play');
    botaoIniciar.querySelector('span').textContent = crono.rodando ? 'Pausar' : (crono.fim ? 'Recomeçar' : (iniciado ? 'Continuar' : 'Iniciar'));
    $('crono-som').setAttribute('aria-pressed', String(!!estado.config.som));
  }

  function anunciar(texto) {
    var regiao = $('crono-anuncio');
    regiao.textContent = '';
    setTimeout(function () { regiao.textContent = texto; }, 60);
  }

  function anunciarEtapa() {
    var etapa = crono.etapas[crono.indice];
    if (!etapa) return;
    crono.ultimoAviso = null;
    anunciar(NOMES_FASE[etapa.fase] + ': ' + etapa.nome + ', ' + EX.formatarSegundos(etapa.segundos) + '.');
  }

  function prepararAudio() {
    if (!estado.config.som) return;
    try {
      var Contexto = window.AudioContext || window.webkitAudioContext;
      if (!Contexto) return;
      if (!contextoAudio) contextoAudio = new Contexto();
      if (contextoAudio.state === 'suspended') contextoAudio.resume();
    } catch (e) {
      contextoAudio = null;
    }
  }

  function bipe(frequencia, duracao) {
    if (!estado.config.som || !contextoAudio) return;
    try {
      var t0 = contextoAudio.currentTime;
      var oscilador = contextoAudio.createOscillator();
      var ganho = contextoAudio.createGain();
      oscilador.type = 'square';
      oscilador.frequency.setValueAtTime(frequencia, t0);
      ganho.gain.setValueAtTime(0.0001, t0);
      ganho.gain.exponentialRampToValueAtTime(0.07, t0 + 0.01);
      ganho.gain.exponentialRampToValueAtTime(0.0001, t0 + duracao);
      oscilador.connect(ganho);
      ganho.connect(contextoAudio.destination);
      oscilador.start(t0);
      oscilador.stop(t0 + duracao + 0.02);
    } catch (e) { /* sem som, sem problema */ }
  }

  function manterTelaLigada() {
    try {
      if (navigator.wakeLock && typeof navigator.wakeLock.request === 'function') {
        navigator.wakeLock.request('screen').then(function (t) { travaDeTela = t; }).catch(function () {});
      }
    } catch (e) { /* recurso opcional */ }
  }

  function liberarTela() {
    try {
      if (travaDeTela) travaDeTela.release().catch(function () {});
    } catch (e) { /* recurso opcional */ }
    travaDeTela = null;
  }

  $('crono-iniciar').addEventListener('click', iniciarOuPausar);
  $('crono-pular').addEventListener('click', pularEtapa);
  $('crono-reiniciar').addEventListener('click', function () {
    prepararCronometro();
    anunciar('Cronômetro reiniciado.');
  });
  $('crono-som').addEventListener('click', function () {
    estado.config.som = !estado.config.som;
    if (estado.config.som) prepararAudio();
    persistir();
    renderCrono(true);
    renderConfig();
  });

  /* ================================================================== */
  /* Ideia do dia e reflexão da noite                                    */
  /* ================================================================== */

  function ideiaAtual() {
    return N.ideiaDoDia(ID.IDEIAS, hoje, estado.ideias.trocas);
  }

  function renderIdeia() {
    var r = ideiaAtual();
    var ideia = r.ideia;
    $('ideia-categoria').textContent = ID.CATEGORIAS[ideia.categoria];
    $('ideia-titulo').textContent = ideia.titulo;
    $('ideia-detalhe').textContent = ideia.detalhe;
    $('ideia-meta').textContent = 'cerca de ' + ideia.minutos + ' min · ideia ' + (r.posicao + 1) + ' de ' + r.total;
    var feitas = estado.ideias.feitas[hoje] || [];
    $('ideia-fiz').setAttribute('aria-pressed', String(feitas.indexOf(ideia.id) >= 0));
    renderReflexao();
  }

  $('ideia-fiz').addEventListener('click', function () {
    var ideia = ideiaAtual().ideia;
    var feitas = (estado.ideias.feitas[hoje] || []).slice();
    var pos = feitas.indexOf(ideia.id);
    if (pos >= 0) feitas.splice(pos, 1);
    else feitas.push(ideia.id);
    if (feitas.length) estado.ideias.feitas[hoje] = feitas;
    else delete estado.ideias.feitas[hoje];
    persistir();
    renderIdeia();
    renderHistorico();
    renderRevisao();
    if (pos < 0) avisar('Boa! A ideia entrou no seu histórico.');
  });

  $('ideia-trocar').addEventListener('click', function () {
    estado.ideias.trocas[hoje] = (estado.ideias.trocas[hoje] || 0) + 1;
    persistir();
    renderIdeia();
    avisar('Nova ideia: ' + ideiaAtual().ideia.titulo + '.', { duracao: 4000 });
  });

  function renderReflexao() {
    var caixa = $('reflexao');
    var mostrar = agora().getHours() >= 19;
    caixa.hidden = !mostrar;
    if (!mostrar) return;
    var lista = $('lista-reflexao');
    limpar(lista);
    N.perguntasDoDia(ID.PERGUNTAS_REFLEXAO, hoje, 3).forEach(function (pergunta) {
      lista.appendChild(el('li', { classe: 'pergunta' }, [
        el('span', { texto: pergunta }),
        botao('Responder no diário', {
          icone: 'livro',
          ariaLabel: 'Responder no diário: ' + pergunta,
          clique: function () { responderNoDiario(pergunta); }
        })
      ]));
    });
  }

  function responderNoDiario(pergunta) {
    var campo = $('diario-nota');
    var atual = campo.value.replace(/\s+$/, '');
    campo.value = ((atual ? atual + '\n\n' : '') + pergunta + '\n').slice(0, 5000);
    salvarDiario();
    campo.focus();
    try { campo.setSelectionRange(campo.value.length, campo.value.length); } catch (e) { /* ok */ }
    campo.scrollIntoView({ block: 'center', behavior: prefereMenosMovimento ? 'auto' : 'smooth' });
  }

  /* ================================================================== */
  /* Notícias                                                            */
  /* ================================================================== */

  var CATEGORIAS_NOTICIAS = [
    ['ciencia', 'Ciência e Espaço'],
    ['tecnologia', 'Tecnologia e IA'],
    ['brasil-mundo', 'Brasil e Mundo'],
    ['curiosidades', 'Curiosidades'],
    ['esportes', 'Esportes']
  ];
  var NOME_CATEGORIA = {};
  CATEGORIAS_NOTICIAS.forEach(function (c) { NOME_CATEGORIA[c[0]] = c[1]; });
  var filtroNoticias = 'todas';

  function dadosDoDia() {
    var d = window.DADOS_DO_DIA;
    return d && typeof d === 'object' && !Array.isArray(d) ? d : null;
  }

  function textoSeguro(v, maximo) {
    return typeof v === 'string' ? N.limparTextoCurto(v, maximo) : '';
  }

  function noticiaValida(n) {
    if (!n || typeof n !== 'object') return null;
    var link = N.urlSegura(n.link);
    var titulo = textoSeguro(n.titulo, 300);
    if (!link || !titulo) return null;
    return {
      titulo: titulo,
      link: link,
      fonte: textoSeguro(n.fonte, 80) || 'Fonte não informada',
      categoria: NOME_CATEGORIA[n.categoria] ? n.categoria : 'brasil-mundo',
      idioma: n.idioma === 'en' ? 'en' : 'pt',
      data: typeof n.data === 'number' && isFinite(n.data) ? n.data : null,
      resumo: textoSeguro(n.resumo, 400)
    };
  }

  function noticiasDoDia() {
    var d = dadosDoDia();
    return d && Array.isArray(d.noticias) ? d.noticias.map(noticiaValida).filter(Boolean) : [];
  }

  function estaSalva(link) {
    return estado.noticias.salvas.some(function (s) { return s.link === link; });
  }

  function renderNoticias(focoDepois) {
    var d = dadosDoDia();
    var noticias = noticiasDoDia();
    var atualizacao = $('noticias-atualizacao');
    var aviso = $('noticias-aviso');
    var gerado = d && typeof d.geradoEm === 'number' && isFinite(d.geradoEm) ? new Date(d.geradoEm) : null;
    if (gerado) {
      atualizacao.textContent = 'atualizado em ' + N.dataCurta(N.chaveDoDia(gerado)) + ' às ' + N.horaCurta(gerado);
      var horas = (agora().getTime() - gerado.getTime()) / 3600000;
      aviso.hidden = horas <= 36;
      aviso.textContent = horas > 36
        ? 'Estas notícias têm mais de 36 horas. A atualização automática pode ter falhado; o README explica como atualizar à mão.'
        : '';
    } else {
      atualizacao.textContent = 'sem dados do dia';
      aviso.hidden = true;
    }

    renderFiltros(noticias);
    var ul = $('lista-noticias');
    limpar(ul);

    if (!noticias.length && filtroNoticias !== 'salvas') {
      ul.appendChild(el('li', { classe: 'vazio' }, [
        'Ainda não há notícias. Elas chegam pelo arquivo ',
        el('code', { texto: 'data/dia.js' }),
        ', atualizado todo dia pelo GitHub Actions. Para gerar agora no seu PC, rode ',
        el('code', { texto: 'node scripts/atualizar-dados.mjs' }),
        '.'
      ]));
    } else {
      var mostrar;
      if (filtroNoticias === 'salvas') mostrar = estado.noticias.salvas.map(noticiaValida).filter(Boolean);
      else if (filtroNoticias === 'en') mostrar = noticias.filter(function (n) { return n.idioma === 'en'; });
      else if (filtroNoticias === 'todas') mostrar = noticias;
      else mostrar = noticias.filter(function (n) { return n.categoria === filtroNoticias; });
      if (!mostrar.length) {
        ul.appendChild(el('li', {
          classe: 'vazio',
          texto: filtroNoticias === 'salvas' ? 'Nada salvo ainda. Use “Salvar” numa notícia para ler depois.' : 'Nenhuma notícia nesta categoria hoje.'
        }));
      }
      mostrar.forEach(function (n) { ul.appendChild(itemNoticia(n)); });
    }

    if (focoDepois) {
      var alvo = document.querySelector('.noticia' + seletorAtributo('data-link', focoDepois.link) + ' ' + focoDepois.seletor);
      focar(alvo || document.querySelector('.filtro[aria-pressed="true"]'));
    }
  }

  function renderFiltros(noticias) {
    var caixa = $('filtros-noticias');
    limpar(caixa);
    var opcoes = [['todas', 'Todas', noticias.length]];
    CATEGORIAS_NOTICIAS.forEach(function (c) {
      var q = noticias.filter(function (n) { return n.categoria === c[0]; }).length;
      if (q) opcoes.push([c[0], c[1], q]);
    });
    var emIngles = noticias.filter(function (n) { return n.idioma === 'en'; }).length;
    if (emIngles) opcoes.push(['en', 'Em inglês', emIngles]);
    opcoes.push(['salvas', 'Salvas', estado.noticias.salvas.length]);
    if (!opcoes.some(function (o) { return o[0] === filtroNoticias; })) filtroNoticias = 'todas';
    opcoes.forEach(function (o) {
      var b = el('button', { type: 'button', classe: 'filtro', 'aria-pressed': String(filtroNoticias === o[0]), 'data-filtro': o[0] }, [
        o[1] + ' ',
        el('span', { classe: 'num', texto: '(' + o[2] + ')' })
      ]);
      b.addEventListener('click', function () {
        filtroNoticias = o[0];
        renderNoticias();
        focar('.filtro' + seletorAtributo('data-filtro', o[0]));
      });
      caixa.appendChild(b);
    });
  }

  function itemNoticia(n) {
    var lida = !!estado.noticias.lidas[n.link];
    var salva = estaSalva(n.link);
    var ingles = n.idioma === 'en';
    var li = el('li', { classe: 'noticia' + (lida ? ' lida' : ''), 'data-link': n.link });
    var momento = n.data ? Math.min(n.data, agora().getTime()) : null;
    li.appendChild(el('p', { classe: 'noticia-meta' }, [
      el('span', { classe: 'etiqueta', texto: NOME_CATEGORIA[n.categoria] }),
      ingles ? el('span', { classe: 'etiqueta etiqueta-en', texto: 'EN', title: 'Notícia em inglês' }) : null,
      el('span', { texto: n.fonte }),
      momento ? el('span', { 'aria-hidden': 'true', texto: '·' }) : null,
      momento ? el('time', { datetime: N.dataHoraLocal(new Date(momento)), texto: N.descreverMomento(momento, agora()) }) : null,
      lida ? el('span', { texto: '· lida' }) : null
    ]));
    var link = el('a', { href: n.link, target: '_blank', rel: 'noopener noreferrer', lang: ingles ? 'en' : null }, [
      n.titulo,
      el('span', { classe: 'sr', lang: 'pt-BR', texto: ' (abre em nova aba)' })
    ]);
    link.appendChild(icone('link'));
    link.addEventListener('click', function () {
      if (estado.noticias.lidas[n.link]) return;
      estado.noticias.lidas[n.link] = hoje;
      persistir();
      setTimeout(function () { renderNoticias({ link: n.link, seletor: 'a' }); }, 0);
    });
    li.appendChild(el('h3', { classe: 'noticia-titulo' }, [link]));
    if (n.resumo) li.appendChild(el('p', { classe: 'noticia-resumo', lang: ingles ? 'en' : null, texto: n.resumo }));
    li.appendChild(el('div', { classe: 'noticia-acoes' }, [
      botao('Li', {
        icone: 'check',
        acao: 'lida',
        pressionado: lida,
        ariaLabel: 'Li: ' + n.titulo,
        clique: function () {
          if (estado.noticias.lidas[n.link]) delete estado.noticias.lidas[n.link];
          else estado.noticias.lidas[n.link] = hoje;
          persistir();
          renderNoticias({ link: n.link, seletor: '[data-acao="lida"]' });
        }
      }),
      botao('Salvar', {
        icone: 'salvar',
        acao: 'salvar',
        pressionado: salva,
        ariaLabel: 'Salvar para depois: ' + n.titulo,
        clique: function () {
          alternarSalva(n);
          renderNoticias({ link: n.link, seletor: '[data-acao="salvar"]' });
        }
      })
    ]));
    return li;
  }

  function alternarSalva(n) {
    var salvas = estado.noticias.salvas;
    for (var i = 0; i < salvas.length; i++) {
      if (salvas[i].link === n.link) {
        salvas.splice(i, 1);
        persistir();
        avisar('Removida das salvas.', { duracao: 3000 });
        return;
      }
    }
    salvas.unshift({
      titulo: n.titulo, link: n.link, fonte: n.fonte, categoria: n.categoria,
      idioma: n.idioma, data: n.data, resumo: n.resumo, salvaEm: hoje
    });
    if (salvas.length > 200) salvas.length = 200;
    persistir();
    avisar('Salva para depois. Ela fica no filtro “Salvas”.', { duracao: 3500 });
  }

  /* ================================================================== */
  /* Hoje na história                                                    */
  /* ================================================================== */

  function renderHistoria() {
    var d = dadosDoDia();
    var h = d && d.historia && typeof d.historia === 'object' ? d.historia : null;
    var idioma = h && h.idioma === 'en' ? 'en' : 'pt';
    var itens = h && Array.isArray(h.itens) ? h.itens.map(function (f) {
      if (!f || typeof f !== 'object') return null;
      var texto = textoSeguro(f.texto, 400);
      if (!texto) return null;
      return {
        ano: typeof f.ano === 'number' && isFinite(f.ano) ? Math.round(f.ano) : null,
        texto: texto,
        link: N.urlSegura(f.link),
        titulo: textoSeguro(f.titulo, 120)
      };
    }).filter(Boolean).slice(0, 3) : [];

    var dia = h && N.chaveValida(h.dia) ? h.dia : null;
    var rotulo = '';
    if (dia) rotulo = dia === hoje ? N.diaEMes(dia) : 'fatos de ' + N.diaEMes(dia) + ' (ainda não atualizados hoje)';
    if (dia && idioma === 'en') rotulo += ' · em inglês';
    $('historia-data').textContent = rotulo;

    var lista = $('lista-historia');
    limpar(lista);
    if (!itens.length) {
      lista.appendChild(el('li', { classe: 'vazio', texto: 'Sem fatos disponíveis agora. Eles chegam junto com a atualização diária das notícias.' }));
      return;
    }
    itens.forEach(function (f) {
      var ano = f.ano === null ? '?' : (f.ano < 0 ? Math.abs(f.ano) + ' a.C.' : String(f.ano));
      lista.appendChild(el('li', { classe: 'fato' }, [
        el('span', { classe: 'fato-ano', texto: ano }),
        el('div', null, [
          el('p', { classe: 'fato-texto', lang: idioma === 'en' ? 'en' : null, texto: f.texto }),
          f.link ? el('a', { classe: 'fato-link', href: f.link, target: '_blank', rel: 'noopener noreferrer' }, [
            'Ler na Wikipédia',
            el('span', { classe: 'sr', texto: ': ' + (f.titulo || ano) + ' (abre em nova aba)' })
          ]) : null
        ])
      ]));
    });
  }

  /* ================================================================== */
  /* Diário rápido                                                       */
  /* ================================================================== */

  var temporizadorDiario = null;

  function renderDiario() {
    var d = estado.diario[hoje] || { aprendi: '', nota: '' };
    var aprendi = $('diario-aprendi');
    var nota = $('diario-nota');
    if (document.activeElement !== aprendi) aprendi.value = d.aprendi;
    if (document.activeElement !== nota) nota.value = d.nota;
  }

  function salvarDiario() {
    var aprendi = $('diario-aprendi').value.slice(0, 5000);
    var nota = $('diario-nota').value.slice(0, 5000);
    if (aprendi.trim() || nota.trim()) estado.diario[hoje] = { aprendi: aprendi, nota: nota };
    else delete estado.diario[hoje];
    persistir();
    $('diario-status').textContent = 'Salvo às ' + N.horaCurta(agora()) + '. Um registro por dia.';
    clearTimeout(temporizadorDiario);
    temporizadorDiario = setTimeout(function () {
      renderHistorico();
      renderRevisao();
    }, 800);
  }

  $('diario-aprendi').addEventListener('input', salvarDiario);
  $('diario-nota').addEventListener('input', salvarDiario);

  /* ================================================================== */
  /* Histórico (mapa de calor)                                           */
  /* ================================================================== */

  var diaSelecionado = null;

  function rotuloDoDia(dia, a) {
    var partes = [];
    if (a.tarefas.length) partes.push(plural(a.tarefas.length, 'tarefa', 'tarefas'));
    if (a.treino) partes.push('treino');
    if (a.ideias.length) partes.push(a.ideias.length === 1 ? 'ideia do dia' : a.ideias.length + ' ideias');
    if (a.habitos.length) partes.push(plural(a.habitos.length, 'hábito', 'hábitos'));
    if (a.diario) partes.push('diário');
    return N.dataPorExtenso(dia, true) + (dia === hoje ? ' (hoje)' : '') + ': ' + (partes.length ? partes.join(', ') : 'nada registrado');
  }

  function renderHistorico() {
    var corpo = $('calendario-corpo');
    limpar(corpo);
    var semanas = N.semanasDoHistorico(hoje, 4);
    if (!diaSelecionado || diaSelecionado > hoje || diaSelecionado < semanas[0][0]) diaSelecionado = hoje;
    semanas.forEach(function (semana) {
      var tr = el('tr');
      semana.forEach(function (dia) {
        var td = el('td');
        if (!dia) {
          td.appendChild(el('span', { classe: 'dia-vazio' }));
          tr.appendChild(td);
          return;
        }
        var a = N.atividadesDoDia(estado, dia);
        var p = N.partesDaChave(dia);
        // O nome acessível começa pelo texto visível ("ago 1", "23") e o resto vai só para leitor de tela.
        var quadro = el('span', { classe: 'dia-quadro' }, [
          p.dia === 1 ? el('span', { classe: 'dia-mes', texto: N.MESES_CURTOS[p.mes - 1] + ' ' }) : null,
          String(p.dia)
        ]);
        td.appendChild(el('button', {
          type: 'button',
          classe: 'dia',
          'data-dia': dia,
          'data-nivel': String(N.nivelDeCalor(a.pontos)),
          'aria-pressed': String(dia === diaSelecionado),
          'aria-current': dia === hoje ? 'date' : null,
          tabindex: dia === diaSelecionado ? '0' : '-1'
        }, [quadro, el('span', { classe: 'sr', texto: ', ' + rotuloDoDia(dia, a) })]));
        tr.appendChild(td);
      });
      corpo.appendChild(tr);
    });
    renderDetalheDoDia();
  }

  function selecionarDia(dia, focarBotao) {
    diaSelecionado = dia;
    var botoes = $('calendario-corpo').querySelectorAll('.dia');
    for (var i = 0; i < botoes.length; i++) {
      var sel = botoes[i].getAttribute('data-dia') === dia;
      botoes[i].setAttribute('aria-pressed', String(sel));
      botoes[i].setAttribute('tabindex', sel ? '0' : '-1');
      if (sel && focarBotao) botoes[i].focus();
    }
    renderDetalheDoDia();
  }

  $('calendario-corpo').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.dia') : null;
    if (b) selecionarDia(b.getAttribute('data-dia'), false);
  });

  $('calendario-corpo').addEventListener('keydown', function (e) {
    var b = e.target.closest ? e.target.closest('.dia') : null;
    if (!b) return;
    var dia = b.getAttribute('data-dia');
    var alvo = null;
    switch (e.key) {
      case 'ArrowLeft': alvo = N.adicionarDias(dia, -1); break;
      case 'ArrowRight': alvo = N.adicionarDias(dia, 1); break;
      case 'ArrowUp': alvo = N.adicionarDias(dia, -7); break;
      case 'ArrowDown': alvo = N.adicionarDias(dia, 7); break;
      case 'Home': alvo = N.adicionarDias(dia, -N.diaDaSemana(dia)); break;
      case 'End': alvo = N.adicionarDias(dia, 6 - N.diaDaSemana(dia)); break;
      case 'PageUp': alvo = N.adicionarDias(dia, -28); break;
      case 'PageDown': alvo = N.adicionarDias(dia, 28); break;
      default: return;
    }
    e.preventDefault();
    if (alvo > hoje) alvo = hoje;
    if (!$('calendario-corpo').querySelector('.dia' + seletorAtributo('data-dia', alvo))) return;
    selecionarDia(alvo, true);
  });

  function renderDetalheDoDia() {
    var painel = $('detalhe-dia');
    limpar(painel);
    var dia = diaSelecionado;
    var a = N.atividadesDoDia(estado, dia);
    painel.appendChild(el('h3', { texto: N.dataPorExtenso(dia) + (dia === hoje ? ' (hoje)' : '') }));
    var algo = false;
    function secao(titulo, itens) {
      if (!itens.length) return;
      algo = true;
      painel.appendChild(el('h4', { texto: titulo }));
      painel.appendChild(el('ul', null, itens.map(function (t) { return el('li', { texto: t }); })));
    }
    secao('Tarefas concluídas (' + a.tarefas.length + ')', a.tarefas.map(function (t) { return t.texto; }));
    if (a.treino) {
      secao('Treino', [(a.treino.titulo || 'Treino') + ' · ' + N.NOMES_NIVEIS[a.treino.nivel] +
        (a.treino.avaliacao ? ' · foi ' + N.NOMES_AVALIACOES[a.treino.avaliacao] : '')]);
    }
    secao(a.ideias.length === 1 ? 'Ideia feita' : 'Ideias feitas', a.ideias.map(function (id) {
      var ideia = ID.porId(id);
      return ideia ? ideia.titulo : 'Ideia que não está mais na biblioteca';
    }));
    secao('Hábitos', a.habitos);
    if (a.diario) {
      algo = true;
      painel.appendChild(el('h4', { texto: 'Diário' }));
      if (a.diario.aprendi.trim()) painel.appendChild(el('p', { classe: 'texto-diario', texto: 'Aprendi: ' + a.diario.aprendi.trim() }));
      if (a.diario.nota.trim()) painel.appendChild(el('p', { classe: 'texto-diario', texto: a.diario.nota.trim() }));
    }
    if (!algo) {
      painel.appendChild(el('p', {
        classe: 'vazio',
        texto: dia === hoje
          ? 'Nada registrado ainda hoje. Conclua uma tarefa, o treino ou a ideia do dia e este quadradinho ganha cor.'
          : 'Nada registrado neste dia.'
      }));
    }
    renderResumoDoPeriodo();
  }

  /** Números dos últimos 4 meses, embaixo do detalhe do dia. */
  function renderResumoDoPeriodo() {
    var caixa = $('historico-resumo');
    if (!caixa) return;
    limpar(caixa);
    var inicio = N.semanasDoHistorico(hoje, 4)[0][0];
    var dias = 0;
    var tarefas = 0;
    var treinos = 0;
    var ideias = 0;
    for (var d = inicio; d <= hoje; d = N.adicionarDias(d, 1)) {
      var a = N.atividadesDoDia(estado, d);
      if (a.pontos > 0) dias += 1;
      tarefas += a.tarefas.length;
      treinos += a.treino ? 1 : 0;
      ideias += a.ideias.length;
    }
    caixa.appendChild(el('h3', { classe: 'rotulo-campo', texto: 'Nos últimos 4 meses' }));
    caixa.appendChild(el('div', { classe: 'revisao-numeros' }, [
      numero(dias, dias === 1 ? 'dia com conclusões' : 'dias com conclusões'),
      numero(tarefas, tarefas === 1 ? 'tarefa concluída' : 'tarefas concluídas'),
      numero(treinos, treinos === 1 ? 'treino' : 'treinos'),
      numero(ideias, ideias === 1 ? 'ideia feita' : 'ideias feitas')
    ]));
  }

  /* ================================================================== */
  /* Metas de longo prazo                                                */
  /* ================================================================== */

  var metaAberta = null;
  var metaEditando = null;

  function seletorMeta(id) {
    return '.meta' + seletorAtributo('data-id', id);
  }

  function renderMetas() {
    var ul = $('lista-metas');
    limpar(ul);
    if (!estado.metas.length) {
      ul.appendChild(el('li', { classe: 'vazio', texto: 'Nenhuma meta ainda. Escreva abaixo algo que leva semanas ou meses e atualize a barra conforme avança.' }));
      return;
    }
    estado.metas.forEach(function (m) { ul.appendChild(itemMeta(m)); });
  }

  function itemMeta(m) {
    var li = el('li', { classe: 'meta' + (m.progresso >= 100 ? ' completa' : ''), 'data-id': m.id });
    if (metaEditando === m.id) {
      li.appendChild(formularioRenomear(m.titulo, 120, 'Nome da meta', function (novo) {
        if (novo) m.titulo = novo;
        metaEditando = null;
        persistir();
        renderMetas();
        focar(seletorMeta(m.id) + ' .botao-acoes');
      }, function () {
        metaEditando = null;
        renderMetas();
        focar(seletorMeta(m.id) + ' .botao-acoes');
      }));
      return li;
    }
    var valor = el('span', { classe: 'meta-valor', texto: m.progresso + '%' });
    var barra = el('div', { classe: 'barra-pixel', 'aria-hidden': 'true' });
    for (var i = 0; i < 10; i++) barra.appendChild(el('i'));
    function pintarBarra() {
      var blocos = barra.children;
      for (var j = 0; j < blocos.length; j++) blocos[j].className = m.progresso >= (j + 1) * 10 ? 'cheio' : '';
    }
    pintarBarra();
    var faixa = el('input', {
      type: 'range',
      classe: 'faixa',
      min: 0,
      max: 100,
      step: 5,
      'aria-label': 'Progresso: ' + m.titulo,
      'aria-valuetext': m.progresso + '%'
    });
    faixa.value = String(m.progresso);
    faixa.addEventListener('input', function () {
      var v = Math.max(0, Math.min(100, Math.round(Number(faixa.value) || 0)));
      m.progresso = v;
      valor.textContent = v + '%';
      faixa.setAttribute('aria-valuetext', v + '%');
      li.classList.toggle('completa', v >= 100);
      pintarBarra();
      persistir();
    });
    faixa.addEventListener('change', function () {
      if (m.progresso >= 100) avisar('Meta concluída: ' + citar(m.titulo) + '. Parabéns!');
    });

    var aberta = metaAberta === m.id;
    var acoes = el('button', {
      type: 'button',
      classe: 'botao botao-icone botao-acoes',
      'aria-expanded': String(aberta),
      'aria-label': 'Ações: ' + m.titulo,
      title: 'Mais opções'
    }, [icone('opcoes')]);
    acoes.addEventListener('click', function () {
      metaAberta = aberta ? null : m.id;
      renderMetas();
      focar(seletorMeta(m.id) + ' .botao-acoes');
    });

    li.appendChild(el('div', { classe: 'meta-topo' }, [el('p', { classe: 'meta-titulo', texto: m.titulo }), valor, acoes]));
    li.appendChild(barra);
    li.appendChild(faixa);
    if (aberta) {
      li.appendChild(el('div', { classe: 'meta-acoes', role: 'group', 'aria-label': 'Ações para ' + m.titulo }, [
        botao('Renomear', {
          icone: 'lapis',
          clique: function () {
            metaEditando = m.id;
            metaAberta = null;
            renderMetas();
            focar(seletorMeta(m.id) + ' input');
          }
        }),
        botao('Excluir', { icone: 'lixeira', classe: 'botao-perigo', clique: function () { excluirMeta(m.id); } })
      ]));
    }
    return li;
  }

  function excluirMeta(id) {
    var i = indicePorId(estado.metas, id);
    if (i < 0) return;
    var removida = estado.metas.splice(i, 1)[0];
    metaAberta = null;
    persistir();
    renderMetas();
    focar($('nova-meta'));
    avisar('Meta excluída: ' + citar(removida.titulo) + '.', {
      acao: {
        rotulo: 'Desfazer',
        executar: function () {
          estado.metas.splice(Math.min(i, estado.metas.length), 0, removida);
          persistir();
          renderMetas();
        }
      }
    });
  }

  $('form-meta').addEventListener('submit', function (e) {
    e.preventDefault();
    var campo = $('nova-meta');
    var titulo = N.limparTextoCurto(campo.value, 120);
    if (!titulo) {
      campo.focus();
      return;
    }
    if (estado.metas.length >= 50) {
      avisar('Limite de 50 metas.');
      return;
    }
    estado.metas.push({ id: N.gerarId('m'), titulo: titulo, progresso: 0, criadaEm: hoje });
    campo.value = '';
    persistir();
    renderMetas();
    campo.focus();
  });

  /* ================================================================== */
  /* Revisão da semana (domingo)                                         */
  /* ================================================================== */

  function numero(valor, rotulo) {
    return el('div', { classe: 'numero' }, [el('strong', { texto: String(valor) }), el('span', { texto: rotulo })]);
  }

  function renderRevisao() {
    var domingo = N.diaDaSemana(hoje) === 0;
    document.body.classList.toggle('domingo', domingo);
    $('revisao').hidden = !domingo;
    if (!domingo) return;
    var r = N.revisaoDaSemana(estado, hoje);
    $('revisao-periodo').textContent = 'de ' + N.dataCurta(r.inicio) + ' a ' + N.dataCurta(r.fim);
    var conteudo = $('revisao-conteudo');
    limpar(conteudo);
    conteudo.appendChild(el('div', { classe: 'revisao-numeros' }, [
      numero(r.tarefas, r.tarefas === 1 ? 'tarefa concluída' : 'tarefas concluídas'),
      numero(r.treinos + '/7', 'dias com treino'),
      numero(r.ideias, r.ideias === 1 ? 'ideia feita' : 'ideias feitas'),
      numero(r.diasComDiario + '/7', 'dias com diário')
    ]));
    if (r.treinos) {
      conteudo.appendChild(el('p', { classe: 'dica', texto: 'Como foram os treinos: ' + r.avaliacoes.facil + ' fácil, ' + r.avaliacoes.ok + ' ok, ' + r.avaliacoes.dificil + ' difícil.' }));
    }
    if (r.habitos.length) {
      conteudo.appendChild(el('h3', { classe: 'rotulo-campo', texto: 'Hábitos na semana' }));
      conteudo.appendChild(el('ul', { classe: 'revisao-habitos' }, r.habitos.map(function (h) {
        return el('li', null, [el('span', { texto: h.nome }), el('b', { texto: h.feitos + '/7' })]);
      })));
    } else {
      conteudo.appendChild(el('p', { classe: 'dica', texto: 'Nenhum hábito cadastrado nesta semana.' }));
    }
    conteudo.appendChild(el('p', {
      classe: 'revisao-frase',
      texto: r.melhorDia
        ? 'Seu dia mais cheio foi ' + N.dataPorExtenso(r.melhorDia.dia, true) + ', com ' + plural(r.melhorDia.pontos, 'conclusão', 'conclusões') + '.'
        : 'Semana tranquila por aqui. Que tal escolher uma prioridade para segunda?'
    }));
  }

  /* ================================================================== */
  /* Configurações, backup e apagar tudo                                 */
  /* ================================================================== */

  function renderConfig() {
    var nome = $('config-nome');
    if (document.activeElement !== nome) nome.value = estado.config.nome;
    var radios = document.querySelectorAll('input[name="config-tema"]');
    for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === estado.config.tema;
    $('config-nivel').value = estado.progressao.nivel;
    $('config-som').checked = !!estado.config.som;
  }

  $('config-nome').addEventListener('input', function (e) {
    estado.config.nome = N.limparTextoCurto(e.target.value, 40) || 'Luca';
    renderCabecalho();
    persistir();
  });
  $('config-nome').addEventListener('blur', function (e) {
    if (!e.target.value.trim()) e.target.value = estado.config.nome;
  });

  var radiosTema = document.querySelectorAll('input[name="config-tema"]');
  for (var r = 0; r < radiosTema.length; r++) {
    radiosTema[r].addEventListener('change', function (e) {
      if (!e.target.checked) return;
      estado.config.tema = e.target.value === 'escuro' ? 'escuro' : 'claro';
      aplicarTema();
      persistir();
    });
  }

  $('config-nivel').addEventListener('change', function (e) {
    var nivel = N.NIVEIS.indexOf(e.target.value) >= 0 ? e.target.value : 'iniciante';
    estado.progressao = { nivel: nivel, faceisSeguidos: 0 };
    persistir();
    renderTreino();
    avisar('Nível do treino: ' + N.NOMES_NIVEIS[nivel] + '.');
  });

  $('config-som').addEventListener('change', function (e) {
    estado.config.som = e.target.checked;
    persistir();
    renderCrono(true);
  });

  function abrirDialogo(dialogo, origem) {
    dialogo._origem = origem || document.activeElement;
    if (typeof dialogo.showModal === 'function') dialogo.showModal();
    else dialogo.setAttribute('open', '');
  }

  function fecharDialogo(dialogo) {
    if (typeof dialogo.close === 'function') {
      if (dialogo.open) dialogo.close();
    } else {
      dialogo.removeAttribute('open');
      devolverFoco(dialogo);
    }
  }

  function devolverFoco(dialogo) {
    var origem = dialogo._origem;
    dialogo._origem = null;
    if (origem && typeof origem.focus === 'function' && document.body.contains(origem)) origem.focus();
  }

  var dialogos = document.querySelectorAll('dialog');
  for (var dI = 0; dI < dialogos.length; dI++) {
    (function (dialogo) {
      dialogo.addEventListener('close', function () { devolverFoco(dialogo); });
      dialogo.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('[data-fechar]')) {
          fecharDialogo(dialogo);
          return;
        }
        if (e.target === dialogo) {
          var caixa = dialogo.getBoundingClientRect();
          var fora = e.clientX < caixa.left || e.clientX > caixa.right || e.clientY < caixa.top || e.clientY > caixa.bottom;
          if (fora) fecharDialogo(dialogo);
        }
      });
    })(dialogos[dI]);
  }

  $('abrir-biblioteca').addEventListener('click', function (e) {
    var conteudo = $('biblioteca-conteudo');
    limpar(conteudo);
    var nivel = estado.progressao.nivel;
    EX.biblioteca().forEach(function (g) {
      conteudo.appendChild(el('section', { 'aria-label': g.nome }, [
        el('h3', { texto: g.nome + ' (' + g.exercicios.length + ')' }),
        el('ul', { classe: 'lista-exercicios' }, g.exercicios.map(function (ex) {
          return el('li', null, [detalhesDoExercicio(ex, EX.textoDose(ex, nivel))]);
        }))
      ]));
    });
    var semBola = EX.EXERCICIOS.filter(function (ex) { return ex.grupo !== 'basquete'; }).length;
    $('biblioteca-resumo').textContent = EX.EXERCICIOS.length + ' exercícios, ' + semBola +
      ' sem equipamento. Doses do nível ' + N.NOMES_NIVEIS[nivel] + '. Toque num exercício para ver como fazer.';
    abrirDialogo($('dialogo-biblioteca'), e.currentTarget);
  });

  $('botao-exportar').addEventListener('click', function () {
    salvarAgora();
    try {
      var backup = A.criarBackup(estado, agora().getTime());
      var blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var link = el('a', { href: url, download: A.nomeDoArquivoDeBackup(hoje) });
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
      avisar('Backup exportado. Guarde o arquivo num lugar seguro e não o publique: ele tem seus dados pessoais.');
    } catch (erro) {
      avisar('Não foi possível exportar o backup neste navegador.', { tipo: 'erro' });
    }
  });

  var backupPendente = null;

  $('botao-importar').addEventListener('click', function () {
    $('arquivo-backup').click();
  });

  $('arquivo-backup').addEventListener('change', function (e) {
    var arquivo = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!arquivo) return;
    if (arquivo.size > A.TAMANHO_MAXIMO_BACKUP) {
      avisar('Arquivo grande demais para ser um backup do Painel (limite de 5 MB).', { tipo: 'erro' });
      return;
    }
    var leitor = new FileReader();
    leitor.onload = function () {
      var resultado = A.validarBackup(String(leitor.result || ''));
      if (!resultado.ok) {
        avisar('Não foi possível importar: ' + resultado.erro, { tipo: 'erro', duracao: 10000 });
        return;
      }
      backupPendente = resultado;
      mostrarResumoImportacao(resultado);
      abrirDialogo($('dialogo-importar'), $('botao-importar'));
    };
    leitor.onerror = function () {
      avisar('Não foi possível ler o arquivo.', { tipo: 'erro' });
    };
    leitor.readAsText(arquivo);
  });

  function mostrarResumoImportacao(resultado) {
    var caixa = $('importar-resumo');
    limpar(caixa);
    var s = resultado.resumo;
    var quando = resultado.exportadoEm
      ? 'Backup exportado em ' + N.dataCurta(N.chaveDoDia(new Date(resultado.exportadoEm))) + '/' + new Date(resultado.exportadoEm).getFullYear() +
        ' às ' + N.horaCurta(new Date(resultado.exportadoEm)) + '. Ele tem:'
      : 'O backup tem:';
    caixa.appendChild(el('p', { texto: quando }));
    caixa.appendChild(el('ul', { classe: 'resumo-importacao' }, [
      el('li', { texto: plural(s.tarefas, 'tarefa', 'tarefas') }),
      el('li', { texto: plural(s.habitos, 'hábito', 'hábitos') }),
      el('li', { texto: plural(s.treinos, 'treino registrado', 'treinos registrados') }),
      el('li', { texto: plural(s.diasDeDiario, 'dia de diário', 'dias de diário') }),
      el('li', { texto: plural(s.metas, 'meta', 'metas') }),
      el('li', { texto: plural(s.ideiasFeitas, 'ideia feita', 'ideias feitas') }),
      el('li', { texto: plural(s.noticiasSalvas, 'notícia salva', 'notícias salvas') })
    ]));
    if (resultado.ignorados) {
      caixa.appendChild(el('p', { classe: 'dica', texto: plural(resultado.ignorados, 'item inválido será ignorado', 'itens inválidos serão ignorados') + '.' }));
    }
  }

  $('importar-confirmar').addEventListener('click', function () {
    if (!backupPendente) return;
    A.guardarCopia(armazenamento, CHAVE + '.antes-da-importacao', JSON.stringify(estado));
    estado = backupPendente.estado;
    backupPendente = null;
    gravacaoBloqueada = false;
    pilhaDesfazer = [];
    reiniciarEstadoDaTela();
    salvarAgora();
    fecharDialogo($('dialogo-importar'));
    aplicarTema();
    aplicarVirada();
    renderTudo();
    avisar('Backup importado com sucesso.');
  });

  $('botao-apagar').addEventListener('click', function (e) {
    $('apagar-passo-1').hidden = false;
    $('apagar-passo-2').hidden = true;
    $('apagar-confirmacao').value = '';
    $('apagar-confirmar').disabled = true;
    abrirDialogo($('dialogo-apagar'), e.currentTarget);
  });

  $('apagar-continuar').addEventListener('click', function () {
    $('apagar-passo-1').hidden = true;
    $('apagar-passo-2').hidden = false;
    $('apagar-confirmacao').focus();
  });

  $('apagar-confirmacao').addEventListener('input', function (e) {
    $('apagar-confirmar').disabled = e.target.value.trim().toUpperCase() !== 'APAGAR';
  });

  $('apagar-confirmar').addEventListener('click', function () {
    if ($('apagar-confirmacao').value.trim().toUpperCase() !== 'APAGAR') return;
    A.apagarTudo(armazenamento, CHAVE);
    estado = A.estadoPadrao();
    gravacaoBloqueada = false;
    pilhaDesfazer = [];
    reiniciarEstadoDaTela();
    salvarAgora();
    fecharDialogo($('dialogo-apagar'));
    aplicarTema();
    renderTudo();
    avisar('Todos os dados deste navegador foram apagados.');
    focar($('titulo-foco'));
  });

  function reiniciarEstadoDaTela() {
    tarefaAberta = tarefaEditando = habitoAberto = habitoEditando = metaAberta = metaEditando = null;
    perguntandoAvaliacao = false;
    mensagemTreino = '';
    diaSelecionado = null;
    filtroNoticias = 'todas';
    treinoAtual = null;
  }

  /* ================================================================== */
  /* Virada do dia e inicialização                                       */
  /* ================================================================== */

  function podarDados() {
    var limite = N.adicionarDias(hoje, -60);
    Object.keys(estado.noticias.lidas).forEach(function (k) {
      if (estado.noticias.lidas[k] < limite) delete estado.noticias.lidas[k];
    });
  }

  function renderTudo() {
    renderFaixa();
    renderCabecalho();
    renderFoco();
    renderTarefas();
    renderHabitos();
    renderTreino();
    renderIdeia();
    renderNoticias();
    renderHistoria();
    renderDiario();
    renderHistorico();
    renderMetas();
    renderRevisao();
    renderConfig();
  }

  function verificarRelogio() {
    var d = agora();
    var chave = N.chaveDoDia(d);
    if (chave !== hoje) {
      salvarAgora();
      hoje = chave;
      ultimaHora = d.getHours();
      reiniciarEstadoDaTela();
      aplicarVirada();
      renderTudo();
      return;
    }
    if (d.getHours() !== ultimaHora) {
      ultimaHora = d.getHours();
      renderCabecalho();
      renderReflexao();
      renderNoticias();
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') salvarAgora();
    else verificarRelogio();
  });
  window.addEventListener('focus', verificarRelogio);
  setInterval(verificarRelogio, 30000);

  aplicarTema();
  podarDados();
  aplicarVirada();
  renderTudo();
  if (PDV.globo) PDV.globo.iniciar($('globo'));
})();
