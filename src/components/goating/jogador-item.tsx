import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { User, UserMinus, UserPlus } from "lucide-react";
import { useAvatarUrl } from "@/hooks/use-avatar";
import { cn } from "@/lib/utils";
import { TIERS, overallLiberado, tierPorNome } from "@/lib/tiers";
import { TierBadge } from "@/components/goating/tier-badge";
import { PosicaoBadge } from "@/components/goating/posicao-badge";
import { SeloPremium } from "@/components/goating/selo-premium";
import { ehPremium } from "@/lib/premium";
import { localeAtual } from "@/lib/formato";
import { tr } from "@/lib/idioma";

export type JogadorResumo = {
  id: string;
  nome_exibicao: string;
  handle?: string | null;
  cidade: string | null;
  foto_url: string | null;
  overall: number | string;
  peladas_jogadas: number;
  xp: number;
  tier_reconhecido: string | null;
  avaliacoes_recebidas: number;
  posicao_preferida?: string | null;
  vezes_mvp?: number;
  /** pra coroa de Premium ao lado do nome (sem eles, não aparece) */
  plano?: string | null;
  premium_ate?: string | null;
};

type Props = {
  jogador: JogadorResumo;
  /** Número de posição (ranking). Quando presente, aparece à esquerda do avatar. */
  posicao?: number | undefined;
  /** Quando presente, mostra o botão de seguir/deixar de seguir à direita. */
  seguindo?: boolean | undefined;
  onAlternarSeguir?: (() => void) | undefined;
  ocupado?: boolean;
  /** posições que subiu (positivo) ou caiu (negativo) desde a última foto do ranking */
  variacao?: number | null | undefined;
  /** mostra o XP nos detalhes (ranking por cartinha, onde ele desempata) */
  comXp?: boolean;
  /** ranking por overall: mostra quantas notas a pessoa já recebeu */
  comNotas?: boolean;
  /** ranking por overall: ainda tem poucas notas, então a posição fica perto da média */
  poucasNotas?: boolean;
};

const COR_DO_PODIO = ["text-tier-ouro", "text-tier-prata", "text-tier-bronze"];

/** Linha de jogador usada na busca/comunidade, no ranking e nas listas de seguidores/seguindo. */
export function JogadorItem({
  jogador,
  posicao,
  seguindo,
  onAlternarSeguir,
  ocupado,
  variacao,
  comXp = false,
  comNotas = false,
  poucasNotas = false,
}: Props) {
  const [explicando, setExplicando] = useState(false);
  const foto = useAvatarUrl(jogador.foto_url);
  const liberado = overallLiberado(jogador.avaliacoes_recebidas);
  const overall = liberado ? Math.round(Number(jogador.overall)) : null;
  const tier = liberado ? tierPorNome(jogador.tier_reconhecido) : null;
  // quem ainda não chegou no primeiro tier usa a cartinha de bronze, igual à carta do perfil
  const cartinha = tier ?? TIERS[0] ?? null;

  // o que dá pra saber do jogador num relance: quanto joga, quantas vezes foi o melhor
  // (onde joga vai no selo ao lado do nome)
  const detalhes = [
    // no ranking por cartinha o XP é o desempate: fica à vista
    comXp ? tr("{{xp}} XP", { xp: jogador.xp.toLocaleString(localeAtual()) }) : null,
    // no ranking por overall a quantidade de notas explica a posição
    comNotas
      ? `${jogador.avaliacoes_recebidas} ${jogador.avaliacoes_recebidas === 1 ? tr("nota") : tr("notas")}`
      : null,
    `${jogador.peladas_jogadas} ${jogador.peladas_jogadas === 1 ? tr("pelada") : tr("peladas")}`,
    jogador.vezes_mvp ? tr("{{vezes_mvp}} MVP", { vezes_mvp: jogador.vezes_mvp }) : null,
  ].filter(Boolean);

  return (
    <div className="flex items-center gap-2.5 rounded-3xl bg-card p-3 shadow-[var(--shadow-card)]">
      {posicao != null && (
        <span
          className={cn(
            "w-6 shrink-0 text-center font-black tabular-nums",
            posicao <= 3 ? "text-lg" : "text-sm",
            COR_DO_PODIO[posicao - 1] ?? "text-muted-foreground",
          )}
        >
          {posicao}
          {variacao != null && (
            <span
              className={cn(
                "block text-[9px] leading-none font-extrabold",
                variacao > 0
                  ? "text-emerald-600"
                  : variacao < 0
                    ? "text-destructive"
                    : "text-muted-foreground",
              )}
            >
              {variacao > 0 ? `▲${variacao}` : variacao < 0 ? `▼${-variacao}` : "–"}
            </span>
          )}
        </span>
      )}

      <Link
        to="/jogador/$id"
        params={{ id: jogador.id }}
        className="flex min-w-0 flex-1 items-center gap-3 active:opacity-60"
      >
        {/* o contorno da foto leva a cor do tier do jogador */}
        <span
          className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-muted"
          style={{ borderColor: tier?.cor ?? "var(--border)" }}
        >
          {foto ? (
            <img src={foto} alt="" className="size-full object-cover" />
          ) : (
            <User className="size-5 text-muted-foreground" />
          )}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-sm font-extrabold text-foreground">
              {jogador.nome_exibicao}
            </span>
            {ehPremium(jogador) && <SeloPremium />}
            <PosicaoBadge posicao={jogador.posicao_preferida} />
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {[jogador.handle ? `@${jogador.handle}` : null, jogador.cidade]
              .filter(Boolean)
              .join(" · ") || tr("Cidade não informada")}
          </span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] font-semibold text-foreground/70">
            <span className="truncate">{detalhes.join(" · ")}</span>
            {poucasNotas && (
              <Popover open={explicando} onOpenChange={setExplicando}>
                <PopoverTrigger asChild>
                  {/* dentro do link da linha: o toque abre a explicação em vez de ir pro perfil */}
                  <span
                    role="button"
                    tabIndex={0}
                    aria-label={tr("Por que poucas notas?")}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setExplicando((v) => !v);
                    }}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" && e.key !== " ") return;
                      e.preventDefault();
                      e.stopPropagation();
                      setExplicando((v) => !v);
                    }}
                    className="shrink-0 rounded-full bg-amber-100 px-1.5 py-px text-[9px] font-extrabold text-amber-800 uppercase active:scale-95"
                  >
                    {tr("Poucas notas ⓘ")}
                  </span>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  className="w-64 space-y-1.5 p-3 text-xs leading-snug"
                  // o conteúdo é portal, mas o clique ainda subiria pro link da linha
                  onClick={(e) => e.stopPropagation()}
                >
                  <p className="font-extrabold text-foreground">{tr("Por que essa posição?")}</p>
                  <p className="text-muted-foreground">
                    {tr(
                      "{{nome_exibicao}} tem {{avaliacoes_recebidas}} {{nota}} até agora. Com poucas notas, a posição no ranking fica perto da média do app, pra quem foi bem num dia só não passar na frente de quem mantém a nota há muitas peladas.",
                      {
                        nome_exibicao: jogador.nome_exibicao.split(" ")[0],
                        avaliacoes_recebidas: jogador.avaliacoes_recebidas,
                        nota: jogador.avaliacoes_recebidas === 1 ? tr("nota") : tr("notas"),
                      },
                    )}
                  </p>
                  <p className="text-muted-foreground">
                    {tr(
                      "A cada pelada avaliada, pesa mais a nota real. A nota da carta é sempre a real.",
                    )}
                  </p>
                </PopoverContent>
              </Popover>
            )}
          </span>
        </span>

        {/* a cartinha do tier com o overall dentro; sem nota liberada, um traço */}
        <span className="flex w-12 shrink-0 flex-col items-center">
          {cartinha && overall !== null ? (
            <>
              <TierBadge tier={cartinha} overall={overall} size={42} />
              <span className="mt-0.5 text-[9px] font-extrabold text-muted-foreground uppercase">
                {tr(tier?.nome ?? "overall")}
              </span>
            </>
          ) : (
            <>
              <span className="flex size-[42px] items-center justify-center rounded-xl bg-secondary text-lg font-black text-muted-foreground tabular-nums">
                —
              </span>
              <span className="mt-0.5 text-[9px] font-bold text-muted-foreground uppercase">
                {tr("sem nota")}
              </span>
            </>
          )}
        </span>
      </Link>

      {onAlternarSeguir && (
        <button
          type="button"
          disabled={ocupado}
          onClick={onAlternarSeguir}
          aria-label={
            seguindo
              ? tr("Deixar de seguir {{nome_exibicao}}", { nome_exibicao: jogador.nome_exibicao })
              : tr("Seguir {{nome_exibicao}}", { nome_exibicao: jogador.nome_exibicao })
          }
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-50",
            seguindo ? "bg-mint-soft text-primary" : "bg-mint text-mint-foreground",
          )}
        >
          {seguindo ? <UserMinus className="size-4" /> : <UserPlus className="size-4" />}
        </button>
      )}
    </div>
  );
}
