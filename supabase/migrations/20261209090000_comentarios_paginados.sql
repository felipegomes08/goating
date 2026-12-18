-- Comentários paginados. O perfil passa a mostrar só os 3 mais relevantes e o resto abre
-- numa lista que carrega aos poucos: jogador com 300 comentários não pode virar um perfil
-- sem fim, e o limite fixo de 50 escondia o que passava disso.
--
-- `p_limite` e `p_pular` têm padrão (50 e 0): o app que já está nas lojas chama só com o id
-- e continua recebendo o mesmo de antes. `total` é quantos existem ao todo, pra tela dizer
-- "ver todos os N".
--
-- Relevância: o próprio comentário vem primeiro (quem escreveu acha o seu), depois os mais
-- recentes por mês e, dentro do mês, os mais longos (comentário com conteúdo vale mais que
-- "boa"). Continua sem dia nem ordem de chegada, pra não entregar quem escreveu.

DROP FUNCTION IF EXISTS public.comentarios_do_jogador(UUID);
CREATE FUNCTION public.comentarios_do_jogador(
  p_user_id UUID, p_limite INT DEFAULT 50, p_pular INT DEFAULT 0
)
RETURNS TABLE (
  id UUID, autor_id UUID, autor_nome TEXT, autor_foto TEXT, comentario TEXT,
  criado_em TIMESTAMPTZ, pelada TEXT, meu BOOLEAN, denunciei BOOLEAN, oculto BOOLEAN,
  total BIGINT
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    e.id, NULL::uuid, 'Anônimo'::text, NULL::text, e.comentario,
    date_trunc('month', e.criado_em), NULL::text,
    e.avaliador_id = auth.uid(),
    EXISTS (SELECT 1 FROM public.denuncias d
            WHERE d.tipo = 'comentario_jogador' AND d.alvo_id = e.id AND d.denunciante_id = auth.uid()),
    public.comentario_oculto('comentario_jogador', e.id),
    count(*) OVER ()
  FROM public.evaluations e
  WHERE e.avaliado_id = p_user_id
    AND e.comentario IS NOT NULL
    AND (e.avaliador_id = auth.uid() OR NOT public.comentario_oculto('comentario_jogador', e.id))
  ORDER BY coalesce(e.avaliador_id = auth.uid(), false) DESC, date_trunc('month', e.criado_em) DESC,
    length(e.comentario) DESC, md5(e.id::text)
  LIMIT least(greatest(p_limite, 1), 50) OFFSET greatest(p_pular, 0);
$$;

DROP FUNCTION IF EXISTS public.comentarios_da_turma(UUID);
CREATE FUNCTION public.comentarios_da_turma(
  p_crew_id UUID, p_limite INT DEFAULT 50, p_pular INT DEFAULT 0
)
RETURNS TABLE (
  id UUID, autor_id UUID, autor_nome TEXT, autor_foto TEXT, comentario TEXT,
  criado_em TIMESTAMPTZ, meu BOOLEAN, denunciei BOOLEAN, oculto BOOLEAN,
  total BIGINT
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    r.id, NULL::uuid, 'Anônimo'::text, NULL::text, r.comentario,
    date_trunc('month', r.atualizado_em),
    r.autor_id = auth.uid(),
    EXISTS (SELECT 1 FROM public.denuncias d
            WHERE d.tipo = 'comentario_turma' AND d.alvo_id = r.id AND d.denunciante_id = auth.uid()),
    public.comentario_oculto('comentario_turma', r.id),
    count(*) OVER ()
  FROM public.crew_reviews r
  WHERE r.crew_id = p_crew_id
    AND r.comentario IS NOT NULL
    AND (r.autor_id = auth.uid() OR NOT public.comentario_oculto('comentario_turma', r.id))
  ORDER BY coalesce(r.autor_id = auth.uid(), false) DESC, date_trunc('month', r.atualizado_em) DESC,
    length(r.comentario) DESC, md5(r.id::text)
  LIMIT least(greatest(p_limite, 1), 50) OFFSET greatest(p_pular, 0);
$$;

REVOKE ALL ON FUNCTION public.comentarios_do_jogador(UUID, INT, INT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.comentarios_da_turma(UUID, INT, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.comentarios_do_jogador(UUID, INT, INT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.comentarios_da_turma(UUID, INT, INT) TO authenticated, service_role;
