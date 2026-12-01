/*
 * Painel da Vida — núcleo de regras (funções puras, sem DOM).
 *
 * Roda no navegador como script clássico (window.PDV.nucleo) e no Node via
 * require() para os testes automáticos (node --test).
 *
 * Regra de ouro das datas: "hoje" é SEMPRE a data local do aparelho, montada com
 * getFullYear()/getMonth()/getDate(). Nada de toISOString() para isso: ele usa UTC
 * e, à noite no Brasil, já devolve o dia seguinte.
 */
(function (raiz, fabrica) {
  'use strict';
  var api = fabrica();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    raiz.PDV = raiz.PDV || {};
    raiz.PDV.nucleo = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ================================================================== */
  /* Datas                                                              */
  /* ================================================================== */

  var DIAS_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var RE_CHAVE = /^(\d{4})-(\d{2})-(\d{2})$/;
  var MS_POR_DIA = 86400000;

  function doisDigitos(n) {
    return (n < 10 ? '0' : '') + n;
  }

  /** Chave "AAAA-MM-DD" do dia LOCAL de uma data (padrão: agora). */
  function chaveDoDia(data) {
    var d = data === undefined ? new Date() : data;
    if (!(d instanceof Date) || isNaN(d.getTime())) {
      throw new TypeError('chaveDoDia precisa de uma data válida');
    }
    return d.getFullYear() + '-' + doisDigitos(d.getMonth() + 1) + '-' + doisDigitos(d.getDate());
  }

  function partesDaChave(chave) {
    var m = typeof chave === 'string' ? RE_CHAVE.exec(chave) : null;
    return m ? { ano: +m[1], mes: +m[2], dia: +m[3] } : null;
  }

  /** true se a chave existe no calendário (ex.: 2026-02-30 é inválida). */
  function chaveValida(chave) {
    var p = partesDaChave(chave);
    if (!p || p.ano < 1900 || p.ano > 9999 || p.mes < 1 || p.mes > 12 || p.dia < 1) return false;
    var d = new Date(p.ano, p.mes - 1, p.dia, 12);
    return d.getFullYear() === p.ano && d.getMonth() === p.mes - 1 && d.getDate() === p.dia;
  }

  /** Date ao meio-dia local do dia da chave (meio-dia evita surpresas com horário de verão). */
  function dataDaChave(chave) {
    var p = partesDaChave(chave);
    if (!p) throw new TypeError('Chave de dia inválida: ' + chave);
    return new Date(p.ano, p.mes - 1, p.dia, 12, 0, 0, 0);
  }

  function adicionarDias(chave, n) {
    var d = dataDaChave(chave);
    d.setDate(d.getDate() + n);
    return chaveDoDia(d);
  }

  /** Soma meses; se o dia não existir no mês de destino, usa o último dia dele. */
  function adicionarMeses(chave, n) {
    var p = partesDaChave(chave);
    var total = p.ano * 12 + (p.mes - 1) + n;
    var ano = Math.floor(total / 12);
    var mes = total - ano * 12;
    var ultimoDia = new Date(ano, mes + 1, 0, 12).getDate();
    return chaveDoDia(new Date(ano, mes, Math.min(p.dia, ultimoDia), 12));
  }

  /** Dias de calendário entre duas chaves (ate - de). Não depende de fuso. */
  function diferencaEmDias(de, ate) {
    var a = partesDaChave(de);
    var b = partesDaChave(ate);
    return Math.round((Date.UTC(b.ano, b.mes - 1, b.dia) - Date.UTC(a.ano, a.mes - 1, a.dia)) / MS_POR_DIA);
  }

  /** 0 = domingo ... 6 = sábado */
  function diaDaSemana(chave) {
    return dataDaChave(chave).getDay();
  }

  /** "terça-feira, 1º de dezembro de 2026" */
  function dataPorExtenso(chave, semAno) {
    var p = partesDaChave(chave);
    var texto = DIAS_SEMANA[diaDaSemana(chave)] + ', ' + (p.dia === 1 ? '1º' : p.dia) + ' de ' + MESES[p.mes - 1];
    return semAno ? texto : texto + ' de ' + p.ano;
  }

  /** "1º de dezembro" */
  function diaEMes(chave) {
    var p = partesDaChave(chave);
    return (p.dia === 1 ? '1º' : p.dia) + ' de ' + MESES[p.mes - 1];
  }

  /** "01/12" */
  function dataCurta(chave) {
    var p = partesDaChave(chave);
    return doisDigitos(p.dia) + '/' + doisDigitos(p.mes);
  }

  function horaCurta(data) {
    return doisDigitos(data.getHours()) + ':' + doisDigitos(data.getMinutes());
  }

  /** "2026-12-01T21:30" no horário local (para o atributo datetime). */
  function dataHoraLocal(data) {
    return chaveDoDia(data) + 'T' + horaCurta(data);
  }

  /** "hoje, 08:10" / "ontem, 22:05" / "29/11, 14:00" */
  function descreverMomento(ms, agora) {
    var d = new Date(ms);
    var chave = chaveDoDia(d);
    var dif = diferencaEmDias(chave, chaveDoDia(agora));
    var prefixo = dif === 0 ? 'hoje' : dif === 1 ? 'ontem' : dataCurta(chave);
    return prefixo + ', ' + horaCurta(d);
  }

  function saudacao(hora) {
    if (hora >= 5 && hora < 12) return 'Bom dia';
    if (hora >= 12 && hora < 18) return 'Boa tarde';
    return 'Boa noite';
  }

  /* ================================================================== */
  /* Utilidades                                                          */
  /* ================================================================== */

  var contadorDeIds = 0;
  function gerarId(prefixo) {
    contadorDeIds += 1;
    return (prefixo || 'id') + '-' + Date.now().toString(36) + '-' + contadorDeIds.toString(36) +
      Math.random().toString(36).slice(2, 6);
  }

  /** Aceita só links http/https. Devolve o link normalizado ou null. */
  function urlSegura(valor) {
    if (typeof valor !== 'string' || !valor.trim()) return null;
    try {
      var u = new URL(valor.trim());
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
    } catch (e) {
      return null;
    }
  }

  function limparTextoCurto(valor, maximo) {
    return String(valor == null ? '' : valor).replace(/\s+/g, ' ').trim().slice(0, maximo || 300);
  }

  /* ================================================================== */
  /* Tarefas                                                             */
  /* ================================================================== */

  var COLUNAS = ['fiz', 'hoje', 'planejo'];
  var NOMES_COLUNAS = { fiz: 'Fiz', hoje: 'Vou fazer hoje', planejo: 'Planejo' };

  /*
   * Uma tarefa:
   *  { id, texto, coluna: 'fiz'|'hoje'|'planejo', criadaEm, dia, data, concluidaEm, origem, veioDoPlano }
   *  - dia: dia em que a tarefa entrou em "hoje" (serve para o rótulo "de ontem");
   *  - data: data planejada (só em "planejo", opcional);
   *  - concluidaEm: dia em que foi concluída (coluna "fiz").
   */
  function criarTarefa(texto, coluna, hoje, opcoes) {
    var limpo = limparTextoCurto(texto, 300);
    if (!limpo) return null;
    if (COLUNAS.indexOf(coluna) < 0) coluna = 'hoje';
    var data = opcoes && chaveValida(opcoes.data) ? opcoes.data : null;
    return {
      id: (opcoes && opcoes.id) || gerarId('t'),
      texto: limpo,
      coluna: coluna,
      criadaEm: hoje,
      dia: coluna === 'planejo' ? null : hoje,
      data: coluna === 'planejo' ? data : null,
      concluidaEm: coluna === 'fiz' ? hoje : null,
      origem: null,
      veioDoPlano: false
    };
  }

  function moverTarefa(tarefa, destino, hoje) {
    if (COLUNAS.indexOf(destino) < 0 || !tarefa) return tarefa;
    var t = Object.assign({}, tarefa);
    if (destino === 'fiz') {
      if (tarefa.coluna !== 'fiz') t.origem = tarefa.coluna;
      t.coluna = 'fiz';
      t.concluidaEm = hoje;
      if (!t.dia) t.dia = hoje;
    } else if (destino === 'hoje') {
      // Ao desmarcar uma tarefa concluída, ela volta com o dia original (mantém o "de ontem").
      t.dia = tarefa.coluna === 'fiz' && tarefa.dia ? tarefa.dia : hoje;
      t.coluna = 'hoje';
      t.concluidaEm = null;
      t.origem = null;
    } else {
      t.coluna = 'planejo';
      t.concluidaEm = null;
      t.dia = null;
      t.origem = null;
      t.veioDoPlano = false;
      // Data que já passou faria a tarefa voltar sozinha para "hoje" na próxima virada.
      if (t.data && t.data <= hoje) t.data = null;
    }
    return t;
  }

  function alternarConclusao(tarefa, hoje) {
    if (tarefa.coluna === 'fiz') {
      return moverTarefa(tarefa, tarefa.origem === 'planejo' ? 'planejo' : 'hoje', hoje);
    }
    return moverTarefa(tarefa, 'fiz', hoje);
  }

  /*
   * Virada do dia:
   *  - tarefas de "hoje" não concluídas NÃO somem: continuam na coluna e ganham o rótulo
   *    "de ontem" (calculado por rotuloAtraso a partir do campo "dia");
   *  - tarefas planejadas cuja data chegou passam para "hoje".
   */
  function aplicarViradaDoDia(tarefas, hoje) {
    var mudou = false;
    var resultado = (tarefas || []).map(function (t) {
      if (t.coluna === 'planejo' && t.data && chaveValida(t.data) && t.data <= hoje) {
        mudou = true;
        return Object.assign({}, t, { coluna: 'hoje', dia: t.data, veioDoPlano: true });
      }
      return t;
    });
    return { tarefas: resultado, mudou: mudou };
  }

  function compararTexto(a, b) {
    return a < b ? -1 : a > b ? 1 : 0;
  }

  /** Tarefas que aparecem numa coluna. "Fiz" mostra só o que foi concluído hoje. */
  function tarefasDaColuna(tarefas, coluna, hoje) {
    var lista = (tarefas || []).filter(function (t) {
      if (coluna === 'fiz') return t.coluna === 'fiz' && t.concluidaEm === hoje;
      return t.coluna === coluna;
    });
    if (coluna === 'hoje') {
      // As que vêm de dias anteriores ficam no topo.
      lista.sort(function (a, b) { return compararTexto(a.dia || hoje, b.dia || hoje); });
    } else if (coluna === 'planejo') {
      lista.sort(function (a, b) { return compararTexto(a.data || '9999-99-99', b.data || '9999-99-99'); });
    }
    return lista;
  }

  /** "de ontem" / "de 28/11" para tarefas de dias anteriores que seguem em "hoje". */
  function rotuloAtraso(tarefa, hoje) {
    if (!tarefa || tarefa.coluna !== 'hoje' || !chaveValida(tarefa.dia) || tarefa.dia >= hoje) return '';
    return diferencaEmDias(tarefa.dia, hoje) === 1 ? 'de ontem' : 'de ' + dataCurta(tarefa.dia);
  }

  /** Rótulo da data planejada: "amanhã", "qui, 04/12", "15/01/2027"... */
  function rotuloPlano(tarefa, hoje) {
    if (!tarefa || !chaveValida(tarefa.data)) return '';
    var dif = diferencaEmDias(hoje, tarefa.data);
    if (dif === 0) return 'hoje';
    if (dif === 1) return 'amanhã';
    if (dif < 0) return 'era para ' + dataCurta(tarefa.data);
    if (dif < 7) return DIAS_CURTOS[diaDaSemana(tarefa.data)] + ', ' + dataCurta(tarefa.data);
    var p = partesDaChave(tarefa.data);
    return dataCurta(tarefa.data) + (p.ano !== partesDaChave(hoje).ano ? '/' + p.ano : '');
  }

  /* ================================================================== */
  /* Hábitos                                                             */
  /* ================================================================== */

  /**
   * Sequência atual de dias seguidos. Se hoje ainda não foi marcado, a sequência
   * continua valendo (conta até ontem) — ela só quebra quando o dia termina sem marca.
   */
  function sequenciaAtual(marcas, hoje) {
    marcas = marcas || {};
    var dia = marcas[hoje] === true ? hoje : adicionarDias(hoje, -1);
    var n = 0;
    while (marcas[dia] === true && n < 100000) {
      n += 1;
      dia = adicionarDias(dia, -1);
    }
    return n;
  }

  /** Maior sequência de dias seguidos já registrada. */
  function recordeDeSequencia(marcas) {
    var dias = Object.keys(marcas || {}).filter(function (k) {
      return marcas[k] === true && chaveValida(k);
    }).sort();
    var melhor = 0;
    var atual = 0;
    var anterior = null;
    dias.forEach(function (d) {
      atual = anterior && diferencaEmDias(anterior, d) === 1 ? atual + 1 : 1;
      if (atual > melhor) melhor = atual;
      anterior = d;
    });
    return melhor;
  }

  /* ================================================================== */
  /* Ideia do dia                                                        */
  /* ================================================================== */

  var IDEIAS_DATA_INICIAL = '2026-01-01';
  var IDEIAS_SEMENTE = 20260101;

  /** Gerador pseudoaleatório determinístico (mulberry32). */
  function mulberry32(semente) {
    var s = semente >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Embaralhamento Fisher–Yates com semente fixa (mesma ordem em qualquer aparelho). */
  function embaralhar(lista, semente) {
    var copia = (lista || []).slice();
    var aleatorio = mulberry32(semente);
    for (var i = copia.length - 1; i > 0; i--) {
      var j = Math.floor(aleatorio() * (i + 1));
      var tmp = copia[i];
      copia[i] = copia[j];
      copia[j] = tmp;
    }
    return copia;
  }

  /** Soma das trocas feitas até o dia informado (inclusive). */
  function totalDeTrocas(trocas, ateDia) {
    var total = 0;
    Object.keys(trocas || {}).forEach(function (dia) {
      if (chaveValida(dia) && dia <= ateDia) {
        var n = Math.floor(Number(trocas[dia]));
        if (isFinite(n) && n > 0) total += n;
      }
    });
    return total;
  }

  /**
   * Posição na ordem embaralhada: dias desde a data inicial + trocas acumuladas.
   * Como o passo só avança (+1 por dia, +1 por troca), nenhuma ideia se repete
   * até o ciclo inteiro acabar.
   */
  function posicaoDaIdeia(hoje, trocas, total, dataInicial) {
    if (!total) return 0;
    var passo = diferencaEmDias(dataInicial || IDEIAS_DATA_INICIAL, hoje) + totalDeTrocas(trocas, hoje);
    return ((passo % total) + total) % total;
  }

  function ideiaDoDia(ideias, hoje, trocas, opcoes) {
    if (!ideias || !ideias.length) return null;
    opcoes = opcoes || {};
    var ordem = embaralhar(ideias, opcoes.semente != null ? opcoes.semente : IDEIAS_SEMENTE);
    var posicao = posicaoDaIdeia(hoje, trocas, ordem.length, opcoes.dataInicial);
    return { ideia: ordem[posicao], posicao: posicao, total: ordem.length };
  }

  /** N perguntas de reflexão do dia, sem repetir até a lista acabar. */
  function perguntasDoDia(perguntas, hoje, quantidade) {
    if (!perguntas || !perguntas.length) return [];
    var n = Math.min(quantidade || 3, perguntas.length);
    var ordem = embaralhar(perguntas, 7919);
    var inicio = diferencaEmDias(IDEIAS_DATA_INICIAL, hoje) * n;
    inicio = ((inicio % ordem.length) + ordem.length) % ordem.length;
    var saida = [];
    for (var i = 0; i < n; i++) saida.push(ordem[(inicio + i) % ordem.length]);
    return saida;
  }

  /* ================================================================== */
  /* Treino: progressão de nível                                         */
  /* ================================================================== */

  var NIVEIS = ['iniciante', 'intermediario', 'avancado'];
  var NOMES_NIVEIS = { iniciante: 'Iniciante', intermediario: 'Intermediário', avancado: 'Avançado' };
  var AVALIACOES = ['facil', 'ok', 'dificil'];
  var NOMES_AVALIACOES = { facil: 'fácil', ok: 'ok', dificil: 'difícil' };

  /**
   * Regra: dois "fácil" seguidos sobem um nível; um "difícil" desce um nível;
   * "ok" zera a contagem de "fácil". Nunca passa do avançado nem fica abaixo do iniciante.
   */
  function aplicarAvaliacao(progressao, avaliacao) {
    var p = progressao || {};
    var i = NIVEIS.indexOf(p.nivel);
    if (i < 0) i = 0;
    var faceis = Math.max(0, Math.floor(Number(p.faceisSeguidos) || 0));
    var mudanca = null;
    if (avaliacao === 'facil') {
      faceis += 1;
      if (faceis >= 2) {
        if (i < NIVEIS.length - 1) {
          i += 1;
          mudanca = 'subiu';
        }
        faceis = 0;
      }
    } else if (avaliacao === 'dificil') {
      faceis = 0;
      if (i > 0) {
        i -= 1;
        mudanca = 'desceu';
      }
    } else {
      faceis = 0;
    }
    return { nivel: NIVEIS[i], faceisSeguidos: faceis, mudanca: mudanca };
  }

  /* ================================================================== */
  /* Histórico e revisão da semana                                       */
  /* ================================================================== */

  /** Tudo o que foi registrado num dia. */
  function atividadesDoDia(estado, dia) {
    var tarefas = (estado.tarefas || []).filter(function (t) {
      return t.coluna === 'fiz' && t.concluidaEm === dia;
    });
    var registroTreino = estado.treinos && estado.treinos[dia];
    var ideias = (estado.ideias && estado.ideias.feitas && estado.ideias.feitas[dia]) || [];
    var habitos = (estado.habitos || []).filter(function (h) {
      return h.marcas && h.marcas[dia] === true;
    }).map(function (h) { return h.nome; });
    var diario = estado.diario && estado.diario[dia];
    if (diario && !diario.aprendi && !diario.nota && !diario.humor) diario = null;
    return {
      dia: dia,
      tarefas: tarefas,
      treino: registroTreino || null,
      ideias: ideias,
      habitos: habitos,
      diario: diario || null,
      pontos: tarefas.length + (registroTreino ? 1 : 0) + ideias.length
    };
  }

  function nivelDeCalor(pontos) {
    if (!pontos || pontos <= 0) return 0;
    if (pontos === 1) return 1;
    if (pontos <= 3) return 2;
    if (pontos <= 5) return 3;
    return 4;
  }

  /**
   * Semanas (domingo a sábado) que cobrem os últimos N meses até hoje.
   * Dias depois de hoje viram null (ainda não aconteceram).
   */
  function semanasDoHistorico(hoje, meses) {
    var inicio = adicionarMeses(hoje, -(meses || 4));
    inicio = adicionarDias(inicio, -diaDaSemana(inicio));
    var semanas = [];
    var dia = inicio;
    while (dia <= hoje) {
      var semana = [];
      for (var i = 0; i < 7; i++) {
        semana.push(dia <= hoje ? dia : null);
        dia = adicionarDias(dia, 1);
      }
      semanas.push(semana);
    }
    return semanas;
  }

  /** Os 7 dias (segunda a domingo) da semana que contém "hoje". */
  function semanaDe(hoje) {
    var dds = diaDaSemana(hoje);
    var segunda = adicionarDias(hoje, dds === 0 ? -6 : 1 - dds);
    var dias = [];
    for (var i = 0; i < 7; i++) dias.push(adicionarDias(segunda, i));
    return dias;
  }

  function revisaoDaSemana(estado, hoje) {
    var dias = semanaDe(hoje);
    var r = {
      inicio: dias[0],
      fim: dias[6],
      tarefas: 0,
      treinos: 0,
      avaliacoes: { facil: 0, ok: 0, dificil: 0 },
      ideias: 0,
      diasComDiario: 0,
      habitos: [],
      melhorDia: null
    };
    var melhorPontos = 0;
    dias.forEach(function (dia) {
      var a = atividadesDoDia(estado, dia);
      r.tarefas += a.tarefas.length;
      if (a.treino) {
        r.treinos += 1;
        if (r.avaliacoes[a.treino.avaliacao] !== undefined) r.avaliacoes[a.treino.avaliacao] += 1;
      }
      r.ideias += a.ideias.length;
      if (a.diario) r.diasComDiario += 1;
      if (a.pontos > melhorPontos) {
        melhorPontos = a.pontos;
        r.melhorDia = { dia: dia, pontos: a.pontos };
      }
    });
    r.habitos = (estado.habitos || []).map(function (h) {
      var feitos = dias.filter(function (d) { return h.marcas && h.marcas[d] === true; }).length;
      return { nome: h.nome, feitos: feitos };
    });
    return r;
  }

  /* ================================================================== */
  /* Calendário navegável, datas importantes, água e busca               */
  /* ================================================================== */

  var ANO_MAXIMO = 2035;

  /** Último dia ("AAAA-MM-DD") do mês "AAAA-MM". */
  function ultimoDiaDoMes(mes) {
    var p = /^(\d{4})-(\d{2})$/.exec(mes);
    return chaveDoDia(new Date(+p[1], +p[2], 0, 12));
  }

  /**
   * Semanas (domingo a sábado) de uma janela de N meses que termina no mês "AAAA-MM".
   * Inclui dias futuros (para marcar datas importantes); fora da janela vira null.
   */
  function semanasDaJanela(mesFinal, meses) {
    var ultimo = ultimoDiaDoMes(mesFinal);
    var primeiro = adicionarMeses(mesFinal + '-01', -((meses || 4) - 1));
    var dia = adicionarDias(primeiro, -diaDaSemana(primeiro));
    var semanas = [];
    while (dia <= ultimo) {
      var semana = [];
      for (var i = 0; i < 7; i++) {
        semana.push(dia >= primeiro && dia <= ultimo ? dia : null);
        dia = adicionarDias(dia, 1);
      }
      semanas.push(semana);
    }
    return semanas;
  }

  /** Data importante acontece neste dia? (anual = repete todo ano; 29/02 cai em 28/02 nos anos comuns) */
  function ocorreNoDia(item, dia) {
    if (!item || !chaveValida(item.data) || !chaveValida(dia)) return false;
    if (!item.anual) return item.data === dia;
    if (dia < item.data) return false;
    var a = partesDaChave(item.data);
    var d = partesDaChave(dia);
    if (a.mes === d.mes && a.dia === d.dia) return true;
    return a.mes === 2 && a.dia === 29 && d.mes === 2 && d.dia === 28 && !chaveValida(d.ano + '-02-29');
  }

  function datasDoDia(datas, dia) {
    return (datas || []).filter(function (item) { return ocorreNoDia(item, dia); });
  }

  function proximaOcorrencia(item, hoje) {
    if (!item || !chaveValida(item.data)) return null;
    if (!item.anual) return item.data >= hoje ? item.data : null;
    var a = partesDaChave(item.data);
    var inicio = Math.max(partesDaChave(hoje).ano, a.ano);
    for (var ano = inicio; ano <= inicio + 1; ano++) {
      var dia = a.mes === 2 && a.dia === 29 && !chaveValida(ano + '-02-29')
        ? ano + '-02-28'
        : ano + '-' + doisDigitos(a.mes) + '-' + doisDigitos(a.dia);
      if (dia >= hoje && dia >= item.data) return dia;
    }
    return null;
  }

  /** Datas importantes dos próximos N dias (hoje incluso), da mais próxima para a mais distante. */
  function proximasDatas(datas, hoje, dias) {
    var limite = adicionarDias(hoje, dias == null ? 30 : dias);
    return (datas || []).map(function (item) {
      var dia = proximaOcorrencia(item, hoje);
      if (!dia || dia > limite) return null;
      var anos = item.anual && item.tipo === 'aniversario' ? partesDaChave(dia).ano - partesDaChave(item.data).ano : 0;
      return { item: item, dia: dia, emDias: diferencaEmDias(hoje, dia), anos: anos > 0 ? anos : null };
    }).filter(Boolean).sort(function (a, b) {
      return a.emDias - b.emDias || compararTexto(a.item.titulo, b.item.titulo);
    });
  }

  function quandoAcontece(emDias) {
    return emDias === 0 ? 'hoje' : emDias === 1 ? 'amanhã' : 'em ' + emDias + ' dias';
  }

  /** Dias seguidos batendo a meta de água (hoje ainda aberto não quebra). */
  function sequenciaAgua(agua, hoje) {
    var meta = (agua && agua.meta) || 8;
    var dias = (agua && agua.dias) || {};
    function bateu(d) { return (dias[d] || 0) >= meta; }
    var dia = bateu(hoje) ? hoje : adicionarDias(hoje, -1);
    var n = 0;
    while (bateu(dia) && n < 100000) {
      n += 1;
      dia = adicionarDias(dia, -1);
    }
    return n;
  }

  function semAcento(texto) {
    return String(texto == null ? '' : texto).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  function trechoCom(texto, termo) {
    var t = String(texto || '').replace(/\s+/g, ' ').trim();
    var i = semAcento(t).indexOf(termo);
    if (i < 0) return t.slice(0, 90);
    var inicio = Math.max(0, i - 30);
    return (inicio > 0 ? '…' : '') + t.slice(inicio, inicio + 90) + (inicio + 90 < t.length ? '…' : '');
  }

  /** Busca rápida em tarefas, anotações, diário, datas, hábitos e metas (sem diferenciar acentos). */
  function buscar(estado, termo, limite) {
    var q = semAcento(termo).trim();
    if (q.length < 2) return [];
    var r = [];
    function tem(texto) { return semAcento(texto).indexOf(q) >= 0; }
    (estado.tarefas || []).forEach(function (t) {
      if (tem(t.texto)) r.push({ tipo: 'tarefa', titulo: t.texto, detalhe: NOMES_COLUNAS[t.coluna] + (t.concluidaEm ? ' · ' + dataCurta(t.concluidaEm) : ''), id: t.id, dia: t.concluidaEm || null });
    });
    (estado.notas || []).forEach(function (n) {
      if (tem(n.titulo) || tem(n.texto)) r.push({ tipo: 'nota', titulo: n.titulo || n.texto.split('\n')[0].slice(0, 60) || 'Anotação', detalhe: trechoCom(n.texto, q), id: n.id });
    });
    Object.keys(estado.diario || {}).sort().reverse().forEach(function (dia) {
      var d = estado.diario[dia];
      if (tem(d.aprendi) || tem(d.nota)) r.push({ tipo: 'diario', titulo: 'Diário de ' + dataPorExtenso(dia), detalhe: trechoCom((d.aprendi || '') + ' ' + (d.nota || ''), q), dia: dia });
    });
    (estado.datas || []).forEach(function (x) {
      if (tem(x.titulo)) r.push({ tipo: 'data', titulo: x.titulo, detalhe: dataCurta(x.data) + (x.anual ? ' · todo ano' : '/' + partesDaChave(x.data).ano), id: x.id, dia: x.data });
    });
    (estado.habitos || []).forEach(function (h) {
      if (tem(h.nome)) r.push({ tipo: 'habito', titulo: h.nome, detalhe: 'Hábito', id: h.id });
    });
    (estado.metas || []).forEach(function (m) {
      if (tem(m.titulo)) r.push({ tipo: 'meta', titulo: m.titulo, detalhe: 'Meta · ' + m.progresso + '%', id: m.id });
    });
    return r.slice(0, limite || 30);
  }

  return {
    // calendário, datas importantes, água e busca
    ANO_MAXIMO: ANO_MAXIMO,
    ultimoDiaDoMes: ultimoDiaDoMes,
    semanasDaJanela: semanasDaJanela,
    ocorreNoDia: ocorreNoDia,
    datasDoDia: datasDoDia,
    proximaOcorrencia: proximaOcorrencia,
    proximasDatas: proximasDatas,
    quandoAcontece: quandoAcontece,
    sequenciaAgua: sequenciaAgua,
    semAcento: semAcento,
    buscar: buscar,
    // datas
    DIAS_SEMANA: DIAS_SEMANA,
    DIAS_CURTOS: DIAS_CURTOS,
    MESES: MESES,
    MESES_CURTOS: MESES_CURTOS,
    chaveDoDia: chaveDoDia,
    partesDaChave: partesDaChave,
    chaveValida: chaveValida,
    dataDaChave: dataDaChave,
    adicionarDias: adicionarDias,
    adicionarMeses: adicionarMeses,
    diferencaEmDias: diferencaEmDias,
    diaDaSemana: diaDaSemana,
    dataPorExtenso: dataPorExtenso,
    diaEMes: diaEMes,
    dataCurta: dataCurta,
    horaCurta: horaCurta,
    dataHoraLocal: dataHoraLocal,
    descreverMomento: descreverMomento,
    saudacao: saudacao,
    // utilidades
    gerarId: gerarId,
    urlSegura: urlSegura,
    limparTextoCurto: limparTextoCurto,
    // tarefas
    COLUNAS: COLUNAS,
    NOMES_COLUNAS: NOMES_COLUNAS,
    criarTarefa: criarTarefa,
    moverTarefa: moverTarefa,
    alternarConclusao: alternarConclusao,
    aplicarViradaDoDia: aplicarViradaDoDia,
    tarefasDaColuna: tarefasDaColuna,
    rotuloAtraso: rotuloAtraso,
    rotuloPlano: rotuloPlano,
    // hábitos
    sequenciaAtual: sequenciaAtual,
    recordeDeSequencia: recordeDeSequencia,
    // ideias
    IDEIAS_DATA_INICIAL: IDEIAS_DATA_INICIAL,
    IDEIAS_SEMENTE: IDEIAS_SEMENTE,
    mulberry32: mulberry32,
    embaralhar: embaralhar,
    totalDeTrocas: totalDeTrocas,
    posicaoDaIdeia: posicaoDaIdeia,
    ideiaDoDia: ideiaDoDia,
    perguntasDoDia: perguntasDoDia,
    // treino
    NIVEIS: NIVEIS,
    NOMES_NIVEIS: NOMES_NIVEIS,
    AVALIACOES: AVALIACOES,
    NOMES_AVALIACOES: NOMES_AVALIACOES,
    aplicarAvaliacao: aplicarAvaliacao,
    // histórico
    atividadesDoDia: atividadesDoDia,
    nivelDeCalor: nivelDeCalor,
    semanasDoHistorico: semanasDoHistorico,
    semanaDe: semanaDe,
    revisaoDaSemana: revisaoDaSemana
  };
});
