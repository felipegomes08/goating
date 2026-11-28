import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Share2, X } from "lucide-react";
import { toast } from "sonner";
import type { GrupoDeDestaques } from "@/hooks/use-destaques";
import {
  categoriaDeDestaque,
  gerarCapaDosDestaques,
  gerarDestaque,
} from "@/lib/placar/cartao-destaque";
import { compartilharImagem } from "@/lib/placar/poster";
import { cn } from "@/lib/utils";

/** Quanto tempo cada arte fica na tela antes de passar sozinha. */
const DURACAO_MS = 6000;

type Arte = { nome: string; arquivo: string; blob: Blob; url: string };

/**
 * As artes de um grupo de destaques em tela cheia, no jeito dos stories: barrinhas em cima,
 * passa sozinho, toque na direita avança e na esquerda volta, segurar pausa. Embaixo, o botão de
 * mandar a arte que está na tela (no celular abre a folha de compartilhar, com o WhatsApp).
 */
export function VisorDeStories({
  grupo,
  turma,
  onFechar,
  onViuTudo,
}: {
  grupo: GrupoDeDestaques;
  turma: string;
  onFechar: () => void;
  /** chegou na última arte: o grupo conta como visto */
  onViuTudo: () => void;
}) {
  const [artes, setArtes] = useState<Arte[] | null>(null);
  const [atual, setAtual] = useState(0);
  const [progresso, setProgresso] = useState(0);
  const [pausado, setPausado] = useState(false);
  const [compartilhando, setCompartilhando] = useState(false);
  const avisouVisto = useRef(false);
  // segurar (mais que um toque) só pausa: ao soltar, não passa de arte
  const apertouEm = useRef(0);

  // gera as artes uma vez (capa + uma por categoria)
  useEffect(() => {
    let cancelado = false;
    const urls: string[] = [];
    void (async () => {
      try {
        const base = { tipo: grupo.tipo, titulo: grupo.titulo, turma };
        const capa = await gerarCapaDosDestaques({
          ...base,
          linhas: grupo.itens.map((i) => ({
            categoria: i.categoria,
            nomes: i.vencedores.map((v) => v.nome),
            detalhe: i.detalhe,
          })),
        });
        const lista: Arte[] = [
          { nome: "Destaques", arquivo: "goating-destaques.png", blob: capa, url: "" },
        ];
        for (const item of grupo.itens) {
          const blob = await gerarDestaque({
            ...base,
            categoria: item.categoria,
            vencedores: item.vencedores.map((v) => ({ nome: v.nome, fotoUrl: v.fotoUrl })),
            detalhe: item.detalhe,
          });
          lista.push({
            nome: categoriaDeDestaque(item.categoria).nome,
            arquivo: `goating-${item.categoria}.png`,
            blob,
            url: "",
          });
        }
        for (const a of lista) {
          a.url = URL.createObjectURL(a.blob);
          urls.push(a.url);
        }
        if (!cancelado) setArtes(lista);
      } catch {
        if (!cancelado) {
          toast.error("Não deu pra montar as artes.");
          onFechar();
        }
      }
    })();
    return () => {
      cancelado = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grupo.grupo]);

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

  // chegou na última: conta como visto
  useEffect(() => {
    if (artes && atual === total - 1 && !avisouVisto.current) {
      avisouVisto.current = true;
      onViuTudo();
    }
  }, [artes, atual, total, onViuTudo]);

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
      if (resultado === "baixado") toast.success("Arte baixada. Manda no grupo!");
    } catch {
      toast.error("Não deu pra compartilhar agora.");
    } finally {
      setCompartilhando(false);
    }
  }

  const arte = artes?.[atual];

  return createPortal(
    <div
      role="dialog"
      aria-label={`Destaques: ${grupo.titulo}`}
      className="fixed inset-0 z-[100] flex flex-col bg-black pt-[var(--sa-top)] pb-[max(var(--sa-bottom),0.75rem)]"
    >
      {/* barrinhas */}
      <div className="flex gap-1 px-3 pt-2">
        {Array.from({ length: Math.max(total, 1) }, (_, i) => (
          <span key={i} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
            <span
              className="block h-full bg-white"
              style={{ width: `${i < atual ? 100 : i === atual ? progresso * 100 : 0}%` }}
            />
          </span>
        ))}
      </div>
      <div className="flex items-center justify-between px-3 py-2 text-white">
        <span className="min-w-0 truncate text-sm font-bold">
          {turma} · <span className="font-medium text-white/70">{arte?.nome ?? grupo.titulo}</span>
        </span>
        <button type="button" aria-label="Fechar" onClick={onFechar} className="p-1">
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
            className="absolute inset-0 m-auto max-h-full max-w-full rounded-2xl object-contain select-none"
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
              aria-label={passo === 1 ? "Próxima" : "Anterior"}
              className={cn("h-full", passo === 1 ? "flex-[2]" : "flex-1")}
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

      <div className="px-4 pt-3">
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
          Compartilhar essa arte
        </button>
      </div>
    </div>,
    document.body,
  );
}
