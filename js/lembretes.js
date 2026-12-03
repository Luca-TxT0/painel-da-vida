/*
 * Painel da Vida — lembretes (só a lógica de horários; a tela fica em painel-extra.js).
 *
 * Dois tipos:
 *  - gerais (beber água e hora do treino): não têm texto pessoal, ficam fora do cofre
 *    e por isso avisam mesmo com o painel trancado (desde que a aba esteja aberta);
 *  - pessoais (os seus lembretes com texto, o resumo da manhã): ficam no cofre e só
 *    avisam com o painel destrancado.
 * Nenhum lembrete funciona com o site fechado: não há servidor mandando avisos.
 */
(function (raiz, fabrica) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrica(require('./nucleo.js'));
  } else {
    raiz.PDV = raiz.PDV || {};
    raiz.PDV.lembretes = fabrica(raiz.PDV.nucleo);
  }
})(typeof self !== 'undefined' ? self : this, function (N) {
  'use strict';

  var CHAVE_GERAIS = 'painel.lembretes-gerais';
  var TOLERANCIA_MIN = 20; // passou disso, o aviso perdeu a hora e não toca mais
  var INTERVALOS = [30, 45, 60, 90, 120, 180];
  var REPETICOES = ['diario', 'uteis', 'semana', 'uma-vez'];
  var NOMES_REPETICAO = { diario: 'Todo dia', uteis: 'Seg a sex', semana: 'Toda semana', 'uma-vez': 'Uma vez' };

  function horaValida(v) {
    return typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  }
  function minutos(hora) {
    return Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
  }
  function hora(min) {
    return N.doisDigitos ? N.doisDigitos(Math.floor(min / 60)) + ':' + N.doisDigitos(min % 60)
      : ('0' + Math.floor(min / 60)).slice(-2) + ':' + ('0' + (min % 60)).slice(-2);
  }
  function minutosDoDia(data) {
    return data.getHours() * 60 + data.getMinutes();
  }

  /* ---------------------------- gerais (fora do cofre) ---------------------------- */

  function geraisPadrao() {
    return {
      agua: { ligado: false, inicio: '08:00', fim: '22:00', intervalo: 60 },
      treino: { ligado: false, hora: '18:00' },
      ultimos: { agua: '', treino: '' }
    };
  }

  function normalizarGerais(bruto) {
    var e = geraisPadrao();
    var b = bruto && typeof bruto === 'object' ? bruto : {};
    var a = b.agua && typeof b.agua === 'object' ? b.agua : {};
    e.agua.ligado = a.ligado === true;
    if (horaValida(a.inicio)) e.agua.inicio = a.inicio;
    if (horaValida(a.fim)) e.agua.fim = a.fim;
    if (minutos(e.agua.fim) <= minutos(e.agua.inicio)) { e.agua.inicio = '08:00'; e.agua.fim = '22:00'; }
    if (INTERVALOS.indexOf(a.intervalo) >= 0) e.agua.intervalo = a.intervalo;
    var t = b.treino && typeof b.treino === 'object' ? b.treino : {};
    e.treino.ligado = t.ligado === true;
    if (horaValida(t.hora)) e.treino.hora = t.hora;
    var u = b.ultimos && typeof b.ultimos === 'object' ? b.ultimos : {};
    if (typeof u.agua === 'string' && u.agua.length < 30) e.ultimos.agua = u.agua;
    if (typeof u.treino === 'string' && u.treino.length < 30) e.ultimos.treino = u.treino;
    return e;
  }

  /** Horários de água do dia: do início ao fim, de "intervalo" em "intervalo" minutos. */
  function horariosDaAgua(cfg) {
    var lista = [];
    for (var m = minutos(cfg.inicio); m <= minutos(cfg.fim); m += cfg.intervalo) lista.push(hora(m));
    return lista;
  }

  /** O último horário que já chegou (há menos de TOLERANCIA_MIN minutos), ou null. */
  function horarioDaVez(horarios, agoraMin) {
    var achado = null;
    horarios.forEach(function (h) {
      var m = minutos(h);
      if (agoraMin >= m && agoraMin - m < TOLERANCIA_MIN) achado = h;
    });
    return achado;
  }

  /**
   * Avisos gerais que tocam agora. Devolve { avisos: [{ tipo, titulo, corpo }], ultimos }:
   * "ultimos" é o registro atualizado (para não repetir o mesmo aviso).
   */
  function avisosGerais(cfg, agora) {
    var chaveDia = N.chaveDoDia(agora);
    var agoraMin = minutosDoDia(agora);
    var ultimos = { agua: cfg.ultimos.agua, treino: cfg.ultimos.treino };
    var avisos = [];
    if (cfg.agua.ligado) {
      var h = horarioDaVez(horariosDaAgua(cfg.agua), agoraMin);
      var marca = h ? chaveDia + ' ' + h : '';
      if (h && ultimos.agua !== marca) {
        ultimos.agua = marca;
        avisos.push({ tipo: 'agua', titulo: 'Hora de beber água', corpo: 'Um copo agora. Depois marque no painel.' });
      }
    }
    if (cfg.treino.ligado) {
      var ht = horarioDaVez([cfg.treino.hora], agoraMin);
      if (ht && ultimos.treino !== chaveDia) {
        ultimos.treino = chaveDia;
        avisos.push({ tipo: 'treino', titulo: 'Hora do treino', corpo: 'O treino do dia está esperando por você.' });
      }
    }
    return { avisos: avisos, ultimos: ultimos };
  }

  /** Próximo horário de água a partir de agora (para mostrar no cartão), ou null. */
  function proximaAgua(cfg, agora) {
    if (!cfg.agua.ligado) return null;
    var agoraMin = minutosDoDia(agora);
    var lista = horariosDaAgua(cfg.agua).filter(function (h) { return minutos(h) > agoraMin; });
    return lista[0] || null;
  }

  /* ---------------------------- pessoais (no cofre) ---------------------------- */

  function ocorreNoDia(item, chave) {
    if (!item || !N.chaveValida(chave)) return false;
    var sem = N.diaDaSemana(chave);
    if (item.repetir === 'diario') return true;
    if (item.repetir === 'uteis') return sem >= 1 && sem <= 5;
    if (item.repetir === 'semana') return sem === item.diaSemana;
    return item.data === chave;
  }

  /** Lembretes do dia, em ordem de horário. */
  function doDia(itens, chave) {
    return (itens || []).filter(function (i) { return ocorreNoDia(i, chave); })
      .sort(function (a, b) { return minutos(a.hora) - minutos(b.hora) || (a.texto < b.texto ? -1 : 1); });
  }

  /** Lembretes pessoais que tocam agora e ainda não avisaram hoje. */
  function devidos(itens, avisadosHoje, chave, agora) {
    var agoraMin = minutosDoDia(agora);
    var ja = avisadosHoje || [];
    return doDia(itens, chave).filter(function (i) {
      var m = minutos(i.hora);
      return ja.indexOf(i.id) < 0 && agoraMin >= m && agoraMin - m < TOLERANCIA_MIN;
    });
  }

  /** Situação de um lembrete hoje: feito | passou | agora | depois. */
  function situacao(item, feitosHoje, agora) {
    if ((feitosHoje || []).indexOf(item.id) >= 0) return 'feito';
    var agoraMin = minutosDoDia(agora);
    var m = minutos(item.hora);
    if (agoraMin < m) return 'depois';
    return agoraMin - m < TOLERANCIA_MIN ? 'agora' : 'passou';
  }

  /** O resumo da manhã toca agora? */
  function resumoDevido(cfg, avisadosHoje, agora) {
    if (!cfg || !cfg.ligado || !horaValida(cfg.hora)) return false;
    if ((avisadosHoje || []).indexOf('resumo') >= 0) return false;
    var m = minutos(cfg.hora);
    var agoraMin = minutosDoDia(agora);
    return agoraMin >= m && agoraMin - m < TOLERANCIA_MIN;
  }

  /** Texto do resumo da manhã a partir do estado do painel. */
  function textoDoResumo(estado, chave) {
    var partes = [];
    var tarefas = (estado.tarefas || []).filter(function (t) {
      return t.coluna === 'hoje' || (t.coluna === 'planejo' && t.data === chave);
    });
    if (tarefas.length) partes.push(tarefas.length + (tarefas.length === 1 ? ' tarefa' : ' tarefas') + ' para hoje');
    N.datasDoDia(estado.datas || [], chave).forEach(function (d) {
      partes.push((d.tipo === 'aniversario' ? 'Aniversário: ' : 'Hoje: ') + d.titulo);
    });
    var meus = doDia(estado.lembretes ? estado.lembretes.itens : [], chave);
    if (meus.length) partes.push(meus.length + (meus.length === 1 ? ' lembrete' : ' lembretes') + ' (o primeiro às ' + meus[0].hora + ')');
    if (estado.agua) partes.push('meta de água: ' + estado.agua.meta + ' copos');
    return partes.length ? partes.join(' · ') : 'Dia livre. Que tal escolher o foco do dia?';
  }

  /** Remove registros de avisos e feitos com mais de 14 dias. */
  function podar(lembretes, chaveHoje) {
    var limite = N.adicionarDias(chaveHoje, -14);
    ['avisados', 'feitos'].forEach(function (campo) {
      Object.keys(lembretes[campo] || {}).forEach(function (dia) {
        if (dia < limite) delete lembretes[campo][dia];
      });
    });
    lembretes.itens = (lembretes.itens || []).filter(function (i) {
      return i.repetir !== 'uma-vez' || !N.chaveValida(i.data) || i.data >= limite;
    });
  }

  function descreverRepeticao(item) {
    if (item.repetir === 'semana') {
      var nome = N.DIAS_SEMANA[item.diaSemana].replace('-feira', '');
      return (item.diaSemana === 0 || item.diaSemana === 6 ? 'Todo ' : 'Toda ') + nome;
    }
    if (item.repetir === 'uma-vez') return N.chaveValida(item.data) ? N.diaEMes(item.data) : 'Uma vez';
    return NOMES_REPETICAO[item.repetir] || 'Todo dia';
  }

  return {
    CHAVE_GERAIS: CHAVE_GERAIS,
    TOLERANCIA_MIN: TOLERANCIA_MIN,
    INTERVALOS: INTERVALOS,
    REPETICOES: REPETICOES,
    NOMES_REPETICAO: NOMES_REPETICAO,
    horaValida: horaValida,
    minutos: minutos,
    geraisPadrao: geraisPadrao,
    normalizarGerais: normalizarGerais,
    horariosDaAgua: horariosDaAgua,
    avisosGerais: avisosGerais,
    proximaAgua: proximaAgua,
    ocorreNoDia: ocorreNoDia,
    doDia: doDia,
    devidos: devidos,
    situacao: situacao,
    resumoDevido: resumoDevido,
    textoDoResumo: textoDoResumo,
    podar: podar,
    descreverRepeticao: descreverRepeticao
  };
});
