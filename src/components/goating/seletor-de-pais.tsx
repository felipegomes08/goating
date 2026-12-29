import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { bandeira } from "@/lib/cidades";
import { PAISES, QUANTOS_PRIMEIROS, type Pais } from "@/lib/paises";
import { tr } from "@/lib/idioma";

/**
 * Lista de países do próprio aparelho (abre rápido e tem rolagem boa no celular): os mais
 * usados primeiro, depois todos em ordem alfabética.
 */
export function SeletorDePais({
  id,
  codigo,
  onMudar,
  rotulo = (p) => `${bandeira(p.codigo)} ${p.nome}`,
  mostrar,
  className,
}: {
  id?: string;
  codigo: string;
  onMudar: (codigo: string) => void;
  /** texto de cada país na lista */
  rotulo?: (pais: Pais) => string;
  /** texto com a lista fechada, quando é mais curto que o da lista (ex.: "🇧🇷 +55") */
  mostrar?: string;
  className?: string;
}) {
  const opcao = (p: Pais) => (
    <option key={p.codigo} value={p.codigo}>
      {rotulo(p)}
    </option>
  );
  return (
    <div className={cn("relative", className)}>
      <select
        id={id}
        aria-label={tr("País")}
        value={codigo}
        onChange={(e) => onMudar(e.target.value)}
        className={cn(
          "h-11 w-full appearance-none rounded-xl border border-input bg-card pr-8 pl-3 text-base text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none md:text-sm",
          mostrar && "text-transparent",
        )}
      >
        <optgroup label={tr("Mais usados")} className="text-foreground">
          {PAISES.slice(0, QUANTOS_PRIMEIROS).map(opcao)}
        </optgroup>
        <optgroup label={tr("Todos os países")} className="text-foreground">
          {PAISES.slice(QUANTOS_PRIMEIROS).map(opcao)}
        </optgroup>
      </select>
      {mostrar && (
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base text-foreground md:text-sm">
          {mostrar}
        </span>
      )}
      <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 opacity-50" />
    </div>
  );
}
