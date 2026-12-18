import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  contarAvaliados,
  estaPendenteAvaliacao,
  type PeladaFeed,
} from "@/components/goating/match-card";

/** Quantos dias pra frente as peladas abertas da cidade aparecem no feed. */
export const DIAS_NO_FEED = 7;

/** Quantas peladas finalizadas (as mais recentes) a aba "Finalizadas" carrega. */
const FINALIZADAS_NO_FEED = 20;

/** Data no fuso do aparelho (AAAA-MM-DD). toISOString usaria UTC e viraria o dia às 21h no Brasil. */
export function dataLocal(daquiADias = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daquiADias);
  return d.toLocaleDateString("sv-SE");
}

const CAMPOS =
  "id, titulo, data, horario, horario_fim, local, cidade, quantidade_vagas, tipo, status, organizador_id, mvp_id, finalizada_em, avaliacao_ate, crew_id";

type Linha = {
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
  mvp_id: string | null;
  finalizada_em: string | null;
  avaliacao_ate: string | null;
  crew_id: string | null;
};

/**
 * Pelada recorrente vira uma só: fica a próxima data de cada série
 * (mesmo organizador, turma, título e horário). A lista precisa vir em ordem de data.
 */
function soProximaDeCadaSerie(peladas: PeladaFeed[]) {
  const vistas = new Set<string>();
  return peladas.filter((p) => {
    const serie = [
      p.organizador_id,
      p.crew_id ?? "",
      p.titulo.trim().toLowerCase(),
      p.horario,
    ].join("|");
    if (vistas.has(serie)) return false;
    vistas.add(serie);
    return true;
  });
}

const porData = (a: PeladaFeed, b: PeladaFeed) =>
  `${a.data}${a.horario}`.localeCompare(`${b.data}${b.horario}`);

/**
 * Tudo que o feed mostra, numa consulta só:
 * - próximas: as minhas (organizo ou confirmei) + as abertas da minha cidade na semana;
 * - finalizadas: só as minhas, com as que ainda esperam minha avaliação primeiro;
 * - `visitando` outra cidade: as finalizadas são as últimas de lá (de qualquer um), e não as minhas.
 */
export function useFeed(userId: string | null, cidade: string | null, visitando = false) {
  return useQuery({
    queryKey: ["feed", userId, cidade, visitando],
    enabled: !!userId,
    queryFn: async () => {
      const hoje = dataLocal();

      const { data: vinculos, error: erroVinculos } = await supabase
        .from("match_participants")
        .select("match_id, matches!inner(status, data)")
        .eq("user_id", userId!)
        .in("status", ["aprovado", "pendente"]);
      if (erroVinculos) throw erroVinculos;
      // quem joga há muito tempo tem centenas de peladas: das finalizadas só as últimas interessam
      const meus = (vinculos ?? []) as unknown as {
        match_id: string;
        matches: { status: string; data: string };
      }[];
      const encerrada = (status: string) => status === "finalizada" || status === "cancelada";
      const idsAbertas = meus.filter((v) => !encerrada(v.matches.status)).map((v) => v.match_id);
      const idsFinalizadas = meus
        .filter((v) => encerrada(v.matches.status))
        .sort((a, b) => b.matches.data.localeCompare(a.matches.data))
        .slice(0, FINALIZADAS_NO_FEED)
        .map((v) => v.match_id);
      const filtroMinhas = (ids: string[]) =>
        ids.length > 0
          ? `organizador_id.eq.${userId},id.in.(${ids.join(",")})`
          : `organizador_id.eq.${userId}`;

      const [abertasRes, finalizadasRes, cidadeRes, finalizadasDaCidadeRes] = await Promise.all([
        supabase
          .from("matches")
          .select(CAMPOS)
          .in("status", ["agendada", "em_andamento"])
          .or(filtroMinhas(idsAbertas)),
        supabase
          .from("matches")
          .select(CAMPOS)
          .in("status", ["finalizada", "cancelada"])
          .or(filtroMinhas(idsFinalizadas))
          .order("data", { ascending: false })
          .limit(FINALIZADAS_NO_FEED),
        cidade
          ? supabase
              .from("matches")
              .select(CAMPOS)
              .eq("status", "agendada")
              .eq("cidade", cidade)
              .gte("data", hoje)
              .lte("data", dataLocal(DIAS_NO_FEED))
              .order("data")
              .limit(100)
          : Promise.resolve({ data: [] as Linha[], error: null }),
        visitando && cidade
          ? supabase
              .from("matches")
              .select(CAMPOS)
              .eq("status", "finalizada")
              .eq("cidade", cidade)
              .order("data", { ascending: false })
              .limit(FINALIZADAS_NO_FEED)
          : Promise.resolve({ data: [] as Linha[], error: null }),
      ]);
      if (abertasRes.error) throw abertasRes.error;
      if (finalizadasRes.error) throw finalizadasRes.error;
      if (cidadeRes.error) throw cidadeRes.error;
      if (finalizadasDaCidadeRes.error) throw finalizadasDaCidadeRes.error;
      const minhasRes = { data: [...(abertasRes.data ?? []), ...(finalizadasRes.data ?? [])] };

      const minhasIds = new Set((minhasRes.data ?? []).map((p) => p.id));
      const linhas = [
        ...(minhasRes.data ?? []),
        ...[...(cidadeRes.data ?? []), ...(finalizadasDaCidadeRes.data ?? [])].filter(
          (p, i, todas) => !minhasIds.has(p.id) && todas.findIndex((x) => x.id === p.id) === i,
        ),
      ] as Linha[];
      if (linhas.length === 0)
        return { proximas: [], finalizadas: [], aAvaliar: 0, temPendencia: false };

      const ids = linhas.map((p) => p.id);
      const pessoas = [
        ...new Set(
          linhas.flatMap((p) => (p.mvp_id ? [p.organizador_id, p.mvp_id] : [p.organizador_id])),
        ),
      ];
      const turmasIds = [...new Set(linhas.flatMap((p) => (p.crew_id ? [p.crew_id] : [])))];
      const emAvaliacao = linhas.filter((p) => estaPendenteAvaliacao(p)).map((p) => p.id);

      const [{ data: participantes }, { data: perfis }, { data: turmas }, { data: avaliacoes }] =
        await Promise.all([
          supabase
            .from("match_participants")
            .select("match_id, user_id, status")
            .in("match_id", ids),
          supabase
            .from("profiles")
            .select("id, nome_exibicao, overall, tier_reconhecido")
            .in("id", pessoas),
          turmasIds.length
            ? supabase.from("crews").select("id, nome, escudo_url").in("id", turmasIds)
            : Promise.resolve({
                data: [] as { id: string; nome: string; escudo_url: string | null }[],
              }),
          emAvaliacao.length
            ? supabase
                .from("evaluations")
                .select("match_id, avaliado_id")
                .eq("avaliador_id", userId!)
                .in("match_id", emAvaliacao)
            : Promise.resolve({ data: [] as { match_id: string; avaliado_id: string }[] }),
        ]);

      const todas = linhas.map((p): PeladaFeed => {
        const doJogo = (participantes ?? []).filter((x) => x.match_id === p.id);
        const meu = doJogo.find((x) => x.user_id === userId);
        const org = (perfis ?? []).find((x) => x.id === p.organizador_id);
        const mvp = p.mvp_id ? (perfis ?? []).find((x) => x.id === p.mvp_id) : null;
        const avaliados = contarAvaliados(
          doJogo,
          (avaliacoes ?? []).filter((a) => a.match_id === p.id).map((a) => a.avaliado_id),
          userId!,
        );
        return {
          ...p,
          turma: (turmas ?? []).find((t) => t.id === p.crew_id)?.nome ?? null,
          escudoDaTurma: (turmas ?? []).find((t) => t.id === p.crew_id)?.escudo_url ?? null,
          souOrganizador: p.organizador_id === userId,
          confirmados: doJogo.filter((x) => x.status === "aprovado").length,
          organizador: org
            ? {
                nome_exibicao: org.nome_exibicao,
                overall: org.overall,
                tier_reconhecido: org.tier_reconhecido,
              }
            : null,
          mvp: mvp ? { nome_exibicao: mvp.nome_exibicao } : null,
          jaAvaliei: avaliados.total > 0 && avaliados.feitos === avaliados.total,
          avaliados,
          minhaSituacao:
            meu?.status === "aprovado"
              ? "aprovado"
              : meu?.status === "pendente"
                ? "pendente"
                : "nenhuma",
        };
      });

      const proximas = soProximaDeCadaSerie(
        todas
          // agendada que já passou da hora e ninguém iniciou (pendente) continua aqui até
          // alguém iniciar, finalizar ou cancelar
          .filter((p) => p.status === "em_andamento" || p.status === "agendada")
          .sort(porData),
      );

      const esperaMinhaNota = (p: PeladaFeed) =>
        estaPendenteAvaliacao(p) &&
        p.minhaSituacao === "aprovado" &&
        p.confirmados > 1 &&
        // quem já avaliou alguém não volta pro topo nem pro contador se entrar gente depois
        p.avaliados.feitos === 0;
      const minhasFinalizadas = todas
        .filter(
          (p) => (p.status === "finalizada" || p.status === "cancelada") && minhasIds.has(p.id),
        )
        .sort((a, b) => Number(esperaMinhaNota(b)) - Number(esperaMinhaNota(a)) || porData(b, a))
        .slice(0, FINALIZADAS_NO_FEED);
      // visitando: as últimas finalizadas da cidade de lá (as minhas de lá entram também)
      const finalizadas =
        visitando && cidade
          ? todas
              .filter((p) => p.status === "finalizada" && p.cidade === cidade)
              .sort((a, b) => porData(b, a))
              .slice(0, FINALIZADAS_NO_FEED)
          : minhasFinalizadas;

      return {
        proximas,
        finalizadas,
        // avaliação pendente é sempre das minhas, mesmo vendo outra cidade
        aAvaliar: minhasFinalizadas.filter(esperaMinhaNota).length,
        // janela aberta e ainda falta alguém pra eu avaliar (mesmo que eu já tenha começado)
        temPendencia: minhasFinalizadas.some(
          (p) =>
            estaPendenteAvaliacao(p) &&
            p.minhaSituacao === "aprovado" &&
            p.confirmados > 1 &&
            !p.jaAvaliei,
        ),
      };
    },
  });
}

const CHAVE_CIDADE_DO_FEED = "goating-cidade-feed";

function lerCidadeSalva() {
  try {
    return typeof window === "undefined" ? null : localStorage.getItem(CHAVE_CIDADE_DO_FEED);
  } catch {
    return null;
  }
}

/**
 * Cidade das peladas do feed: a do perfil, ou outra escolhida pra dar uma olhada (viagem).
 * A outra fica só neste aparelho; perfil, ranking e notificações continuam na cidade do perfil.
 */
export function useCidadeDoFeed(perfilCidade: string | null) {
  const [salva, setSalva] = useState<string | null>(lerCidadeSalva);
  const outra = !!salva && salva !== perfilCidade;

  function guardar(valor: string | null) {
    try {
      if (valor) localStorage.setItem(CHAVE_CIDADE_DO_FEED, valor);
      else localStorage.removeItem(CHAVE_CIDADE_DO_FEED);
    } catch {
      // sem localStorage (modo privado): vale só enquanto a tela estiver aberta
    }
    setSalva(valor);
  }

  return {
    cidade: outra ? salva : perfilCidade,
    outra,
    /** escolher a própria cidade do perfil é o mesmo que voltar */
    trocar: (nova: string) => guardar(nova === perfilCidade ? null : nova),
    voltar: () => guardar(null),
  };
}
