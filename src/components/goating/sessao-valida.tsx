import { useEffect, useRef, useSyncExternalStore } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSession, usePerfil } from "@/hooks/use-session";
import { aoTrocarIdioma, idiomaAtual, idiomaPreferido, tr } from "@/lib/idioma";

/**
 * Tira do app quem está com a sessão de uma conta que não existe mais.
 *
 * O aparelho guarda o "crachá" de login por um tempo. Se a conta foi apagada
 * (pelo próprio usuário em outro aparelho, ou no banco), o crachá continua
 * abrindo o app, só que sem perfil: tela pedindo pra "completar cadastro" de
 * uma conta que nem existe. Aqui a gente confere com o servidor e, se a conta
 * sumiu mesmo, esquece a sessão e manda pra tela de entrar.
 *
 * Também conta pro banco em que idioma a pessoa usa o app: os avisos do sino e do celular são
 * escritos lá, no idioma de quem recebe.
 */
export function SessaoValida() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { userId } = useSession();
  const perfil = usePerfil(userId);
  const conferindo = useRef(false);

  const semPerfil = !!userId && perfil.isSuccess && perfil.data === null;

  useEffect(() => {
    if (!semPerfil || conferindo.current) return;
    conferindo.current = true;
    void (async () => {
      const { data, error } = await supabase.auth.getUser();
      // Só desloga com a resposta clara de que a conta não existe. Falha de rede
      // (sem status) não conta: ninguém pode ser deslogado por estar sem sinal.
      const contaSumiu = !data.user && !!error && [401, 403, 404].includes(error.status ?? 0);
      if (contaSumiu) {
        await queryClient.cancelQueries();
        queryClient.clear();
        await supabase.auth.signOut({ scope: "local" });
        toast(tr("Essa conta não existe mais. Entre ou crie uma nova."));
        await navigate({ to: "/auth", replace: true });
      }
      conferindo.current = false;
    })();
  }, [semPerfil, navigate, queryClient]);

  const idiomaDaTela = useSyncExternalStore(aoTrocarIdioma, idiomaAtual, () => "pt" as const);
  const idiomaNoBanco = perfil.data?.idioma;
  useEffect(() => {
    // a tela abre em português até as traduções baixarem: o que vale é o preferido
    const idioma = idiomaPreferido();
    if (!userId || !idiomaNoBanco || idiomaNoBanco === idioma) return;
    void (async () => {
      const { error } = await supabase.from("profiles").update({ idioma }).eq("id", userId);
      if (error) return;
      queryClient.setQueryData(["perfil", userId], (p: object | null | undefined) =>
        p ? { ...p, idioma } : p,
      );
    })();
  }, [userId, idiomaNoBanco, idiomaDaTela, queryClient]);

  return null;
}
