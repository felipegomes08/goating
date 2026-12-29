import { Link } from "@tanstack/react-router";
import { ChevronRight, Sparkles } from "lucide-react";
import { temporadaAtual } from "@/lib/retrospectiva/dados";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/idioma";

/** Chamada pra retrospectiva ("Sua temporada"), no feed na época de fim de ano e no perfil. */
export function CardDaRetrospectiva({ className }: { className?: string }) {
  const ano = temporadaAtual();
  return (
    <Link
      to="/retrospectiva"
      className={cn(
        "flex items-center gap-3 rounded-3xl bg-primary p-4 text-primary-foreground shadow-[var(--shadow-card)] ring-2 ring-tier-ouro/70 active:scale-[0.99]",
        className,
      )}
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-tier-ouro text-primary">
        <Sparkles className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base leading-tight font-extrabold">
          {tr("Sua temporada {{ano}} chegou ⚽", { ano })}
        </span>
        <span className="block text-xs text-primary-foreground/80">
          {tr("Seus gols, vitórias e MVPs do ano, pra ver e compartilhar.")}
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-tier-ouro" />
    </Link>
  );
}
