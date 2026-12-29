-- Goating fora do Brasil: fuso da pelada, celular de outros países e moeda da cobrança.

-- ===================================================================== 1. fuso da pelada
--
-- Data e horário da pelada eram sempre lidos como horário de Brasília. Agora cada pelada tem o
-- fuso da cidade dela. As que já existem, e as criadas por versões antigas do app, ficam em
-- Brasília. Toda cidade do Brasil ("Nome - UF") também continua em Brasília.
ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS fuso TEXT NOT NULL DEFAULT 'America/Sao_Paulo';

-- matches libera o acesso coluna por coluna: sem isso o select * daria erro em todas as versões
GRANT SELECT (fuso), INSERT (fuso), UPDATE (fuso) ON public.matches TO authenticated;

CREATE OR REPLACE FUNCTION public.matches_fuso()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.cidade ~ ' - [A-Z]{2}$' OR NEW.fuso IS NULL THEN
    NEW.fuso := 'America/Sao_Paulo';
  ELSIF NEW.fuso <> 'America/Sao_Paulo'
    AND NOT EXISTS (SELECT 1 FROM pg_timezone_names z WHERE z.name = NEW.fuso) THEN
    RAISE EXCEPTION 'Fuso desconhecido.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.matches_fuso() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS matches_fuso ON public.matches;
CREATE TRIGGER matches_fuso BEFORE INSERT OR UPDATE OF fuso, cidade ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.matches_fuso();

-- As funções que comparam a hora do jogo passam a usar o fuso da pelada. A troca é feita em cima
-- da definição que está no banco, e para tudo se algum trecho não for achado exatamente como
-- esperado. Ligas, ranking semanal, XP e contagens do mês continuam em Brasília.
DO $$
DECLARE
  r RECORD;
  v_def TEXT;
  v_vezes INT;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('matches_regras', '(NEW.data + NEW.horario) AT TIME ZONE ''America/Sao_Paulo''',
                         '(NEW.data + NEW.horario) AT TIME ZONE NEW.fuso'),
      ('fim_da_pelada', 'AT TIME ZONE ''America/Sao_Paulo''', 'AT TIME ZONE m.fuso'),
      ('finalizar_peladas_vencidas', '(data + horario) AT TIME ZONE ''America/Sao_Paulo''',
                                     '(data + horario) AT TIME ZONE fuso'),
      ('finalizar_peladas_vencidas', 'prazo_da_pendente(m) AT TIME ZONE ''America/Sao_Paulo''',
                                     'prazo_da_pendente(m) AT TIME ZONE m.fuso'),
      ('enviar_lista', '(m.data + m.horario) AT TIME ZONE ''America/Sao_Paulo''',
                       '(m.data + m.horario) AT TIME ZONE m.fuso'),
      ('responder_lista', '(m.data + m.horario) AT TIME ZONE ''America/Sao_Paulo''',
                          '(m.data + m.horario) AT TIME ZONE m.fuso'),
      ('lista_da_pelada', '(m.data + m.horario) AT TIME ZONE ''America/Sao_Paulo''',
                          '(m.data + m.horario) AT TIME ZONE m.fuso'),
      ('lista_ativa', '(m.data + m.horario) AT TIME ZONE ''America/Sao_Paulo''',
                      '(m.data + m.horario) AT TIME ZONE m.fuso'),
      ('rodar_notificacoes', '(data + horario) AT TIME ZONE ''America/Sao_Paulo''',
                             '(data + horario) AT TIME ZONE fuso'),
      ('notif_peladas', 'v_fim AT TIME ZONE ''America/Sao_Paulo''', 'v_fim AT TIME ZONE NEW.fuso')
    ) AS t(funcao, de, para)
  LOOP
    SELECT pg_get_functiondef(p.oid) INTO STRICT v_def
    FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.proname = r.funcao;
    v_vezes := (length(v_def) - length(replace(v_def, r.de, ''))) / length(r.de);
    IF v_vezes <> 1 THEN
      RAISE EXCEPTION 'Função %: esperava 1 trecho "%", achei %.', r.funcao, r.de, v_vezes;
    END IF;
    EXECUTE replace(v_def, r.de, r.para);
  END LOOP;
END;
$$;

-- ===================================================================== 2. celular
--
-- Brasil continua só com os dígitos (11987654321). Fora: "+", código do país e número.
ALTER TABLE public.contatos DROP CONSTRAINT IF EXISTS contatos_celular_check;
ALTER TABLE public.contatos ADD CONSTRAINT contatos_celular_check
  CHECK (celular ~ '^[1-9][1-9]9[0-9]{8}$' OR celular ~ '^\+[1-9][0-9]{6,14}$');

-- ===================================================================== 3. moeda da cobrança
--
-- Nula = a do país da cidade da turma (o app resolve); preenchida = escolhida nas configurações.
ALTER TABLE public.crews
  ADD COLUMN IF NOT EXISTS moeda TEXT CHECK (moeda IS NULL OR moeda ~ '^[A-Z]{3}$');
GRANT UPDATE (moeda) ON public.crews TO authenticated;

-- p_moeda é opcional: as versões antigas do app chamam com três argumentos e seguem em reais.
-- A função antiga sai porque duas com o mesmo nome deixariam essa chamada ambígua.
DROP FUNCTION IF EXISTS public.enviar_cobranca(uuid, integer, text);
CREATE OR REPLACE FUNCTION public.enviar_cobranca(
  p_match_id uuid, p_valor integer, p_pix text DEFAULT NULL, p_moeda text DEFAULT 'BRL'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  m public.matches%ROWTYPE;
  v_pix text := NULLIF(btrim(COALESCE(p_pix, '')), '');
  v_moeda text := COALESCE(p_moeda, 'BRL');
  v_id uuid;
BEGIN
  SELECT * INTO m FROM public.matches WHERE id = p_match_id;
  IF m.id IS NULL OR m.crew_id IS NULL THEN
    RAISE EXCEPTION 'Essa pelada não é de uma turma.';
  END IF;
  IF NOT public.gere_pelada(p_match_id) THEN
    RAISE EXCEPTION 'Só o organizador ou um administrador da turma cobra a pelada.';
  END IF;
  IF m.status <> 'finalizada' THEN
    RAISE EXCEPTION 'A cobrança vai depois que a pelada termina.';
  END IF;
  IF v_moeda !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'Moeda desconhecida.';
  END IF;
  -- valor sempre em centésimos, em qualquer moeda
  IF v_moeda = 'BRL' AND (p_valor IS NULL OR p_valor < 100 OR p_valor > 100000) THEN
    RAISE EXCEPTION 'Valor por pessoa entre R$ 1,00 e R$ 1.000,00.';
  END IF;
  IF p_valor IS NULL OR p_valor < 100 OR p_valor > 1000000000 THEN
    RAISE EXCEPTION 'Valor por pessoa fora do limite.';
  END IF;
  IF v_pix IS NOT NULL AND char_length(v_pix) > 140 THEN
    RAISE EXCEPTION 'Chave Pix grande demais.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.quem_paga(p_match_id)) THEN
    RAISE EXCEPTION 'Ninguém jogou essa pelada pra cobrar.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.mensagens_da_turma msg
    WHERE msg.match_id = p_match_id AND msg.tipo = 'pagamento' AND msg.apagada_em IS NULL
      AND msg.dados->>'encerrada_em' IS NULL
  ) THEN
    RAISE EXCEPTION 'Essa pelada já tem uma cobrança rolando no chat. Encerre ela antes de mandar outra.';
  END IF;
  INSERT INTO public.mensagens_da_turma (crew_id, autor_id, tipo, match_id, dados)
  VALUES (m.crew_id, auth.uid(), 'pagamento', p_match_id,
          jsonb_build_object('valor', p_valor, 'pix', v_pix, 'moeda', v_moeda))
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.enviar_cobranca(uuid, integer, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enviar_cobranca(uuid, integer, text, text) TO authenticated;
