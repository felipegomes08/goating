import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { SeletorDePais } from "@/components/goating/seletor-de-pais";
import { consultaDeCidades, filtrarCidades, paisDaCidade } from "@/lib/cidades";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { tr } from "@/lib/idioma";

/**
 * Seletor de cidade com autocomplete: municípios do IBGE no Brasil, GeoNames fora (veja
 * lib/cidades). A cidade grava sempre no mesmo formato, então variação de digitação não quebra
 * o filtro do feed. Num formulário, use o CampoCidade, que traz o país junto.
 */
export function CidadeCombobox({
  value,
  onChange,
  placeholder = tr("Selecione sua cidade"),
  gatilho,
  pais,
}: {
  value: string | null;
  onChange: (cidade: string) => void;
  placeholder?: string;
  /** botão próprio que abre a lista (ex.: o chip "Trocar" do feed); sem ele, o campo largo */
  gatilho?: ReactNode;
  /** país escolhido fora daqui; sem ele, a escolha do país aparece em cima da busca */
  pais?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [termo, setTermo] = useState("");

  const [paisDaqui, setPaisDaqui] = useState<string | null>(null);
  const codigo = pais ?? paisDaqui ?? paisDaCidade(value).codigo;

  const cidades = useQuery(consultaDeCidades(codigo));

  const resultados = useMemo(
    () => filtrarCidades(cidades.data ?? [], termo),
    [cidades.data, termo],
  );

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        {gatilho ?? (
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={aberto}
            className="w-full justify-between font-normal"
          >
            <span className={cn("truncate", !value && "text-muted-foreground")}>
              {value || placeholder}
            </span>
            {cidades.isLoading ? (
              <Loader2 className="ml-2 size-4 shrink-0 animate-spin opacity-50" />
            ) : (
              <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
            )}
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        className={cn("p-0", gatilho ? "w-72" : "w-[var(--radix-popover-trigger-width)]")}
        align="start"
      >
        <Command shouldFilter={false}>
          {!pais && (
            <SeletorDePais
              codigo={codigo}
              className="m-2 mb-0"
              onMudar={(novo) => {
                setPaisDaqui(novo);
                setTermo("");
              }}
            />
          )}
          <CommandInput
            value={termo}
            onValueChange={setTermo}
            placeholder={tr("Digite o nome da cidade...")}
          />
          <CommandList>
            {cidades.isLoading ? (
              <CommandEmpty>{tr("Carregando as cidades...")}</CommandEmpty>
            ) : cidades.isError ? (
              <CommandEmpty>{tr("Não deu pra carregar as cidades. Tenta de novo.")}</CommandEmpty>
            ) : resultados.length === 0 ? (
              <CommandEmpty>{tr("Nenhuma cidade encontrada.")}</CommandEmpty>
            ) : (
              <CommandGroup>
                {resultados.map((c) => (
                  <CommandItem
                    key={c.label}
                    value={c.label}
                    onSelect={() => {
                      onChange(c.label);
                      setAberto(false);
                      setTermo("");
                    }}
                  >
                    <Check
                      className={cn("mr-2 size-4", value === c.label ? "opacity-100" : "opacity-0")}
                    />
                    {c.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
