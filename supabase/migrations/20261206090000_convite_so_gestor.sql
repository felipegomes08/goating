-- O código do convite (o link que entra direto na turma) passa a ser só de quem gere a turma:
-- dono e administradores. Membro comum que quiser chamar alguém pede pra um deles; quem tiver o
-- link sem código ainda pode pedir pra entrar (se a turma aceita pedidos).
DROP POLICY IF EXISTS "crew_invites_select_da_turma" ON public.crew_invites;
CREATE POLICY "crew_invites_select_da_turma" ON public.crew_invites FOR SELECT TO authenticated
  USING (public.gere_turma(crew_id));
