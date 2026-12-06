-- Aviso pro dono do Goating (conta "Felipe") a cada cadastro novo: quando a pessoa termina o
-- cadastro (nome, cidade e posição), chega um push com quem é e o total de jogadores.

CREATE OR REPLACE FUNCTION public.avisar_novo_cadastro()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dono constant uuid := 'bfb07427-5c84-48d7-b146-a30990eada10';
  v_total bigint;
  v_antes boolean := TG_OP = 'UPDATE'
    AND btrim(coalesce(OLD.nome_exibicao, '')) <> ''
    AND btrim(coalesce(OLD.cidade, '')) <> ''
    AND OLD.posicao_preferida IS NOT NULL;
BEGIN
  IF NEW.eh_convidado OR NEW.id = v_dono OR v_antes
     OR btrim(coalesce(NEW.nome_exibicao, '')) = ''
     OR btrim(coalesce(NEW.cidade, '')) = ''
     OR NEW.posicao_preferida IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT count(*) INTO v_total FROM public.profiles p
  WHERE NOT p.eh_convidado AND btrim(coalesce(p.cidade, '')) <> '' AND p.posicao_preferida IS NOT NULL;

  PERFORM public.notificar(v_dono, 'novo_cadastro',
    '🎉 Novo jogador: ' || NEW.nome_exibicao,
    NEW.cidade || ' · ' || NEW.posicao_preferida || ' · agora são ' || v_total || ' jogadores',
    '/jogador/' || NEW.id,
    'novo_cadastro:' || NEW.id, true);
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.avisar_novo_cadastro() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS profiles_novo_cadastro ON public.profiles;
CREATE TRIGGER profiles_novo_cadastro
  AFTER INSERT OR UPDATE OF nome_exibicao, cidade, posicao_preferida ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.avisar_novo_cadastro();
