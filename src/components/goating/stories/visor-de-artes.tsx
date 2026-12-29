import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Loader2, Share2, X } from "lucide-react";
import { toast } from "sonner";
import { compartilharImagem } from "@/lib/placar/poster";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/idioma";

/** Quanto tempo cada arte fica na tela antes de passar sozinha. */
const DURACAO_MS = 6000;

/** Uma tela do visor: a arte é desenhada na hora (nada vem pronto do banco). */
export type TelaDoVisor = {
  nome: string;
  arquivo: string;
  gerar: () => Promise<Blob>;
};

type Arte = { nome: string; arquivo: string; blob: Blob; url: string };

/**
 * Artes em tela cheia, no jeito dos stories: barrinhas em cima, passa sozinho, toque na direita
 * avança e na esquerda volta, segurar pausa. Embaixo, o botão de mandar a arte da tela (no
 * celular abre a folha de compartilhar) e o que mais a tela de cima quiser (`rodape`).
 */
export function VisorDeArtes({
  chave,
  titulo,
  telas,
  onFechar,
  onTela,
  onViuTudo,
  rodape,
}: {
  /** muda quando é outro conjunto de artes (gera de novo) */
  chave: string;
  titulo: ReactNode;
  telas: TelaDoVisor[];
  onFechar: () => void;
  /** a arte `i` apareceu */
  onTela?: (i: number) => void;
  /** chegou na última arte */
  onViuTudo?: () => void;
  rodape?: (i: number) => ReactNode;
}) {
  const [artes, setArtes] = useState<Arte[] | null>(null);
  const [atual, setAtual] = useState(0);
  const [progresso, setProgresso] = useState(0);
  const [pausado, setPausado] = useState(false);
  const [compartilhando, setCompartilhando] = useState(false);
  const avisouVisto = useRef(false);
  // segurar (mais que um toque) só pausa: ao soltar, não passa de arte
  const apertouEm = useRef(0);

  // gera as artes uma vez
  useEffect(() => {
    let cancelado = false;
    const urls: string[] = [];
    void (async () => {
      try {
        const lista: Arte[] = [];
        for (const tela of telas) {
          const blob = await tela.gerar();
          const url = URL.createObjectURL(blob);
          urls.push(url);
          lista.push({ nome: tela.nome, arquivo: tela.arquivo, blob, url });
        }
        if (!cancelado) setArtes(lista);
      } catch {
        if (!cancelado) {
          toast.error(tr("Não deu pra montar as artes."));
          onFechar();
        }
      }
    })();
    return () => {
      cancelado = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  const total = artes?.length ?? 0;

  // relógio da arte atual
  useEffect(() => {
    if (!artes || pausado || compartilhando) return;
    const inicio = Date.now() - progresso * DURACAO_MS;
    const tique = setInterval(() => {
      const p = Math.min(1, (Date.now() - inicio) / DURACAO_MS);
      setProgresso(p);
      if (p >= 1) {
        clearInterval(tique);
        if (atual < total - 1) {
          setAtual((a) => a + 1);
          setProgresso(0);
        }
      }
    }, 50);
    return () => clearInterval(tique);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artes, atual, pausado, compartilhando]);

  // cada arte que aparece; chegou na última: conta como visto
  useEffect(() => {
    if (!artes) return;
    onTela?.(atual);
    if (atual === total - 1 && !avisouVisto.current) {
      avisouVisto.current = true;
      onViuTudo?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artes, atual]);

  // trava a rolagem da página e fecha no "voltar" do teclado
  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFechar();
      if (e.key === "ArrowRight") ir(1);
      if (e.key === "ArrowLeft") ir(-1);
    };
    window.addEventListener("keydown", tecla);
    return () => {
      document.body.style.overflow = anterior;
      window.removeEventListener("keydown", tecla);
    };
  });

  function ir(passo: 1 | -1) {
    if (!artes) return;
    const proxima = atual + passo;
    if (proxima >= total) {
      onFechar();
      return;
    }
    setAtual(Math.max(0, proxima));
    setProgresso(0);
  }

  async function compartilharAtual() {
    const arte = artes?.[atual];
    if (!arte) return;
    setCompartilhando(true);
    try {
      const resultado = await compartilharImagem(arte.blob, arte.arquivo);
      if (resultado === "baixado") toast.success(tr("Arte baixada. Manda no grupo!"));
    } catch {
      toast.error(tr("Não deu pra compartilhar agora."));
    } finally {
      setCompartilhando(false);
    }
  }

  const arte = artes?.[atual];

  return createPortal(
    <div
      role="dialog"
      aria-label={typeof titulo === "string" ? titulo : tr("Stories")}
      // segurar pra pausar não pode selecionar texto nem abrir o menu da imagem (ficava tudo azul)
      className="fixed inset-0 z-[100] flex flex-col bg-black pt-[var(--sa-top)] pb-[max(var(--sa-bottom),0.75rem)] select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]"
    >
      {/* barrinhas */}
      <div className="flex gap-1 px-3 pt-2">
        {Array.from({ length: Math.max(total || telas.length, 1) }, (_, i) => (
          <span key={i} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
            <span
              className="block h-full bg-white"
              style={{ width: `${i < atual ? 100 : i === atual ? progresso * 100 : 0}%` }}
            />
          </span>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 px-3 py-2 text-white">
        <span className="min-w-0 truncate text-sm font-bold">
          {titulo}
          {arte && <span className="font-medium text-white/70"> · {arte.nome}</span>}
        </span>
        <button type="button" aria-label={tr("Fechar")} onClick={onFechar} className="shrink-0 p-1">
          <X className="size-6" />
        </button>
      </div>

      {/* a arte: toque na esquerda volta, na direita avança, segurar pausa */}
      <div className="relative min-h-0 flex-1">
        {arte ? (
          <img
            src={arte.url}
            alt={arte.nome}
            draggable={false}
            className="pointer-events-none absolute inset-0 m-auto max-h-full max-w-full rounded-2xl object-contain select-none"
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="size-8 animate-spin text-white/70" />
          </div>
        )}
        <div className="absolute inset-0 flex">
          {([-1, 1] as const).map((passo) => (
            <button
              key={passo}
              type="button"
              aria-label={passo === 1 ? tr("Próxima") : tr("Anterior")}
              className={cn("h-full outline-none", passo === 1 ? "flex-[2]" : "flex-1")}
              onClick={() => {
                if (Date.now() - apertouEm.current < 300) ir(passo);
              }}
              onPointerDown={() => {
                apertouEm.current = Date.now();
                setPausado(true);
              }}
              onPointerUp={() => setPausado(false)}
              onPointerLeave={() => setPausado(false)}
              onContextMenu={(e) => e.preventDefault()}
            />
          ))}
        </div>
      </div>

      <div className="space-y-2 px-4 pt-3" onPointerDown={() => setPausado(true)}>
        {artes && rodape?.(atual)}
        <button
          type="button"
          disabled={!arte || compartilhando}
          onClick={() => void compartilharAtual()}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-mint py-3 text-sm font-extrabold text-mint-foreground disabled:opacity-60"
        >
          {compartilhando ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Share2 className="size-4" />
          )}
          {tr("Compartilhar essa arte")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
