-- Desempate da tabela da liga: pontos, depois mais MVPs, depois menos jogos (quem fez os mesmos
-- pontos em menos jogos teve aproveitamento melhor). Gols saíram do desempate porque eram
-- injustos com os goleiros. Mesma assinatura de antes: só muda a ordem e a posição (rank).
CREATE OR REPLACE FUNCTION public.tabela_da_liga(p_liga_id uuid)
RETURNS TABLE(
  posicao integer, member_id uuid, user_id uuid, nome text, foto_url text, pontos integer,
  peladas integer, jogos integer, vitorias integer, empates integer, derrotas integer,
  gols integer, assistencias integer, defesas integer, mvps integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH l AS (SELECT * FROM public.ligas WHERE id = p_liga_id),
  s AS (
    SELECT st.*,
      (st.vitorias * l.pts_vitoria + st.empates * l.pts_empate + st.peladas * l.pts_presenca
       + st.gols * l.pts_gol + st.mvps * l.pts_mvp)::integer AS pts
    FROM l, LATERAL public.crew_stats(l.crew_id, l.inicio, l.fim) st
  )
  SELECT
    (rank() OVER (ORDER BY s.pts DESC, s.mvps DESC, s.jogos ASC))::integer,
    s.member_id, s.user_id, s.nome, s.foto_url, s.pts,
    s.peladas::integer, s.jogos::integer, s.vitorias::integer, s.empates::integer,
    s.derrotas::integer, s.gols::integer, s.assistencias::integer, s.defesas::integer,
    s.mvps::integer
  FROM s
  ORDER BY s.pts DESC, s.mvps DESC, s.jogos ASC, s.nome;
$$;
