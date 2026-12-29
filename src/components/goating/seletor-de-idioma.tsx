import { Languages } from "lucide-react";
import { toast } from "sonner";
import { IDIOMAS, escolherIdioma, idiomaAtual, tr, type Idioma } from "@/lib/idioma";

/** Idioma do app, no perfil. Começa no do aparelho; a escolha daqui fica guardada. */
export function SeletorDeIdioma() {
  return (
    <label className="flex h-11 items-center gap-2 rounded-xl border border-input bg-card px-3 text-sm font-semibold text-foreground">
      <Languages className="size-4 text-primary" />
      <span className="flex-1">{tr("Idioma")}</span>
      <select
        value={idiomaAtual()}
        onChange={(e) => {
          escolherIdioma(e.target.value as Idioma).catch(() =>
            toast.error(tr("Não deu pra trocar o idioma. Confere a internet.")),
          );
        }}
        className="bg-transparent text-right text-sm text-muted-foreground outline-none"
      >
        {IDIOMAS.map((i) => (
          <option key={i.codigo} value={i.codigo}>
            {i.nome}
          </option>
        ))}
      </select>
    </label>
  );
}
