-- O app grava no perfil só as colunas liberadas uma a uma; faltou a dos tutoriais vistos
-- (sem ela, "já vi o tutorial" não salvava e o tour voltava toda vez).
GRANT UPDATE (tutoriais_vistos) ON public.profiles TO authenticated;
