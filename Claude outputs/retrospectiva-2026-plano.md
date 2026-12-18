# Retrospectiva do ano no Goating: plano

A ideia é uma retrospectiva no estilo da do Spotify. Cada jogador abre no app a "Sua temporada 2026": uma sequência de telas em tela cheia que passam como stories e mostram o ano dele. Cada tela pode ser compartilhada como imagem.

## Ponto de partida

- **Os dados começam em setembro de 2026.** Esse é o mês da primeira migração; o chat e a lista de presença estão no ar desde 27/10. A "temporada 2026" cobre uns 4 meses, então o nome deve ser **"Sua temporada 2026"** e não "seu ano".
- **Precisa de um mínimo de jogo.** Quem tem menos de 3 peladas com placar finalizado vê uma tela "Sua temporada está só começando" e o convite para a de 2027, em vez de telas zeradas.
- **Data de lançamento.** O Spotify solta a dele no começo de dezembro. Hoje é 18/12, então a janela útil vai até mais ou menos 10/01. Se não der para lançar até o Natal, vale soltar no começo de janeiro como "fechamento da temporada".
- **O visor já existe.** `VisorDeArtes` (`src/components/goating/stories/visor-de-artes.tsx`) tem barrinhas, toque para avançar e voltar, segurar para pausar e botão de compartilhar a arte. As artes são desenhadas na hora, como o pôster e a cartinha. A retrospectiva é um novo conjunto de telas para esse visor; não precisa de um player novo.

## O que cada tela mostra

Ordem pensada para crescer até o fim, como no Spotify. Uma tela só aparece se o dado existir: quem não deu assistência não vê a tela de assistências.

| # | Tela | Dado | De onde vem |
|---|------|------|-------------|
| 1 | Abertura: "Sua temporada 2026", com nome e foto | perfil | `profiles` |
| 2 | Quantas peladas, em quantas turmas e quantos jogos | peladas, turmas, `jogos` | `match_players` + `matches` (ano da `data`, placar finalizado) |
| 3 | Gols: total, melhor dia ("4 gols em 12/11") e hat-tricks | `gols` por pelada | `match_players` |
| 4 | Assistências: total e melhor dia | `assistencias` | `match_players` (o gol não guarda quem deu o passe, então não dá para mostrar o parceiro) |
| 5 | Defesas épicas, só para quem jogou no gol | `defesas` | `match_players` |
| 6 | Vitórias e aproveitamento: "Venceu 62% dos jogos" | `vitorias`, `empates`, `derrotas` | `match_players` |
| 7 | MVPs: quantas vezes foi o melhor da pelada | `matches.mvp_id` | `matches` |
| 8 | Evolução da carta: overall no começo e no fim, e o atributo que mais subiu | notas por data | `evaluations` (`criado_em`) + a mesma conta de `medias_do_jogador` |
| 9 | Tier: em qual chegou | `tier_reconhecido` | `profiles` |
| 10 | Turma do coração: a turma onde mais jogou, com o dia e o horário mais frequentes | peladas por turma | `matches.crew_id`, `data`, `horario` |
| 11 | Conquistas e destaques do ano: medalhas ganhas, destaques do mês, prêmios de liga | contagem e lista | `conquistas.ganha_em`, `destaques`, `premios_de_liga` |
| 12 | Melhor posição no ranking semanal | `min(posicao_cidade)` | `ranking_semanal` |
| 13 | Fechamento: um card-resumo com os 4 números principais e "Compartilhar", que é o principal para o Instagram | o que veio acima | |

Comparações que dão a cara de "Wrapped", calculadas no banco sem expor dados de ninguém:

- "Você está entre os **5% que mais jogaram** em {cidade}." O percentil de peladas, gols e assistências é contado entre os jogadores da mesma cidade.
- "Você jogou **mais que 80%** da sua turma."

## Como construir

1. **Banco (uma migração, perguntar antes de aplicar).** Criar a RPC `retrospectiva(p_ano int)` com `security definer`, que lê só os dados de `auth.uid()` e devolve um JSON com tudo da tabela acima, percentis incluídos.
   - É uma chamada só, sem expor linhas de outros jogadores.
   - Testar com bloco `DO` e rollback, como de costume.
   - Opcional: guardar o resultado em `retrospectivas(user_id, ano, dados, gerada_em)` para não recalcular a cada abertura e para "congelar" a temporada depois de 31/12.
2. **Artes (`src/lib/retrospectiva/`).** Uma função `gerar` por tela, desenhada no mesmo canvas do pôster e da cartinha (1080×1920, cores do Goating, tier e carta).
   - É a parte mais trabalhosa: cada tela tem uma composição própria e um número grande animado, ou estático no PNG compartilhado.
   - Cuidar da regra do Premium: moldura e nome dourado para quem é Premium, mas a retrospectiva é **grátis para todos**, porque é o maior motor de divulgação do ano.
3. **Entrada no app.**
   - Card no topo do feed, de 15/12 a 15/01: "Sua temporada 2026 chegou ⚽", com anel dourado nos stories.
   - Botão no perfil.
   - Push no dia do lançamento, via `enviar-push`.
   - Rota `/retrospectiva/2026`, que abre o visor direto, para o link do push.
4. **Compartilhar.** Cada tela sai como PNG pelo botão do visor. A tela final também tem "Postar no Goating" (story de 24h), que já existe.

## Pendências e decisões para o Felipe

- **Prazo:** lançar antes do Natal (menos telas, por exemplo 1, 2, 3, 6, 7, 9 e 13) ou no começo de janeiro com tudo?
- **Parceiro de assistência:** `goals` guarda só o autor do gol. Mostrar "sua dupla" exigiria gravar quem deu o passe a partir de agora no placar; só valeria para 2027.
- **Percentis por cidade:** com pouca gente numa cidade, "top 5%" fica estranho. Mostrar só em cidades com pelo menos uns 30 jogadores ativos?
- **Música:** o Spotify tem trilha. Aqui, uma trilha curta própria no visor, com botão de mudo, seria um extra. Fica fora da primeira versão.
- **Quem não tem conta vinculada:** quem joga só como nome na lista da turma (sem `user_id`) não abre a retrospectiva. Isso pode virar um gancho: o organizador compartilha "a retrospectiva da turma".

## Extra para depois: retrospectiva da turma

A mesma ideia aplicada à turma: artilheiro do ano, quem mais jogou, maior goleada, o dia com mais gente e o MVP do ano. O organizador abre e manda no grupo. Isso leva o Goating para o WhatsApp de quem ainda não tem o app.
