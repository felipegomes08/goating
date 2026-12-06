-- Feed "Galera": publicações (30 dias) e stories (24h) do que o app gera — resumo da pelada,
-- cartão de MVP, cartinha e destaque do mês. Só dados (JSON pequeno), nada de imagem: a arte é
-- desenhada no celular de quem vê. Tudo passa por funções; as tabelas não têm acesso direto.

-- ===================================================================== tabelas

CREATE TABLE IF NOT EXISTS public.publicacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  autor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  formato text NOT NULL CHECK (formato IN ('post', 'story')),
  tipo text NOT NULL CHECK (tipo IN ('resumo_pelada', 'mvp', 'cartinha', 'destaque')),
  -- o que foi compartilhado: id da pelada, do destaque ou do próprio perfil
  ref text NOT NULL,
  dados jsonb NOT NULL CHECK (jsonb_typeof(dados) = 'object' AND pg_column_size(dados) < 8192),
  visibilidade text NOT NULL DEFAULT 'seguidores' CHECK (visibilidade IN ('seguidores', 'todos')),
  -- cidade do autor quando publicou: o feed público é por cidade
  cidade text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  expira_em timestamptz NOT NULL,
  -- compartilhar de novo a mesma coisa só sobe ela pro topo
  UNIQUE (autor_id, formato, tipo, ref)
);
CREATE INDEX IF NOT EXISTS publicacoes_expira_idx ON public.publicacoes (expira_em);
CREATE INDEX IF NOT EXISTS publicacoes_autor_idx ON public.publicacoes (autor_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS publicacoes_cidade_idx ON public.publicacoes (cidade, criado_em DESC)
  WHERE formato = 'post';
ALTER TABLE public.publicacoes ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.reacoes_publicacao (
  publicacao_id uuid NOT NULL REFERENCES public.publicacoes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('fogo', 'gelo', 'surpreso', 'like')),
  criado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (publicacao_id, user_id)
);
ALTER TABLE public.reacoes_publicacao ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.stories_vistos (
  publicacao_id uuid NOT NULL REFERENCES public.publicacoes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  visto_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (publicacao_id, user_id)
);
ALTER TABLE public.stories_vistos ENABLE ROW LEVEL SECURITY;

-- ===================================================================== quem vê o quê

-- eu vejo o que é meu; dos outros, o que é pra todos ou de quem eu sigo (e ninguém bloqueou ninguém)
CREATE OR REPLACE FUNCTION public.posso_ver_publicacao(p_autor uuid, p_visibilidade text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_autor = auth.uid() OR (
    auth.uid() IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.bloqueios b
      WHERE (b.user_id = auth.uid() AND b.bloqueado_id = p_autor)
         OR (b.user_id = p_autor AND b.bloqueado_id = auth.uid()))
    AND (p_visibilidade = 'todos' OR EXISTS (
      SELECT 1 FROM public.followers f WHERE f.seguidor_id = auth.uid() AND f.seguido_id = p_autor)));
$$;
REVOKE ALL ON FUNCTION public.posso_ver_publicacao(uuid, text) FROM PUBLIC, anon, authenticated;

-- ===================================================================== publicar

-- Os números vêm da mesma tela que gera a arte; aqui confere quem pode compartilhar cada coisa.
CREATE OR REPLACE FUNCTION public.publicar(
  p_formato text, p_tipo text, p_ref text, p_visibilidade text, p_dados jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_eu uuid := auth.uid();
  v_id uuid;
  v_hoje int;
BEGIN
  IF v_eu IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_eu AND NOT eh_convidado) THEN
    RAISE EXCEPTION 'Entre na sua conta pra publicar.';
  END IF;
  IF p_formato NOT IN ('post', 'story') OR p_visibilidade NOT IN ('seguidores', 'todos') THEN
    RAISE EXCEPTION 'Publicação inválida.';
  END IF;
  IF p_dados IS NULL OR jsonb_typeof(p_dados) <> 'object' OR pg_column_size(p_dados) >= 8192 THEN
    RAISE EXCEPTION 'Publicação grande demais.';
  END IF;

  IF p_tipo = 'resumo_pelada' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.matches m
      WHERE m.id::text = p_ref AND m.placar_finalizado_em IS NOT NULL
        AND (m.organizador_id = v_eu OR EXISTS (
          SELECT 1 FROM public.match_players mp
          JOIN public.crew_members cm ON cm.id = mp.member_id
          WHERE mp.match_id = m.id AND cm.user_id = v_eu))) THEN
      RAISE EXCEPTION 'Só quem jogou a pelada compartilha o resumo.';
    END IF;
  ELSIF p_tipo = 'mvp' THEN
    IF NOT EXISTS (SELECT 1 FROM public.matches WHERE id::text = p_ref AND mvp_id = v_eu) THEN
      RAISE EXCEPTION 'Só o MVP compartilha esse cartão.';
    END IF;
  ELSIF p_tipo = 'cartinha' THEN
    IF p_ref <> v_eu::text THEN
      RAISE EXCEPTION 'Você só compartilha a sua cartinha.';
    END IF;
  ELSIF p_tipo = 'destaque' THEN
    IF NOT EXISTS (SELECT 1 FROM public.destaques WHERE id::text = p_ref AND user_id = v_eu) THEN
      RAISE EXCEPTION 'Esse destaque não é seu.';
    END IF;
  ELSE
    RAISE EXCEPTION 'Publicação inválida.';
  END IF;

  SELECT count(*) INTO v_hoje FROM public.publicacoes
  WHERE autor_id = v_eu AND formato = p_formato AND criado_em > now() - interval '1 day';
  -- 10 posts ou 20 stories por dia
  IF (p_formato = 'post' AND v_hoje >= 10) OR (p_formato = 'story' AND v_hoje >= 20) THEN
    RAISE EXCEPTION 'Você já publicou bastante hoje. Amanhã tem mais!';
  END IF;

  INSERT INTO public.publicacoes (autor_id, formato, tipo, ref, dados, visibilidade, cidade, expira_em)
  VALUES (v_eu, p_formato, p_tipo, p_ref, p_dados, p_visibilidade,
    (SELECT cidade FROM public.profiles WHERE id = v_eu),
    now() + CASE p_formato WHEN 'post' THEN interval '30 days' ELSE interval '24 hours' END)
  ON CONFLICT (autor_id, formato, tipo, ref) DO UPDATE SET
    dados = EXCLUDED.dados, visibilidade = EXCLUDED.visibilidade, cidade = EXCLUDED.cidade,
    criado_em = now(), expira_em = EXCLUDED.expira_em
  RETURNING id INTO v_id;

  -- story publicado de novo começa sem ninguém ter visto
  IF p_formato = 'story' THEN
    DELETE FROM public.stories_vistos WHERE publicacao_id = v_id;
  END IF;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.publicar(text, text, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publicar(text, text, text, text, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.apagar_publicacao(p_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.publicacoes WHERE id = p_id AND autor_id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.apagar_publicacao(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apagar_publicacao(uuid) TO authenticated;

-- ===================================================================== reações

-- coloca, troca ou tira (mesma reação de novo, ou null, tira). Devolve a reação que ficou.
-- O dono recebe no máximo um aviso por publicação por dia.
CREATE OR REPLACE FUNCTION public.reagir(p_publicacao uuid, p_tipo text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pub record;
  v_atual text;
  v_nome text;
BEGIN
  SELECT * INTO v_pub FROM public.publicacoes WHERE id = p_publicacao AND expira_em > now();
  IF NOT FOUND OR NOT public.posso_ver_publicacao(v_pub.autor_id, v_pub.visibilidade) THEN
    RAISE EXCEPTION 'Essa publicação não está mais aqui.';
  END IF;
  IF p_tipo IS NOT NULL AND p_tipo NOT IN ('fogo', 'gelo', 'surpreso', 'like') THEN
    RAISE EXCEPTION 'Reação inválida.';
  END IF;

  SELECT tipo INTO v_atual FROM public.reacoes_publicacao
  WHERE publicacao_id = p_publicacao AND user_id = auth.uid();
  IF p_tipo IS NULL OR v_atual = p_tipo THEN
    DELETE FROM public.reacoes_publicacao WHERE publicacao_id = p_publicacao AND user_id = auth.uid();
    RETURN NULL;
  END IF;

  INSERT INTO public.reacoes_publicacao (publicacao_id, user_id, tipo)
  VALUES (p_publicacao, auth.uid(), p_tipo)
  ON CONFLICT (publicacao_id, user_id) DO UPDATE SET tipo = EXCLUDED.tipo, criado_em = now();

  IF v_pub.autor_id <> auth.uid() THEN
    SELECT nome_exibicao INTO v_nome FROM public.profiles WHERE id = auth.uid();
    PERFORM public.notificar(v_pub.autor_id, 'reacao',
      CASE p_tipo WHEN 'fogo' THEN '🔥' WHEN 'gelo' THEN '🧊' WHEN 'surpreso' THEN '😮' ELSE '👍' END
        || ' ' || coalesce(v_nome, 'Alguém') || ' reagiu ao seu '
        || CASE v_pub.formato WHEN 'story' THEN 'story' ELSE 'post' END,
      CASE v_pub.tipo
        WHEN 'resumo_pelada' THEN 'Resumo da pelada'
        WHEN 'mvp' THEN 'Cartão de MVP'
        WHEN 'cartinha' THEN 'Sua cartinha'
        ELSE 'Seu destaque' END || ' no feed do Goating',
      '/?secao=galera',
      'reacao:' || p_publicacao || ':' || to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD'),
      false);
  END IF;
  RETURN p_tipo;
END;
$$;
REVOKE ALL ON FUNCTION public.reagir(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reagir(uuid, text) TO authenticated;

-- ===================================================================== leitura

-- posts válidos: os meus, de quem eu sigo e os "pra todos" da minha cidade; mais novos primeiro
CREATE OR REPLACE FUNCTION public.feed_da_galera(p_antes timestamptz DEFAULT NULL, p_limite int DEFAULT 20)
RETURNS TABLE (
  id uuid, autor_id uuid, autor_nome text, autor_handle text, autor_foto text,
  tipo text, ref text, dados jsonb, visibilidade text, criado_em timestamptz,
  reacoes jsonb, minha_reacao text
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.autor_id, pr.nome_exibicao, pr.handle, pr.foto_url,
    p.tipo, p.ref, p.dados, p.visibilidade, p.criado_em,
    COALESCE((SELECT jsonb_object_agg(x.tipo, x.n) FROM (
      SELECT r.tipo, count(*) AS n FROM public.reacoes_publicacao r
      WHERE r.publicacao_id = p.id GROUP BY r.tipo) x), '{}'::jsonb),
    (SELECT r.tipo FROM public.reacoes_publicacao r
     WHERE r.publicacao_id = p.id AND r.user_id = auth.uid())
  FROM public.publicacoes p
  JOIN public.profiles pr ON pr.id = p.autor_id
  WHERE p.formato = 'post' AND p.expira_em > now()
    AND (p_antes IS NULL OR p.criado_em < p_antes)
    AND public.posso_ver_publicacao(p.autor_id, p.visibilidade)
    AND (p.autor_id = auth.uid()
      OR EXISTS (SELECT 1 FROM public.followers f
                 WHERE f.seguidor_id = auth.uid() AND f.seguido_id = p.autor_id)
      OR p.cidade = (SELECT cidade FROM public.profiles WHERE id = auth.uid()))
  ORDER BY p.criado_em DESC
  LIMIT least(greatest(coalesce(p_limite, 20), 1), 50);
$$;
REVOKE ALL ON FUNCTION public.feed_da_galera(timestamptz, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.feed_da_galera(timestamptz, int) TO authenticated;

-- stories válidos: os meus e de quem eu sigo; nos meus, quantos já viram
CREATE OR REPLACE FUNCTION public.stories_do_feed()
RETURNS TABLE (
  id uuid, autor_id uuid, autor_nome text, autor_foto text, tipo text, ref text, dados jsonb,
  criado_em timestamptz, visto boolean, vistos bigint
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.autor_id, pr.nome_exibicao, pr.foto_url, p.tipo, p.ref, p.dados, p.criado_em,
    EXISTS (SELECT 1 FROM public.stories_vistos v WHERE v.publicacao_id = p.id AND v.user_id = auth.uid()),
    CASE WHEN p.autor_id = auth.uid() THEN
      (SELECT count(*) FROM public.stories_vistos v WHERE v.publicacao_id = p.id AND v.user_id <> auth.uid())
    END
  FROM public.publicacoes p
  JOIN public.profiles pr ON pr.id = p.autor_id
  WHERE p.formato = 'story' AND p.expira_em > now()
    AND public.posso_ver_publicacao(p.autor_id, p.visibilidade)
    AND (p.autor_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.followers f WHERE f.seguidor_id = auth.uid() AND f.seguido_id = p.autor_id))
  ORDER BY p.criado_em
  LIMIT 300;
$$;
REVOKE ALL ON FUNCTION public.stories_do_feed() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stories_do_feed() TO authenticated;

CREATE OR REPLACE FUNCTION public.marcar_story_visto(p_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.stories_vistos (publicacao_id, user_id)
  SELECT p.id, auth.uid() FROM public.publicacoes p
  WHERE p.id = p_id AND p.formato = 'story' AND p.expira_em > now()
    AND public.posso_ver_publicacao(p.autor_id, p.visibilidade)
  ON CONFLICT DO NOTHING;
$$;
REVOKE ALL ON FUNCTION public.marcar_story_visto(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.marcar_story_visto(uuid) TO authenticated;

-- ===================================================================== limpeza

-- o que venceu sai do banco (reações e vistos vão junto)
CREATE OR REPLACE FUNCTION public.limpar_publicacoes()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.publicacoes WHERE expira_em < now();
$$;
REVOKE ALL ON FUNCTION public.limpar_publicacoes() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('limpar-publicacoes')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'limpar-publicacoes');
SELECT cron.schedule('limpar-publicacoes', '17 * * * *', 'SELECT public.limpar_publicacoes();');
