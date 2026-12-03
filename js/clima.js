/*
 * Painel da Vida — clima de Nova Mutum (MT), com dados do Open-Meteo (open-meteo.com).
 *
 * Só lógica (sem tela): monta o endereço da previsão, limpa a resposta e tira dela
 * o que o painel mostra. Roda no navegador e no Node (scripts/atualizar-dados.mjs e testes).
 * A previsão pede só as coordenadas da cidade: nenhum dado pessoal sai do navegador.
 */
(function (raiz, fabrica) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrica();
  } else {
    raiz.PDV = raiz.PDV || {};
    raiz.PDV.clima = fabrica();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CIDADE = {
    nome: 'Nova Mutum',
    uf: 'MT',
    latitude: -13.8289,
    longitude: -56.0822,
    fuso: 'America/Cuiaba'
  };

  var HOST = 'https://api.open-meteo.com';
  var HORA_MS = 3600000;

  function urlPrevisao(cidade) {
    var c = cidade || CIDADE;
    return HOST + '/v1/forecast?latitude=' + c.latitude + '&longitude=' + c.longitude +
      '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m,precipitation' +
      '&hourly=temperature_2m,precipitation_probability,weather_code,is_day' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max,sunrise,sunset' +
      '&timezone=' + encodeURIComponent(c.fuso) + '&forecast_days=6';
  }

  /* Códigos WMO usados pelo Open-Meteo -> texto em português e ícone do painel. */
  var CODIGOS = {
    0: ['Céu limpo', 'limpo'],
    1: ['Quase sem nuvens', 'limpo'],
    2: ['Parcialmente nublado', 'sol-nuvem'],
    3: ['Nublado', 'nuvem'],
    45: ['Neblina', 'neblina'],
    48: ['Neblina com geada', 'neblina'],
    51: ['Garoa fraca', 'garoa'],
    53: ['Garoa', 'garoa'],
    55: ['Garoa forte', 'garoa'],
    56: ['Garoa gelada', 'garoa'],
    57: ['Garoa gelada forte', 'garoa'],
    61: ['Chuva fraca', 'chuva'],
    63: ['Chuva', 'chuva'],
    65: ['Chuva forte', 'chuva'],
    66: ['Chuva gelada', 'chuva'],
    67: ['Chuva gelada forte', 'chuva'],
    71: ['Neve fraca', 'nuvem'],
    73: ['Neve', 'nuvem'],
    75: ['Neve forte', 'nuvem'],
    77: ['Grãos de neve', 'nuvem'],
    80: ['Pancadas de chuva fracas', 'chuva'],
    81: ['Pancadas de chuva', 'chuva'],
    82: ['Pancadas de chuva fortes', 'chuva'],
    85: ['Pancadas de neve', 'nuvem'],
    86: ['Pancadas de neve fortes', 'nuvem'],
    95: ['Trovoadas', 'trovao'],
    96: ['Trovoadas com granizo', 'trovao'],
    99: ['Trovoadas com granizo forte', 'trovao']
  };

  /** { texto, icone } para um código WMO. "dia" escolhe sol ou lua no céu limpo. */
  function descrever(codigo, dia) {
    var c = CODIGOS[codigo] || ['Tempo indefinido', 'nuvem'];
    var icone = c[1] === 'limpo' ? (dia === false ? 'lua' : 'sol') : c[1];
    return { texto: c[0], icone: icone };
  }

  /* ---------------------------- leitura ---------------------------- */

  function numero(v) {
    return typeof v === 'number' && isFinite(v) ? v : null;
  }
  function inteiro(v) {
    var n = numero(v);
    return n === null ? null : Math.round(n);
  }
  function lista(v) {
    return Array.isArray(v) ? v : [];
  }
  function diaValido(v) {
    return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  }
  function horaValida(v) {
    return typeof v === 'string' && /^\d{2}:\d{2}$/.test(v);
  }

  /** "2026-12-02T14:00" (hora local da cidade) -> milissegundos UTC, usando o deslocamento do fuso. */
  function msDaHoraLocal(texto, deslocamentoSeg) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(typeof texto === 'string' ? texto : '');
    if (!m) return null;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - (deslocamentoSeg || 0) * 1000;
  }

  function partesDoTexto(texto) {
    var m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(typeof texto === 'string' ? texto : '');
    return m ? { chave: m[1], hora: m[2] } : null;
  }

  /**
   * Transforma a resposta do Open-Meteo no formato curto do painel.
   * Devolve null se a resposta não tiver o mínimo (dias com máxima e mínima).
   */
  function normalizar(json, agoraMs) {
    if (!json || typeof json !== 'object') return null;
    var desloc = numero(json.utc_offset_seconds) || 0;
    var resultado = {
      cidade: CIDADE.nome + ' (' + CIDADE.uf + ')',
      geradoEm: numero(agoraMs) || Date.now(),
      agora: null,
      horas: [],
      dias: []
    };

    var c = json.current;
    if (c && typeof c === 'object' && numero(c.temperature_2m) !== null) {
      resultado.agora = {
        ms: msDaHoraLocal(c.time, desloc),
        temp: inteiro(c.temperature_2m),
        sensacao: inteiro(c.apparent_temperature),
        umidade: inteiro(c.relative_humidity_2m),
        vento: inteiro(c.wind_speed_10m),
        codigo: inteiro(c.weather_code),
        dia: c.is_day !== 0,
        chuvaMm: numero(c.precipitation)
      };
    }

    var h = json.hourly || {};
    var tempos = lista(h.time);
    for (var i = 0; i < tempos.length && resultado.horas.length < 144; i++) {
      var partes = partesDoTexto(tempos[i]);
      var temp = inteiro(lista(h.temperature_2m)[i]);
      if (!partes || temp === null) continue;
      resultado.horas.push({
        ms: msDaHoraLocal(tempos[i], desloc),
        chave: partes.chave,
        hora: partes.hora,
        temp: temp,
        chuva: inteiro(lista(h.precipitation_probability)[i]),
        codigo: inteiro(lista(h.weather_code)[i]),
        dia: lista(h.is_day)[i] !== 0
      });
    }

    var d = json.daily || {};
    lista(d.time).forEach(function (dia, j) {
      var max = inteiro(lista(d.temperature_2m_max)[j]);
      var min = inteiro(lista(d.temperature_2m_min)[j]);
      if (!diaValido(dia) || max === null || min === null) return;
      var nascer = partesDoTexto(lista(d.sunrise)[j]);
      var por = partesDoTexto(lista(d.sunset)[j]);
      resultado.dias.push({
        dia: dia,
        max: max,
        min: min,
        chuva: inteiro(lista(d.precipitation_probability_max)[j]),
        chuvaMm: numero(lista(d.precipitation_sum)[j]),
        codigo: inteiro(lista(d.weather_code)[j]),
        uv: numero(lista(d.uv_index_max)[j]),
        nascer: nascer ? nascer.hora : null,
        por: por ? por.hora : null
      });
    });

    return resultado.dias.length ? resultado : null;
  }

  /** Confere uma previsão já no formato do painel (vinda de data/dia.js). Devolve null se não servir. */
  function limpar(p) {
    if (!p || typeof p !== 'object' || !Array.isArray(p.dias)) return null;
    var dias = p.dias.filter(function (d) {
      return d && diaValido(d.dia) && numero(d.max) !== null && numero(d.min) !== null;
    }).slice(0, 10).map(function (d) {
      return {
        dia: d.dia, max: Math.round(d.max), min: Math.round(d.min), chuva: inteiro(d.chuva), chuvaMm: numero(d.chuvaMm),
        codigo: inteiro(d.codigo), uv: numero(d.uv),
        nascer: horaValida(d.nascer) ? d.nascer : null,
        por: horaValida(d.por) ? d.por : null
      };
    });
    if (!dias.length) return null;
    var horas = lista(p.horas).filter(function (x) {
      return x && numero(x.ms) !== null && numero(x.temp) !== null && horaValida(x.hora) && diaValido(x.chave);
    }).slice(0, 144).map(function (x) {
      return { ms: x.ms, chave: x.chave, hora: x.hora, temp: Math.round(x.temp), chuva: inteiro(x.chuva), codigo: inteiro(x.codigo), dia: x.dia !== false };
    });
    var a = p.agora && numero(p.agora.temp) !== null ? {
      ms: numero(p.agora.ms), temp: Math.round(p.agora.temp), sensacao: inteiro(p.agora.sensacao), umidade: inteiro(p.agora.umidade),
      vento: inteiro(p.agora.vento), codigo: inteiro(p.agora.codigo), dia: p.agora.dia !== false, chuvaMm: numero(p.agora.chuvaMm)
    } : null;
    return {
      cidade: typeof p.cidade === 'string' ? p.cidade.slice(0, 60) : CIDADE.nome + ' (' + CIDADE.uf + ')',
      geradoEm: numero(p.geradoEm) || 0,
      agora: a,
      horas: horas,
      dias: dias
    };
  }

  /* ---------------------------- o que mostrar ---------------------------- */

  /** As próximas "n" horas a partir da hora cheia atual. */
  function proximasHoras(p, agoraMs, n) {
    if (!p) return [];
    return p.horas.filter(function (h) { return h.ms > agoraMs - HORA_MS; }).slice(0, n || 8);
  }

  /** Condição "agora": a medição atual se for recente; senão, a previsão desta hora. */
  function condicaoAtual(p, agoraMs) {
    if (!p) return null;
    if (p.agora && p.agora.ms !== null && Math.abs(agoraMs - p.agora.ms) < 2 * HORA_MS) {
      return Object.assign({ origem: 'medida' }, p.agora);
    }
    var h = proximasHoras(p, agoraMs, 1)[0];
    if (!h || h.ms > agoraMs) return null;
    return { origem: 'previsao', ms: h.ms, temp: h.temp, sensacao: null, umidade: null, vento: null, codigo: h.codigo, dia: h.dia, chuvaMm: null };
  }

  function diaDe(p, chave) {
    if (!p) return null;
    for (var i = 0; i < p.dias.length; i++) if (p.dias[i].dia === chave) return p.dias[i];
    return null;
  }

  function proximosDias(p, chaveHoje, n) {
    if (!p) return [];
    return p.dias.filter(function (d) { return d.dia > chaveHoje; }).slice(0, n || 4);
  }

  /**
   * Melhor hora para treinar ou jogar ao ar livre ainda hoje (das 6h às 20h): a mais fresca
   * e com menos chance de chuva. Devolve null se não sobrar nenhuma hora boa.
   */
  function melhorHoraParaTreinar(p, agoraMs, chaveHoje) {
    if (!p) return null;
    var candidatas = p.horas.filter(function (h) {
      var hora = Number(h.hora.slice(0, 2));
      return h.chave === chaveHoje && h.ms > agoraMs && hora >= 6 && hora <= 20 && !(h.codigo >= 95);
    });
    if (!candidatas.length) return null;
    function pontos(h) { return h.temp + (h.chuva || 0) * 0.12; }
    var melhor = candidatas.reduce(function (a, b) { return pontos(b) < pontos(a) ? b : a; });
    return melhor.chuva !== null && melhor.chuva >= 70 ? null : melhor;
  }

  /** Dicas curtas e úteis para o dia (no máximo 3). */
  function dicas(p, chaveHoje) {
    var d = diaDe(p, chaveHoje);
    if (!d) return [];
    var saida = [];
    if (d.codigo >= 95) saida.push('Pode ter trovoada: na hora da chuva, nada de treino ou quadra ao ar livre.');
    else if (d.chuva !== null && d.chuva >= 60) saida.push('Boa chance de chuva hoje (' + d.chuva + '%): leve guarda-chuva.');
    if (d.max >= 34) saida.push('Calorão de ' + d.max + '°: beba água além da meta e fuja do sol forte.');
    else if (d.max >= 31) saida.push('Dia quente (' + d.max + '°): deixe a garrafa de água por perto.');
    if (d.uv !== null && d.uv >= 8) saida.push('Índice UV muito alto (' + Math.round(d.uv) + '): protetor solar e boné.');
    if (d.min <= 15) saida.push('Madrugada fria (' + d.min + '°): deixe um casaco separado.');
    return saida.slice(0, 3);
  }

  /** Uma linha curta para a assistente entender o tempo do dia. */
  function resumo(p, chaveHoje, agoraMs) {
    if (!p) return '';
    var partes = [];
    var a = condicaoAtual(p, agoraMs);
    if (a) partes.push('agora ' + a.temp + '°C, ' + descrever(a.codigo, a.dia).texto.toLowerCase());
    var d = diaDe(p, chaveHoje);
    if (d) partes.push('hoje máx ' + d.max + '° e mín ' + d.min + '°' + (d.chuva !== null ? ', chuva ' + d.chuva + '%' : ''));
    var amanha = proximosDias(p, chaveHoje, 1)[0];
    if (amanha) partes.push('amanhã ' + amanha.max + '°/' + amanha.min + '°, ' + descrever(amanha.codigo, true).texto.toLowerCase());
    return (p.cidade || CIDADE.nome) + ': ' + partes.join('; ');
  }

  return {
    CIDADE: CIDADE,
    HOST: HOST,
    urlPrevisao: urlPrevisao,
    descrever: descrever,
    msDaHoraLocal: msDaHoraLocal,
    normalizar: normalizar,
    limpar: limpar,
    proximasHoras: proximasHoras,
    condicaoAtual: condicaoAtual,
    diaDe: diaDe,
    proximosDias: proximosDias,
    melhorHoraParaTreinar: melhorHoraParaTreinar,
    dicas: dicas,
    resumo: resumo
  };
});
