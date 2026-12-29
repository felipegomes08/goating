import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Trophy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useDestaquesDaTurma, type GrupoDeDestaques } from "@/hooks/use-destaques";
import { VisorDeStories } from "@/components/goating/stories/visor-de-stories";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/idioma";
import { periodoDoDestaque } from "@/lib/placar/destaque-texto";

/** "Liga", "Outubro", "2026" embaixo da bolinha. */
function rotulo(g: GrupoDeDestaques) {
  if (g.tipo === "liga") return g.titulo;
  if (g.tipo === "ano") return g.titulo;
  const mes = periodoDoDestaque(g.tipo, g.titulo).split(" ")[0] ?? g.titulo;
  return mes.charAt(0).toUpperCase() + mes.slice(1);
}

/**
 * Bolinhas dos destaques da turma (fim de liga, mês e ano), no jeito dos stories: anel verde
 * enquanto eu não vi, cinza depois. Tocar abre as artes. Sem nenhum destaque, não aparece.
 * `abrir` (do link da notificação, "mes:2026-10") abre esse grupo direto.
 */
export function StoriesDaTurma({
  crewId,
  turma,
  escudo,
  userId,
  abrir,
}: {
  crewId: string;
  turma: string;
  escudo: string | null;
  userId: string | null;
  abrir?: string | undefined;
}) {
  const queryClient = useQueryClient();
  const destaques = useDestaquesDaTurma(crewId, userId);
  const [aberto, setAberto] = useState<string | null>(null);
  const grupos = destaques.data ?? [];

  useEffect(() => {
    if (abrir && grupos.some((g) => g.grupo === abrir)) setAberto(abrir);
    // só na primeira vez que os grupos chegam
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abrir, grupos.length]);

  if (grupos.length === 0) return null;
  const grupoAberto = grupos.find((g) => g.grupo === aberto);

  async function marcarVisto(grupo: string) {
    await supabase.rpc("marcar_destaque_visto", { p_crew_id: crewId, p_grupo: grupo });
    await queryClient.invalidateQueries({ queryKey: ["destaques", crewId] });
  }

  return (
    <>
      <section aria-label={tr("Destaques da turma")}>
        <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {grupos.map((g) => (
            <button
              key={g.grupo}
              type="button"
              onClick={() => setAberto(g.grupo)}
              className="flex w-[72px] shrink-0 flex-col items-center gap-1 active:scale-95"
            >
              <span
                className={cn(
                  "rounded-full p-[3px]",
                  g.visto
                    ? "bg-border"
                    : "bg-[conic-gradient(from_200deg,var(--color-mint),#2bb673,var(--color-tier-ouro),var(--color-mint))]",
                )}
              >
                <span className="flex size-[62px] items-center justify-center overflow-hidden rounded-full border-[3px] border-background bg-primary">
                  {escudo ? (
                    <img src={escudo} alt="" className="size-full object-cover" />
                  ) : (
                    <Trophy className="size-6 text-tier-ouro" />
                  )}
                </span>
              </span>
              <span
                className={cn(
                  "w-full truncate text-center text-[11px]",
                  g.visto ? "text-muted-foreground" : "font-bold text-foreground",
                )}
              >
                {rotulo(g)}
              </span>
            </button>
          ))}
        </div>
      </section>
      {grupoAberto && (
        <VisorDeStories
          grupo={grupoAberto}
          turma={turma}
          userId={userId}
          onFechar={() => setAberto(null)}
          onViuTudo={() => void marcarVisto(grupoAberto.grupo)}
        />
      )}
    </>
  );
}
