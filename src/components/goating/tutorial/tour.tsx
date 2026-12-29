import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/idioma";

export type PassoDoTour = {
  /** o `data-tour` do elemento que fica aceso; sem alvo, o balão aparece no meio da tela */
  alvo?: string;
  titulo: string;
  texto: ReactNode;
  /** a pessoa toca no próprio item pra seguir (o toque passa pelo recorte) */
  tocar?: boolean;
  /** só aparece nessa tela; espera a pessoa chegar nela */
  rota?: string;
  /** abre essa tela quando o passo começa (o tour vai mostrando cada tela) */
  ir?: { to: string; search?: Record<string, string> };
  /** borda dourada pulsando, pro que é mais importante */
  destaque?: boolean;
  /** botões do balão no lugar de "Próximo" (o último passo, por exemplo) */
  acoes?: (fim: () => void) => ReactNode;
};

const FOLGA = 6;
const LARGURA = 320;
/** quanto tempo espera o alvo aparecer na tela antes de pular o passo */
const ESPERA_MS = 3000;

type Caixa = { top: number; left: number; width: number; height: number };

function acharAlvo(alvo: string) {
  const todos = document.querySelectorAll<HTMLElement>(`[data-tour="${alvo}"]`);
  return [...todos].find((el) => el.getClientRects().length > 0) ?? null;
}

/**
 * Tour de balões: escurece a tela, acende o item do passo (um recorte) e mostra o balão com a
 * explicação em cima ou embaixo dele. "Pular" encerra com `onFim(false)`; o fim, `onFim(true)`.
 */
export function Tour({
  passos,
  onFim,
}: {
  passos: PassoDoTour[];
  onFim: (concluiu: boolean) => void;
}) {
  const [indice, setIndice] = useState(0);
  const [caixa, setCaixa] = useState<Caixa | null>(null);
  const [pronto, setPronto] = useState(false);
  const elemento = useRef<HTMLElement | null>(null);
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const passo = passos[indice];
  const rota = passo?.rota ?? passo?.ir?.to;
  const naRota = !rota || pathname === rota;

  // passo que mostra outra tela: vai pra ela
  useEffect(() => {
    if (passo?.ir && pathname !== passo.ir.to) {
      void navigate({ to: passo.ir.to, search: passo.ir.search } as never);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indice]);

  function seguir() {
    if (indice >= passos.length - 1) onFim(true);
    else setIndice((i) => i + 1);
  }

  // acha o alvo do passo (espera aparecer: a tela pode estar carregando)
  useEffect(() => {
    setPronto(false);
    setCaixa(null);
    elemento.current = null;
    if (!passo || !naRota) return;
    if (!passo.alvo) {
      setPronto(true);
      return;
    }
    const inicio = Date.now();
    let quadro = 0;
    let espera: ReturnType<typeof setTimeout> | undefined;
    const procurar = () => {
      const el = acharAlvo(passo.alvo!);
      if (el) {
        elemento.current = el;
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        // espera a rolagem assentar antes de mostrar
        espera = setTimeout(() => setPronto(true), 350);
        return;
      }
      if (Date.now() - inicio > ESPERA_MS) {
        seguir();
        return;
      }
      quadro = requestAnimationFrame(procurar);
    };
    procurar();
    return () => {
      cancelAnimationFrame(quadro);
      clearTimeout(espera);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indice, naRota]);

  // mede o alvo e acompanha rolagem, giro de tela e mudanças de layout
  useLayoutEffect(() => {
    if (!pronto || !elemento.current) return;
    const medir = () => {
      const el = elemento.current;
      if (!el || !el.isConnected) return;
      const r = el.getBoundingClientRect();
      setCaixa((antes) => {
        const nova = {
          top: r.top - FOLGA,
          left: r.left - FOLGA,
          width: r.width + FOLGA * 2,
          height: r.height + FOLGA * 2,
        };
        return antes &&
          antes.top === nova.top &&
          antes.left === nova.left &&
          antes.width === nova.width &&
          antes.height === nova.height
          ? antes
          : nova;
      });
    };
    medir();
    const relogio = setInterval(medir, 250);
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    return () => {
      clearInterval(relogio);
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
    };
  }, [pronto]);

  // passo de tocar: o toque no próprio item leva pro próximo
  useEffect(() => {
    const el = elemento.current;
    if (!pronto || !passo?.tocar || !el) return;
    const tocou = () => setTimeout(seguir, 0);
    el.addEventListener("click", tocou);
    return () => el.removeEventListener("click", tocou);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto, indice]);

  if (!passo || !naRota || !pronto || (passo.alvo && !caixa)) return null;

  const alto = window.innerHeight;
  const largo = window.innerWidth;
  const largura = Math.min(LARGURA, largo - 24);
  // balão embaixo do item quando cabe (ou quando o item está lá em cima); senão, em cima
  const embaixo = caixa ? caixa.top + caixa.height + 230 < alto || caixa.top < 230 : false;
  const centroX = caixa ? caixa.left + caixa.width / 2 : largo / 2;
  const esquerda = Math.min(Math.max(12, centroX - largura / 2), largo - largura - 12);
  const bloqueio = "pointer-events-auto fixed";

  return createPortal(
    <div
      className="pointer-events-none fixed inset-0 z-[90]"
      role="dialog"
      aria-label={passo.titulo}
    >
      {caixa ? (
        <>
          {/* o recorte aceso: a sombra gigante escurece o resto da tela */}
          <div
            className={cn(
              "fixed rounded-2xl shadow-[0_0_0_9999px_rgba(5,20,15,0.72)] transition-all duration-300",
              passo.destaque && "animate-pulse ring-4 ring-tier-ouro",
            )}
            style={caixa}
          />
          {/* em volta do recorte nada responde ao toque; dentro dele, só nos passos de tocar */}
          <div
            className={bloqueio}
            style={{ top: 0, left: 0, right: 0, height: Math.max(0, caixa.top) }}
          />
          <div
            className={bloqueio}
            style={{ top: caixa.top + caixa.height, left: 0, right: 0, bottom: 0 }}
          />
          <div
            className={bloqueio}
            style={{
              top: caixa.top,
              left: 0,
              width: Math.max(0, caixa.left),
              height: caixa.height,
            }}
          />
          <div
            className={bloqueio}
            style={{
              top: caixa.top,
              left: caixa.left + caixa.width,
              right: 0,
              height: caixa.height,
            }}
          />
          {!passo.tocar && <div className={bloqueio} style={caixa} />}
        </>
      ) : (
        <div className="pointer-events-auto fixed inset-0 bg-[rgba(5,20,15,0.72)]" />
      )}

      <div
        className="pointer-events-auto fixed rounded-3xl bg-card p-4 text-left shadow-2xl"
        style={
          caixa
            ? {
                width: largura,
                left: esquerda,
                ...(embaixo
                  ? { top: caixa.top + caixa.height + 12 }
                  : { bottom: alto - caixa.top + 12 }),
              }
            : {
                width: largura,
                left: (largo - largura) / 2,
                top: alto / 2,
                transform: "translateY(-50%)",
              }
        }
      >
        {caixa && (
          <span
            className={cn(
              "absolute size-3 rotate-45 bg-card",
              embaixo ? "-top-1.5" : "-bottom-1.5",
            )}
            style={{ left: Math.min(Math.max(16, centroX - esquerda - 6), largura - 28) }}
          />
        )}
        <p className="text-base font-extrabold text-foreground">{passo.titulo}</p>
        <div className="mt-1 text-sm leading-relaxed text-muted-foreground">{passo.texto}</div>
        {passo.acoes ? (
          <div className="mt-4">{passo.acoes(() => onFim(true))}</div>
        ) : (
          <div className="mt-4 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onFim(false)}
              className="py-1 text-xs font-semibold text-muted-foreground"
            >
              {tr("Pular")}
            </button>
            <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
              {tr("{{indice}} de {{passos}}", { indice: indice + 1, passos: passos.length })}
            </span>
            <button
              type="button"
              onClick={() =>
                passo.tocar && elemento.current ? elemento.current.click() : seguir()
              }
              className="rounded-full bg-primary px-4 py-2 text-sm font-extrabold text-primary-foreground active:scale-95"
            >
              {indice === passos.length - 1 ? tr("Concluir") : tr("Próximo")}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
