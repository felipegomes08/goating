import { type CSSProperties, type PointerEvent, useEffect, useRef, useState } from "react";
import { Gift, Lock, User } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useContador } from "@/hooks/use-contador";
import { cn } from "@/lib/utils";
import type { Moldura } from "@/lib/molduras";
import { EfeitosDaMoldura, MolduraDaCarta } from "@/components/goating/moldura-da-carta";
import { type CaixaCarta, type TierConfig, TIERS, avaliacoesFaltando } from "@/lib/tiers";
import { tr } from "@/lib/idioma";
import { siglaDaPosicao } from "@/lib/atributos";

/** Posiciona um elemento numa área do molde (em %), com folga opcional em cada lado. */
function caixa({ x, y, w, h }: CaixaCarta, folga = 0): CSSProperties {
  return {
    left: `${x - folga}%`,
    top: `${y - folga}%`,
    width: `${w + folga * 2}%`,
    height: `${h + folga * 2}%`,
  };
}

/** As habilidades que vão na carta: as cinco primeiras da lista (de linha ou de goleiro). */
export type AtributosCard = { sigla: string; valor: number }[];

/**
 * Renderiza a cartinha. Prioridade:
 * 1. imagem já composta e salva no Storage (users.card_gerado_url) — cache
 * 2. composição ao vivo: foto atrás + molde do tier por cima + textos nas áreas do layout
 */
export function PlayerCard({
  nome,
  posicao,
  overall,
  atributos,
  fotoUrl,
  tier,
  cardGeradoUrl,
  avaliacoesRecebidas,
  recompensaPendente = false,
  abrindo = false,
  revelando = false,
  onRevelar,
  interativa = true,
  moldura = null,
  notasOcultas = false,
}: {
  nome: string;
  posicao: string | null;
  overall: number;
  atributos: AtributosCard;
  fotoUrl: string | null;
  tier: TierConfig | null;
  cardGeradoUrl: string | null;
  avaliacoesRecebidas: number;
  /** Existe um tier novo esperando ser revelado — a carta atual (tier antigo) fica escondida atrás de um presente. */
  recompensaPendente?: boolean;
  /** true logo após o clique, durante a suspense antes da carta nova aparecer (presente "tremendo"). */
  abrindo?: boolean;
  /** true durante a animação de revelação da carta nova. */
  revelando?: boolean;
  onRevelar?: () => void;
  /** Inclina seguindo o dedo/mouse, flutua e tem brilho holográfico. */
  interativa?: boolean;
  /** Moldura Premium em volta da carta (null = sem moldura). */
  moldura?: Moldura | null;
  /** O dono não é Premium: as notas de cada habilidade aparecem como "??" borrado. */
  notasOcultas?: boolean;
}) {
  const [cacheUrl, setCacheUrl] = useState<string | null>(null);
  const bloqueado = avaliacoesFaltando(avaliacoesRecebidas) > 0;

  useEffect(() => {
    let ativo = true;
    async function carregar() {
      if (!cardGeradoUrl) return;
      const { data } = await supabase.storage
        .from("player-cards")
        .createSignedUrl(cardGeradoUrl, 3600);
      if (ativo) setCacheUrl(data?.signedUrl ?? null);
    }
    void carregar();
    return () => {
      ativo = false;
    };
  }, [cardGeradoUrl]);

  // Sem tier ainda (jogador novo) a carta usa o visual do Bronze, o primeiro degrau.
  const visual = tier ?? TIERS[0]!;
  const { hex, escudo, nome: faixaNome, atrib } = visual.layout;
  const cor = visual.textClass;

  // Inclinação 3D: grava a posição do ponteiro em variáveis CSS direto no elemento,
  // sem re-render a cada movimento.
  const tiltRef = useRef<HTMLDivElement>(null);
  function inclinar(e: PointerEvent<HTMLDivElement>) {
    const el = tiltRef.current;
    if (!el || !interativa) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    el.style.setProperty("--rx", `${(0.5 - py) * 16}deg`);
    el.style.setProperty("--ry", `${(px - 0.5) * 16}deg`);
    el.style.setProperty("--gx", `${px * 100}%`);
    el.style.setProperty("--gy", `${py * 100}%`);
    el.dataset["ativo"] = "true";
  }
  function soltar() {
    const el = tiltRef.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    delete el.dataset["ativo"];
  }

  return (
    <div
      className={cn("relative mx-auto w-full max-w-[280px]", revelando && "animate-goat-reveal")}
    >
      <div className={cn(interativa && !revelando && "animate-card-float")}>
        <div
          ref={tiltRef}
          onPointerMove={inclinar}
          onPointerLeave={soltar}
          onPointerCancel={soltar}
          className={cn("carta-tilt relative", interativa && "carta-tilt-ativa")}
        >
          {moldura && !cacheUrl && <MolduraDaCarta moldura={moldura} molde={visual.molde} />}
          {/* @container: os textos usam cqw pra escalar junto com a largura da carta */}
          <div className="@container relative aspect-[1086/1448] overflow-hidden rounded-2xl">
            {cacheUrl ? (
              <img
                src={cacheUrl}
                alt={tr("Cartinha de {{nome}}", { nome })}
                className="size-full object-cover"
              />
            ) : (
              <>
                {/* Foto atrás do molde: o escudo vazado do PNG faz a máscara. Sobra 1% de cada lado pra não vazar fresta. */}
                <div
                  className="absolute flex items-center justify-center bg-primary"
                  style={caixa(escudo, 1)}
                >
                  {fotoUrl ? (
                    <img src={fotoUrl} alt="" className="size-full object-cover object-top" />
                  ) : (
                    <User className="size-1/2 text-mint/40" strokeWidth={1.5} />
                  )}
                </div>

                <img
                  src={visual.molde}
                  alt=""
                  draggable={false}
                  className="absolute inset-0 size-full select-none"
                />

                <div
                  className="absolute flex flex-col items-center justify-center"
                  style={caixa(hex)}
                >
                  <p
                    className={cn("leading-none font-extrabold tabular-nums", cor)}
                    style={{ fontSize: "10cqw" }}
                  >
                    <NumeroAnimado valor={overall} />
                  </p>
                  <p
                    className={cn("mt-[0.6cqw] font-bold tracking-widest", cor)}
                    style={{ fontSize: "3.6cqw" }}
                  >
                    {siglaDaPosicao(posicao) || "—"}
                  </p>
                </div>

                <div className="absolute flex items-center justify-center" style={caixa(faixaNome)}>
                  <p
                    className={cn("truncate px-[3cqw] font-extrabold tracking-wide uppercase", cor)}
                    style={{ fontSize: "5.2cqw" }}
                  >
                    {nome}
                  </p>
                </div>

                <div
                  className="absolute grid grid-cols-6 items-center px-[1.5cqw]"
                  style={caixa(atrib)}
                >
                  {atributos.slice(0, 6).map(({ sigla: label, valor }) => (
                    <div key={label} className="text-center">
                      <p
                        className={cn("leading-none font-extrabold tabular-nums", cor)}
                        style={{ fontSize: "5.6cqw" }}
                      >
                        {notasOcultas ? (
                          <span className="blur-[1.2cqw] select-none">??</span>
                        ) : (
                          <NumeroAnimado valor={valor} />
                        )}
                      </p>
                      <p
                        className={cn("mt-[1cqw] font-semibold tracking-wide opacity-80", cor)}
                        style={{ fontSize: "2.6cqw" }}
                      >
                        {label}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}

            {interativa && !cacheUrl && (
              <>
                {/* Brilho recortado no formato do molde (a máscara é o próprio PNG). */}
                <div
                  aria-hidden
                  className="carta-brilho pointer-events-none absolute inset-0"
                  style={{
                    maskImage: `url(${visual.molde})`,
                    WebkitMaskImage: `url(${visual.molde})`,
                  }}
                />
                <div
                  aria-hidden
                  className="carta-reflexo pointer-events-none absolute inset-0"
                  style={{
                    maskImage: `url(${visual.molde})`,
                    WebkitMaskImage: `url(${visual.molde})`,
                  }}
                />
              </>
            )}
          </div>
          {moldura && !cacheUrl && <EfeitosDaMoldura moldura={moldura} />}
          {notasOcultas && !cacheUrl && (
            // as notas borradas não parecem erro: um selo diz que são Premium e leva pra lá
            <Link
              to="/premium"
              search={{ recurso: "Ver as notas de cada habilidade" }}
              className="absolute left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full bg-tier-ouro px-2.5 py-1 text-[10px] font-extrabold whitespace-nowrap text-[#3A2A05] shadow-lg"
              style={{ top: `${visual.layout.atrib.y + visual.layout.atrib.h / 2 - 3}%` }}
            >
              <Lock className="size-3" /> {tr("Notas no Premium")}
            </Link>
          )}
        </div>
      </div>

      {bloqueado && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-2xl bg-primary/90 px-6 text-center">
          <Lock className="size-6 text-mint" />
          <p className="text-sm font-semibold text-primary-foreground">
            {tr("Cartinha bloqueada")}
          </p>
          <p className="text-xs text-mint">
            {tr(
              "Faltam {{avaliacoesRecebidas}} avaliações pós-pelada para liberar seu overall e tier.",
              { avaliacoesRecebidas: avaliacoesFaltando(avaliacoesRecebidas) },
            )}
          </p>
        </div>
      )}

      {!bloqueado && recompensaPendente && !revelando && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-2xl bg-primary/95 px-6 text-center">
          <Gift className={cn("size-8 text-mint", abrindo && "animate-gift-shake")} />
          {abrindo ? (
            <p className="text-sm font-bold text-primary-foreground">{tr("Abrindo...")}</p>
          ) : (
            <>
              <p className="text-sm font-bold text-primary-foreground">
                {tr("Recompensa disponível!")}
              </p>
              <button
                type="button"
                onClick={onRevelar}
                className="rounded-full bg-mint px-4 py-2 text-xs font-bold text-mint-foreground"
              >
                {tr("Toque pra revelar")}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Número inteiro que conta até o valor quando a carta aparece ou o valor muda. */
function NumeroAnimado({ valor }: { valor: number }) {
  return <>{Math.round(useContador(valor))}</>;
}
