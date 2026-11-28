-- Destaques da turma ("stories"): no fim da liga, do mês e do ano, os vencedores de cada
-- categoria viram artes pra ver e compartilhar. Bolinha verde enquanto a pessoa não viu.
--
-- Categorias: craque (mais pontos: 3 por vitória e 1 por empate; na liga, o campeão da tabela),
-- artilheiro, garçom, paredão (defesas épicas), rei do MVP, mais presente e goleiro (menor média
-- de gols sofridos entre quem jogou pelo menos metade das peladas do período).

-- ===================================================================== tabelas

CREATE TABLE public.destaques (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crew_id uuid NOT NULL REFERENCES public.crews (id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('liga', 'mes', 'ano')),
  -- liga: id da liga; mês: '2026-10'; ano: '2026'
  referencia text NOT NULL,
  -- 'Liga de Fim de Ano', 'outubro de 2026', '2026'
  titulo text NOT NULL,
  categoria text NOT NULL CHECK (categoria IN
    ('craque', 'artilheiro', 'goleiro', 'garcom', 'paredao', 'rei_mvp', 'mais_presente')),
  member_id uuid NOT NULL REFERENCES public.crew_members (id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  nome text NOT NULL,
  valor numeric NOT NULL,
  -- o número já escrito pra arte: '12 gols', 'média 6,2 · 4 jogos'
  detalhe text NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (crew_id, tipo, referencia, categoria, member_id)
);
CREATE INDEX destaques_crew ON public.destaques (crew_id, criado_em DESC);

CREATE TABLE public.destaques_vistos (
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  crew_id uuid NOT NULL REFERENCES public.crews (id) ON DELETE CASCADE,
  -- 'mes:2026-10', 'ano:2026', 'liga:<id>'
  grupo text NOT NULL,
  visto_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, crew_id, grupo)
);

ALTER TABLE public.destaques ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.destaques_vistos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.destaques FROM anon, authenticated;
REVOKE ALL ON public.destaques_vistos FROM anon, authenticated;
GRANT SELECT ON public.destaques TO authenticated;
GRANT SELECT ON public.destaques_vistos TO authenticated;
-- quem é da turma (ou a gere) vê os destaques dela
CREATE POLICY destaques_select_turma ON public.destaques FOR SELECT TO authenticated
  USING (public.membro_da_turma(crew_id) OR public.gere_turma(crew_id));
CREATE POLICY destaques_vistos_select_meus ON public.destaques_vistos FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- marca um grupo de destaques como visto (o anel da bolinha fica cinza)
CREATE OR REPLACE FUNCTION public.marcar_destaque_visto(p_crew_id uuid, p_grupo text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.destaques_vistos (user_id, crew_id, grupo)
  SELECT auth.uid(), p_crew_id, left(p_grupo, 80)
  WHERE auth.uid() IS NOT NULL
    AND (public.membro_da_turma(p_crew_id) OR public.gere_turma(p_crew_id))
  ON CONFLICT (user_id, crew_id, grupo) DO UPDATE SET visto_em = now();
$$;
REVOKE ALL ON FUNCTION public.marcar_destaque_visto(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.marcar_destaque_visto(uuid, text) TO authenticated;

-- ===================================================================== gerar

-- "12 gols" / "1 gol"
CREATE OR REPLACE FUNCTION public.plural_destaque(p_n numeric, p_um text, p_varios text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT p_n::bigint || ' ' || CASE WHEN p_n = 1 THEN p_um ELSE p_varios END;
$$;

-- goleiros que venceram (menor média, sem "poucos jogos") no período
CREATE OR REPLACE FUNCTION public.goleiros_destaque(p_crew uuid, p_desde date, p_ate date)
RETURNS TABLE (member_id uuid, user_id uuid, nome text, media numeric, jogos bigint)
LANGUAGE sql STABLE SET search_path = public AS $$
  WITH g AS (
    SELECT x.member_id, x.user_id, x.nome, x.jogos,
           round(x.sofridos::numeric / x.jogos, 2) AS media
    FROM public.crew_goleiros(p_crew, p_desde, p_ate) x
    WHERE x.jogos > 0 AND x.peladas * 2 >= x.peladas_no_periodo
  )
  SELECT g.member_id, g.user_id, g.nome, g.media, g.jogos FROM g
  WHERE g.media = (SELECT min(media) FROM g);
$$;
REVOKE ALL ON FUNCTION public.goleiros_destaque(uuid, date, date) FROM PUBLIC, anon, authenticated;

-- avisa a turma que os destaques saíram (um aviso por grupo)
CREATE OR REPLACE FUNCTION public.avisar_destaques(p_crew uuid, p_tipo text, p_ref text, p_titulo text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  u uuid;
  v_quando text := CASE p_tipo WHEN 'liga' THEN 'da ' || p_titulo
                               WHEN 'ano' THEN 'de ' || p_titulo
                               ELSE 'de ' || split_part(p_titulo, ' ', 1) END;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.destaques
                 WHERE crew_id = p_crew AND tipo = p_tipo AND referencia = p_ref) THEN
    RETURN;
  END IF;
  FOR u IN
    SELECT cm.user_id FROM public.crew_members cm
    WHERE cm.crew_id = p_crew AND cm.user_id IS NOT NULL AND cm.removido_em IS NULL
  LOOP
    PERFORM public.notificar(u, 'destaque',
      '🏆 Os destaques ' || v_quando || ' saíram!',
      'Veja quem foi o craque, o artilheiro, o goleiro e mais. Dá pra mandar no grupo.',
      '/turma/' || p_crew || '?story=' || p_tipo || ':' || p_ref,
      'destaque:' || p_crew || ':' || p_tipo || ':' || p_ref, true);
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.avisar_destaques(uuid, text, text, text) FROM PUBLIC, anon, authenticated;

-- destaques do mês ou do ano a partir dos números da turma no período
CREATE OR REPLACE FUNCTION public.gerar_destaques_do_periodo(
  p_crew uuid, p_tipo text, p_ref text, p_titulo text, p_desde date, p_ate date,
  p_avisar boolean DEFAULT true)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  CREATE TEMP TABLE IF NOT EXISTS _stats_destaque ON COMMIT DROP AS
    SELECT * FROM public.crew_stats(p_crew, p_desde, p_ate) WITH NO DATA;
  DELETE FROM _stats_destaque;
  INSERT INTO _stats_destaque SELECT * FROM public.crew_stats(p_crew, p_desde, p_ate);

  INSERT INTO public.destaques (crew_id, tipo, referencia, titulo, categoria, member_id, user_id,
                                nome, valor, detalhe)
  SELECT p_crew, p_tipo, p_ref, p_titulo, c.categoria, s.member_id, s.user_id, s.nome, c.valor,
         c.detalhe
  FROM _stats_destaque s
  CROSS JOIN LATERAL (VALUES
    ('craque', (3 * s.vitorias + s.empates)::numeric,
       public.plural_destaque(3 * s.vitorias + s.empates, 'ponto', 'pontos') || ' · '
       || public.plural_destaque(s.vitorias, 'vitória', 'vitórias')),
    ('artilheiro', s.gols::numeric, public.plural_destaque(s.gols, 'gol', 'gols')),
    ('garcom', s.assistencias::numeric,
       public.plural_destaque(s.assistencias, 'assistência', 'assistências')),
    ('paredao', s.defesas::numeric, public.plural_destaque(s.defesas, 'defesa épica', 'defesas épicas')),
    ('rei_mvp', s.mvps::numeric, public.plural_destaque(s.mvps, 'vez MVP', 'vezes MVP')),
    ('mais_presente', s.peladas::numeric, public.plural_destaque(s.peladas, 'pelada', 'peladas'))
  ) AS c(categoria, valor, detalhe)
  WHERE c.valor > 0
    AND c.valor = (SELECT max(CASE c.categoria
                     WHEN 'craque' THEN 3 * x.vitorias + x.empates
                     WHEN 'artilheiro' THEN x.gols WHEN 'garcom' THEN x.assistencias
                     WHEN 'paredao' THEN x.defesas WHEN 'rei_mvp' THEN x.mvps
                     ELSE x.peladas END) FROM _stats_destaque x)
  ON CONFLICT DO NOTHING;

  INSERT INTO public.destaques (crew_id, tipo, referencia, titulo, categoria, member_id, user_id,
                                nome, valor, detalhe)
  SELECT p_crew, p_tipo, p_ref, p_titulo, 'goleiro', g.member_id, g.user_id, g.nome, g.media,
         'média ' || replace(to_char(g.media, 'FM990.0'), '.', ',') || ' · '
         || public.plural_destaque(g.jogos, 'jogo', 'jogos')
  FROM public.goleiros_destaque(p_crew, p_desde, p_ate) g
  ON CONFLICT DO NOTHING;

  IF p_avisar THEN
    PERFORM public.avisar_destaques(p_crew, p_tipo, p_ref, p_titulo);
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.gerar_destaques_do_periodo(uuid, text, text, text, date, date, boolean)
  FROM PUBLIC, anon, authenticated;

-- destaques da liga: os prêmios dela (já fechados) + o goleiro do período da liga
CREATE OR REPLACE FUNCTION public.gerar_destaques_da_liga(p_liga_id uuid, p_avisar boolean DEFAULT true)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  l public.ligas;
BEGIN
  SELECT * INTO l FROM public.ligas WHERE id = p_liga_id;
  IF l.id IS NULL OR l.encerrada_em IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.destaques (crew_id, tipo, referencia, titulo, categoria, member_id, user_id,
                                nome, valor, detalhe)
  SELECT l.crew_id, 'liga', l.id::text, l.nome,
         CASE p.categoria WHEN 'campeao' THEN 'craque' ELSE p.categoria END,
         p.member_id, p.user_id, p.nome, p.valor,
         CASE p.categoria
           WHEN 'campeao' THEN 'campeão · ' || public.plural_destaque(p.valor, 'ponto', 'pontos')
           WHEN 'artilheiro' THEN public.plural_destaque(p.valor, 'gol', 'gols')
           WHEN 'garcom' THEN public.plural_destaque(p.valor, 'assistência', 'assistências')
           WHEN 'paredao' THEN public.plural_destaque(p.valor, 'defesa épica', 'defesas épicas')
           WHEN 'rei_mvp' THEN public.plural_destaque(p.valor, 'vez MVP', 'vezes MVP')
           ELSE public.plural_destaque(p.valor, 'pelada', 'peladas') END
  FROM public.premios_de_liga p
  WHERE p.liga_id = l.id
  ON CONFLICT DO NOTHING;

  INSERT INTO public.destaques (crew_id, tipo, referencia, titulo, categoria, member_id, user_id,
                                nome, valor, detalhe)
  SELECT l.crew_id, 'liga', l.id::text, l.nome, 'goleiro', g.member_id, g.user_id, g.nome, g.media,
         'média ' || replace(to_char(g.media, 'FM990.0'), '.', ',') || ' · '
         || public.plural_destaque(g.jogos, 'jogo', 'jogos')
  FROM public.goleiros_destaque(l.crew_id, l.inicio, LEAST(l.fim, l.encerrada_em::date)) g
  ON CONFLICT DO NOTHING;

  IF p_avisar THEN
    PERFORM public.avisar_destaques(l.crew_id, 'liga', l.id::text, l.nome);
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.gerar_destaques_da_liga(uuid, boolean) FROM PUBLIC, anon, authenticated;

-- a liga fechou (pelo gestor ou pelo cron): saem os destaques dela
CREATE OR REPLACE FUNCTION public.liga_fechou_destaques()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.encerrada_em IS NOT NULL AND OLD.encerrada_em IS NULL THEN
    PERFORM public.gerar_destaques_da_liga(NEW.id);
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS ligas_destaques ON public.ligas;
CREATE TRIGGER ligas_destaques AFTER UPDATE OF encerrada_em ON public.ligas
  FOR EACH ROW EXECUTE FUNCTION public.liga_fechou_destaques();

-- todo dia: o mês que acabou (e, em janeiro, o ano que acabou) de cada turma que jogou nele
CREATE OR REPLACE FUNCTION public.fechar_destaques_do_periodo()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_ini_mes date := (date_trunc('month', v_hoje) - interval '1 month')::date;
  v_fim_mes date := (date_trunc('month', v_hoje) - interval '1 day')::date;
  v_ano int := extract(year FROM v_hoje)::int - 1;
  v_meses text[] := ARRAY['janeiro','fevereiro','março','abril','maio','junho','julho','agosto',
                          'setembro','outubro','novembro','dezembro'];
  c uuid;
BEGIN
  FOR c IN
    SELECT DISTINCT m.crew_id FROM public.matches m
    WHERE m.crew_id IS NOT NULL AND m.placar_finalizado_em IS NOT NULL
      AND m.data BETWEEN v_ini_mes AND v_fim_mes
      AND NOT EXISTS (SELECT 1 FROM public.destaques d
                      WHERE d.crew_id = m.crew_id AND d.tipo = 'mes'
                        AND d.referencia = to_char(v_ini_mes, 'YYYY-MM'))
  LOOP
    PERFORM public.gerar_destaques_do_periodo(c, 'mes', to_char(v_ini_mes, 'YYYY-MM'),
      v_meses[extract(month FROM v_ini_mes)::int] || ' de ' || extract(year FROM v_ini_mes),
      v_ini_mes, v_fim_mes);
  END LOOP;

  IF extract(month FROM v_hoje) = 1 THEN
    FOR c IN
      SELECT DISTINCT m.crew_id FROM public.matches m
      WHERE m.crew_id IS NOT NULL AND m.placar_finalizado_em IS NOT NULL
        AND extract(year FROM m.data) = v_ano
        AND NOT EXISTS (SELECT 1 FROM public.destaques d
                        WHERE d.crew_id = m.crew_id AND d.tipo = 'ano'
                          AND d.referencia = v_ano::text)
    LOOP
      PERFORM public.gerar_destaques_do_periodo(c, 'ano', v_ano::text, v_ano::text,
        make_date(v_ano, 1, 1), make_date(v_ano, 12, 31));
    END LOOP;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.fechar_destaques_do_periodo() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('destaques') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'destaques');
-- 12h05 UTC = 9h05 em Brasília
SELECT cron.schedule('destaques', '5 12 * * *', 'SELECT public.fechar_destaques_do_periodo();');

-- ===================================================================== histórico

-- outubro de 2026 de cada turma que jogou nele (pra já ter story, sem aviso); novembro sai em 1º/12
DO $$
DECLARE c uuid;
BEGIN
  FOR c IN
    SELECT DISTINCT m.crew_id FROM public.matches m
    WHERE m.crew_id IS NOT NULL AND m.placar_finalizado_em IS NOT NULL
      AND m.data BETWEEN '2026-10-01' AND '2026-10-31'
  LOOP
    PERFORM public.gerar_destaques_do_periodo(c, 'mes', '2026-10', 'outubro de 2026',
      '2026-10-01', '2026-10-31', false);
  END LOOP;
END $$;

-- ligas que já tinham acabado (sem aviso)
SELECT public.gerar_destaques_da_liga(l.id, false) FROM public.ligas l WHERE l.encerrada_em IS NOT NULL;
