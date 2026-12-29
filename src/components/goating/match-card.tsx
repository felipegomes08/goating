import { Link } from "@tanstack/react-router";
import { CheckCheck, Clock, Crown, Lock, MapPin, Star, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlacarAoVivoMini } from "@/components/goating/placar-ao-vivo";
import { usePlacarAoVivo } from "@/hooks/use-placar-ao-vivo";
import { urlDaFotoDaTurma, urlDaMiniaturaDoEscudo } from "@/lib/foto-turma";
import { diaDaSemana, mesCurto } from "@/lib/formato";
import { janelaAberta } from "@/lib/janela-avaliacao";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/idioma";

export type PeladaFeed = {
  id: string;
  titulo: string;
  data: string;
  horario: string;
  horario_fim: string | null;
  local: string;
  cidade: string;
  quantidade_vagas: number;
  tipo: string;
  status: string;
  organizador_id: string;
  crew_id: string | null;
  /** nome da turma, quando a pelada é de uma */
  turma: string | null;
  /** caminho do escudo da turma no armazenamento, quando ela tem um */
  escudoDaTurma?: string | null;
  /** Quando a pelada foi finalizada — é daí que conta a janela de avaliação. */
  finalizada_em: string | null;
  /** fim combinado da janela de avaliação, quando não é o prazo normal */
  avaliacao_ate?: string | null;
  mvp: { nome_exibicao: string } | null;
  confirmados: number;
  organizador: {
    nome_exibicao: string;
    overall: number | string | null;
    tier_reconhecido: string | null;
  } | null;
  souOrganizador: boolean;
  minhaSituacao: "nenhuma" | "pendente" | "aprovado";
  /** true quando eu já avaliei todos os outros jogadores (a avaliação some do "pendente"). */
  jaAvaliei: boolean;
  /** quantos dos outros jogadores eu já avaliei, e quantos são */
  avaliados: { feitos: number; total: number };
};

/** true enquanto a pelada finalizada ainda está dentro da janela de avaliação. */
export const estaPendenteAvaliacao = janelaAberta;

/**
 * Quantos dos outros jogadores aprovados o usuário já avaliou. O total pode crescer depois
 * que a pessoa avaliou: quem vincula a conta mais tarde passa a contar como presente.
 */
export function contarAvaliados(
  participantes: { user_id: string; status: string }[],
  avaliadosPorMim: Iterable<string>,
  userId: string,
) {
  const feitos = new Set(avaliadosPorMim);
  const outros = participantes.filter((p) => p.status === "aprovado" && p.user_id !== userId);
  return { feitos: outros.filter((p) => feitos.has(p.user_id)).length, total: outros.length };
}

/** "Avaliar o que falta" / "Avaliar os 2 que faltam" */
export const rotuloDoQueFalta = (faltam: number) =>
  faltam === 1 ? tr("Avaliar o que falta") : tr("Avaliar os {{faltam}} que faltam", { faltam });

/** "HOJE", "AMANHÃ" ou o dia da semana; e o dia/mês pro bloco da data. */
function partesDaData(data: string) {
  const dia = new Date(`${data}T12:00:00`);
  const hoje = new Date();
  hoje.setHours(12, 0, 0, 0);
  const distancia = Math.round((dia.getTime() - hoje.getTime()) / 86_400_000);
  return {
    hoje: distancia === 0,
    rotulo:
      distancia === 0
        ? tr("HOJE")
        : distancia === 1
          ? tr("AMANHÃ")
          : diaDaSemana(dia).toUpperCase(),
    dia: String(dia.getDate()).padStart(2, "0"),
    mes: mesCurto(dia).toUpperCase(),
  };
}

export function MatchCard({ pelada }: { pelada: PeladaFeed }) {
  const finalizada = pelada.status === "finalizada";
  const emAndamento = pelada.status === "em_andamento";
  const cancelada = pelada.status === "cancelada";
  // passou da hora e ninguém iniciou: espera o organizador decidir se rolou
  const pendente =
    pelada.status === "agendada" &&
    new Date(`${pelada.data}T${pelada.horario}`).getTime() <= Date.now();
  const pendenteAvaliacao = estaPendenteAvaliacao(pelada);
  const aberta = pelada.tipo === "aberta";
  const lotado = pelada.confirmados >= pelada.quantidade_vagas;
  const proporcao = Math.min(1, pelada.confirmados / pelada.quantidade_vagas);
  const podeAvaliar =
    pendenteAvaliacao && pelada.minhaSituacao === "aprovado" && pelada.confirmados > 1;
  // Dourado só enquanto eu não avaliei ninguém. Quem já avaliou e ganhou gente nova pra
  // avaliar (conta vinculada depois) vê quantos faltam, sem parecer que não fez nada.
  const avaliacaoPendente = podeAvaliar && pelada.avaliados.feitos === 0;
  const avaliacaoParcial = podeAvaliar && !avaliacaoPendente && !pelada.jaAvaliei;
  const jaAvaliada = podeAvaliar && pelada.jaAvaliei;
  const data = partesDaData(pelada.data);
  const horario = pelada.horario_fim
    ? tr("{{valor}} às {{valor2}}", {
        valor: pelada.horario.slice(0, 5),
        valor2: pelada.horario_fim.slice(0, 5),
      })
    : pelada.horario.slice(0, 5);

  // um selo só por card: o que mais importa pra mim naquela pelada
  const selo = cancelada
    ? { texto: tr("CANCELADA"), icone: null, classe: "bg-secondary text-muted-foreground" }
    : pendente
      ? { texto: tr("PENDENTE"), icone: null, classe: "bg-tier-ouro/15 text-amber-700" }
      : avaliacaoPendente
        ? { texto: tr("AVALIAR"), icone: Star, classe: "bg-tier-ouro/15 text-tier-ouro" }
        : jaAvaliada
          ? { texto: tr("AVALIADA"), icone: CheckCheck, classe: "bg-mint-soft text-primary" }
          : avaliacaoParcial
            ? {
                texto: tr("AVALIOU {{feitos}} DE {{total}}", {
                  feitos: pelada.avaliados.feitos,
                  total: pelada.avaliados.total,
                }),
                icone: CheckCheck,
                classe: "bg-mint-soft text-primary",
              }
            : emAndamento
              ? // o placar ao vivo embaixo já mostra o "AO VIVO"
                null
              : finalizada
                ? null
                : pelada.souOrganizador
                  ? {
                      texto: tr("ORGANIZADOR"),
                      icone: null,
                      classe: "bg-primary text-primary-foreground",
                    }
                  : pelada.minhaSituacao === "aprovado"
                    ? {
                        texto: tr("VOCÊ VAI"),
                        icone: CheckCheck,
                        classe: "bg-mint text-mint-foreground",
                      }
                    : pelada.minhaSituacao === "pendente"
                      ? {
                          texto: tr("AGUARDANDO"),
                          icone: null,
                          classe: "bg-secondary text-muted-foreground",
                        }
                      : lotado
                        ? {
                            texto: tr("LOTADA"),
                            icone: null,
                            classe: "bg-destructive/10 text-destructive",
                          }
                        : aberta
                          ? null
                          : {
                              texto: tr("FECHADA"),
                              icone: Lock,
                              classe: "bg-secondary text-muted-foreground",
                            };

  return (
    <article
      className={cn(
        "overflow-hidden rounded-3xl bg-card shadow-[var(--shadow-card)]",
        avaliacaoPendente && "ring-2 ring-tier-ouro",
      )}
    >
      <Link
        to="/pelada/$id"
        params={{ id: pelada.id }}
        className="flex gap-3 p-4 active:bg-secondary/50"
      >
        {/* bloco da data: é a primeira coisa que o olho precisa achar */}
        <div
          className={cn(
            "flex w-[60px] shrink-0 flex-col items-center justify-center rounded-2xl py-2",
            finalizada
              ? "bg-secondary text-muted-foreground"
              : data.hoje
                ? "bg-mint text-mint-foreground"
                : "bg-primary text-primary-foreground",
          )}
        >
          <span className="text-[10px] font-extrabold tracking-wide">{data.rotulo}</span>
          <span className="text-2xl leading-none font-black tabular-nums">{data.dia}</span>
          <span className="text-[10px] font-bold tracking-wide opacity-80">{data.mes}</span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-2 min-w-0 text-base leading-tight font-extrabold text-foreground">
              {pelada.titulo}
            </h3>
            {selo && (
              <span
                className={cn(
                  "flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide",
                  selo.classe,
                )}
              >
                {selo.icone && <selo.icone className="size-3" />}
                {selo.texto}
              </span>
            )}
          </div>

          <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-foreground tabular-nums">
            <Clock className="size-3.5 text-muted-foreground" />
            {horario}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" />
            <span className="truncate">
              {pelada.local} · {pelada.cidade}
            </span>
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            {pelada.turma && pelada.escudoDaTurma ? (
              <img
                src={urlDaMiniaturaDoEscudo(pelada.escudoDaTurma) ?? undefined}
                alt=""
                loading="lazy"
                // escudo antigo, enviado sem miniatura: usa a foto inteira
                onError={(e) => {
                  const inteira = urlDaFotoDaTurma(pelada.escudoDaTurma);
                  if (inteira && e.currentTarget.src !== inteira) e.currentTarget.src = inteira;
                }}
                className="size-5 shrink-0 rounded-full bg-secondary object-cover"
              />
            ) : (
              <Users className="size-3.5 shrink-0" />
            )}
            <span className="truncate">
              {pelada.turma ? (
                <span className="font-semibold text-primary">{pelada.turma}</span>
              ) : (
                tr("por {{nome_exibicao}}", {
                  nome_exibicao: pelada.organizador?.nome_exibicao ?? tr("organizador"),
                })
              )}
            </span>
          </p>
          {finalizada && !pendenteAvaliacao && pelada.mvp && (
            <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Crown className="size-3.5 shrink-0 text-tier-ouro" />
              <span className="truncate">
                {tr("MVP: {{nome_exibicao}}", { nome_exibicao: pelada.mvp.nome_exibicao })}
              </span>
            </p>
          )}

          {!finalizada && (
            <div className="mt-2.5 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                <div
                  className={cn("h-full rounded-full", lotado ? "bg-destructive" : "bg-mint")}
                  style={{ width: `${proporcao * 100}%` }}
                />
              </div>
              <span className="shrink-0 text-[11px] font-semibold text-muted-foreground tabular-nums">
                {pelada.confirmados}/{pelada.quantidade_vagas}
              </span>
            </div>
          )}
        </div>
      </Link>

      {emAndamento && <AoVivoNoCard matchId={pelada.id} className="px-4 pb-4" />}

      {/* botão só quando existe algo a fazer além de abrir a pelada */}
      {avaliacaoPendente ? (
        <div className="px-4 pb-4">
          <Button
            asChild
            className="w-full bg-tier-ouro font-semibold text-primary hover:bg-tier-ouro/90"
          >
            <Link to="/pelada/$id/avaliar" params={{ id: pelada.id }}>
              <Star className="mr-1.5 size-4" />
              {tr("Avaliar jogadores")}
            </Link>
          </Button>
        </div>
      ) : avaliacaoParcial ? (
        <div className="px-4 pb-4">
          <Button asChild variant="outline" className="w-full">
            <Link to="/pelada/$id/avaliar" params={{ id: pelada.id }}>
              {rotuloDoQueFalta(pelada.avaliados.total - pelada.avaliados.feitos)}
            </Link>
          </Button>
        </div>
      ) : !finalizada &&
        !emAndamento &&
        pelada.minhaSituacao === "nenhuma" &&
        !pelada.souOrganizador &&
        !lotado ? (
        <div className="px-4 pb-4">
          <Button asChild className="w-full">
            <Link to="/pelada/$id" params={{ id: pelada.id }}>
              {aberta ? tr("Entrar na pelada") : tr("Solicitar entrada")}
            </Link>
          </Button>
        </div>
      ) : null}
    </article>
  );
}

/** Pelada rolando: placar ao vivo no card; tocar abre a tela do ao vivo. */
export function AoVivoNoCard({ matchId, className }: { matchId: string; className?: string }) {
  const placar = usePlacarAoVivo(matchId);
  if (!placar.data) return null;
  return (
    <Link to="/pelada/$id/ao-vivo" params={{ id: matchId }} className={cn("block", className)}>
      <PlacarAoVivoMini dados={placar.data} />
    </Link>
  );
}
