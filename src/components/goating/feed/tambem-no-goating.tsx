import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { EscolhaNoGoating } from "@/hooks/use-tambem-no-goating";
import { tr } from "@/lib/idioma";

function Caixa({
  marcada,
  onClick,
  titulo,
  texto,
}: {
  marcada: boolean;
  onClick: () => void;
  titulo: string;
  texto: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={marcada}
      onClick={onClick}
      className="flex w-full items-center gap-3 py-1.5 text-left"
    >
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-md border-2",
          marcada ? "border-primary bg-primary text-primary-foreground" : "border-border",
        )}
      >
        {marcada && <Check className="size-4" strokeWidth={3} />}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-bold text-foreground">{titulo}</span>
        <span className="block text-xs text-muted-foreground">{texto}</span>
      </span>
    </button>
  );
}

/**
 * As caixinhas das folhas de compartilhar: ao mandar a arte no WhatsApp, já posta no Goating
 * (story e/ou feed). O que a pessoa marca fica guardado pra próxima vez.
 */
export function CaixasNoGoating({
  escolha,
  onMudar,
}: {
  escolha: EscolhaNoGoating;
  onMudar: (e: EscolhaNoGoating) => void;
}) {
  const algum = escolha.story || escolha.feed;
  return (
    <div className="rounded-2xl border border-border bg-background px-3 py-2">
      <p className="pt-1 text-xs font-extrabold text-muted-foreground uppercase">
        {tr("Postar também no Goating")}
      </p>
      <Caixa
        marcada={escolha.story}
        onClick={() => onMudar({ ...escolha, story: !escolha.story })}
        titulo={tr("Nos stories")}
        texto={tr("Fica 24h na bolinha do topo do feed.")}
      />
      <Caixa
        marcada={escolha.feed}
        onClick={() => onMudar({ ...escolha, feed: !escolha.feed })}
        titulo={tr("No feed da Galera")}
        texto={tr("Fica 30 dias, com reações.")}
      />
      {algum && (
        <div className="mt-1 mb-1 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
          {(
            [
              ["seguidores", tr("Só seguidores")],
              ["todos", tr("Todo mundo")],
            ] as const
          ).map(([v, rotulo]) => (
            <button
              key={v}
              type="button"
              aria-pressed={escolha.visibilidade === v}
              onClick={() => onMudar({ ...escolha, visibilidade: v })}
              className={cn(
                "rounded-lg py-1.5 text-xs font-bold",
                escolha.visibilidade === v
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground",
              )}
            >
              {rotulo}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
