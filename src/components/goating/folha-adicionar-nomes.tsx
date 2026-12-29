import { useEffect, useRef, useState } from "react";
import { ClipboardPaste, Loader2, Mic, Square } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { comecarDitado, nomesDoDitado, type Ditado } from "@/lib/ditado";
import { lerLista } from "@/lib/placar/lista";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/idioma";

export type ModoDeAdicionar = "colar" | "falar";

/**
 * Folha pra pôr vários jogadores de uma vez: colando a lista do WhatsApp ou falando os nomes
 * (o ditado vira texto que a pessoa confere antes de adicionar).
 */
export function FolhaAdicionarNomes({
  modo,
  onAdicionar,
  onFechar,
}: {
  modo: ModoDeAdicionar;
  /** recebe o texto (um nome por linha ou a lista colada); devolve true quando adicionou */
  onAdicionar: (texto: string) => Promise<boolean>;
  onFechar: () => void;
}) {
  const [texto, setTexto] = useState("");
  const [ouvindo, setOuvindo] = useState(false);
  const [parcial, setParcial] = useState("");
  const [enviando, setEnviando] = useState(false);
  const ditado = useRef<Ditado | null>(null);
  // o que já estava escrito antes de começar a falar (falar de novo continua a lista)
  const antes = useRef("");
  const desistiu = useRef(false);

  useEffect(() => () => ditado.current?.parar(), []);

  const lidos = lerLista(texto).nomes.length;

  async function gravar() {
    if (ouvindo) {
      // ainda ligando (sem o ditado em mãos): parar tem que funcionar do mesmo jeito
      if (ditado.current) ditado.current.parar();
      else {
        desistiu.current = true;
        setOuvindo(false);
        setParcial("");
      }
      return;
    }
    antes.current = texto.trim();
    desistiu.current = false;
    setOuvindo(true);
    try {
      ditado.current = await comecarDitado({
        onTexto: (falas, p) => {
          const nomes = nomesDoDitado(falas);
          setTexto([antes.current, ...nomes].filter(Boolean).join("\n"));
          setParcial(p);
        },
        onFim: () => {
          setOuvindo(false);
          setParcial("");
          ditado.current = null;
        },
        onErro: (msg) => {
          toast.error(msg);
          setOuvindo(false);
          setParcial("");
        },
      });
    } catch {
      toast.error(tr("Não deu pra usar o microfone agora."));
      ditado.current = null;
    }
    // tocou em parar enquanto o microfone ainda ligava: desliga o que acabou de ligar
    if (desistiu.current && ditado.current) ditado.current.parar();
    if (!ditado.current) setOuvindo(false);
  }

  async function adicionar() {
    ditado.current?.parar();
    setEnviando(true);
    const ok = await onAdicionar(texto);
    setEnviando(false);
    if (ok) onFechar();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55"
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div
        role="dialog"
        aria-label={modo === "falar" ? tr("Falar os nomes") : tr("Colar lista do WhatsApp")}
        className="w-full max-w-[480px] space-y-3 rounded-t-3xl bg-card p-4 pb-[max(var(--sa-bottom),1.5rem)]"
      >
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-foreground">
          {modo === "falar" ? (
            <>
              <Mic className="size-5 text-primary" /> {tr("Falar os nomes")}
            </>
          ) : (
            <>
              <ClipboardPaste className="size-5 text-primary" /> {tr("Colar lista do WhatsApp")}
            </>
          )}
        </h2>

        {modo === "falar" && (
          <div className="flex flex-col items-center gap-2 py-1">
            <button
              type="button"
              aria-pressed={ouvindo}
              aria-label={ouvindo ? tr("Parar de ouvir") : tr("Começar a falar")}
              onClick={() => void gravar()}
              className={cn(
                "flex size-20 items-center justify-center rounded-full text-primary-foreground shadow-[var(--shadow-float)] active:scale-95",
                ouvindo ? "animate-pulse bg-destructive" : "bg-primary",
              )}
            >
              {ouvindo ? <Square className="size-8 fill-current" /> : <Mic className="size-9" />}
            </button>
            <p className="text-center text-sm text-muted-foreground">
              {ouvindo
                ? parcial || tr("Pode falar…")
                : tr(
                    'Toque e fale os nomes com uma pausa entre eles, ou "João, Pedrinho e Carlão".',
                  )}
            </p>
          </div>
        )}

        <Textarea
          autoFocus={modo === "colar"}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={modo === "falar" ? 5 : 8}
          readOnly={ouvindo}
          placeholder={
            modo === "falar"
              ? tr("Os nomes aparecem aqui. Dá pra corrigir antes de adicionar.")
              : tr(
                  "1- João\n2- Pedrinho\n3- Carlão\n\nPode colar a lista inteira do grupo: o Goating pega só os nomes.",
                )
          }
        />

        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onFechar}>
            {tr("Cancelar")}
          </Button>
          <Button className="flex-1" disabled={lidos === 0 || enviando} onClick={adicionar}>
            {enviando && <Loader2 className="mr-2 size-4 animate-spin" />}
            {lidos === 0
              ? tr("Adicionar")
              : tr("Adicionar {{lidos}} {{jogador}}", {
                  lidos,
                  jogador: lidos === 1 ? tr("jogador") : tr("jogadores"),
                })}
          </Button>
        </div>
      </div>
    </div>
  );
}
