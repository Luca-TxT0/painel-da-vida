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
  var C = PDV.cofre;
  var D = PDV.digital; // trava extra: digital / Windows Hello (WebAuthn + PRF)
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

  // Modo cofre: os dados ficam criptografados e só abrem com usuário + PIN.
  // O modo simulação (só para testes) usa dados separados, sem cofre.
  var modoCofre = !simulando && !semArmazenamento && !!C && C.disponivel();
  var sessao = null;
  var carga = modoCofre ? { estado: A.estadoPadrao(), situacao: 'ok' } : A.carregar(armazenamento, CHAVE);
  var estado = carga.estado;
  var gravacaoBloqueada = !!carga.bloquearGravacao;
  var hoje = N.chaveDoDia(agora());
  var ultimaHora = agora().getHours();

  var temporizadorSalvar = null;
  var avisouFalha = false;
  var filaDeGravacao = Promise.resolve();

  function falhaAoSalvar() {
    if (avisouFalha) return;
    avisouFalha = true;
    avisar('Não foi possível salvar: o armazenamento do navegador está cheio ou bloqueado. Exporte um backup em Configurações.', { tipo: 'erro', duracao: 12000 });
  }

  function salvarAgora() {
    if (temporizadorSalvar) {
      clearTimeout(temporizadorSalvar);
      temporizadorSalvar = null;
    }
    if (gravacaoBloqueada) return filaDeGravacao;
    if (modoCofre) {
      if (!sessao) return filaDeGravacao;
      var copia = JSON.parse(JSON.stringify(estado));
      filaDeGravacao = filaDeGravacao.then(function () {
        return C.regravar(sessao, copia);
      }).then(function (registro) {
        try { armazenamento.setItem(C.CHAVE_COFRE, JSON.stringify(registro)); } catch (e) { falhaAoSalvar(); }
      }).catch(falhaAoSalvar);
      return filaDeGravacao;
    }
    if (!A.salvar(armazenamento, estado, CHAVE)) falhaAoSalvar();
    return filaDeGravacao;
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
    // O tema (claro/escuro) não é dado pessoal: fica fora do cofre para a tela de entrada usá-lo.
    try { armazenamento.setItem('painel.tema', estado.config.tema); } catch (e) { /* sem problema */ }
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
    detalhes.appendChild(el('div', { classe: 'exercicio-detalhe' }, [midiaDoExercicio(ex), lista]));
    return detalhes;
  }

  var PODE_INCORPORAR = window.location.protocol === 'https:' || window.location.protocol === 'http:';

  /**
   * Foto (miniatura do vídeo) e vídeo do YouTube. No site publicado o vídeo toca aqui mesmo,
   * pelo youtube-nocookie.com; aberto do arquivo (file://) o YouTube não deixa incorporar,
   * então a foto vira um link que abre o vídeo numa aba nova.
   */
  function midiaDoExercicio(ex) {
    if (!ex.video || !/^[\w-]{11}$/.test(ex.video)) return null;
    var endereco = 'https://www.youtube.com/watch?v=' + ex.video;
    var foto = el('img', {
      src: 'https://i.ytimg.com/vi/' + ex.video + '/mqdefault.jpg',
      alt: 'Foto do exercício ' + ex.nome + ' (vídeo de como fazer)',
      loading: 'lazy',
      width: 320,
      height: 180
    });
    var play = el('span', { classe: 'midia-play', 'aria-hidden': 'true' }, [el('span', null, [icone('play')])]);
    var caixa = el('div', { classe: 'midia' });
    var capa;
    if (PODE_INCORPORAR) {
      capa = el('button', { type: 'button', classe: 'midia-capa', 'aria-label': 'Ver o vídeo: como fazer ' + ex.nome }, [foto, play]);
      capa.addEventListener('click', function () {
        var quadro = el('iframe', {
          src: 'https://www.youtube-nocookie.com/embed/' + ex.video + '?autoplay=1&rel=0',
          title: 'Vídeo: como fazer ' + ex.nome,
          allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
          referrerpolicy: 'strict-origin-when-cross-origin',
          loading: 'lazy'
        });
        caixa.replaceChild(quadro, capa);
        quadro.focus();
      });
    } else {
      capa = el('a', { classe: 'midia-capa', href: endereco, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Ver o vídeo no YouTube: como fazer ' + ex.nome + ' (abre em nova aba)' }, [foto, play]);
    }
    caixa.appendChild(capa);
    caixa.appendChild(el('a', { classe: 'midia-link', href: endereco, target: '_blank', rel: 'noopener noreferrer' }, [
      icone('link'),
      el('span', { texto: 'Abrir no YouTube' }),
      el('span', { classe: 'sr', texto: ' (abre em nova aba)' })
    ]));
    return caixa;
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

  var NOMES_HUMOR = { 1: 'muito mal', 2: 'mal', 3: 'mais ou menos', 4: 'bem', 5: 'muito bem' };

  function renderDiario() {
    var d = estado.diario[hoje] || { aprendi: '', nota: '', humor: null };
    var aprendi = $('diario-aprendi');
    var nota = $('diario-nota');
    if (document.activeElement !== aprendi) aprendi.value = d.aprendi;
    if (document.activeElement !== nota) nota.value = d.nota;
    var radios = document.querySelectorAll('input[name="humor"]');
    for (var i = 0; i < radios.length; i++) radios[i].checked = Number(radios[i].value) === d.humor;
  }

  function salvarDiario() {
    var aprendi = $('diario-aprendi').value.slice(0, 5000);
    var nota = $('diario-nota').value.slice(0, 5000);
    var marcado = document.querySelector('input[name="humor"]:checked');
    var humor = marcado ? Number(marcado.value) : null;
    if (aprendi.trim() || nota.trim() || humor) estado.diario[hoje] = { aprendi: aprendi, nota: nota, humor: humor };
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
  var radiosHumor = document.querySelectorAll('input[name="humor"]');
  for (var rh = 0; rh < radiosHumor.length; rh++) radiosHumor[rh].addEventListener('change', salvarDiario);

  /* ================================================================== */
  /* Histórico (mapa de calor)                                           */
  /* ================================================================== */

  var diaSelecionado = null;

  var mesFinal = null; // "AAAA-MM": último mês mostrado
  var mesesNaJanela = 4; // 4 meses ou 12 (o ano inteiro, de janeiro a dezembro)
  var ANO_MINIMO = Math.min(2025, N.partesDaChave(hoje).ano - 1);
  var TIPOS_DE_DATA = { aniversario: 'Aniversário', lembrete: 'Lembrete', evento: 'Evento' };

  function mesDe(dia) { return dia.slice(0, 7); }
  function primeiroMesFinal() { return ANO_MINIMO + '-' + (mesesNaJanela === 12 ? '12' : '04'); }
  function ultimoMesFinal() { return N.ANO_MAXIMO + '-12'; }
  function somarMeses(mes, n) { return mesDe(N.adicionarMeses(mes + '-01', n)); }
  /** Mês final da janela que mostra este mês (no ano inteiro, sempre dezembro). */
  function janelaDoMes(mes) {
    if (mesesNaJanela === 12) mes = mes.slice(0, 4) + '-12';
    if (mes < primeiroMesFinal()) mes = primeiroMesFinal();
    if (mes > ultimoMesFinal()) mes = ultimoMesFinal();
    return mes;
  }

  function rotuloDoDia(dia, a, datas) {
    var partes = [];
    if (a.tarefas.length) partes.push(plural(a.tarefas.length, 'tarefa', 'tarefas'));
    if (a.treino) partes.push('treino');
    if (a.ideias.length) partes.push(a.ideias.length === 1 ? 'ideia do dia' : a.ideias.length + ' ideias');
    if (a.habitos.length) partes.push(plural(a.habitos.length, 'hábito', 'hábitos'));
    if (a.diario) partes.push('diário');
    if (datas.length) partes.push('data importante: ' + datas.map(function (d) { return d.titulo; }).join(', '));
    return N.dataPorExtenso(dia) + (dia === hoje ? ' (hoje)' : '') + ': ' + (partes.length ? partes.join(', ') : 'nada registrado');
  }

  function preencherNavegacaoDoCalendario() {
    var mes = $('cal-mes');
    var ano = $('cal-ano');
    if (!mes.options.length) {
      N.MESES.forEach(function (nome, i) {
        mes.appendChild(el('option', { value: (i < 9 ? '0' : '') + (i + 1), texto: nome.charAt(0).toUpperCase() + nome.slice(1) }));
      });
    }
    if (!ano.options.length) {
      for (var a = ANO_MINIMO; a <= N.ANO_MAXIMO; a++) ano.appendChild(el('option', { value: String(a), texto: String(a) }));
    }
    var anoInteiro = mesesNaJanela === 12;
    mes.value = mesFinal.slice(5);
    ano.value = mesFinal.slice(0, 4);
    mes.hidden = anoInteiro;
    $('cal-visao').value = String(mesesNaJanela);
    $('cal-anterior').disabled = mesFinal <= primeiroMesFinal();
    $('cal-proximo').disabled = mesFinal >= ultimoMesFinal();
    $('cal-anterior').setAttribute('aria-label', anoInteiro ? 'Ano anterior' : 'Mês anterior');
    $('cal-proximo').setAttribute('aria-label', anoInteiro ? 'Próximo ano' : 'Próximo mês');
    var inicio = somarMeses(mesFinal, -(mesesNaJanela - 1));
    $('cal-periodo').textContent = anoInteiro
      ? 'Ano inteiro de ' + mesFinal.slice(0, 4) + ': todos os dias, de 1º de janeiro a 31 de dezembro'
      : 'De ' + N.MESES[+inicio.slice(5) - 1] + ' de ' + inicio.slice(0, 4) +
        ' a ' + N.MESES[+mesFinal.slice(5) - 1] + ' de ' + mesFinal.slice(0, 4);
  }

  function irParaMes(mes) {
    mesFinal = janelaDoMes(mes);
    renderHistorico();
  }

  $('cal-anterior').addEventListener('click', function () { irParaMes(somarMeses(mesFinal, mesesNaJanela === 12 ? -12 : -1)); });
  $('cal-proximo').addEventListener('click', function () { irParaMes(somarMeses(mesFinal, mesesNaJanela === 12 ? 12 : 1)); });
  $('cal-visao').addEventListener('change', function (e) {
    mesesNaJanela = e.target.value === '12' ? 12 : 4;
    // Mantém à vista o dia escolhido (ou o mês que estava no fim da janela).
    irParaMes(diaSelecionado ? mesDe(diaSelecionado) : mesFinal);
  });
  $('cal-mes').addEventListener('change', function (e) { irParaMes(mesFinal.slice(0, 4) + '-' + e.target.value); });
  $('cal-ano').addEventListener('change', function (e) { irParaMes(e.target.value + '-' + mesFinal.slice(5)); });
  $('cal-hoje').addEventListener('click', function () {
    diaSelecionado = hoje;
    irParaMes(mesDe(hoje));
    focar('.dia' + seletorAtributo('data-dia', hoje));
  });

  function renderHistorico() {
    var corpo = $('calendario-corpo');
    limpar(corpo);
    if (!mesFinal) mesFinal = janelaDoMes(mesDe(hoje));
    preencherNavegacaoDoCalendario();
    var semanas = N.semanasDaJanela(mesFinal, mesesNaJanela);
    var primeiro = somarMeses(mesFinal, -(mesesNaJanela - 1)) + '-01';
    var ultimo = N.ultimoDiaDoMes(mesFinal);
    if (!diaSelecionado || diaSelecionado < primeiro || diaSelecionado > ultimo) {
      diaSelecionado = hoje >= primeiro && hoje <= ultimo ? hoje : mesFinal + '-01';
    }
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
        var datas = N.datasDoDia(estado.datas, dia);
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
          'data-importante': datas.length ? 'true' : null,
          'aria-pressed': String(dia === diaSelecionado),
          'aria-current': dia === hoje ? 'date' : null,
          tabindex: dia === diaSelecionado ? '0' : '-1'
        }, [quadro, el('span', { classe: 'sr', texto: ', ' + rotuloDoDia(dia, a, datas) })]));
        tr.appendChild(td);
      });
      corpo.appendChild(tr);
    });
    renderDetalheDoDia();
    renderProximasDatas();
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
    if (alvo < ANO_MINIMO + '-01-01' || alvo > N.ANO_MAXIMO + '-12-31') return;
    if (!$('calendario-corpo').querySelector('.dia' + seletorAtributo('data-dia', alvo))) {
      // Saiu da janela: anda os meses junto com o foco.
      diaSelecionado = alvo;
      irParaMes(alvo > dia ? mesDe(alvo) : somarMeses(mesDe(alvo), mesesNaJanela - 1));
      focar('.dia' + seletorAtributo('data-dia', alvo));
      return;
    }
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
      if (a.diario.humor) painel.appendChild(el('p', { classe: 'texto-diario', texto: 'Humor: ' + NOMES_HUMOR[a.diario.humor] }));
      if (a.diario.aprendi.trim()) painel.appendChild(el('p', { classe: 'texto-diario', texto: 'Aprendi: ' + a.diario.aprendi.trim() }));
      if (a.diario.nota.trim()) painel.appendChild(el('p', { classe: 'texto-diario', texto: a.diario.nota.trim() }));
    }
    var datas = N.datasDoDia(estado.datas, dia);
    if (datas.length) {
      algo = true;
      painel.appendChild(el('h4', { texto: 'Datas importantes' }));
      painel.appendChild(el('ul', { classe: 'datas-do-dia' }, datas.map(function (d) {
        var anos = d.anual && d.tipo === 'aniversario' ? N.partesDaChave(dia).ano - N.partesDaChave(d.data).ano : 0;
        return el('li', null, [
          el('span', { texto: TIPOS_DE_DATA[d.tipo] + ': ' + d.titulo + (anos > 0 ? ' (faz ' + anos + (anos === 1 ? ' ano)' : ' anos)') : '') + (d.anual ? ' · todo ano' : '') }),
          botao('Excluir', { classe: 'botao-pequeno botao-perigo', icone: 'lixeira', ariaLabel: 'Excluir data: ' + d.titulo, clique: function () { excluirData(d.id); } })
        ]);
      })));
    }
    if (!algo) {
      painel.appendChild(el('p', {
        classe: 'vazio',
        texto: dia === hoje
          ? 'Nada registrado ainda hoje. Conclua uma tarefa, o treino ou a ideia do dia e este quadradinho ganha cor.'
          : dia > hoje ? 'Nada marcado para este dia ainda.' : 'Nada registrado neste dia.'
      }));
    }
    painel.appendChild(formularioDeData(dia));
    renderResumoDoPeriodo();
  }

  function formularioDeData(dia) {
    var titulo = el('input', { id: 'data-titulo', classe: 'campo', type: 'text', maxlength: 80, autocomplete: 'off', placeholder: 'Ex.: aniversário da Ana' });
    var tipo = el('select', { id: 'data-tipo', classe: 'campo' }, Object.keys(TIPOS_DE_DATA).map(function (k) {
      return el('option', { value: k, texto: TIPOS_DE_DATA[k] });
    }));
    var anual = el('input', { id: 'data-anual', classe: 'caixa', type: 'checkbox' });
    anual.checked = true;
    tipo.addEventListener('change', function () { if (tipo.value === 'aniversario') anual.checked = true; });
    var form = el('form', { classe: 'form-data', novalidate: true }, [
      el('label', { classe: 'rotulo-campo', for: 'data-titulo', texto: 'Anotar data importante em ' + N.dataCurta(dia) + '/' + N.partesDaChave(dia).ano }),
      titulo,
      el('label', { classe: 'sr', for: 'data-tipo', texto: 'Tipo de data' }),
      tipo,
      el('label', { classe: 'linha-check' }, [el('span', { classe: 'alvo-caixa' }, [anual]), el('span', { texto: 'Repetir todo ano (aniversários)' })]),
      el('div', { classe: 'linha-botoes' }, [el('button', { type: 'submit', classe: 'botao botao-primario botao-pequeno' }, [icone('estrela'), el('span', { texto: 'Adicionar data' })])])
    ]);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var texto = N.limparTextoCurto(titulo.value, 80);
      if (!texto) {
        titulo.focus();
        return;
      }
      if (estado.datas.length >= 500) {
        avisar('Limite de 500 datas importantes.');
        return;
      }
      estado.datas.push({ id: N.gerarId('d'), titulo: texto, data: dia, tipo: tipo.value, anual: anual.checked });
      persistir();
      renderHistorico();
      renderAvisoDatas();
      focar($('data-titulo'));
      avisar('Data anotada: ' + citar(texto) + (anual.checked ? ', todo ano.' : '.'));
    });
    return form;
  }

  function excluirData(id) {
    var i = indicePorId(estado.datas, id);
    if (i < 0) return;
    var removida = estado.datas.splice(i, 1)[0];
    persistir();
    renderHistorico();
    renderAvisoDatas();
    focar($('data-titulo'));
    avisar('Data excluída: ' + citar(removida.titulo) + '.', {
      acao: {
        rotulo: 'Desfazer',
        executar: function () {
          estado.datas.splice(Math.min(i, estado.datas.length), 0, removida);
          persistir();
          renderHistorico();
          renderAvisoDatas();
        }
      }
    });
  }

  function descreverProxima(p) {
    var anos = p.anos ? ' (faz ' + p.anos + (p.anos === 1 ? ' ano)' : ' anos)') : '';
    return { texto: p.item.titulo + anos, quando: N.quandoAcontece(p.emDias) + (p.emDias > 1 ? ' · ' + N.dataCurta(p.dia) : '') };
  }

  function renderProximasDatas() {
    var caixa = $('proximas-datas');
    limpar(caixa);
    var lista = N.proximasDatas(estado.datas, hoje, 60);
    caixa.appendChild(el('h3', { classe: 'rotulo-campo', texto: 'Próximas datas importantes' }));
    if (!lista.length) {
      caixa.appendChild(el('p', { classe: 'vazio', texto: 'Nenhuma data nos próximos 60 dias. Toque num dia do calendário para anotar um aniversário ou lembrete.' }));
      return;
    }
    caixa.appendChild(el('ul', null, lista.slice(0, 8).map(function (p) {
      var d = descreverProxima(p);
      return el('li', null, [el('span', { texto: d.texto }), el('span', { texto: d.quando })]);
    })));
  }

  /** Faixa no topo: datas de hoje e dos próximos 7 dias. */
  function renderAvisoDatas() {
    var lista = N.proximasDatas(estado.datas, hoje, 7);
    var caixa = $('aviso-datas');
    var ul = $('lista-aviso-datas');
    limpar(ul);
    caixa.hidden = !lista.length;
    lista.slice(0, 4).forEach(function (p) {
      var d = descreverProxima(p);
      ul.appendChild(el('li', { texto: (p.emDias === 0 ? 'Hoje: ' : d.quando.charAt(0).toUpperCase() + d.quando.slice(1) + ': ') + d.texto }));
    });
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
    $('barra-revisao').hidden = !domingo;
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
    var humores = N.semanaDe(hoje).map(function (d) { return estado.diario[d] && estado.diario[d].humor; }).filter(Boolean);
    if (humores.length) {
      var media = Math.round(humores.reduce(function (s, h) { return s + h; }, 0) / humores.length);
      conteudo.appendChild(el('p', { classe: 'dica', texto: 'Humor na semana: em média ' + NOMES_HUMOR[media] + ' (' + plural(humores.length, 'dia marcado', 'dias marcados') + ').' }));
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
        if (e.target === dialogo && !dialogo.hasAttribute('data-fixo')) {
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

  function baixarArquivo(texto, nome, tipo) {
    var blob = new Blob([texto], { type: tipo || 'application/json' });
    var url = URL.createObjectURL(blob);
    var link = el('a', { href: url, download: nome || A.nomeDoArquivoDeBackup(hoje) });
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }

  $('botao-exportar').addEventListener('click', function () {
    salvarAgora();
    var texto = JSON.stringify(A.criarBackup(estado, agora().getTime()), null, 2);
    // No modo cofre o arquivo sai criptografado: abre com o mesmo usuário + PIN ou com o código de recuperação.
    var pronto = modoCofre && sessao
      ? C.protegerBackup(sessao, texto).then(function (cofre) {
        return JSON.stringify({ app: A.APP_ID, formatoBackup: 3, protegido: true, exportadoEm: agora().getTime(), cofre: cofre }, null, 2);
      })
      : Promise.resolve(texto);
    var comTrava = !!(sessao && C.digitalDoRegistro(sessao.registro));
    pronto.then(function (conteudo) {
      baixarArquivo(conteudo);
      avisar(!modoCofre
        ? 'Backup exportado. Guarde o arquivo num lugar seguro e não o publique: ele tem seus dados pessoais.'
        : comTrava
          ? 'Backup exportado e protegido. Com a trava da digital ligada, em outro aparelho ele abre só com o código de recuperação.'
          : 'Backup exportado e protegido. Em outro aparelho ele abre com o seu usuário e PIN ou com o código de recuperação.');
    }).catch(function () {
      avisar('Não foi possível exportar o backup neste navegador.', { tipo: 'erro' });
    });
  });

  /**
   * Backup protegido: tenta abrir com o acesso atual (mesmo cofre ou mesmo usuário + PIN).
   * Se for de outro acesso (formato 3), pede o código de recuperação de quem exportou.
   */
  function textoDoBackup(texto) {
    var conteudo;
    try { conteudo = JSON.parse(texto); } catch (e) { return Promise.resolve(texto); }
    if (!conteudo || conteudo.protegido !== true) return Promise.resolve(texto);
    if (!sessao) return Promise.reject(new Error('Entre com seu usuário e PIN para importar um backup protegido.'));
    var pacote = conteudo.formatoBackup === 3 ? conteudo.cofre : conteudo;
    var prf = sessao.digital ? sessao.digital.prf : null;
    return C.abrirBackup(pacote, { sessao: sessao, usuario: sessao.usuario, pin: sessao.pin, prf: prf }).catch(function (erro) {
      if (erro && erro.codigo === 'danificado') throw new Error('o arquivo protegido está danificado.');
      if (conteudo.formatoBackup !== 3) {
        throw new Error('este backup foi protegido com outro usuário ou PIN. Entre com o mesmo usuário e PIN usados ao exportar.');
      }
      return pedirCodigoDoBackup(pacote);
    });
  }

  var pedidoDeCodigo = null;
  function pedirCodigoDoBackup(pacote) {
    return new Promise(function (resolver, rejeitar) {
      pedidoDeCodigo = { pacote: pacote, resolver: resolver, rejeitar: rejeitar };
      $('codigo-backup').value = '';
      $('codigo-backup-erro').textContent = '';
      abrirDialogo($('dialogo-codigo-backup'), $('botao-importar'));
      focar($('codigo-backup'));
    });
  }

  $('form-codigo-backup').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!pedidoDeCodigo) return;
    var pedido = pedidoDeCodigo;
    var codigo = $('codigo-backup').value;
    if (!C.normalizarCodigo(codigo)) { $('codigo-backup-erro').textContent = 'O código tem 20 letras e números (4 blocos de 5).'; return; }
    $('codigo-backup-erro').textContent = 'Abrindo…';
    C.abrirBackup(pedido.pacote, { codigo: codigo }).then(function (texto) {
      pedidoDeCodigo = null;
      fecharDialogo($('dialogo-codigo-backup'));
      pedido.resolver(texto);
    }, function () {
      $('codigo-backup-erro').textContent = 'Código de recuperação incorreto para este backup.';
    });
  });

  $('dialogo-codigo-backup').addEventListener('close', function () {
    if (!pedidoDeCodigo) return;
    var pedido = pedidoDeCodigo;
    pedidoDeCodigo = null;
    pedido.rejeitar(new Error('importação cancelada.'));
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
      textoDoBackup(String(leitor.result || '')).then(function (texto) {
        var resultado = A.validarBackup(texto);
        if (!resultado.ok) {
          avisar('Não foi possível importar: ' + resultado.erro, { tipo: 'erro', duracao: 10000 });
          return;
        }
        backupPendente = resultado;
        mostrarResumoImportacao(resultado);
        abrirDialogo($('dialogo-importar'), $('botao-importar'));
      }).catch(function (erro) {
        avisar('Não foi possível importar: ' + erro.message, { tipo: 'erro', duracao: 10000 });
      });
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
    // A cópia de segurança fica criptografada no modo cofre (nunca em texto claro).
    if (modoCofre && sessao) A.guardarCopia(armazenamento, C.CHAVE_COFRE + '.antes-da-importacao', JSON.stringify(sessao.registro));
    else A.guardarCopia(armazenamento, CHAVE + '.antes-da-importacao', JSON.stringify(estado));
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
    chamarExtras('aoApagar'); // lembretes gerais (fora do cofre) e conversas em andamento
    if (modoCofre) {
      // Apaga o cofre e volta para a tela de criar acesso.
      try {
        [C.CHAVE_COFRE, C.CHAVE_COFRE + '.antes-da-importacao', C.CHAVE_TENTATIVAS, A.CHAVE].forEach(function (k) { armazenamento.removeItem(k); });
      } catch (e) { /* segue */ }
      sessao = null;
      window.location.reload();
      return;
    }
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
    mesFinal = null;
    filtroNoticias = 'todas';
    treinoAtual = null;
    notaAtual = null;
    chamarExtras('reiniciar');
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
    renderAvisoDatas();
    renderAgua();
    renderNotas();
    renderSeguranca();
    chamarExtras('renderizar');
  }

  function verificarRelogio() {
    if (modoCofre && !sessao) return;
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

  /* ================================================================== */
  /* Água                                                                */
  /* ================================================================== */

  function renderAgua() {
    var meta = estado.agua.meta;
    var copos = estado.agua.dias[hoje] || 0;
    var caixa = $('agua-copos');
    limpar(caixa);
    var total = Math.max(meta, copos);
    caixa.style.setProperty('--copos', String(total));
    for (var i = 0; i < total; i++) caixa.appendChild(el('i', { classe: i < copos ? 'cheio' : null }));
    var seq = N.sequenciaAgua(estado.agua, hoje);
    $('agua-resumo').textContent = copos + ' de ' + meta + ' copos' + (seq ? ' · meta batida ' + plural(seq, 'dia', 'dias') + ' seguidos' : '');
    $('agua-menos').disabled = copos === 0;
  }

  function mudarAgua(delta) {
    var atual = estado.agua.dias[hoje] || 0;
    var novo = Math.max(0, Math.min(30, atual + delta));
    if (novo) estado.agua.dias[hoje] = novo;
    else delete estado.agua.dias[hoje];
    persistir();
    renderAgua();
    $('agua-anuncio').textContent = novo + ' de ' + estado.agua.meta + ' copos de água hoje.' +
      (novo === estado.agua.meta && delta > 0 ? ' Meta batida!' : '');
  }

  $('agua-mais').addEventListener('click', function () { mudarAgua(1); });
  $('agua-menos').addEventListener('click', function () { mudarAgua(-1); });

  /* ================================================================== */
  /* Anotações (gaveta lateral)                                          */
  /* ================================================================== */

  var notaAtual = null;

  function notaPorId(id) {
    var i = indicePorId(estado.notas, id);
    return i < 0 ? null : estado.notas[i];
  }

  function abrirNotas() {
    $('painel-notas').hidden = false;
    $('barra-notas').setAttribute('aria-expanded', 'true');
    fecharMenu();
    renderNotas();
    focar(notaAtual ? $('nota-texto') : $('nova-nota'));
  }

  function fecharNotas() {
    $('painel-notas').hidden = true;
    $('barra-notas').setAttribute('aria-expanded', 'false');
    focar($('barra-notas'));
  }

  function renderNotas() {
    var ul = $('lista-notas');
    limpar(ul);
    var filtro = N.semAcento($('filtro-notas').value).trim();
    var lista = estado.notas.filter(function (n) {
      return !filtro || N.semAcento(n.titulo + ' ' + n.texto).indexOf(filtro) >= 0;
    }).sort(function (a, b) {
      return (b.fixada ? 1 : 0) - (a.fixada ? 1 : 0) || b.atualizadaEm - a.atualizadaEm;
    });
    if (!lista.length) {
      ul.appendChild(el('li', { classe: 'vazio', texto: estado.notas.length ? 'Nenhuma anotação com esse texto.' : 'Nenhuma anotação ainda. Toque em "Nova" para escrever o que quiser lembrar.' }));
    }
    lista.forEach(function (n) {
      var quando = n.atualizadaEm ? N.descreverMomento(n.atualizadaEm, agora()) : '';
      var b = el('button', { type: 'button', classe: 'nota-item', 'aria-current': n.id === notaAtual ? 'true' : null }, [
        el('b', { texto: (n.fixada ? '★ ' : '') + (n.titulo || n.texto.split('\n')[0].slice(0, 50) || 'Sem título') }),
        el('small', { texto: quando })
      ]);
      b.addEventListener('click', function () {
        notaAtual = n.id;
        renderNotas();
        focar($('nota-texto'));
      });
      ul.appendChild(el('li', null, [b]));
    });
    var nota = notaAtual ? notaPorId(notaAtual) : null;
    if (!nota) notaAtual = null;
    $('editor-nota').hidden = !nota;
    if (nota) {
      if (document.activeElement !== $('nota-titulo')) $('nota-titulo').value = nota.titulo;
      if (document.activeElement !== $('nota-texto')) $('nota-texto').value = nota.texto;
      $('nota-fixar').setAttribute('aria-pressed', String(!!nota.fixada));
    }
  }

  function salvarNota() {
    var nota = notaPorId(notaAtual);
    if (!nota) return;
    nota.titulo = N.limparTextoCurto($('nota-titulo').value, 80);
    nota.texto = $('nota-texto').value.slice(0, 10000);
    nota.atualizadaEm = agora().getTime();
    persistir();
    $('nota-status').textContent = 'Salva às ' + N.horaCurta(agora()) + '.';
    var botaoAtual = $('lista-notas').querySelector('[aria-current="true"] b');
    if (botaoAtual) botaoAtual.textContent = (nota.fixada ? '★ ' : '') + (nota.titulo || nota.texto.split('\n')[0].slice(0, 50) || 'Sem título');
  }

  $('nova-nota').addEventListener('click', function () {
    if (estado.notas.length >= 300) {
      avisar('Limite de 300 anotações.');
      return;
    }
    var nota = { id: N.gerarId('n'), titulo: '', texto: '', fixada: false, atualizadaEm: agora().getTime() };
    estado.notas.push(nota);
    notaAtual = nota.id;
    $('filtro-notas').value = '';
    renderNotas();
    focar($('nota-titulo'));
  });
  $('nota-titulo').addEventListener('input', salvarNota);
  $('nota-texto').addEventListener('input', salvarNota);
  $('filtro-notas').addEventListener('input', renderNotas);
  $('nota-fixar').addEventListener('click', function () {
    var nota = notaPorId(notaAtual);
    if (!nota) return;
    nota.fixada = !nota.fixada;
    persistir();
    renderNotas();
  });
  $('nota-excluir').addEventListener('click', function () {
    var i = indicePorId(estado.notas, notaAtual);
    if (i < 0) return;
    var removida = estado.notas.splice(i, 1)[0];
    notaAtual = null;
    persistir();
    renderNotas();
    focar($('nova-nota'));
    avisar('Anotação excluída.', {
      acao: {
        rotulo: 'Desfazer',
        executar: function () {
          estado.notas.splice(Math.min(i, estado.notas.length), 0, removida);
          notaAtual = removida.id;
          persistir();
          renderNotas();
        }
      }
    });
  });
  $('barra-notas').addEventListener('click', function () {
    if ($('painel-notas').hidden) abrirNotas();
    else fecharNotas();
  });
  $('fechar-notas').addEventListener('click', fecharNotas);
  $('painel-notas').addEventListener('keydown', function (e) {
    if (e.key === 'Escape') fecharNotas();
  });

  /* ================================================================== */
  /* Busca rápida (Ctrl+K)                                               */
  /* ================================================================== */

  var NOMES_RESULTADO = { tarefa: 'Tarefa', nota: 'Anotação', diario: 'Diário', data: 'Data importante', habito: 'Hábito', meta: 'Meta' };

  function abrirBusca() {
    if (modoCofre && !sessao) return;
    fecharMenu();
    $('campo-busca').value = '';
    renderBusca();
    abrirDialogo($('dialogo-busca'), document.activeElement);
    focar($('campo-busca'));
  }

  function irParaResultado(r) {
    fecharDialogo($('dialogo-busca'));
    if (r.tipo === 'nota') {
      notaAtual = r.id;
      abrirNotas();
      return;
    }
    if (r.tipo === 'diario' || r.tipo === 'data') {
      var dia = r.tipo === 'data' ? N.proximaOcorrencia(notaPorIdDeData(r.id), hoje) || r.dia : r.dia;
      diaSelecionado = dia;
      mesFinal = janelaDoMes(mesDe(dia));
      renderHistorico();
      $('historico').scrollIntoView({ block: 'start', behavior: prefereMenosMovimento ? 'auto' : 'smooth' });
      focar('.dia' + seletorAtributo('data-dia', dia));
      return;
    }
    var secao = { tarefa: 'tarefas', habito: 'habitos', meta: 'metas' }[r.tipo];
    var alvo = r.tipo === 'tarefa' ? document.querySelector(seletorTarefa(r.id)) : null;
    $(secao).scrollIntoView({ block: 'start', behavior: prefereMenosMovimento ? 'auto' : 'smooth' });
    focar(alvo ? alvo.querySelector('.caixa, .botao-acoes') : $(secao));
  }

  function notaPorIdDeData(id) {
    var i = indicePorId(estado.datas, id);
    return i < 0 ? null : estado.datas[i];
  }

  function renderBusca() {
    var termo = $('campo-busca').value;
    var ul = $('resultados-busca');
    limpar(ul);
    var resultados = N.buscar(estado, termo, 30);
    $('busca-resumo').textContent = termo.trim().length < 2
      ? 'Digite pelo menos 2 letras.'
      : resultados.length ? plural(resultados.length, 'resultado', 'resultados') + '.' : 'Nada encontrado.';
    resultados.forEach(function (r) {
      var b = el('button', { type: 'button', classe: 'resultado' }, [
        el('small', { texto: NOMES_RESULTADO[r.tipo] }),
        el('b', { texto: r.titulo }),
        r.detalhe ? el('small', { texto: r.detalhe }) : null
      ]);
      b.addEventListener('click', function () { irParaResultado(r); });
      ul.appendChild(el('li', null, [b]));
    });
  }

  $('campo-busca').addEventListener('input', renderBusca);
  $('barra-busca').addEventListener('click', abrirBusca);
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      abrirBusca();
    }
  });

  /* ================================================================== */
  /* Barra lateral                                                       */
  /* ================================================================== */

  function fecharMenu() {
    var nav = $('barra-lateral');
    if (!nav.classList.contains('aberta')) return;
    nav.classList.remove('aberta');
    $('abrir-menu').setAttribute('aria-expanded', 'false');
  }

  $('abrir-menu').addEventListener('click', function () {
    var nav = $('barra-lateral');
    var abrir = !nav.classList.contains('aberta');
    nav.classList.toggle('aberta', abrir);
    $('abrir-menu').setAttribute('aria-expanded', String(abrir));
    if (abrir) focar(nav.querySelector('.barra-item'));
  });
  $('barra-lateral').addEventListener('click', function (e) {
    var link = e.target.closest ? e.target.closest('a.barra-item') : null;
    if (!link) return;
    fecharMenu();
    var alvo = document.getElementById(link.getAttribute('href').slice(1));
    if (!alvo) return;
    if (!alvo.hasAttribute('tabindex')) alvo.setAttribute('tabindex', '-1');
    setTimeout(function () { focar(alvo); }, 0);
  });
  $('barra-lateral').addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && $('barra-lateral').classList.contains('aberta')) {
      fecharMenu();
      focar($('abrir-menu'));
    }
  });

  // Marca na barra a seção que está na tela.
  if ('IntersectionObserver' in window) {
    var itensDaBarra = document.querySelectorAll('a.barra-item');
    var observador = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (entrada) {
        if (!entrada.isIntersecting) return;
        for (var i = 0; i < itensDaBarra.length; i++) {
          var atual = itensDaBarra[i].getAttribute('href') === '#' + entrada.target.id;
          if (atual) itensDaBarra[i].setAttribute('aria-current', 'true');
          else itensDaBarra[i].removeAttribute('aria-current');
        }
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    for (var ib = 0; ib < itensDaBarra.length; ib++) {
      var secaoObservada = document.getElementById(itensDaBarra[ib].getAttribute('href').slice(1));
      if (secaoObservada) observador.observe(secaoObservada);
    }
  }

  /* ================================================================== */
  /* Segurança: entrada, trava automática e troca de PIN                 */
  /* ================================================================== */

  function renderSeguranca() {
    $('config-seguranca').hidden = !modoCofre;
    $('barra-bloquear-item').hidden = !modoCofre;
    $('backup-explicacao').textContent = !modoCofre
      ? 'Seus dados ficam só neste navegador. Para levar do PC para o celular, exporte aqui e importe lá.'
      : sessao && C.digitalDoRegistro(sessao.registro)
        ? 'Para levar do PC para o celular, exporte aqui e importe lá. Com a trava da digital ligada, o arquivo abre em outro aparelho com o código de recuperação.'
        : 'Para levar do PC para o celular, exporte aqui e importe lá. O arquivo sai protegido com o seu usuário e PIN.';
    renderDigital();
    $('config-bloqueio').value = String(estado.config.bloqueioMin);
    var agua = $('config-agua');
    if (!agua.options.length) {
      for (var n = 4; n <= 15; n++) agua.appendChild(el('option', { value: String(n), texto: n + ' copos' }));
    }
    agua.value = String(estado.agua.meta);
  }

  $('config-agua').addEventListener('change', function (e) {
    estado.agua.meta = Math.max(1, Math.min(20, Number(e.target.value) || 8));
    persistir();
    renderAgua();
  });
  $('config-bloqueio').addEventListener('change', function (e) {
    estado.config.bloqueioMin = Number(e.target.value) || 10;
    persistir();
  });

  function trancar() {
    if (!modoCofre || !sessao) return;
    var recarregar = function () { window.location.reload(); };
    salvarAgora().then(recarregar, recarregar);
  }

  $('botao-bloquear').addEventListener('click', trancar);
  $('barra-bloquear').addEventListener('click', trancar);

  var ultimaAtividade = Date.now();
  function iniciarVigiaDeBloqueio() {
    if (!modoCofre) return;
    ['pointerdown', 'keydown', 'wheel', 'touchstart', 'input'].forEach(function (evento) {
      document.addEventListener(evento, function () { ultimaAtividade = Date.now(); }, { passive: true, capture: true });
    });
    setInterval(function () {
      // Não tranca no meio de um treino com o cronômetro rodando.
      if (!crono.rodando && Date.now() - ultimaAtividade > estado.config.bloqueioMin * 60000) trancar();
    }, 15000);
  }

  /*
   * Trava da digital / Windows Hello. O segredo do aparelho vem da sessão (confirmado na
   * entrada) ou é pedido de novo (por exemplo, se a trava foi ligada em outra aba).
   */
  function segredoDaTrava() {
    var trava = C.digitalDoRegistro(sessao.registro);
    if (!trava) return Promise.resolve(null);
    var s = sessao.digital;
    if (s && s.id === trava.id && s.sal === trava.sal && s.prf) return Promise.resolve(s.prf);
    if (!D) return Promise.reject(Object.assign(new Error('sem módulo'), { codigo: 'indisponivel' }));
    return D.obter(trava).then(function (prf) {
      sessao.digital = { id: trava.id, sal: trava.sal, transportes: trava.transportes, prf: prf };
      return prf;
    });
  }

  function mensagemDaDigital(falha) {
    var codigo = falha && falha.codigo;
    if (codigo === 'cancelado') return 'A confirmação da digital ou do Windows Hello não foi concluída. Tente de novo.';
    if (codigo === 'indisponivel') return 'Este navegador ou endereço não permite usar a digital. Abra o painel pelo endereço do site (https).';
    if (codigo === 'sem-prf') return 'Este aparelho ou navegador ainda não oferece a proteção que a trava precisa. Nada foi alterado.';
    return 'Não foi possível usar a digital ou o Windows Hello agora.';
  }

  function ehFalhaDaDigital(falha) {
    return !!falha && ['cancelado', 'indisponivel', 'sem-prf', 'falhou', 'precisa-digital'].indexOf(falha.codigo) >= 0;
  }

  var digitalSuportada = null; // null = ainda não conferido
  function renderDigital() {
    var form = $('form-digital');
    if (!modoCofre || !sessao || !D) { form.hidden = true; return; }
    var ligada = !!C.digitalDoRegistro(sessao.registro);
    if (digitalSuportada === null) {
      digitalSuportada = 'conferindo';
      D.suportado().then(function (sim) { digitalSuportada = sim === true; renderDigital(); }, function () { digitalSuportada = false; renderDigital(); });
    }
    form.hidden = !ligada && digitalSuportada !== true;
    $('digital-explicacao').textContent = ligada
      ? 'Ligada: para abrir o painel, este navegador pede o usuário, o PIN e a confirmação da digital ou do Windows Hello. O código de recuperação continua abrindo se você trocar de aparelho.'
      : 'Além do usuário e do PIN, a entrada passa a pedir a sua digital, o rosto ou o PIN do Windows Hello deste aparelho. Assim, nem quem copiar os arquivos do navegador abre os dados só adivinhando o PIN. Para ligar, você confirma duas vezes.';
    $('digital-botao-texto').textContent = ligada ? 'Desligar a trava' : 'Ligar a trava';
  }

  $('form-digital').addEventListener('submit', function (e) {
    e.preventDefault();
    var erro = $('digital-erro');
    var atual = $('digital-pin-atual').value;
    if (!sessao || !D) return;
    if (!C.pinValido(atual)) { erro.textContent = 'Digite o PIN atual (4 a 6 números).'; return; }
    var ligada = C.digitalDoRegistro(sessao.registro);
    var naoConfere = {};
    erro.textContent = 'Conferindo…';
    filaDeGravacao = filaDeGravacao.then(function () {
      return segredoDaTrava();
    }).then(function (prf) {
      return C.conferirPin(sessao.registro, sessao.usuario, atual, prf);
    }).then(function (ok) {
      if (!ok) throw naoConfere;
      if (ligada) {
        erro.textContent = 'Desligando…';
        return C.definirAcesso(sessao, sessao.usuario, atual, { digital: null });
      }
      erro.textContent = 'Confirme com a digital ou o Windows Hello (são duas vezes)…';
      return D.ativar().then(function (nova) {
        erro.textContent = 'Ligando…';
        return C.definirAcesso(sessao, sessao.usuario, atual, { digital: nova });
      });
    }).then(function (registro) {
      armazenamento.setItem(C.CHAVE_COFRE, JSON.stringify(registro));
      $('digital-pin-atual').value = '';
      erro.textContent = '';
      if (ligada) D.esquecer(ligada.id);
      renderSeguranca();
      avisar(ligada
        ? 'Trava da digital desligada. A entrada volta a pedir só o usuário e o PIN.'
        : 'Trava da digital ligada. Na próxima entrada, depois do PIN, confirme com a digital ou o Windows Hello.', { duracao: 10000 });
    }).catch(function (falha) {
      erro.textContent = falha === naoConfere ? 'O PIN atual não confere.'
        : ehFalhaDaDigital(falha) ? mensagemDaDigital(falha) : 'Não foi possível mudar a trava agora.';
    });
  });

  $('form-trocar-pin').addEventListener('submit', function (e) {
    e.preventDefault();
    var erro = $('trocar-pin-erro');
    var atual = $('pin-atual').value;
    var novo = $('pin-novo').value;
    if (!sessao) return;
    if (!C.pinValido(novo)) { erro.textContent = 'O PIN novo precisa ter de 4 a 6 números.'; return; }
    var fraco = C.motivoPinFraco(novo);
    if (fraco) { erro.textContent = avisoPinFraco(fraco); return; }
    if (novo !== $('pin-novo-repetir').value) { erro.textContent = 'Os dois PINs novos não são iguais.'; return; }
    erro.textContent = 'Conferindo…';
    var naoConfere = {};
    filaDeGravacao = filaDeGravacao.then(function () {
      return segredoDaTrava();
    }).then(function (prf) {
      // Confere com o que está gravado (vale mesmo se o PIN foi trocado em outra aba).
      return C.conferirPin(sessao.registro, sessao.usuario, atual, prf);
    }).then(function (ok) {
      if (!ok) throw naoConfere;
      erro.textContent = 'Trocando…';
      // Só a "fechadura" do PIN muda: os dados e o código de recuperação continuam os mesmos.
      return C.definirAcesso(sessao, sessao.usuario, novo);
    }).then(function (registro) {
      armazenamento.setItem(C.CHAVE_COFRE, JSON.stringify(registro));
      ['pin-atual', 'pin-novo', 'pin-novo-repetir'].forEach(function (id) { $(id).value = ''; });
      erro.textContent = '';
      avisar('PIN trocado. Use o PIN novo na próxima entrada. O código de recuperação continua o mesmo.');
    }).catch(function (falha) {
      erro.textContent = falha === naoConfere ? 'O PIN atual não confere.'
        : ehFalhaDaDigital(falha) ? mensagemDaDigital(falha) : 'Não foi possível trocar o PIN agora.';
    });
  });

  $('form-novo-codigo').addEventListener('submit', function (e) {
    e.preventDefault();
    var erro = $('novo-codigo-erro');
    var atual = $('codigo-pin-atual').value;
    if (!sessao) return;
    erro.textContent = 'Conferindo…';
    var naoConfere = {};
    filaDeGravacao = filaDeGravacao.then(function () {
      return segredoDaTrava();
    }).then(function (prf) {
      return C.conferirPin(sessao.registro, sessao.usuario, atual, prf);
    }).then(function (ok) {
      if (!ok) throw naoConfere;
      sessao.pin = atual;
      erro.textContent = 'Gerando…';
      return C.novoCodigoDeRecuperacao(sessao);
    }).then(function (r) {
      armazenamento.setItem(C.CHAVE_COFRE, JSON.stringify(r.registro));
      $('codigo-pin-atual').value = '';
      erro.textContent = '';
      mostrarCodigo(r.codigo, 'Este é o seu código novo. O anterior não funciona mais.', $('codigo-pin-atual'));
    }).catch(function (falha) {
      erro.textContent = falha === naoConfere ? 'O PIN atual não confere.'
        : ehFalhaDaDigital(falha) ? mensagemDaDigital(falha) : 'Não foi possível gerar o código agora.';
    });
  });

  /*
   * Duas abas abertas: quando a outra aba grava, esta adota os dados e as "fechaduras" novas
   * (PIN e código). Assim uma aba nunca desfaz a troca de PIN nem apaga o que a outra salvou.
   * Se o cofre foi apagado ou trocado por outro, esta aba se tranca sem gravar nada.
   */
  function recarregarSemGravar() {
    gravacaoBloqueada = true;
    if (temporizadorSalvar) { clearTimeout(temporizadorSalvar); temporizadorSalvar = null; }
    window.location.reload();
  }

  window.addEventListener('storage', function (e) {
    if (!modoCofre || !sessao) return;
    if (e.key !== null && e.key !== C.CHAVE_COFRE) return;
    var bruto = e.key === null ? null : e.newValue;
    if (!bruto) { recarregarSemGravar(); return; }
    var novo;
    try { novo = JSON.parse(bruto); } catch (x) { return; }
    C.lerComSessao(sessao, novo).then(function (dados) {
      sessao.registro = novo;
      renderSeguranca(); // a trava da digital pode ter sido ligada/desligada na outra aba
      if (temporizadorSalvar) return; // esta aba ainda vai gravar: grava por cima já com as fechaduras novas
      if (JSON.stringify(dados) === JSON.stringify(estado)) return;
      estado = A.prepararEstado(dados);
      renderTudo();
    }, recarregarSemGravar);
  });

  function avisoPinFraco(motivo) {
    return 'Esse PIN é fácil de adivinhar: ' + motivo.charAt(0).toLowerCase() + motivo.slice(1) + ' Escolha outro.';
  }

  /* Mostra o código de recuperação uma única vez (ele não fica gravado em lugar nenhum). */
  var codigoMostrado = '';
  function mostrarCodigo(codigo, introducao, origem) {
    codigoMostrado = codigo;
    $('codigo-intro').textContent = introducao;
    $('codigo-recuperacao').textContent = codigo;
    $('codigo-anotei').checked = false;
    $('codigo-ok').disabled = true;
    abrirDialogo($('dialogo-codigo'), origem || null);
    focar($('codigo-copiar'));
  }

  $('codigo-anotei').addEventListener('change', function (e) {
    $('codigo-ok').disabled = !e.target.checked;
  });
  $('codigo-ok').addEventListener('click', function () {
    codigoMostrado = '';
    $('codigo-recuperacao').textContent = '';
    fecharDialogo($('dialogo-codigo'));
  });
  // Esc não fecha antes de confirmar que o código foi guardado.
  $('dialogo-codigo').addEventListener('cancel', function (e) {
    if (!$('codigo-anotei').checked) e.preventDefault();
  });
  $('dialogo-codigo').addEventListener('close', function () {
    $('codigo-recuperacao').textContent = '';
  });

  $('codigo-copiar').addEventListener('click', function () {
    var codigo = codigoMostrado;
    function copiouManual() {
      var faixa = document.createRange();
      faixa.selectNodeContents($('codigo-recuperacao'));
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(faixa);
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      avisar(ok ? 'Código copiado. Cole num lugar seguro.' : 'Selecionei o código: copie com Ctrl+C.');
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(codigo).then(function () {
        avisar('Código copiado. Cole num lugar seguro.');
      }, copiouManual);
    } else {
      copiouManual();
    }
  });

  $('codigo-baixar').addEventListener('click', function () {
    baixarArquivo(
      'Painel da Vida — código de recuperação\r\n\r\n' + codigoMostrado + '\r\n\r\n' +
      'Se esquecer o PIN, abra o painel, toque em "Esqueci meu PIN" e digite este código.\r\n' +
      'Guarde este arquivo num lugar seguro e não mostre a ninguém.\r\n',
      'painel-da-vida-codigo-de-recuperacao.txt',
      'text/plain;charset=utf-8'
    );
  });

  function lerRegistroDoCofre() {
    var bruto = null;
    try { bruto = armazenamento.getItem(C.CHAVE_COFRE); } catch (e) { return null; }
    if (!bruto) return null;
    try {
      var r = JSON.parse(bruto);
      if (C.registroValido(r)) return r;
    } catch (e) { /* danificado */ }
    A.guardarCopia(armazenamento, C.CHAVE_COFRE + '.danificado', bruto);
    return null;
  }

  function lerTentativas() {
    try {
      var t = JSON.parse(armazenamento.getItem(C.CHAVE_TENTATIVAS) || 'null');
      return t && typeof t.falhas === 'number' ? t : { falhas: 0, ate: 0 };
    } catch (e) {
      return { falhas: 0, ate: 0 };
    }
  }

  function gravarTentativas(t) {
    try { armazenamento.setItem(C.CHAVE_TENTATIVAS, JSON.stringify(t)); } catch (e) { /* segue */ }
  }

  function mostrarEntrada() {
    document.body.classList.add('trancado');
    $('tela-entrada').hidden = false;
    $('conteudo').hidden = true; // só uma área principal visível por vez
    var registro = lerRegistroDoCofre();
    var criando = !registro;
    var trava = criando ? null : C.digitalDoRegistro(registro); // trava da digital ligada?
    var travaSemAmbiente = !!trava && !(D && D.ambienteOk());
    var legado = criando ? A.carregar(armazenamento, A.CHAVE) : null;
    var textoBotao = criando ? 'Criar acesso' : 'Entrar';
    $('grupo-pin-repetir').hidden = !criando;
    $('entrada-ajuda').hidden = criando;
    $('entrada-botao').textContent = textoBotao;
    $('entrada-pin').setAttribute('autocomplete', criando ? 'new-password' : 'current-password');
    $('entrada-explicacao').textContent = criando
      ? 'Primeira vez aqui: escolha um nome de usuário e um PIN de 4 a 6 números. Seus dados ficam criptografados neste navegador e só abrem com eles. ' +
        'O nome de usuário também é secreto (não fica gravado): use um que só você saiba. Depois aparece um código para recuperar o PIN se você esquecer.' +
        (legado && legado.situacao === 'ok' ? ' O que você já tinha anotado neste navegador vem junto.' : '')
      : travaSemAmbiente
        ? 'Este acesso tem a trava da digital, que só funciona pelo endereço do site (https) num navegador com digital ou Windows Hello. Abra o painel por lá ou use “Esqueci meu PIN” com o código de recuperação.'
        : trava
          ? 'Digite seu nome de usuário e o PIN. Depois confirme com a digital ou o Windows Hello deste aparelho.'
          : 'Digite seu nome de usuário e o PIN para abrir o painel.';
    focar($('entrada-usuario'));

    function ocupado(sim, texto) {
      $('entrada-botao').disabled = sim;
      $('entrada-botao').textContent = sim ? texto : textoBotao;
    }
    function falhar(msg) {
      $('entrada-erro').textContent = msg;
      $('entrada-pin').value = '';
      ocupado(false);
      focar($('entrada-pin'));
    }

    $('form-entrada').onsubmit = function (e) {
      e.preventDefault();
      var usuario = $('entrada-usuario').value;
      var pin = $('entrada-pin').value;
      $('entrada-erro').textContent = '';
      if (!C.usuarioValido(usuario)) { falhar('O nome de usuário precisa ter de 2 a 40 caracteres.'); focar($('entrada-usuario')); return; }
      if (!C.pinValido(pin)) { falhar('O PIN precisa ter de 4 a 6 números.'); return; }
      if (criando) {
        var fraco = C.motivoPinFraco(pin);
        if (fraco) { falhar(avisoPinFraco(fraco)); $('entrada-pin-repetir').value = ''; return; }
        if (pin !== $('entrada-pin-repetir').value) { falhar('Os dois PINs não são iguais.'); $('entrada-pin-repetir').value = ''; return; }
        var inicial = legado && legado.situacao === 'ok' ? legado.estado : A.estadoPadrao();
        ocupado(true, 'Criando…');
        C.criar(usuario, pin, inicial).then(function (r) {
          armazenamento.setItem(C.CHAVE_COFRE, JSON.stringify(r.registro));
          A.apagarTudo(armazenamento, A.CHAVE); // não deixa cópia em texto claro
          sessao = r.sessao;
          estado = inicial;
          $('entrada-pin').value = '';
          $('entrada-pin-repetir').value = '';
          iniciarPainel();
          mostrarCodigo(r.codigoRecuperacao, 'Acesso criado. Se um dia você esquecer o PIN, este código abre seus dados e deixa criar um PIN novo.');
        }).catch(function (erro) { falhar(erro.message || 'Não foi possível criar o acesso.'); });
        return;
      }
      var t = lerTentativas();
      var falta = t.ate - Date.now();
      if (falta > 0) { falhar('Muitas tentativas erradas. Espere ' + Math.ceil(falta / 1000) + ' s para tentar de novo.'); return; }
      // Com a trava ligada, a digital/Windows Hello vem primeiro: sem ela não dá nem para testar PINs.
      var daDigital = {};
      var segredo = !trava ? Promise.resolve(null)
        : D ? D.obter(trava) : Promise.reject(Object.assign(new Error('sem módulo'), { codigo: 'indisponivel' }));
      ocupado(true, trava ? 'Confirme a digital…' : 'Abrindo…');
      segredo.then(function (prf) {
        ocupado(true, 'Abrindo…');
        return C.abrir(registro, usuario, pin, prf);
      }, function (falha) {
        daDigital.falha = falha;
        throw daDigital;
      }).then(function (r) {
        gravarTentativas({ falhas: 0, ate: 0 });
        estado = A.prepararEstado(r.estado);
        $('entrada-pin').value = '';
        if (r.antigo) {
          // Cofre da versão 1: recria na versão 2 (com código de recuperação) e mostra o código.
          return C.criar(usuario, pin, JSON.parse(JSON.stringify(estado))).then(function (novo) {
            armazenamento.setItem(C.CHAVE_COFRE, JSON.stringify(novo.registro));
            sessao = novo.sessao;
            iniciarPainel();
            mostrarCodigo(novo.codigoRecuperacao, 'Novidade: agora existe um código de recuperação. Se um dia você esquecer o PIN, ele abre seus dados e deixa criar um PIN novo.');
          });
        }
        sessao = r.sessao;
        iniciarPainel();
        salvarAgora(); // regrava já no esquema novo, se houve migração
        if (C.pinFraco(pin)) {
          avisar('Seu PIN é fácil de adivinhar. Troque em Configurações → Segurança.', { duracao: 12000 });
        }
      }).catch(function (erro) {
        if (erro === daDigital) {
          // Cancelar ou falhar a digital não conta como PIN errado.
          var f = daDigital.falha;
          $('entrada-erro').textContent = mensagemDaDigital(f) + (f && f.codigo === 'cancelado'
            ? ' Se a chave deste aparelho foi apagada (por exemplo, ao formatar), use “Esqueci meu PIN” com o código de recuperação.'
            : f && f.codigo !== 'falhou' ? ' Você ainda pode entrar com “Esqueci meu PIN” e o código de recuperação.' : '');
          ocupado(false);
          focar($('entrada-botao'));
          return;
        }
        if (erro.codigo !== 'credenciais') { falhar(erro.message || 'Não foi possível abrir os dados.'); return; }
        var falhas = t.falhas + 1;
        var espera = C.esperaAposFalhas(falhas);
        gravarTentativas({ falhas: falhas, ate: espera ? Date.now() + espera : 0 });
        falhar('Usuário ou PIN incorretos.' + (espera ? ' Por segurança, espere ' + Math.round(espera / 1000) + ' s para tentar de novo.' : ''));
      });
    };

    // "Esqueci meu PIN": abre com o código de recuperação e define usuário + PIN novos.
    $('form-recuperar').onsubmit = function (e) {
      e.preventDefault();
      var erro = $('recuperar-erro');
      var codigo = $('recuperar-codigo').value;
      var usuario = $('recuperar-usuario').value;
      var pin = $('recuperar-pin').value;
      function falharRec(msg, campo) {
        erro.textContent = msg;
        $('recuperar-botao').disabled = false;
        $('recuperar-botao').textContent = 'Criar PIN novo e entrar';
        focar($(campo || 'recuperar-codigo'));
      }
      if (!registro) return;
      if (!C.normalizarCodigo(codigo)) { falharRec('O código tem 20 letras e números (4 blocos de 5).'); return; }
      if (!C.usuarioValido(usuario)) { falharRec('O nome de usuário precisa ter de 2 a 40 caracteres.', 'recuperar-usuario'); return; }
      if (!C.pinValido(pin)) { falharRec('O PIN novo precisa ter de 4 a 6 números.', 'recuperar-pin'); return; }
      var fraco = C.motivoPinFraco(pin);
      if (fraco) { falharRec(avisoPinFraco(fraco), 'recuperar-pin'); return; }
      if (pin !== $('recuperar-pin-repetir').value) { falharRec('Os dois PINs não são iguais.', 'recuperar-pin-repetir'); return; }
      var t = lerTentativas();
      var falta = t.ate - Date.now();
      if (falta > 0) { falharRec('Muitas tentativas erradas. Espere ' + Math.ceil(falta / 1000) + ' s para tentar de novo.'); return; }
      erro.textContent = '';
      $('recuperar-botao').disabled = true;
      $('recuperar-botao').textContent = 'Abrindo…';
      C.abrirComCodigo(registro, codigo).then(function (r) {
        gravarTentativas({ falhas: 0, ate: 0 });
        // A recuperação desliga a trava da digital (quem usa o código pode ter perdido o aparelho).
        return C.definirAcesso(r.sessao, usuario, pin, { digital: null }).then(function (novoRegistro) {
          if (trava && D) D.esquecer(trava.id);
          armazenamento.setItem(C.CHAVE_COFRE, JSON.stringify(novoRegistro));
          sessao = r.sessao;
          estado = A.prepararEstado(r.estado);
          ['recuperar-codigo', 'recuperar-usuario', 'recuperar-pin', 'recuperar-pin-repetir'].forEach(function (id) { $(id).value = ''; });
          $('entrada-ajuda').open = false;
          $('recuperar-botao').disabled = false;
          $('recuperar-botao').textContent = 'Criar PIN novo e entrar';
          iniciarPainel();
          salvarAgora();
          avisar('PIN novo criado. Da próxima vez, entre com o usuário e o PIN novos. O código de recuperação continua o mesmo.' +
            (trava ? ' A trava da digital foi desligada; se quiser, ligue de novo em Configurações → Segurança.' : ''), { duracao: 12000 });
        });
      }).catch(function (falha) {
        if (falha && falha.codigo === 'sem-recuperacao') {
          falharRec('Este acesso foi criado antes do código de recuperação existir, então não há código para ele. Se você tem um backup, apague tudo e importe o backup.');
          return;
        }
        if (!falha || falha.codigo !== 'credenciais') { falharRec((falha && falha.message) || 'Não foi possível abrir os dados.'); return; }
        var falhas = t.falhas + 1;
        var espera = C.esperaAposFalhas(falhas);
        gravarTentativas({ falhas: falhas, ate: espera ? Date.now() + espera : 0 });
        falharRec('Código de recuperação incorreto.' + (espera ? ' Por segurança, espere ' + Math.round(espera / 1000) + ' s para tentar de novo.' : ''));
      });
    };
  }

  $('entrada-apagar').addEventListener('click', function (e) {
    $('apagar-passo-1').hidden = false;
    $('apagar-passo-2').hidden = true;
    $('apagar-confirmacao').value = '';
    $('apagar-confirmar').disabled = true;
    abrirDialogo($('dialogo-apagar'), e.currentTarget);
  });

  /* ================================================================== */
  /* Extensões: clima, lembretes, basquete e assistente (painel-*.js)    */
  /* ================================================================== */

  /*
   * Os cartões novos ficam em arquivos próprios, que se registram em PDV.extras antes
   * deste arquivo. Cada um recebe só estas funções (o estado não fica exposto na página).
   */
  function chamarExtras(gancho) {
    var lista = Array.isArray(PDV.extras) ? PDV.extras : [];
    lista.forEach(function (x) {
      if (!x || typeof x[gancho] !== 'function') return;
      try { x[gancho](); } catch (e) { if (window.console) console.error(e); }
    });
  }

  function resumoDoTreino() {
    var t = EX.montarTreino(N.diaDaSemana(hoje), estado.progressao.nivel, estado.config.opcaoSabado);
    return (t.subtitulo ? t.titulo + ': ' + t.subtitulo.toLowerCase() : t.titulo) +
      ', cerca de ' + t.duracaoMin + ' min' + (estado.treinos[hoje] ? ', já feito hoje' : ', ainda não feito');
  }

  var apiDosExtras = {
    estado: function () { return estado; },
    hoje: function () { return hoje; },
    agora: agora,
    aberto: function () { return !modoCofre || !!sessao; },
    armazenamento: armazenamento,
    persistir: persistir,
    avisar: avisar,
    el: el,
    icone: icone,
    botao: botao,
    limpar: limpar,
    focar: focar,
    plural: plural,
    renderTudo: renderTudo,
    mudarAgua: mudarAgua,
    resumoDoTreino: resumoDoTreino,
    fecharMenu: fecharMenu,
    menosMovimento: prefereMenosMovimento,
    somLigado: function () { return !!estado.config.som; }
  };
  (Array.isArray(PDV.extras) ? PDV.extras : []).forEach(function (x) {
    if (!x || typeof x.preparar !== 'function') return;
    try { x.preparar(apiDosExtras); } catch (e) { if (window.console) console.error(e); }
  });

  var painelIniciado = false;
  function iniciarPainel() {
    document.body.classList.remove('trancado');
    $('tela-entrada').hidden = true;
    $('conteudo').hidden = false;
    hoje = N.chaveDoDia(agora());
    aplicarTema();
    podarDados();
    aplicarVirada();
    renderTudo();
    if (painelIniciado) return;
    painelIniciado = true;
    if (PDV.globo) PDV.globo.iniciar($('globo'));
    iniciarVigiaDeBloqueio();
  }

  if (modoCofre) mostrarEntrada();
  else iniciarPainel();
})();
