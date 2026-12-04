/*
 * Painel da Vida — armazenamento local, migração de esquema e backup.
 *
 * Os dados pessoais ficam SÓ no navegador (localStorage, chave "painel.v1").
 * Nada disso vai para o repositório. Toda leitura e escrita passa por try/catch:
 * o navegador pode bloquear o armazenamento (cota cheia, modo privado, política
 * da empresa) e o painel não pode quebrar por causa disso.
 *
 * Como evoluir o esquema no futuro:
 *   1. aumente VERSAO_ESQUEMA (ex.: 2);
 *   2. acrescente MIGRACOES[1] = function (dados) { ...devolve os dados no formato 2... };
 *   3. ajuste normalizar() para os campos novos.
 * Quem abrir o site com dados antigos terá tudo migrado automaticamente, passo a passo.
 */
(function (raiz, fabrica) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrica(require('./nucleo.js'));
  } else {
    raiz.PDV = raiz.PDV || {};
    raiz.PDV.armazenamento = fabrica(raiz.PDV.nucleo);
  }
})(typeof self !== 'undefined' ? self : this, function (N) {
  'use strict';

  var CHAVE = 'painel.v1';
  var VERSAO_ESQUEMA = 4;
  var APP_ID = 'painel-da-vida';
  var TAMANHO_MAXIMO_BACKUP = 5 * 1024 * 1024; // 5 MB
  var SUFIXOS_DE_COPIA = ['.antes-da-importacao', '.copia-corrompida'];

  var LIMITES = {
    nome: 40, frase: 200, prioridade: 120, tarefa: 300, habito: 60, meta: 120,
    diario: 5000, titulo: 300, fonte: 80, resumo: 400, data: 80, notaTitulo: 80, nota: 10000
  };
  var TIPOS_DE_DATA = ['aniversario', 'lembrete', 'evento'];
  var BLOQUEIOS = [1, 5, 10, 30, 60];
  var REPETICOES = ['diario', 'uteis', 'semana', 'uma-vez'];
  var ESTILOS_IA = ['equilibrado', 'curto', 'detalhado', 'animado'];
  var HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

  function lembretesPadrao() {
    return { itens: [], resumo: { ligado: false, hora: '08:00' }, avisados: {}, feitos: {} };
  }
  function basquetePadrao() {
    return { time: null, trocas: {}, quiz: {}, arremesso: { recorde: 0, dias: {} } };
  }
  /*
   * "provedor" é a IA usada primeiro. Cada serviço tem a sua chave e o seu modelo; com
   * "trocar" ligado e as duas chaves salvas, quando uma falha (limite, chave, fora do ar)
   * a outra responde.
   */
  function assistentePadrao() {
    return {
      provedor: 'groq', chaves: { groq: '', gemini: '' }, modelos: { groq: '', gemini: '' }, trocar: true,
      estilo: 'equilibrado', compartilharDia: true, lerDiario: false, memorias: [], conversa: []
    };
  }

  function estadoPadrao() {
    return {
      versaoEsquema: VERSAO_ESQUEMA,
      config: { nome: 'Luca', tema: 'claro', som: true, opcaoSabado: 'livre', bloqueioMin: 10 },
      foco: {},
      tarefas: [],
      habitos: [],
      treinos: {},
      progressao: { nivel: 'iniciante', faceisSeguidos: 0 },
      ideias: { feitas: {}, trocas: {} },
      noticias: { lidas: {}, salvas: [] },
      diario: {},
      metas: [],
      datas: [],
      notas: [],
      agua: { meta: 8, dias: {} },
      lembretes: lembretesPadrao(),
      basquete: basquetePadrao(),
      assistente: assistentePadrao()
    };
  }

  /* ---------------------------- utilidades ---------------------------- */

  function ehObjeto(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }
  function obj(v) {
    return ehObjeto(v) ? v : {};
  }
  function arr(v) {
    return Array.isArray(v) ? v : [];
  }
  /** Texto livre (mantém quebras de linha), cortado no limite. */
  function txt(v, max) {
    return typeof v === 'string' ? v.slice(0, max) : '';
  }
  function dataOuNull(v) {
    return N.chaveValida(v) ? v : null;
  }
  function numeroOuNull(v) {
    return typeof v === 'number' && isFinite(v) ? v : null;
  }
  function inteiro(v, min, max, padrao) {
    var n = Math.round(Number(v));
    return isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
  }
  function cadaChave(o, fn) {
    if (!ehObjeto(o)) return;
    Object.keys(o).forEach(function (k) { fn(k, o[k]); });
  }
  function idValido(v, prefixo, vistos) {
    var id = typeof v === 'string' && /^[\w-]{1,64}$/.test(v) && !vistos[v] ? v : N.gerarId(prefixo);
    vistos[id] = true;
    return id;
  }
  function normalizarProgressao(p) {
    p = obj(p);
    return {
      nivel: N.NIVEIS.indexOf(p.nivel) >= 0 ? p.nivel : 'iniciante',
      faceisSeguidos: inteiro(p.faceisSeguidos, 0, 1, 0)
    };
  }

  /* ---------------------------- normalização ---------------------------- */

  /**
   * Recebe dados do esquema atual (vindos do localStorage ou de um backup) e devolve
   * um estado limpo: tipos corretos, datas válidas, textos com tamanho máximo.
   * Itens inválidos são descartados e contados em relatorio.ignorados.
   */
  function normalizar(bruto, relatorio) {
    var rel = relatorio || { ignorados: 0 };
    if (typeof rel.ignorados !== 'number') rel.ignorados = 0;
    function ignorar() { rel.ignorados += 1; }

    var d = obj(bruto);
    var e = estadoPadrao();

    // Configurações
    var c = obj(d.config);
    e.config.nome = N.limparTextoCurto(c.nome, LIMITES.nome) || 'Luca';
    e.config.tema = c.tema === 'escuro' ? 'escuro' : 'claro';
    e.config.som = c.som !== false;
    e.config.opcaoSabado = c.opcaoSabado === 'basquete' ? 'basquete' : 'livre';
    e.config.bloqueioMin = BLOQUEIOS.indexOf(c.bloqueioMin) >= 0 ? c.bloqueioMin : 10;

    // Foco do dia
    cadaChave(d.foco, function (dia, valor) {
      if (!N.chaveValida(dia) || !ehObjeto(valor)) return ignorar();
      var prioridades = arr(valor.prioridades).slice(0, 3).map(function (p) {
        p = obj(p);
        return { texto: N.limparTextoCurto(p.texto, LIMITES.prioridade), feita: p.feita === true };
      });
      while (prioridades.length < 3) prioridades.push({ texto: '', feita: false });
      e.foco[dia] = { frase: N.limparTextoCurto(valor.frase, LIMITES.frase), prioridades: prioridades };
    });

    // Tarefas
    var idsTarefas = {};
    arr(d.tarefas).forEach(function (t) {
      if (!ehObjeto(t)) return ignorar();
      var texto = N.limparTextoCurto(t.texto, LIMITES.tarefa);
      if (!texto || N.COLUNAS.indexOf(t.coluna) < 0) return ignorar();
      var tarefa = {
        id: idValido(t.id, 't', idsTarefas),
        texto: texto,
        coluna: t.coluna,
        criadaEm: dataOuNull(t.criadaEm),
        dia: dataOuNull(t.dia),
        data: dataOuNull(t.data),
        concluidaEm: dataOuNull(t.concluidaEm),
        origem: t.origem === 'hoje' || t.origem === 'planejo' ? t.origem : null,
        veioDoPlano: t.veioDoPlano === true
      };
      if (tarefa.coluna === 'fiz') {
        tarefa.concluidaEm = tarefa.concluidaEm || tarefa.dia || tarefa.criadaEm;
        if (!tarefa.concluidaEm) return ignorar();
      } else {
        tarefa.concluidaEm = null;
      }
      if (tarefa.coluna === 'hoje' && !tarefa.dia) tarefa.dia = tarefa.criadaEm;
      e.tarefas.push(tarefa);
    });

    // Hábitos
    var idsHabitos = {};
    arr(d.habitos).forEach(function (h) {
      if (!ehObjeto(h)) return ignorar();
      var nome = N.limparTextoCurto(h.nome, LIMITES.habito);
      if (!nome) return ignorar();
      var marcas = {};
      cadaChave(h.marcas, function (dia, v) {
        if (N.chaveValida(dia) && v === true) marcas[dia] = true;
      });
      e.habitos.push({ id: idValido(h.id, 'h', idsHabitos), nome: nome, criadoEm: dataOuNull(h.criadoEm), marcas: marcas });
    });
    if (e.habitos.length > 50) e.habitos = e.habitos.slice(0, 50);

    // Treinos e progressão
    cadaChave(d.treinos, function (dia, r) {
      if (!N.chaveValida(dia) || !ehObjeto(r)) return ignorar();
      e.treinos[dia] = {
        tipo: N.limparTextoCurto(r.tipo, 40) || 'treino',
        titulo: N.limparTextoCurto(r.titulo, 80),
        nivel: N.NIVEIS.indexOf(r.nivel) >= 0 ? r.nivel : 'iniciante',
        avaliacao: N.AVALIACOES.indexOf(r.avaliacao) >= 0 ? r.avaliacao : null,
        progressaoAntes: ehObjeto(r.progressaoAntes) ? normalizarProgressao(r.progressaoAntes) : null
      };
    });
    e.progressao = normalizarProgressao(d.progressao);

    // Ideias
    var ideias = obj(d.ideias);
    cadaChave(ideias.feitas, function (dia, v) {
      if (!N.chaveValida(dia)) return ignorar();
      var lista = (Array.isArray(v) ? v : [v]).filter(function (x, i, todos) {
        return typeof x === 'string' && /^[\w-]{1,40}$/.test(x) && todos.indexOf(x) === i;
      });
      if (lista.length) e.ideias.feitas[dia] = lista.slice(0, 20);
    });
    cadaChave(ideias.trocas, function (dia, v) {
      var n = Math.floor(Number(v));
      if (!N.chaveValida(dia) || !isFinite(n) || n < 0) return ignorar();
      if (n > 0) e.ideias.trocas[dia] = Math.min(n, 999);
    });

    // Notícias lidas e salvas
    var noticias = obj(d.noticias);
    cadaChave(noticias.lidas, function (link, dia) {
      if (N.urlSegura(link) === link && N.chaveValida(dia)) e.noticias.lidas[link] = dia;
    });
    arr(noticias.salvas).forEach(function (n) {
      if (!ehObjeto(n)) return ignorar();
      var link = N.urlSegura(n.link);
      var titulo = N.limparTextoCurto(n.titulo, LIMITES.titulo);
      if (!link || !titulo) return ignorar();
      e.noticias.salvas.push({
        titulo: titulo,
        link: link,
        fonte: N.limparTextoCurto(n.fonte, LIMITES.fonte),
        categoria: N.limparTextoCurto(n.categoria, 30),
        idioma: n.idioma === 'en' ? 'en' : 'pt',
        data: numeroOuNull(n.data),
        resumo: N.limparTextoCurto(n.resumo, LIMITES.resumo),
        salvaEm: dataOuNull(n.salvaEm)
      });
    });
    if (e.noticias.salvas.length > 200) e.noticias.salvas = e.noticias.salvas.slice(0, 200);

    // Diário
    cadaChave(d.diario, function (dia, v) {
      if (!N.chaveValida(dia) || !ehObjeto(v)) return ignorar();
      var aprendi = txt(v.aprendi, LIMITES.diario);
      var nota = txt(v.nota, LIMITES.diario);
      var humor = inteiro(v.humor, 0, 5, 0);
      if (aprendi.trim() || nota.trim() || humor) e.diario[dia] = { aprendi: aprendi, nota: nota, humor: humor || null };
    });

    // Metas
    var idsMetas = {};
    arr(d.metas).forEach(function (m) {
      if (!ehObjeto(m)) return ignorar();
      var titulo = N.limparTextoCurto(m.titulo, LIMITES.meta);
      if (!titulo) return ignorar();
      e.metas.push({
        id: idValido(m.id, 'm', idsMetas),
        titulo: titulo,
        progresso: inteiro(m.progresso, 0, 100, 0),
        criadaEm: dataOuNull(m.criadaEm)
      });
    });
    if (e.metas.length > 50) e.metas = e.metas.slice(0, 50);

    // Datas importantes (aniversários, lembretes)
    var idsDatas = {};
    arr(d.datas).forEach(function (x) {
      if (!ehObjeto(x)) return ignorar();
      var titulo = N.limparTextoCurto(x.titulo, LIMITES.data);
      if (!titulo || !N.chaveValida(x.data)) return ignorar();
      e.datas.push({
        id: idValido(x.id, 'd', idsDatas),
        titulo: titulo,
        data: x.data,
        tipo: TIPOS_DE_DATA.indexOf(x.tipo) >= 0 ? x.tipo : 'lembrete',
        anual: x.anual === true
      });
    });
    if (e.datas.length > 500) e.datas = e.datas.slice(0, 500);

    // Anotações
    var idsNotas = {};
    arr(d.notas).forEach(function (x) {
      if (!ehObjeto(x)) return ignorar();
      var titulo = N.limparTextoCurto(x.titulo, LIMITES.notaTitulo);
      var texto = txt(x.texto, LIMITES.nota);
      if (!titulo && !texto.trim()) return ignorar();
      e.notas.push({
        id: idValido(x.id, 'n', idsNotas),
        titulo: titulo,
        texto: texto,
        fixada: x.fixada === true,
        atualizadaEm: numeroOuNull(x.atualizadaEm) || 0
      });
    });
    if (e.notas.length > 300) e.notas = e.notas.slice(0, 300);

    // Água
    var agua = obj(d.agua);
    e.agua.meta = inteiro(agua.meta, 1, 20, 8);
    cadaChave(agua.dias, function (dia, v) {
      var n = inteiro(v, 0, 30, 0);
      if (!N.chaveValida(dia)) return ignorar();
      if (n > 0) e.agua.dias[dia] = n;
    });

    normalizarLembretes(obj(d.lembretes), e.lembretes, ignorar);
    normalizarBasquete(obj(d.basquete), e.basquete, ignorar);
    normalizarAssistente(obj(d.assistente), e.assistente, ignorar);

    return e;
  }

  /** Lista de ids por dia ({ "AAAA-MM-DD": ["id", ...] }), usada para avisados e feitos. */
  function idsPorDia(origem, destino) {
    cadaChave(origem, function (dia, lista) {
      if (!N.chaveValida(dia) || !Array.isArray(lista)) return;
      var ids = lista.filter(function (x, i, todos) {
        return typeof x === 'string' && /^[\w-]{1,64}$/.test(x) && todos.indexOf(x) === i;
      }).slice(0, 120);
      if (ids.length) destino[dia] = ids;
    });
  }

  function normalizarLembretes(l, e, ignorar) {
    var ids = {};
    arr(l.itens).forEach(function (x) {
      if (!ehObjeto(x)) return ignorar();
      var texto = N.limparTextoCurto(x.texto, 120);
      var repetir = REPETICOES.indexOf(x.repetir) >= 0 ? x.repetir : 'diario';
      if (!texto || !HORA.test(x.hora)) return ignorar();
      if (repetir === 'uma-vez' && !N.chaveValida(x.data)) return ignorar();
      e.itens.push({
        id: idValido(x.id, 'l', ids),
        texto: texto,
        hora: x.hora,
        repetir: repetir,
        diaSemana: repetir === 'semana' ? inteiro(x.diaSemana, 0, 6, 1) : null,
        data: repetir === 'uma-vez' ? x.data : null
      });
    });
    if (e.itens.length > 100) e.itens = e.itens.slice(0, 100);
    var r = obj(l.resumo);
    e.resumo = { ligado: r.ligado === true, hora: HORA.test(r.hora) ? r.hora : '08:00' };
    idsPorDia(l.avisados, e.avisados);
    idsPorDia(l.feitos, e.feitos);
  }

  function normalizarBasquete(b, e, ignorar) {
    e.time = typeof b.time === 'string' && /^[A-Z]{2,4}$/.test(b.time) ? b.time : null;
    cadaChave(b.trocas, function (dia, v) {
      var n = inteiro(v, 0, 999, 0);
      if (!N.chaveValida(dia)) return ignorar();
      if (n > 0) e.trocas[dia] = n;
    });
    cadaChave(b.quiz, function (dia, v) {
      if (!N.chaveValida(dia) || !Array.isArray(v)) return ignorar();
      e.quiz[dia] = v.slice(0, 5).map(function (x) { return inteiro(x, -1, 3, -1); });
    });
    var a = obj(b.arremesso);
    e.arremesso.recorde = inteiro(a.recorde, 0, 60, 0);
    cadaChave(a.dias, function (dia, v) {
      if (!N.chaveValida(dia)) return ignorar();
      var n = inteiro(v, 0, 60, 0);
      e.arremesso.dias[dia] = n;
      if (n > e.arremesso.recorde) e.arremesso.recorde = n;
    });
  }

  function chaveDaIa(v) {
    return typeof v === 'string' && /^[\w.-]{20,200}$/.test(v) ? v : '';
  }
  function modeloDaIa(v) {
    return typeof v === 'string' && /^[\w.\/:-]{1,100}$/.test(v) ? v : '';
  }

  function normalizarAssistente(a, e, ignorar) {
    e.provedor = a.provedor === 'gemini' ? 'gemini' : 'groq';
    var chaves = obj(a.chaves);
    var modelos = obj(a.modelos);
    ['groq', 'gemini'].forEach(function (p) {
      e.chaves[p] = chaveDaIa(chaves[p]);
      e.modelos[p] = e.chaves[p] ? modeloDaIa(modelos[p]) : '';
    });
    // A IA usada primeiro precisa ter chave; se só a outra tem, ela passa a ser a primeira.
    var outro = e.provedor === 'groq' ? 'gemini' : 'groq';
    if (!e.chaves[e.provedor] && e.chaves[outro]) e.provedor = outro;
    e.trocar = a.trocar !== false;
    e.estilo = ESTILOS_IA.indexOf(a.estilo) >= 0 ? a.estilo : 'equilibrado';
    e.compartilharDia = a.compartilharDia !== false;
    e.lerDiario = a.lerDiario === true;
    var ids = {};
    arr(a.memorias).forEach(function (m) {
      if (!ehObjeto(m)) return ignorar();
      var texto = N.limparTextoCurto(m.texto, 200);
      if (!texto) return ignorar();
      e.memorias.push({ id: idValido(m.id, 'mem', ids), texto: texto, criadaEm: dataOuNull(m.criadaEm) });
    });
    if (e.memorias.length > 80) e.memorias = e.memorias.slice(-80);
    arr(a.conversa).forEach(function (m) {
      if (!ehObjeto(m) || (m.papel !== 'eu' && m.papel !== 'ia')) return ignorar();
      var texto = txt(m.texto, 8000);
      if (!texto.trim()) return ignorar();
      e.conversa.push({ papel: m.papel, texto: texto, em: numeroOuNull(m.em) });
    });
    if (e.conversa.length > 40) e.conversa = e.conversa.slice(-40);
  }

  /* ---------------------------- migração ---------------------------- */

  /*
   * Cada função leva os dados do esquema N para o N+1.
   * 0 -> 1: dados sem "versaoEsquema" (gravados antes de existir versão). Os campos
   * já têm os nomes do esquema 1; basta marcar a versão e deixar normalizar() limpar.
   */
  var MIGRACOES = {
    0: function (dados) {
      return Object.assign({}, dados, { versaoEsquema: 1 });
    },
    // 1 -> 2: chegam datas importantes, anotações, água, humor e tempo de bloqueio.
    1: function (dados) {
      var novo = Object.assign({}, dados);
      if (!Array.isArray(novo.datas)) novo.datas = [];
      if (!Array.isArray(novo.notas)) novo.notas = [];
      if (!ehObjeto(novo.agua)) novo.agua = { meta: 8, dias: {} };
      novo.config = Object.assign({ bloqueioMin: 10 }, obj(novo.config));
      return novo;
    },
    // 2 -> 3: chegam lembretes com hora, basquete (quiz, arremesso, time) e a assistente com IA.
    2: function (dados) {
      var novo = Object.assign({}, dados);
      if (!ehObjeto(novo.lembretes)) novo.lembretes = lembretesPadrao();
      if (!ehObjeto(novo.basquete)) novo.basquete = basquetePadrao();
      if (!ehObjeto(novo.assistente)) novo.assistente = assistentePadrao();
      return novo;
    },
    // 3 -> 4: a assistente passa a guardar uma chave (e um modelo) por serviço, para trocar
    // sozinha quando uma estourar o limite. A chave antiga vira a chave do serviço que estava escolhido.
    3: function (dados) {
      var novo = Object.assign({}, dados);
      var a = obj(novo.assistente);
      if (!ehObjeto(a.chaves)) {
        var prov = a.provedor === 'gemini' ? 'gemini' : 'groq';
        var chaves = { groq: '', gemini: '' };
        var modelos = { groq: '', gemini: '' };
        chaves[prov] = typeof a.chave === 'string' ? a.chave : '';
        modelos[prov] = typeof a.modelo === 'string' ? a.modelo : '';
        a = Object.assign({}, a, { provedor: prov, chaves: chaves, modelos: modelos });
        delete a.chave;
        delete a.modelo;
      }
      novo.assistente = a;
      return novo;
    }
  };

  function erro(mensagem, codigo) {
    var e = new Error(mensagem);
    e.codigo = codigo;
    return e;
  }

  /**
   * Aplica as migrações em sequência até a versão alvo.
   * opcoes.migracoes / opcoes.versaoAlvo existem para os testes simularem versões futuras.
   */
  function migrar(dados, opcoes) {
    opcoes = opcoes || {};
    var alvo = typeof opcoes.versaoAlvo === 'number' ? opcoes.versaoAlvo : VERSAO_ESQUEMA;
    var tabela = opcoes.migracoes || MIGRACOES;
    if (!ehObjeto(dados)) throw erro('Os dados não estão no formato esperado.', 'formato');
    var versao = dados.versaoEsquema === undefined ? 0 : dados.versaoEsquema;
    if (typeof versao !== 'number' || !isFinite(versao) || versao < 0 || Math.floor(versao) !== versao) {
      throw erro('Número de versão dos dados inválido.', 'formato');
    }
    if (versao > alvo) {
      throw erro('Estes dados vieram de uma versão mais nova do Painel (esquema ' + versao +
        '). Atualize o site antes de usá-los.', 'versao-futura');
    }
    var atual = dados;
    while (versao < alvo) {
      var passo = tabela[versao];
      if (typeof passo !== 'function') {
        throw erro('Falta a migração do esquema ' + versao + ' para o ' + (versao + 1) + '.', 'migracao');
      }
      atual = passo(atual);
      if (!ehObjeto(atual)) throw erro('A migração do esquema ' + versao + ' devolveu dados inválidos.', 'migracao');
      versao += 1;
      atual = Object.assign({}, atual, { versaoEsquema: versao });
    }
    return atual;
  }

  /** Migra e normaliza: é o caminho usado ao carregar e ao importar. */
  function prepararEstado(dados, relatorio) {
    return normalizar(migrar(dados), relatorio);
  }

  /* ---------------------------- localStorage ---------------------------- */

  /**
   * Carrega o estado. Nunca lança erro. "situacao" pode ser:
   *  novo | ok | indisponivel | corrompido | versao-futura
   */
  function carregar(armazenamento, chave) {
    chave = chave || CHAVE;
    var bruto = null;
    try {
      bruto = armazenamento.getItem(chave);
    } catch (e) {
      return { estado: estadoPadrao(), situacao: 'indisponivel' };
    }
    if (bruto === null || bruto === undefined) {
      return { estado: estadoPadrao(), situacao: 'novo' };
    }
    var dados;
    try {
      dados = JSON.parse(bruto);
    } catch (e) {
      guardarCopia(armazenamento, chave + '.copia-corrompida', bruto);
      return { estado: estadoPadrao(), situacao: 'corrompido' };
    }
    try {
      var rel = { ignorados: 0 };
      var estado = prepararEstado(dados, rel);
      return { estado: estado, situacao: 'ok', ignorados: rel.ignorados };
    } catch (e) {
      if (e.codigo === 'versao-futura') {
        // Não sobrescreve dados de uma versão mais nova: o app fica sem gravar.
        return { estado: estadoPadrao(), situacao: 'versao-futura', bloquearGravacao: true, mensagem: e.message };
      }
      guardarCopia(armazenamento, chave + '.copia-corrompida', bruto);
      return { estado: estadoPadrao(), situacao: 'corrompido' };
    }
  }

  function guardarCopia(armazenamento, chave, valor) {
    try {
      armazenamento.setItem(chave, valor);
      return true;
    } catch (e) {
      return false;
    }
  }

  function salvar(armazenamento, estado, chave) {
    try {
      armazenamento.setItem(chave || CHAVE, JSON.stringify(estado));
      return true;
    } catch (e) {
      return false;
    }
  }

  /** Remove os dados e as cópias de segurança. Devolve true se deu certo. */
  function apagarTudo(armazenamento, chave) {
    chave = chave || CHAVE;
    try {
      armazenamento.removeItem(chave);
      SUFIXOS_DE_COPIA.forEach(function (s) { armazenamento.removeItem(chave + s); });
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------------------------- backup ---------------------------- */

  function criarBackup(estado, agoraMs) {
    return {
      app: APP_ID,
      formatoBackup: 1,
      exportadoEm: agoraMs,
      versaoEsquema: estado.versaoEsquema,
      dados: estado
    };
  }

  function nomeDoArquivoDeBackup(hoje) {
    return 'painel-da-vida-backup-' + hoje + '.json';
  }

  function resumoDosDados(e) {
    var ideiasFeitas = 0;
    Object.keys(e.ideias.feitas).forEach(function (k) { ideiasFeitas += e.ideias.feitas[k].length; });
    return {
      tarefas: e.tarefas.length,
      habitos: e.habitos.length,
      treinos: Object.keys(e.treinos).length,
      diasDeDiario: Object.keys(e.diario).length,
      metas: e.metas.length,
      ideiasFeitas: ideiasFeitas,
      noticiasSalvas: e.noticias.salvas.length,
      datas: e.datas.length,
      notas: e.notas.length,
      lembretes: e.lembretes.itens.length,
      memoriasDaAssistente: e.assistente.memorias.length
    };
  }

  function falha(mensagem) {
    return { ok: false, erro: mensagem };
  }

  /**
   * Valida o texto de um arquivo de backup ANTES de importar.
   * Devolve { ok: true, estado, resumo, ignorados, exportadoEm } ou { ok: false, erro }.
   */
  function validarBackup(texto) {
    if (typeof texto !== 'string' || !texto.trim()) return falha('O arquivo está vazio.');
    if (texto.length > TAMANHO_MAXIMO_BACKUP) {
      return falha('O arquivo é grande demais para ser um backup do Painel (limite de 5 MB).');
    }
    var conteudo;
    try {
      conteudo = JSON.parse(texto);
    } catch (e) {
      return falha('O arquivo não é um JSON válido.');
    }
    if (!ehObjeto(conteudo) || conteudo.app !== APP_ID) {
      return falha('Este arquivo não é um backup do Painel da Vida.');
    }
    if (!ehObjeto(conteudo.dados)) return falha('O backup não tem a parte de dados.');
    var d = conteudo.dados;
    var danificadas = [];
    ['tarefas', 'habitos', 'metas', 'datas', 'notas'].forEach(function (k) {
      if (d[k] !== undefined && !Array.isArray(d[k])) danificadas.push(k);
    });
    ['config', 'foco', 'treinos', 'progressao', 'ideias', 'noticias', 'diario', 'agua', 'lembretes', 'basquete', 'assistente'].forEach(function (k) {
      if (d[k] !== undefined && !ehObjeto(d[k])) danificadas.push(k);
    });
    if (danificadas.length) {
      return falha('O backup tem partes danificadas: ' + danificadas.join(', ') + '.');
    }
    var rel = { ignorados: 0 };
    var estado;
    try {
      estado = prepararEstado(d, rel);
    } catch (e) {
      return falha(e.message);
    }
    return {
      ok: true,
      estado: estado,
      resumo: resumoDosDados(estado),
      ignorados: rel.ignorados,
      exportadoEm: numeroOuNull(conteudo.exportadoEm)
    };
  }

  return {
    CHAVE: CHAVE,
    VERSAO_ESQUEMA: VERSAO_ESQUEMA,
    APP_ID: APP_ID,
    TAMANHO_MAXIMO_BACKUP: TAMANHO_MAXIMO_BACKUP,
    estadoPadrao: estadoPadrao,
    normalizar: normalizar,
    MIGRACOES: MIGRACOES,
    migrar: migrar,
    prepararEstado: prepararEstado,
    carregar: carregar,
    salvar: salvar,
    guardarCopia: guardarCopia,
    apagarTudo: apagarTudo,
    criarBackup: criarBackup,
    nomeDoArquivoDeBackup: nomeDoArquivoDeBackup,
    resumoDosDados: resumoDosDados,
    validarBackup: validarBackup
  };
});
