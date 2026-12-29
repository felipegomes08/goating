import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSession, usePerfil } from "@/hooks/use-session";
import { BottomNav } from "@/components/goating/bottom-nav";
import { PuxarParaAtualizar } from "@/components/goating/puxar-para-atualizar";
import {
  CAMPO_NO_VERDE,
  Segmentos,
  TituloGrande,
  classeSegmento,
} from "@/components/goating/titulo-grande";
import { JogadorItem, type JogadorResumo } from "@/components/goating/jogador-item";
import { RankingDeTurma } from "@/components/goating/ranking-de-turma";
import { RankingDeTurmasDaCidade } from "@/components/goating/ranking-de-turmas-da-cidade";
import { PodioDoRanking } from "@/components/goating/podio-do-ranking";
import { FolhaPremium } from "@/components/goating/cadeado";
import { usePremium } from "@/hooks/use-premium";
import { useHistoricoNoRanking, usePosicoesDaSemana } from "@/hooks/use-ranking-semanal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { MIN_AVALIACOES, TIERS, avaliacoesFaltando, tierPorNome } from "@/lib/tiers";
import { cn } from "@/lib/utils";
import { localeAtual } from "@/lib/formato";
import { tr } from "@/lib/idioma";
import { siglaDaPosicao } from "@/lib/atributos";

type Aba = "cidade" | "seguindo" | "geral" | "turma";
/** cartinha = tier, depois XP (o padrão); overall = só a nota, pra ver quem joga mais */
type Ordem = "cartinha" | "overall";

/** Posições do filtro do ranking (a do perfil do jogador). */
const POSICOES_DO_FILTRO = [
  ["GOL", "Goleiro"],
  ["ZAG", "Zagueiro"],
  ["LAT", "Lateral"],
  ["VOL", "Volante"],
  ["MEI", "Meia"],
  ["ATA", "Atacante"],
] as const;
const SIGLAS = POSICOES_DO_FILTRO.map(([s]) => s) as string[];

export const Route = createFileRoute("/ranking")({
  ssr: false,
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    aba: Aba;
    turma?: string | undefined;
    ver?: "turmas" | undefined;
    ordem?: "overall" | undefined;
    pos?: string | undefined;
  } => ({
    aba:
      search["aba"] === "seguindo"
        ? "seguindo"
        : search["aba"] === "geral"
          ? "geral"
          : search["aba"] === "turma"
            ? "turma"
            : "cidade",
    // qual turma está aberta na aba Turma
    turma: typeof search["turma"] === "string" ? search["turma"] : undefined,
    // na aba Cidade: ranking de jogadores (padrão) ou de turmas
    ver: search["ver"] === "turmas" ? "turmas" : undefined,
    // ordem do ranking de jogadores: cartinha (padrão) ou overall
    ordem: search["ordem"] === "overall" ? "overall" : undefined,
    // filtro de posições: "GOL" ou "ZAG,LAT" (só siglas conhecidas)
    pos:
      typeof search["pos"] === "string"
        ? search["pos"]
            .split(",")
            .filter((p) => SIGLAS.includes(p))
            .join(",") || undefined
        : undefined,
  }),
  head: () => ({
    meta: [
      { title: tr("Ranking · Goating") },
      {
        name: "description",
        content:
          "Veja o ranking dos jogadores por cartinha e XP na sua cidade, entre quem você segue ou geral, ou busque por nome.",
      },
      { property: "og:title", content: "Ranking Goating" },
      { property: "og:description", content: "Quem manda no futebol amador da sua cidade." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Ranking,
});

const CAMPOS =
  "id, nome_exibicao, handle, cidade, foto_url, overall, peladas_jogadas, xp, tier_reconhecido, avaliacoes_recebidas, posicao_preferida, vezes_mvp, plano, premium_ate";

/**
 * Ordem do ranking: primeiro a cartinha (o tier que aparece na tela), depois XP, depois
 * overall. O tier já exige XP e overall mínimos, então um Lendário nunca fica abaixo de um
 * Bronze — o que acontecia ordenando só por overall, e ainda poderia acontecer ordenando só
 * por XP (muito XP com overall baixo continua Bronze).
 * O banco devolve os 100 de mais XP e a ordem final é feita aqui, porque o tier é texto.
 */
function ordenarRanking(jogadores: JogadorResumo[]) {
  const ordemDoTier = (j: JogadorResumo) => tierPorNome(j.tier_reconhecido)?.ordem ?? 0;
  return [...jogadores].sort(
    (a, b) =>
      ordemDoTier(b) - ordemDoTier(a) || b.xp - a.xp || Number(b.overall) - Number(a.overall),
  );
}

/**
 * Quantas notas "imaginárias" na média geral cada jogador carrega no ranking por overall. Com
 * poucas notas a posição fica perto da média do app; com muitas, vale a nota real (como o Top 250
 * do IMDb). A carta e o número mostrado continuam sendo o overall real.
 */
const PESO_DA_MEDIA = 10;

/** Abaixo disso o jogador leva a etiqueta "poucas notas" no ranking por overall. */
const POUCAS_NOTAS = PESO_DA_MEDIA;

/** Overall ponderado pela quantidade de notas: só pra ordenar, nunca aparece na tela. */
function overallPonderado(j: JogadorResumo, mediaGeral: number) {
  const n = j.avaliacoes_recebidas;
  return (n * Number(j.overall) + PESO_DA_MEDIA * mediaGeral) / (n + PESO_DA_MEDIA);
}

/** Média do overall de todo mundo que já tem nota liberada (a "nota imaginária" do ponderado). */
async function mediaGeralDoOverall() {
  const { data, error } = await supabase
    .from("profiles")
    .select("overall")
    .gte("avaliacoes_recebidas", MIN_AVALIACOES)
    .limit(5000);
  if (error) throw error;
  const notas = (data ?? []).map((p) => Number(p.overall)).filter((n) => n > 0);
  return notas.length ? notas.reduce((t, n) => t + n, 0) / notas.length : 70;
}

/**
 * Ranking pelo overall, ponderado pela quantidade de notas: quem foi bem num dia só não passa na
 * frente de quem mantém a nota há muitas peladas. Empate: quem foi mais avaliado.
 */
function ordenarPorOverall(jogadores: JogadorResumo[], mediaGeral: number) {
  return [...jogadores].sort(
    (a, b) =>
      overallPonderado(b, mediaGeral) - overallPonderado(a, mediaGeral) ||
      b.avaliacoes_recebidas - a.avaliacoes_recebidas ||
      b.xp - a.xp,
  );
}

function Ranking() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {
    aba,
    turma: turmaDaUrl,
    ver,
    ordem: ordemDaUrl,
    pos: posDaUrl,
  } = useSearch({ from: "/ranking" });
  const posicoes = posDaUrl ? posDaUrl.split(",") : [];
  const filtrando = posicoes.length > 0;
  const ordem: Ordem = ordemDaUrl ?? "cartinha";
  const porOverall = ordem === "overall";
  const { userId, carregando } = useSession();
  const { data: perfil } = usePerfil(userId);
  const [termo, setTermo] = useState("");
  const [busca, setBusca] = useState("");
  const [ocupados, setOcupados] = useState<Set<string>>(new Set());
  const [convite, setConvite] = useState<string | null>(null);
  const { premium } = usePremium();

  useEffect(() => {
    if (!carregando && !userId) navigate({ to: "/auth", replace: true });
  }, [carregando, userId, navigate]);

  useEffect(() => {
    const t = setTimeout(() => setBusca(termo.trim()), 300);
    return () => clearTimeout(t);
  }, [termo]);

  const cidade = perfil?.cidade ?? null;
  const naTurma = aba === "turma";
  // a busca é de jogadores; na aba Turma ela some e não vale
  const buscando = !!busca && !naTurma;
  const vendoTurmas = aba === "cidade" && ver === "turmas" && !buscando;

  const meusSeguidos = useQuery({
    queryKey: ["meus-seguidos", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("followers")
        .select("seguido_id")
        .eq("seguidor_id", userId!);
      if (error) throw error;
      return new Set((data ?? []).map((d) => d.seguido_id));
    },
  });

  const lista = useQuery({
    queryKey: ["ranking", aba, cidade, userId, busca, ordem, posDaUrl],
    enabled: !!userId && !naTurma,
    queryFn: async (): Promise<JogadorResumo[]> => {
      if (busca) {
        // vírgula, parênteses e % quebrariam o filtro "or"; o @ é só enfeite de quem digita
        const termoLimpo = busca.replace(/^@/, "").replace(/[,()%*\\]/g, " ");
        const { data, error } = await supabase
          .from("profiles")
          .select(CAMPOS)
          .neq("id", userId!)
          .eq("eh_convidado", false)
          .or(`nome_exibicao.ilike.%${termoLimpo}%,handle.ilike.%${termoLimpo}%`)
          .order("xp", { ascending: false })
          .limit(30);
        if (error) throw error;
        return ordenarRanking((data ?? []) as JogadorResumo[]);
      }

      if (aba === "seguindo") {
        const { data: vinculos, error } = await supabase
          .from("followers")
          .select("seguido_id")
          .eq("seguidor_id", userId!);
        if (error) throw error;
        // a própria pessoa entra junto, pra ver onde está no meio de quem ela segue
        const ids = [...(vinculos ?? []).map((v) => v.seguido_id), userId!];
        let consulta = supabase.from("profiles").select(CAMPOS);
        if (filtrando) consulta = consulta.in("posicao_preferida", posicoes);
        const { data, error: erroPerfis } = await consulta
          .in("id", ids)
          .gte("avaliacoes_recebidas", MIN_AVALIACOES)
          .order(porOverall ? "overall" : "xp", { ascending: false })
          .order(porOverall ? "avaliacoes_recebidas" : "overall", { ascending: false })
          .limit(100);
        if (erroPerfis) throw erroPerfis;
        const seguidos = (data ?? []) as JogadorResumo[];
        return porOverall
          ? ordenarPorOverall(seguidos, await mediaGeralDoOverall())
          : ordenarRanking(seguidos);
      }

      let q = supabase.from("profiles").select(CAMPOS).gte("avaliacoes_recebidas", MIN_AVALIACOES);
      if (aba === "cidade" && cidade) q = q.eq("cidade", cidade);
      if (filtrando) q = q.in("posicao_preferida", posicoes);
      // por overall o banco devolve os de maior nota (folga de 300: o ponderado reordena) e o
      // app reordena; por cartinha, os 100 de mais XP
      const { data, error } = await q
        .order(porOverall ? "overall" : "xp", { ascending: false })
        .order(porOverall ? "avaliacoes_recebidas" : "overall", { ascending: false })
        .limit(porOverall ? 300 : 100);
      if (error) throw error;
      const todos = (data ?? []) as JogadorResumo[];
      return porOverall
        ? ordenarPorOverall(todos, await mediaGeralDoOverall()).slice(0, 100)
        : ordenarRanking(todos);
    },
  });

  async function alternarSeguir(alvoId: string, jaSegue: boolean) {
    if (!userId) return;
    setOcupados((s) => new Set(s).add(alvoId));
    const { error } = jaSegue
      ? await supabase.from("followers").delete().eq("seguidor_id", userId).eq("seguido_id", alvoId)
      : await supabase.from("followers").insert({ seguidor_id: userId, seguido_id: alvoId });
    setOcupados((s) => {
      const novo = new Set(s);
      novo.delete(alvoId);
      return novo;
    });
    if (error) {
      toast.error(
        jaSegue ? tr("Não deu pra deixar de seguir agora.") : tr("Não deu pra seguir agora."),
      );
      return;
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["meus-seguidos", userId] }),
      queryClient.invalidateQueries({ queryKey: ["segue", userId, alvoId] }),
      queryClient.invalidateQueries({ queryKey: ["rede-contagem", alvoId] }),
      queryClient.invalidateQueries({ queryKey: ["seguidores", userId] }),
      queryClient.invalidateQueries({ queryKey: ["rede", userId] }),
      queryClient.invalidateQueries({ queryKey: ["ranking"] }),
    ]);
  }

  const minhaPosicao = (lista.data ?? []).findIndex((j) => j.id === userId) + 1;
  const euApareco = minhaPosicao > 0;
  const liberado = perfil ? perfil.avaliacoes_recebidas >= MIN_AVALIACOES : false;

  // Premium: setinhas de subiu/caiu (comparando com a foto semanal) e o histórico da posição.
  // Geral e Cidade, sem Premium: pódio, a sua linha e o resto borrado.
  const disputa = !buscando && (aba === "geral" || aba === "cidade");
  const travado = disputa && !premium;
  // a foto semanal é do ranking por cartinha: subiu/caiu só aparece nele
  const comVariacao = disputa && premium && !porOverall && !filtrando;
  const semana = usePosicoesDaSemana(aba === "cidade" ? "cidade" : "geral", comVariacao);
  const historico = useHistoricoNoRanking(userId, disputa && premium);
  const variacaoDe = (id: string, posicao: number) => {
    if (!comVariacao) return undefined;
    const antes = semana.data?.get(id);
    return antes ? antes - posicao : null;
  };
  const jogadores = lista.data ?? [];
  const comPodio = !buscando && jogadores.length >= 3;
  const resto = comPodio ? jogadores.slice(3) : jogadores;
  const inicioDoResto = comPodio ? 4 : 1;
  const borrados = resto.filter((j) => j.id !== userId).slice(0, 5);

  const linha = (j: JogadorResumo, posicao: number | undefined) => (
    <div
      key={j.id}
      className={
        j.id === userId ? "rounded-2xl ring-2 ring-mint ring-offset-2 ring-offset-background" : ""
      }
    >
      <JogadorItem
        jogador={j}
        posicao={posicao}
        variacao={posicao ? variacaoDe(j.id, posicao) : undefined}
        seguindo={buscando ? (meusSeguidos.data?.has(j.id) ?? false) : undefined}
        ocupado={ocupados.has(j.id)}
        comXp={!porOverall}
        comNotas={porOverall}
        poucasNotas={porOverall && j.avaliacoes_recebidas < POUCAS_NOTAS}
        onAlternarSeguir={
          buscando ? () => alternarSeguir(j.id, meusSeguidos.data?.has(j.id) ?? false) : undefined
        }
      />
    </div>
  );

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-background">
      <TituloGrande titulo={tr("Ranking")}>
        {!naTurma && (
          <div className="relative">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-primary-foreground/55" />
            <Input
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              placeholder={tr("Buscar jogador pelo nome ou @nick")}
              className={CAMPO_NO_VERDE}
              aria-label={tr("Buscar por nome de exibição")}
            />
          </div>
        )}

        {!buscando && (
          <Segmentos colunas={4}>
            {(
              [
                ["cidade", tr("Cidade")],
                ["seguindo", tr("Seguindo")],
                ["geral", tr("Geral")],
                ["turma", tr("Turma")],
              ] as const
            ).map(([a, rotulo]) => (
              <Link
                key={a}
                to="/ranking"
                search={{ aba: a }}
                replace
                className={classeSegmento(aba === a)}
              >
                {rotulo}
              </Link>
            ))}
          </Segmentos>
        )}
      </TituloGrande>

      <main className="flex-1 space-y-2 px-4 py-4">
        {naTurma && userId ? (
          <RankingDeTurma
            userId={userId}
            turmaId={turmaDaUrl}
            onEscolher={(crewId) =>
              void navigate({
                to: "/ranking",
                search: { aba: "turma", turma: crewId },
                replace: true,
              })
            }
          />
        ) : (
          <>
            {aba === "cidade" && cidade && !buscando && (
              <div className="flex items-center justify-between gap-3 px-1">
                <p className="min-w-0 truncate text-xs font-semibold text-muted-foreground">
                  {tr("{{turmas}} de {{cidade}}", {
                    turmas: vendoTurmas ? tr("Turmas") : tr("Jogadores"),
                    cidade,
                  })}
                </p>
                <div className="flex shrink-0 gap-1 rounded-full bg-secondary p-0.5">
                  {(
                    [
                      [undefined, tr("Jogadores")],
                      ["turmas", tr("Turmas")],
                    ] as const
                  ).map(([valor, rotulo]) => (
                    <Link
                      key={rotulo}
                      to="/ranking"
                      search={{ aba: "cidade", ...(valor ? { ver: valor } : {}) }}
                      replace
                      className={
                        ver === valor
                          ? "rounded-full bg-card px-3 py-1 text-xs font-bold text-foreground shadow-sm"
                          : "rounded-full px-3 py-1 text-xs font-semibold text-muted-foreground"
                      }
                    >
                      {rotulo}
                    </Link>
                  ))}
                </div>
              </div>
            )}
            {vendoTurmas && cidade && <RankingDeTurmasDaCidade cidade={cidade} />}
            {!vendoTurmas && (
              <>
                {!buscando && (
                  <div data-tour="ranking-ordem">
                    <OrdemDoRanking
                      ordem={ordem}
                      posicoes={posicoes}
                      onMudar={(o, novas) =>
                        void navigate({
                          to: "/ranking",
                          search: {
                            aba,
                            ...(ver ? { ver } : {}),
                            ...(o === "overall" ? { ordem: "overall" as const } : {}),
                            ...(novas.length ? { pos: novas.join(",") } : {}),
                          },
                          replace: true,
                        })
                      }
                    />
                  </div>
                )}
                {!buscando && !liberado && (
                  <p className="rounded-2xl bg-mint-soft p-3 text-xs font-medium text-primary">
                    {tr(
                      "Faltam {{avaliacoes_recebidas}} avaliações pós-pelada pra você aparecer no ranking.",
                      {
                        avaliacoes_recebidas: avaliacoesFaltando(perfil?.avaliacoes_recebidas ?? 0),
                      },
                    )}
                  </p>
                )}
                {!buscando && liberado && !euApareco && aba === "cidade" && !cidade && (
                  <p className="rounded-2xl bg-mint-soft p-3 text-xs font-medium text-primary">
                    {tr("Complete sua cidade no perfil pra ver seu ranking local.")}
                  </p>
                )}

                {lista.isLoading ? (
                  <>
                    <Skeleton className="h-16 w-full rounded-2xl" />
                    <Skeleton className="h-16 w-full rounded-2xl" />
                    <Skeleton className="h-16 w-full rounded-2xl" />
                  </>
                ) : (lista.data ?? []).length === 0 ? (
                  <div className="space-y-3 pt-10 text-center">
                    <p className="text-sm text-muted-foreground">
                      {buscando
                        ? tr("Nenhum jogador encontrado com esse nome.")
                        : filtrando
                          ? tr("Ninguém no ranking com a posição {{posicoes}} por aqui ainda.", {
                              posicoes: posicoes.map(siglaDaPosicao).join(", "),
                            })
                          : aba === "seguindo"
                            ? tr("Ninguém que você segue tem ranking ainda.")
                            : tr("Ainda não tem ninguém no ranking por aqui.")}
                    </p>
                    {!buscando && aba === "seguindo" && (
                      <p className="text-xs text-muted-foreground">
                        {tr("Busca pelo nome de um jogador aí em cima pra começar a seguir.")}
                      </p>
                    )}
                  </div>
                ) : buscando ? (
                  jogadores.map((j) => linha(j, undefined))
                ) : (
                  <>
                    {comPodio && (
                      <PodioDoRanking jogadores={jogadores.slice(0, 3)} userId={userId} />
                    )}
                    {travado ? (
                      <>
                        {minhaPosicao > 3 && linha(jogadores[minhaPosicao - 1]!, minhaPosicao)}
                        {borrados.length > 0 && (
                          <div className="relative">
                            <div
                              aria-hidden
                              className="pointer-events-none space-y-2 blur-[6px] select-none"
                            >
                              {borrados.map((j) => (
                                <JogadorItem key={j.id} jogador={j} posicao={0} />
                              ))}
                            </div>
                            <div className="absolute inset-0 flex items-center justify-center">
                              <button
                                type="button"
                                onClick={() => setConvite(tr("Ranking completo"))}
                                className="flex flex-col items-center gap-1 rounded-2xl bg-card/95 px-5 py-4 text-center shadow-[var(--shadow-card)]"
                              >
                                <Lock className="size-5 text-tier-ouro" />
                                <span className="text-sm font-extrabold text-foreground">
                                  {tr("Ver ranking completo")}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {tr("{{resto}} {{jogador}} depois do top 3 · Premium", {
                                    resto: resto.length,
                                    jogador: resto.length === 1 ? tr("jogador") : tr("jogadores"),
                                  })}
                                </span>
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      resto.map((j, i) => linha(j, inicioDoResto + i))
                    )}
                  </>
                )}

                {!buscando &&
                  aba === "seguindo" &&
                  jogadores.length === 1 &&
                  jogadores[0]?.id === userId && (
                    <p className="pt-2 text-center text-xs text-muted-foreground">
                      {tr(
                        "Busca pelo nome de um jogador aí em cima pra seguir e se comparar com ele.",
                      )}
                    </p>
                  )}

                {euApareco && disputa && (
                  <div className="sticky bottom-[calc(5rem+var(--sa-bottom))] z-10 pt-2">
                    <div className="flex items-center gap-3 rounded-2xl bg-primary px-4 py-3 text-primary-foreground shadow-lg">
                      <span className="text-2xl font-black tabular-nums">{minhaPosicao}º</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold">
                          {tr("Você está em {{minhaPosicao}}º", { minhaPosicao })}
                        </span>
                        {porOverall || filtrando ? (
                          // a foto semanal é do ranking completo por cartinha: aqui não tem subiu/caiu
                          <span className="block truncate text-xs text-mint">
                            {filtrando
                              ? tr("Entre {{posicoes}}{{por}}", {
                                  posicoes: posicoes.map(siglaDaPosicao).join(", "),
                                  por: porOverall ? tr(", por overall") : "",
                                })
                              : tr("No ranking por overall")}
                          </span>
                        ) : premium ? (
                          <span className="block truncate text-xs text-mint">
                            {(() => {
                              const v = variacaoDe(userId!, minhaPosicao);
                              const semanas = (historico.data ?? [])
                                .map((h) => (aba === "cidade" ? h.posicao_cidade : h.posicao_geral))
                                .filter((p): p is number => p != null);
                              const texto =
                                v == null || v === 0
                                  ? tr("Mesma posição da semana passada")
                                  : v > 0
                                    ? tr("Subiu {{v}} desde a semana passada", { v })
                                    : tr("Caiu {{valor}} desde a semana passada", { valor: -v });
                              return semanas.length > 1
                                ? `${texto} · ${semanas.map((p) => `${p}º`).join(" → ")}`
                                : texto;
                            })()}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConvite(tr("Subiu ou caiu"))}
                            className="flex items-center gap-1 text-xs text-mint"
                          >
                            <Lock className="size-3 text-tier-ouro" />{" "}
                            {tr("Veja se subiu ou caiu na semana")}
                          </button>
                        )}
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </main>

      {convite && <FolhaPremium recurso={convite} onFechar={() => setConvite(null)} />}
      <PuxarParaAtualizar />
      <BottomNav />
    </div>
  );
}

/**
 * "Ordenar por: Cartinha | Overall", com a explicação de por que um 90 pode ficar atrás de um
 * 70 (a cartinha também pede XP) e a tabela do que cada tier pede.
 */
function OrdemDoRanking({
  ordem,
  posicoes,
  onMudar,
}: {
  ordem: Ordem;
  /** posições escolhidas no filtro (vazio = todas) */
  posicoes: string[];
  onMudar: (ordem: Ordem, posicoes: string[]) => void;
}) {
  const alternar = (sigla: string) =>
    onMudar(
      ordem,
      posicoes.includes(sigla)
        ? posicoes.filter((p) => p !== sigla)
        : SIGLAS.filter((s) => s === sigla || posicoes.includes(s)),
    );
  return (
    <div className="space-y-2 rounded-2xl bg-card p-3 shadow-[var(--shadow-card)]">
      <div className="flex items-center gap-2">
        <span className="text-xs font-semibold text-muted-foreground">{tr("Ordenar por")}</span>
        <div className="flex flex-1 gap-1 rounded-full bg-secondary p-0.5">
          {(
            [
              ["cartinha", tr("Cartinha")],
              ["overall", tr("Overall")],
            ] as const
          ).map(([valor, rotulo]) => (
            <button
              key={valor}
              type="button"
              aria-pressed={ordem === valor}
              onClick={() => onMudar(valor, posicoes)}
              className={cn(
                "flex-1 rounded-full py-1 text-xs",
                ordem === valor
                  ? "bg-card font-bold text-foreground shadow-sm"
                  : "font-semibold text-muted-foreground",
              )}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </div>
      {/* filtro por posição: dá pra escolher mais de uma (ex.: só goleiros, ou zagueiros e laterais) */}
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-xs font-semibold text-muted-foreground">
          {tr("Posição")}
        </span>
        <div className="-mr-1 flex flex-1 gap-1 overflow-x-auto pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            aria-pressed={posicoes.length === 0}
            onClick={() => onMudar(ordem, [])}
            className={cn(
              "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold",
              posicoes.length === 0
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-muted-foreground",
            )}
          >
            {tr("Todas")}
          </button>
          {POSICOES_DO_FILTRO.map(([sigla, nome]) => (
            <button
              key={sigla}
              type="button"
              title={tr(nome)}
              aria-label={tr(nome)}
              aria-pressed={posicoes.includes(sigla)}
              onClick={() => alternar(sigla)}
              className={cn(
                "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold",
                posicoes.includes(sigla)
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground",
              )}
            >
              {siglaDaPosicao(sigla)}
            </button>
          ))}
        </div>
      </div>
      <p className="text-[11px] leading-snug text-muted-foreground">
        {ordem === "cartinha"
          ? tr(
              "A cartinha sobe com overall e XP juntos: jogando e sendo avaliado. Por isso um 90 com pouco XP pode ficar atrás de um 70 que já subiu de cartinha. Mesma cartinha: mais XP na frente.",
            )
          : tr(
              "Pela nota (overall), da maior pra menor, pesando quantas notas a pessoa já recebeu: quem foi bem em poucas peladas (etiqueta “poucas notas”) fica perto da média até jogar mais. A nota na carta é sempre a real.",
            )}
      </p>
      {ordem === "cartinha" && (
        <details>
          <summary className="cursor-pointer list-none text-[11px] font-bold text-primary [&::-webkit-details-marker]:hidden">
            {tr("Como a cartinha sobe?")}
          </summary>
          <table className="mt-2 w-full text-[11px]">
            <thead>
              <tr className="text-muted-foreground">
                <th className="py-1 text-left font-semibold">{tr("Cartinha")}</th>
                <th className="py-1 text-center font-semibold">{tr("Overall")}</th>
                <th className="py-1 text-right font-semibold">XP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {TIERS.map((t) => (
                <tr key={t.nome}>
                  <td className="py-1 font-bold text-foreground">{tr(t.nome)}</td>
                  <td className="py-1 text-center tabular-nums">
                    {t.overallMinimo > 0 ? `${t.overallMinimo}+` : "–"}
                  </td>
                  <td className="py-1 text-right tabular-nums">
                    {t.xpMinimo > 0 ? `${t.xpMinimo.toLocaleString(localeAtual())}+` : "–"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-[10px] text-muted-foreground">
            {tr(
              "XP vem de cada pelada jogada, das notas recebidas e de ser MVP. Precisa dos dois: overall e XP.",
            )}
          </p>
        </details>
      )}
    </div>
  );
}
