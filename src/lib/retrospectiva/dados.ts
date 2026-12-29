import { supabase } from "@/integrations/supabase/client";
import { localeAtual } from "@/lib/formato";
import { tr } from "@/lib/idioma";

/** Uma pelada com placar finalizado já basta: quem jogou pouco também vê (e fica com vontade de mais). */
export const MINIMO_DE_PELADAS = 1;

/** Em janeiro ainda mostra a temporada que acabou; no resto do ano, a do ano corrente. */
export function temporadaAtual(hoje = new Date()) {
  return hoje.getMonth() === 0 ? hoje.getFullYear() - 1 : hoje.getFullYear();
}

/** O card da retrospectiva aparece no feed de 15/12 a 31/01. */
export function epocaDeRetrospectiva(hoje = new Date()) {
  const mes = hoje.getMonth();
  return (mes === 11 && hoje.getDate() >= 15) || mes === 0;
}

export type DiaMarcante = { data: string; total: number };

export type Temporada = {
  ano: number;
  nome: string;
  fotoCaminho: string | null;
  tier: string | null;
  peladas: number;
  turmas: number;
  jogos: number;
  gols: number;
  /** o dia com mais gols (null se nunca marcou) */
  melhorDiaDeGols: DiaMarcante | null;
  /** peladas com 3 gols ou mais */
  hatTricks: number;
  assistencias: number;
  melhorDiaDeAssistencias: DiaMarcante | null;
  defesas: number;
  vitorias: number;
  empates: number;
  derrotas: number;
  /** % de pontos ganhos nos jogos (vitória 3, empate 1), 0 a 100 */
  aproveitamento: number;
  mvps: number;
  turmaDoCoracao: { nome: string; peladas: number; diaDaSemana: string | null } | null;
  conquistas: number;
  destaques: number;
};

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

type LinhaDoAno = {
  match_id: string;
  gols: number;
  assistencias: number;
  defesas: number;
  jogos: number;
  vitorias: number;
  empates: number;
  derrotas: number;
  matches: { data: string; crew_id: string | null; mvp_id: string | null };
};

function melhorDia(linhas: LinhaDoAno[], campo: "gols" | "assistencias"): DiaMarcante | null {
  let melhor: DiaMarcante | null = null;
  for (const l of linhas) {
    if (l[campo] > 0 && (!melhor || l[campo] > melhor.total))
      melhor = { data: l.matches.data, total: l[campo] };
  }
  return melhor;
}

/**
 * Tudo que o jogador fez no ano, somando as peladas com placar finalizado de todas as turmas.
 * Só lê o que ele já pode ver no app (as próprias linhas do placar, as próprias conquistas).
 */
export async function carregarTemporada(userId: string, ano: number): Promise<Temporada> {
  const inicio = `${ano}-01-01`;
  const fim = `${ano}-12-31`;

  const [perfilRes, cadastrosRes, conquistasRes, destaquesRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("nome_exibicao, foto_url, tier_reconhecido")
      .eq("id", userId)
      .maybeSingle(),
    supabase.from("crew_members").select("id, crew_id, crews(nome)").eq("user_id", userId),
    supabase
      .from("conquistas")
      .select("codigo", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("ganha_em", inicio)
      .lte("ganha_em", `${fim}T23:59:59`),
    supabase
      .from("destaques")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("criado_em", inicio)
      .lte("criado_em", `${fim}T23:59:59`),
  ]);
  if (perfilRes.error) throw perfilRes.error;
  if (cadastrosRes.error) throw cadastrosRes.error;

  const cadastros = cadastrosRes.data;
  let linhas: LinhaDoAno[] = [];
  if (cadastros.length > 0) {
    const { data, error } = await supabase
      .from("match_players")
      .select(
        "match_id, gols, assistencias, defesas, jogos, vitorias, empates, derrotas, matches!inner(data, crew_id, mvp_id, placar_finalizado_em)",
      )
      .in(
        "member_id",
        cadastros.map((c) => c.id),
      )
      .gte("matches.data", inicio)
      .lte("matches.data", fim)
      .not("matches.placar_finalizado_em", "is", null);
    if (error) throw error;
    linhas = data as LinhaDoAno[];
  }

  // a mesma pelada não conta duas vezes (o jogador pode estar em duas linhas por engano)
  const porPelada = new Map<string, LinhaDoAno>();
  for (const l of linhas) if (!porPelada.has(l.match_id)) porPelada.set(l.match_id, l);
  const doAno = [...porPelada.values()];

  const somar = (
    campo: "gols" | "assistencias" | "defesas" | "jogos" | "vitorias" | "empates" | "derrotas",
  ) => doAno.reduce((t, l) => t + l[campo], 0);
  const jogos = somar("jogos");
  const vitorias = somar("vitorias");
  const empates = somar("empates");
  const derrotas = somar("derrotas");

  // turma do coração: onde mais jogou, e o dia da semana mais comum lá
  const porTurma = new Map<string, LinhaDoAno[]>();
  for (const l of doAno) {
    const crew = l.matches.crew_id;
    if (!crew) continue;
    porTurma.set(crew, [...(porTurma.get(crew) ?? []), l]);
  }
  let turmaDoCoracao: Temporada["turmaDoCoracao"] = null;
  const maisJogada = [...porTurma.entries()].sort((a, b) => b[1].length - a[1].length)[0];
  if (maisJogada) {
    const [crewId, peladasDaTurma] = maisJogada;
    const contagem = new Array<number>(7).fill(0);
    for (const l of peladasDaTurma) contagem[new Date(`${l.matches.data}T12:00:00`).getDay()]! += 1;
    const maior = Math.max(...contagem);
    const nome = cadastros.find((c) => c.crew_id === crewId)?.crews?.nome ?? tr("Sua turma");
    turmaDoCoracao = {
      nome,
      peladas: peladasDaTurma.length,
      diaDaSemana: maior >= 2 ? (DIAS[contagem.indexOf(maior)] ?? null) : null,
    };
  }

  return {
    ano,
    nome: perfilRes.data?.nome_exibicao ?? tr("Jogador"),
    fotoCaminho: perfilRes.data?.foto_url ?? null,
    tier: perfilRes.data?.tier_reconhecido ?? null,
    peladas: doAno.length,
    turmas: new Set(doAno.map((l) => l.matches.crew_id).filter(Boolean)).size,
    jogos,
    gols: somar("gols"),
    melhorDiaDeGols: melhorDia(doAno, "gols"),
    hatTricks: doAno.filter((l) => l.gols >= 3).length,
    assistencias: somar("assistencias"),
    melhorDiaDeAssistencias: melhorDia(doAno, "assistencias"),
    defesas: somar("defesas"),
    vitorias,
    empates,
    derrotas,
    aproveitamento: jogos > 0 ? Math.round(((vitorias * 3 + empates) / (jogos * 3)) * 100) : 0,
    mvps: doAno.filter((l) => l.matches.mvp_id === userId).length,
    turmaDoCoracao,
    conquistas: conquistasRes.count ?? 0,
    destaques: destaquesRes.count ?? 0,
  };
}

/** "12 de novembro" */
export const diaPorExtenso = (data: string) =>
  new Date(`${data}T12:00:00`).toLocaleDateString(localeAtual(), { day: "numeric", month: "long" });
