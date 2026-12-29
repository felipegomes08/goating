-- Avisos do sino e do celular no idioma de quem recebe.
--
-- As funções que avisam continuam escrevendo em português, como sempre. `notificar` é a única que
-- grava: quando a pessoa usa o app em inglês ou espanhol, ela procura o texto em
-- `textos_de_aviso` e grava traduzido. Texto sem tradução sai em português, nunca vazio.
-- Aviso novo ou texto mudado numa função: acrescente a linha aqui, na mesma migração.

ALTER TABLE public.profiles
  ADD COLUMN idioma text NOT NULL DEFAULT 'pt' CHECK (idioma IN ('pt', 'en', 'es'));
GRANT UPDATE (idioma) ON public.profiles TO authenticated;

CREATE TABLE public.textos_de_aviso (
  -- o tipo do aviso, ou 'palavra' (tier, conquista, mês, dia da semana) usada dentro dos textos
  tipo text NOT NULL,
  -- {pessoa}, {pelada}...: trecho que muda. {n}, {hora}, {dia} e {quando} só aceitam o formato certo
  pt text NOT NULL,
  en text NOT NULL,
  es text NOT NULL,
  PRIMARY KEY (tipo, pt)
);
-- só as funções do banco leem
ALTER TABLE public.textos_de_aviso ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.textos_de_aviso FROM anon, authenticated;

INSERT INTO public.textos_de_aviso (tipo, pt, en, es) VALUES
  ('palavra', 'Primeiro MVP', 'First MVP', 'Primer MVP'),
  ('palavra', 'Primeiro gol', 'First goal', 'Primer gol'),
  ('palavra', '10 gols', '10 goals', '10 goles'),
  ('palavra', '50 gols', '50 goals', '50 goles'),
  ('palavra', '100 gols', '100 goals', '100 goles'),
  ('palavra', 'Mês artilheiro', 'Goal month', 'Mes goleador'),
  ('palavra', 'Garçom', 'Top assister', 'Asistidor'),
  ('palavra', 'Garçom de ouro', 'Golden assister', 'Asistidor de oro'),
  ('palavra', 'Paredão', 'Brick wall', 'Paredón'),
  ('palavra', 'Muralha', 'Great wall', 'Muralla'),
  ('palavra', '10 peladas', '10 games', '10 partidos'),
  ('palavra', '50 peladas', '50 games', '50 partidos'),
  ('palavra', '100 peladas', '100 games', '100 partidos'),
  ('palavra', 'Fiel', 'Loyal', 'Fiel'),
  ('palavra', 'Rodado', 'Well traveled', 'Trotamundos'),
  ('palavra', '10 vitórias', '10 wins', '10 victorias'),
  ('palavra', '50 vitórias', '50 wins', '50 victorias'),
  ('palavra', 'Chegou no Prata', 'Made it to Silver', 'Llegó a Plata'),
  ('palavra', 'Chegou no Ouro', 'Made it to Gold', 'Llegó a Oro'),
  ('palavra', 'Chegou no Platina', 'Made it to Platinum', 'Llegó a Platino'),
  ('palavra', 'Chegou no Lendário', 'Made it to Legendary', 'Llegó a Legendario'),
  ('palavra', 'Virou GOAT', 'Became the GOAT', 'Se volvió GOAT'),
  ('palavra', 'Olheiro', 'Scout', 'Ojeador'),
  ('palavra', 'Tem torcida', 'Has fans', 'Tiene hinchada'),
  ('palavra', 'Fundou uma turma', 'Founded a crew', 'Fundó un grupo'),
  ('palavra', 'Organizador', 'Organizer', 'Organizador'),
  ('palavra', 'Apoiador', 'Supporter', 'Colaborador'),
  ('palavra', 'Estiloso', 'Stylish', 'Con estilo'),
  ('palavra', 'Bronze', 'Bronze', 'Bronce'),
  ('palavra', 'Prata', 'Silver', 'Plata'),
  ('palavra', 'Ouro', 'Gold', 'Oro'),
  ('palavra', 'Platina', 'Platinum', 'Platino'),
  ('palavra', 'Lendário', 'Legendary', 'Legendario'),
  ('palavra', 'janeiro', 'January', 'enero'),
  ('palavra', 'fevereiro', 'February', 'febrero'),
  ('palavra', 'março', 'March', 'marzo'),
  ('palavra', 'abril', 'April', 'abril'),
  ('palavra', 'maio', 'May', 'mayo'),
  ('palavra', 'junho', 'June', 'junio'),
  ('palavra', 'julho', 'July', 'julio'),
  ('palavra', 'agosto', 'August', 'agosto'),
  ('palavra', 'setembro', 'September', 'septiembre'),
  ('palavra', 'outubro', 'October', 'octubre'),
  ('palavra', 'novembro', 'November', 'noviembre'),
  ('palavra', 'dezembro', 'December', 'diciembre'),
  ('palavra', 'domingo', 'Sunday', 'domingo'),
  ('palavra', 'segunda', 'Monday', 'lunes'),
  ('palavra', 'terça', 'Tuesday', 'martes'),
  ('palavra', 'quarta', 'Wednesday', 'miércoles'),
  ('palavra', 'quinta', 'Thursday', 'jueves'),
  ('palavra', 'sexta', 'Friday', 'viernes'),
  ('palavra', 'sábado', 'Saturday', 'sábado'),
  ('palavra', 'Alguém', 'Someone', 'Alguien'),
  ('palavra', 'Resumo da pelada', 'Game recap', 'Resumen del partido'),
  ('palavra', 'Cartão de MVP', 'MVP card', 'Tarjeta de MVP'),
  ('palavra', 'Sua cartinha', 'Your player card', 'Tu carta'),
  ('palavra', 'Seu destaque', 'Your highlight', 'Tu destacado'),
  ('conquista', 'Conquista nova: {conquista} 🏅', 'New achievement: {conquista} 🏅', 'Logro nuevo: {conquista} 🏅'),
  ('conquista', 'Toque pra ver suas medalhas.', 'Tap to see your medals.', 'Toca para ver tus medallas.'),
  ('destaque', '🏆 Os destaques de {mes} saíram!', '🏆 The highlights of {mes} are out!', '🏆 ¡Salieron los destacados de {mes}!'),
  ('destaque', '🏆 Os destaques da {liga} saíram!', '🏆 The highlights of {liga} are out!', '🏆 ¡Salieron los destacados de {liga}!'),
  ('destaque', 'Veja quem foi o craque, o artilheiro, o goleiro e mais. Dá pra mandar no grupo.', 'See who was the star player, the top scorer, the best goalkeeper and more. You can share it with the group.', 'Mira quién fue el crack, el goleador, el arquero y más. Puedes mandarlo al grupo.'),
  ('nova_pelada', 'Nova pelada na {turma}', 'New game in {turma}', 'Nuevo partido en {turma}'),
  ('nova_pelada', '{pelada}: {quando}. Confirma aí?', '{pelada}: {quando}. Are you in?', '{pelada}: {quando}. ¿Confirmas?'),
  ('denuncia_chat', 'Mensagem denunciada no chat da {turma}', 'Message reported in the {turma} chat', 'Mensaje denunciado en el chat de {turma}'),
  ('denuncia_chat', 'Ela teve 3 denúncias e foi escondida.', 'It got 3 reports and was hidden.', 'Tuvo 3 denuncias y fue ocultado.'),
  ('denuncia_chat', 'Dá uma olhada e, se precisar, apague.', 'Take a look and delete it if needed.', 'Míralo y, si hace falta, bórralo.'),
  ('liga', '🏆 {liga} acabou', '🏆 {liga} is over', '🏆 {liga} terminó'),
  ('liga', 'Veja a tabela final e os premiados.', 'See the final table and the winners.', 'Mira la tabla final y los premiados.'),
  ('liga', '{campeao} é o campeão. Veja a tabela final e os premiados.', 'Champion: {campeao}. See the final table and the winners.', 'Campeón: {campeao}. Mira la tabla final y los premiados.'),
  ('pendente', 'A {pelada} rolou?', 'Did {pelada} happen?', '¿Se jugó {pelada}?'),
  ('pendente', 'Inicie o placar ou finalize se já jogaram. Se não rolou, cancele. Sem isso ela é cancelada às {hora}.', 'Start the score, or finish the game if you already played. If it didn''t happen, cancel it. Otherwise it is canceled at {hora}.', 'Inicia el marcador o finaliza si ya jugaron. Si no se jugó, cancélalo. Si no, se cancela a las {hora}.'),
  ('turma_parada', 'A turma {turma} foi excluída', 'The crew {turma} was deleted', 'El grupo {turma} fue eliminado'),
  ('turma_parada', 'Ela ficou muito tempo sem pelada. Quando quiser, é só criar outra e chamar a galera.', 'It went too long without a game. Whenever you want, create another one and invite everyone.', 'Pasó mucho tiempo sin partidos. Cuando quieras, crea otro e invita a todos.'),
  ('turma_parada', '⚠️ A turma {turma} vai ser excluída em 7 dias', '⚠️ The crew {turma} will be deleted in 7 days', '⚠️ El grupo {turma} será eliminado en 7 días'),
  ('turma_parada', 'Ela está sem pelada. Marque uma pelada pra manter a turma.', 'It has no games. Set up a game to keep the crew.', 'No tiene partidos. Arma un partido para mantener el grupo.'),
  ('comentario', 'Você recebeu um comentário novo', 'You got a new comment', 'Recibiste un comentario nuevo'),
  ('comentario', 'É anônimo: ninguém vê quem escreveu.', 'It''s anonymous: nobody can see who wrote it.', 'Es anónimo: nadie ve quién lo escribió.'),
  ('entrou_turma', '{pessoa} entrou na {turma}', '{pessoa} joined {turma}', '{pessoa} entró en {turma}'),
  ('admin', 'Você agora é administrador da {turma}', 'You''re now an administrator of {turma}', 'Ahora eres administrador de {turma}'),
  ('admin', 'Dá pra montar times, marcar placar e organizar as peladas.', 'You can set up teams, keep score and organize the games.', 'Puedes armar equipos, llevar el marcador y organizar los partidos.'),
  ('pedido_turma', '{pessoa} quer entrar na {turma}', '{pessoa} wants to join {turma}', '{pessoa} quiere entrar en {turma}'),
  ('pedido_turma', 'Toque pra ver o perfil e responder.', 'Tap to see the profile and answer.', 'Toca para ver el perfil y responder.'),
  ('pedido_aceito_turma', 'Você entrou na {turma}', 'You joined {turma}', 'Entraste en {turma}'),
  ('pedido_aceito_turma', 'Seu pedido foi aceito.', 'Your request was accepted.', 'Tu pedido fue aceptado.'),
  ('cancelada', 'A {pelada} de {dia} foi cancelada', '{pelada} on {dia} was canceled', '{pelada} del {dia} fue cancelado'),
  ('cancelada', 'Ninguém iniciou a pelada no horário. Ela fica no histórico e não conta.', 'Nobody started the game on time. It stays in the history and doesn''t count.', 'Nadie inició el partido a la hora. Queda en el historial y no cuenta.'),
  ('cancelada', 'Ela fica no histórico e não conta.', 'It stays in the history and doesn''t count.', 'Queda en el historial y no cuenta.'),
  ('mudou', '{pelada} mudou', '{pelada} changed', '{pelada} cambió'),
  ('mudou', 'Agora: {quando}, {local}', 'Now: {quando}, {local}', 'Ahora: {quando}, {local}'),
  ('avaliar', 'Avaliações abertas: {pelada}', 'Ratings open: {pelada}', 'Calificaciones abiertas: {pelada}'),
  ('avaliar', 'Dá sua nota pra galera até {hora}.', 'Rate everyone until {hora}.', 'Ponle nota a todos hasta las {hora}.'),
  ('mvp_voce', 'Você é o MVP da {pelada}!', 'You''re the MVP of {pelada}!', '¡Eres el MVP de {pelada}!'),
  ('mvp_voce', 'Toque pra ver e compartilhar o seu cartão.', 'Tap to see and share your card.', 'Toca para ver y compartir tu tarjeta.'),
  ('mvp', 'MVP da {pelada}: {pessoa}', 'MVP of {pelada}: {pessoa}', 'MVP de {pelada}: {pessoa}'),
  ('mvp', 'Toque pra ver o cartão do craque.', 'Tap to see the star player''s card.', 'Toca para ver la tarjeta del crack.'),
  ('confirmou', '{pessoa} confirmou na {pelada}', '{pessoa} is in for {pelada}', '{pessoa} confirmó en {pelada}'),
  ('confirmou', '{n}/{vagas} confirmados', '{n}/{vagas} confirmed', '{n}/{vagas} confirmados'),
  ('pedido_pelada', '{pessoa} pediu pra entrar na {pelada}', '{pessoa} asked to join {pelada}', '{pessoa} pidió entrar en {pelada}'),
  ('pedido_pelada', 'Toque pra aceitar ou recusar.', 'Tap to accept or decline.', 'Toca para aceptar o rechazar.'),
  ('pedido_aceito', 'Você entrou na {pelada}', 'You''re in for {pelada}', 'Entraste en {pelada}'),
  ('pedido_aceito', '{quando}', '{quando}', '{quando}'),
  ('desistiu', '{pessoa} desistiu da {pelada}', '{pessoa} dropped out of {pelada}', '{pessoa} se bajó de {pelada}'),
  ('desistiu', '{n}/{vagas} confirmados', '{n}/{vagas} confirmed', '{n}/{vagas} confirmados'),
  ('tirado', 'Você saiu da lista da {pelada}', 'You''re off the list for {pelada}', 'Saliste de la lista de {pelada}'),
  ('tirado', '{quando}', '{quando}', '{quando}'),
  ('lotou', '{pelada} lotou', '{pelada} is full', '{pelada} se llenó'),
  ('lotou', '{n}/{vagas} confirmados', '{n}/{vagas} confirmed', '{n}/{vagas} confirmados'),
  ('quem_avaliou', '{n} pessoa te avaliou na {pelada}', '{n} person rated you in {pelada}', '{n} persona te calificó en {pelada}'),
  ('quem_avaliou', '{n} pessoas te avaliaram na {pelada}', '{n} people rated you in {pelada}', '{n} personas te calificaron en {pelada}'),
  ('quem_avaliou', 'Toque pra ver quem deu cada nota.', 'Tap to see who gave each rating.', 'Toca para ver quién puso cada nota.'),
  ('quem_avaliou', 'Quer saber quem foi? Toque pra ver 👀', 'Want to know who it was? Tap to see 👀', '¿Quieres saber quién fue? Toca para ver 👀'),
  ('seguidor', '{pessoa} começou a te seguir', '{pessoa} started following you', '{pessoa} empezó a seguirte'),
  ('subiu', 'Você subiu pro {tier}!', 'You moved up to {tier}!', '¡Subiste a {tier}!'),
  ('subiu', 'Toque pra revelar sua carta nova.', 'Tap to reveal your new card.', 'Toca para revelar tu carta nueva.'),
  ('colega_subiu', '{pessoa} chegou no {tier}', '{pessoa} reached {tier}', '{pessoa} llegó a {tier}'),
  ('colega_subiu', 'Toque pra ver a carta.', 'Tap to see the card.', 'Toca para ver la carta.'),
  ('reacao', '{emoji} {pessoa} reagiu ao seu post', '{emoji} {pessoa} reacted to your post', '{emoji} {pessoa} reaccionó a tu publicación'),
  ('reacao', '{emoji} {pessoa} reagiu ao seu story', '{emoji} {pessoa} reacted to your story', '{emoji} {pessoa} reaccionó a tu historia'),
  ('reacao', '{item} no feed do Goating', '{item} on the Goating feed', '{item} en el feed de Goating'),
  ('lembrete_org', '{pelada} às {hora}: {n} confirmados', '{pelada} at {hora}: {n} confirmed', '{pelada} a las {hora}: {n} confirmados'),
  ('lembrete_org', 'Bora montar os times?', 'Shall we set up the teams?', '¿Armamos los equipos?'),
  ('lembrete', 'Hoje tem: {pelada} às {hora}', 'Today: {pelada} at {hora}', 'Hoy: {pelada} a las {hora}'),
  ('avaliar_fim', 'Faltam 30 min pra avaliar a {pelada}', '30 min left to rate {pelada}', 'Quedan 30 min para calificar {pelada}'),
  ('avaliar_fim', 'Depois disso sai o MVP.', 'Then the MVP comes out.', 'Después sale el MVP.'),
  ('premium', 'Bem-vindo ao Premium 👑', 'Welcome to Premium 👑', 'Te damos la bienvenida a Premium 👑'),
  ('premium', 'Sua carta completa, molduras e o ranking inteiro já estão liberados.', 'Your full card, frames and the whole ranking are now unlocked.', 'Tu carta completa, los marcos y el ranking entero ya están liberados.'),
  ('premium', 'Seu Premium foi renovado 👑', 'Your Premium was renewed 👑', 'Tu Premium se renovó 👑'),
  ('premium', 'Valeu por continuar no Goating Premium.', 'Thanks for staying with Goating Premium.', 'Gracias por seguir en Goating Premium.'),
  ('premium', 'Não conseguimos cobrar seu cartão', 'We couldn''t charge your card', 'No pudimos cobrar tu tarjeta'),
  ('premium', 'Atualize o cartão pra não perder o Premium.', 'Update your card so you don''t lose Premium.', 'Actualiza la tarjeta para no perder Premium.'),
  ('premium', 'O pagamento do Premium não passou', 'Your Premium payment didn''t go through', 'El pago de Premium no pasó'),
  ('premium', 'Confira a forma de pagamento na {loja} pra não perder o Premium.', 'Check your payment method on the {loja} so you don''t lose Premium.', 'Revisa la forma de pago en {loja} para no perder Premium.');

/* Texto de um aviso no idioma pedido. Sem modelo que combine, devolve o português. */
CREATE FUNCTION public.traduzir_aviso(p_tipo text, p_texto text, p_idioma text)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  m record;
  v_valores text[];
  v_nome text;
  v_valor text;
  v_partes text[];
  v_saida text;
  i int;
BEGIN
  IF p_texto IS NULL OR p_idioma = 'pt' THEN
    RETURN p_texto;
  END IF;

  FOR m IN
    SELECT t.pt, CASE p_idioma WHEN 'en' THEN t.en ELSE t.es END AS alvo
    FROM public.textos_de_aviso t
    WHERE t.tipo = p_tipo
    -- o modelo com mais texto fixo primeiro
    ORDER BY length(regexp_replace(t.pt, '\{\w+\}', '', 'g')) DESC, t.pt
  LOOP
    v_partes := regexp_match(p_texto,
      '^' || regexp_replace(
        replace(replace(replace(replace(replace(
          regexp_replace(m.pt, '([][*.+?()|^$\\])', '\\\1', 'g'),
          '{n}', '(\d+)'), '{vagas}', '(\d+)'), '{hora}', '(\d\d:\d\d)'), '{dia}', '(\d\d/\d\d)'),
          '{quando}', '(\S+, \d\d/\d\d às \d\d:\d\d)'),
        '\{\w+\}', '(.+)', 'g') || '$');
    CONTINUE WHEN v_partes IS NULL;

    v_saida := m.alvo;
    i := 0;
    FOR v_nome IN SELECT x[1] FROM regexp_matches(m.pt, '\{(\w+)\}', 'g') x LOOP
      i := i + 1;
      v_valor := v_partes[i];
      IF v_nome = 'quando' THEN
        v_valores := regexp_match(v_valor, '^(\S+), (\d\d/\d\d) às (\d\d:\d\d)$');
        SELECT CASE p_idioma
                 WHEN 'en' THEN t.en || ', ' || to_char(to_date('2000/' || v_valores[2], 'YYYY/DD/MM'), 'Mon FMDD') || ' at '
                 ELSE t.es || ', ' || v_valores[2] || ' a las ' END || v_valores[3]
          INTO v_valor
          FROM public.textos_de_aviso t WHERE t.tipo = 'palavra' AND t.pt = v_valores[1];
      ELSIF v_nome = 'dia' AND p_idioma = 'en' THEN
        v_valor := to_char(to_date('2000/' || v_valor, 'YYYY/DD/MM'), 'Mon FMDD');
      ELSIF v_nome IN ('tier', 'conquista', 'mes', 'item') OR (v_nome = 'pessoa' AND v_valor = 'Alguém') THEN
        SELECT CASE p_idioma WHEN 'en' THEN t.en ELSE t.es END INTO v_valor
          FROM public.textos_de_aviso t WHERE t.tipo = 'palavra' AND t.pt = v_partes[i];
      END IF;
      v_saida := replace(v_saida, '{' || v_nome || '}', coalesce(v_valor, v_partes[i]));
    END LOOP;
    RETURN v_saida;
  END LOOP;
  RETURN p_texto;
EXCEPTION WHEN OTHERS THEN
  -- tradução nunca pode derrubar quem está avisando (confirmar presença, finalizar pelada...)
  RETURN p_texto;
END;
$function$;
REVOKE ALL ON FUNCTION public.traduzir_aviso(text, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.notificar(p_user uuid, p_tipo text, p_titulo text, p_corpo text, p_link text, p_chave text DEFAULT NULL::text, p_mesmo_se_eu boolean DEFAULT false)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_idioma text;
BEGIN
  IF p_user IS NULL OR (p_user = auth.uid() AND NOT p_mesmo_se_eu) THEN
    RETURN;
  END IF;
  SELECT p.idioma INTO v_idioma FROM public.profiles p WHERE p.id = p_user AND NOT p.eh_convidado;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  INSERT INTO public.notificacoes (user_id, tipo, titulo, corpo, link, chave)
  VALUES (p_user, p_tipo,
    left(public.traduzir_aviso(p_tipo, p_titulo, v_idioma), 200),
    left(public.traduzir_aviso(p_tipo, p_corpo, v_idioma), 300),
    p_link, p_chave)
  ON CONFLICT (user_id, chave) WHERE chave IS NOT NULL DO NOTHING;
END;
$function$;
