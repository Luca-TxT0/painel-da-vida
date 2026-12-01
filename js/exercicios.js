/*
 * Painel da Vida — biblioteca de exercícios em casa e plano semanal.
 *
 * Todos os exercícios principais são SEM equipamento (no máximo uma parede, o chão
 * ou uma cadeira firme como apoio opcional). Os de basquete precisam de bola e só
 * aparecem como opção no sábado.
 *
 * Sem contagem de calorias e sem metas de peso: o foco é movimento, constância e
 * respeito ao próprio ritmo.
 */
(function (raiz, fabrica) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrica();
  } else {
    raiz.PDV = raiz.PDV || {};
    raiz.PDV.exercicios = fabrica();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var NIVEIS = ['iniciante', 'intermediario', 'avancado'];

  var GRUPOS = {
    pernas: 'Pernas',
    core: 'Core',
    empurrar: 'Empurrar',
    costas: 'Costas',
    cardio: 'Cardio de baixo impacto',
    corpo: 'Corpo inteiro',
    mobilidade: 'Mobilidade',
    alongamento: 'Alongamento e respiração',
    basquete: 'Basquete (precisa de bola)'
  };

  /** Repetições por nível. sufixo: "por perna", "por lado", "toques"... (padrão: "repetições") */
  function reps(ini, inter, avanc, sufixo, ritmo) {
    return { tipo: 'reps', valores: [ini, inter, avanc], sufixo: sufixo || '', ritmo: ritmo || 2.5 };
  }
  /** Tempo (segundos) por nível. */
  function tempo(ini, inter, avanc, sufixo) {
    return { tipo: 'tempo', valores: [ini, inter, avanc], sufixo: sufixo || '' };
  }

  var EXERCICIOS = [
    /* ---------------------------- Pernas ---------------------------- */
    {
      id: 'agachamento', nome: 'Agachamento livre', grupo: 'pernas',
      musculos: 'Quadríceps, glúteos e posteriores de coxa',
      passos: [
        'Fique em pé com os pés na largura dos ombros e as pontas levemente para fora.',
        'Leve o quadril para trás e para baixo, como quem vai sentar, com o peito aberto e os calcanhares no chão.',
        'Desça até onde for confortável e suba empurrando o chão com o pé inteiro.'
      ],
      erro: 'Deixar os joelhos caírem para dentro ou tirar os calcanhares do chão.',
      facil: 'Sente e levante de uma cadeira firme, usando-a como guia de profundidade.',
      dificil: 'Faça uma pausa de 3 segundos embaixo ou desça contando 4 segundos.',
      dose: reps(10, 15, 20)
    },
    {
      id: 'afundo', nome: 'Afundo alternado', grupo: 'pernas',
      musculos: 'Quadríceps, glúteos e equilíbrio',
      passos: [
        'Em pé, dê um passo largo à frente com uma das pernas.',
        'Desça o joelho de trás em direção ao chão, com o tronco reto e o joelho da frente alinhado ao pé.',
        'Empurre o chão com o pé da frente para voltar e troque de perna.'
      ],
      erro: 'Deixar o joelho da frente desabar para dentro ou inclinar o tronco à frente.',
      facil: 'Faça o afundo parado, sem voltar o pé, com uma das mãos apoiada na parede.',
      dificil: 'Dê o passo para trás (afundo reverso) e segure 2 segundos embaixo.',
      dose: reps(6, 10, 12, 'por perna', 3)
    },
    {
      id: 'ponte', nome: 'Ponte de glúteo', grupo: 'pernas',
      musculos: 'Glúteos, posteriores de coxa e core',
      passos: [
        'Deite de barriga para cima, joelhos dobrados e pés no chão na largura do quadril.',
        'Contraia o abdômen e empurre o chão com os calcanhares, subindo o quadril até alinhar joelhos, quadril e ombros.',
        'Segure 1 segundo no alto e desça devagar.'
      ],
      erro: 'Subir arqueando a lombar em vez de apertar os glúteos.',
      facil: 'Suba só até a metade do caminho.',
      dificil: 'Faça com uma perna só, mantendo a outra estendida no ar.',
      dose: reps(10, 15, 20, '', 3)
    },
    {
      id: 'panturrilha', nome: 'Elevação de panturrilha', grupo: 'pernas',
      musculos: 'Panturrilhas e tornozelos',
      passos: [
        'Fique em pé, pés na largura do quadril, mãos apoiadas de leve numa parede.',
        'Suba na ponta dos pés o mais alto que conseguir.',
        'Desça devagar até apoiar os calcanhares de novo.'
      ],
      erro: 'Fazer rápido demais, quicando, sem controlar a descida.',
      facil: 'Faça sentado, empurrando os joelhos para baixo com as mãos.',
      dificil: 'Faça com uma perna só, na beira de um degrau, segurando no corrimão.',
      dose: reps(12, 18, 25, '', 2)
    },
    {
      id: 'cadeirinha', nome: 'Cadeirinha na parede', grupo: 'pernas',
      musculos: 'Quadríceps e glúteos',
      passos: [
        'Encoste as costas numa parede e afaste os pés cerca de dois palmos dela.',
        'Deslize para baixo até os joelhos ficarem perto de 90 graus, alinhados com os pés.',
        'Segure a posição respirando normalmente.'
      ],
      erro: 'Prender a respiração ou deixar os joelhos passarem muito à frente dos pés.',
      facil: 'Fique mais alto, com os joelhos menos dobrados.',
      dificil: 'Desça até 90 graus e tire um pé do chão por alguns segundos, alternando.',
      dose: tempo(20, 40, 60)
    },
    {
      id: 'afundo-lateral', nome: 'Afundo lateral', grupo: 'pernas',
      musculos: 'Glúteos, parte interna da coxa e quadríceps',
      passos: [
        'Fique em pé com os pés bem afastados e as pontas para a frente.',
        'Leve o quadril para trás e dobre um joelho, deixando a outra perna esticada.',
        'Empurre o chão para voltar ao centro e troque de lado.'
      ],
      erro: 'Dobrar o tronco para a frente em vez de levar o quadril para trás.',
      facil: 'Desça pouco, mantendo o movimento curto.',
      dificil: 'Emende os lados sem pausa no centro, descendo devagar.',
      dose: reps(6, 8, 12, 'por lado', 3)
    },
    {
      id: 'aviao', nome: 'Avião (terra com uma perna)', grupo: 'pernas',
      musculos: 'Posteriores de coxa, glúteos e equilíbrio',
      passos: [
        'Em pé, apoie o peso numa perna com o joelho levemente dobrado.',
        'Incline o tronco à frente levando a outra perna para trás, até o corpo ficar quase paralelo ao chão.',
        'Volte devagar, apertando o glúteo da perna de apoio.'
      ],
      erro: 'Girar o quadril para o lado ou curvar as costas.',
      facil: 'Mantenha a ponta do pé de trás no chão ou apoie uma das mãos na parede.',
      dificil: 'Faça sem apoio, com 2 segundos de pausa na posição mais baixa.',
      dose: reps(6, 8, 10, 'por perna', 4)
    },
    {
      id: 'agachamento-sumo', nome: 'Agachamento sumô', grupo: 'pernas',
      musculos: 'Glúteos, parte interna da coxa e quadríceps',
      passos: [
        'Afaste bem os pés, com as pontas viradas para fora.',
        'Desça com o tronco ereto e os joelhos apontando na direção dos pés.',
        'Suba apertando os glúteos no final.'
      ],
      erro: 'Deixar os joelhos fecharem para dentro durante a subida.',
      facil: 'Diminua a descida e apoie as mãos nas coxas.',
      dificil: 'Fique 3 segundos embaixo e termine subindo na ponta dos pés.',
      dose: reps(10, 14, 18)
    },

    /* ---------------------------- Core ---------------------------- */
    {
      id: 'prancha', nome: 'Prancha', grupo: 'core',
      musculos: 'Abdômen, core e ombros',
      passos: [
        'Apoie antebraços e pontas dos pés no chão, com os cotovelos abaixo dos ombros.',
        'Alinhe cabeça, costas e quadril, contraindo abdômen e glúteos.',
        'Segure a posição respirando de forma contínua.'
      ],
      erro: 'Deixar o quadril cair, arqueando a lombar, ou empiná-lo demais.',
      facil: 'Apoie os joelhos no chão, mantendo a linha dos joelhos aos ombros.',
      dificil: 'Alterne tirar um pé do chão por 2 segundos de cada vez.',
      dose: tempo(20, 35, 50)
    },
    {
      id: 'prancha-lateral', nome: 'Prancha lateral', grupo: 'core',
      musculos: 'Oblíquos, glúteo médio e ombros',
      passos: [
        'Deite de lado e apoie o antebraço com o cotovelo abaixo do ombro.',
        'Suba o quadril até o corpo ficar reto da cabeça aos pés.',
        'Segure respirando e depois troque de lado.'
      ],
      erro: 'Deixar o quadril afundar ou rolar o corpo para a frente.',
      facil: 'Mantenha os joelhos dobrados e apoiados no chão.',
      dificil: 'Eleve a perna de cima alguns centímetros durante a prancha.',
      dose: tempo(15, 25, 40, 'por lado')
    },
    {
      id: 'inseto-morto', nome: 'Inseto morto', grupo: 'core',
      musculos: 'Core profundo e estabilizadores da lombar',
      passos: [
        'Deite de costas com os braços apontando para o teto e os joelhos dobrados a 90 graus no ar.',
        'Estenda devagar um braço para trás e a perna oposta à frente, sem tirar a lombar do chão.',
        'Volte ao centro e troque o lado.'
      ],
      erro: 'Arquear a lombar quando a perna desce.',
      facil: 'Mexa só as pernas, mantendo os braços parados para o teto.',
      dificil: 'Faça em câmera lenta, contando 4 segundos para estender.',
      dose: reps(6, 10, 12, 'por lado', 3)
    },
    {
      id: 'perdigueiro', nome: 'Perdigueiro', grupo: 'core',
      musculos: 'Core, lombar e glúteos',
      passos: [
        'Fique em quatro apoios: mãos abaixo dos ombros e joelhos abaixo do quadril.',
        'Estenda um braço à frente e a perna oposta para trás, até ficarem na linha do tronco.',
        'Segure 2 segundos, volte e troque o lado.'
      ],
      erro: 'Girar o quadril ou levantar a perna acima da linha do corpo.',
      facil: 'Estenda só a perna ou só o braço de cada vez.',
      dificil: 'Ao voltar, encoste cotovelo e joelho embaixo do corpo antes de estender de novo.',
      dose: reps(6, 8, 12, 'por lado', 4)
    },
    {
      id: 'abdominal', nome: 'Abdominal curto', grupo: 'core',
      musculos: 'Reto abdominal',
      passos: [
        'Deite de costas com os joelhos dobrados, pés no chão e mãos cruzadas no peito.',
        'Solte o ar e enrole o tronco, tirando só as escápulas do chão.',
        'Desça devagar, sem relaxar totalmente entre as repetições.'
      ],
      erro: 'Puxar o pescoço com as mãos ou subir com impulso.',
      facil: 'Deslize as mãos pelas coxas até os joelhos para guiar o movimento.',
      dificil: 'Faça com os braços estendidos acima da cabeça.',
      dose: reps(10, 15, 20)
    },
    {
      id: 'elevacao-pernas', nome: 'Elevação de pernas deitado', grupo: 'core',
      musculos: 'Abdômen (parte de baixo) e flexores do quadril',
      passos: [
        'Deite de costas com as mãos ao lado do corpo ou embaixo do quadril.',
        'Com as pernas juntas e os joelhos levemente dobrados, suba as pernas até apontarem para o teto.',
        'Desça devagar só até onde conseguir manter a lombar encostada no chão.'
      ],
      erro: 'Deixar a lombar descolar do chão na descida.',
      facil: 'Dobre os joelhos a 90 graus e desça tocando um pé de cada vez no chão.',
      dificil: 'Desça as pernas estendidas bem devagar e pare a poucos centímetros do chão.',
      dose: reps(8, 12, 15, '', 3)
    },
    {
      id: 'escalador', nome: 'Escalador', grupo: 'core',
      musculos: 'Core, ombros e condicionamento',
      passos: [
        'Comece em prancha alta, com as mãos abaixo dos ombros.',
        'Traga um joelho em direção ao peito e volte.',
        'Alterne as pernas num ritmo que permita manter o quadril estável.'
      ],
      erro: 'Subir o quadril ou deixar os ombros passarem muito à frente das mãos.',
      facil: 'Faça devagar, tocando o pé no chão a cada passo, com as mãos num sofá firme.',
      dificil: 'Acelere mantendo a prancha firme ou leve o joelho em direção ao cotovelo oposto.',
      dose: tempo(20, 30, 40)
    },

    /* ---------------------------- Empurrar ---------------------------- */
    {
      id: 'flexao', nome: 'Flexão de braço', grupo: 'empurrar',
      musculos: 'Peitoral, tríceps e ombros',
      passos: [
        'Apoie as mãos no chão um pouco mais afastadas que os ombros, com o corpo reto em prancha.',
        'Dobre os cotovelos levando o peito em direção ao chão, com os cotovelos a uns 45 graus do corpo.',
        'Empurre o chão para voltar, sem perder a linha do corpo.'
      ],
      erro: 'Deixar o quadril cair ou abrir os cotovelos para os lados.',
      facil: 'Apoie as mãos numa parede ou numa mesa firme (quanto mais alto, mais fácil).',
      dificil: 'Desça em 3 segundos ou apoie os pés num degrau.',
      dose: reps(6, 10, 15, '', 3)
    },
    {
      id: 'flexao-fechada', nome: 'Flexão fechada', grupo: 'empurrar',
      musculos: 'Tríceps e peitoral',
      passos: [
        'Fique em prancha alta com as mãos próximas, abaixo do peito.',
        'Desça mantendo os cotovelos colados ao corpo.',
        'Empurre de volta até estender os braços.'
      ],
      erro: 'Abrir os cotovelos ou encolher os ombros perto das orelhas.',
      facil: 'Faça com os joelhos apoiados ou com as mãos numa mesa firme.',
      dificil: 'Faça uma pausa de 2 segundos embaixo.',
      dose: reps(4, 8, 12, '', 3)
    },
    {
      id: 'flexao-pike', nome: 'Flexão pike (ombros)', grupo: 'empurrar',
      musculos: 'Ombros e tríceps',
      passos: [
        'Comece em quatro apoios e suba o quadril, formando um V invertido.',
        'Dobre os cotovelos levando o topo da cabeça em direção ao chão, entre as mãos.',
        'Empurre de volta até estender os braços.'
      ],
      erro: 'Transformar o movimento numa flexão comum, baixando o quadril.',
      facil: 'Diminua a descida e aproxime os pés das mãos.',
      dificil: 'Apoie os pés num degrau ou sofá firme para elevar o quadril.',
      dose: reps(5, 8, 12, '', 3)
    },
    {
      id: 'toque-ombro', nome: 'Prancha com toque no ombro', grupo: 'empurrar',
      musculos: 'Ombros, peitoral e core',
      passos: [
        'Fique em prancha alta com os pés um pouco afastados.',
        'Tire uma das mãos do chão e toque o ombro oposto.',
        'Volte a mão e alterne, sem balançar o quadril.'
      ],
      erro: 'Rebolar o quadril de um lado para o outro.',
      facil: 'Faça com os joelhos apoiados no chão.',
      dificil: 'Junte os pés para ter menos base de apoio.',
      dose: reps(10, 16, 24, 'toques', 1.5)
    },
    {
      id: 'flexao-negativa', nome: 'Flexão negativa', grupo: 'empurrar',
      musculos: 'Peitoral, tríceps e core',
      passos: [
        'Comece em prancha alta.',
        'Desça o corpo inteiro bem devagar, contando 4 segundos, até perto do chão.',
        'Apoie os joelhos para voltar ao alto e repita.'
      ],
      erro: 'Desabar no meio da descida.',
      facil: 'Faça a descida com as mãos apoiadas numa mesa firme.',
      dificil: 'Desça em 6 segundos e emende uma flexão completa no final.',
      dose: reps(4, 6, 8, '', 7)
    },
    {
      id: 'prancha-sobe-desce', nome: 'Prancha sobe e desce', grupo: 'empurrar',
      musculos: 'Tríceps, ombros e core',
      passos: [
        'Comece em prancha nos antebraços.',
        'Apoie uma mão de cada vez para subir até a prancha alta.',
        'Desça um antebraço de cada vez e alterne o braço que começa.'
      ],
      erro: 'Balançar o quadril a cada troca de apoio.',
      facil: 'Faça com os joelhos apoiados.',
      dificil: 'Faça mais rápido sem perder o alinhamento do corpo.',
      dose: reps(6, 10, 14, '', 4)
    },

    /* ---------------------------- Costas ---------------------------- */
    {
      id: 'superman', nome: 'Super-homem', grupo: 'costas',
      musculos: 'Lombar, glúteos e costas',
      passos: [
        'Deite de bruços com os braços estendidos à frente.',
        'Tire do chão, ao mesmo tempo, braços, peito e pernas, olhando para o chão.',
        'Segure 2 segundos e desça devagar.'
      ],
      erro: 'Jogar a cabeça para trás e forçar o pescoço.',
      facil: 'Levante só os braços ou só as pernas de cada vez.',
      dificil: 'Segure 5 segundos no alto em cada repetição.',
      dose: reps(8, 12, 15, '', 3.5)
    },
    {
      id: 'ytw', nome: 'Y-T-W de bruços', grupo: 'costas',
      musculos: 'Costas superiores e parte de trás dos ombros',
      passos: [
        'Deite de bruços com a testa apoiada numa toalha dobrada ou no chão.',
        'Eleve os braços formando um Y, depois um T e depois um W, aproximando as escápulas.',
        'Segure 2 segundos em cada letra e desça devagar.'
      ],
      erro: 'Subir os ombros em direção às orelhas.',
      facil: 'Faça só o T e o W, com amplitude menor.',
      dificil: 'Segure 5 segundos em cada letra.',
      dose: reps(4, 6, 8, 'de cada letra', 9)
    },
    {
      id: 'nado-no-chao', nome: 'Nado no chão', grupo: 'costas',
      musculos: 'Costas, lombar e glúteos',
      passos: [
        'Deite de bruços com os braços estendidos à frente.',
        'Tire braços e pernas um pouco do chão.',
        'Alterne braço e perna opostos em movimentos curtos, como se nadasse.'
      ],
      erro: 'Forçar o pescoço olhando para a frente.',
      facil: 'Mexa um braço e a perna oposta de cada vez, com pausas.',
      dificil: 'Mantenha o peito mais alto e acelere sem perder o controle.',
      dose: tempo(20, 30, 40)
    },
    {
      id: 'anjo-invertido', nome: 'Anjo invertido', grupo: 'costas',
      musculos: 'Costas superiores, ombros e postura',
      passos: [
        'Deite de bruços com os braços ao lado do corpo, palmas para baixo, um pouco fora do chão.',
        'Leve os braços pelo ar em arco até acima da cabeça, como um anjo na areia.',
        'Volte pelo mesmo caminho sem encostar os braços no chão.'
      ],
      erro: 'Deixar os braços caírem e encostarem no chão no meio do movimento.',
      facil: 'Faça um arco menor e descanse os braços no chão entre as repetições.',
      dificil: 'Segure 2 segundos com os braços acima da cabeça.',
      dose: reps(6, 10, 12, '', 4)
    },
    {
      id: 'prancha-invertida', nome: 'Prancha invertida', grupo: 'costas',
      musculos: 'Glúteos, posteriores de coxa, costas e ombros',
      passos: [
        'Sente com as pernas estendidas e as mãos no chão atrás do quadril, dedos apontando para os pés.',
        'Empurre o chão e suba o quadril até alinhar o corpo dos ombros aos calcanhares.',
        'Segure olhando para cima, sem deixar o quadril cair.'
      ],
      erro: 'Deixar o quadril cair ou encolher os ombros.',
      facil: 'Dobre os joelhos com os pés no chão (posição de mesa).',
      dificil: 'Alterne elevar uma perna estendida por 2 segundos.',
      dose: tempo(15, 25, 35)
    },
    {
      id: 'flexao-escapulas', nome: 'Flexão de escápulas', grupo: 'costas',
      musculos: 'Serrátil, costas superiores e estabilidade dos ombros',
      passos: [
        'Fique em prancha alta com os braços estendidos.',
        'Sem dobrar os cotovelos, deixe o peito afundar aproximando as escápulas.',
        'Empurre o chão afastando as escápulas e arredondando levemente as costas.'
      ],
      erro: 'Dobrar os cotovelos e transformar o movimento numa flexão comum.',
      facil: 'Faça com os joelhos apoiados ou com as mãos na parede.',
      dificil: 'Faça em prancha com um pé fora do chão.',
      dose: reps(8, 12, 15, '', 2.5)
    },

    /* ---------------------------- Cardio de baixo impacto ---------------------------- */
    {
      id: 'marcha', nome: 'Marcha no lugar', grupo: 'cardio',
      musculos: 'Pernas e condicionamento',
      passos: [
        'Fique em pé com a postura alta e os ombros relaxados.',
        'Marche no lugar elevando os joelhos e balançando os braços.',
        'Mantenha um ritmo em que ainda dá para falar frases curtas.'
      ],
      erro: 'Encurvar os ombros e olhar para baixo.',
      facil: 'Eleve menos os joelhos e reduza o ritmo.',
      dificil: 'Eleve os joelhos até a altura do quadril e acelere.',
      dose: tempo(60, 90, 120)
    },
    {
      id: 'polichinelo-sem-salto', nome: 'Polichinelo sem salto', grupo: 'cardio',
      musculos: 'Pernas, ombros e condicionamento',
      passos: [
        'Fique em pé com os pés juntos e os braços ao lado do corpo.',
        'Leve um pé para o lado enquanto sobe os braços acima da cabeça.',
        'Volte ao centro e alterne o lado.'
      ],
      erro: 'Fazer o movimento pela metade, com os braços tortos.',
      facil: 'Suba os braços só até a altura dos ombros.',
      dificil: 'Faça o polichinelo tradicional, com salto, se as articulações permitirem.',
      dose: tempo(30, 40, 50)
    },
    {
      id: 'joelho-ao-peito', nome: 'Joelho ao peito em pé', grupo: 'cardio',
      musculos: 'Core, flexores do quadril e condicionamento',
      passos: [
        'Fique em pé com os braços estendidos acima da cabeça.',
        'Suba um joelho enquanto puxa os braços para baixo, em direção a ele.',
        'Volte e alterne o lado num ritmo constante.'
      ],
      erro: 'Curvar as costas em vez de subir o joelho.',
      facil: 'Faça devagar e suba o joelho só até onde for confortável.',
      dificil: 'Acelere ou faça duas vezes seguidas com a mesma perna antes de trocar.',
      dose: tempo(30, 40, 50)
    },
    {
      id: 'deslocamento-lateral', nome: 'Deslocamento lateral', grupo: 'cardio',
      musculos: 'Pernas, glúteos e agilidade',
      passos: [
        'Fique em base atlética: pés afastados, joelhos levemente dobrados e peito aberto.',
        'Dê passos laterais rápidos para um lado, sem cruzar os pés.',
        'Depois de 3 ou 4 passos, volte para o outro lado.'
      ],
      erro: 'Ficar com as pernas esticadas e o corpo alto.',
      facil: 'Dê passos mais lentos e curtos.',
      dificil: 'Desça mais a base e toque o chão com a mão no fim de cada lado.',
      dose: tempo(20, 30, 40)
    },
    {
      id: 'socos-no-ar', nome: 'Socos no ar', grupo: 'cardio',
      musculos: 'Ombros, braços, core e condicionamento',
      passos: [
        'Fique em base: um pé à frente, joelhos levemente dobrados e mãos perto do rosto.',
        'Solte socos retos alternados, girando levemente o tronco.',
        'Volte a mão para a guarda depois de cada soco.'
      ],
      erro: 'Travar os cotovelos no final do soco.',
      facil: 'Faça socos mais lentos, sem girar o tronco.',
      dificil: 'Acrescente uma pequena esquiva, dobrando os joelhos, a cada 4 socos.',
      dose: tempo(30, 45, 60)
    },
    {
      id: 'agachamento-alcance', nome: 'Agachamento com alcance', grupo: 'cardio',
      musculos: 'Pernas, ombros e condicionamento',
      passos: [
        'Fique em pé com os pés na largura dos ombros.',
        'Agache levando as mãos em direção ao chão, entre os pés.',
        'Ao subir, estenda os braços para o alto e fique na ponta dos pés.'
      ],
      erro: 'Arredondar as costas para alcançar o chão.',
      facil: 'Faça um agachamento curto e leve as mãos só até os joelhos.',
      dificil: 'Termine a subida com um pequeno salto, aterrissando com suavidade.',
      dose: reps(10, 14, 18)
    },
    {
      id: 'caminhada', nome: 'Caminhada leve em casa', grupo: 'cardio',
      musculos: 'Coração, pernas e cabeça arejada',
      passos: [
        'Dentro de casa: caminhe no lugar ou ida e volta num corredor, com tênis confortável.',
        'Mantenha um ritmo em que dá para conversar sem ficar sem fôlego, balançando os braços.',
        'Nos últimos minutos, diminua o passo aos poucos.'
      ],
      erro: 'Começar rápido demais e ter que parar logo.',
      facil: 'Divida em dois blocos curtos ao longo do dia.',
      dificil: 'Inclua subidas ou trechos de 1 minuto um pouco mais rápidos.',
      dose: tempo(900, 1500, 2100)
    },

    /* ---------------------------- Corpo inteiro ---------------------------- */
    {
      id: 'burpee-adaptado', nome: 'Burpee adaptado', grupo: 'corpo',
      musculos: 'Corpo inteiro e condicionamento',
      passos: [
        'Em pé, agache e apoie as mãos no chão.',
        'Leve um pé de cada vez para trás até ficar em prancha.',
        'Traga um pé de cada vez de volta e levante.'
      ],
      erro: 'Deixar o quadril cair na hora da prancha.',
      facil: 'Apoie as mãos numa cadeira firme encostada na parede.',
      dificil: 'Pule com os pés para trás e para a frente, inclua uma flexão e termine com um salto.',
      dose: reps(5, 8, 12, '', 5)
    },
    {
      id: 'minhoca', nome: 'Minhoca', grupo: 'corpo',
      musculos: 'Posteriores de coxa, ombros e core',
      passos: [
        'Em pé, dobre o tronco e apoie as mãos no chão (dobre os joelhos se precisar).',
        'Caminhe com as mãos para a frente até ficar em prancha alta.',
        'Caminhe com as mãos de volta e suba devagar.'
      ],
      erro: 'Deixar o quadril cair quando chega na prancha.',
      facil: 'Caminhe só até a metade do caminho antes de voltar.',
      dificil: 'Ao chegar na prancha, faça uma flexão antes de voltar.',
      dose: reps(4, 6, 8, '', 7)
    },
    {
      id: 'urso', nome: 'Caminhada do urso', grupo: 'corpo',
      musculos: 'Ombros, core, quadríceps e coordenação',
      passos: [
        'Fique em quatro apoios e tire os joelhos uns três dedos do chão.',
        'Ande para a frente movendo mão e pé opostos ao mesmo tempo, em passos curtos.',
        'Ande para trás do mesmo jeito, mantendo as costas retas.'
      ],
      erro: 'Subir muito o quadril ou deixar os joelhos tocarem o chão.',
      facil: 'Fique parado na posição de urso, só segurando o tempo.',
      dificil: 'Ande mais devagar, com o quadril bem baixo e estável.',
      dose: tempo(20, 30, 40)
    },

    /* ---------------------------- Mobilidade ---------------------------- */
    {
      id: 'gato-vaca', nome: 'Gato e vaca', grupo: 'mobilidade',
      musculos: 'Mobilidade da coluna',
      passos: [
        'Fique em quatro apoios, mãos abaixo dos ombros e joelhos abaixo do quadril.',
        'Ao soltar o ar, arredonde as costas levando o queixo em direção ao peito.',
        'Ao puxar o ar, afunde o meio das costas e olhe levemente para a frente.'
      ],
      erro: 'Fazer rápido, sem acompanhar a respiração.',
      facil: 'Faça sentado numa cadeira, com as mãos nos joelhos.',
      dificil: 'Faça mais devagar, movendo a coluna por partes, de baixo para cima.',
      dose: reps(8, 10, 12, '', 4)
    },
    {
      id: 'circulos-quadril', nome: 'Círculos de quadril', grupo: 'mobilidade',
      musculos: 'Mobilidade do quadril',
      passos: [
        'Fique em quatro apoios.',
        'Levante um joelho para o lado e desenhe círculos grandes no ar com ele.',
        'Faça os círculos nos dois sentidos e troque de perna.'
      ],
      erro: 'Girar o tronco junto, em vez de mover só o quadril.',
      facil: 'Faça círculos menores.',
      dificil: 'Faça círculos maiores e mais lentos, pausando no ponto mais difícil.',
      dose: reps(5, 8, 10, 'por lado', 3)
    },
    {
      id: 'livro-aberto', nome: 'Livro aberto', grupo: 'mobilidade',
      musculos: 'Mobilidade da coluna torácica e peitoral',
      passos: [
        'Deite de lado com os joelhos dobrados à frente e os braços estendidos juntos.',
        'Abra o braço de cima em arco até o outro lado, girando o tronco e olhando para a mão.',
        'Volte devagar e repita; depois troque de lado.'
      ],
      erro: 'Deixar os joelhos se separarem durante o giro.',
      facil: 'Abra só até onde for confortável.',
      dificil: 'Segure 3 segundos aberto, soltando o ar.',
      dose: reps(6, 8, 10, 'por lado', 4)
    },
    {
      id: 'tornozelo-parede', nome: 'Tornozelo na parede', grupo: 'mobilidade',
      musculos: 'Mobilidade do tornozelo e panturrilha',
      passos: [
        'Fique de frente para a parede, com um pé a cerca de um palmo dela.',
        'Leve o joelho em direção à parede sem tirar o calcanhar do chão.',
        'Volte e repita; depois troque de pé.'
      ],
      erro: 'Deixar o calcanhar subir ou o joelho cair para dentro.',
      facil: 'Aproxime o pé da parede.',
      dificil: 'Afaste o pé um pouco mais a cada série.',
      dose: reps(8, 10, 12, 'por lado', 2)
    },
    {
      id: 'agachamento-profundo', nome: 'Agachamento profundo parado', grupo: 'mobilidade',
      musculos: 'Mobilidade de quadril e tornozelo',
      passos: [
        'Afaste os pés na largura dos ombros, com as pontas um pouco para fora.',
        'Desça até o agachamento mais fundo que for confortável, com os calcanhares no chão.',
        'Fique respirando e use os cotovelos para afastar levemente os joelhos.'
      ],
      erro: 'Forçar a descida com dor ou com os calcanhares fora do chão.',
      facil: 'Segure no batente de uma porta ou num móvel firme para se apoiar.',
      dificil: 'Fique mais tempo e alterne o peso de um pé para o outro.',
      dose: tempo(20, 30, 45)
    },
    {
      id: 'afundo-rotacao', nome: 'Afundo com rotação', grupo: 'mobilidade',
      musculos: 'Quadril, posteriores de coxa e coluna torácica',
      passos: [
        'Dê um passo largo à frente e apoie as duas mãos no chão, por dentro do pé da frente.',
        'Leve o braço do lado da perna da frente em direção ao teto, girando o tronco.',
        'Volte a mão ao chão, retorne e troque de lado.'
      ],
      erro: 'Dobrar demais o joelho de trás e deixar o quadril alto.',
      facil: 'Apoie o joelho de trás no chão.',
      dificil: 'Antes do giro, leve o cotovelo para perto do pé da frente.',
      dose: reps(3, 4, 5, 'por lado', 8)
    },
    {
      id: 'circulos-braco', nome: 'Círculos de braço', grupo: 'mobilidade',
      musculos: 'Mobilidade dos ombros',
      passos: [
        'Fique em pé com os braços abertos na altura dos ombros.',
        'Faça círculos pequenos, aumentando o tamanho aos poucos.',
        'Depois repita no sentido contrário.'
      ],
      erro: 'Encolher os ombros perto das orelhas.',
      facil: 'Faça círculos pequenos, um braço de cada vez.',
      dificil: 'Faça círculos amplos e lentos, com os braços totalmente estendidos.',
      dose: reps(10, 12, 15, 'por sentido', 1.5)
    },

    /* ---------------------------- Alongamento e respiração ---------------------------- */
    {
      id: 'along-posterior', nome: 'Alongamento de posterior de coxa', grupo: 'alongamento',
      musculos: 'Posteriores de coxa e panturrilhas',
      passos: [
        'Sente no chão com uma perna estendida e a outra dobrada, sola encostada na coxa.',
        'Incline o tronco à frente a partir do quadril, mantendo as costas longas.',
        'Fique na posição respirando, sem dor, e depois troque de perna.'
      ],
      erro: 'Arredondar as costas para tentar chegar mais longe.',
      facil: 'Dobre levemente o joelho da perna estendida.',
      dificil: 'Aproxime o peito da coxa sem arredondar as costas e fique mais tempo.',
      dose: tempo(30, 40, 45, 'por perna')
    },
    {
      id: 'along-quadriceps', nome: 'Alongamento de quadríceps em pé', grupo: 'alongamento',
      musculos: 'Quadríceps e flexores do quadril',
      passos: [
        'Fique em pé apoiando uma das mãos na parede.',
        'Dobre um joelho e segure o pé atrás, levando o calcanhar em direção ao glúteo.',
        'Mantenha os joelhos próximos e o quadril encaixado; depois troque.'
      ],
      erro: 'Arquear a lombar ou afastar o joelho para o lado.',
      facil: 'Faça deitado de lado, segurando o pé da perna de cima.',
      dificil: 'Contraia o glúteo da perna alongada para aprofundar, sem dor.',
      dose: tempo(30, 30, 40, 'por perna')
    },
    {
      id: 'along-peitoral', nome: 'Alongamento de peitoral na parede', grupo: 'alongamento',
      musculos: 'Peitoral e parte da frente dos ombros',
      passos: [
        'Apoie o antebraço numa parede ou batente, com o cotovelo na altura do ombro.',
        'Gire o corpo devagar para o lado oposto até sentir o peito alongar.',
        'Segure respirando e troque de lado.'
      ],
      erro: 'Girar rápido demais ou forçar até doer o ombro.',
      facil: 'Apoie a mão mais baixa e gire menos.',
      dificil: 'Dê um pequeno passo à frente para aumentar o alongamento.',
      dose: tempo(30, 30, 40, 'por lado')
    },
    {
      id: 'postura-crianca', nome: 'Postura da criança', grupo: 'alongamento',
      musculos: 'Costas, quadril e respiração',
      passos: [
        'Ajoelhe com os joelhos afastados e sente sobre os calcanhares.',
        'Deite o tronco à frente com os braços estendidos no chão.',
        'Respire fundo, deixando as costas se alongarem a cada saída de ar.'
      ],
      erro: 'Prender a respiração ou forçar os joelhos se houver desconforto.',
      facil: 'Coloque uma almofada entre os calcanhares e o quadril.',
      dificil: 'Caminhe com as mãos para um lado e depois para o outro, alongando as laterais.',
      dose: tempo(30, 45, 60)
    },
    {
      id: 'along-flexor-quadril', nome: 'Alongamento do flexor do quadril', grupo: 'alongamento',
      musculos: 'Flexores do quadril e quadríceps',
      passos: [
        'Ajoelhe com uma perna à frente e o pé no chão, como um cavaleiro.',
        'Contraia o glúteo da perna de trás e leve o quadril levemente à frente.',
        'Segure com o tronco ereto e troque de lado.'
      ],
      erro: 'Arquear a lombar em vez de encaixar o quadril.',
      facil: 'Ponha uma almofada embaixo do joelho de trás e avance menos.',
      dificil: 'Eleve o braço do lado da perna de trás e incline um pouco para o lado oposto.',
      dose: tempo(30, 30, 40, 'por lado')
    },
    {
      id: 'along-gluteo', nome: 'Alongamento de glúteo deitado', grupo: 'alongamento',
      musculos: 'Glúteos e quadril',
      passos: [
        'Deite de costas com os joelhos dobrados.',
        'Cruze um tornozelo sobre o joelho oposto, formando um 4.',
        'Puxe a coxa de baixo em direção ao peito até sentir o glúteo alongar; troque de lado.'
      ],
      erro: 'Tirar a cabeça e os ombros do chão para puxar.',
      facil: 'Mantenha o pé de baixo apoiado no chão, sem puxar.',
      dificil: 'Traga a perna mais perto do peito, mantendo o quadril no chão.',
      dose: tempo(30, 30, 40, 'por lado')
    },
    {
      id: 'along-panturrilha', nome: 'Alongamento de panturrilha na parede', grupo: 'alongamento',
      musculos: 'Panturrilhas',
      passos: [
        'Apoie as mãos na parede e leve uma das pernas para trás.',
        'Mantenha o calcanhar de trás no chão e a perna esticada.',
        'Incline o corpo à frente até sentir a panturrilha alongar; troque de lado.'
      ],
      erro: 'Tirar o calcanhar de trás do chão.',
      facil: 'Dê um passo menor para trás.',
      dificil: 'Afaste mais o pé de trás, sempre com o calcanhar no chão.',
      dose: tempo(30, 30, 40, 'por perna')
    },
    {
      id: 'respiracao', nome: 'Respiração lenta', grupo: 'alongamento',
      musculos: 'Diafragma e relaxamento',
      passos: [
        'Deite de costas com uma mão no peito e a outra na barriga.',
        'Puxe o ar pelo nariz em 4 segundos, enchendo primeiro a barriga.',
        'Solte o ar pela boca em 6 segundos, sentindo o corpo relaxar.'
      ],
      erro: 'Forçar o ar ou subir os ombros ao inspirar.',
      facil: 'Use 3 segundos para puxar e 4 para soltar.',
      dificil: 'Use 5 segundos para puxar e 7 para soltar.',
      dose: tempo(60, 90, 120)
    },

    /* ---------------------------- Basquete (precisa de bola) ---------------------------- */
    {
      id: 'drible-parado', nome: 'Drible parado', grupo: 'basquete', precisaBola: true,
      musculos: 'Coordenação, antebraços e controle de bola',
      passos: [
        'Fique em base baixa, joelhos dobrados e olhar para a frente (não para a bola).',
        'Drible com a ponta dos dedos, mantendo a bola abaixo da cintura.',
        'Faça o tempo todo com uma mão e depois com a outra.'
      ],
      erro: 'Bater na bola com a palma da mão e ficar olhando para ela.',
      facil: 'Drible mais alto e mais devagar.',
      dificil: 'Drible baixo e rápido, alternando dois dribles fortes e dois fracos.',
      dose: tempo(30, 45, 60, 'por mão')
    },
    {
      id: 'drible-cruzado', nome: 'Drible cruzado parado', grupo: 'basquete', precisaBola: true,
      musculos: 'Coordenação, agilidade das mãos e controle de bola',
      passos: [
        'Fique em base baixa com a bola numa das mãos.',
        'Passe a bola de uma mão para a outra quicando na frente do corpo, em V.',
        'Mantenha a cabeça erguida e o drible abaixo do joelho.'
      ],
      erro: 'Cruzar a bola alto demais, fácil de ser roubada.',
      facil: 'Faça um drible normal entre cada cruzado.',
      dificil: 'Alterne cruzado, entre as pernas e por trás das costas.',
      dose: tempo(30, 45, 60)
    },
    {
      id: 'defesa-lateral', nome: 'Deslocamento defensivo', grupo: 'basquete',
      musculos: 'Pernas, glúteos e agilidade (sem bola)',
      passos: [
        'Fique em base defensiva: pés afastados, quadril baixo e braços abertos.',
        'Deslize de lado sem cruzar os pés e sem pular.',
        'Mude de direção a cada 3 passos, reagindo rápido.'
      ],
      erro: 'Subir o corpo a cada passo ou cruzar os pés.',
      facil: 'Faça mais devagar, com pausas entre as trocas de direção.',
      dificil: 'Toque o chão com a mão a cada troca de direção.',
      dose: tempo(20, 30, 40)
    },
    {
      id: 'drible-pernas', nome: 'Drible entre as pernas parado', grupo: 'basquete', precisaBola: true,
      musculos: 'Coordenação, mãos rápidas e equilíbrio',
      passos: [
        'Fique em base afastada, com uma perna à frente e os joelhos dobrados.',
        'Quique a bola forte entre as pernas, de uma mão para a outra.',
        'Troque a perna da frente e repita, sempre olhando para a frente.'
      ],
      erro: 'Ficar com as pernas esticadas e a base estreita, batendo a bola no pé.',
      facil: 'Passe a bola entre as pernas sem quicar, de mão em mão.',
      dificil: 'Emende entre as pernas e drible cruzado sem parar.',
      dose: tempo(20, 30, 45)
    },
    {
      id: 'arremesso-forma', nome: 'Arremesso de forma', grupo: 'basquete', precisaBola: true,
      musculos: 'Coordenação, ombro, punho e mira',
      passos: [
        'Fique perto da cesta (ou de frente para um ponto alto numa parede), pés alinhados.',
        'Apoie a bola na mão de arremesso, com a outra só ao lado, e alinhe o cotovelo ao alvo.',
        'Estenda o braço e solte dobrando o punho para a frente, mantendo a mão no ar até a bola cair.'
      ],
      erro: 'Abrir o cotovelo para fora ou empurrar a bola com as duas mãos.',
      facil: 'Sem cesta: deite de costas e arremesse a bola reto para cima, pegando-a de volta.',
      dificil: 'Dê um passo para trás a cada 5 acertos.',
      dose: reps(10, 20, 30, 'arremessos', 4)
    }
  ];

  /*
   * Vídeos do YouTube (curtos, em português) mostrando como fazer. Cada ID foi conferido em
   * 01/12/2026 pela API oEmbed do YouTube (existe e permite ser incorporado em outros sites).
   * A miniatura do vídeo serve de foto do exercício.
   */
  var VIDEOS = {
    'agachamento': 's7i94Okznns', 'afundo': 'dZNzP4eUKdY', 'ponte': '6jS6aH-78w4', 'panturrilha': 'cklp_Xh5V8M',
    'cadeirinha': 'p1KsWs_SNjg', 'afundo-lateral': 'zV5Vm_hWAwM', 'aviao': 'kJZGK8dYD_U', 'agachamento-sumo': 'SozaXNWVZxA',
    'prancha': 'qNRqGqESAWU', 'prancha-lateral': 'zt7PjySXWCw', 'inseto-morto': '0loS0bRNqfs', 'perdigueiro': 'p6czwaejDY8',
    'abdominal': 'fR_KzGyKW3w', 'elevacao-pernas': 'UL2xb7V9ELU', 'escalador': 'yXS1a84tVSw', 'flexao': '9ozLIq3Nmkw',
    'flexao-fechada': 'PAauHMIhWKg', 'flexao-pike': 'niJaOQvRHJg', 'toque-ombro': 'Vhxyz6dSwTs', 'flexao-negativa': 'P0tqXYa0KSA',
    'prancha-sobe-desce': 'yVc4GzNurzg', 'superman': '17ElZ1pYuJE', 'ytw': 'c4LXYPQdheA', 'nado-no-chao': '3qfOws_Cf38',
    'anjo-invertido': '7mh2ulxn2Bc', 'prancha-invertida': 'gxz8EKgOLXs', 'flexao-escapulas': 'G_Y-40HwdmE', 'marcha': '_eFlTSa8wr0',
    'polichinelo-sem-salto': 'tr92k9jORgo', 'joelho-ao-peito': 'MRje4Xkjqjg', 'deslocamento-lateral': 'GGFCSdpwKNs',
    'socos-no-ar': 'Y1h7XI1Dg6Q', 'agachamento-alcance': 'VmnFwSf1LzQ', 'caminhada': 'S5pgNO8xe04', 'burpee-adaptado': 'brtAtbEHPFE',
    'minhoca': 'nBwIVcRu3-Q', 'urso': 'ZCix5EaLTvE', 'gato-vaca': '40Y1rukJs4E', 'circulos-quadril': 'yUH4h4Z8hV0',
    'livro-aberto': 'aqQG7FqSyp4', 'tornozelo-parede': '3pprN9t_P1o', 'agachamento-profundo': 'yV8ONhEyOp4',
    'afundo-rotacao': 'FuHPSRIoa-M', 'circulos-braco': 'AdGIW9C4OqY', 'along-posterior': 'xkOBU-Ugrk0',
    'along-quadriceps': 'vrrUcPM7YN8', 'along-peitoral': 'hcs-MHd1Z98', 'postura-crianca': '9Mk_tX_HbiM',
    'along-flexor-quadril': 'efCi4JAMBkU', 'along-gluteo': 'bF6KGwoxXBM', 'along-panturrilha': 'kc2glDjeNfQ',
    'respiracao': 'Waf3kZkpGq4', 'drible-parado': '3KTZ1gvrTrI', 'drible-cruzado': 'LdDqdQSMWg8',
    'defesa-lateral': 'VbAp_bq8tw4', 'drible-pernas': '46wekgD8EBc', 'arremesso-forma': 'XDCr4fXRyNE'
  };

  var POR_ID = {};
  EXERCICIOS.forEach(function (e) {
    e.video = VIDEOS[e.id] || null;
    POR_ID[e.id] = e;
  });

  /* ---------------------------- plano semanal ---------------------------- */

  /** Intervalos do cronômetro por nível (segundos) e voltas do circuito principal. */
  var INTERVALOS = {
    iniciante: { trabalho: 30, descanso: 30, voltas: 2 },
    intermediario: { trabalho: 40, descanso: 20, voltas: 3 },
    avancado: { trabalho: 45, descanso: 15, voltas: 3 }
  };

  // Índice = dia da semana (0 = domingo).
  var PLANO = {
    1: {
      id: 'forca-pernas', titulo: 'Força: pernas e core',
      resumo: 'Pernas firmes e um core que segura o corpo todo.',
      aquecimento: ['marcha', 'circulos-quadril', 'tornozelo-parede'],
      principal: ['agachamento', 'afundo', 'ponte', 'panturrilha', 'prancha', 'inseto-morto'],
      volta: ['along-quadriceps', 'along-posterior', 'along-gluteo', 'respiracao']
    },
    2: {
      id: 'mobilidade', titulo: 'Mobilidade e caminhada',
      resumo: 'Soltar as articulações e caminhar sem pressa.',
      aquecimento: ['marcha', 'circulos-braco'],
      principal: ['gato-vaca', 'livro-aberto', 'circulos-quadril', 'afundo-rotacao', 'agachamento-profundo', 'caminhada'],
      volta: ['along-panturrilha', 'along-flexor-quadril', 'respiracao'],
      voltas: 1, descanso: 10
    },
    3: {
      id: 'forca-empurrar', titulo: 'Força: empurrar e costas',
      resumo: 'Peito, ombros e costas trabalhando em equilíbrio.',
      aquecimento: ['marcha', 'circulos-braco', 'gato-vaca', 'flexao-escapulas'],
      principal: ['flexao', 'ytw', 'flexao-pike', 'superman', 'toque-ombro', 'anjo-invertido'],
      volta: ['along-peitoral', 'postura-crianca', 'respiracao']
    },
    4: {
      id: 'cardio', titulo: 'Cardio de baixo impacto',
      resumo: 'Coração acelerado sem saltos e sem pancada nas articulações.',
      aquecimento: ['marcha', 'circulos-braco', 'circulos-quadril'],
      principal: ['polichinelo-sem-salto', 'joelho-ao-peito', 'deslocamento-lateral', 'socos-no-ar', 'agachamento-alcance', 'escalador'],
      volta: ['along-panturrilha', 'along-posterior', 'respiracao']
    },
    5: {
      id: 'corpo-inteiro', titulo: 'Corpo inteiro',
      resumo: 'Um pouco de tudo para fechar a semana de treino.',
      aquecimento: ['marcha', 'circulos-braco', 'minhoca'],
      principal: ['burpee-adaptado', 'agachamento-sumo', 'flexao', 'afundo-lateral', 'prancha-invertida', 'urso', 'prancha-lateral'],
      volta: ['along-flexor-quadril', 'along-peitoral', 'postura-crianca', 'respiracao']
    },
    6: {
      id: 'sabado', titulo: 'Treino livre ou basquete',
      resumo: 'Escolha: um circuito do seu jeito ou habilidades com bola.',
      opcoes: {
        livre: {
          titulo: 'Treino livre',
          resumo: 'Sugestão de circuito com favoritos da semana. Troque à vontade por exercícios da biblioteca ou por 20 a 30 minutos de uma atividade de que você goste.',
          aquecimento: ['marcha', 'circulos-braco', 'circulos-quadril'],
          principal: ['agachamento', 'flexao', 'aviao', 'ponte', 'escalador'],
          volta: ['along-posterior', 'along-peitoral', 'respiracao']
        },
        basquete: {
          titulo: 'Habilidades de basquete',
          resumo: 'Drible parado, agilidade e arremesso.',
          aviso: 'Para quem tem bola. Use um espaço livre, com chão seco e sem móveis por perto.',
          aquecimento: ['marcha', 'circulos-braco', 'circulos-quadril', 'tornozelo-parede'],
          principal: ['drible-parado', 'drible-cruzado', 'defesa-lateral', 'drible-pernas', 'arremesso-forma'],
          volta: ['along-panturrilha', 'along-quadriceps', 'respiracao']
        }
      }
    },
    0: {
      id: 'descanso', titulo: 'Descanso e alongamento',
      resumo: 'Dia de recuperar. Movimento leve e alongamentos sem pressa.',
      aquecimento: ['marcha'],
      principal: ['gato-vaca', 'along-posterior', 'along-quadriceps', 'along-peitoral', 'along-gluteo', 'postura-crianca'],
      volta: ['respiracao'],
      voltas: 1, descanso: 10
    }
  };

  var SUFIXOS_DE_LADO = ['por lado', 'por perna', 'por mão'];

  function indiceDoNivel(nivel) {
    var i = NIVEIS.indexOf(nivel);
    return i < 0 ? 0 : i;
  }

  function formatarSegundos(s) {
    if (s < 60) return s + ' s';
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ' min' + (r ? ' ' + r + ' s' : '');
  }

  /** "12 repetições", "8 por perna", "30 s por lado", "25 min"... */
  function textoDose(exercicio, nivel) {
    var d = exercicio.dose;
    var v = d.valores[indiceDoNivel(nivel)];
    if (d.tipo === 'tempo') return formatarSegundos(v) + (d.sufixo ? ' ' + d.sufixo : '');
    return v + ' ' + (d.sufixo || (v === 1 ? 'repetição' : 'repetições'));
  }

  /** Quanto tempo o cronômetro reserva para o item. */
  function segundosDoItem(exercicio, nivel, intervalos) {
    var d = exercicio.dose;
    var v = d.valores[indiceDoNivel(nivel)];
    var lados = SUFIXOS_DE_LADO.indexOf(d.sufixo) >= 0 ? 2 : 1;
    if (d.tipo === 'tempo') return v * lados;
    var estimado = Math.ceil(v * (d.ritmo || 2.5) * lados);
    return Math.min(120, Math.max(intervalos.trabalho, estimado));
  }

  function montarItens(ids, nivel, intervalos) {
    return ids.map(function (id) {
      var ex = POR_ID[id];
      return {
        exercicio: ex,
        dose: textoDose(ex, nivel),
        segundos: segundosDoItem(ex, nivel, intervalos),
        trocaDeLado: SUFIXOS_DE_LADO.indexOf(ex.dose.sufixo) >= 0
      };
    });
  }

  /**
   * Etapas do cronômetro de intervalos: aquecimento (em sequência), parte principal
   * em circuito (trabalho/descanso por N voltas) e volta à calma.
   */
  function etapasDoCronometro(blocos, voltas, descanso) {
    var etapas = [];
    var TRANSICAO = 5;
    blocos[0].itens.forEach(function (it) {
      etapas.push({ fase: 'aquecimento', nome: it.exercicio.nome, dica: it.dose, segundos: it.segundos, trocaDeLado: it.trocaDeLado });
    });
    if (blocos[0].itens.length) etapas.push({ fase: 'descanso', nome: 'Prepare-se', segundos: 15 });
    var principais = blocos[1].itens;
    for (var v = 1; v <= voltas; v++) {
      principais.forEach(function (it, i) {
        etapas.push({
          fase: 'trabalho', nome: it.exercicio.nome, dica: it.dose, segundos: it.segundos,
          volta: v, voltas: voltas, trocaDeLado: it.trocaDeLado
        });
        var ultimo = v === voltas && i === principais.length - 1;
        if (!ultimo && descanso > 0) etapas.push({ fase: 'descanso', nome: 'Descanso', segundos: descanso, volta: v, voltas: voltas });
      });
    }
    blocos[2].itens.forEach(function (it, i) {
      if (i === 0) etapas.push({ fase: 'descanso', nome: 'Respire e solte o corpo', segundos: 20 });
      etapas.push({ fase: 'calma', nome: it.exercicio.nome, dica: it.dose, segundos: it.segundos, trocaDeLado: it.trocaDeLado });
      if (i < blocos[2].itens.length - 1) etapas.push({ fase: 'descanso', nome: 'Troca', segundos: TRANSICAO });
    });
    etapas.forEach(function (e, i) {
      var proxima = null;
      for (var j = i + 1; j < etapas.length; j++) {
        if (etapas[j].fase !== 'descanso') { proxima = etapas[j].nome; break; }
      }
      e.proximo = proxima;
    });
    return etapas;
  }

  /**
   * Monta o treino do dia.
   * diaSemana: 0..6 (getDay local); nivel: iniciante|intermediario|avancado;
   * opcao (só sábado): 'livre' | 'basquete'.
   */
  function montarTreino(diaSemana, nivel, opcao) {
    if (NIVEIS.indexOf(nivel) < 0) nivel = 'iniciante';
    var base = PLANO[diaSemana] || PLANO[0];
    var escolha = base.opcoes ? (opcao === 'basquete' ? 'basquete' : 'livre') : null;
    var plano = escolha ? base.opcoes[escolha] : base;
    var intervalos = INTERVALOS[nivel];
    var voltas = plano.voltas || base.voltas || intervalos.voltas;
    var descanso = plano.descanso != null ? plano.descanso : (base.descanso != null ? base.descanso : intervalos.descanso);
    var blocos = [
      { id: 'aquecimento', nome: 'Aquecimento', itens: montarItens(plano.aquecimento, 'iniciante', intervalos) },
      { id: 'principal', nome: 'Parte principal', itens: montarItens(plano.principal, nivel, intervalos), voltas: voltas, descanso: descanso },
      { id: 'volta', nome: 'Volta à calma', itens: montarItens(plano.volta, nivel, intervalos) }
    ];
    var etapas = etapasDoCronometro(blocos, voltas, descanso);
    var total = etapas.reduce(function (s, e) { return s + e.segundos; }, 0);
    return {
      id: base.id + (escolha ? '-' + escolha : ''),
      diaSemana: diaSemana,
      titulo: base.titulo,
      subtitulo: escolha ? plano.titulo : null,
      resumo: plano.resumo || base.resumo,
      aviso: plano.aviso || null,
      descanso: base.id === 'descanso',
      temOpcoes: !!base.opcoes,
      opcao: escolha,
      nivel: nivel,
      intervalos: intervalos,
      voltas: voltas,
      blocos: blocos,
      etapas: etapas,
      duracaoMin: Math.max(5, Math.round(total / 60))
    };
  }

  /** Exercícios agrupados para a tela "Biblioteca". */
  function biblioteca() {
    return Object.keys(GRUPOS).map(function (g) {
      return {
        id: g,
        nome: GRUPOS[g],
        exercicios: EXERCICIOS.filter(function (e) { return e.grupo === g; })
      };
    }).filter(function (g) { return g.exercicios.length; });
  }

  return {
    NIVEIS: NIVEIS,
    GRUPOS: GRUPOS,
    EXERCICIOS: EXERCICIOS,
    PLANO: PLANO,
    INTERVALOS: INTERVALOS,
    porId: function (id) { return POR_ID[id] || null; },
    formatarSegundos: formatarSegundos,
    textoDose: textoDose,
    segundosDoItem: segundosDoItem,
    montarTreino: montarTreino,
    biblioteca: biblioteca
  };
});
