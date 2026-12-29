import { useId, useState } from "react";
import { Label } from "@/components/ui/label";
import { CidadeCombobox } from "@/components/goating/cidade-combobox";
import { SeletorDePais } from "@/components/goating/seletor-de-pais";
import { paisDaCidade } from "@/lib/cidades";
import { tr } from "@/lib/idioma";

/**
 * País e cidade. O país já vem do que está gravado (vazio = Brasil), então quem está no Brasil
 * só mexe na cidade. Trocar o país limpa a cidade: `onMudar("")`.
 */
export function CampoCidade({
  value,
  onMudar,
  salvaNaHora = false,
}: {
  value: string | null;
  onMudar: (cidade: string) => void;
  /** a tela grava a cada mudança: trocar só o país não avisa ninguém, espera a cidade */
  salvaNaHora?: boolean;
}) {
  const id = useId();
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const codigo = escolhido ?? paisDaCidade(value).codigo;
  const cidade = value && paisDaCidade(value).codigo === codigo ? value : null;

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor={id}>{tr("País")}</Label>
        <SeletorDePais
          id={id}
          codigo={codigo}
          onMudar={(novo) => {
            setEscolhido(novo);
            if (!salvaNaHora) onMudar("");
          }}
        />
      </div>
      <div className="space-y-1.5">
        <Label>{tr("Cidade")}</Label>
        <CidadeCombobox pais={codigo} value={cidade} onChange={onMudar} />
      </div>
    </div>
  );
}
