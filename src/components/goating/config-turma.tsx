import { useRef, useState } from "react";
import { Camera, ImagePlus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { CampoCidade } from "@/components/goating/campo-cidade";
import { SeletorDeMoeda } from "@/components/goating/seletor-de-moeda";
import { moedaDaTurma } from "@/lib/dinheiro";
import { PedidosDaTurma } from "@/components/goating/pedidos-da-turma";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  tirarFotoDaTurma,
  trocarFotoDaTurma,
  urlDaFotoDaTurma,
  type TipoDeFoto,
} from "@/lib/foto-turma";
import { tr } from "@/lib/idioma";

/** Opções de tempo pra avaliar depois da pelada (o padrão é 2h). */
const HORAS_DE_AVALIACAO = [1, 2, 3, 6, 12, 24];

/** Folha de configurações da turma: pedidos de entrada, capa, escudo, nome, cidade, convite e (só o dono) excluir. */
export function ConfigTurma({
  turma,
  souDono,
  onMudou,
  onExcluir,
  onFechar,
}: {
  turma: {
    id: string;
    nome: string;
    escudo_url: string | null;
    capa_url: string | null;
    cidade: string | null;
    /** null = a do país da cidade */
    moeda: string | null;
    aceita_pedidos: boolean;
    janela_avaliacao_horas: number;
  };
  souDono: boolean;
  /** algo foi salvo: a tela de trás recarrega a turma */
  onMudou: () => Promise<void> | void;
  onExcluir: () => void;
  onFechar: () => void;
}) {
  const [nome, setNome] = useState(turma.nome);
  const [ocupado, setOcupado] = useState<TipoDeFoto | "nome" | "ajuste" | null>(null);
  const campoEscudo = useRef<HTMLInputElement>(null);
  const campoCapa = useRef<HTMLInputElement>(null);
  const escudo = urlDaFotoDaTurma(turma.escudo_url);
  const capa = urlDaFotoDaTurma(turma.capa_url);
  const nomeLimpo = nome.replace(/\s+/g, " ").trim();

  async function enviar(tipo: TipoDeFoto, arquivo: File | undefined) {
    if (!arquivo) return;
    setOcupado(tipo);
    try {
      await trocarFotoDaTurma(
        turma.id,
        tipo,
        arquivo,
        tipo === "escudo" ? turma.escudo_url : turma.capa_url,
      );
      await onMudou();
      toast.success(tipo === "escudo" ? tr("Escudo atualizado!") : tr("Capa atualizada!"));
    } catch {
      toast.error(tr("Não deu pra enviar essa foto. Tenta outra."));
    } finally {
      setOcupado(null);
    }
  }

  async function tirar(tipo: TipoDeFoto, atual: string) {
    setOcupado(tipo);
    try {
      await tirarFotoDaTurma(turma.id, tipo, atual);
      await onMudou();
    } catch {
      toast.error(tr("Não deu pra tirar a foto."));
    } finally {
      setOcupado(null);
    }
  }

  async function salvarNome() {
    setOcupado("nome");
    const { error } = await supabase.from("crews").update({ nome: nomeLimpo }).eq("id", turma.id);
    setOcupado(null);
    if (error) {
      toast.error(tr("Não deu pra mudar o nome."));
      return;
    }
    await onMudou();
    toast.success(tr("Nome da turma atualizado."));
  }

  /** Cidade, moeda e "aceita pedidos" salvam na hora, sem botão. */
  async function ajustar(mudanca: {
    cidade?: string | null;
    moeda?: string;
    aceita_pedidos?: boolean;
    janela_avaliacao_horas?: number;
  }) {
    setOcupado("ajuste");
    const { error } = await supabase.from("crews").update(mudanca).eq("id", turma.id);
    setOcupado(null);
    if (error) {
      toast.error(tr("Não deu pra salvar."));
      return;
    }
    await onMudou();
  }

  async function trocarLink() {
    setOcupado("ajuste");
    const { error } = await supabase.rpc("renovar_convite_da_turma", { p_crew_id: turma.id });
    setOcupado(null);
    if (error) {
      toast.error(tr("Não deu pra gerar um link novo."));
      return;
    }
    await onMudou();
    toast.success(tr("Link novo gerado. O antigo parou de valer."));
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45"
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div
        role="dialog"
        aria-label={tr("Configurações da turma")}
        className="max-h-[92dvh] w-full max-w-[480px] space-y-4 overflow-auto rounded-t-3xl bg-card p-4 pb-[max(var(--sa-bottom),1.5rem)]"
      >
        <h2 className="text-lg font-extrabold text-foreground">{tr("Configurações da turma")}</h2>

        <PedidosDaTurma crewId={turma.id} onMudou={onMudou} />

        {/* prévia: capa no fundo e escudo redondo por cima, como fica na página da turma */}
        <div>
          <div className="relative">
            <button
              type="button"
              aria-label={tr("Trocar a capa")}
              disabled={ocupado !== null}
              onClick={() => campoCapa.current?.click()}
              className="relative block h-32 w-full overflow-hidden rounded-2xl bg-primary"
            >
              {capa && <img src={capa} alt="" className="size-full object-cover" />}
              <span className="absolute right-2 bottom-2 flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-semibold text-white">
                <ImagePlus className="size-4" />
                {ocupado === "capa"
                  ? tr("Enviando...")
                  : capa
                    ? tr("Trocar capa")
                    : tr("Colocar capa")}
              </span>
            </button>
            <button
              type="button"
              aria-label={tr("Trocar o escudo")}
              disabled={ocupado !== null}
              onClick={() => campoEscudo.current?.click()}
              className="absolute -bottom-8 left-4 flex size-20 items-center justify-center overflow-hidden rounded-full border-4 border-card bg-primary"
            >
              {escudo ? (
                <img src={escudo} alt="" className="size-full object-cover" />
              ) : (
                <Users className="size-8 text-mint" />
              )}
              <span className="absolute inset-x-0 bottom-0 flex justify-center bg-black/55 py-1">
                <Camera className="size-3.5 text-white" />
              </span>
            </button>
          </div>
          <div className="mt-2 flex min-h-8 justify-end gap-3 pl-28">
            {turma.escudo_url && (
              <button
                type="button"
                disabled={ocupado !== null}
                onClick={() => tirar("escudo", turma.escudo_url!)}
                className="text-xs font-semibold text-muted-foreground underline"
              >
                {tr("Tirar escudo")}
              </button>
            )}
            {turma.capa_url && (
              <button
                type="button"
                disabled={ocupado !== null}
                onClick={() => tirar("capa", turma.capa_url!)}
                className="text-xs font-semibold text-muted-foreground underline"
              >
                {tr("Tirar capa")}
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {ocupado === "escudo"
              ? tr("Enviando o escudo...")
              : tr(
                  "Toque na capa ou no escudo pra escolher a foto. A capa fica boa com a foto da galera; o escudo aparece redondo.",
                )}
          </p>
        </div>

        <input
          ref={campoEscudo}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            void enviar("escudo", e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <input
          ref={campoCapa}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            void enviar("capa", e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        <div className="space-y-1.5">
          <Label htmlFor="nomeDaTurma">{tr("Nome da turma")}</Label>
          <div className="flex gap-2">
            <Input
              id="nomeDaTurma"
              value={nome}
              maxLength={40}
              onChange={(e) => setNome(e.target.value)}
            />
            <Button
              disabled={ocupado !== null || !nomeLimpo || nomeLimpo === turma.nome}
              onClick={salvarNome}
            >
              {ocupado === "nome" ? tr("Salvando...") : tr("Salvar")}
            </Button>
          </div>
        </div>

        <div className="space-y-1.5">
          <CampoCidade
            salvaNaHora
            value={turma.cidade}
            onMudar={(cidade) => void ajustar({ cidade: cidade || null })}
          />
          <p className="text-xs text-muted-foreground">
            {tr("É por ela que a turma aparece no ranking de turmas da cidade.")}
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="moedaDaTurma">{tr("Moeda da cobrança")}</Label>
          <SeletorDeMoeda
            id="moedaDaTurma"
            moeda={moedaDaTurma(turma)}
            onMudar={(moeda) => void ajustar({ moeda })}
          />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-border p-3">
          <div>
            <Label htmlFor="aceitaPedidos">{tr("Aceitar pedidos de entrada")}</Label>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {tr(
                "Quem achar a turma no ranking pode pedir pra entrar, e você aprova ou recusa. Desligado, só entra quem tem o seu link.",
              )}
            </p>
          </div>
          <Switch
            id="aceitaPedidos"
            checked={turma.aceita_pedidos}
            disabled={ocupado !== null}
            onCheckedChange={(ligado) => void ajustar({ aceita_pedidos: ligado })}
          />
        </div>

        <div className="rounded-2xl border border-border p-3">
          <p className="text-sm font-semibold text-foreground">{tr("Tempo pra avaliar")}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {tr(
              "Quanto tempo a galera tem pra dar as notas depois que a pelada acaba (ou depois que o placar é encerrado, o que vier por último). Quando fecha, sai o MVP.",
            )}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {HORAS_DE_AVALIACAO.map((h) => (
              <button
                key={h}
                type="button"
                disabled={ocupado !== null}
                onClick={() => void ajustar({ janela_avaliacao_horas: h })}
                className={
                  turma.janela_avaliacao_horas === h
                    ? "rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                    : "rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground"
                }
              >
                {tr("{{h}}h", { h })}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-border p-3">
          <p className="text-sm font-semibold text-foreground">{tr("Link de convite")}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {tr(
              "Quem abre o link do botão “Convidar” entra direto na turma. Se o link foi parar onde não devia, gere um novo: o antigo para de valer.",
            )}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-2"
            disabled={ocupado !== null}
            onClick={() => void trocarLink()}
          >
            {tr("Gerar link novo")}
          </Button>
        </div>

        <Button variant="outline" className="w-full" onClick={onFechar}>
          {tr("Fechar")}
        </Button>

        {souDono && (
          <button
            type="button"
            onClick={onExcluir}
            className="mx-auto flex items-center gap-1.5 py-2 text-xs font-semibold text-destructive"
          >
            <Trash2 className="size-3.5" /> {tr("Excluir turma")}
          </button>
        )}
      </div>
    </div>
  );
}
