/*
 * Painel da Vida — basquete: jogos da NBA (placar da ESPN), curiosidade do dia, quiz
 * e a física do minijogo de arremesso.
 *
 * Só lógica e dados (sem tela). Roda no navegador e no Node (script de dados e testes).
 * As curiosidades e as perguntas foram escritas à mão, com fatos conferidos; nada é gerado.
 */
(function (raiz, fabrica) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrica(require('./nucleo.js'));
  } else {
    raiz.PDV = raiz.PDV || {};
    raiz.PDV.basquete = fabrica(raiz.PDV.nucleo);
  }
})(typeof self !== 'undefined' ? self : this, function (N) {
  'use strict';

  var HOST_PLACAR = 'https://site.api.espn.com';
  var DATA_INICIAL = '2026-01-01';

  /** Endereço do placar da NBA (ESPN) de um dia "AAAA-MM-DD". */
  function urlPlacar(chave) {
    return HOST_PLACAR + '/apis/site/v2/sports/basketball/nba/scoreboard?dates=' + String(chave).replace(/-/g, '');
  }

  /* Siglas da ESPN (conferidas na lista de times da ESPN em 02/12/2026). */
  var TIMES = [
    ['ATL', 'Atlanta Hawks'], ['BOS', 'Boston Celtics'], ['BKN', 'Brooklyn Nets'], ['CHA', 'Charlotte Hornets'],
    ['CHI', 'Chicago Bulls'], ['CLE', 'Cleveland Cavaliers'], ['DAL', 'Dallas Mavericks'], ['DEN', 'Denver Nuggets'],
    ['DET', 'Detroit Pistons'], ['GS', 'Golden State Warriors'], ['HOU', 'Houston Rockets'], ['IND', 'Indiana Pacers'],
    ['LAC', 'LA Clippers'], ['LAL', 'Los Angeles Lakers'], ['MEM', 'Memphis Grizzlies'], ['MIA', 'Miami Heat'],
    ['MIL', 'Milwaukee Bucks'], ['MIN', 'Minnesota Timberwolves'], ['NO', 'New Orleans Pelicans'], ['NY', 'New York Knicks'],
    ['OKC', 'Oklahoma City Thunder'], ['ORL', 'Orlando Magic'], ['PHI', 'Philadelphia 76ers'], ['PHX', 'Phoenix Suns'],
    ['POR', 'Portland Trail Blazers'], ['SAC', 'Sacramento Kings'], ['SA', 'San Antonio Spurs'], ['TOR', 'Toronto Raptors'],
    ['UTAH', 'Utah Jazz'], ['WSH', 'Washington Wizards']
  ].map(function (t) { return { sigla: t[0], nome: t[1] }; });

  function timeValido(sigla) {
    return TIMES.some(function (t) { return t.sigla === sigla; });
  }

  /* ---------------------------- curiosidades ---------------------------- */

  var CURIOSIDADES = [
    'O basquete foi inventado em dezembro de 1891 pelo professor canadense James Naismith, em Springfield (Massachusetts, EUA), para os alunos se exercitarem durante o inverno.',
    'As primeiras cestas eram cestos de pêssego. Depois de cada ponto, alguém precisava tirar a bola lá de dentro.',
    'O primeiro jogo de basquete da história terminou 1 a 0.',
    'As regras originais de Naismith tinham só 13 itens.',
    'No começo não dava para quicar a bola e sair correndo: o jogo era só de passes.',
    'A tabela surgiu para impedir que torcedores na sacada do ginásio desviassem os arremessos.',
    'O basquete chegou ao Brasil em 1896, trazido pelo professor Augusto Shaw ao Mackenzie, em São Paulo.',
    'A NBA nasceu em 1946 com o nome de BAA e passou a se chamar NBA em 1949, quando se juntou com a liga rival NBL.',
    'Wilt Chamberlain fez 100 pontos num único jogo, em 2 de março de 1962, contra o New York Knicks.',
    'Na temporada 1961-62, Wilt Chamberlain teve média de 50,4 pontos por jogo.',
    'Kobe Bryant marcou 81 pontos contra o Toronto Raptors em 22 de janeiro de 2006.',
    'Klay Thompson fez 37 pontos num único quarto, contra o Sacramento Kings, em janeiro de 2015.',
    'A linha de 3 pontos chegou à NBA na temporada 1979-80. A primeira bola de 3 foi de Chris Ford, do Boston Celtics.',
    'O relógio de 24 segundos entrou na NBA em 1954, ideia de Danny Biasone, dono do Syracuse Nationals.',
    'Antes do relógio de posse, em 1950, o Fort Wayne Pistons venceu o Minneapolis Lakers por 19 a 18 prendendo a bola.',
    'O jogo com mais pontos da história da NBA: Detroit Pistons 186 x 184 Denver Nuggets, com três prorrogações, em dezembro de 1983.',
    'Bill Russell ganhou 11 títulos da NBA com o Boston Celtics em 13 temporadas.',
    'O Boston Celtics foi campeão 8 vezes seguidas, de 1959 a 1966: a maior sequência da NBA.',
    'O Chicago Bulls de 1995-96 venceu 72 jogos e perdeu só 10 na temporada regular.',
    'O Golden State Warriors de 2015-16 fez 73 vitórias e 9 derrotas, mas perdeu a final para o Cleveland Cavaliers.',
    'Na final de 2016, o Cleveland Cavaliers virou uma série que perdia por 3 a 1, algo que nunca tinha acontecido numa final da NBA.',
    'Stephen Curry foi o primeiro MVP escolhido por unanimidade, na temporada 2015-16.',
    'Na temporada 2015-16, Stephen Curry acertou 402 bolas de 3: ninguém tinha chegado nem perto disso antes.',
    'LeBron James passou Kareem Abdul-Jabbar como maior pontuador da história da NBA em 7 de fevereiro de 2023.',
    'Em março de 2024, LeBron James virou o primeiro jogador a passar dos 40 mil pontos na NBA.',
    'Michael Jordan ganhou 6 títulos com o Chicago Bulls e foi eleito o melhor jogador das 6 finais.',
    'Oscar Robertson teve média de triplo-duplo na temporada 1961-62. Russell Westbrook repetiu o feito em 2016-17.',
    'Russell Westbrook é o jogador com mais triplos-duplos na história da NBA.',
    'Só quatro jogadores fizeram um quádruplo-duplo oficial na NBA: Nate Thurmond, Alvin Robertson, Hakeem Olajuwon e David Robinson.',
    'O troféu de campeão da NBA se chama Larry O’Brien.',
    'Desde a temporada 2022-23, o troféu de melhor jogador (MVP) da NBA leva o nome de Michael Jordan.',
    'Desde 2009, o troféu de melhor jogador das finais da NBA leva o nome de Bill Russell.',
    'O aro fica a 3,05 metros do chão (10 pés), a mesma altura dos cestos de pêssego de 1891.',
    'Na NBA, a linha de 3 fica a 7,24 m da cesta no alto e a 6,71 m nos cantos. Nas regras da FIBA, usadas nas Olimpíadas, fica a 6,75 m.',
    'Um jogo da NBA tem 4 quartos de 12 minutos. Nas regras da FIBA, são 4 quartos de 10.',
    'O basquete estreou nas Olimpíadas em Berlim, em 1936. A final foi ao ar livre, numa quadra de terra, debaixo de chuva.',
    'O basquete feminino entrou nas Olimpíadas em 1976, em Montreal.',
    'O basquete 3x3 estreou nas Olimpíadas de Tóquio 2020, disputadas em 2021.',
    'O Brasil foi campeão mundial de basquete masculino duas vezes: em 1959, no Chile, e em 1963, no Rio de Janeiro.',
    'No Pan-Americano de 1987, em Indianápolis, o Brasil venceu os Estados Unidos na final por 120 a 115, com 46 pontos de Oscar Schmidt.',
    'Oscar Schmidt, o "Mão Santa", é o maior pontuador da história das Olimpíadas, com 1.093 pontos em cinco edições.',
    'Oscar Schmidt entrou no Hall da Fama do basquete, nos Estados Unidos, em 2013.',
    'A seleção feminina do Brasil, com Hortência e Paula, foi campeã mundial em 1994, na Austrália.',
    'A seleção feminina do Brasil ganhou a medalha de prata nas Olimpíadas de Atlanta, em 1996.',
    'Tiago Splitter foi o primeiro brasileiro campeão da NBA, com o San Antonio Spurs, em 2014.',
    'Leandro Barbosa foi eleito o melhor sexto homem da NBA em 2007, pelo Phoenix Suns, e foi campeão com o Golden State Warriors em 2015.',
    'Manute Bol (2,31 m) e Muggsy Bogues (1,60 m) jogaram juntos no Washington Bullets em 1987-88: 71 cm de diferença.',
    'Shaquille O’Neal acertou só uma bola de 3 em toda a carreira na NBA.',
    'Magic Johnson foi o melhor jogador da final de 1980 ainda novato, jogando de pivô no jogo 6 no lugar de Kareem Abdul-Jabbar.',
    'O primeiro torneio de enterradas da NBA foi em 1984, e o campeão foi Larry Nance.',
    'Larry Bird foi eleito o melhor jogador da NBA três vezes seguidas, de 1984 a 1986.',
    'Dirk Nowitzki jogou 21 temporadas pelo Dallas Mavericks: o recorde de temporadas por um mesmo time da NBA.',
    'Kareem Abdul-Jabbar ficou famoso pelo "gancho do céu", um arremesso de lado quase impossível de bloquear.',
    'A silhueta do logo da NBA foi inspirada no ex-jogador Jerry West, segundo o próprio designer do logo.',
    'Quando a bola cai sem tocar no aro nem na tabela, a cesta é chamada de "swish" (ou "chuá").',
    'Os Harlem Globetrotters, famosos pelos truques com a bola, foram criados em Chicago no fim dos anos 1920, apesar do nome.',
    'O "Dream Team" dos EUA, com Jordan, Magic e Bird, ganhou o ouro em Barcelona 1992 vencendo por mais de 40 pontos de diferença em média.',
    'A bola oficial da NBA tem cerca de 75 cm de circunferência (tamanho 7).',
    'Um triplo-duplo é chegar a 10 ou mais em três números no mesmo jogo, como pontos, rebotes e assistências.',
    'O Los Angeles Lakers começou em Minneapolis. O nome vem de Minnesota, conhecida como a terra dos 10 mil lagos.',
    'O Utah Jazz tem esse nome porque o time nasceu em Nova Orleans, a cidade do jazz, e se mudou para Utah em 1979.',
    'O lance livre na NBA é cobrado a 4,57 m da tabela, a 15 pés.'
  ];

  /* ---------------------------- quiz ---------------------------- */

  function p(pergunta, certa, erradas, explicacao) {
    return { pergunta: pergunta, opcoes: [certa].concat(erradas), certa: 0, explicacao: explicacao };
  }

  var PERGUNTAS = [
    p('Em que ano o basquete foi inventado?', '1891', ['1904', '1871', '1920'], 'James Naismith criou o jogo em dezembro de 1891.'),
    p('Quem inventou o basquete?', 'James Naismith', ['John Wooden', 'Walter Camp', 'Red Auerbach'], 'Naismith era professor de educação física em Springfield, nos EUA.'),
    p('O que era usado como cesta no primeiro jogo?', 'Cestos de pêssego', ['Baldes de leite', 'Aros de barril', 'Caixas de madeira'], 'E a bola tinha que ser tirada de dentro depois de cada ponto.'),
    p('Qual foi o placar do primeiro jogo de basquete?', '1 a 0', ['10 a 8', '2 a 2', '21 a 19'], 'Uma única cesta decidiu o jogo.'),
    p('Quantos pontos Wilt Chamberlain fez no jogo recorde de 1962?', '100', ['81', '73', '92'], 'Foi em 2 de março de 1962, contra o New York Knicks.'),
    p('Contra qual time Kobe Bryant marcou 81 pontos?', 'Toronto Raptors', ['Boston Celtics', 'Phoenix Suns', 'Dallas Mavericks'], 'Foi em 22 de janeiro de 2006.'),
    p('Qual a altura oficial do aro?', '3,05 m', ['2,85 m', '3,25 m', '3,50 m'], 'São 10 pés, a mesma altura desde 1891.'),
    p('Quantos segundos tem o relógio de posse da NBA?', '24', ['30', '20', '35'], 'O relógio de 24 segundos chegou em 1954.'),
    p('Quantos minutos tem cada quarto de um jogo da NBA?', '12', ['10', '15', '20'], 'Nas regras da FIBA são 10 minutos.'),
    p('E nas regras da FIBA, usadas nas Olimpíadas, quantos minutos tem cada quarto?', '10', ['12', '8', '15'], 'Na NBA são 12.'),
    p('Quantos títulos da NBA Bill Russell ganhou como jogador?', '11', ['6', '8', '13'], 'Todos com o Boston Celtics.'),
    p('Qual time venceu 73 jogos na temporada regular de 2015-16?', 'Golden State Warriors', ['Chicago Bulls', 'San Antonio Spurs', 'Cleveland Cavaliers'], 'Mas perdeu a final para o Cleveland Cavaliers.'),
    p('Quem foi o primeiro MVP escolhido por unanimidade?', 'Stephen Curry', ['LeBron James', 'Michael Jordan', 'Shaquille O’Neal'], 'Na temporada 2015-16.'),
    p('Em que temporada a linha de 3 pontos chegou à NBA?', '1979-80', ['1967-68', '1985-86', '1994-95'], 'A primeira bola de 3 foi de Chris Ford, do Boston Celtics.'),
    p('Quem é o maior pontuador da história da NBA?', 'LeBron James', ['Kareem Abdul-Jabbar', 'Karl Malone', 'Kobe Bryant'], 'LeBron passou Kareem em fevereiro de 2023.'),
    p('Quantos títulos da NBA Michael Jordan ganhou?', '6', ['5', '4', '7'], 'Todos com o Chicago Bulls, em duas sequências de três.'),
    p('Qual é o nome do troféu de campeão da NBA?', 'Larry O’Brien', ['Bill Russell', 'Michael Jordan', 'James Naismith'], 'Bill Russell é o troféu do melhor das finais e Michael Jordan, o do MVP da temporada.'),
    p('Quem é o maior pontuador da história das Olimpíadas?', 'Oscar Schmidt', ['Kevin Durant', 'Marcelinho Huertas', 'Pau Gasol'], 'O "Mão Santa" fez 1.093 pontos em cinco Olimpíadas.'),
    p('Qual foi o placar da final do Pan de 1987 entre Brasil e Estados Unidos?', '120 a 115 para o Brasil', ['98 a 96 para os EUA', '110 a 101 para o Brasil', '87 a 85 para os EUA'], 'Oscar Schmidt fez 46 pontos.'),
    p('Em que ano a seleção feminina do Brasil foi campeã mundial?', '1994', ['1983', '2002', '1990'], 'Com Hortência e Paula, na Austrália.'),
    p('Quem foi o primeiro brasileiro campeão da NBA?', 'Tiago Splitter', ['Leandro Barbosa', 'Nenê', 'Anderson Varejão'], 'Com o San Antonio Spurs, em 2014. Leandro Barbosa foi campeão no ano seguinte.'),
    p('Em que cidade o basquete foi inventado?', 'Springfield', ['Nova York', 'Chicago', 'Boston'], 'Springfield fica no estado de Massachusetts, nos EUA.'),
    p('Em que Olimpíada o basquete estreou?', 'Berlim 1936', ['Paris 1924', 'Londres 1948', 'Los Angeles 1932'], 'A final foi ao ar livre e debaixo de chuva.'),
    p('O que é um "airball"?', 'Um arremesso que não toca nem no aro nem na tabela', ['Uma cesta que não toca no aro', 'Um passe por cima da defesa', 'Uma enterrada de costas'], 'Já a cesta que cai sem tocar no aro é o "swish".'),
    p('O que é um "swish"?', 'Uma cesta que cai sem tocar no aro nem na tabela', ['Um arremesso que erra tudo', 'Uma falta técnica', 'Um toco por trás'], 'No Brasil também chamam de "chuá".'),
    p('Quantos jogadores fizeram um quádruplo-duplo oficial na NBA?', '4', ['1', '9', 'Nenhum'], 'Nate Thurmond, Alvin Robertson, Hakeem Olajuwon e David Robinson.'),
    p('Em que cidade o Lakers começou?', 'Minneapolis', ['San Diego', 'Chicago', 'Seattle'], 'Por isso o nome: Minnesota é a terra dos 10 mil lagos.'),
    p('Em que cidade o Jazz nasceu antes de ir para Utah?', 'Nova Orleans', ['Memphis', 'Kansas City', 'Houston'], 'O time se mudou para Utah em 1979.'),
    p('Quantas vezes seguidas o Boston Celtics foi campeão entre 1959 e 1966?', '8', ['5', '6', '10'], 'É a maior sequência da história da NBA.'),
    p('Quem fez 37 pontos num único quarto de um jogo da NBA?', 'Klay Thompson', ['Stephen Curry', 'Devin Booker', 'Kobe Bryant'], 'Foi contra o Sacramento Kings, em janeiro de 2015.'),
    p('Qual foi o placar do jogo com mais pontos da história da NBA?', '186 a 184', ['171 a 166', '162 a 158', '199 a 190'], 'Pistons x Nuggets, com três prorrogações, em 1983.'),
    p('Quem venceu o primeiro torneio de enterradas da NBA, em 1984?', 'Larry Nance', ['Michael Jordan', 'Dominique Wilkins', 'Spud Webb'], 'Jordan ganharia em 1987 e 1988.'),
    p('A que distância da cesta fica a linha de 3 nas regras da FIBA?', '6,75 m', ['7,24 m', '6,25 m', '7,50 m'], '7,24 m é a distância da NBA no alto do garrafão.'),
    p('Em que Olimpíada o basquete 3x3 estreou?', 'Tóquio 2020', ['Rio 2016', 'Londres 2012', 'Paris 2024'], 'Os jogos de Tóquio 2020 aconteceram em 2021.'),
    p('Russell Westbrook tem o recorde de quê na NBA?', 'Triplos-duplos', ['Tocos', 'Bolas de 3', 'Lances livres seguidos'], 'Ele passou Oscar Robertson em 2021.'),
    p('Quantas bolas de 3 Shaquille O’Neal acertou na carreira na NBA?', '1', ['0', '12', '37'], 'Shaq vivia de enterrada, não de arremesso de longe.'),
    p('Quais jogadores jogaram juntos com 71 cm de diferença de altura?', 'Manute Bol e Muggsy Bogues', ['Yao Ming e Spud Webb', 'Shaq e Earl Boykins', 'Wilt Chamberlain e Calvin Murphy'], 'Foi no Washington Bullets, em 1987-88.'),
    p('Em que ano o Brasil ganhou seu segundo título mundial masculino?', '1963', ['1959', '1970', '1978'], 'O primeiro foi em 1959, no Chile; o segundo, no Rio de Janeiro.'),
    p('Em que posição Magic Johnson jogou o jogo 6 da final de 1980?', 'Pivô', ['Ala', 'Armador', 'Ala-armador'], 'Ele substituiu Kareem Abdul-Jabbar, que estava machucado.'),
    p('A que distância da tabela fica a linha de lance livre na NBA?', '4,57 m', ['3,60 m', '5,80 m', '6,75 m'], 'São 15 pés.')
  ];

  /* ---------------------------- escolhas do dia ---------------------------- */

  function diaNumero(chave) {
    return N.diferencaEmDias(DATA_INICIAL, chave);
  }

  /** Item na posição "pos" de uma ordem embaralhada que muda a cada volta completa. */
  function itemNaPosicao(total, pos, semente) {
    var volta = Math.floor(pos / total);
    var dentro = ((pos % total) + total) % total;
    var base = [];
    for (var i = 0; i < total; i++) base.push(i);
    return N.embaralhar(base, semente + volta * 7919)[dentro];
  }

  /** Índice da curiosidade do dia (com "trocas" do botão "Outra"). */
  function curiosidadeDoDia(chave, trocas) {
    return itemNaPosicao(CURIOSIDADES.length, diaNumero(chave) * 5 + (trocas || 0), 1891);
  }

  /** Três perguntas por dia, sem repetir até acabar a lista (nem dentro do mesmo dia). */
  function perguntasDoDia(chave, quantidade) {
    var n = Math.min(quantidade || 3, PERGUNTAS.length);
    var pos = diaNumero(chave) * n;
    var saida = [];
    for (var limite = pos + n * 4; saida.length < n && pos < limite; pos++) {
      var i = itemNaPosicao(PERGUNTAS.length, pos, 1936);
      if (saida.indexOf(i) < 0) saida.push(i);
    }
    return saida;
  }

  /**
   * Opções embaralhadas de uma pergunta (a ordem muda por dia, mas fica igual durante o dia).
   * Devolve [{ texto, certa }].
   */
  function opcoesDaPergunta(indice, chave) {
    var q = PERGUNTAS[indice];
    var ordem = N.embaralhar([0, 1, 2, 3], diaNumero(chave) * 31 + indice);
    return ordem.map(function (i) { return { texto: q.opcoes[i], certa: i === q.certa }; });
  }

  /* ---------------------------- placar da NBA (ESPN) ---------------------------- */

  function txt(v, max) {
    return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
  }
  function int(v) {
    var n = typeof v === 'number' ? v : (typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN);
    return isFinite(n) ? Math.round(n) : null;
  }
  function cor(v) {
    return typeof v === 'string' && /^[0-9a-fA-F]{6}$/.test(v) ? '#' + v.toLowerCase() : null;
  }
  function linkEspn(v) {
    if (typeof v !== 'string') return null;
    var m = /^https:\/\/(www\.)?espn\.com(\.br)?\/[^\s]*$/.exec(v);
    return m && v.length < 300 ? v : null;
  }

  function lado(c) {
    if (!c || typeof c !== 'object' || !c.team) return null;
    var sigla = txt(c.team.abbreviation, 5).toUpperCase();
    if (!/^[A-Z]{2,4}$/.test(sigla)) return null;
    var registro = Array.isArray(c.records) && c.records[0] && /^\d{1,2}-\d{1,2}$/.test(c.records[0].summary) ? c.records[0].summary : null;
    var cestinha = null;
    (Array.isArray(c.leaders) ? c.leaders : []).forEach(function (l) {
      if (cestinha || !l || l.name !== 'points' || !Array.isArray(l.leaders) || !l.leaders[0]) return;
      var x = l.leaders[0];
      var nome = txt(x.athlete && (x.athlete.shortName || x.athlete.displayName), 40);
      var pontos = int(x.value);
      if (nome && pontos !== null) cestinha = { nome: nome, pontos: pontos };
    });
    return {
      sigla: sigla,
      nome: txt(c.team.displayName, 40) || sigla,
      apelido: txt(c.team.shortDisplayName || c.team.name, 24),
      cor: cor(c.team.color),
      corAlt: cor(c.team.alternateColor),
      placar: int(c.score),
      recorde: registro,
      venceu: c.winner === true,
      cestinha: cestinha
    };
  }

  var SITUACOES = {
    STATUS_SCHEDULED: 'agendado', STATUS_IN_PROGRESS: 'ao-vivo', STATUS_HALFTIME: 'intervalo',
    STATUS_END_PERIOD: 'fim-de-periodo', STATUS_FINAL: 'final', STATUS_POSTPONED: 'adiado',
    STATUS_CANCELED: 'cancelado', STATUS_DELAYED: 'atrasado', STATUS_SUSPENDED: 'suspenso'
  };

  /** Resposta do placar da ESPN -> { atualizadoEm, jogos: [...] } com só o que o painel usa. */
  function normalizarPlacar(json, agoraMs) {
    var jogos = [];
    var eventos = json && Array.isArray(json.events) ? json.events : [];
    eventos.forEach(function (e) {
      if (!e || typeof e !== 'object') return;
      var comp = Array.isArray(e.competitions) ? e.competitions[0] : null;
      if (!comp || !Array.isArray(comp.competitors)) return;
      var casa = null;
      var fora = null;
      comp.competitors.forEach(function (c) {
        var l = lado(c);
        if (!l) return;
        if (c.homeAway === 'home') casa = l;
        else if (c.homeAway === 'away') fora = l;
      });
      var inicio = Date.parse(e.date);
      var tipo = e.status && e.status.type ? e.status.type : {};
      var estadoJogo = tipo.state === 'in' || tipo.state === 'post' ? tipo.state : 'pre';
      if (!casa || !fora || !isFinite(inicio) || !/^\d{1,15}$/.test(String(e.id))) return;
      var link = null;
      var destaques = null;
      (Array.isArray(e.links) ? e.links : []).forEach(function (l) {
        var rel = Array.isArray(l && l.rel) ? l.rel : [];
        if (!link && (rel.indexOf('summary') >= 0 || rel.indexOf('live') >= 0 || rel.indexOf('event') >= 0)) link = linkEspn(l.href);
        if (!destaques && rel.indexOf('highlights') >= 0) destaques = linkEspn(l.href);
      });
      jogos.push({
        id: String(e.id),
        inicio: inicio,
        estado: estadoJogo,
        situacao: SITUACOES[tipo.name] || (estadoJogo === 'post' ? 'final' : estadoJogo === 'in' ? 'ao-vivo' : 'agendado'),
        periodo: int(e.status && e.status.period) || 0,
        relogio: txt(e.status && e.status.displayClock, 8),
        casa: casa,
        fora: fora,
        link: link,
        destaques: estadoJogo === 'post' ? destaques : null
      });
    });
    jogos.sort(function (a, b) { return a.inicio - b.inicio; });
    return { atualizadoEm: agoraMs || Date.now(), jogos: jogos.slice(0, 20) };
  }

  /** Confere jogos já normalizados (vindos de data/dia.js). */
  function limparJogos(lista) {
    return (Array.isArray(lista) ? lista : []).filter(function (j) {
      return j && typeof j.id === 'string' && isFinite(j.inicio) && j.casa && j.fora &&
        /^[A-Z]{2,4}$/.test(j.casa.sigla) && /^[A-Z]{2,4}$/.test(j.fora.sigla) &&
        ['pre', 'in', 'post'].indexOf(j.estado) >= 0;
    }).map(function (j) {
      function l(x) {
        return {
          sigla: x.sigla, nome: txt(x.nome, 40) || x.sigla, apelido: txt(x.apelido, 24),
          cor: typeof x.cor === 'string' && /^#[0-9a-f]{6}$/.test(x.cor) ? x.cor : null,
          corAlt: typeof x.corAlt === 'string' && /^#[0-9a-f]{6}$/.test(x.corAlt) ? x.corAlt : null,
          placar: int(x.placar), recorde: typeof x.recorde === 'string' && /^\d{1,2}-\d{1,2}$/.test(x.recorde) ? x.recorde : null,
          venceu: x.venceu === true,
          cestinha: x.cestinha && txt(x.cestinha.nome, 40) && int(x.cestinha.pontos) !== null ? { nome: txt(x.cestinha.nome, 40), pontos: int(x.cestinha.pontos) } : null
        };
      }
      return {
        id: j.id, inicio: j.inicio, estado: j.estado, situacao: txt(j.situacao, 20) || 'agendado',
        periodo: int(j.periodo) || 0, relogio: txt(j.relogio, 8), casa: l(j.casa), fora: l(j.fora),
        link: linkEspn(j.link), destaques: linkEspn(j.destaques)
      };
    }).slice(0, 20);
  }

  var COPIA_VELHA_MS = 15 * 60000;

  function copia(o) {
    var c = {};
    Object.keys(o).forEach(function (k) { c[k] = o[k]; });
    return c;
  }

  /**
   * Jogos da cópia salva (data/dia.js). Se a cópia tem mais de 15 minutos, o que estava
   * "ao vivo" (ou já devia ter começado) na hora da cópia não pode aparecer como ao vivo:
   * vira estado "parcial". Só para mostrar; nada disso é guardado.
   */
  function marcarCopiaAntiga(jogos, copiadoEm, agoraMs) {
    var idade = isFinite(copiadoEm) ? agoraMs - copiadoEm : Infinity;
    if (idade < COPIA_VELHA_MS) return jogos;
    return jogos.map(function (j) {
      var jaComecou = j.estado === 'pre' && j.inicio < agoraMs - COPIA_VELHA_MS &&
        j.situacao !== 'adiado' && j.situacao !== 'cancelado';
      if (j.estado !== 'in' && !jaComecou) return j;
      var c = copia(j);
      c.estado = 'parcial';
      c.situacao = 'parcial';
      if (jaComecou) { // o "0 x 0" da agenda não é placar
        c.casa = copia(j.casa);
        c.fora = copia(j.fora);
        c.casa.placar = null;
        c.fora.placar = null;
      }
      return c;
    });
  }

  function nomePeriodo(n) {
    if (n <= 4) return n + 'º quarto';
    return n === 5 ? 'prorrogação' : (n - 4) + 'ª prorrogação';
  }

  /** Texto curto da situação: "Hoje, 21:30", "Ao vivo · 3º quarto · 5:12", "Final". */
  function situacaoDoJogo(j, horaCurta) {
    if (j.situacao === 'adiado') return 'Adiado';
    if (j.situacao === 'cancelado') return 'Cancelado';
    if (j.estado === 'parcial') return j.periodo > 0 ? 'Parcial · ' + nomePeriodo(j.periodo) : 'Já começou · sem placar';
    if (j.estado === 'pre') return horaCurta ? horaCurta(new Date(j.inicio)) : '';
    if (j.estado === 'post') return j.periodo > 4 ? 'Final (' + nomePeriodo(j.periodo) + ')' : 'Final';
    if (j.situacao === 'intervalo') return 'Ao vivo · intervalo';
    if (j.situacao === 'fim-de-periodo') return 'Ao vivo · fim do ' + nomePeriodo(j.periodo);
    return 'Ao vivo · ' + nomePeriodo(j.periodo) + (j.relogio ? ' · ' + j.relogio : '');
  }

  function diferenca(j) {
    return j.casa.placar !== null && j.fora.placar !== null ? Math.abs(j.casa.placar - j.fora.placar) : null;
  }

  function temTime(j, sigla) {
    return !!sigla && (j.casa.sigla === sigla || j.fora.sigla === sigla);
  }

  /**
   * O jogo que mais merece atenção agora, com o motivo:
   * ao vivo e apertado > jogo do seu time > próximo jogo > final mais disputado.
   */
  function jogoEmDestaque(jogos, timeFavorito, agoraMs) {
    if (!jogos || !jogos.length) return null;
    var vivos = jogos.filter(function (j) { return j.estado === 'in'; });
    if (vivos.length) {
      var favVivo = vivos.filter(function (j) { return temTime(j, timeFavorito); })[0];
      if (favVivo) return { jogo: favVivo, motivo: 'Seu time está jogando agora' };
      var maisApertado = vivos.slice().sort(function (a, b) {
        return (b.periodo - a.periodo) || ((diferenca(a) || 99) - (diferenca(b) || 99));
      })[0];
      var d = diferenca(maisApertado);
      return { jogo: maisApertado, motivo: d !== null && d <= 6 ? 'Jogo pegando fogo: só ' + d + ' de diferença' : 'Rolando agora' };
    }
    var doTime = jogos.filter(function (j) { return temTime(j, timeFavorito); })[0];
    if (doTime) return { jogo: doTime, motivo: doTime.estado === 'pre' ? 'Hoje tem jogo do seu time' : 'O jogo do seu time' };
    var proximos = jogos.filter(function (j) { return j.estado === 'pre' && j.inicio >= agoraMs - 3600000; });
    if (proximos.length) return { jogo: proximos[0], motivo: 'Próximo jogo' };
    var finais = jogos.filter(function (j) { return j.estado === 'post'; }).sort(function (a, b) {
      return (b.periodo - a.periodo) || ((diferenca(a) || 99) - (diferenca(b) || 99));
    });
    if (!finais.length) {
      var parcial = jogos.filter(function (j) { return j.estado === 'parcial' && j.periodo > 0; })[0];
      return parcial ? { jogo: parcial, motivo: 'Placar parcial (última cópia)' } : null;
    }
    var f = finais[0];
    var df = diferenca(f);
    return { jogo: f, motivo: f.periodo > 4 ? 'Foi para a prorrogação' : df !== null && df <= 5 ? 'Decidido por ' + df + ' pontos' : 'Jogão da rodada' };
  }

  /** Frases que deixam o jogo mais interessante (só a partir dos números reais). */
  function emocoes(j) {
    var saida = [];
    var d = diferenca(j);
    if (j.estado === 'in' && j.periodo >= 4 && d !== null && d <= 5) saida.push('Final apertado: ' + d + ' ponto' + (d === 1 ? '' : 's') + ' de diferença!');
    if (j.estado === 'post' && j.periodo > 4) saida.push('Precisou de ' + nomePeriodo(j.periodo) + '.');
    if (j.estado === 'post' && d !== null && d <= 3) saida.push('Decidido nos detalhes: ' + d + ' ponto' + (d === 1 ? '' : 's') + '.');
    [j.casa, j.fora].forEach(function (t) {
      if (t.cestinha && t.cestinha.pontos >= 40) saida.push(t.cestinha.nome + ' fez ' + t.cestinha.pontos + ' pontos!');
    });
    return saida.slice(0, 2);
  }

  /** Linha curta do jogo, para a assistente. */
  function resumoDoJogo(j, horaCurta) {
    var placar = j.casa.placar !== null && j.fora.placar !== null && j.estado !== 'pre'
      ? ' ' + j.fora.placar + ' x ' + j.casa.placar : '';
    return j.fora.nome + ' @ ' + j.casa.nome + placar + ' (' + situacaoDoJogo(j, horaCurta) + ')';
  }

  /* ---------------------------- minijogo de arremesso ---------------------------- */

  var FISICA = {
    g: 9.8,
    aro: 3.05,          // altura do aro (m)
    raioAro: 0.23,      // do centro do aro até a borda (m)
    raioBola: 0.12,
    tabelaX: 0.375,     // tabela fica atrás do aro
    tabelaBaixo: 2.9,
    tabelaCima: 3.95,
    soltura: 2.3,       // altura em que a bola sai da mão
    mira: 0.04,         // mira um pouco depois do centro do aro
    tabelaQuique: 0.75, // quanto a bola volta ao bater na tabela
    sensibilidade: 0.1, // quanto um erro na barra muda a força
    foraDaFaixa: 4,     // fora da faixa verde o erro pesa bem mais (forte demais não vira cesta de tabela)
    linhaDeTres: 6.75   // regra da FIBA
  };

  var DISTANCIAS = [2.5, 3.4, 4.57, 5.2, 5.8, 6.3, 6.9, 7.24, 7.8, 8.5];

  /** Dez arremessos do desafio do dia: as mesmas posições para o dia todo. */
  function desafioDoDia(chave) {
    var ordem = N.embaralhar(DISTANCIAS, diaNumero(chave) * 13 + 5);
    return ordem.map(function (d) {
      return { distancia: d, pontos: d >= FISICA.linhaDeTres ? 3 : 2 };
    });
  }

  /** Largura da faixa verde da barra de força (mais estreita de longe). */
  function larguraDaFaixa(distancia) {
    return Math.max(0.06, Math.min(0.16, 0.16 - (distancia - 2.5) * 0.017));
  }

  /** Tempo de uma ida e volta da barra (mais rápida de longe). */
  function periodoDaBarra(distancia) {
    return Math.round((1.8 - (distancia - 2.5) * 0.08) * 1000);
  }

  var CENTRO_DA_FAIXA = 0.75;

  /** Posição da barra (0 a 1) depois de "ms" segurando: sobe e desce sem parar. */
  function forcaNoTempo(ms, periodoMs) {
    var fase = (ms % periodoMs) / periodoMs;
    return fase < 0.5 ? fase * 2 : 2 - fase * 2;
  }

  /** Ângulo de saída: de perto a bola sobe mais, senão raspa na frente do aro. */
  function anguloDoArremesso(distancia) {
    return 60 - (distancia - 2.5) * 1.2;
  }

  /** Velocidade que leva a bola um pouco além do centro do aro (mira no fundo do aro). */
  function velocidadeIdeal(distancia) {
    var t = anguloDoArremesso(distancia) * Math.PI / 180;
    var dx = distancia + FISICA.mira;
    var dy = FISICA.aro - FISICA.soltura;
    var den = 2 * Math.cos(t) * Math.cos(t) * (dx * Math.tan(t) - dy);
    return Math.sqrt(FISICA.g * dx * dx / den);
  }

  /**
   * Simula o arremesso de "distancia" metros com a barra em "forca" (0 a 1).
   * Física simples, passo de 1/240 s, com batida no aro, na tabela e no chão.
   * Devolve { cesta, swish, tocouAro, tocouTabela, quadros: [{x, y}] (60 por segundo) }.
   */
  function simularArremesso(distancia, forca) {
    var F = FISICA;
    var largura = larguraDaFaixa(distancia);
    var desvio = forca - CENTRO_DA_FAIXA;
    var k = F.sensibilidade / (largura * distancia);
    var foraDaFaixa = Math.max(0, Math.abs(desvio) - largura / 2) * (desvio < 0 ? -1 : 1);
    var fator = Math.max(0.45, Math.min(1.8, 1 + desvio * k + foraDaFaixa * F.foraDaFaixa));
    var v = velocidadeIdeal(distancia) * fator;
    var t = anguloDoArremesso(distancia) * Math.PI / 180;
    var x = -distancia;
    var y = F.soltura;
    var vx = v * Math.cos(t);
    var vy = v * Math.sin(t);
    var dt = 1 / 240;
    var aros = [{ x: -F.raioAro, y: F.aro }, { x: F.raioAro, y: F.aro }];
    var raioBatida = F.raioBola + 0.012;
    var r = { cesta: false, swish: false, tocouAro: false, tocouTabela: false, quadros: [] };
    var quiques = 0;
    for (var passo = 0; passo < 240 * 4; passo++) {
      var yAntes = y;
      vy -= F.g * dt;
      x += vx * dt;
      y += vy * dt;

      for (var i = 0; i < aros.length; i++) {
        var a = aros[i];
        var dx = x - a.x;
        var dy = y - a.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < raioBatida && dist > 0) {
          var nx = dx / dist;
          var ny = dy / dist;
          var vn = vx * nx + vy * ny;
          if (vn < 0) {
            vx -= 1.5 * vn * nx;
            vy -= 1.5 * vn * ny;
            vx *= 0.92;
            vy *= 0.92;
          }
          x = a.x + nx * raioBatida;
          y = a.y + ny * raioBatida;
          r.tocouAro = true;
        }
      }

      if (vx > 0 && x + F.raioBola >= F.tabelaX && x < F.tabelaX + 0.05 &&
          y >= F.tabelaBaixo - F.raioBola && y <= F.tabelaCima + F.raioBola) {
        x = F.tabelaX - F.raioBola;
        vx = -vx * F.tabelaQuique;
        r.tocouTabela = true;
      }

      if (!r.cesta && vy < 0 && yAntes >= F.aro && y < F.aro &&
          x > -F.raioAro + 0.03 && x < F.raioAro - 0.03) {
        r.cesta = true;
        r.swish = !r.tocouAro && !r.tocouTabela;
        vx *= 0.3; // a rede segura a bola
      }

      if (y < F.raioBola) {
        y = F.raioBola;
        vy = -vy * 0.55;
        vx *= 0.8;
        quiques += 1;
      }

      if (passo % 4 === 0) r.quadros.push({ x: x, y: y });
      if (quiques >= 2 || x < -distancia - 3 || x > 3) break;
    }
    return r;
  }

  /** Pontos de um arremesso: 2 ou 3, e +1 se for swish. */
  function pontosDoArremesso(posicao, resultado) {
    if (!resultado.cesta) return 0;
    return posicao.pontos + (resultado.swish ? 1 : 0);
  }

  return {
    HOST_PLACAR: HOST_PLACAR,
    urlPlacar: urlPlacar,
    TIMES: TIMES,
    timeValido: timeValido,
    CURIOSIDADES: CURIOSIDADES,
    PERGUNTAS: PERGUNTAS,
    curiosidadeDoDia: curiosidadeDoDia,
    perguntasDoDia: perguntasDoDia,
    opcoesDaPergunta: opcoesDaPergunta,
    normalizarPlacar: normalizarPlacar,
    limparJogos: limparJogos,
    marcarCopiaAntiga: marcarCopiaAntiga,
    situacaoDoJogo: situacaoDoJogo,
    jogoEmDestaque: jogoEmDestaque,
    emocoes: emocoes,
    resumoDoJogo: resumoDoJogo,
    FISICA: FISICA,
    CENTRO_DA_FAIXA: CENTRO_DA_FAIXA,
    desafioDoDia: desafioDoDia,
    larguraDaFaixa: larguraDaFaixa,
    periodoDaBarra: periodoDaBarra,
    forcaNoTempo: forcaNoTempo,
    velocidadeIdeal: velocidadeIdeal,
    simularArremesso: simularArremesso,
    pontosDoArremesso: pontosDoArremesso
  };
});
