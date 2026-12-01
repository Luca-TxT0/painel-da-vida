/*
 * Painel da Vida — ideias para ser uma pessoa melhor (todas cabem em até 30 minutos)
 * e perguntas de reflexão para o fim do dia.
 *
 * Textos originais. De propósito, não há frases atribuídas a pessoas famosas
 * (evita citações falsas).
 */
(function (raiz, fabrica) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrica();
  } else {
    raiz.PDV = raiz.PDV || {};
    raiz.PDV.ideias = fabrica();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CATEGORIAS = {
    mente: 'Mente e estudo',
    corpo: 'Corpo e sono',
    pessoas: 'Pessoas e gentileza',
    cidadania: 'Cidadania e direitos',
    disciplina: 'Disciplina e organização',
    criatividade: 'Criatividade'
  };

  // [id, título, como fazer, minutos]
  var BRUTAS = {
    mente: [
      ['me01', 'Explique para uma criança imaginária', 'Escolha algo que você estudou nesta semana e explique em voz alta, com palavras simples. Onde você travar é exatamente o que vale revisar.', 15],
      ['me02', 'Leia 10 páginas longe do celular', 'Deixe o celular em outro cômodo e leia 10 páginas de um livro. Anote uma frase ou ideia que chamou sua atenção.', 20],
      ['me03', 'Colete 10 palavras novas em inglês', 'Escolha uma música ou um vídeo curto em inglês de que você goste, anote 10 palavras desconhecidas e escreva uma frase sua com cada uma.', 20],
      ['me04', 'Faça um mapa mental', 'Escreva um tema no meio de uma folha e ligue a ele tudo o que você já sabe. Os espaços vazios mostram o que estudar.', 15],
      ['me05', 'Assista a uma aula curta de algo novo', 'Procure uma aula de até 15 minutos sobre um assunto que você nunca estudou (astronomia, economia, culinária) e anote 3 aprendizados.', 20],
      ['me06', 'Resolva um desafio de lógica', 'Faça um sudoku, um enigma ou um problema de matemática sem pressa. Treinar a paciência também é treinar o raciocínio.', 20],
      ['me07', 'Revise o que estudou ontem', 'Releia o que você estudou ou anotou ontem e tente resumir em 3 linhas sem olhar. Revisar cedo ajuda a memória a fixar.', 10],
      ['me08', 'Pergunte "por quê?" ao dia a dia', 'Escreva 5 perguntas sobre coisas que você vê todo dia (por que o céu fica laranja no fim da tarde?) e vá atrás da resposta de uma delas.', 15],
      ['me09', 'Teste-se em vez de reler', 'Feche o caderno e escreva tudo o que lembra de um assunto. Depois compare com as anotações e marque o que faltou.', 20],
      ['me10', 'Descubra a origem de uma palavra', 'Escolha uma palavra que você usa muito e descubra de onde ela veio. A história das palavras deixa o vocabulário mais vivo.', 10],
      ['me11', 'Faça 25 minutos de foco total', 'Escolha uma tarefa de estudo, deixe o celular no silencioso e longe da vista e trabalhe 25 minutos sem interrupção. Depois, 5 minutos de pausa.', 30],
      ['me12', 'Leia uma notícia de ciência até o fim', 'Escolha uma notícia de Ciência e Espaço aqui no painel, leia com calma e conte para alguém o que descobriram e como.', 15],
      ['me13', 'Desenhe o mapa do Brasil de memória', 'Tente desenhar os estados e marcar as capitais sem consultar nada. Depois compare com um mapa e corrija.', 20],
      ['me14', 'Monte uma linha do tempo', 'Escolha um período da história de que você goste e organize 8 acontecimentos em ordem. Ver a sequência ajuda a entender causas e consequências.', 25],
      ['me15', 'Decore um poema curto', 'Escolha um poema curto de que você goste e memorize as primeiras estrofes. Decorar treina a memória e o ritmo da língua.', 20],
      ['me16', 'Aprenda um truque de cálculo mental', 'Aprenda um atalho, como multiplicar por 11 de cabeça ou calcular 10% de um valor, e ensine para alguém da casa.', 15],
      ['me17', 'Escreva o que já sabe antes de estudar', 'Antes de começar um assunto novo, anote em 5 minutos o que já sabe e o que espera aprender. No fim, compare.', 10],
      ['me18', 'Veja um vídeo em inglês com legenda em inglês', 'Escolha um vídeo de até 10 minutos sobre algo de que você goste (NBA, espaço, jogos) e assista com legenda em inglês. Anote 3 expressões.', 15],
      ['me19', 'Descubra como funciona um objeto da casa', 'Escolha um objeto (descarga, zíper, controle remoto) e pesquise como ele funciona por dentro. Explique com um desenho.', 20],
      ['me20', 'Conheça uma profissão diferente', 'Pesquise como é o dia a dia de uma profissão que você não conhece (geólogo, intérprete de Libras, controlador de voo) e anote o que surpreendeu.', 15],
      ['me21', 'Calcule algo da vida real', 'Calcule quanto tempo você passa no celular por semana ou quanta água um banho gasta. Números do dia a dia treinam o raciocínio.', 15],
      ['me22', 'Resuma algo em uma página', 'Resuma em uma página, com suas palavras, um capítulo, vídeo ou aula recente. Se não couber, você ainda não separou o essencial.', 25],
      ['me23', 'Aprenda 5 países e suas capitais', 'Escolha uma região do mundo e aprenda 5 países, suas capitais e uma curiosidade de cada um.', 15],
      ['me24', 'Entenda um fenômeno do céu', 'Descubra por que existem fases da Lua, eclipses ou estações do ano e explique usando uma lanterna e uma bola.', 20],
      ['me25', 'Escolha uma dúvida e pesquise', 'Anote as perguntas que surgiram na semana e escolha uma para pesquisar hoje em fontes confiáveis.', 20],
      ['me26', 'Copie um trecho à mão', 'Copie à mão um trecho de um texto de que você gostou. Escrever devagar faz reparar em pontuação, ritmo e vocabulário.', 15]
    ],
    corpo: [
      ['co01', 'Desligue as telas antes de dormir', 'Meia hora antes de deitar, troque o celular por um livro, música calma ou uma conversa. Repare como o sono chega.', 30],
      ['co02', 'Beba água ao acordar', 'Deixe um copo ou uma garrafa perto da cama e beba água logo ao levantar. Simples e fácil de virar hábito.', 2],
      ['co03', 'Caminhe 15 minutos sem fone', 'Caminhe prestando atenção nos sons, nas cores e na respiração. É exercício para o corpo e descanso para a cabeça.', 15],
      ['co04', 'Prepare o quarto para dormir', 'Deixe o quarto escuro, arejado e silencioso: feche a cortina, apague luzinhas e tire a bagunça da cama.', 15],
      ['co05', 'Alongue pescoço e ombros', 'Faça 5 minutos de alongamento suave para pescoço e ombros, principalmente se passou muito tempo sentado.', 5],
      ['co06', 'Coma uma fruta diferente', 'Experimente uma fruta que você não come há tempo ou nunca provou. Variar o prato é variar nutrientes.', 10],
      ['co07', 'Deite no mesmo horário de ontem', 'Escolha um horário fixo para deitar e cumpra hoje. Regularidade é um dos segredos de um sono melhor.', 5],
      ['co08', 'Levante da cadeira a cada hora', 'A cada hora sentado, levante, ande um pouco e alongue. Programe um lembrete se precisar.', 10],
      ['co09', 'Prepare um lanche para amanhã', 'Separe hoje uma fruta, castanhas ou um sanduíche caseiro para levar amanhã e fugir do lanche por impulso.', 15],
      ['co10', 'Respire em quadrado', 'Puxe o ar em 4 tempos, segure 4, solte em 4 e segure 4. Repita por 5 minutos quando estiver agitado.', 5],
      ['co11', 'Pegue luz natural de manhã', 'Fique alguns minutos na luz natural logo cedo, com proteção adequada. A luz da manhã ajuda a acertar o relógio do corpo.', 10],
      ['co12', 'Ajuste sua postura de estudo', 'Ajuste a altura da tela, apoie os pés no chão e deixe os cotovelos perto de 90 graus. Pequenos ajustes evitam dores.', 10],
      ['co13', 'Faça uma refeição sem tela', 'Coma uma refeição hoje sem celular nem TV, prestando atenção no sabor e em quando você fica satisfeito.', 20],
      ['co14', 'Troque um trajeto por caminhada', 'Troque um trajeto curto de carro ou de elevador por caminhada ou escada hoje.', 10],
      ['co15', 'Dance três músicas', 'Coloque três músicas de que você gosta e dance como se ninguém estivesse olhando. Conta como exercício e melhora o humor.', 12],
      ['co16', 'Espreguice antes de pegar o celular', 'Ao acordar, alongue o corpo por 5 minutos ainda no quarto, antes de olhar qualquer tela.', 5],
      ['co17', 'Observe sua energia', 'Anote de 1 a 5 sua energia de manhã, à tarde e à noite. Em alguns dias você descobre seu melhor horário para cada coisa.', 5],
      ['co18', 'Passe o dia sem bebida açucarada', 'Troque refrigerante e suco de caixinha por água. Se quiser sabor, ponha rodelas de limão ou folhas de hortelã.', 5],
      ['co19', 'Massageie os pés', 'Role a sola do pé sobre uma bolinha (de tênis ou uma meia enrolada) por 2 minutos de cada lado. Alivia o cansaço.', 5],
      ['co20', 'Crie um ritual de dormir', 'Repita a mesma sequência toda noite: arrumar a mochila, escovar os dentes, ler um pouco. O corpo aprende que é hora de desligar.', 10],
      ['co21', 'Espalhe agachamentos pelo dia', 'Faça 5 agachamentos em 4 momentos diferentes do dia. Movimento espalhado também conta.', 5],
      ['co22', 'Tire um cochilo curto', 'Se o dia estiver pesado, tire um cochilo de até 20 minutos no começo da tarde, nunca perto da hora de dormir.', 20],
      ['co23', 'Faça uma varredura do corpo', 'Deitado, preste atenção em cada parte do corpo, dos pés à cabeça, soltando as tensões. Ótimo antes de dormir.', 10],
      ['co24', 'Descubra quanto você dorme', 'Anote a hora em que deitou e a hora em que acordou. Saber a média real é o primeiro passo para dormir melhor.', 5],
      ['co25', 'Brinque de algo que mexa o corpo', 'Bater bola, pular corda, jogar queimada: escolha uma brincadeira ativa e chame alguém.', 30],
      ['co26', 'Descanse os olhos', 'A cada 20 minutos de tela, olhe para algo distante por 20 segundos. Seus olhos agradecem.', 5]
    ],
    pessoas: [
      ['pe01', 'Mande uma mensagem de agradecimento', 'Escreva para alguém que te ajudou recentemente e diga exatamente o que fez diferença.', 10],
      ['pe02', 'Pergunte como foi o dia e escute', 'Pergunte a alguém da sua casa como foi o dia e escute sem mexer no celular nem interromper.', 15],
      ['pe03', 'Faça um elogio específico', 'Em vez de um elogio genérico, diga algo concreto: "gostei de como você explicou aquilo".', 5],
      ['pe04', 'Ajude em casa sem ninguém pedir', 'Lave a louça, estenda a roupa ou leve o lixo para fora antes que alguém precise pedir.', 20],
      ['pe05', 'Ligue para um parente', 'Uma ligação de 10 minutos para avó, tio ou primo que você não vê há tempo pode alegrar o dia dos dois.', 15],
      ['pe06', 'Aprenda o nome de alguém', 'Porteiro, cantineira, motorista: pergunte o nome de alguém que você vê sempre e cumprimente pelo nome da próxima vez.', 5],
      ['pe07', 'Deixe um bilhete gentil', 'Deixe um bilhete curto para alguém da casa: um obrigado, uma piada boa ou um "boa sorte na prova".', 5],
      ['pe08', 'Peça a desculpa que ficou pendente', 'Se você deve um pedido de desculpas, faça hoje, de forma simples e sem justificativas longas.', 10],
      ['pe09', 'Ensine algo que você faz bem', 'Mostre a alguém um truque no jogo, uma receita ou um atalho no computador. Ensinar também é um presente.', 20],
      ['pe10', 'Inclua alguém na conversa', 'Repare em quem está quieto ou sozinho num grupo e puxe essa pessoa para a conversa.', 10],
      ['pe11', 'Escute uma opinião diferente', 'Converse com alguém que pensa diferente e tente resumir o ponto de vista dessa pessoa antes de responder.', 20],
      ['pe12', 'Doe algo em bom estado', 'Separe uma roupa, um livro ou um brinquedo que você não usa mais e encontre alguém ou uma instituição que precise.', 20],
      ['pe13', 'Agradeça a quem cuida de você', 'Diga a quem prepara a comida, lava a roupa ou te leva aos lugares que você percebe esse cuidado.', 5],
      ['pe14', 'Faça um favor para um vizinho', 'Ajude com as compras, segure a porta, regue uma planta. Gentileza perto de casa fortalece a vizinhança.', 15],
      ['pe15', 'Comemore a conquista de alguém', 'Mande uma mensagem parabenizando alguém por algo que deu certo, mesmo que pequeno.', 5],
      ['pe16', 'Proponha uma refeição sem celular', 'Combine com a família ou com amigos uma refeição com os celulares longe da mesa.', 30],
      ['pe17', 'Pergunte como era a vida antigamente', 'Pergunte a avós, pais ou vizinhos como era ter a sua idade na época deles. Anote uma história.', 20],
      ['pe18', 'Responda a mensagem que você adia', 'Aquela mensagem esquecida merece resposta. Seja breve e gentil.', 10],
      ['pe19', 'Respire antes de reagir', 'Escolha uma situação que costuma te irritar (fila, internet lenta, irmão mais novo) e hoje respire fundo antes de responder.', 5],
      ['pe20', 'Conte a alguém o que você admira', 'Anote 3 coisas que você admira em alguém próximo e conte para essa pessoa.', 10],
      ['pe21', 'Ajude alguém a estudar', 'Ofereça 20 minutos para tirar dúvidas de um colega ou irmão numa matéria que você domina.', 20],
      ['pe22', 'Cumprimente com atenção', 'Hoje, ao cumprimentar as pessoas, olhe nos olhos e diga um "bom dia" de verdade.', 5],
      ['pe23', 'Defenda alguém com respeito', 'Se alguém virar alvo de piada ou deboche, mude de assunto ou diga com calma que não achou legal.', 5],
      ['pe24', 'Experimente uma indicação', 'Peça a alguém uma indicação de música, filme ou livro e depois conte o que achou.', 20],
      ['pe25', 'Prepare algo para alguém', 'Faça um café, um suco ou um lanche para alguém da casa, sem ocasião especial.', 15],
      ['pe26', 'Envie uma lembrança boa', 'Encontre uma foto antiga com alguém querido e envie com uma mensagem sobre aquele dia.', 10]
    ],
    cidadania: [
      ['ci01', 'Leia um artigo da Constituição', 'Leia o artigo 5º da Constituição, que trata de direitos e deveres, e escolha um inciso para explicar com suas palavras.', 20],
      ['ci02', 'Descubra quem são seus vereadores', 'Pesquise no site da Câmara Municipal quem são os vereadores da sua cidade e veja um projeto apresentado por um deles.', 20],
      ['ci03', 'Cheque uma notícia antes de compartilhar', 'Pegue uma notícia que circulou num grupo e verifique quem publicou, quando, e se veículos confiáveis confirmam.', 15],
      ['ci04', 'Conheça o ECA', 'Leia um trecho do Estatuto da Criança e do Adolescente sobre educação ou lazer e anote algo que você não sabia.', 20],
      ['ci05', 'Organize o lixo reciclável', 'Crie em casa um cantinho para recicláveis e descubra se sua cidade tem coleta seletiva ou pontos de entrega.', 20],
      ['ci06', 'Economize água numa tarefa', 'Feche a torneira ao escovar os dentes ou ensaboar a louça e cronometre um banho mais curto hoje.', 10],
      ['ci07', 'Memorize os números de emergência', '190 (polícia), 192 (SAMU), 193 (bombeiros) e 199 (Defesa Civil). Anote, memorize e ensine a alguém da casa.', 10],
      ['ci08', 'Entenda como funciona o voto', 'Descubra a partir de que idade o voto é permitido e quando é obrigatório no Brasil, e como se tira o título de eleitor.', 15],
      ['ci09', 'Conheça um direito do consumidor', 'Pesquise o que o Código de Defesa do Consumidor diz sobre produto com defeito ou sobre desistir de uma compra feita pela internet.', 20],
      ['ci10', 'Registre um problema do bairro', 'Buraco, lâmpada queimada, lixo acumulado: descubra como avisar a prefeitura (site, aplicativo ou ouvidoria) e faça o registro.', 20],
      ['ci11', 'Descubra quem dá nome à sua rua', 'Pesquise quem foi a pessoa que dá nome à sua rua ou escola e por que foi homenageada.', 15],
      ['ci12', 'Conheça a lei contra o racismo', 'Leia sobre a Lei 7.716/1989, que define os crimes de racismo, e pense em atitudes que deixam um ambiente mais justo.', 20],
      ['ci13', 'Veja para onde vai o imposto', 'Olhe uma nota fiscal e veja quanto de imposto foi pago. Depois explore o portal da transparência do seu estado ou município.', 20],
      ['ci14', 'Observe a acessibilidade ao redor', 'Olhe sua rua ou escola como alguém que usa cadeira de rodas ou tem baixa visão. Anote 3 barreiras e 3 boas soluções.', 20],
      ['ci15', 'Aprenda palavras em Libras', 'Aprenda a dizer "bom dia", "obrigado" e seu nome em Libras, a Língua Brasileira de Sinais.', 15],
      ['ci16', 'Converse sobre um direito em família', 'Escolha um tema (saúde, educação, transporte) e pergunte à família como ele aparece no dia a dia de vocês.', 20],
      ['ci17', 'Saiba o que faz o Conselho Tutelar', 'Pesquise o papel do Conselho Tutelar e onde fica o da sua cidade. Saber a quem recorrer também é proteção.', 15],
      ['ci18', 'Leia uma notícia da sua cidade', 'Procure uma notícia sobre sua cidade ou estado e identifique qual foi a decisão, quem decidiu e quem é afetado.', 15],
      ['ci19', 'Cuide de um espaço público', 'Recolha o lixo de um trecho da calçada, da praça ou do pátio da escola. Gesto pequeno, exemplo grande.', 20],
      ['ci20', 'Conheça os povos indígenas do seu estado', 'Descubra quais povos indígenas vivem ou viveram no seu estado e uma contribuição deles para a cultura local.', 20],
      ['ci21', 'Combine uma senha contra golpes', 'Leia sobre golpes comuns (falso parente pedindo Pix, link de promoção falsa) e combine com a família uma palavra secreta para confirmar pedidos.', 15],
      ['ci22', 'Explore o site da prefeitura', 'Veja quais serviços sua prefeitura oferece pela internet (saúde, documentos, ouvidoria) e anote os úteis para sua família.', 15],
      ['ci23', 'Leia os direitos humanos', 'Leia três artigos da Declaração Universal dos Direitos Humanos e escolha um que você vê sendo respeitado, ou não, perto de você.', 20],
      ['ci24', 'Economize energia hoje', 'Desligue luzes e aparelhos que não estão em uso e tire carregadores da tomada. Repare em quantos estavam ligados à toa.', 10],
      ['ci25', 'Anote canais de denúncia', 'Anote canais oficiais como o Disque 100 (direitos humanos) e o Ligue 180 (violência contra a mulher). Informação também protege os outros.', 10],
      ['ci26', 'Plante ou cuide de uma planta', 'Plante uma semente num copo ou cuide de uma planta da casa. Cuidar do verde aproxima a gente do meio ambiente.', 15]
    ],
    disciplina: [
      ['di01', 'Faça primeiro o mais importante', 'Antes de abrir qualquer rede social, dedique 20 minutos à tarefa que mais importa hoje.', 20],
      ['di02', 'Arrume a mochila ou a mesa', 'Tire tudo, jogue fora o que não serve e devolva só o necessário. Ambiente arrumado, cabeça mais leve.', 15],
      ['di03', 'Planeje amanhã em 3 linhas', 'Anote as 3 coisas mais importantes de amanhã na coluna "Planejo" do painel.', 5],
      ['di04', 'Use a regra dos 2 minutos', 'Se algo leva menos de 2 minutos (guardar o tênis, responder um recado), faça agora. Passe 15 minutos limpando essas pendências.', 15],
      ['di05', 'Quebre um projeto grande', 'Divida um trabalho que parece enorme em passos de até 30 minutos e faça o primeiro hoje.', 20],
      ['di06', 'Limpe a tela inicial do celular', 'Deixe na primeira tela só aplicativos úteis e mova os que roubam tempo para uma pasta escondida.', 10],
      ['di07', 'Revise sua semana', 'Liste o que deu certo, o que travou e uma mudança para a próxima semana.', 15],
      ['di08', 'Deixe tudo pronto na véspera', 'Separe roupa, material e lanche de amanhã antes de dormir. A manhã fica mais tranquila.', 10],
      ['di09', 'Anote para onde vai seu dinheiro', 'Anote quanto dinheiro você recebeu no último mês e onde gastou. Descubra um gasto que você pode cortar.', 20],
      ['di10', 'Marque um horário fixo de estudo', 'Escolha um horário e um lugar para estudar todo dia e trate como um compromisso.', 10],
      ['di11', 'Arrume a cama ao levantar', 'Comece o dia com uma pequena vitória: arrume a cama em 2 minutos.', 2],
      ['di12', 'Zere as mensagens acumuladas', 'Por 15 minutos, apague, arquive ou responda e-mails e mensagens acumulados.', 15],
      ['di13', 'Liste o que te distrai', 'Anote tudo o que te tirou do foco hoje e escolha uma barreira para amanhã (celular em outro cômodo, site bloqueado).', 10],
      ['di14', 'Termine algo que ficou pela metade', 'Dedique 25 minutos a uma tarefa abandonada: conclua ou decida deixá-la de vez.', 25],
      ['di15', 'Cronometre uma tarefa chata', 'Marque quanto tempo leva de verdade aquela tarefa que você vive adiando. Geralmente é menos do que parece.', 15],
      ['di16', 'Organize os arquivos do computador', 'Crie pastas por assunto e mova os arquivos soltos da área de trabalho e dos downloads.', 20],
      ['di17', 'Defina uma meta para o mês', 'Escreva uma meta clara, com número e prazo (ex.: ler 2 livros até o fim do mês), e cadastre em Metas.', 10],
      ['di18', 'Faça um intervalo de verdade', 'Entre dois blocos de estudo, levante, beba água e respire 5 minutos longe das telas.', 5],
      ['di19', 'Dê destino a 10 objetos', 'Escolha 10 objetos fora do lugar e guarde, doe ou jogue fora cada um.', 10],
      ['di20', 'Crie um checklist da manhã', 'Escreva os passos da sua manhã ideal e cole perto da porta ou do espelho.', 10],
      ['di21', 'Junte tarefas parecidas', 'Agrupe tarefas do mesmo tipo (mensagens, arrumações, pequenas compras) e faça todas de uma vez.', 20],
      ['di22', 'Diga não a algo que não cabe', 'Se a agenda está cheia, recuse ou adie com educação um compromisso que não é prioridade.', 5],
      ['di23', 'Cuide de algo que você usa muito', 'Limpe o tênis, a mochila ou o fone. Cuidar do que é seu faz durar mais.', 15],
      ['di24', 'Revise a coluna "Planejo"', 'Olhe seus planos no painel: apague o que não faz mais sentido e dê data ao que importa.', 10],
      ['di25', 'Reserve 15 minutos sem pressa de manhã', 'Use esse tempo para tomar café com calma, alongar ou planejar o dia.', 15],
      ['di26', 'Comece por só 5 minutos', 'Quando bater a preguiça, combine com você mesmo fazer só 5 minutos. Começar é a parte mais difícil.', 5]
    ],
    criatividade: [
      ['cr01', 'Desenhe o que está na sua frente', 'Escolha um objeto simples e desenhe em 10 minutos, sem apagar. O objetivo é observar, não acertar.', 10],
      ['cr02', 'Escreva uma história de 6 frases', 'Invente uma história com começo, problema e final em exatamente 6 frases.', 15],
      ['cr03', 'Crie um personagem em pixel art', 'Em papel quadriculado ou num editor simples, desenhe um personagem numa grade de 16 por 16 quadradinhos.', 25],
      ['cr04', 'Invente um lanche com o que tem em casa', 'Combine 3 ingredientes da geladeira num lanche novo (se usar fogão ou faca, com cuidado e com ajuda).', 25],
      ['cr05', 'Fotografe 5 coisas da mesma cor', 'Procure pela casa ou pela rua 5 coisas da mesma cor e fotografe. Depois monte uma colagem.', 20],
      ['cr06', 'Escreva uma letra sobre o seu dia', 'Escolha uma batida de que você goste e escreva 8 versos sobre o que aconteceu hoje.', 20],
      ['cr07', 'Invente 10 usos para um objeto', 'Escolha um objeto comum (um prendedor, uma caneca) e liste 10 usos diferentes para ele.', 10],
      ['cr08', 'Monte uma playlist temática', 'Crie uma playlist de 8 músicas com um tema criativo, como "trilha sonora de um jogo que não existe".', 15],
      ['cr09', 'Desenhe o mapa de um lugar inventado', 'Crie o mapa de uma ilha ou cidade imaginária, com nomes, rios e pontos importantes.', 25],
      ['cr10', 'Escreva para você daqui a 5 anos', 'Conte como está sua vida hoje, o que você espera e faça uma pergunta para o seu eu do futuro. Guarde a carta.', 20],
      ['cr11', 'Faça uma colagem', 'Recorte imagens de revistas, folhetos ou papéis velhos e monte uma composição sobre um tema.', 25],
      ['cr12', 'Desenhe uma jogada de basquete', 'Desenhe uma quadra e invente uma jogada com setas: quem passa, quem corta, quem arremessa.', 15],
      ['cr13', 'Faça uma tirinha de 4 quadros', 'Desenhe uma tirinha sobre algo engraçado que aconteceu. Bonecos de palito valem.', 20],
      ['cr14', 'Escreva um acróstico', 'Escreva um poema em que cada verso começa com uma letra do seu nome.', 15],
      ['cr15', 'Construa algo com sucata', 'Use papelão, rolos e tampinhas para construir um porta-lápis, um robô ou uma maquete.', 30],
      ['cr16', 'Mude o final de um filme', 'Escolha um filme ou série que você viu e escreva um final diferente em um parágrafo.', 15],
      ['cr17', 'Crie um ritmo', 'Se você toca algum instrumento, aprenda um acorde novo. Se não toca, crie um ritmo batendo na mesa e grave.', 15],
      ['cr18', 'Faça um desenho cego', 'Desenhe o rosto de alguém sem olhar para o papel, só para a pessoa. O resultado é divertido e treina a observação.', 10],
      ['cr19', 'Invente um esporte', 'Misture regras de dois esportes e escreva como seria uma partida desse jogo novo.', 15],
      ['cr20', 'Crie um símbolo para um projeto seu', 'Desenhe um logotipo simples para um sonho, um projeto ou um time imaginário, usando no máximo 3 cores.', 20],
      ['cr21', 'Escreva um diálogo entre objetos', 'O que a mochila diria para o tênis? Escreva uma conversa curta e engraçada.', 15],
      ['cr22', 'Fotografe o céu', 'Tire uma foto do céu no mesmo horário por alguns dias e repare nas mudanças de cor e de nuvens.', 5],
      ['cr23', 'Desenhe com a outra mão', 'Desenhe algo simples com a mão que você não costuma usar. Sair do automático acorda o cérebro.', 10],
      ['cr24', 'Liste 10 ideias ruins de propósito', 'Escreva 10 ideias absurdas para um problema real. Muitas vezes uma boa ideia nasce de uma ruim.', 10],
      ['cr25', 'Grave um vídeo explicando algo', 'Escolha algo que você sabe e grave um vídeo de 1 minuto ensinando. Assista e veja o que melhorar.', 20],
      ['cr26', 'Renove um cantinho', 'Mude algo de lugar no quarto ou na mesa, acrescente um desenho ou uma planta e veja como o espaço muda.', 20]
    ]
  };

  var IDEIAS = [];
  Object.keys(BRUTAS).forEach(function (categoria) {
    BRUTAS[categoria].forEach(function (b) {
      IDEIAS.push({ id: b[0], categoria: categoria, titulo: b[1], detalhe: b[2], minutos: b[3] });
    });
  });

  var POR_ID = {};
  IDEIAS.forEach(function (i) { POR_ID[i.id] = i; });

  /** Perguntas curtas para depois das 19h, ligadas ao diário. */
  var PERGUNTAS_REFLEXAO = [
    'O que você aprendeu hoje que não sabia ontem?',
    'Qual foi o melhor momento do seu dia?',
    'Em que momento você foi gentil com alguém hoje?',
    'O que mais tirou seu foco hoje?',
    'Pelo que você sente gratidão hoje?',
    'Se pudesse repetir o dia, o que faria diferente?',
    'Qual pequena vitória você conquistou hoje?',
    'De 1 a 5, como está sua energia agora? Por quê?',
    'Quem te ajudou hoje? Você agradeceu?',
    'O que despertou sua curiosidade hoje?',
    'O que você adiou e pode começar amanhã?',
    'Como você cuidou do seu corpo hoje?',
    'Que notícia ou fato de hoje te fez pensar?',
    'Qual foi a parte mais difícil do dia e como você lidou com ela?',
    'O que deste dia você quer lembrar daqui a um ano?',
    'Você ouviu com atenção alguém que pensa diferente?',
    'O que você fez hoje só por diversão?',
    'Que hábito você quer fortalecer amanhã?',
    'Qual decisão de hoje te deu orgulho?',
    'Do que você precisa para dormir bem esta noite?',
    'Você escutou alguém de verdade hoje?',
    'Qual foi a ideia mais interessante que você teve hoje?',
    'O que dá para simplificar amanhã?',
    'Em que momento você se sentiu em paz hoje?',
    'Que erro de hoje te ensinou alguma coisa?',
    'Que pergunta você gostaria de pesquisar amanhã?',
    'Como você ajudou sua casa ou sua comunidade hoje?',
    'O que te incomodou hoje e o que isso diz sobre o que importa para você?',
    'Qual é a prioridade número 1 de amanhã?',
    'Que nota você dá para o dia e o que faria ela subir?'
  ];

  return {
    CATEGORIAS: CATEGORIAS,
    IDEIAS: IDEIAS,
    PERGUNTAS_REFLEXAO: PERGUNTAS_REFLEXAO,
    porId: function (id) { return POR_ID[id] || null; }
  };
});
