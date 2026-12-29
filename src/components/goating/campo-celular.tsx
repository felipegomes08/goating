import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SeletorDePais } from "@/components/goating/seletor-de-pais";
import { formatarCelular, lerCelular, montarCelular, problemaDoCelular } from "@/lib/celular";
import { bandeira, paisPorCodigo } from "@/lib/cidades";
import { tr } from "@/lib/idioma";

/**
 * Celular com o código do país na frente. No Brasil tem máscara "(11) 98765-4321". Recebe e
 * devolve o texto que fica gravado (veja lib/celular). Opcional: vazio vale; o aviso de erro só
 * aparece depois que a pessoa sai do campo ou termina de digitar.
 */
export function CampoCelular({
  value,
  onChange,
  paisPadrao = "BR",
}: {
  value: string;
  onChange: (celular: string) => void;
  /** código do país enquanto não tem número (o da cidade da pessoa) */
  paisPadrao?: string;
}) {
  const [saiu, setSaiu] = useState(false);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const lido = lerCelular(value);
  const pais = escolhido ?? (value ? lido.pais : paisPadrao);
  const brasil = pais === "BR";
  const mostrado = brasil ? formatarCelular(lido.numero) : lido.numero;
  const problema = (brasil && value.length === 11) || saiu ? problemaDoCelular(value) : null;

  return (
    <div className="space-y-1.5">
      <Label htmlFor="celular">
        {tr("Celular")}{" "}
        <span className="font-normal text-muted-foreground">{tr("(opcional)")}</span>
      </Label>
      <div className="flex gap-2">
        <SeletorDePais
          codigo={pais}
          className="w-[6.75rem] shrink-0"
          rotulo={(p) => `${bandeira(p.codigo)} ${p.nome} +${p.ddi}`}
          mostrar={`${bandeira(pais)} +${paisPorCodigo(pais).ddi}`}
          onMudar={(novo) => {
            setEscolhido(novo);
            setSaiu(false);
            onChange(montarCelular(novo, lido.numero));
          }}
        />
        <Input
          id="celular"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder={brasil ? "(11) 98765-4321" : tr("Número do celular")}
          value={mostrado}
          onChange={(e) => {
            const novo = montarCelular(pais, e.target.value);
            // apagar o "-" ou o ")" da máscara apaga o dígito de antes, senão o campo trava
            const apagouSoMascara =
              brasil && novo === value && e.target.value.length < mostrado.length;
            onChange(apagouSoMascara ? novo.slice(0, -1) : novo);
          }}
          onBlur={() => setSaiu(true)}
          aria-invalid={!!problema}
        />
      </div>
      <p
        className={
          problema ? "text-xs font-medium text-destructive" : "text-xs text-muted-foreground"
        }
      >
        {problema ?? tr("Só o Goating vê. Não aparece no seu perfil.")}
      </p>
    </div>
  );
}
