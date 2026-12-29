import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { compartilharTextoNoApp, noApp } from "@/lib/nativo";
import { overallLiberado } from "@/lib/tiers";
import { ESTRELAS_PADRAO, estrelasDoOverall } from "./sorteio";
import { tr } from "@/lib/idioma";

export type Pelada = Tables<"matches">;
export type Membro = Tables<"crew_members">;

export type JogadorDoDia = {
  memberId: string;
  userId: string | null;
  nome: string;
  posicao: string | null;
  estrelas: number;
  /** overall do Goating, só quando já está liberado (mínimo de avaliações) */
  overall: number | null;
  time: number | null;
  /** ninguém deu estrelas e não tem overall: entrou com as 3★ de padrão */
  notaPadrao?: boolean;
};

/** Overall pra usar no sorteio: nulo enquanto o jogador não tem avaliações suficientes. */
export function overallDoPerfil(
  perfil: { overall: number | string | null; avaliacoes_recebidas: number } | undefined,
) {
  const overall = Number(perfil?.overall);
  if (!perfil || !overallLiberado(perfil.avaliacoes_recebidas) || !(overall > 0)) return null;
  return Math.round(overall);
}

type PerfilResumo = {
  id: string;
  nome_exibicao: string;
  posicao_preferida: string | null;
  overall: number | string | null;
  avaliacoes_recebidas: number;
};

function paraJogador(
  membro: Membro,
  perfil: PerfilResumo | undefined,
  time: number | null,
): JogadorDoDia {
  const estrelas =
    membro.estrelas ?? estrelasDoOverall(perfil?.overall, perfil?.avaliacoes_recebidas);
  return {
    memberId: membro.id,
    userId: membro.user_id,
    nome: membro.nome,
    posicao: membro.posicao ?? perfil?.posicao_preferida ?? null,
    estrelas: estrelas ?? ESTRELAS_PADRAO,
    overall: overallDoPerfil(perfil),
    time,
    notaPadrao: estrelas === null,
  };
}

/** Organizador da pelada, ou dono/administrador da turma dela. */
export async function podeGerirPelada(
  pelada: Pick<Pelada, "id" | "organizador_id">,
  userId: string,
) {
  if (pelada.organizador_id === userId) return true;
  const { data } = await supabase.rpc("gere_pelada", { p_match_id: pelada.id });
  return data === true;
}

/** Pelada antiga (sem turma) ganha uma turma com o nome dela na primeira vez que monta os times. */
async function garantirTurma(pelada: Pelada) {
  if (pelada.crew_id) return pelada.crew_id;
  const { data: turma, error } = await supabase
    .from("crews")
    .insert({ dono_id: pelada.organizador_id, nome: pelada.titulo })
    .select("id")
    .single();
  if (error) throw error;
  const { error: erroVinculo } = await supabase
    .from("matches")
    .update({ crew_id: turma.id })
    .eq("id", pelada.id);
  if (erroVinculo) throw erroVinculo;
  return turma.id;
}

/**
 * Tudo que a tela de times precisa. Na primeira visita já traz os confirmados
 * da pelada pro elenco do dia.
 */
export async function prepararTimes(matchId: string, userId: string) {
  const { data: pelada, error } = await supabase
    .from("matches")
    .select("*")
    .eq("id", matchId)
    .maybeSingle();
  if (error) throw error;
  if (!pelada) return null;
  if (!(await podeGerirPelada(pelada, userId))) return { pelada, souOrganizador: false as const };

  const crewId = await garantirTurma(pelada);

  const [membrosRes, confirmadosRes, elencoRes] = await Promise.all([
    supabase.from("crew_members").select("*").eq("crew_id", crewId),
    supabase
      .from("match_participants")
      .select("user_id")
      .eq("match_id", matchId)
      .eq("status", "aprovado"),
    supabase.from("match_players").select("member_id, time").eq("match_id", matchId).order("ordem"),
  ]);
  if (membrosRes.error) throw membrosRes.error;
  if (confirmadosRes.error) throw confirmadosRes.error;
  if (elencoRes.error) throw elencoRes.error;

  let membros = membrosRes.data;
  let elenco = elencoRes.data;
  const confirmados = confirmadosRes.data.map((c) => c.user_id);

  const idsPerfis = [
    ...new Set([...confirmados, ...membros.flatMap((m) => (m.user_id ? [m.user_id] : []))]),
  ];
  const { data: perfis } = idsPerfis.length
    ? await supabase
        .from("profiles")
        .select("id, nome_exibicao, posicao_preferida, overall, avaliacoes_recebidas")
        .in("id", idsPerfis)
    : { data: [] as PerfilResumo[] };
  const perfilDe = (id: string | null) => (perfis ?? []).find((p) => p.id === id);

  // Confirmado que ainda não é da turma entra nela.
  const novos = confirmados.filter((uid) => !membros.some((m) => m.user_id === uid));
  if (novos.length > 0) {
    const { data: criados, error: erroMembros } = await supabase
      .from("crew_members")
      .insert(
        novos.map((uid) => ({
          crew_id: crewId,
          user_id: uid,
          nome: perfilDe(uid)?.nome_exibicao ?? tr("Jogador"),
        })),
      )
      .select("*");
    if (erroMembros) throw erroMembros;
    membros = [...membros, ...criados];
  }

  // Quem confirmou pelo app entra no elenco do dia sozinho, mesmo que a lista já tenha
  // começado (gente confirma depois que o organizador colou a lista do grupo). Quem
  // avisou que não vai sai pelo "tirar da pelada", que tira a presença junto.
  const membrosConfirmados = membros.filter((m) => m.user_id && confirmados.includes(m.user_id));
  const faltando = membrosConfirmados.filter((m) => !elenco.some((l) => l.member_id === m.id));
  if (faltando.length > 0) {
    const linhas = faltando.map((m) => ({ match_id: matchId, member_id: m.id }));
    const { error: erroElenco } = await supabase.from("match_players").insert(linhas);
    if (erroElenco) throw erroElenco;
    elenco = [...elenco, ...linhas.map((l) => ({ member_id: l.member_id, time: null }))];
  }

  const jogadores = elenco.flatMap((linha) => {
    const membro = membros.find((m) => m.id === linha.member_id);
    return membro ? [paraJogador(membro, perfilDe(membro.user_id), linha.time)] : [];
  });
  const confirmadosFora = membrosConfirmados
    .filter((m) => !elenco.some((l) => l.member_id === m.id))
    .map((m) => paraJogador(m, perfilDe(m.user_id), null));

  return {
    pelada: { ...pelada, crew_id: crewId },
    souOrganizador: true as const,
    membros,
    jogadores,
    confirmadosFora,
  };
}

/** Elenco do dia com nome, pra tela do placar e do resumo. */
export async function carregarElenco(matchId: string) {
  const { data, error } = await supabase
    .from("match_players")
    .select(
      "member_id, time, gols, jogos, vitorias, empates, derrotas, assistencias, defesas, amarelos, azuis, vermelhos, crew_members(nome, user_id, posicao, profiles(posicao_preferida))",
    )
    .eq("match_id", matchId)
    // a ordem que o organizador arrumou na tela de times
    .order("ordem");
  if (error) throw error;
  return data.map((l) => ({
    memberId: l.member_id,
    time: l.time,
    gols: l.gols,
    jogos: l.jogos,
    vitorias: l.vitorias,
    empates: l.empates,
    derrotas: l.derrotas,
    assistencias: l.assistencias,
    defesas: l.defesas,
    amarelos: l.amarelos,
    azuis: l.azuis,
    vermelhos: l.vermelhos,
    nome: l.crew_members?.nome ?? tr("Jogador"),
    userId: l.crew_members?.user_id ?? null,
    /** posição na turma: o jogador "GOL" de cada lado vira o goleiro do jogo */
    // a mesma regra da tela de times: a da turma, senão a preferida do perfil
    posicao: l.crew_members?.posicao ?? l.crew_members?.profiles?.posicao_preferida ?? null,
  }));
}

export type LinhaElenco = Awaited<ReturnType<typeof carregarElenco>>[number];

export function textoDosTimes(
  titulo: string,
  nomes: string[],
  times: { nome: string }[][],
  extras: { goleiros?: string[]; espera?: string[] } = {},
) {
  const lista = (nomesDoBloco: string[]) => nomesDoBloco.map((n) => `• ${n}`).join("\n");
  const blocos = times
    .map((jogadores, i) =>
      jogadores.length
        ? `*${nomes[i] ?? tr("Time {{n}}", { n: i + 1 })}*\n${lista(jogadores.map((j) => j.nome))}`
        : "",
    )
    .filter(Boolean);
  if (extras.goleiros?.length)
    blocos.push(
      tr("*🧤 Goleiros (pegam pra todos)*\n{{goleiros}}", { goleiros: lista(extras.goleiros) }),
    );
  if (extras.espera?.length)
    blocos.push(tr("*Na espera*\n{{espera}}", { espera: lista(extras.espera) }));
  return `⚽ ${titulo}\n\n${blocos.join("\n\n")}`;
}

export async function compartilhar(texto: string) {
  if (noApp()) return compartilharTextoNoApp(texto);
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ text: texto });
      return "compartilhado" as const;
    } catch (erro) {
      if (erro instanceof DOMException && erro.name === "AbortError") return "cancelado" as const;
      // navegador recusou compartilhar: cai pro copiar
    }
  }
  await navigator.clipboard.writeText(texto);
  return "copiado" as const;
}
