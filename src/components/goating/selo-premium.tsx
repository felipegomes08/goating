import { Crown } from "lucide-react";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/idioma";

/** Coroinha dourada ao lado do nome de quem é Premium. */
export function SeloPremium({ className }: { className?: string }) {
  return (
    <Crown
      aria-label={tr("Premium")}
      className={cn("inline size-3.5 shrink-0 fill-tier-ouro text-tier-ouro", className)}
    />
  );
}
