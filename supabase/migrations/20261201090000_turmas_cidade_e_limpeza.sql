-- Turmas da cidade (descobrir turmas ativas, com quem eu sigo nelas), limpeza das turmas
-- abandonadas (com aviso ao dono 7 dias antes) e a marca de tutorial já visto no perfil.

-- ===================================================================== tutorial

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS tutoriais_vistos text[] NOT NULL DEFAULT '{}';

-- ===================================================================== turmas da cidade

-- turmas ativas da cidade em que eu não estou: pelada nos últimos 14 dias, pelada marcada pra
-- frente ou turma nova (menos de 14 dias). Primeiro as que têm gente que eu sigo.
CREATE OR REPLACE FUNCTION public.turmas_da_cidade(p_cidade text)
RETURNS TABLE (
  crew_id uuid, nome text, escudo_url text, capa_url text, nota numeric, membros bigint,
  peladas_finalizadas bigint, aceita_pedidos boolean, ultima_pelada date, proxima_pelada date,
  seguidos jsonb, seguidos_total bigint
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  WITH hoje AS (SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS d),
  base AS (
    SELECT c.*,
      (SELECT max(m.data) FROM public.matches m, hoje
       WHERE m.crew_id = c.id AND m.data <= hoje.d AND m.status <> 'cancelada') AS ultima,
      (SELECT min(m.data) FROM public.matches m, hoje
       WHERE m.crew_id = c.id AND m.data > hoje.d AND m.status <> 'cancelada') AS proxima
    FROM public.crews c
    WHERE c.excluida_em IS NULL
      AND c.cidade = p_cidade
      AND c.dono_id <> auth.uid()
      AND NOT EXISTS (SELECT 1 FROM public.crew_members eu
                      WHERE eu.crew_id = c.id AND eu.user_id = auth.uid() AND eu.removido_em IS NULL)
  ),
  ativas AS (
    SELECT b.* FROM base b, hoje
    WHERE b.proxima IS NOT NULL
       OR b.ultima >= hoje.d - 14
       OR b.criado_em >= now() - interval '14 days'
  ),
  seg AS (
    SELECT cm.crew_id, p.nome_exibicao AS nome, p.foto_url,
           row_number() OVER (PARTITION BY cm.crew_id ORDER BY f.criado_em DESC) AS n
    FROM public.crew_members cm
    JOIN public.followers f ON f.seguido_id = cm.user_id AND f.seguidor_id = auth.uid()
    JOIN public.profiles p ON p.id = cm.user_id
    WHERE cm.crew_id IN (SELECT a.id FROM ativas a) AND cm.removido_em IS NULL
  )
  SELECT a.id, a.nome, a.escudo_url, a.capa_url, a.nota,
    (SELECT count(*) FROM public.crew_members cm WHERE cm.crew_id = a.id AND cm.removido_em IS NULL),
    (SELECT count(*) FROM public.matches m WHERE m.crew_id = a.id AND m.status = 'finalizada'),
    a.aceita_pedidos, a.ultima, a.proxima,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('nome', s.nome, 'foto_url', s.foto_url) ORDER BY s.n)
              FROM seg s WHERE s.crew_id = a.id AND s.n <= 3), '[]'::jsonb),
    (SELECT count(*) FROM seg s WHERE s.crew_id = a.id)
  FROM ativas a
  ORDER BY (SELECT count(*) FROM seg s WHERE s.crew_id = a.id) > 0 DESC,
           a.proxima IS NULL, a.proxima, a.ultima DESC NULLS LAST, a.criado_em DESC
  LIMIT 50;
$$;
REVOKE ALL ON FUNCTION public.turmas_da_cidade(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.turmas_da_cidade(text) TO authenticated;

-- ===================================================================== turmas paradas

ALTER TABLE public.crews ADD COLUMN IF NOT EXISTS aviso_exclusao_em timestamptz;

-- abandonada em p_em (sem pelada marcada pra frente e): nunca teve pelada depois de 14 dias,
-- ou no máximo 1 membro (com ou sem conta) e nada nos últimos 14 dias, ou 60 dias sem pelada
CREATE OR REPLACE FUNCTION public.turma_abandonada(p_crew uuid, p_em timestamptz DEFAULT now())
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH c AS (SELECT * FROM public.crews WHERE id = p_crew AND excluida_em IS NULL),
  d AS (SELECT (p_em AT TIME ZONE 'America/Sao_Paulo')::date AS dia),
  info AS (
    SELECT c.criado_em,
      (SELECT max(m.data) FROM public.matches m, d
       WHERE m.crew_id = c.id AND m.data <= d.dia AND m.status <> 'cancelada') AS ultima,
      EXISTS (SELECT 1 FROM public.matches m
              WHERE m.crew_id = c.id AND m.status <> 'cancelada'
                AND m.data > (now() AT TIME ZONE 'America/Sao_Paulo')::date) AS tem_futura,
      (SELECT count(*) FROM public.crew_members cm
       WHERE cm.crew_id = c.id AND cm.removido_em IS NULL) AS membros
    FROM c
  )
  SELECT COALESCE((
    SELECT NOT i.tem_futura AND i.criado_em < p_em - interval '14 days' AND (
         i.ultima IS NULL
      OR (i.membros <= 1 AND i.ultima < d.dia - 14)
      OR i.ultima < d.dia - 60)
    FROM info i, d), false);
$$;
REVOKE ALL ON FUNCTION public.turma_abandonada(uuid, timestamptz) FROM PUBLIC, anon, authenticated;

-- todo dia: avisa o dono 7 dias antes, desfaz o aviso se a turma voltou a jogar e exclui as
-- que continuam abandonadas depois do aviso (igual ao excluir_turma do dono)
CREATE OR REPLACE FUNCTION public.limpar_turmas_paradas()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  t record;
BEGIN
  -- voltou a ter atividade: some o aviso
  UPDATE public.crews c SET aviso_exclusao_em = NULL
  WHERE c.excluida_em IS NULL AND c.aviso_exclusao_em IS NOT NULL
    AND NOT public.turma_abandonada(c.id, now() + interval '7 days');

  -- avisou há 7 dias e continua abandonada: exclui
  FOR t IN
    SELECT c.id, c.nome, c.dono_id FROM public.crews c
    WHERE c.excluida_em IS NULL AND c.aviso_exclusao_em <= now() - interval '7 days'
      AND public.turma_abandonada(c.id, now())
  LOOP
    DELETE FROM public.matches WHERE crew_id = t.id AND status <> 'finalizada';
    UPDATE public.matches SET crew_id = NULL WHERE crew_id = t.id;
    UPDATE public.crew_members SET admin = false WHERE crew_id = t.id AND admin;
    UPDATE public.crews SET excluida_em = now() WHERE id = t.id;
    -- conta pro dono o que houve; as peladas jogadas continuam no histórico dele
    PERFORM public.notificar(t.dono_id, 'turma_parada',
      'A turma ' || t.nome || ' foi excluída',
      'Ela ficou muito tempo sem pelada. Quando quiser, é só criar outra e chamar a galera.',
      '/turmas',
      'turma_excluida:' || t.id, true);
  END LOOP;

  -- vai estar abandonada daqui a 7 dias: avisa o dono uma vez
  FOR t IN
    SELECT c.id, c.nome, c.dono_id FROM public.crews c
    WHERE c.excluida_em IS NULL AND c.aviso_exclusao_em IS NULL
      AND public.turma_abandonada(c.id, now() + interval '7 days')
  LOOP
    UPDATE public.crews SET aviso_exclusao_em = now() WHERE id = t.id;
    PERFORM public.notificar(t.dono_id, 'turma_parada',
      '⚠️ A turma ' || t.nome || ' vai ser excluída em 7 dias',
      'Ela está sem pelada. Marque uma pelada pra manter a turma.',
      '/turma/' || t.id,
      'turma_parada:' || t.id || ':' || to_char(now(), 'YYYY-MM-DD'), true);
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.limpar_turmas_paradas() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('limpar-turmas') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'limpar-turmas');
-- 13h UTC = 10h em Brasília
SELECT cron.schedule('limpar-turmas', '0 13 * * *', 'SELECT public.limpar_turmas_paradas();');
