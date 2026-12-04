/*
 * Painel da Vida — assistente com IA (só a lógica; a conversa na tela fica em painel-ia.js).
 *
 * Fala direto do navegador com o Groq e/ou o Gemini, usando as SUAS chaves. Com as duas salvas,
 * quando uma falha (limite do plano grátis, chave recusada, fora do ar) a outra responde.
 * As chaves e a memória ficam no cofre criptografado. O que vai para a API em cada mensagem:
 * suas instruções, a memória, um resumo do dia (se você deixar) e as últimas mensagens.
 *
 * A IA aprende com marcas no fim da resposta, que o painel tira do texto:
 *   [[lembrar: fato curto]]            -> vai para a memória (você vê e pode apagar)
 *   [[tarefa: texto]]                  -> botão para criar a tarefa (só com o seu clique)
 *   [[lembrete: 20:00 | texto]]        -> botão para criar o lembrete
 *   [[data: 2026-12-25 | título]]      -> botão para marcar no calendário
 *   [[meta: texto]] / [[habito: nome]] -> botões para criar meta ou hábito
 */
(function (raiz, fabrica) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrica(require('./nucleo.js'));
  } else {
    raiz.PDV = raiz.PDV || {};
    raiz.PDV.assistente = fabrica(raiz.PDV.nucleo);
  }
})(typeof self !== 'undefined' ? self : this, function (N) {
  'use strict';

  var PROVEDORES = {
    groq: {
      nome: 'Groq',
      curto: 'Groq',
      host: 'https://api.groq.com',
      linkChave: 'https://console.groq.com/keys',
      preferidos: ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant']
    },
    gemini: {
      nome: 'Gemini (Google)',
      curto: 'Gemini',
      host: 'https://generativelanguage.googleapis.com',
      linkChave: 'https://aistudio.google.com/apikey',
      preferidos: ['gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash']
    }
  };

  var ESTILOS = {
    equilibrado: 'de um jeito claro e amigável, sem enrolar',
    curto: 'bem curto e direto: no máximo 4 frases, a não ser que peçam mais',
    detalhado: 'explicando com calma, passo a passo e com exemplos',
    animado: 'animado e motivador, como um parceiro de treino, sem exagerar'
  };

  var LIMITE_MEMORIAS = 80;
  var LIMITE_MEMORIA = 200;
  var LIMITE_CONVERSA = 40;
  var MENSAGENS_ENVIADAS = 12;

  function provedorValido(p) {
    return Object.prototype.hasOwnProperty.call(PROVEDORES, p);
  }

  function nomeCurto(p) {
    return PROVEDORES[p] ? PROVEDORES[p].curto : 'serviço';
  }

  /** Confere o formato da chave colada (sem espaços, tamanho razoável). Devolve um aviso ou ''. */
  function conferirChave(provedor, chave) {
    var c = typeof chave === 'string' ? chave.trim() : '';
    if (!c) return 'Cole a chave da API.';
    if (!/^[\w.-]{20,200}$/.test(c)) return 'Essa chave tem um formato estranho: confira se colou só a chave, inteira.';
    if (provedor === 'groq' && c.indexOf('gsk_') !== 0) return 'Chaves do Groq costumam começar com "gsk_". Confira se é a chave certa.';
    // O AI Studio passou a criar chaves que começam com "AQ."; as antigas começam com "AIza".
    if (provedor === 'gemini' && !/^(AQ\.|AIza)/.test(c)) return 'Chaves do Gemini costumam começar com "AQ." ou "AIza". Confira se é a chave certa.';
    return '';
  }

  /* ---------------------------- duas chaves: a outra responde ---------------------------- */

  var OUTRO = { groq: 'gemini', gemini: 'groq' };

  function outroProvedor(p) {
    return OUTRO[p] || 'gemini';
  }

  /** O serviço tem chave e modelo salvos? */
  function prontoPara(a, p) {
    return !!(a && a.chaves && a.modelos && a.chaves[p] && a.modelos[p]);
  }

  /**
   * Em que ordem tentar: a IA escolhida primeiro e, com a troca ligada, a outra (só as que
   * têm chave). "descanso" = { groq: atéMs, gemini: atéMs }: quem falhou há pouco (limite,
   * fora do ar) vai para o fim da fila até o descanso acabar, para não esperar uma falha certa.
   */
  function ordemDeTentativa(a, descanso, agoraMs) {
    var principal = provedorValido(a && a.provedor) ? a.provedor : 'groq';
    var lista = [principal, outroProvedor(principal)].filter(function (p) { return prontoPara(a, p); });
    if (!a.trocar) return lista.slice(0, 1);
    var d = descanso || {};
    function descansando(p) { return d[p] > agoraMs ? 1 : 0; }
    return lista.sort(function (x, y) { return descansando(x) - descansando(y); });
  }

  /**
   * Transforma o erro de uma tentativa em { provedor, codigo, status, texto }.
   * codigo: cancelado | tempo | rede | http | formato | vazia | bloqueada
   * (erros HTTP chegam como Error com .http = true e .status).
   */
  function classificarFalha(provedor, erro, cancelado) {
    var f = { provedor: provedor, codigo: 'rede', status: 0, texto: '' };
    var nome = PROVEDORES[provedor] ? PROVEDORES[provedor].nome : 'serviço';
    if (erro && erro.name === 'AbortError') {
      if (cancelado) f.codigo = 'cancelado';
      else {
        f.codigo = 'tempo';
        f.texto = 'O ' + nome + ' demorou demais para responder. Tente de novo.';
      }
    } else if (erro && erro.http) {
      f.codigo = 'http';
      f.status = Number(erro.status) || 0;
      f.texto = erro.message;
    } else if (erro && (erro.codigo === 'vazia' || erro.codigo === 'bloqueada')) {
      f.codigo = erro.codigo;
      f.texto = erro.message;
    } else if (erro instanceof SyntaxError) {
      f.codigo = 'formato';
      f.texto = 'A resposta do ' + nome + ' veio num formato estranho. Tente de novo.';
    } else {
      f.texto = erroAmigavel(provedor, 0);
    }
    return f;
  }

  /** Vale passar para a outra IA? Não quando você cancelou nem quando a IA recusou o conteúdo. */
  function erroTrocavel(f) {
    return !!f && f.codigo !== 'cancelado' && f.codigo !== 'bloqueada';
  }

  /** Por quanto tempo (ms) essa IA fica no fim da fila depois da falha. */
  function tempoDeDescanso(f) {
    if (!f) return 0;
    if (f.codigo === 'http') {
      if (f.status === 429 || f.status === 413) return 2 * 60000; // limite por minuto do plano grátis
      if (f.status === 400 || f.status === 401 || f.status === 403 || f.status === 404) return 10 * 60000; // chave ou modelo
      return 60000;
    }
    if (f.codigo === 'tempo' || f.codigo === 'rede' || f.codigo === 'formato') return 60000;
    return 0;
  }

  /** Frase curta para mostrar quando a outra IA respondeu. */
  function avisoDeTroca(f, usado) {
    var motivo = 'não respondeu';
    if (f.codigo === 'http') {
      if (f.status === 429 || f.status === 413) motivo = 'atingiu o limite do plano grátis';
      else if (f.status === 401 || f.status === 403) motivo = 'não aceitou a chave';
      else if (f.status === 404) motivo = 'não achou o modelo';
      else if (f.status >= 500) motivo = 'está com problema';
      else motivo = 'recusou o pedido';
    } else if (f.codigo === 'tempo') motivo = 'demorou demais';
    else if (f.codigo === 'vazia') motivo = 'mandou uma resposta vazia';
    else if (f.codigo === 'formato') motivo = 'mandou uma resposta estranha';
    return 'O ' + nomeCurto(f.provedor) + ' ' + motivo + ', então quem respondeu foi o ' + nomeCurto(usado) + '.';
  }

  /** Texto do erro quando nenhuma IA respondeu. */
  function textoDasFalhas(falhas) {
    var comTexto = (falhas || []).filter(function (f) { return f && f.texto; });
    if (comTexto.length <= 1) return comTexto.length ? comTexto[0].texto : '';
    return 'Nenhuma das duas IAs respondeu agora. ' + comTexto.map(function (f) { return f.texto; }).join(' ');
  }

  /* ---------------------------- pedidos ---------------------------- */

  function cabecalhos(provedor, chave, comCorpo) {
    var h = {};
    if (comCorpo) h['Content-Type'] = 'application/json';
    if (provedor === 'groq') h.Authorization = 'Bearer ' + chave;
    else h['x-goog-api-key'] = chave;
    return h;
  }

  /** Pedido para listar os modelos disponíveis para a chave. */
  function pedidoModelos(provedor, chave) {
    var url = provedor === 'groq'
      ? PROVEDORES.groq.host + '/openai/v1/models'
      : PROVEDORES.gemini.host + '/v1beta/models?pageSize=200';
    return { url: url, opcoes: { method: 'GET', headers: cabecalhos(provedor, chave, false), referrerPolicy: 'no-referrer', credentials: 'omit' } };
  }

  /** Lista de modelos de conversa a partir da resposta. */
  function lerModelos(provedor, json) {
    if (!json || typeof json !== 'object') return [];
    if (provedor === 'groq') {
      return (Array.isArray(json.data) ? json.data : []).map(function (m) { return m && m.id; })
        .filter(function (id) {
          return typeof id === 'string' && id.length < 100 && !/whisper|tts|guard|playai|orpheus|compound|distil/i.test(id);
        });
    }
    return (Array.isArray(json.models) ? json.models : []).filter(function (m) {
      return m && typeof m.name === 'string' && /^models\/gemini-/.test(m.name) &&
        Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.indexOf('generateContent') >= 0 &&
        !/embedding|image|tts|audio|live|robotics|computer-use|veo|imagen/i.test(m.name);
    }).map(function (m) { return m.name.slice(7); }).filter(function (id) { return id.length < 100; });
  }

  /** Escolhe o melhor modelo da lista: um dos preferidos ou, no Gemini, o "flash" mais novo. */
  function escolherModelo(provedor, ids) {
    var lista = ids || [];
    var preferidos = PROVEDORES[provedor].preferidos;
    for (var i = 0; i < preferidos.length; i++) if (lista.indexOf(preferidos[i]) >= 0) return preferidos[i];
    if (provedor === 'gemini') {
      var flash = lista.filter(function (id) { return /flash/.test(id) && !/lite|preview|exp|thinking/.test(id); })
        .sort(function (a, b) { return versao(b) - versao(a); });
      if (flash.length) return flash[0];
    }
    return lista[0] || '';

    function versao(id) {
      var m = /gemini-(\d+(?:\.\d+)?)/.exec(id);
      return m ? Number(m[1]) : 0;
    }
  }

  /**
   * Pedido de conversa. "mensagens" = [{ papel: 'eu' | 'ia', texto }], a última é a pergunta.
   */
  function pedidoConversa(provedor, modelo, chave, sistema, mensagens) {
    var msgs = [];
    (mensagens || []).slice(-MENSAGENS_ENVIADAS).forEach(function (m) {
      // duas mensagens seguidas do mesmo lado (ex.: um envio que falhou) viram uma só
      var ultima = msgs[msgs.length - 1];
      if (ultima && ultima.papel === m.papel) ultima.texto += '\n\n' + m.texto;
      else msgs.push({ papel: m.papel, texto: m.texto });
    });
    while (msgs.length && msgs[0].papel !== 'eu') msgs.shift(); // começa sempre com você
    var corpo;
    var url;
    if (provedor === 'groq') {
      url = PROVEDORES.groq.host + '/openai/v1/chat/completions';
      corpo = {
        model: modelo,
        messages: [{ role: 'system', content: sistema }].concat(msgs.map(function (m) {
          return { role: m.papel === 'eu' ? 'user' : 'assistant', content: m.texto };
        })),
        temperature: 0.7,
        max_completion_tokens: 1500
      };
      if (/gpt-oss/.test(modelo)) corpo.reasoning_effort = 'low';
    } else {
      url = PROVEDORES.gemini.host + '/v1beta/models/' + encodeURIComponent(modelo) + ':generateContent';
      corpo = {
        systemInstruction: { parts: [{ text: sistema }] },
        contents: msgs.map(function (m) {
          return { role: m.papel === 'eu' ? 'user' : 'model', parts: [{ text: m.texto }] };
        }),
        generationConfig: { temperature: 0.7, maxOutputTokens: 4096 }
      };
    }
    return {
      url: url,
      opcoes: {
        method: 'POST',
        headers: cabecalhos(provedor, chave, true),
        body: JSON.stringify(corpo),
        referrerPolicy: 'no-referrer',
        credentials: 'omit'
      }
    };
  }

  /** Tira o texto da resposta. Devolve { texto, cortada } ou lança erro com .codigo. */
  function lerResposta(provedor, json) {
    var texto = '';
    var fim = '';
    if (provedor === 'groq') {
      var escolha = json && Array.isArray(json.choices) ? json.choices[0] : null;
      texto = escolha && escolha.message && typeof escolha.message.content === 'string' ? escolha.message.content : '';
      fim = escolha ? escolha.finish_reason : '';
      if (!texto) throw Object.assign(new Error('A resposta veio vazia. Tente de novo.'), { codigo: 'vazia' });
      return { texto: texto, cortada: fim === 'length' };
    }
    if (json && json.promptFeedback && json.promptFeedback.blockReason) {
      throw Object.assign(new Error('O Gemini se recusou a responder essa mensagem (filtro de segurança dele).'), { codigo: 'bloqueada' });
    }
    var c = json && Array.isArray(json.candidates) ? json.candidates[0] : null;
    var partes = c && c.content && Array.isArray(c.content.parts) ? c.content.parts : [];
    texto = partes.filter(function (p) { return p && !p.thought && typeof p.text === 'string'; })
      .map(function (p) { return p.text; }).join('');
    fim = c ? c.finishReason : '';
    if (!texto) {
      throw Object.assign(new Error(fim === 'SAFETY' ? 'O Gemini se recusou a responder (filtro de segurança dele).' : 'A resposta veio vazia. Tente de novo.'), { codigo: 'vazia' });
    }
    return { texto: texto, cortada: fim === 'MAX_TOKENS' };
  }

  /** Mensagem de erro em português, a partir do status HTTP e do corpo da resposta. */
  function erroAmigavel(provedor, status, corpo) {
    var nome = PROVEDORES[provedor] ? PROVEDORES[provedor].nome : 'serviço';
    var detalhe = '';
    try {
      var j = typeof corpo === 'string' ? JSON.parse(corpo) : corpo;
      var e = j && (Array.isArray(j) ? j[0] && j[0].error : j.error);
      if (e && typeof e.message === 'string') detalhe = e.message;
    } catch (x) { /* corpo não é JSON */ }
    var bruto = typeof corpo === 'string' ? corpo : corpo ? JSON.stringify(corpo) : '';
    if (!status) return 'Não consegui falar com o ' + nome + '. Confira a internet e tente de novo.';
    // Problemas conhecidos das chaves novas do Google (as que começam com "AQ.").
    if (/ACCESS_TOKEN_TYPE_UNSUPPORTED/.test(bruto)) {
      return 'O ' + nome + ' não aceitou esse tipo de chave. Crie uma chave nova em aistudio.google.com/apikey e cole de novo.';
    }
    if (/API_KEY_SERVICE_BLOCKED|SERVICE_DISABLED/.test(bruto)) {
      return 'A API do ' + nome + ' está bloqueada no projeto dessa chave. Crie uma chave nova em aistudio.google.com/apikey (de preferência num projeto novo).';
    }
    if (status === 401 || status === 403 || /API key not valid|invalid api key|API_KEY_INVALID/i.test(detalhe)) {
      return 'A chave do ' + nome + ' não foi aceita. Confira se colou a chave inteira ou crie outra.';
    }
    if (status === 429) return 'Limite do plano grátis do ' + nome + ' atingido. Espere um minuto (ou até amanhã, se for o limite do dia) e tente de novo.';
    if (status === 404) return 'O modelo escolhido não existe mais no ' + nome + '. Abra os ajustes e toque em "Reconectar" para escolher outro.';
    if (status === 413) return 'A mensagem ficou grande demais. Apague a conversa ou escreva algo mais curto.';
    if (status >= 500) return 'O ' + nome + ' está com problema agora (erro ' + status + '). Tente daqui a pouco.';
    return 'O ' + nome + ' recusou o pedido (erro ' + status + ')' + (detalhe ? ': ' + detalhe.slice(0, 160) : '.');
  }

  /* ---------------------------- marcas na resposta ---------------------------- */

  var MARCA = /\[\[\s*(lembrar|tarefa|lembrete|data|meta|h[aá]bito)\s*:\s*([^\]\n]{1,300}?)\s*\]\]/gi;

  /** Separa o texto para mostrar das memórias e ações pedidas pela IA. */
  function extrairMarcas(bruto) {
    var memorias = [];
    var acoes = [];
    var texto = String(bruto || '').replace(MARCA, function (_, tipo, valor) {
      tipo = tipo.toLowerCase().replace('á', 'a');
      var v = N.limparTextoCurto(valor, 300);
      if (tipo === 'lembrar') {
        if (v && memorias.length < 3) memorias.push(v.slice(0, LIMITE_MEMORIA));
      } else if (acoes.length < 5) {
        var acao = lerAcao(tipo, v);
        if (acao) acoes.push(acao);
      }
      return '';
    });
    texto = texto.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return { texto: texto, memorias: memorias, acoes: acoes };
  }

  function lerAcao(tipo, v) {
    var partes = v.split('|').map(function (s) { return s.trim(); });
    if (tipo === 'tarefa' || tipo === 'meta' || tipo === 'habito') {
      var limite = tipo === 'tarefa' ? 300 : tipo === 'meta' ? 120 : 60;
      var texto = N.limparTextoCurto(v, limite);
      return texto ? { tipo: tipo, texto: texto } : null;
    }
    if (tipo === 'lembrete') {
      var m = /^(\d{1,2})[:h](\d{2})$/.exec(partes[0] || '');
      var t = N.limparTextoCurto(partes.slice(1).join(' | '), 120);
      if (!m || !t || +m[1] > 23 || +m[2] > 59) return null;
      return { tipo: 'lembrete', hora: ('0' + m[1]).slice(-2) + ':' + m[2], texto: t };
    }
    if (tipo === 'data') {
      var titulo = N.limparTextoCurto(partes.slice(1).join(' | '), 80);
      if (!N.chaveValida(partes[0]) || !titulo) return null;
      return { tipo: 'data', data: partes[0], titulo: titulo };
    }
    return null;
  }

  /* ---------------------------- memória ---------------------------- */

  function chaveDeComparacao(t) {
    return N.semAcento(t).replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  }

  /**
   * Junta memórias novas sem repetir. Muda "lista" e devolve as que entraram.
   * Passou do limite, as mais antigas saem.
   */
  function guardarMemorias(lista, novas, criadaEm) {
    var entraram = [];
    (novas || []).forEach(function (texto) {
      var limpo = N.limparTextoCurto(texto, LIMITE_MEMORIA);
      if (!limpo) return;
      var k = chaveDeComparacao(limpo);
      var repetida = lista.some(function (m) { return chaveDeComparacao(m.texto) === k; });
      if (repetida) return;
      var m = { id: N.gerarId('mem'), texto: limpo, criadaEm: criadaEm };
      lista.push(m);
      entraram.push(m);
    });
    while (lista.length > LIMITE_MEMORIAS) lista.shift();
    return entraram;
  }

  /* ---------------------------- instruções e contexto ---------------------------- */

  function montarSistema(o) {
    // Sem supor pronomes: o texto fala de "quem usa o painel" ou do nome escolhido.
    var nome = o.nome || 'quem usa o painel';
    var linhas = [
      'Você é a assistente pessoal do Painel da Vida. Quem usa o painel se chama ' + nome + ', mora em Nova Mutum (MT) e usa o painel todo dia para foco, tarefas, hábitos, treino, notícias e basquete.',
      'Fale sempre em português do Brasil, ' + (ESTILOS[o.estilo] || ESTILOS.equilibrado) + '. Fale direto com a pessoa, usando "você".',
      'Ajude em tudo o que for pedido: organizar o dia, estudar, treinar, basquete (NBA, técnica, jogos), ideias, dúvidas do dia a dia.',
      'Seja honesta: se não souber ou não tiver o dado, diga. Não invente placares, notícias nem fatos. Os jogos da NBA e o clima que você conhece são só os do resumo abaixo.',
      'Em assuntos de saúde, dinheiro ou segurança, dê orientação geral e diga quando vale procurar um profissional ou um adulto de confiança.',
      'Use texto simples: frases curtas, listas com "- " e no máximo um ou outro **negrito**. Nada de tabelas.',
      '',
      'COMO APRENDER SOBRE A PESSOA: quando perceber algo novo e duradouro (gostos, time preferido, rotina, objetivos, o jeito de conversar preferido), escreva no FIM da resposta uma linha assim: [[lembrar: fato curto]]. No máximo 2 por resposta. Não guarde senhas, documentos, endereço, dados de saúde nem informações de outras pessoas. Não repita o que já está na memória.',
      'Use a memória para personalizar as respostas, sem ficar citando que "lembrou".',
      '',
      'AÇÕES NO PAINEL: se pedirem para criar algo, escreva no fim uma linha de ação. A pessoa confirma com um clique antes de qualquer coisa mudar, então diga que deixou pronto para confirmar (nunca diga que já criou):',
      '[[tarefa: texto]]  [[lembrete: HH:MM | texto]]  [[data: AAAA-MM-DD | título]]  [[meta: texto]]  [[habito: nome]]'
    ];
    var mem = (o.memorias || []).map(function (m) { return '- ' + m; });
    linhas.push('', 'O QUE VOCÊ JÁ SABE SOBRE ' + nome.toUpperCase() + ':', mem.length ? mem.join('\n') : '- (nada ainda)');
    if (o.contexto) linhas.push('', 'RESUMO DO DIA (do painel, agora):', o.contexto);
    return linhas.join('\n');
  }

  /**
   * Resumo do painel para a IA. d = { estado, hoje, agora (Date), clima, treino, jogos: [texto],
   * incluirDiario, nomeDoTime }. Tudo curto: no máximo ~4.000 caracteres.
   */
  function montarContexto(d) {
    var e = d.estado;
    var hoje = d.hoje;
    var l = [];
    l.push('Agora: ' + N.dataPorExtenso(hoje) + ', ' + N.horaCurta(d.agora) + '.');
    if (d.clima) l.push('Clima: ' + d.clima);

    var foco = e.foco && e.foco[hoje];
    if (foco) {
      var pri = (foco.prioridades || []).filter(function (p) { return p.texto; })
        .map(function (p) { return p.texto + (p.feita ? ' (feita)' : ''); });
      if (foco.frase || pri.length) l.push('Foco do dia: ' + (foco.frase ? '"' + foco.frase + '"' : '') + (pri.length ? ' Prioridades: ' + pri.join('; ') : ''));
    }

    var tarefas = e.tarefas || [];
    var deHoje = tarefas.filter(function (t) { return t.coluna === 'hoje'; }).map(function (t) { return t.texto; });
    var feitas = tarefas.filter(function (t) { return t.coluna === 'fiz' && t.concluidaEm === hoje; }).length;
    var planos = tarefas.filter(function (t) { return t.coluna === 'planejo'; }).slice(0, 6)
      .map(function (t) { return t.texto + (t.data ? ' (' + N.dataCurta(t.data) + ')' : ''); });
    l.push('Tarefas para hoje: ' + (deHoje.length ? deHoje.slice(0, 10).join('; ') : 'nenhuma') + '. Feitas hoje: ' + feitas + '.');
    if (planos.length) l.push('Planejadas: ' + planos.join('; ') + '.');

    var habitos = (e.habitos || []).slice(0, 12).map(function (h) {
      var seq = N.sequenciaAtual(h.marcas, hoje);
      return h.nome + (h.marcas[hoje] ? ' (feito hoje' : ' (ainda não') + (seq ? ', ' + seq + ' dias seguidos)' : ')');
    });
    if (habitos.length) l.push('Hábitos: ' + habitos.join('; ') + '.');
    if (e.agua) l.push('Água: ' + (e.agua.dias[hoje] || 0) + ' de ' + e.agua.meta + ' copos.');
    if (d.treino) l.push('Treino do dia: ' + d.treino + '.');

    var lembretes = e.lembretes && Array.isArray(e.lembretes.itens) ? e.lembretes.itens.filter(function (i) {
      return i.repetir === 'diario' || (i.repetir === 'uteis' && N.diaDaSemana(hoje) >= 1 && N.diaDaSemana(hoje) <= 5) ||
        (i.repetir === 'semana' && i.diaSemana === N.diaDaSemana(hoje)) || i.data === hoje;
    }).map(function (i) { return i.hora + ' ' + i.texto; }) : [];
    if (lembretes.length) l.push('Lembretes de hoje: ' + lembretes.slice(0, 8).join('; ') + '.');

    var datas = N.proximasDatas(e.datas || [], hoje, 14).slice(0, 6).map(function (p) {
      return p.item.titulo + ' (' + (p.emDias === 0 ? 'hoje' : p.emDias === 1 ? 'amanhã' : 'em ' + p.emDias + ' dias') + ')';
    });
    if (datas.length) l.push('Datas importantes chegando: ' + datas.join('; ') + '.');

    var metas = (e.metas || []).slice(0, 8).map(function (m) { return m.titulo + ' (' + m.progresso + '%)'; });
    if (metas.length) l.push('Metas de longo prazo: ' + metas.join('; ') + '.');

    if (d.nomeDoTime) l.push('Time preferido na NBA: ' + d.nomeDoTime + '.');
    if (d.jogos && d.jogos.length) l.push('NBA (dados reais da ESPN): ' + d.jogos.slice(0, 8).join('; ') + '.');

    if (d.incluirDiario && e.diario) {
      var dias = Object.keys(e.diario).sort().reverse().slice(0, 3);
      dias.forEach(function (dia) {
        var x = e.diario[dia];
        var partes = [];
        if (x.humor) partes.push('humor ' + x.humor + '/5');
        if (x.aprendi) partes.push('aprendeu: ' + N.limparTextoCurto(x.aprendi, 160));
        if (x.nota) partes.push('nota: ' + N.limparTextoCurto(x.nota, 200));
        if (partes.length) l.push('Diário de ' + N.dataCurta(dia) + ': ' + partes.join('; ') + '.');
      });
    }

    var texto = l.join('\n');
    return texto.length > 4000 ? texto.slice(0, 3990) + '…' : texto;
  }

  /** Mantém só as últimas mensagens da conversa guardada. */
  function podarConversa(lista) {
    while (lista.length > LIMITE_CONVERSA) lista.shift();
    return lista;
  }

  return {
    PROVEDORES: PROVEDORES,
    ESTILOS: ESTILOS,
    LIMITE_MEMORIAS: LIMITE_MEMORIAS,
    LIMITE_MEMORIA: LIMITE_MEMORIA,
    LIMITE_CONVERSA: LIMITE_CONVERSA,
    provedorValido: provedorValido,
    nomeCurto: nomeCurto,
    conferirChave: conferirChave,
    outroProvedor: outroProvedor,
    prontoPara: prontoPara,
    ordemDeTentativa: ordemDeTentativa,
    classificarFalha: classificarFalha,
    erroTrocavel: erroTrocavel,
    tempoDeDescanso: tempoDeDescanso,
    avisoDeTroca: avisoDeTroca,
    textoDasFalhas: textoDasFalhas,
    pedidoModelos: pedidoModelos,
    lerModelos: lerModelos,
    escolherModelo: escolherModelo,
    pedidoConversa: pedidoConversa,
    lerResposta: lerResposta,
    erroAmigavel: erroAmigavel,
    extrairMarcas: extrairMarcas,
    guardarMemorias: guardarMemorias,
    montarSistema: montarSistema,
    montarContexto: montarContexto,
    podarConversa: podarConversa
  };
});
