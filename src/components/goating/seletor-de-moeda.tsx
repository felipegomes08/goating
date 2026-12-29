import { ChevronDown } from "lucide-react";
import { MOEDAS, nomeDaMoeda } from "@/lib/dinheiro";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/idioma";

/** Lista de moedas do próprio aparelho; fechada, mostra só o código ("BRL"). */
export function SeletorDeMoeda({
  id,
  moeda,
  onMudar,
  curto = false,
  className,
}: {
  id?: string;
  moeda: string;
  onMudar: (moeda: string) => void;
  curto?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <select
        id={id}
        aria-label={tr("Moeda")}
        value={moeda}
        onChange={(e) => onMudar(e.target.value)}
        className={cn(
          "h-11 w-full appearance-none rounded-xl border border-input bg-card pr-8 pl-3 text-base text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none md:text-sm",
          curto && "text-transparent",
        )}
      >
        {MOEDAS.map((m) => (
          <option key={m} value={m} className="text-foreground">
            {nomeDaMoeda(m)}
          </option>
        ))}
      </select>
      {curto && (
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base font-semibold text-foreground md:text-sm">
          {moeda}
        </span>
      )}
      <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 opacity-50" />
    </div>
  );
}
