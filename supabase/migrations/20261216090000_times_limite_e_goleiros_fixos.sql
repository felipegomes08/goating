-- Duas opções novas no sorteio dos times, guardadas na pelada:
--
-- jogadores_por_time: limite de jogadores em cada time. 12 pessoas pra 2 times de 5 = dois
--   times de 5 e 2 na espera. Nulo = sem limite (divide todo mundo, como sempre foi).
-- goleiros_fixos: os goleiros não entram em time e pegam pra todo mundo (ex.: 3 times com
--   2 goleiros). Nulo = automático: liga sozinho com 3 times ou mais e menos goleiros que
--   times. No placar, o goleiro fixo entra no lado em que pegou em cada jogo, então gols
--   sofridos, vitória e derrota contam jogo a jogo.
--
-- O app que já está nas lojas não lê essas colunas e continua igual.

ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS jogadores_por_time SMALLINT
    CHECK (jogadores_por_time IS NULL OR jogadores_por_time BETWEEN 1 AND 30),
  ADD COLUMN IF NOT EXISTS goleiros_fixos BOOLEAN;

-- A tabela libera coluna por coluna pro app. Sem isso o `select *` das telas (inclusive do app
-- das lojas) passaria a falhar com a coluna nova.
GRANT SELECT (jogadores_por_time, goleiros_fixos),
      INSERT (jogadores_por_time, goleiros_fixos),
      UPDATE (jogadores_por_time, goleiros_fixos)
  ON public.matches TO authenticated;
