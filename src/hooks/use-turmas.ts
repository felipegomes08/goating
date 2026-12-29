import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { localeAtual } from "@/lib/formato";
import { tr } from "@/lib/idioma";

/** Turmas em que o usuário está (como dono ou jogador), com o resumo do mês. */
export function useMinhasTurmas(userId: string | null) {
  return useQuery({
    queryKey: ["minhas-turmas-resumo", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("minhas_turmas");
      if (error) throw error;
      // escudo e capa vêm direto da turma (a função do resumo não devolve as fotos)
      const { data: fotos } = data.length
        ? await supabase
            .from("crews")
            .select("id, escudo_url, capa_url, nota, avaliacoes")
            .in(
              "id",
              data.map((t) => t.crew_id),
            )
        : { data: [] };
      return data.map((t) => {
        const foto = (fotos ?? []).find((f) => f.id === t.crew_id);
        return {
          ...t,
          escudo_url: foto?.escudo_url ?? null,
          capa_url: foto?.capa_url ?? null,
          nota: foto?.nota ?? null,
          avaliacoes: foto?.avaliacoes ?? 0,
        };
      });
    },
  });
}

export type TurmaResumo = NonNullable<ReturnType<typeof useMinhasTurmas>["data"]>[number];

export type Periodo = "mes" | "ano" | "tudo";

export const PERIODOS: { id: Periodo; rotulo: string }[] = [
  { id: "mes", rotulo: "Mês" },
  { id: "ano", rotulo: "Ano" },
  { id: "tudo", rotulo: "Tudo" },
];

const dia = (d: Date) => d.toLocaleDateString("sv-SE");

/**
 * Datas do período. `voltar` conta pra trás a partir do atual: 0 = este mês/ano, 1 = o anterior...
 * `ate` só vem nos períodos passados (o atual vai até hoje).
 */
export function intervaloDoPeriodo(periodo: Periodo, voltar = 0) {
  if (periodo === "tudo") return { desde: null, ate: null };
  const hoje = new Date();
  if (periodo === "mes") {
    const inicio = new Date(hoje.getFullYear(), hoje.getMonth() - voltar, 1);
    const fim = new Date(inicio.getFullYear(), inicio.getMonth() + 1, 0);
    return { desde: dia(inicio), ate: voltar > 0 ? dia(fim) : null };
  }
  const ano = hoje.getFullYear() - voltar;
  return { desde: `${ano}-01-01`, ate: voltar > 0 ? `${ano}-12-31` : null };
}

/** "outubro de 2026", "2026" ou "desde o começo" */
export function rotuloDoPeriodo(periodo: Periodo, voltar = 0) {
  if (periodo === "tudo") return tr("desde o começo");
  const hoje = new Date();
  if (periodo === "ano") return String(hoje.getFullYear() - voltar);
  return new Date(hoje.getFullYear(), hoje.getMonth() - voltar, 1).toLocaleDateString(
    localeAtual(),
    {
      month: "long",
      year: "numeric",
    },
  );
}

type LinhaDoCrewStats = { jogos: number; vitorias: number; empates: number; gols: number };

const comMedias = <T extends LinhaDoCrewStats>(l: T) => ({
  ...l,
  // 3 pontos por vitória, 1 por empate, sobre o máximo possível
  aproveitamento:
    l.jogos > 0 ? Math.round(((l.vitorias * 3 + l.empates) / (l.jogos * 3)) * 100) : 0,
  media: l.jogos > 0 ? l.gols / l.jogos : 0,
});

/**
 * Ranking da turma no período antes da última pelada com placar (pra setinha de subiu/caiu).
 * Nulo quando não tem pelada anterior no período pra comparar.
 */
export function useRankingAntesDaUltima(crewId: string | null, periodo: Periodo, ligado = true) {
  return useQuery({
    queryKey: ["turma-ranking-anterior", crewId, periodo],
    enabled: !!crewId && ligado,
    queryFn: async () => {
      const { desde } = intervaloDoPeriodo(periodo);
      const { data: ultima, error: erroUltima } = await supabase
        .from("matches")
        .select("data")
        .eq("crew_id", crewId!)
        .not("placar_finalizado_em", "is", null)
        .order("data", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (erroUltima) throw erroUltima;
      if (!ultima) return null;
      const vespera = new Date(`${ultima.data}T12:00:00`);
      vespera.setDate(vespera.getDate() - 1);
      const ate = vespera.toLocaleDateString("sv-SE");
      if (desde && ate < desde) return null;
      const { data, error } = await supabase.rpc("crew_stats", {
        p_crew_id: crewId!,
        p_ate: ate,
        ...(desde ? { p_desde: desde } : {}),
      });
      if (error) throw error;
      return data.length ? data.map(comMedias) : null;
    },
  });
}

/**
 * Números de cada jogador da turma no período, já com média de gols e aproveitamento.
 * `voltar` escolhe um mês/ano passado (veja intervaloDoPeriodo).
 */
export function useRankingDaTurma(
  crewId: string | null,
  periodo: Periodo,
  ligado = true,
  voltar = 0,
) {
  return useQuery({
    queryKey: ["turma-ranking", crewId, periodo, voltar],
    enabled: !!crewId && ligado,
    queryFn: async () => {
      const { desde, ate } = intervaloDoPeriodo(periodo, voltar);
      const { data, error } = await supabase.rpc("crew_stats", {
        p_crew_id: crewId!,
        ...(desde ? { p_desde: desde } : {}),
        ...(ate ? { p_ate: ate } : {}),
      });
      if (error) throw error;
      return data.map(comMedias);
    },
  });
}

/**
 * Goleiros da turma no período: jogos no gol, gols sofridos e a média por jogo. Ordem: menor
 * média primeiro; quem jogou menos que metade das peladas do período (`poucosJogos`) vai pro fim.
 */
export function useGoleirosDaTurma(
  crewId: string | null,
  periodo: Periodo,
  ligado = true,
  voltar = 0,
) {
  return useQuery({
    queryKey: ["turma-goleiros", crewId, periodo, voltar],
    enabled: !!crewId && ligado,
    queryFn: () => {
      const { desde, ate } = intervaloDoPeriodo(periodo, voltar);
      return buscarGoleiros(crewId!, desde, ate);
    },
  });
}

/** Goleiros da turma entre duas datas (vazio = sem limite), já com a média e o "poucos jogos". */
export async function buscarGoleiros(crewId: string, desde: string | null, ate: string | null) {
  const { data, error } = await supabase.rpc("crew_goleiros", {
    p_crew_id: crewId,
    ...(desde ? { p_desde: desde } : {}),
    ...(ate ? { p_ate: ate } : {}),
  });
  if (error) throw error;
  return data
    .map((l) => ({
      ...l,
      media: l.jogos > 0 ? l.sofridos / l.jogos : 0,
      poucosJogos: l.peladas * 2 < l.peladas_no_periodo,
    }))
    .sort(
      (a, b) =>
        Number(a.poucosJogos) - Number(b.poucosJogos) ||
        a.media - b.media ||
        b.jogos - a.jogos ||
        a.nome.localeCompare(b.nome),
    );
}

/** Goleiros de uma liga: as peladas da turma entre o início e o fim dela. */
export function useGoleirosDaLiga(
  liga: { id: string; crew_id: string; inicio: string; fim: string } | null,
  ligado = true,
) {
  return useQuery({
    queryKey: ["liga-goleiros", liga?.id],
    enabled: !!liga && ligado,
    queryFn: () => buscarGoleiros(liga!.crew_id, liga!.inicio, liga!.fim),
  });
}

export type LinhaGoleiro = NonNullable<ReturnType<typeof useGoleirosDaTurma>["data"]>[number];

export type SeguidoNaTurma = { nome: string; fotoUrl: string | null };

/**
 * Turmas ativas da cidade em que eu não estou (pelada nos últimos 14 dias, marcada pra frente ou
 * turma nova), com quem eu sigo em cada uma e as fotos já assinadas.
 */
export function useTurmasDaCidade(cidade: string | null | undefined, userId: string | null) {
  return useQuery({
    queryKey: ["turmas-da-cidade", cidade, userId],
    enabled: !!cidade && !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("turmas_da_cidade", { p_cidade: cidade! });
      if (error) throw error;
      const linhas = data.map((t) => ({
        ...t,
        seguidos: (Array.isArray(t.seguidos) ? t.seguidos : []) as {
          nome: string;
          foto_url: string | null;
        }[],
      }));
      const caminhos = [
        ...new Set(
          linhas.flatMap((t) => t.seguidos.flatMap((s) => (s.foto_url ? [s.foto_url] : []))),
        ),
      ];
      const { data: assinadas } = caminhos.length
        ? await supabase.storage.from("avatars").createSignedUrls(caminhos, 3600)
        : { data: [] as { path: string | null; signedUrl: string }[] };
      const fotoDe = (caminho: string | null) =>
        caminho ? ((assinadas ?? []).find((a) => a.path === caminho)?.signedUrl ?? null) : null;
      return linhas.map((t) => ({
        ...t,
        seguidos: t.seguidos.map((s): SeguidoNaTurma => ({
          nome: s.nome,
          fotoUrl: fotoDe(s.foto_url),
        })),
      }));
    },
  });
}

export type TurmaDaCidade = NonNullable<ReturnType<typeof useTurmasDaCidade>["data"]>[number];
