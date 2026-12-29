import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Users } from "lucide-react";
import {
  PERIODOS,
  rotuloDoPeriodo,
  useGoleirosDaTurma,
  useMinhasTurmas,
  useRankingDaTurma,
  type Periodo,
} from "@/hooks/use-turmas";
import {
  COLUNA_GRATIS,
  NavegadorDoPeriodo,
  PeriodosDoRanking,
  TabelaGoleiros,
  type ColunaGoleiro,
  TabelaRanking,
  desempateDoRanking,
  type ColunaRanking,
} from "@/components/goating/tabela-ranking";
import { FolhaPremium } from "@/components/goating/cadeado";
import { usePremium } from "@/hooks/use-premium";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/idioma";

/**
 * Aba "Turma" do ranking: escolhe uma das suas turmas e vê a tabela dela
 * (jogos, vitórias, gols, média e aproveitamento).
 */
export function RankingDeTurma({
  userId,
  turmaId,
  onEscolher,
}: {
  userId: string;
  /** turma escolhida (vem da URL); sem nenhuma, vale a primeira da lista */
  turmaId: string | undefined;
  onEscolher: (crewId: string) => void;
}) {
  const turmas = useMinhasTurmas(userId);
  const { premium } = usePremium();
  const [periodoEscolhido, setPeriodo] = useState<Periodo>("mes");
  const [ordemEscolhida, setOrdem] = useState<ColunaRanking>("vitorias");
  const [bloqueio, setBloqueio] = useState<string | null>(null);
  const [tabelaDe, setTabelaDe] = useState<"jogadores" | "goleiros">("jogadores");
  const [ordemGoleiros, setOrdemGoleiros] = useState<ColunaGoleiro>("media");
  // sem Premium o ranking fica em vitórias, desde o começo
  const periodo: Periodo = premium ? periodoEscolhido : "tudo";
  const ordem: ColunaRanking = premium ? ordemEscolhida : COLUNA_GRATIS;
  // mês/ano passado (0 = o atual)
  const [recuo, setRecuo] = useState(0);
  const recuoAtivo = periodo === "tudo" ? 0 : recuo;

  const escolhida =
    (turmas.data ?? []).find((t) => t.crew_id === turmaId) ?? turmas.data?.[0] ?? null;
  const ranking = useRankingDaTurma(
    escolhida?.crew_id ?? null,
    periodo,
    tabelaDe === "jogadores",
    recuoAtivo,
  );
  const goleiros = useGoleirosDaTurma(
    escolhida?.crew_id ?? null,
    periodo,
    tabelaDe === "goleiros",
    recuoAtivo,
  );
  const linhas = [...(ranking.data ?? [])].sort(
    (a, b) =>
      b[ordem] - a[ordem] ||
      // desempate: vitórias, MVPs, menos jogos
      desempateDoRanking(a, b),
  );

  if (turmas.isLoading) {
    return <Skeleton className="h-64 w-full rounded-2xl" />;
  }

  if (!escolhida) {
    return (
      <div className="mt-10 flex flex-col items-center px-6 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-mint-soft">
          <Users className="size-7 text-primary" strokeWidth={1.8} />
        </span>
        <p className="mt-4 text-base font-semibold text-foreground">
          {tr("Você ainda não está em nenhuma turma")}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {tr("Crie a do seu futebol, ou peça o link da turma pra quem organiza.")}
        </p>
        <Button asChild className="mt-4">
          <Link to="/turmas">{tr("Ir pra Turmas")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {(turmas.data ?? []).length > 1 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(turmas.data ?? []).map((t) => {
            const ativa = t.crew_id === escolhida.crew_id;
            return (
              <button
                key={t.crew_id}
                type="button"
                aria-pressed={ativa}
                onClick={() => onEscolher(t.crew_id)}
                className={cn(
                  "max-w-[70%] shrink-0 truncate rounded-full px-4 py-2 text-xs font-bold transition-colors",
                  ativa
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground shadow-[var(--shadow-card)]",
                )}
              >
                {t.nome}
              </button>
            );
          })}
        </div>
      )}

      <PeriodosDoRanking
        opcoes={PERIODOS}
        valor={periodo}
        onMudar={(p) => {
          setPeriodo(p);
          setRecuo(0);
        }}
        premium={premium}
        livre="tudo"
        onBloqueado={() => setBloqueio(tr("Ranking do mês e do ano"))}
      />
      {periodo !== "tudo" && (
        <NavegadorDoPeriodo
          rotulo={rotuloDoPeriodo(periodo, recuoAtivo)}
          voltar={recuoAtivo}
          onMudar={setRecuo}
          maximo={periodo === "mes" ? 24 : 5}
        />
      )}

      <PeriodosDoRanking
        opcoes={[
          { id: "jogadores" as const, rotulo: tr("Jogadores") },
          { id: "goleiros" as const, rotulo: tr("🧤 Goleiros") },
        ]}
        valor={tabelaDe}
        onMudar={setTabelaDe}
        premium
        livre="jogadores"
        onBloqueado={() => undefined}
      />

      {tabelaDe === "goleiros" ? (
        goleiros.isLoading ? (
          <Skeleton className="h-64 w-full rounded-2xl" />
        ) : (goleiros.data ?? []).length === 0 ? (
          <p className="rounded-2xl bg-card p-6 text-center text-sm text-muted-foreground shadow-[var(--shadow-card)]">
            {tr("Nenhum goleiro marcado em {{nome}} nesse período ({{periodo}}).", {
              nome: escolhida.nome,
              periodo: rotuloDoPeriodo(periodo, recuoAtivo),
            })}
          </p>
        ) : (
          <TabelaGoleiros
            linhas={goleiros.data ?? []}
            userId={userId}
            ordem={ordemGoleiros}
            onOrdenar={setOrdemGoleiros}
          />
        )
      ) : ranking.isLoading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : linhas.length === 0 ? (
        <p className="rounded-2xl bg-card p-6 text-center text-sm text-muted-foreground shadow-[var(--shadow-card)]">
          {tr("Nenhuma pelada com placar em {{nome}} nesse período ({{periodo}}).", {
            nome: escolhida.nome,
            periodo: rotuloDoPeriodo(periodo, recuoAtivo),
          })}
        </p>
      ) : (
        <TabelaRanking
          linhas={linhas}
          ordem={ordem}
          onOrdenar={setOrdem}
          userId={userId}
          premium={premium}
          onBloqueado={() => setBloqueio(tr("Ordenar o ranking"))}
        />
      )}
      {bloqueio && <FolhaPremium recurso={bloqueio} onFechar={() => setBloqueio(null)} />}

      <Link
        to="/turma/$id"
        params={{ id: escolhida.crew_id }}
        className="flex items-center justify-center gap-1 py-2 text-xs font-semibold text-primary"
      >
        {tr("Abrir a turma {{nome}}", { nome: escolhida.nome })}{" "}
        <ChevronRight className="size-3.5" />
      </Link>
    </div>
  );
}
