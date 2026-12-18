-- "Encerrar agora" falhava no app: as chamadas do app carregam o pg_safeupdate,
-- que barra DELETE sem WHERE. O cron não passa por isso, por isso só o botão quebrava.
-- Única mudança: DELETE FROM _tabela_liga ganha WHERE true.

-- fecha a liga: grava os prêmios, avisa a turma e manda o resultado pro chat
CREATE OR REPLACE FUNCTION public.fechar_liga(p_liga_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  l public.ligas;
  v_turma text;
  v_campeoes text;
  u uuid;
BEGIN
  SELECT * INTO l FROM public.ligas WHERE id = p_liga_id FOR UPDATE;
  IF l.id IS NULL OR l.encerrada_em IS NOT NULL THEN
    RETURN;
  END IF;

  CREATE TEMP TABLE IF NOT EXISTS _tabela_liga ON COMMIT DROP AS
    SELECT * FROM public.tabela_da_liga(p_liga_id) WITH NO DATA;
  DELETE FROM _tabela_liga WHERE true;
  INSERT INTO _tabela_liga SELECT * FROM public.tabela_da_liga(p_liga_id);

  -- campeão: todo mundo empatado em 1º (mesmos pontos e desempates)
  INSERT INTO public.premios_de_liga (liga_id, categoria, member_id, user_id, nome, valor)
  SELECT p_liga_id, 'campeao', t.member_id, t.user_id, t.nome, t.pontos
  FROM _tabela_liga t WHERE t.posicao = 1 AND t.pontos > 0;

  -- as categorias: quem tem o maior número (empate = todos), só se for maior que zero
  INSERT INTO public.premios_de_liga (liga_id, categoria, member_id, user_id, nome, valor)
  SELECT p_liga_id, c.categoria, t.member_id, t.user_id, t.nome, c.valor
  FROM _tabela_liga t
  CROSS JOIN LATERAL (VALUES
    ('artilheiro', t.gols), ('garcom', t.assistencias), ('paredao', t.defesas),
    ('rei_mvp', t.mvps), ('mais_presente', t.peladas)
  ) AS c(categoria, valor)
  WHERE c.valor > 0
    AND c.valor = (SELECT max(CASE c.categoria
                     WHEN 'artilheiro' THEN x.gols WHEN 'garcom' THEN x.assistencias
                     WHEN 'paredao' THEN x.defesas WHEN 'rei_mvp' THEN x.mvps
                     ELSE x.peladas END) FROM _tabela_liga x)
  ON CONFLICT DO NOTHING;

  UPDATE public.ligas SET encerrada_em = now() WHERE id = p_liga_id;

  SELECT nome INTO v_turma FROM public.crews WHERE id = l.crew_id;
  SELECT string_agg(split_part(nome, ' ', 1), ' e ' ORDER BY nome) INTO v_campeoes
  FROM public.premios_de_liga WHERE liga_id = p_liga_id AND categoria = 'campeao';

  FOR u IN
    SELECT cm.user_id FROM public.crew_members cm
    WHERE cm.crew_id = l.crew_id AND cm.user_id IS NOT NULL AND cm.removido_em IS NULL
  LOOP
    PERFORM public.notificar(u, 'liga',
      '🏆 ' || l.nome || ' acabou',
      CASE WHEN v_campeoes IS NULL THEN 'Veja a tabela final e os premiados.'
           ELSE v_campeoes || ' é o campeão. Veja a tabela final e os premiados.' END,
      '/liga/' || l.id, 'liga-fim:' || l.id, true);
  END LOOP;

  INSERT INTO public.mensagens_da_turma (crew_id, autor_id, tipo, match_id, dados)
  VALUES (l.crew_id, NULL, 'liga', NULL,
          jsonb_build_object('evento', 'fim', 'liga_id', l.id, 'liga', l.nome,
                             'lider', v_campeoes));

  -- o aviso no celular vai pelo chat: o do sino fica sem push pra quem recebe o do chat
  UPDATE public.notificacoes n SET push_enviado_em = now()
  WHERE n.chave = 'liga-fim:' || l.id AND n.push_enviado_em IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.chat_da_turma_leitura cl
      WHERE cl.crew_id = l.crew_id AND cl.user_id = n.user_id AND cl.silenciado
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = n.user_id AND 'chat' = ANY (COALESCE(p.push_desligados, '{}'))
    );
END;
$$;
REVOKE ALL ON FUNCTION public.fechar_liga(uuid) FROM PUBLIC, anon, authenticated;
