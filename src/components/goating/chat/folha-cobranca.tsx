import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { SeletorDeMoeda } from "@/components/goating/seletor-de-moeda";
import { formatarDinheiro, moedaDaTurma, valorAceito, valorDoTexto } from "@/lib/dinheiro";
import { cn } from "@/lib/utils";
import { localeAtual } from "@/lib/formato";
import { tr } from "@/lib/idioma";

const chavePix = (crewId: string) => `goating-pix-${crewId}`;

function lerPix(crewId: string) {
  try {
    return localStorage.getItem(chavePix(crewId)) ?? "";
  } catch {
    return "";
  }
}

/**
 * Folha do organizador ou ADM pra cobrar uma pelada no chat da turma: escolhe a pelada (se não
 * veio escolhida), digita o valor por pessoa e, se quiser, a chave Pix (lembrada pra próxima).
 */
export function FolhaCobranca({
  crewId,
  matchId,
  onFechar,
  onEnviada,
}: {
  crewId: string;
  /** pelada já escolhida (vindo da tela da pelada); sem ela, mostra as últimas finalizadas */
  matchId?: string | undefined;
  onFechar: () => void;
  onEnviada?: () => void;
}) {
  const queryClient = useQueryClient();
  const [escolhida, setEscolhida] = useState<string | null>(matchId ?? null);
  const [valor, setValor] = useState(0);
  const [pix, setPix] = useState(() => lerPix(crewId));
  const [enviando, setEnviando] = useState(false);
  const [moedaEscolhida, setMoedaEscolhida] = useState<string | null>(null);

  const turma = useQuery({
    queryKey: ["moeda-da-turma", crewId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("crews")
        .select("cidade, moeda")
        .eq("id", crewId)
        .single();
      if (error) throw error;
      return data;
    },
  });
  const moeda = moedaEscolhida ?? moedaDaTurma(turma.data ?? {});
  const emReais = moeda === "BRL";
  const valorBom = valorAceito(valor, moeda) && !turma.isLoading;

  const peladas = useQuery({
    queryKey: ["finalizadas-da-turma", crewId],
    enabled: !matchId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("matches")
        .select("id, titulo, data")
        .eq("crew_id", crewId)
        .eq("status", "finalizada")
        .order("data", { ascending: false })
        .limit(8);
      if (error) throw error;
      return data;
    },
  });

  async function enviar() {
    if (!escolhida || !valorBom) return;
    setEnviando(true);
    const { error } = await supabase.rpc("enviar_cobranca", {
      p_match_id: escolhida,
      p_valor: valor,
      p_pix: pix.trim() || null,
      p_moeda: moeda,
    });
    setEnviando(false);
    if (error) {
      toast.error(
        /Valor|termina|Ninguém|Pix|organizador|rolando/.test(error.message)
          ? tr(error.message)
          : tr("Não deu pra mandar a cobrança."),
      );
      return;
    }
    // trocou a moeda aqui: fica pra próxima cobrança (sem permissão na turma, só não guarda)
    if (moedaEscolhida) {
      await supabase.from("crews").update({ moeda }).eq("id", crewId);
      await queryClient.invalidateQueries({ queryKey: ["moeda-da-turma", crewId] });
      await queryClient.invalidateQueries({ queryKey: ["turma"] });
    }
    try {
      localStorage.setItem(chavePix(crewId), pix.trim());
    } catch {
      // sem armazenamento: a chave só não fica lembrada
    }
    toast.success(tr("Cobrança mandada no chat."));
    onEnviada?.();
    onFechar();
  }

  const dataCurta = (d: string) =>
    new Date(`${d}T12:00:00`).toLocaleDateString(localeAtual(), {
      day: "2-digit",
      month: "2-digit",
    });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55"
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div
        role="dialog"
        aria-label={tr("Cobrar a pelada")}
        className="max-h-[88dvh] w-full max-w-[480px] space-y-4 overflow-y-auto rounded-t-3xl bg-background p-4 pb-[max(var(--sa-bottom),1.5rem)]"
      >
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-foreground">
            <Wallet className="size-5 text-amber-600" /> {tr("Cobrar a pelada")}
          </h2>
          <button type="button" aria-label={tr("Fechar")} onClick={onFechar} className="p-1">
            <X className="size-5 text-muted-foreground" />
          </button>
        </div>

        {!matchId && (
          <div className="space-y-1.5">
            <Label>{tr("Qual pelada?")}</Label>
            {peladas.isLoading ? (
              <Skeleton className="h-20 w-full rounded-2xl" />
            ) : (peladas.data ?? []).length === 0 ? (
              <p className="rounded-2xl bg-card p-3 text-sm text-muted-foreground">
                {tr("Nenhuma pelada terminada nessa turma ainda.")}
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {(peladas.data ?? []).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setEscolhida(p.id)}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-xs font-bold",
                      escolhida === p.id
                        ? "bg-primary text-primary-foreground"
                        : "bg-card text-foreground shadow-sm",
                    )}
                  >
                    {p.titulo} · {dataCurta(p.data)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="valor">{tr("Valor por pessoa")}</Label>
          <div className="flex gap-2">
            <SeletorDeMoeda
              curto
              moeda={moeda}
              className="w-24 shrink-0"
              onMudar={(nova) => {
                setMoedaEscolhida(nova);
                setValor(0);
              }}
            />
            <Input
              id="valor"
              inputMode="numeric"
              value={valor ? formatarDinheiro(valor, moeda) : ""}
              placeholder={formatarDinheiro(0, moeda)}
              onChange={(e) => setValor(valorDoTexto(e.target.value, moeda))}
              className="text-lg font-bold"
            />
          </div>
          {valor > 0 && !valorBom && (
            <p className="text-xs font-medium text-destructive">
              {emReais
                ? tr("Valor entre R$ 1,00 e R$ 1.000,00.")
                : tr("Confere o valor por pessoa.")}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pix">
            {emReais ? tr("Chave Pix") : tr("Dados para pagamento")}{" "}
            <span className="font-normal text-muted-foreground">{tr("(opcional)")}</span>
          </Label>
          <Input
            id="pix"
            value={pix}
            maxLength={140}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            onChange={(e) => setPix(e.target.value)}
            placeholder={
              emReais
                ? tr("E-mail, celular, CPF ou chave aleatória")
                : tr("Conta, telefone ou link")
            }
          />
          <p className="text-xs text-muted-foreground">
            {tr("Aparece no cartão pra galera copiar. Fica salva pra próxima cobrança.")}
          </p>
        </div>

        <Button
          className="w-full"
          disabled={!escolhida || !valorBom || enviando}
          onClick={() => void enviar()}
        >
          {enviando ? tr("Mandando...") : tr("Mandar cobrança no chat")}
        </Button>
      </div>
    </div>
  );
}
