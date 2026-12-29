import { useState } from "react";
import { createPortal } from "react-dom";
import { Clock, Globe, Loader2, Send, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { usePublicar } from "@/hooks/use-publicacoes";
import { cn } from "@/lib/utils";
import type { FormatoDePublicacao, PublicacaoNova, Visibilidade } from "@/lib/feed/publicacao";
import { tr } from "@/lib/idioma";

/** Uma escolha grande (ícone, título e explicação), no jeito de botão de rádio. */
function Opcao({
  ativa,
  onClick,
  icone,
  titulo,
  texto,
}: {
  ativa: boolean;
  onClick: () => void;
  icone: React.ReactNode;
  titulo: string;
  texto: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={ativa}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left active:scale-[0.98]",
        ativa ? "border-primary bg-primary/10" : "border-border bg-background",
      )}
    >
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-full",
          ativa ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
        )}
      >
        {icone}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-extrabold text-foreground">{titulo}</span>
        <span className="block text-xs text-muted-foreground">{texto}</span>
      </span>
    </button>
  );
}

/**
 * Botão "Postar no Goating" das folhas de compartilhar: escolhe post (30 dias no feed) ou story
 * (24h) e quem vê. Vai só o resumo em números; a arte é desenhada no celular de quem abrir.
 */
export function PublicarNoGoating({
  publicacao,
  escuro = false,
  className,
}: {
  publicacao: PublicacaoNova;
  /** em cima de fundo escuro (visor dos stories) */
  escuro?: boolean;
  className?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [formato, setFormato] = useState<FormatoDePublicacao>("post");
  const [visibilidade, setVisibilidade] = useState<Visibilidade>("seguidores");
  const publicar = usePublicar();

  async function enviar() {
    try {
      await publicar.mutateAsync({ formato, visibilidade, publicacao });
      toast.success(
        formato === "story" ? tr("Story no ar por 24h!") : tr("Publicado no feed da Galera!"),
      );
      setAberto(false);
    } catch (e) {
      toast.error(tr((e as { message?: string } | null)?.message ?? "Não deu pra publicar agora."));
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        className={cn(
          "flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-extrabold active:scale-[0.98]",
          escuro ? "bg-white/15 text-white" : "border-2 border-primary text-primary",
          className,
        )}
      >
        <Send className="size-4" /> {tr("Postar no Goating")}
      </button>
      {aberto &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-end justify-center bg-black/55"
            onClick={(e) => {
              if (e.target === e.currentTarget) setAberto(false);
            }}
          >
            <div
              role="dialog"
              aria-label={tr("Postar no Goating")}
              className="w-full max-w-[480px] space-y-3 rounded-t-3xl bg-card p-4 pb-[max(var(--sa-bottom),1.5rem)]"
            >
              <h2 className="text-lg font-extrabold text-foreground">{tr("Postar no Goating")}</h2>
              <p className="text-xs font-bold text-muted-foreground uppercase">{tr("Onde")}</p>
              <div className="space-y-2">
                <Opcao
                  ativa={formato === "post"}
                  onClick={() => setFormato("post")}
                  icone={<Send className="size-4" />}
                  titulo={tr("Post na aba Galera")}
                  texto={tr("Fica 30 dias no feed, com reações.")}
                />
                <Opcao
                  ativa={formato === "story"}
                  onClick={() => setFormato("story")}
                  icone={<Clock className="size-4" />}
                  titulo={tr("Story")}
                  texto={tr("Aparece na bolinha do topo e some em 24h.")}
                />
              </div>
              <p className="text-xs font-bold text-muted-foreground uppercase">{tr("Quem vê")}</p>
              <div className="space-y-2">
                <Opcao
                  ativa={visibilidade === "seguidores"}
                  onClick={() => setVisibilidade("seguidores")}
                  icone={<Users className="size-4" />}
                  titulo={tr("Só quem me segue")}
                  texto={tr("Seus seguidores veem.")}
                />
                <Opcao
                  ativa={visibilidade === "todos"}
                  onClick={() => setVisibilidade("todos")}
                  icone={<Globe className="size-4" />}
                  titulo={tr("Todo mundo")}
                  texto={
                    formato === "story"
                      ? tr("Quem te segue vê no topo; qualquer um pode abrir.")
                      : tr("Aparece também pra galera da sua cidade.")
                  }
                />
              </div>
              <Button className="w-full" disabled={publicar.isPending} onClick={enviar}>
                {publicar.isPending ? (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                ) : (
                  <Send className="mr-2 size-4" />
                )}
                {tr("Publicar")}
              </Button>
              <Button variant="ghost" className="w-full" onClick={() => setAberto(false)}>
                {tr("Cancelar")}
              </Button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
