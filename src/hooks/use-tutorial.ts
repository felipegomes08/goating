import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePerfil, useSession, type Perfil } from "@/hooks/use-session";

/** Os tutoriais do app: o tour de início e os balões da primeira pelada e do primeiro placar. */
export type Tutorial = "inicio" | "pelada" | "placar";

/**
 * Quais tutoriais a pessoa já viu (guardado no perfil, então não repete ao trocar de celular)
 * e como marcar ou rever.
 */
export function useTutorial() {
  const queryClient = useQueryClient();
  const { userId } = useSession();
  const { data: perfil } = usePerfil(userId);
  const vistos = perfil?.tutoriais_vistos ?? [];

  async function salvar(lista: string[]) {
    if (!userId) return;
    queryClient.setQueryData<Perfil | null>(["perfil", userId], (p) =>
      p ? { ...p, tutoriais_vistos: lista } : p,
    );
    await supabase.from("profiles").update({ tutoriais_vistos: lista }).eq("id", userId);
  }

  return {
    /** perfil carregado e esse tutorial ainda não foi visto */
    falta: (t: Tutorial) => !!perfil && !vistos.includes(t),
    marcarVisto: async (t: Tutorial) => {
      if (!vistos.includes(t)) await salvar([...vistos, t]);
    },
    /** "Rever tutorial": zera tudo, o tour de início volta no feed */
    rever: () => salvar([]),
  };
}
